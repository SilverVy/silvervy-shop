'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const catalog = require('../server/public/catalog-data.js');
const fit = require('../server/public/fit-engine.js');
const schematic = require('../server/public/fit-schematic.js');
const upper = require('../server/public/fit-schematic-upper.js');

const coat = catalog.getProduct('coat');
const body = { chestCm: 104, waistCm: 82, hipCm: 98 };
const coatResult = fit.evaluate(coat, body, 'intended');
const coatView = schematic.render({ product: coat, size: 'XL', result: coatResult, body });

assert.equal(typeof coatView.svg, 'string');
assert.equal(typeof coatView.copy, 'string');
assert.match(coatView.svg, /svs-garment/);
assert.match(coatView.svg, /svs-sleeve-outline/);
assert.match(coatView.svg, /svs-sleeve-edge/);
assert.match(coatView.svg, /Размер XL/);
assert.match(coatView.copy, /Окружность изделия 138,0 см · в развёртке 69,0 см/);
assert.match(coatView.copy, /Прибавка \+34,0 см/);
assert.match(coatView.copy, /Схема помогает сравнить размеры/);
assert.match(coatView.copy, /Номер у линии совпадает с номером карточки мерки ниже/);

const invalid = schematic.render({
  product: coat,
  size: 'XL',
  result: { status: 'invalid', errors: { chestCm: 'invalid' }, rows: [] },
  body: { chestCm: 'bad' }
});
assert.match(invalid.svg, /svs-garment/);
assert.match(invalid.copy, /Заполните мерки/);
assert.match(invalid.copy, /Окружность изделия 138,0 см/);
assert.match(invalid.copy, /Обхват тела: не указана/);

const trousers = catalog.getProduct('trousers');
const trousersView = schematic.render({
  product: trousers,
  size: 'M',
  result: fit.evaluate(trousers, { waistCm: 84, hipCm: 100 }, 'intended'),
  body: { waistCm: 84, hipCm: 100 }
});
assert.match(trousersView.svg, /svs-garment/);
assert.match(trousersView.copy, /Окружность изделия 72,0 см · в развёртке 36,0 см/);
assert.match(trousersView.copy, /Номер у линии совпадает с номером карточки мерки ниже/);
assert.match(trousersView.copy, /разница между вещью и вашими мерками/);
const small = schematic.render({ product: coat, size: 'XS', result: coatResult, body });
assert.equal(small.svg.match(/scale\(([^)]+)\)/)[1], coatView.svg.match(/scale\(([^)]+)\)/)[1], 'sizes must use a common graphic scale');

const completeBody = {
  heightCm: 178, chestCm: 100, waistCm: 84, hipCm: 100,
  shoulderCm: 45, armLengthCm: 64, upperArmCm: 32, handLengthCm: 19
};
const estimatedFigure = upper.validateFigure(completeBody);
assert.equal(estimatedFigure.valid, true);
assert.equal(estimatedFigure.legLengthCm, 81);
assert.equal(estimatedFigure.legLengthEstimated, true);
assert.equal(upper.validateFigure({ ...completeBody, inseamCm: 80 }).legLengthCm, 80);
assert.equal(upper.validateFigure({ ...completeBody, inseamCm: 80 }).legLengthEstimated, false);
assert.equal(upper.validateFigure({ ...completeBody, shoulderCm: 58, chestCm: 80 }).valid, false);
assert.equal(upper.validateFigure({ ...completeBody, upperArmCm: 45 }).valid, true);
assert.ok(upper.validateFigure({ ...completeBody, upperArmCm: 45 }).fitErrors.upperArmCm,
  'out-of-chart arm circumference does not block a plausible figure');
assert.equal(upper.validateFigure({ ...completeBody, upperArmCm: undefined }).errors.upperArmCm, 'Нужно для фигуры по меркам');

const measuredOutsideSizeChart = {
  heightCm: 170, chestCm: 80, waistCm: 72, hipCm: 80, inseamCm: 65,
  shoulderCm: 34, armLengthCm: 45, upperArmCm: 35, handLengthCm: 14
};
const measuredFigure = upper.validateFigure(measuredOutsideSizeChart);
assert.equal(measuredFigure.valid, true,
  'a complete, geometrically plausible figure remains drawable outside the fitting chart limits');
