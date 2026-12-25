'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const catalog = require('../server/public/catalog-data.js');
const fit = require('../server/public/fit-engine.js');
const schematic = require('../server/public/fit-schematic.js');
const upper = require('../server/public/fit-schematic-upper.js');
const bottoms = require('../server/public/fit-schematic-bottoms.js');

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
assert.match(trousersView.copy, /Окружность изделия 72,0 см · ширина фронтальной проекции 20,6 см/);
assert.match(trousersView.copy, /Номер у линии совпадает с номером карточки мерки ниже/);
assert.match(trousersView.copy, /разница между вещью и вашими мерками/);

const measuredBottomBody = {
  heightCm: 178, chestCm: 100, waistCm: 84, hipCm: 100,
  thighCm: 46, shoulderCm: 45, armLengthCm: 64, upperArmCm: 32, handLengthCm: 19, inseamCm: 80
};
assert.equal(bottoms.validateFigure(measuredBottomBody).valid, true);
assert.equal(bottoms.validateFigure({ ...measuredBottomBody, inseamCm: undefined }).legLengthCm, 81);
assert.equal(bottoms.validateFigure({ ...measuredBottomBody, inseamCm: undefined }).legLengthEstimated, true);
assert.equal(bottoms.validateFigure({ heightCm: 178, waistCm: 84 }).valid, false);

const bottomProducts = catalog.products.filter(product => product.category === 'bottoms');
assert.deepEqual(bottomProducts.map(product => product.id), ['trousers', 'linen-trousers']);
for (const bottomProduct of bottomProducts) {
  const expectedEase = bottomProduct.id === 'trousers'
    ? { hipCm: [10, 22], thighCm: [12, 20], hipDifferenceCm: 30 }
    : { hipCm: [12, 24], thighCm: [14, 22], hipDifferenceCm: 32 };
  assert.deepEqual(bottomProduct.ease.hipCm, expectedEase.hipCm,
    `${bottomProduct.id}: men's trouser hip ease stays within the designed prototype range`);
  assert.deepEqual(bottomProduct.ease.thighCm, expectedEase.thighCm,
    `${bottomProduct.id}: wide-leg thigh ease uses its designed positive range`);
  for (const garment of bottomProduct.sizes) {
    assert.equal(garment.hipCm - garment.waistCm, expectedEase.hipDifferenceCm,
      `${bottomProduct.id}/${garment.size}: waist-to-hip contour matches its wide-cut profile`);
  }
  const smallBodyFit = fit.evaluate(bottomProduct, { waistCm: 64, hipCm: 80, thighCm: 42 });
  assert.ok(smallBodyFit.recommendedSize,
    `${bottomProduct.id}: a positive-ease size remains available for the smaller profile`);
  assert.ok(smallBodyFit.rows.every(row => !row.tooSmall),
    `${bottomProduct.id}: roomy dimensions are not marked too small`);
}
const screenshotBody = {
  heightCm: 170, chestCm: 80, waistCm: 70, hipCm: 80, thighCm: 42, inseamCm: 70,
  shoulderCm: 36, armLengthCm: 54, upperArmCm: 22, handLengthCm: 16
};
const screenshotBottom = catalog.getProduct('trousers');
const screenshotXs = screenshotBottom.sizes.find(row => row.size === 'XS');
const screenshotFit = fit.evaluate(screenshotBottom, screenshotBody);
const screenshotFigure = bottoms.personPaths(
  screenshotBody, bottoms.validateFigure(screenshotBody), 'XS'
);
const screenshotGeometry = schematic.makeGeometry(screenshotBottom, screenshotXs, screenshotBody);
const screenshotXsView = schematic.render({
  product: screenshotBottom, size: 'XS', result: screenshotFit, body: screenshotBody, showPersonModel: true
});
assert.equal(screenshotFit.rows.find(row => row.size === 'XS').checks.find(check => check.key === 'waistCm').easeCm, 8);
assert.equal(screenshotFit.rows.find(row => row.size === 'XS').checks.find(check => check.key === 'hipCm').easeCm, 28);
assert.equal(screenshotFit.recommendedSize, 'XS');
assert.equal(screenshotFigure.bodyWidths.waistHalf, screenshotBody.waistCm / 5);
assert.equal(screenshotFigure.bodyWidths.hipHalf, screenshotBody.hipCm / 5);
assert.equal(screenshotFigure.legMetrics.thighHalf, screenshotBody.thighCm / Math.PI,
  'the trouser figure leg width uses the measured body thigh circumference');
