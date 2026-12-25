const { test } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const fs = require('node:fs/promises');
const geometry = require('../server/public/fit-geometry');
const fitEngine = require('../server/public/fit-engine');
const catalog = require('../server/public/catalog-data');
const { assessRequest } = require('../server/services/fit-service');
const { prepareSizeInputs, preserveOutsideMask } = require('../server/services/fit-image-preparation');
const body = { heightCm: 178, chestCm: 100, waistCm: 84, hipCm: 100 };
const product = catalog.getProduct('shirt');
function build(size, measurements = body, points = geometry.defaults) {
    return geometry.build({ product, garment: product.sizes.find(row => row.size === size),
        body: measurements, points, width: 768, height: 1024 });
}
function polygonSections(polygon) {
    const count = polygon.length / 2;
    return polygon.slice(0, count).map(([outerX, y], index) => {
        const [innerX, innerY] = polygon[2 * count - 1 - index];
        assert.equal(innerY, y, 'paired outline edges must share a cross-section');
        return { y, centerX: (outerX + innerX) / 2, width: Math.abs(outerX - innerX) };
    });
}
function sectionAt(sections, y) {
    return sections.find(section => Math.abs(section.y - y) < 1e-6);
}
test('size AND laboratory circumference and height change the image-space geometry', () => {
    const xs = build('XS'), xl = build('XL');
    assert.ok(xl.projectedChestPx > xs.projectedChestPx);
    assert.ok(xl.hemY > xs.hemY);
    assert.notDeepEqual(xs.polygons, xl.polygons);
    assert.ok(build('M', { ...body, chestCm: 110 }).projectedChestPx < build('M').projectedChestPx);
    assert.ok(build('M', { ...body, heightCm: 185 }).hemY < build('M').hemY);
    assert.notDeepEqual(build('M', { ...body, waistCm: 90 }), build('M'));
});
test('selected hem position uses the measured inseam when one is available', () => {
    const bomber = catalog.getProduct('bomber');
    const wearer = { ...body, inseamCm: 82 };
    const assessment = assessRequest({ productId: 'bomber', size: 'XL', measurements: wearer });
    const withInseam = geometry.build({
        product: bomber, garment: assessment.garment, body: wearer,
        points: geometry.defaults, width: 768, height: 1024
    });
    const crotchY = geometry.defaults.feet.y * 1024 - wearer.inseamCm * withInseam.pxPerCm;
    assert.equal(withInseam.hemCrotchOffsetCm, (withInseam.hemY - crotchY) / withInseam.pxPerCm);
    const withoutInseam = geometry.build({
        product: bomber, garment: assessment.garment, body,
        points: geometry.defaults, width: 768, height: 1024
    });
    assert.equal(withoutInseam.hemCrotchOffsetCm, null);
});
test('sleeve endpoints follow sleeve centimetres without collapsing at the wrist', () => {
    const context = { product, body, points: geometry.defaults, width: 768, height: 1024 };
    const base = product.sizes.find(row => row.size === 'M');
    const short = geometry.build({ ...context, garment: { ...base, sleeveCm: 70 } });
    const long = geometry.build({ ...context, garment: { ...base, sleeveCm: 75 } });
    for (let i = 0; i < 2; i++) {
        const a = short.sleeves[i], b = long.sleeves[i];
        assert.ok(a.wristOffsetCm > 0 && b.wristOffsetCm > a.wristOffsetCm);
        const reachDeltaCm = b.effectiveSleeveCm - a.effectiveSleeveCm;
        assert.ok(Math.abs(b.projectedLengthPx - a.projectedLengthPx - reachDeltaCm * short.pxPerCm) < 1e-6);
        assert.notDeepEqual(a.cuff, b.cuff);
    }
    assert.deepEqual(short.target[0], long.target[0], 'torso must not change when only sleeve length changes');
    assert.notEqual(geometry.svg(short), geometry.svg(long), 'the actual editable mask must change beyond the wrist too');
});
test('generation sleeve geometry uses the shared shoulder and sleeve projection formula', () => {
    const measurements = { ...body, shoulderCm: 42, armLengthCm: 70, handLengthCm: 18 };
    const garment = product.sizes.find(row => row.size === 'XL');
    const expected = fitEngine.evaluateSleeve(garment, measurements, product.sleeveFit);
    const guide = geometry.build({ product, garment, body: measurements, points: geometry.defaults, width: 768, height: 1024 });
    for (const sleeve of guide.sleeves) {
        assert.equal(sleeve.shoulderProjectionCm, expected.shoulderProjectionCm);
        assert.equal(sleeve.sleeveProjectionCm, expected.sleeveProjectionCm);
        assert.equal(sleeve.effectiveSleeveCm, expected.effectiveSleeveCm);
        assert.ok(sleeve.cuff && Number.isFinite(sleeve.cuff.x) && Number.isFinite(sleeve.cuff.y));
    }
});
test('garment mask bridges the verified anatomical shoulder to the dropped seam', async () => {
    const guide = build('XL', body, {
        ...geometry.defaults,
        shoulderLeft: { x: .33, y: .22 }, shoulderRight: { x: .67, y: .22 },
        elbowLeft: { x: .29, y: .38 }, elbowRight: { x: .71, y: .38 },
        wristLeft: { x: .25, y: .53 }, wristRight: { x: .75, y: .53 }
    });
    const targetTorso = guide.target[0];
    assert.ok(targetTorso.some(([x, y]) => Math.abs(x - .33 * 768) < 1e-6 && Math.abs(y - .22 * 1024) < 1e-6));
    assert.ok(targetTorso.some(([x, y]) => Math.abs(x - .67 * 768) < 1e-6 && Math.abs(y - .22 * 1024) < 1e-6));
    const previous = { ...guide, polygons: guide.polygons.map(poly => poly === targetTorso
        ? poly.filter((_, index) => index !== 2 && index !== poly.length - 1) : poly) };
    const raster = value => sharp(Buffer.from(geometry.svg(value))).removeAlpha().extractChannel(0).raw().toBuffer();
    const [before, after] = await Promise.all([raster(previous), raster(guide)]);
    let newlyEditable = 0;
    for (let i = 0; i < after.length; i++) if (before[i] === 0 && after[i] === 255) newlyEditable++;
    assert.ok(newlyEditable > 100, 'shoulder fabric previously outside the mask must actually become editable');
    assert.ok(after.subarray(0, Math.floor(geometry.defaults.neck.y * 1024 - 2) * 768).every(value => value === 0),
        'shoulder expansion must not expose the face region to editing');
});
test('sleeve-only changes alter the measured target mask without stretching the reference', async () => {
    const person = { buffer: await sharp({ create: { width: 768, height: 1024, channels: 3, background: '#123456' } }).png().toBuffer() };
    const reference = await fs.readFile('server/public/media/collection/shirt-front.jpg');
    const base = assessRequest({ productId: 'shirt', size: 'M', measurements: body });
    const calibration = { confirmed: true, points: geometry.defaults };
    const prepared = await prepareSizeInputs(person, reference, base, calibration);
    const changed = await prepareSizeInputs(person, reference, { ...base, garment: { ...base.garment, sleeveCm: 57 } }, calibration);
    assert.equal(prepared.metadata.referenceScaleY, changed.metadata.referenceScaleY);
    assert.deepEqual(prepared.garment.buffer, changed.garment.buffer, 'do not stretch sleeve pixels in the reference');
    assert.deepEqual(prepared.guide.target[0], changed.guide.target[0]);
    assert.notDeepEqual(prepared.guide.sleeves[0].cuff, changed.guide.sleeves[0].cuff);
    assert.equal(prepared.guide.sleeves[0].upperCircumferenceCm, base.garment.sleeveUpperCm);
    assert.equal(prepared.guide.sleeves[0].cuffCircumferenceCm, base.garment.cuffCm);
    assert.equal(prepared.guide.sleeves[0].upperHalfCm, base.garment.sleeveUpperCm / (2 * Math.PI));
    assert.equal(prepared.guide.sleeves[0].cuffHalfCm, base.garment.cuffCm / (2 * Math.PI));
});
test('short garments use item-specific cropped references and size-dependent length, volume, and sleeves', async () => {
    const source = await sharp({ create: { width: 768, height: 1024, channels: 3, background: '#123456' } }).png().toBuffer();
    const measurements = {
        heightCm: 165, chestCm: 82, waistCm: 64, hipCm: 88,
        shoulderCm: 36, armLengthCm: 54, handLengthCm: 17
    };
    for (const productId of ['shirt', 'bomber', 'denim', 'linen']) {
        const item = catalog.getProduct(productId);
        const reference = await fs.readFile(`server/public/${item.images.front}`);
        const prepare = async size => {
            const assessment = assessRequest({ productId, size, measurements });
            return prepareSizeInputs({ buffer: source }, reference, assessment, {
                points: geometry.defaults, confirmed: true
            });
        };
        const sized = [];
        for (const size of ['XS', 'S', 'M', 'L', 'XL']) sized.push(await prepare(size));
        const expectedProfile = productId === 'linen'
            ? 'linen-short-sleeve-reference-v1'
            : `${productId}-cropped-reference-v1`;
        for (const prepared of sized) {
            assert.equal(prepared.metadata.preprocessing.id, expectedProfile);
            assert.equal(prepared.metadata.preprocessing.mode, 'short-top');
            assert.ok(prepared.metadata.preprocessing.referenceCrop);
        }
        for (let index = 1; index < sized.length; index++) {
            const previous = sized[index - 1], current = sized[index];
            assert.ok(previous.metadata.referenceScaleX < current.metadata.referenceScaleX, `${productId}: chest volume scale`);
            assert.ok(previous.metadata.referenceScaleY < current.metadata.referenceScaleY, `${productId}: body length scale`);
            assert.ok(previous.guide.projectedChestPx < current.guide.projectedChestPx, `${productId}: size mask width`);
            assert.ok(previous.guide.hemClearanceCm > current.guide.hemClearanceCm, `${productId}: hem moves with selected length`);
            assert.ok(current.guide.hemHipOffsetCm > previous.guide.hemHipOffsetCm, `${productId}: selected hem moves below the hip line`);
            assert.ok(current.guide.hemHipOffsetCm > 0, `${productId}: selected hem can extend below the hips`);
            assert.ok(current.guide.hemWaistOffsetCm > 0, `${productId}: selected hem can extend below the waist`);
            assert.ok(current.guide.sleeves[0].upperHalfCm > previous.guide.sleeves[0].upperHalfCm,
                `${productId}: sleeve mask uses the graded garment upper circumference`);
            assert.ok(current.guide.sleeves[0].cuffHalfCm > previous.guide.sleeves[0].cuffHalfCm,
                `${productId}: sleeve mask uses the graded garment cuff circumference`);
            assert.ok(current.guide.target[0].some(([, y]) => Math.abs(y - current.guide.hemY) < 1e-6),
                `${productId}: repaint mask reaches the selected-size hem`);
            assert.ok(previous.guide.sleeves[0].lengthCm < current.guide.sleeves[0].lengthCm, `${productId}: sleeve length changes`);
            assert.notDeepEqual(previous.garment.buffer, current.garment.buffer, `${productId}: reference image must change by size`);
        }
    }
});

