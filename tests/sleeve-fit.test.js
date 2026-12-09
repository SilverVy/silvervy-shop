const { test } = require('node:test');
const assert = require('node:assert/strict');
const fit = require('../server/public/fit-engine');
const geometry = require('../server/public/fit-geometry');
const product = require('../server/public/catalog-data').getProduct('shirt');
const small = { heightCm: 165, chestCm: 82, waistCm: 64, hipCm: 88, shoulderCm: 36, armLengthCm: 54, handLengthCm: 17 };
function image(size, body = small) {
    return geometry.build({ product, garment: product.sizes.find(g => g.size === size), body,
        points: geometry.defaults, width: 768, height: 1024 });
}
test('sleeve reach projects the shoulder seam and sleeve along the arm direction', () => {
    const rows = fit.evaluate(product, small).rows;
    const xs = rows.find(row => row.size === 'XS').sleeve, xl = rows.find(row => row.size === 'XL').sleeve;
    assert.equal(xs.shoulderDropCm, 3);
    assert.equal(xs.shoulderShiftCm, 7);
    assert.ok(Math.abs(xs.cuffOffsetCm - 9.9) < 0.1);
    assert.equal(xl.shoulderDropCm, 3);
    assert.equal(xl.shoulderShiftCm, 10);
    assert.ok(Math.abs(xl.cuffOffsetCm - 13.3) < 0.1);
    assert.ok(Math.abs(xl.cuffOffsetCm - xs.cuffOffsetCm - 3.4) < 0.1);
    assert.ok(xs.handCoverageRatio < 1);
    assert.ok(xl.handCoverageRatio < 1);
    assert.match(xl.assumption, /проекция/);
    const a = image('XS'), b = image('XL');
    assert.ok(b.sleeves[0].start.y > a.sleeves[0].start.y, 'wider garment must move its seam down the traced arm');
    assert.ok(b.sleeves[0].cuff.y > b.sleeves[0].wrist.y, 'the cuff should use the projected shoulder and sleeve reach');
    assert.equal(b.sleeves[0].wristOffsetCm.toFixed(1), xl.cuffOffsetCm.toFixed(1));
    assert.deepEqual(Object.values(b.sleeves[0].sources), ['laboratory', 'laboratory', 'laboratory']);
});
test('current shoulder, arm and hand measurements each affect their own sleeve calculation', () => {
    const garment = product.sizes.find(row => row.size === 'M');
    const base = fit.evaluateSleeve(garment, small, product.sleeveFit);
    assert.ok(Math.abs(fit.evaluateSleeve(garment, { ...small, shoulderCm: 40 }, product.sleeveFit).cuffOffsetCm - (base.cuffOffsetCm - .4)) < 1e-9);
    assert.equal(fit.evaluateSleeve(garment, { ...small, armLengthCm: 60 }, product.sleeveFit).cuffOffsetCm, base.cuffOffsetCm - 6);
    assert.ok(fit.evaluateSleeve(garment, { ...small, handLengthCm: 23 }, product.sleeveFit).handCoverageRatio < base.handCoverageRatio);
    assert.ok(image('M', { ...small, armLengthCm: 60 }).sleeves[0].cuff.y < image('M').sleeves[0].cuff.y);
    assert.notDeepEqual(image('M', { ...small, handLengthCm: 23 }).sleeves[0].cuff, image('M').sleeves[0].cuff);
    const aboveWrist = fit.evaluateSleeve(garment, { ...small, shoulderCm: 44, armLengthCm: 72 }, product.sleeveFit);
    assert.ok(aboveWrist.cuffOffsetCm < 0);
    assert.equal(aboveWrist.handCoverageRatio, 0);
    assert.match(aboveWrist.label, /выше запястья/);
});
test('outerwear sleeve reach combines shoulder-seam displacement and sleeve length', () => {
    const coat = require('../server/public/catalog-data').getProduct('coat');
    const garment = coat.sizes.find(row => row.size === 'M');
    const body = { shoulderCm: 45, armLengthCm: 64, handLengthCm: 19 };
    const result = fit.evaluateSleeve(garment, body, coat.sleeveFit);
    assert.equal(garment.shoulderCm, 56);
    assert.equal(garment.sleeveCm, 60);
    assert.equal(result.shoulderShiftCm, 5.5);
    assert.ok(Math.abs(result.shoulderProjectionCm - 5.5091) < 0.001);
    assert.equal(result.sleeveProjectionCm, 60);
    assert.ok(Math.abs(result.effectiveSleeveCm - 65.5091) < 0.001);
    assert.equal(result.cuffOffsetCm, 1.5,
        'the calculated cuff ends about 1.5 cm beyond the wrist');
    assert.ok(Math.abs(result.handCoverageRatio - 0.0794) < 0.001);
});
test('short sleeves report their hem from the shoulder instead of comparing against the wrist', () => {
    const linen = require('../server/public/catalog-data').getProduct('linen');
    const sleeve = fit.evaluate(linen, small).rows.find(row => row.size === 'M').sleeve;
    assert.equal(sleeve.status, 'short');
    assert.equal(sleeve.cuffOffsetCm, null);
    assert.ok(sleeve.effectiveSleeveCm > linen.sizes[2].sleeveCm);
    assert.match(sleeve.label, /длину до запястья не сравниваем/);
});
test('old profiles stay valid; absent optional measurements never become claimed body dimensions', () => {
    const { shoulderCm, armLengthCm, handLengthCm, ...old } = small;
    const result = fit.evaluate(product, old);
    assert.equal(result.status, 'ready');
    assert.equal(result.rows[0].sleeve.status, 'unknown');
    assert.equal(result.rows[0].sleeve.cuffOffsetCm, null);
    const estimate = image('M', old).sleeves[0];
    assert.ok(Object.values(estimate.sources).every(source => source === 'photo-estimate'));
    assert.ok(image('M', old).warnings.some(warning => warning.includes('оценена по фото')));
    const withoutHand = fit.evaluateSleeve(product.sizes[2], { ...small, handLengthCm: '' }, product.sleeveFit);
    assert.equal(withoutHand.handCoverageRatio, null);
    assert.match(withoutHand.label, /укажите длину кисти/);
});
test('new fields and anatomical points reject invalid ranges and reversed arm order', () => {
    for (const [key, value] of [['shoulderCm', 20], ['armLengthCm', 120], ['handLengthCm', 50], ['handLengthCm', true]]) {
        assert.ok(fit.validate({ ...small, [key]: value }, 'tops')[key]);
    }
    const points = structuredClone(geometry.defaults);
    points.elbowLeft.y = .7;
    assert.throws(() => geometry.build({ product, garment: product.sizes[2], body: small, points, width: 768, height: 1024 }), /локоть/);
    delete points.handTipLeft;
    assert.throws(() => geometry.build({ product, garment: product.sizes[2], body: small, points, width: 768, height: 1024 }), /все опорные/);
});