const largerBodyThigh = { ...screenshotBody, thighCm: 48 };
const largerThighFigure = bottoms.personPaths(
  largerBodyThigh, bottoms.validateFigure(largerBodyThigh), 'S'
);
assert.deepEqual(largerThighFigure.bodyWidths, screenshotFigure.bodyWidths);
assert.ok(largerThighFigure.legMetrics.kneeHalf > screenshotFigure.legMetrics.kneeHalf);
assert.ok(largerThighFigure.legMetrics.calfHalf > screenshotFigure.legMetrics.calfHalf);
assert.ok(largerThighFigure.legMetrics.ankleHalf > screenshotFigure.legMetrics.ankleHalf);
assert.ok(largerThighFigure.legMetrics.kneeHalf - screenshotFigure.legMetrics.kneeHalf <
  (largerThighFigure.legMetrics.thighHalf - screenshotFigure.legMetrics.thighHalf) * 0.5,
  'lower-leg width responds to thigh size more gently than the upper thigh');
assert.notEqual(largerThighFigure.legMetrics.thighHalf, screenshotFigure.legMetrics.thighHalf,
  'changing the thigh measurement changes the upper-leg width');
assert.equal(screenshotFigure.waistY, screenshotBody.heightCm * 0.44,
  'the trouser waistband datum follows the shared 44% body waist landmark');
assert.equal(screenshotGeometry.waistHalf, screenshotXs.waistCm / 5);
assert.equal(screenshotGeometry.hipHalf, screenshotXs.hipCm / 5);
assert.ok(Math.abs(screenshotGeometry.hipHalf - screenshotGeometry.waistHalf - 6) < 1e-9,
  'the 30 cm waist-to-hip circumference difference becomes a 6 cm half-width transition');
assert.match(screenshotXsView.svg, /data-measurement="waistCm"[^>]*data-measurement-value="31\.2"/);
assert.match(screenshotXsView.svg, /data-measurement="hipCm"[^>]*data-measurement-value="43\.2"/);
assert.match(screenshotXsView.copy, /Окружность изделия 78,0 см · ширина фронтальной проекции 31,2 см/);
assert.match(screenshotXsView.copy, /Окружность изделия 108,0 см · ширина фронтальной проекции 43,2 см/);
assert.doesNotMatch(screenshotXsView.svg, /svs-body-fit|svs-body-fit-contour/,
  'the trouser diagram no longer adds separate colored body curves');
assert.ok(Math.abs(screenshotGeometry.waistHalf - screenshotFigure.bodyWidths.waistHalf - 8 / 5) < 1e-9,
  'the mannequin and trouser waist use one projection, so their visible width difference matches the positive ease');
const xsReferencePerson = upper.bodyPaths(
  screenshotBody,
  bottoms.validateFigure(screenshotBody).legLengthCm,
  upper.makeGeometry(catalog.getProduct('shirt'), catalog.getProduct('shirt').sizes.find(row => row.size === 'M')),
  catalog.getProduct('shirt').sizes.find(row => row.size === 'M'),
  catalog.getProduct('shirt').sleeveFit,
  null,
  { waistLevelRatio: 0.44 }
);
const torsoMarkup = paths => paths.match(/<path class="svs-person-body svs-person-torso"[^>]+>/)?.[0];
assert.equal(torsoMarkup(screenshotFigure.paths), torsoMarkup(xsReferencePerson.paths),
  'the trouser view reuses the unchanged upperwear torso and corrected waist level');