test('coat and trench stay on the full-frame outerwear preprocessing route', async () => {
    const source = await sharp({ create: { width: 768, height: 1024, channels: 3, background: '#123456' } }).png().toBuffer();
    const measurements = {
        heightCm: 165, chestCm: 82, waistCm: 64, hipCm: 88,
        shoulderCm: 36, armLengthCm: 54, handLengthCm: 17
    };
    for (const productId of ['coat', 'trench']) {
        const item = catalog.getProduct(productId);
        const reference = await fs.readFile(`server/public/${item.images.front}`);
        const assessment = assessRequest({ productId, size: 'M', measurements });
        const prepared = await prepareSizeInputs({ buffer: source }, reference, assessment, {
            points: geometry.defaults, confirmed: true
        });
        assert.deepEqual(prepared.metadata.preprocessing, {
            id: 'outerwear-full-frame-v1', mode: 'outerwear', referenceCrop: null, bottomPaddingPx: 0
        });
        assert.equal(prepared.metadata.referenceScaleX, 1);
        assert.equal(prepared.metadata.referenceScaleY, 1);
    }
});

test('trousers masks follow selected waist, hip, thigh, rise and full outseam rather than body inseam', async () => {
    const product = catalog.getProduct('trousers');
    const measurements = { heightCm: 165, waistCm: 60, hipCm: 80, thighCm: 36, inseamCm: 70 };
    const assessment = assessRequest({ productId: 'trousers', size: 'M', measurements }, { forGeneration: true });
    const args = {
        product, garment: assessment.garment, body: assessment.measurements,
        points: geometry.bottomDefaults, width: 768, height: 1024
    };
    const padding = geometry.bottomPadding(args);
    assert.ok(padding > 0, 'long charted outseam must receive canvas below the feet');
    const paddedHeight = args.height + padding;
    const paddedPoints = Object.fromEntries(Object.entries(args.points).map(([key, point]) =>
        [key, { x: point.x, y: point.y * args.height / paddedHeight }]));
    const guide = geometry.build({ ...args, points: paddedPoints, height: paddedHeight });
    assert.equal(guide.outseamCm, 106);
    assert.equal(guide.inseamCm, 77);
    assert.ok(guide.hemY > .96 * 1024, 'the hem follows the selected outseam, even below the shoe baseline');
    assert.ok(guide.hemY < paddedHeight);
    assert.ok(guide.hemBeyondSoleCm > 0, 'the measured outseam extends beyond this photo’s sole markers');
    assert.equal(
        guide.hemBeyondSoleCm,
        Number(((guide.hemY - paddedPoints.feet.y * paddedHeight) / guide.pxPerCm).toFixed(1)),
        'the displayed pooling allowance is derived from the hem-to-sole distance'
    );
    assert.equal(guide.crotchY, guide.waistY + (assessment.garment.lengthCm - assessment.garment.inseamCm) * guide.pxPerCm);
    assert.equal(guide.hemFrontWidthPx, require('../server/public/fit-schematic-bottoms')
        .legOpeningFrontProjection(assessment.garment.legOpeningCm) * guide.pxPerCm);
    assert.equal(guide.method, 'idm-vton-manual-lower-body-mask-v3');
    assert.equal(guide.target.length, 3, 'mask separately guides the waistband/seat and both legs');

    const longerBodyInseam = geometry.build({
        ...args,
        body: { ...assessment.measurements, inseamCm: 88 },
        points: paddedPoints,
        height: paddedHeight
    });
    assert.deepEqual(longerBodyInseam.polygons, guide.polygons,
        'the wearer’s inseam must not shorten or otherwise reshape charted garment length');

    const tallerPerson = geometry.build({
        ...args,
        body: { ...assessment.measurements, heightCm: 185 }
    });
    assert.ok(tallerPerson.hemBeyondSoleCm < guide.hemBeyondSoleCm);
    assert.ok(tallerPerson.hemBeyondSoleCm < 0,
        'the same charted outseam ends above the sole markers for a taller person');
});

