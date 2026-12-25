const { test } = require('node:test');
const assert = require('node:assert/strict');
const catalog = require('../server/public/catalog-data');
const fit = require('../server/public/fit-engine');
const { assessRequest, parsePersonImage } = require('../server/services/fit-service');
const body = { heightCm: 178, chestCm: 100, waistCm: 84, hipCm: 100, thighCm: 46, inseamCm: 79 };

test('eight menswear products have complete, strictly graded dimensions', () => {
    assert.equal(catalog.products.length, 8);
    assert.equal(new Set(catalog.products.map(p => p.id)).size, 8);
    for (const product of catalog.products) {
        assert.deepEqual(product.sizes.map(s => s.size), ['XS', 'S', 'M', 'L', 'XL']);
        for (const key of Object.keys(product.sizes[0]).filter(key => key !== 'size')) {
            product.sizes.forEach((row, index) => {
                assert.ok(Number.isFinite(row[key]) && row[key] > 0, `${product.id} ${key}`);
                if (index) assert.ok(row[key] > product.sizes[index - 1][key], `${product.id} grading ${key}`);
            });
        }
        assert.ok(!product.images.front.includes('http'));
        assert.ok(product.images.front.endsWith('-front.jpg'));
        assert.ok(product.images.display.endsWith('-front-cutout.png'));
        assert.notEqual(product.images.front, product.images.display);
    }
});

test('shared adult measurement ranges derive circumference limits from the whole size chart', () => {
    const bodyFloors = { chestCm: 80, waistCm: 60, hipCm: 80, thighCm: 20 };
    for (const key of Object.keys(bodyFloors)) {
        const candidates = catalog.products.flatMap(product => {
            const target = product.ease[key];
            if (!target) return [];
            const allowance = product.category === 'bottoms' && key === 'waistCm' ? 4 : 12;
            return product.sizes.map(garment => ({
                minimum: garment[key] - target[1] - allowance,
                maximum: garment[key] - target[0]
            }));
        });
        const expected = [
            Math.max(bodyFloors[key], Math.round(Math.min(...candidates.map(item => item.minimum)) * 10) / 10),
            key === 'thighCm'
                ? Math.max(...catalog.products.filter(product => product.category === 'bottoms')
                    .flatMap(product => product.sizes.map(garment => garment.thighCm)))
                : Math.round(Math.max(...candidates.map(item => item.maximum)) * 10) / 10
        ];
        assert.deepEqual(fit.ranges[key], expected);
    }
    assert.deepEqual(fit.ranges.heightCm, [165, 185]);
    assert.deepEqual(fit.ranges.shoulderCm, [36, 58]);
    assert.deepEqual(fit.ranges.armLengthCm, [54, 72]);
    assert.deepEqual(fit.ranges.upperArmCm, [22, 44]);
    assert.deepEqual(fit.ranges.thighCm, [36, 78]);
    assert.equal(fit.validate({ waistCm: 70, hipCm: 80, thighCm: 53.8 }, 'bottoms').thighCm, undefined,
        'body thigh circumference can reach the largest charted garment measurement');
    assert.deepEqual(fit.ranges.handLengthCm, [16, 23]);
    assert.deepEqual(fit.ranges.inseamCm, [70, 91]);
    assert.deepEqual(fit.ranges.weightKg, [50, 160]);
    const fittingHtml = require('node:fs').readFileSync('server/public/fitting.html', 'utf8');
    for (const [key, [min, max]] of Object.entries(fit.ranges)) {
        if (key === 'weightKg') continue;
        const field = fittingHtml.match(new RegExp(`<input name="${key}"[^>]*>`))?.[0];
        if (field) {
            assert.match(field, new RegExp(`min="${min}"`), `${key} minimum`);
            assert.match(field, new RegExp(`max="${max}"`), `${key} maximum`);
        }
    }
});