assert.notEqual(screenshotFigure.paths, xsReferencePerson.paths,
  'only the trouser figure lower-leg silhouette uses the damped thigh influence');
const upperFigureWithLargerThigh = upper.bodyPaths(
  { ...screenshotBody, thighCm: 48 },
  bottoms.validateFigure(screenshotBody).legLengthCm,
  upper.makeGeometry(catalog.getProduct('shirt'), catalog.getProduct('shirt').sizes.find(row => row.size === 'M')),
  catalog.getProduct('shirt').sizes.find(row => row.size === 'M'),
  catalog.getProduct('shirt').sleeveFit,
  null,
  { waistLevelRatio: 0.44 }
);
assert.equal(upperFigureWithLargerThigh.legMetrics.kneeHalf, xsReferencePerson.legMetrics.kneeHalf);
assert.equal(upperFigureWithLargerThigh.legMetrics.calfHalf, xsReferencePerson.legMetrics.calfHalf);
assert.equal(upperFigureWithLargerThigh.legMetrics.ankleHalf, xsReferencePerson.legMetrics.ankleHalf,
  'the trouser-specific lower-leg coupling leaves upperwear leg geometry alone');
assert.match(screenshotFigure.paths, /svs-person-leg/,
  'the shared figure legs remain unchanged');
const schematicMeasurementY = key => Number(screenshotXsView.svg.match(
  new RegExp(`<g class="svs-dimension" data-measurement="${key}"[^>]*data-line-y1="([^"]+)"`)
)[1]);
assert.ok(schematicMeasurementY('hipCm') - schematicMeasurementY('waistCm') > 10,
  'waist and hip dimension lines stay visually separate in the SVG');
const matchingWaistView = schematic.render({
  product: screenshotBottom, size: 'S',
  result: fit.evaluate(screenshotBottom, { ...screenshotBody, waistCm: 72, hipCm: 82 }),
  body: { ...screenshotBody, waistCm: 72, hipCm: 82 }, showPersonModel: true
});
assert.match(matchingWaistView.svg, /data-measurement-value="32\.8"/,
  'the waist width marker uses the shared /5 projection');
assert.match(matchingWaistView.svg, /data-measurement-value="44\.8"/,
  'the hip width marker uses the shared /5 projection');