test('both trouser target masks stay straight below the knee and use only charted hem taper', () => {
    const measurements = { heightCm: 165, waistCm: 60, hipCm: 80, thighCm: 36.1, inseamCm: 70 };
    for (const productId of ['trousers', 'linen-trousers']) {
        const selectedProduct = catalog.getProduct(productId);
        const targetSeparations = {};
        const sizes = ['XS', 'XL'].map(size => ({
            size,
            product: selectedProduct,
            garment: selectedProduct.sizes.find(row => row.size === size),
            body: measurements,
            points: geometry.bottomDefaults,
            width: 768,
            height: 1024
        }));
        const padding = Math.max(...sizes.map(args => geometry.bottomPadding(args)));
        const paddedHeight = 1024 + padding;
        const points = Object.fromEntries(Object.entries(geometry.bottomDefaults).map(([key, point]) =>
            [key, { x: point.x, y: point.y * 1024 / paddedHeight }]));

        for (const args of sizes) {
            const guide = geometry.build({ ...args, points, height: paddedHeight });
            const ankleY = (points.ankleLeft.y + points.ankleRight.y) / 2 * paddedHeight;
            targetSeparations[args.garment.size] = guide.targetKneeCenterSeparationPx;
            for (let leg = 0; leg < 2; leg += 1) {
                const target = polygonSections(guide.target[leg + 1]);
                const erase = polygonSections(guide.erase[leg + 1]);
                const targetKnee = sectionAt(target, guide.kneeY);
                const targetAnkle = sectionAt(target, ankleY);
                const targetHem = sectionAt(target, guide.hemY);
                const eraseKnee = sectionAt(erase, guide.kneeY);
                const eraseAnkle = sectionAt(erase, ankleY);

                assert.ok(targetKnee && targetAnkle && targetHem);
                assert.ok(Math.abs(targetKnee.centerX - targetAnkle.centerX) < 1e-6);
                assert.ok(Math.abs(targetAnkle.centerX - targetHem.centerX) < 1e-6,
                    `${productId} ${args.size} target leg must stay vertical below the knee`);
                assert.ok(targetKnee.width >= targetHem.width);
                assert.ok((targetKnee.width - targetHem.width) / targetKnee.width <= 0.061,
                    `${productId} ${args.size} taper must remain within its chart's 4–6% thigh-to-opening change`);
                assert.ok(Math.abs(eraseKnee.centerX - eraseAnkle.centerX) > 1,
                    'source-erasure geometry must continue to follow the photographed ankle position');
            }
            const leftHem = sectionAt(polygonSections(guide.target[1]), guide.hemY);
            const rightHem = sectionAt(polygonSections(guide.target[2]), guide.hemY);
            const innerGap = rightHem.centerX - rightHem.width / 2 -
                (leftHem.centerX + leftHem.width / 2);
            assert.ok(innerGap >= guide.targetLegGapPx - 1e-6,
                `${productId} ${args.garment.size} target legs must not merge below the shoes`);
            assert.ok(guide.targetKneeCenterSeparationPx >
                (points.kneeRight.x - points.kneeLeft.x) * 768,
            `${productId} ${args.garment.size} target centers must make room for charted wide legs`);
            assert.equal(guide.hemFrontWidthPx,
                require('../server/public/fit-schematic-bottoms')
                    .legOpeningFrontProjection(args.garment.legOpeningCm) * guide.pxPerCm);
        }
        assert.ok(targetSeparations.XL > targetSeparations.XS,
            `${productId} XL target leg centers must spread farther than XS`);
    }
});