assert.deepEqual(Object.keys(measuredFigure.fitErrors).sort(),
  ['armLengthCm', 'handLengthCm', 'inseamCm', 'shoulderCm'],
  'size-chart validation remains available independently');
const measuredOutsideChartView = schematic.render({
  product: catalog.getProduct('denim'),
  size: 'M',
  result: fit.evaluate(catalog.getProduct('denim'), measuredOutsideSizeChart),
  body: measuredOutsideSizeChart,
  showPersonModel: true
});
assert.match(measuredOutsideChartView.svg, /svs-has-person/,
  'the filled measurements still render the figure even with no chart-compatible recommendation');
assert.match(measuredOutsideChartView.svg, /часть мерок вне диапазона подбора размера/,
  'the schematic explains that some values cannot be used for size fitting');

const figureView = schematic.render({
  product: coat,
  size: 'M',
  result: fit.evaluate(coat, completeBody),
  body: completeBody,
  showPersonModel: true
});
assert.match(figureView.svg, /svs-person-mode/);
assert.match(figureView.svg, /class="svs-person-body svs-person-torso"/);
assert.match(figureView.svg, /id="svs-person-cover-desktop" clipPathUnits="userSpaceOnUse"/);
assert.doesNotMatch(figureView.svg, /svs-person-arm/,
  'the figure renders with one connected torso-and-arms silhouette');
const shoulderOverlayCss = fs.readFileSync(require.resolve('../server/public/fit-schematic.css'), 'utf8');
assert.match(shoulderOverlayCss,
  /\.sv-schematic-svg\.svs-has-person\s+\.svs-shoulder-seam\s*\{\s*display:\s*none;\s*\}/,
  'garment shoulder construction seams stay visible without the person overlay and do not read as extra arms with it');
assert.match(figureView.copy, /id="showFigureModel"[^>]*checked/);
assert.match(figureView.copy, /Длину ноги оценим по росту: 81,0 см/);
const nonFigureView = schematic.render({
  product: coat,
  size: 'M',
  result: fit.evaluate(coat, completeBody),
  body: completeBody,
  showPersonModel: false
});
const desktopSvg = svg => svg.match(/<svg class="sv-schematic-svg svs-desktop[^>]*>[\s\S]*?<\/svg>/)[0];
const mobileSvg = svg => svg.match(/<svg class="sv-schematic-svg svs-mobile[^>]*>[\s\S]*?<\/svg>/)[0];
assert.equal(
  desktopSvg(figureView.svg).match(/viewBox="([^"]+)"/)[1],
  desktopSvg(nonFigureView.svg).match(/viewBox="([^"]+)"/)[1],
  'person toggle must not change the canvas dimensions'
);
assert.equal(
  desktopSvg(figureView.svg).match(/<g class="svs-garment-scene" transform="([^"]+)"/)[1],
  desktopSvg(nonFigureView.svg).match(/<g class="svs-garment-scene" transform="([^"]+)"/)[1],
  'person toggle must not move or rescale the garment'
);
for (const [label, getSvg] of [['desktop', desktopSvg], ['mobile', mobileSvg]]) {
  assert.equal(getSvg(figureView.svg).match(/viewBox="([^"]+)"/)[1], getSvg(nonFigureView.svg).match(/viewBox="([^"]+)"/)[1],
    `${label} viewBox is stable when person mode changes`);
  assert.equal(
    getSvg(figureView.svg).match(/<g class="svs-garment-scene" transform="([^"]+)"/)[1],
    getSvg(nonFigureView.svg).match(/<g class="svs-garment-scene" transform="([^"]+)"/)[1],
    `${label} garment transform is stable when person mode changes`
  );
}
assert.match(desktopSvg(nonFigureView.svg), /class="svs-garment svs-sleeve-outline svs-sleeve-edge"[^>]*fill="#[0-9a-f]{6}"/i);
assert.doesNotMatch(desktopSvg(nonFigureView.svg), /svs-person-mode/,
  'garment remains opaque and unmodified when person mode is off');