const roomierFitBody = { ...screenshotBody, waistCm: 76, hipCm: 82 };
const roomierPreferenceView = schematic.render({
  product: screenshotBottom, size: 'M',
  result: fit.evaluate(screenshotBottom, roomierFitBody, 'roomier'),
  body: roomierFitBody, showPersonModel: true
});
assert.match(roomierPreferenceView.copy, /Цель 14,0–26,0 см/,
  'the hip status uses the selected preference shown in the size table');
  const largeWaistBody = {
  heightCm: 185, chestCm: 80, waistCm: 100, hipCm: 80, thighCm: 48, shoulderCm: 36,
  armLengthCm: 54, upperArmCm: 22, handLengthCm: 16
};
const xlWaistView = schematic.render({
  product: screenshotBottom, size: 'XL',
  result: fit.evaluate(screenshotBottom, largeWaistBody),
  body: largeWaistBody, showPersonModel: true
});
assert.match(xlWaistView.svg, /data-measurement="waistCm"[^>]*data-measurement-value="37\.6"/);
assert.match(xlWaistView.svg, /data-measurement="hipCm"[^>]*data-measurement-value="49\.6"/);
assert.match(xlWaistView.copy, /Прибавка -6,0 см/);
assert.match(xlWaistView.copy, /Прибавка \+44,0 см/);
for (const bottomProduct of bottomProducts) {
  for (const garment of bottomProduct.sizes) {
    const geometry = schematic.makeGeometry(bottomProduct, garment);
    assert.equal(geometry.waistHalf, garment.waistCm / 5,
      `${bottomProduct.id}/${garment.size}: waistband width follows the garment circumference`);
    assert.equal(geometry.hipHalf, garment.hipCm / 5,
      `${bottomProduct.id}/${garment.size}: hip width follows the garment circumference`);
assert.ok(Math.abs((geometry.legOuter - geometry.legInner) - bottoms.thighFrontProjection(garment.thighCm)) < 1e-8,
      `${bottomProduct.id}/${garment.size}: leg width follows the selected thigh measurement`);
    assert.equal(geometry.hemMultiplier, garment.legOpeningCm / garment.thighCm,
      `${bottomProduct.id}/${garment.size}: lower-leg shape follows the charted opening ratio`);
    assert.equal(geometry.hemHalf, geometry.legInner + bottoms.legOpeningFrontProjection(garment.legOpeningCm),
      `${bottomProduct.id}/${garment.size}: hem width uses the same projected opening as the chart`);
    assert.ok(geometry.hemHalf < geometry.legOuter,
      `${bottomProduct.id}/${garment.size}: the reference silhouette tapers slightly toward the hem`);
    assert.ok(geometry.hemHalf < geometry.hipHalf,
      `${bottomProduct.id}/${garment.size}: the hip remains roomier than the hem`);
    assert.ok(geometry.legOuter - geometry.hipHalf <= 6,
      `${bottomProduct.id}/${garment.size}: the outer leg stays close to the hip line`);
    assert.equal(geometry.crotchY, garment.lengthCm - garment.inseamCm,
      `${bottomProduct.id}/${garment.size}: rise is derived from length minus inseam`);
    assert.ok(geometry.crotchY >= 28 && geometry.crotchY <= 30,
      `${bottomProduct.id}/${garment.size}: the selected chart uses a visibly dropped seat`);
    assert.ok(geometry.outline.includes(`L${geometry.seatExtensionHalf} ${geometry.crotchY + 3 + geometry.seatDropCm}`),
      `${bottomProduct.id}/${garment.size}: the seat extension drops below the inseam datum`);
    assert.equal(geometry.seatDropCm, 5);
    assert.ok(geometry.seatExtensionHalf > geometry.legInner);
    assert.doesNotMatch(geometry.outline, /Q0 /,
      `${bottomProduct.id}/${garment.size}: the crotch has no rounded seat curve`);
    assert.ok(geometry.outline.includes('C'), `${bottomProduct.id}/${garment.size}: trouser outline uses smooth curves`);
  }

  const garment = bottomProduct.sizes.find(row => row.size === 'M');
  const bottomGeometry = schematic.makeGeometry(bottomProduct, garment);
  const result = fit.evaluate(bottomProduct, measuredBottomBody);
  const flatView = schematic.render({
    product: bottomProduct, size: 'M', result, body: measuredBottomBody
  });
  const figureView = schematic.render({
    product: bottomProduct, size: 'M', result, body: measuredBottomBody, showPersonModel: true
  });
  const bottomSvg = svg => svg.match(/<svg class="sv-schematic-svg svs-bottoms svs-desktop[^>]*>[\s\S]*?<\/svg>/)[0];
  const flatSvg = bottomSvg(flatView.svg);
  const figureSvg = bottomSvg(figureView.svg);
  const garmentScene = svg => svg.match(/<g class="svs-garment-scene" transform="([^"]+)">([\s\S]*?)<\/g>/);
  assert.match(flatView.copy, /id="showFigureModel"/, `${bottomProduct.id}: the figure checkbox is available`);
  assert.match(figureView.copy, /id="showFigureModel"[^>]*checked/, `${bottomProduct.id}: the checkbox reflects the selected view`);
  assert.match(figureSvg, /svs-person-mode[^"]*svs-has-person/,
    `${bottomProduct.id}: valid measurements render a person under the garment`);
  assert.match(figureSvg, /svs-person-body svs-person-torso/);
  assert.match(figureSvg, /svs-person-body svs-person-leg/);
  assert.match(figureSvg, /svs-bottom-waistband/);
  assert.match(figureSvg, /svs-bottom-loop/);
  assert.match(figureSvg, /svs-bottom-pleat/);
  assert.doesNotMatch(figureSvg, /svs-bottom-fly/,
    `${bottomProduct.id}: no extra curved line is drawn through the seat`);
  assert.doesNotMatch(figureSvg, /svs-bottom-crease/,
    `${bottomProduct.id}: no decorative seam strokes cross the seat or trouser legs`);
  assert.match(figureSvg, /svs-bottom-pocket/);
  assert.match(figureSvg, /svs-bottom-button/);
  assert.equal(
    (figureSvg.match(/svs-bottom-pleat/g) || []).length,
    bottomProduct.id === 'trousers' ? 4 : 2,
    `${bottomProduct.id}: front pleats match the selected trouser design`
  );
  assert.ok(figureSvg.indexOf('class="svs-person"') < figureSvg.indexOf('class="svs-garment-scene"'),
    `${bottomProduct.id}: the model is behind the trouser overlay`);
  assert.equal(garmentScene(flatSvg)[2].match(/class="svs-garment" d="([^"]+)"/)[1],
    garmentScene(figureSvg)[2].match(/class="svs-garment" d="([^"]+)"/)[1],
    `${bottomProduct.id}: the selected-size outline keeps its chart-derived dimensions`);
  const figureScale = Number(garmentScene(figureSvg)[1].match(/scale\(([^)]+)\)/)[1]);
  const sizeScales = bottomProduct.sizes.map(sizeRow => {
    const sizeView = schematic.render({
      product: bottomProduct, size: sizeRow.size,
      result: fit.evaluate(bottomProduct, measuredBottomBody),
      body: measuredBottomBody, showPersonModel: true
    });
    return Number(garmentScene(bottomSvg(sizeView.svg))[1].match(/scale\(([^)]+)\)/)[1]);
  });
  assert.ok(sizeScales.every(scale => scale === figureScale),
    `${bottomProduct.id}: garment length keeps a common scale across all sizes`);
  const widerWaistBody = { ...measuredBottomBody, waistCm: measuredBottomBody.waistCm + 4 };
  const widerWaistView = schematic.render({
    product: bottomProduct, size: 'M',
    result: fit.evaluate(bottomProduct, widerWaistBody),
    body: widerWaistBody, showPersonModel: true
  });
  assert.equal(
    Number(garmentScene(bottomSvg(widerWaistView.svg))[1].match(/scale\(([^)]+)\)/)[1]),
    figureScale,
    `${bottomProduct.id}: changing waist does not scale the chest or shorten the whole figure`
  );
  const upperGarment = catalog.getProduct('shirt').sizes.find(row => row.size === 'M');
  const expectedPerson = upper.bodyPaths(
    measuredBottomBody,
    bottoms.validateFigure(measuredBottomBody).legLengthCm,
    upper.makeGeometry(catalog.getProduct('shirt'), upperGarment),
    upperGarment,
    catalog.getProduct('shirt').sleeveFit,
    null,
    { waistLevelRatio: 0.44, thighAffectsLowerLeg: true }
  );
  const bottomPersonPaths = bottoms.personPaths(measuredBottomBody, bottoms.validateFigure(measuredBottomBody), 'M').paths;
  assert.deepEqual(
    [...bottomPersonPaths.matchAll(/<path class="svs-person-body svs-person-leg" d="([^"]+)"/g)].map(match => match[1]),
    [...expectedPerson.paths.matchAll(/<path class="svs-person-body svs-person-leg" d="([^"]+)"/g)].map(match => match[1]),
    `${bottomProduct.id}: the trouser comparison leaves shared figure leg geometry unchanged`
  );
  assert.equal(bottomPersonPaths, expectedPerson.paths,
    `${bottomProduct.id}: trousers reuse the same waist-corrected mannequin as upperwear`);
  const garmentTranslateY = Number(garmentScene(figureSvg)[1].match(/translate\([^ ]+ ([^)]+)\)/)[1]);
  const bodyTranslateY = Number(figureSvg.match(/class="svs-person-scene" transform="translate\([^ ]+ ([^)]+)\)/)[1]);
  const bodyWaistLevel = measuredBottomBody.heightCm * 0.44;
  const bodyHipLevel = measuredBottomBody.heightCm * 0.49;
  assert.ok(Math.abs(garmentTranslateY - (bodyTranslateY + bodyWaistLevel * figureScale)) < 1e-8,
    `${bottomProduct.id}: the garment waistband aligns with the mannequin waist`);
  assert.ok(Math.abs(bottomGeometry.hipY - (bodyHipLevel - bodyWaistLevel)) < 1e-8,
    `${bottomProduct.id}: garment and mannequin hip landmarks share the same vertical offset`);
  assert.ok(bottomGeometry.hipY >= 8 && bottomGeometry.hipY <= 10,
    `${bottomProduct.id}: hip and waist construction lines remain visibly separated`);
  assert.match(figureSvg, /размеры брюк — учебные данные/);
  const dimensionMap = new Map([...figureSvg.matchAll(
    /<g class="svs-dimension" data-measurement="([^"]+)"[^>]*data-line-length="([^"]+)" data-measurement-value="([^"]+)"/g
  )].map(([, key, lineLength, value]) => [key, { lineLength: Number(lineLength), value: Number(value) }]));
  assert.deepEqual([...dimensionMap.keys()], ['waistCm', 'hipCm', 'thighCm', 'inseamCm', 'lengthCm', 'legOpeningCm']);
  assert.equal(dimensionMap.get('waistCm').value, Math.round(garment.waistCm * 0.4 * 10) / 10);
  assert.equal(dimensionMap.get('hipCm').value, Math.round(garment.hipCm * 0.4 * 10) / 10);
  assert.equal(dimensionMap.get('thighCm').value, Math.round(bottoms.thighFrontProjection(garment.thighCm) * 10) / 10);
  assert.equal(dimensionMap.get('inseamCm').value, garment.inseamCm);
  assert.equal(dimensionMap.get('lengthCm').value, garment.lengthCm);
  assert.equal(dimensionMap.get('legOpeningCm').value, garment.legOpeningCm);
  assert.match(figureView.copy, /не участвует в подборе размера/);
  assert.ok(Math.abs(dimensionMap.get('inseamCm').lineLength - garment.inseamCm * figureScale) < 1e-8,
    `${bottomProduct.id}: the inset marker length equals the chart inseam`);
  assert.ok(Math.abs(dimensionMap.get('lengthCm').lineLength - garment.lengthCm * figureScale) < 1e-8,
    `${bottomProduct.id}: the length marker equals the chart garment length`);
  assert.ok(Math.abs(dimensionMap.get('legOpeningCm').lineLength -
    bottoms.legOpeningFrontProjection(garment.legOpeningCm) * figureScale) < 1e-8,
    `${bottomProduct.id}: schematic hem width uses the charted derived opening`);

  const incomplete = schematic.render({
    product: bottomProduct, size: 'M', result, body: { waistCm: 84 }, showPersonModel: true
  });
  assert.match(bottomSvg(incomplete.svg), /svs-person-mode/);
  assert.doesNotMatch(bottomSvg(incomplete.svg), /svs-has-person/,
    `${bottomProduct.id}: incomplete measurements do not produce a partial person`);
  assert.match(bottomSvg(incomplete.svg), /Недопустимые мерки — фигура скрыта/);
  assert.equal(bottoms.validateFigure({ ...measuredBottomBody, thighCm: undefined }).errors.thighCm,
    'Нужно для фигуры и оценки брюк');
  const outOfRangeBody = { ...measuredBottomBody, inseamCm: 95 };
  const outOfRange = schematic.render({
    product: bottomProduct, size: 'M',
    result: fit.evaluate(bottomProduct, outOfRangeBody),
    body: outOfRangeBody, showPersonModel: true
  });
  assert.doesNotMatch(bottomSvg(outOfRange.svg), /svs-has-person/,
    `${bottomProduct.id}: an out-of-range measurement hides the person`);
  assert.match(bottomSvg(outOfRange.svg), /Недопустимые мерки — фигура скрыта/,
    `${bottomProduct.id}: the diagram explains why the person is hidden`);
}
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
assert.equal(upper.validateFigure({ ...completeBody, upperArmCm: 45 }).valid, false);
assert.ok(upper.validateFigure({ ...completeBody, upperArmCm: 45 }).errors.upperArmCm,
  'out-of-range fields block the mannequin and explain the invalid value');