test('both trouser references scale by selected hip and outseam and use cutout-specific preprocessing', async () => {
    const source = await fs.readFile('server/public/media/collection/trousers-model.jpg');
    const measurements = { heightCm: 165, waistCm: 60, hipCm: 80, thighCm: 36, inseamCm: 70 };
    for (const productId of ['trousers', 'linen-trousers']) {
        const item = catalog.getProduct(productId);
        const reference = await fs.readFile(`server/public/${item.images.front}`);
        const prepared = [];
        for (const size of ['XS', 'M', 'XL']) {
            const assessment = assessRequest({ productId, size, measurements }, { forGeneration: true });
            prepared.push(await prepareSizeInputs({ buffer: source }, reference, assessment, {
                points: geometry.bottomDefaults, confirmed: true
            }));
        }
        for (const item of prepared) {
            assert.equal(item.metadata.preprocessing.mode, 'bottoms');
            assert.ok(item.metadata.preprocessing.referenceCrop);
            assert.equal(item.metadata.method, 'idm-vton-manual-lower-body-mask-v3');
            assert.ok(item.metadata.legOpeningCm > 0);
            assert.equal(item.metadata.garmentMeasurements.legOpeningCm,
                Math.round(item.metadata.garmentMeasurements.thighCm *
                    catalog.getProduct(productId).legOpeningRatio * 10) / 10);
        }
        assert.ok(prepared[0].metadata.referenceScaleX < prepared[1].metadata.referenceScaleX);
        assert.ok(prepared[1].metadata.referenceScaleX < prepared[2].metadata.referenceScaleX);
        assert.ok(prepared[0].metadata.referenceScaleY < prepared[1].metadata.referenceScaleY);
        assert.ok(prepared[1].metadata.referenceScaleY < prepared[2].metadata.referenceScaleY);
        assert.notDeepEqual(prepared[0].mask, prepared[2].mask);
        assert.notDeepEqual(prepared[0].garment.buffer, prepared[2].garment.buffer);
    }
});