test('circumference ease is garment minus body for every product and size', () => {
    for (const product of catalog.products) {
        const result = fit.evaluate(product, body);
        assert.equal(result.status, 'ready');
        for (const row of result.rows) {
            for (const check of row.checks) {
                const garmentKey = check.garmentKey || check.key;
                if (check.bodyCm == null) assert.equal(check.easeCm, null);
                else assert.equal(check.easeCm, Math.round((row.garment[garmentKey] - body[check.key]) * 10) / 10);
            }
        }
    }
});

test('recommendation changes with body measurements, not weight', () => {
    const shirt = catalog.getProduct('shirt');
    const small = fit.evaluate(shirt, { chestCm: 90, waistCm: 76, hipCm: 90 });
    const large = fit.evaluate(shirt, { chestCm: 112, waistCm: 94, hipCm: 112 });
    assert.notEqual(small.recommendedSize, large.recommendedSize);
    assert.ok(small.recommendedSize);
    assert.ok(large.recommendedSize);
    assert.deepEqual(fit.evaluate(shirt, { ...body, weightKg: 50 }), fit.evaluate(shirt, { ...body, weightKg: 120 }));
});

test('optional upper-arm measurement changes sleeve fit without invalidating old profiles', () => {
    const linen = catalog.getProduct('linen');
    const bodyOnly = { chestCm: 100, waistCm: 84, hipCm: 100 };
    const withoutArm = fit.evaluate(linen, bodyOnly);
    const emptyArm = fit.evaluate(linen, { ...bodyOnly, upperArmCm: '' });
    const withArm = fit.evaluate(linen, { ...bodyOnly, upperArmCm: 38 });
    assert.equal(withoutArm.status, 'ready');
    assert.equal(withoutArm.recommendedSize, 'S');
    assert.equal(emptyArm.recommendedSize, withoutArm.recommendedSize);
    assert.equal(emptyArm.rows[0].checks.find(check => check.key === 'upperArmCm').easeCm, null);
    assert.equal(withArm.recommendedSize, 'L');
    assert.equal(withoutArm.rows[0].checks.find(check => check.key === 'upperArmCm').easeCm, null);
});

test('missing and invalid measurements do not silently get defaults', () => {
    const product = catalog.getProduct('coat');
    for (const invalid of [{}, { ...body, chestCm: '' }, { ...body, chestCm: -1 },
        { ...body, chestCm: Infinity }, { ...body, waistCm: true }, { ...body, hipCm: [100] }]) {
        const result = fit.evaluate(product, invalid);
        assert.equal(result.status, 'invalid');
        assert.equal(result.recommendedSize, null);
        assert.ok(Object.keys(result.errors).length > 0);
    }
});

test('roomier positive-ease sizes remain eligible instead of being rejected', () => {
    const result = fit.evaluate(catalog.getProduct('shirt'), { chestCm: 120, waistCm: 60, hipCm: 126 });
    assert.equal(result.status, 'ready');
    assert.equal(result.recommendedSize, 'XL');
    assert.ok(result.rows.slice(3).every(row => row.compatible && !row.tooSmall));
    assert.ok(result.rows.slice(3).some(row => row.checks.some(check => check.status === 'loose')));
});

test('target interval boundaries are inclusive and negative ease is tight', () => {
    const product = { category: 'bottoms', ease: { waistCm: [0, 4], hipCm: [10, 20], thighCm: [4, 10] }, sizes: [
        { size: 'S', waistCm: 84, hipCm: 110, thighCm: 50, inseamCm: 79 },
        { size: 'M', waistCm: 88, hipCm: 120, thighCm: 54, inseamCm: 80 },
        { size: 'XS', waistCm: 83, hipCm: 108, thighCm: 49, inseamCm: 78 }
    ] };
    const result = fit.evaluate(product, body);
    assert.equal(result.rows[0].checks[0].status, 'intended');
    assert.equal(result.rows[1].checks[0].status, 'intended');
    assert.equal(result.rows[2].checks[0].status, 'tight');
    assert.equal(result.rows[2].compatible, false);
});