assert.equal(upper.validateFigure({ ...completeBody, upperArmCm: undefined }).errors.upperArmCm, 'Нужно для фигуры по меркам');

const localWaistBody = {
  heightCm: 170, chestCm: 80, waistCm: 70, hipCm: 80,
  shoulderCm: 36, armLengthCm: 54, upperArmCm: 22, handLengthCm: 16
};
const waistTestGarment = coat.sizes.find(size => size.size === 'M');
const waistTestGeometry = upper.makeGeometry(coat, waistTestGarment);
const waistFigure = upper.bodyPaths(
  localWaistBody, 77.4, waistTestGeometry, waistTestGarment, coat.sleeveFit
);
const abdomenFigure = upper.bodyPaths(
  { ...localWaistBody, waistCm: 100 }, 77.4,
  waistTestGeometry, waistTestGarment, coat.sleeveFit
);
assert.equal(abdomenFigure.bodyWidths.chestHalf, waistFigure.bodyWidths.chestHalf,
  'changing waist leaves the measured chest width unchanged');
assert.equal(abdomenFigure.bodyWidths.hipHalf, waistFigure.bodyWidths.hipHalf,
  'changing waist leaves the measured hip width unchanged');
assert.equal(abdomenFigure.bodyWidths.waistHalf - waistFigure.bodyWidths.waistHalf, 6,
  'waist changes only its own circumference-derived width');