test('calibration rejects nonfinite, inverted, off-image, incomplete and physically unscaled input', () => {
    for (const points of [{}, { ...geometry.defaults, neck: { x: NaN, y: .18 } },
        { ...geometry.defaults, crown: { x: .5, y: .9 } },
        { ...geometry.defaults, chestLeft: { x: 1.5, y: .28 } }]) {
        assert.throws(() => build('M', body, points));
    }
    assert.throws(() => build('M', { ...body, heightCm: '' }), /рост/);
    for (const item of catalog.products.filter(p => p.category === 'tops')) {
        for (const garment of item.sizes) {
            const g = geometry.build({ product: item, garment, body, points: geometry.defaults, width: 768, height: 1024 });
            assert.ok(g.polygons.length > 0);
            assert.match(geometry.svg(g), /fill="black"/);
        }
    }
});
test('outside the submitted mask output pixels exactly preserve the normalized source image', async () => {
    const buffer = await sharp({ create: { width: 768, height: 1024, channels: 3, background: '#123456' } }).png().toBuffer();
    const assessment = assessRequest({ productId: 'shirt', size: 'M', measurements: body });
    const prepared = await prepareSizeInputs({ buffer }, buffer, assessment, { points: geometry.defaults, confirmed: true });
    const fakeOutput = await sharp({ create: { width: 768, height: 1024, channels: 3, background: '#ee7722' } }).png().toBuffer();
    const output = await preserveOutsideMask(fakeOutput, prepared);
    const actual = await sharp(output).removeAlpha().raw().toBuffer();
    const original = await sharp(prepared.person.buffer).removeAlpha().raw().toBuffer();
    const mask = await sharp(prepared.mask).extractChannel(0).raw().toBuffer();
    let protectedPixels = 0, changedPixels = 0;
    for (let i = 0; i < mask.length; i++) {
        if (mask[i] === 0) {
            protectedPixels++;
            assert.equal(actual[i * 3], original[i * 3]);
            assert.equal(actual[i * 3 + 1], original[i * 3 + 1]);
            assert.equal(actual[i * 3 + 2], original[i * 3 + 2]);
        } else if (actual[i * 3] !== original[i * 3]) changedPixels++;
    }
    assert.ok(protectedPixels > mask.length * .5);
    assert.ok(changedPixels > 1000);
});

test('IDM receives the unchanged person image even when the calculated cuff covers the hand', async () => {
    const source = await fs.readFile('server/public/media/collection/shirt-model.jpg');
    const coat = catalog.getProduct('coat');
    const garment = await fs.readFile(`server/public/${coat.images.front}`);
    const measurements = {
        heightCm: 165, chestCm: 82, waistCm: 64, hipCm: 88,
        shoulderCm: 36, armLengthCm: 54, handLengthCm: 17
    };
    const assessment = assessRequest({ productId: 'coat', size: 'XL', measurements });
    const prepared = await prepareSizeInputs(
        { buffer: source }, garment, assessment, { points: geometry.defaults, confirmed: true }
    );
    assert.equal(prepared.guide.sleeves[0].wristOffsetCm.toFixed(1), '14.1');
    const oriented = await sharp(source).rotate().png().toBuffer();
    const expected = await sharp(oriented).resize(768, 1024, { fit: 'contain', background: '#f3f1e9' }).png().toBuffer();
    assert.deepEqual(
        await sharp(prepared.person.buffer).removeAlpha().raw().toBuffer(),
        await sharp(expected).removeAlpha().raw().toBuffer()
    );
});