test('body inseam only affects the figure and never changes size ranking', () => {
    const product = catalog.getProduct('trousers');
    const withoutLength = fit.evaluate(product, { waistCm: 84, hipCm: 100, thighCm: 46 });
    assert.equal(withoutLength.status, 'ready');
    const withLength = fit.evaluate(product, { waistCm: 84, hipCm: 100, thighCm: 46, inseamCm: 82 });
    assert.equal(withLength.recommendedSize, withoutLength.recommendedSize);
    assert.deepEqual(withLength.rows.map(row => row.score), withoutLength.rows.map(row => row.score));
    assert.ok(withLength.rows.every(row => !Object.hasOwn(row, 'inseamDifferenceCm')));
    assert.equal(fit.evaluate(product, { waistCm: 84, hipCm: 100, thighCm: 46, inseamCm: 120 }).status, 'ready',
        'body inseam range errors belong to the optional schematic figure, not size fit');
});

test('thigh circumference is required and assessed for trouser fit, but ignored for upperwear fit', () => {
    const trousers = catalog.getProduct('trousers');
    const withoutThigh = fit.evaluate(trousers, { waistCm: 84, hipCm: 100 });
    assert.equal(withoutThigh.status, 'invalid');
    assert.equal(withoutThigh.errors.thighCm, 'Укажите мерку в сантиметрах');

    const bodyWithThigh = { waistCm: 84, hipCm: 100, thighCm: 54 };
    const withThigh = fit.evaluate(trousers, bodyWithThigh);
    const thighCheck = withThigh.rows.find(row => row.size === 'M').checks.find(check => check.key === 'thighCm');
    assert.equal(thighCheck.bodyCm, 54);
    assert.equal(thighCheck.garmentCm, 72);
    assert.equal(thighCheck.easeCm, 18);
    assert.equal(thighCheck.status, 'intended');
    assert.equal(fit.evaluate(catalog.getProduct('shirt'), { chestCm: 100, waistCm: 84, hipCm: 100, thighCm: 51 }).status, 'ready');
});

test('roomier positive ease remains suitable; only smaller garment dimensions are rejected', () => {
    const trousers = catalog.getProduct('trousers');
    const result = fit.evaluate(trousers, { waistCm: 70, hipCm: 80, thighCm: 50, inseamCm: 82 });
    assert.deepEqual(result.rows.map(row => row.tooSmall), [false, false, false, false, false]);
    assert.deepEqual(result.rows.map(row => row.compatible), [true, true, true, true, true]);
    assert.ok(result.recommendedSize, 'a larger positive-ease size remains available');
    const large = result.rows.find(row => row.size === 'XL');
    assert.ok(large.checks.some(check => check.status === 'loose'),
        'the size can be roomy without being classified as unsuitable');
    const averageThigh = fit.evaluate(trousers, { waistCm: 86, hipCm: 100, thighCm: 53.8 });
    assert.equal(averageThigh.recommendedSize, 'M',
        'the user-provided 53.8 cm thigh benchmark fits the wide-leg M dimensions with positive ease');
    const xl = averageThigh.rows.find(row => row.size === 'XL');
    assert.equal(xl.tooSmall, false);
    assert.ok(xl.checks.find(check => check.key === 'thighCm').easeCm > 0);
    const shortInseamGrid = fit.evaluate(trousers, {
        waistCm: 86, hipCm: 100, thighCm: 53.8, inseamCm: 82
    });
    assert.equal(shortInseamGrid.rows.find(row => row.size === 'M').compatible, true,
        'body inseam does not reject an otherwise suitable size');
    assert.equal(shortInseamGrid.rows.find(row => row.size === 'M').tooSmall, false);
    assert.equal(shortInseamGrid.recommendedSize, averageThigh.recommendedSize);
    assert.deepEqual(shortInseamGrid.rows.map(row => row.score), averageThigh.rows.map(row => row.score));
    const bodyBeyondLargest = fit.evaluate(trousers, { waistCm: 96, hipCm: 124, thighCm: 78 });
    assert.deepEqual(bodyBeyondLargest.rows.map(row => row.tooSmall), [true, true, true, true, true]);
});