const measuredOutsideSizeChart = {
  heightCm: 170, chestCm: 80, waistCm: 72, hipCm: 80, inseamCm: 65,
  shoulderCm: 34, armLengthCm: 45, upperArmCm: 35, handLengthCm: 14
};
const measuredFigure = upper.validateFigure(measuredOutsideSizeChart);
assert.equal(measuredFigure.valid, false,
  'any supplied measurement outside its allowed range blocks the mannequin');
assert.deepEqual(Object.keys(measuredFigure.fitErrors).sort(),
  ['armLengthCm', 'handLengthCm', 'shoulderCm'],
  'body inseam is excluded from size-fit validation');
assert.deepEqual(Object.keys(measuredFigure.errors).sort(),
  ['armLengthCm', 'handLengthCm', 'inseamCm', 'shoulderCm'],
  'figure validation still checks body inseam ranges');
const measuredOutsideChartView = schematic.render({
  product: catalog.getProduct('denim'),
  size: 'M',
  result: fit.evaluate(catalog.getProduct('denim'), measuredOutsideSizeChart),
  body: measuredOutsideSizeChart,
  showPersonModel: true
});
assert.doesNotMatch(measuredOutsideChartView.svg, /svs-has-person/,
  'the figure stays hidden when any supplied value is outside the supported range');
assert.match(measuredOutsideChartView.svg, /фигура не построена/,
  'the schematic explains why the figure was not drawn');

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