assert.match(desktopSvg(figureView.svg), /class="svs-garment-scene"/);
assert.match(desktopSvg(figureView.svg), /svs-person-mode[^"]*svs-has-person/,
  'a valid person model activates the CSS garment transparency treatment');
assert.match(desktopSvg(figureView.svg), /class="svs-person"[\s\S]*?class="svs-garment-scene"/,
  'the body is painted behind the translucent garment');
const schematicCss = fs.readFileSync(require.resolve('../server/public/fit-schematic.css'), 'utf8');
assert.match(schematicCss, /\.svs-garment\s*\{[^}]*fill-opacity:\s*1;/,
  'the selected garment is opaque by default');
assert.match(schematicCss, /\.svs-has-person\s+\.svs-garment,[\s\S]*?fill-opacity:\s*\.42;/,
  'garment transparency is scoped to a valid visible figure');
assert.match(schematicCss, /\.svs-has-person\s+\.svs-person-torso,[\s\S]*?stroke:\s*none;/,
  'body outlines do not add dark pseudo-seams through the transparent garment');
const expectedUpperMap = [
  ['1', 'chestCm'], ['2', 'waistCm'], ['3', 'hipCm'], ['4', 'shoulderCm'],
  ['5', 'sleeveCm'], ['6', 'lengthCm'], ['7', 'sleeveUpperCm'], ['8', 'cuffCm']
];
const renderedMarkers = [...desktopSvg(figureView.svg).matchAll(
  /<g class="svs-dimension" data-measurement="([^"]+)"[^>]*>([\s\S]*?)<\/g>/g
)].map(([, key, contents]) => ({ key, number: contents.match(/<text[^>]*>(\d+)<\/text>/)?.[1] }));
const renderedCards = [...figureView.copy.matchAll(
  /<li class="sv-schematic-card" data-measurement="([^"]+)">([\s\S]*?)<\/li>/g
)].map(([, key, contents]) => ({ key, number: contents.match(/<span class="sv-schematic-index">(\d+)<\/span>/)?.[1] }));
assert.deepEqual(renderedCards.map(card => card.number), ['1', '2', '3', '4', '5', '6', '7', '8'],
  'measurement cards follow the same order as the schematic markers');
for (const [number, key] of expectedUpperMap) {
  assert.ok(renderedMarkers.some(marker => marker.number === number && marker.key === key),
    `diagram marker ${number} maps to ${key}`);
  assert.ok(renderedCards.some(card => card.number === number && card.key === key),
    `measurement card ${number} maps to ${key}`);
}
assert.match(figureView.copy, /Номер у линии совпадает с номером карточки мерки ниже/,
  'the diagram uses the cards below as the compact measurement key');
for (const number of ['5', '7', '8']) {
  assert.equal([...desktopSvg(figureView.svg).matchAll(new RegExp(`>${number}<\\/text>`, 'g'))].length, 1,
    `sleeve measurement ${number} must be labeled once per visible diagram`);
}
const sleeveBadges = ['5', '7', '8'].map(number => {
  const match = desktopSvg(figureView.svg).match(new RegExp(`<text x="([^"]+)" y="([^"]+)">${number}<\\/text>`));
  return { x: Number(match[1]), y: Number(match[2]) };
});
for (let index = 0; index < sleeveBadges.length - 1; index++) {
  assert.ok(Math.hypot(sleeveBadges[index].x - sleeveBadges[index + 1].x,
    sleeveBadges[index].y - sleeveBadges[index + 1].y) > 12, 'compact sleeve badges need readable separation');
}
const incompleteFigure = schematic.render({
  product: coat,
  size: 'M',
  result: fit.evaluate(coat, { heightCm: 178 }),
  body: { heightCm: 178 },
  showPersonModel: true
});
assert.match(incompleteFigure.svg, /svs-garment/);
assert.match(desktopSvg(incompleteFigure.svg), /svs-person-mode/);
assert.doesNotMatch(desktopSvg(incompleteFigure.svg), /svs-has-person/,
  'invalid or missing measurements keep clothing opaque because no figure is drawn');
assert.doesNotMatch(incompleteFigure.svg, /svs-validation-card/);
assert.doesNotMatch(incompleteFigure.svg, /svs-person-torso/,
  'incomplete measurements do not produce a partial connected figure');