test('a roomier preference changes target ease without stretching a waistband', () => {
    const product = catalog.getProduct('trousers');
    const a = fit.evaluate(product, body, 'intended');
    const b = fit.evaluate(product, body, 'roomier');
    assert.deepEqual(a.rows[0].checks[0].target, b.rows[0].checks[0].target);
    assert.equal(b.rows[0].checks[1].target[0] - a.rows[0].checks[1].target[0], 4);
    assert.equal(fit.evaluate(product, body, 'invalid').status, 'invalid');
});

test('unknown/missing garment measurements cannot produce a recommendation', () => {
    assert.equal(fit.evaluate(null, body).status, 'unavailable');
    const result = fit.evaluate({ category: 'tops', ease: { chestCm: [10, 20] }, sizes: [{ size: 'M' }] }, body);
    assert.equal(result.recommendedSize, null);
    assert.equal(result.rows[0].checks[0].status, 'unknown');
});

test('generation takes catalog-controlled garment data for tops and bottoms', () => {
    const request = { productId: 'shirt', size: 'M', measurements: body };
    const result = assessRequest(request, { forGeneration: true });
    assert.equal(result.garment.chestCm, 120);
    assert.match(result.description, /garment 120 cm, body 100 cm/);
    assert.throws(() => assessRequest({ ...request, productId: '../coat' }), error => error.status === 404);
    assert.throws(() => assessRequest({ ...request, size: 'XXXL' }), error => error.status === 400);
    assert.throws(() => assessRequest({ ...request, measurements: {} }), error => error.status === 400);
    const trousers = assessRequest({ ...request, productId: 'trousers' }, { forGeneration: true });
    assert.equal(trousers.garment.lengthCm, 106);
    assert.equal(trousers.garment.inseamCm, 77);
    assert.equal(trousers.garment.legOpeningCm, 69.1);
    assert.match(trousers.description, /full outseam from waistband to hem 106 cm/);
    assert.match(trousers.description, /wearer’s body inseam is not a shortening limit/);
    assert.doesNotThrow(() => assessRequest({ ...request, productId: 'trousers' }));
    assert.throws(() => assessRequest(null), error => error.status === 400);
});

test('generation rejects a selected upperwear size when its sleeve is narrower than the arm', () => {
    const measurements = { heightCm: 178, chestCm: 100, waistCm: 84, hipCm: 100, upperArmCm: 44 };
    assert.throws(
        () => assessRequest({ productId: 'linen', size: 'XS', measurements }, { forGeneration: true }),
        error => error.status === 422 && /верхняя часть руки/.test(error.message)
    );
    assert.doesNotThrow(
        () => assessRequest({ productId: 'linen', size: 'XL', measurements }, { forGeneration: true })
    );
});

test('person image parser rejects non-images, spoofed MIME and oversized data', () => {
    assert.equal(parsePersonImage('https://example.com/person.jpg'), null);
    assert.equal(parsePersonImage('data:image/jpeg;base64,' + Buffer.from('not a valid image body').toString('base64')), null);
    assert.equal(parsePersonImage('data:image/svg+xml;base64,PHN2Zz4='), null);
    const signature = Buffer.alloc(20); signature[0] = 255; signature[1] = 216; signature[2] = 255;
    assert.equal(parsePersonImage('data:image/jpeg;base64,' + signature.toString('base64')).mimeType, 'image/jpeg');
    assert.equal(parsePersonImage('data:image/jpeg;base64,' + 'A'.repeat(10 * 1024 * 1024)), null);
});