const topProducts = catalog.products.filter(product => product.category === 'tops');
assert.equal(topProducts.length, 6);
assert.equal(new Set(topProducts.map(product => upper.CUTS[product.id].torso)).size, 4);
for (const product of topProducts) {
  const xs = product.sizes[0];
  const xl = product.sizes.at(-1);
  assert.ok(xl.sleeveUpperCm > xs.sleeveUpperCm, `${product.id} sleeve width grades by size`);
  assert.ok(xl.cuffCm > xs.cuffCm, `${product.id} cuff grades by size`);
  for (const garment of product.sizes) {
    const geometry = schematic.makeGeometry(product, garment);
    assert.equal(geometry.sleeves.length, 2);
    assert.match(geometry.outline, /C/);
    assert.ok(geometry.sleeves.every(sleeve => /C/.test(sleeve.path)), `${product.id} sleeves use smooth curves`);
    assert.ok(geometry.sleeves.every(sleeve => /C/.test(sleeve.edge) && !/Z\s*$/.test(sleeve.edge)),
      `${product.id} sleeve edges must not draw a closed line across the shoulder cap`);
    const figure = upper.bodyPaths(completeBody, 81, geometry, garment, product.sleeveFit);
    const shoulderProjection = fit.evaluateSleeve(garment, completeBody, product.sleeveFit).shoulderProjectionCm;
    assert.equal(figure.armGuides.length, 2);
    assert.match(figure.paths, /class="svs-person-body svs-person-torso" d="M[^"]+Z"/,
      `${product.id}: torso and arms form one closed silhouette`);
    assert.ok(figure.legMetrics.thighHalf >= 12.5, `${product.id} legs need a proportionate thigh width`);
    assert.ok(figure.legMetrics.calfHalf > figure.legMetrics.ankleHalf,
      `${product.id} lower legs must taper through the calf rather than render as straight rods`);
    for (const guide of figure.armGuides) {
      const sideIndex = guide.side === -1 ? 0 : 1;
      const sleeve = geometry.sleeves[sideIndex];
      assert.equal(guide.start.x, guide.side * completeBody.shoulderCm / 2,
        `${product.id} body arm anchor is the anatomical shoulder edge`);
      assert.equal(guide.start.y, figure.shoulderEdgeY,
        `${product.id} body arm starts at the torso shoulder datum`);
      const dx = sleeve.axis.end.x - guide.start.x;
      const dy = figure.shoulderY + figure.shoulderDepthCm - 8 + sleeve.axis.end.y - guide.start.y;
      const axisLength = Math.hypot(dx, dy);
      assert.ok(Math.abs(guide.axis.x - dx / axisLength) < 1e-9 &&
        Math.abs(guide.axis.y - dy / axisLength) < 1e-9,
      `${product.id} body arm follows the selected sleeve line`);
      assert.ok(Math.abs(guide.armFromSeamCm - (completeBody.armLengthCm - shoulderProjection)) < 1e-9,
        `${product.id} sleeve alignment must retain measured arm length`);
      assert.ok(Math.abs(guide.armFromShoulderCm - completeBody.armLengthCm) < 1e-9);
      assert.ok(Math.abs(guide.wrist.x - (guide.start.x + guide.axis.x * completeBody.armLengthCm)) < 1e-9);
      assert.ok(Math.abs(guide.wrist.y - (guide.start.y + guide.axis.y * completeBody.armLengthCm)) < 1e-9);
      assert.ok(Math.abs(guide.handEnd.x - (guide.wrist.x + guide.axis.x * completeBody.handLengthCm)) < 1e-9);
      assert.ok(Math.abs(guide.handEnd.y - (guide.wrist.y + guide.axis.y * completeBody.handLengthCm)) < 1e-9);
       assert.equal(guide.elbow.y, guide.axisElbow.y,
         `${product.id}: bent elbow preserves the sleeve-derived arm height`);
       assert.ok(Math.abs(guide.elbow.x - (guide.start.x + (guide.axisElbow.x - guide.start.x) * 0.38)) < 1e-9,
         `${product.id}: upper arm stays close to the torso before turning toward the cuff`);
       assert.ok(guide.side * guide.elbow.x <= guide.side * guide.axisElbow.x,
         `${product.id}: elbow stays closer to the torso while the wrist remains on the measured cuff line`);
      assert.ok(Math.abs(guide.shoulderRadiusCm - completeBody.upperArmCm / (2 * Math.PI)) < 1e-9);
      assert.ok(guide.elbowRadiusCm < guide.shoulderRadiusCm);
    }
    assert.equal(geometry.sleeves[0].axis.start.y, 8 + product.sleeveFit.shoulderDropCm);
    assert.equal(geometry.measurementGeometry.lengthCm.startY, 0);
    assert.equal(geometry.measurementGeometry.lengthCm.endY, garment.lengthCm);
  }
}

console.log('fit-schematic: ok');
