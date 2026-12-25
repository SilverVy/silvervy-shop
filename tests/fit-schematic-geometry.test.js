'use strict';

const assert = require('node:assert/strict');
const catalog = require('../server/public/catalog-data');
const upper = require('../server/public/fit-schematic-upper');

const products = catalog.products.filter(product => product.category === 'tops');
assert.equal(products.length, 6, 'all six upperwear cuts are covered');

const collarTypes = {
  coat: 'lapel', bomber: 'bomber', trench: 'trench',
  denim: 'shirt', shirt: 'shirt', linen: 'camp'
};
for (const [productId, collarType] of Object.entries(collarTypes)) {
  const product = products.find(item => item.id === productId);
  const garment = product.sizes.find(item => item.size === 'M');
  const geometry = upper.makeGeometry(product, garment);
  const collarHalf = Math.min(7.2, geometry.shoulder / 2 * 0.23);
  let expectedCollar;
  if (collarType === 'bomber') {
    const compactTipY = -7 + collarHalf * 1.45;
    expectedCollar = `<path class="svs-collar-detail svs-bomber-collar" d="M${-collarHalf} -7 L${-collarHalf * 0.34} -5.5 L${-collarHalf * 0.48} ${compactTipY} L${-collarHalf * 1.08} -1.2 Q${-collarHalf * 1.13} -4.5 ${-collarHalf} -7 Z M${collarHalf} -7 L${collarHalf * 0.34} -5.5 L${collarHalf * 0.48} ${compactTipY} L${collarHalf * 1.08} -1.2 Q${collarHalf * 1.13} -4.5 ${collarHalf} -7 Z"/>`;
  } else if (collarType === 'camp') {
    const campTipY = -7 + collarHalf * 2.2;
    const outerDropY = -7 + collarHalf * 0.85;
    expectedCollar = `<path class="svs-collar-detail svs-camp-collar" d="M${-collarHalf} -7 C${-collarHalf * 1.1} -6.4 ${-collarHalf * 1.24} ${outerDropY} ${-collarHalf * 1.2} ${outerDropY} L${-collarHalf * 0.36} ${campTipY} L${-collarHalf * 0.18} -1 L${-collarHalf * 0.46} -5 Z M${collarHalf} -7 C${collarHalf * 1.1} -6.4 ${collarHalf * 1.24} ${outerDropY} ${collarHalf * 1.2} ${outerDropY} L${collarHalf * 0.36} ${campTipY} L${collarHalf * 0.18} -1 L${collarHalf * 0.46} -5 Z"/>`;
  } else if (collarType === 'lapel' || collarType === 'trench') {
    expectedCollar = `<path class="svs-collar-detail" d="M${-collarHalf} -7 Q${-collarHalf - 1} -1 ${-collarHalf - 4} 4 L-2 16 L-6 4 Z M${collarHalf} -7 Q${collarHalf + 1} -1 ${collarHalf + 4} 4 L2 16 L6 4 Z"/>`;
  } else {
    expectedCollar = `<path class="svs-collar-detail" d="M${-collarHalf} -7 L-2 -3 L-5 8 L${-collarHalf - 3} 1 Z M${collarHalf} -7 L2 -3 L5 8 L${collarHalf + 3} 1 Z"/>`;
  }
  assert.equal(geometry.cut.collar, collarType,
    `${productId}: schematic collar mapping matches its intended construction`);
  assert.ok(geometry.details.startsWith(expectedCollar),
    `${productId}: rendered collar detail is the expected ${collarType} construction`);
  if (productId === 'bomber' || productId === 'linen') {
    assert.doesNotMatch(geometry.details, /svs-stand-collar/,
      `${productId}: folded collar is not rendered as a raised stand band`);
  }
}

const body = {
  heightCm: 178, chestCm: 100, waistCm: 84, hipCm: 100,
  shoulderCm: 45, armLengthCm: 64, upperArmCm: 32, handLengthCm: 19
};
const figureGeometry = upper.makeGeometry(products[0], products[0].sizes[2]);
const baselineFigure = upper.bodyPaths(body, 81, figureGeometry, products[0].sizes[2], products[0].sleeveFit);
assert.equal(baselineFigure.shoulderY, body.heightCm * 0.225);
assert.equal(baselineFigure.waistY, body.heightCm * 0.405,
  'upperwear retains its existing figure waist position');
assert.equal(baselineFigure.headTop, baselineFigure.shoulderY - body.heightCm * 0.15);
assert.equal(baselineFigure.headBottom, baselineFigure.shoulderY - body.heightCm * 0.025);
assert.equal(baselineFigure.crotchY, body.heightCm - 81,
  'leg proportion remains anchored to supplied or estimated inseam');
assert.equal(baselineFigure.kneeY, baselineFigure.crotchY + 81 * 0.47);
assert.equal(baselineFigure.footY, body.heightCm);
assert.equal(baselineFigure.calfY, baselineFigure.crotchY + 81 * 0.72);
assert.equal(baselineFigure.ankleY, baselineFigure.crotchY + 81 * 0.94);
const loweredWaistFigure = upper.bodyPaths(
  body, 81, figureGeometry, products[0].sizes[2], products[0].sleeveFit, null, { waistLevelRatio: 0.44 }
);
assert.equal(loweredWaistFigure.waistY, body.heightCm * 0.44,
  'the trouser-specific waist can move lower without changing the upperwear default');
assert.equal(loweredWaistFigure.bodyWidths.waistHalf, baselineFigure.bodyWidths.waistHalf,
  'moving the waist landmark does not falsify the measured waist circumference');
assert.equal(loweredWaistFigure.shoulderY, baselineFigure.shoulderY);
const legPaths = [...baselineFigure.paths.matchAll(
  /class="svs-person-body svs-person-leg" d="([^"]+)"/g
)].map(([, path]) => path);
assert.equal(legPaths.length, 2, 'front view has two separate leg silhouettes');
const pathCoordinates = path => [...path.matchAll(/-?\d+(?:\.\d+)?/g)].map(match => Number(match[0]));
const cubicPoint = (p0, p1, p2, p3, t) => {
  const u = 1 - t;
  return {
    x: u ** 3 * p0.x + 3 * u ** 2 * t * p1.x + 3 * u * t ** 2 * p2.x + t ** 3 * p3.x,
    y: u ** 3 * p0.y + 3 * u ** 2 * t * p1.y + 3 * u * t ** 2 * p2.y + t ** 3 * p3.y
  };
};
const leftLegCoordinates = pathCoordinates(legPaths[0]);
const rightLegCoordinates = pathCoordinates(legPaths[1]);
assert.equal(leftLegCoordinates.length, rightLegCoordinates.length);
for (let index = 0; index < leftLegCoordinates.length; index += 2) {
  assert.equal(leftLegCoordinates[index], -rightLegCoordinates[index],
    'left and right leg x coordinates mirror exactly around the centerline');
  assert.equal(leftLegCoordinates[index + 1], rightLegCoordinates[index + 1],
    'left and right leg landmarks share the same vertical coordinates');
}
assert.equal(Math.max(...leftLegCoordinates.filter((_, index) => index % 2 === 1)), body.heightCm,
  'foot contour reaches, but does not sink below, the figure baseline');
assert.ok(baselineFigure.legMetrics.thighHalf > baselineFigure.legMetrics.kneeHalf);
assert.ok(baselineFigure.legMetrics.kneeHalf > baselineFigure.legMetrics.calfHalf);
assert.ok(baselineFigure.legMetrics.calfHalf > baselineFigure.legMetrics.ankleHalf);
assert.ok(baselineFigure.legMetrics.innerRootHalf < baselineFigure.legMetrics.innerThighHalf &&
  baselineFigure.legMetrics.innerThighHalf < baselineFigure.legMetrics.thighHalf * 0.2,
'inner thighs stay close together at the pelvis instead of opening into a wide V');
const largerHipFigure = upper.bodyPaths(
  { ...body, hipCm: 116 }, 81, figureGeometry, products[0].sizes[2], products[0].sleeveFit
);
assert.ok(largerHipFigure.legMetrics.thighHalf > baselineFigure.legMetrics.thighHalf,
  'illustrative thigh width scales with hip circumference');
assert.ok(largerHipFigure.legMetrics.calfHalf > baselineFigure.legMetrics.calfHalf,
  'illustrative calf width scales with hip circumference');
const tallerFigure = upper.bodyPaths(
  { ...body, heightCm: 188 }, 85.55, figureGeometry, products[0].sizes[2], products[0].sleeveFit
);
assert.ok(tallerFigure.legMetrics.thighHalf > baselineFigure.legMetrics.thighHalf,
  'illustrative leg width scales with height while leg length remains independently supplied');
const sampleBody = {
  chestCm: 80, waistCm: 72, hipCm: 80, heightCm: 170, inseamCm: 70,
  shoulderCm: 50, armLengthCm: 54, handLengthCm: 16, upperArmCm: 35
};
const sampleFigure = upper.bodyPaths(
  sampleBody, sampleBody.inseamCm, figureGeometry, products[0].sizes[2], products[0].sleeveFit
);
assert.deepEqual(sampleFigure.bodyWidths, {
  chestHalf: 16, waistHalf: 14.4, hipHalf: 16
}, 'the sample body uses conservative illustrative front half-widths of circumference / 5');
assert.ok(Math.abs(sampleFigure.legMetrics.thighHalf - 12.530337078651685) < 1e-9,
  'the 170 cm / 80 cm hip sample is no longer forced up by the old 18 cm thigh floor');
assert.ok(sampleFigure.legMetrics.thighHalf < 18);
assert.ok(sampleFigure.legMetrics.calfHalf > 9.7 && sampleFigure.legMetrics.ankleHalf > 7.2);
assert.ok(sampleFigure.legMetrics.ankleHalf / sampleFigure.legMetrics.calfHalf > 0.7,
  'the illustrative ankle-to-calf transition is less abrupt than the former 0.42 thigh ratio');
assert.equal(sampleFigure.kneeY, 132.9);
assert.equal(sampleFigure.calfY, 150.4);
assert.equal(sampleFigure.ankleY, 165.8);

for (const product of products) {
  const sizeGeometries = product.sizes.map(garment => upper.makeGeometry(product, garment));
  assert.equal(new Set(sizeGeometries.map(geometry => geometry.cut.sleeve)).size, 1);
  for (const [index, geometry] of sizeGeometries.entries()) {
    const garment = product.sizes[index];
    assert.equal((geometry.outline.match(/\bM\b/g) || []).length, 1,
      `${product.id} ${garment.size}: exterior garment contour has one start`);
    assert.equal((geometry.outline.match(/\bZ\b/g) || []).length, 1,
      `${product.id} ${garment.size}: exterior garment contour closes once`);
    assert.match(geometry.outline, /C[\s-]/, `${product.id} uses smooth construction curves`);
    assert.equal(geometry.sleeves.length, 2);
    assert.ok(geometry.outline.includes(geometry.sleeves[0].perimeter) &&
      geometry.outline.includes(geometry.sleeves[1].reversePerimeter),
    `${product.id} ${garment.size}: both sleeves are part of the same exterior contour`);
    assert.equal((geometry.details.match(/class="svs-shoulder-seam"/g) || []).length, 2,
      `${product.id} ${garment.size}: one shoulder seam is drawn per side`);
    assert.equal((geometry.details.match(/class="svs-armhole-seam"/g) || []).length, 2,
      `${product.id} ${garment.size}: one sleeve-to-bodice seam is drawn per side`);
    assert.match(geometry.details, /svs-cuff-line/,
      `${product.id} ${garment.size}: legitimate cuff construction detail remains`);
    assert.ok(geometry.sleeves.every(sleeve => /C/.test(sleeve.perimeter)),
      `${product.id} ${garment.size}: sleeve cap and underarm transitions are curved`);
    for (const sleeve of geometry.sleeves) {
      const side = sleeve.axis.start.x < 0 ? -1 : 1;
      const seam = sleeve.armholeSeam.match(/^M(-?[\d.]+) (-?[\d.]+) C(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+)$/);
      assert.ok(seam, `${product.id} ${garment.size}: armhole seam is a single cubic from shoulder to underarm`);
      const seamValues = seam.slice(1).map(Number);
      assert.ok(Math.abs(seamValues[0] - sleeve.axis.start.x) < 1e-9 &&
        Math.abs(seamValues[1] - sleeve.axis.start.y) < 1e-9 &&
        Math.abs(seamValues[6] - sleeve.underarm.x) < 1e-9 &&
        Math.abs(seamValues[7] - sleeve.underarm.y) < 1e-9,
      `${product.id} ${garment.size}: armhole seam endpoints follow calculated shoulder and underarm`);
      assert.ok(Math.abs(seamValues[2] - sleeve.seamControl1.x) < 1e-9 &&
        Math.abs(seamValues[3] - sleeve.seamControl1.y) < 1e-9 &&
        Math.abs(seamValues[4] - sleeve.seamControl2.x) < 1e-9 &&
        Math.abs(seamValues[5] - sleeve.seamControl2.y) < 1e-9,
      `${product.id} ${garment.size}: seam uses its calculated inset controls`);
      assert.ok(side * sleeve.seamControl1.x < side * sleeve.axis.start.x &&
        side * sleeve.seamControl2.x < side * sleeve.axis.start.x &&
        side * sleeve.capA.x > side * sleeve.axis.start.x &&
        side * sleeve.capB.x > side * sleeve.axis.start.x,
      `${product.id} ${garment.size}: armhole seam sits inside, distinct from the external sleeve cap`);
      assert.ok(!geometry.outline.includes(sleeve.armholeSeam),
        `${product.id} ${garment.size}: internal seam is not a duplicated perimeter segment`);
      const innerControlX = side * sleeve.underarmInnerControl.x;
      assert.ok(innerControlX >= side * sleeve.axis.start.x - 1e-9 &&
        innerControlX <= side * sleeve.underarm.x + 1e-9,
      `${product.id} ${garment.size}: inner sleeve control stays on its own side between shoulder and underarm`);
      const transition = sleeve.underarmTransition;
      assert.deepEqual(transition.from, sleeve.underarm);
      assert.deepEqual(transition.to, { x: side * geometry.chestHalf, y: geometry.chestY });
      const transitionPath = `C ${transition.control1.x} ${transition.control1.y} ${transition.control2.x} ${transition.control2.y} ${transition.to.x} ${transition.to.y}`;
      const reverseTransitionPath = `C ${transition.control2.x} ${transition.control2.y} ${transition.control1.x} ${transition.control1.y} ${transition.from.x} ${transition.from.y}`;
      assert.ok(geometry.outline.includes(side < 0 ? transitionPath : reverseTransitionPath),
        `${product.id} ${garment.size}: exterior outline uses the tested underarm transition`);
      let previous = transition.from;
      for (let step = 1; step <= 20; step++) {
        const current = cubicPoint(
          transition.from, transition.control1, transition.control2, transition.to, step / 20
        );
        assert.ok(side * (current.x - previous.x) >= -1e-9,
          `${product.id} ${garment.size}: underarm-to-chest transition never doubles back across the side`);
        const verticalDirection = Math.sign(transition.to.y - transition.from.y);
        assert.ok(verticalDirection * (current.y - previous.y) >= -1e-9,
          `${product.id} ${garment.size}: underarm-to-chest transition is vertically monotonic`);
        previous = current;
      }
      assert.deepEqual(sleeve.upperMarker, {
        a: sleeve.upperSection.outer,
        b: sleeve.upperSection.inner
      }, `${product.id} ${garment.size}: upper-sleeve measure follows its actual cross-section`);
      assert.ok(sleeve.capA.y >= sleeve.axis.start.y && sleeve.capB.y >= sleeve.axis.start.y,
        `${product.id} ${garment.size}: sleeve cap controls never rise above the dropped shoulder seam`);
      const incoming = { x: side * geometry.shoulder / 2 * 0.16, y: 1 };
      const outgoing = {
        x: sleeve.capA.x - sleeve.axis.start.x,
        y: sleeve.capA.y - sleeve.axis.start.y
      };
      const tangentCosine = (incoming.x * outgoing.x + incoming.y * outgoing.y) /
        (Math.hypot(incoming.x, incoming.y) * Math.hypot(outgoing.x, outgoing.y));
      assert.ok(tangentCosine > 0.8,
        `${product.id} ${garment.size}: neckline-to-cap shoulder tangents transition smoothly`);
    }
    for (const compact of [false, true]) {
      const figureSvg = upper.sceneSvg({
        geometry, product, garment, size: garment.size, compact,
        body, showPersonModel: true
      });
      const clipId = `svs-person-cover-${compact ? 'mobile' : 'desktop'}`;
      assert.match(figureSvg, new RegExp(`<clipPath id="${clipId}" clipPathUnits="userSpaceOnUse">`),
        `${product.id} ${garment.size}: integrated figure is clipped to the selected garment and cuff`);
      assert.match(figureSvg, new RegExp(`class="svs-person-body svs-person-torso" clip-path="url\\(#${clipId}\\)"`),
        `${product.id} ${garment.size}: the connected torso-and-arms path uses that clip`);
      const clipContents = figureSvg.match(new RegExp(`<clipPath id="${clipId}"[^>]*>([\\s\\S]*?)<\\/clipPath>`))?.[1] || '';
      assert.equal((clipContents.match(/<path d=/g) || []).length, 3,
        `${product.id} ${garment.size}: body clip uses the garment silhouette and two measured cuff regions`);
      assert.doesNotMatch(figureSvg, /svs-person-arm/,
        `${product.id} ${garment.size}: no detached arm path or shoulder cap remains`);
      assert.equal((figureSvg.match(/class="svs-person-body svs-person-torso"/g) || []).length, 1,
        `${product.id} ${garment.size}: torso and arms render as one continuous silhouette`);
      assert.ok(figureSvg.indexOf('class="svs-person-torso"') < figureSvg.indexOf('class="svs-garment-scene"'),
        `${product.id} ${garment.size}: garment overlays the integrated figure`);
    }
    const svg = upper.sceneSvg({
      geometry, product, garment, size: garment.size, compact: false,
      body, showPersonModel: false
    });
    assert.match(svg, /class="svs-garment svs-sleeve-outline svs-sleeve-edge"/,
      `${product.id} ${garment.size}: unified garment renders in the size diagram`);
    assert.equal((svg.match(/class="svs-armhole-seam"/g) || []).length, 2,
      `${product.id} ${garment.size}: rendered diagram includes both calculated armhole seams`);
    assert.equal((svg.match(/class="svs-shoulder-seam"/g) || []).length, 2,
      `${product.id} ${garment.size}: each side has one visible garment shoulder seam`);
  }
  assert.notEqual(sizeGeometries[0].sleeves[0].underarm.y, sizeGeometries.at(-1).sleeves[0].underarm.y,
    `${product.id}: armhole curve grades with garment size`);
  assert.notEqual(sizeGeometries[0].sleeves[0].armholeSeam, sizeGeometries.at(-1).sleeves[0].armholeSeam,
    `${product.id}: seam follows the size-graded shoulder and underarm geometry`);
}

const coat = products.find(product => product.id === 'coat');
const coatM = upper.makeGeometry(coat, coat.sizes.find(size => size.size === 'M'));
const figure = upper.bodyPaths(body, 81, coatM, coat.sizes.find(size => size.size === 'M'), coat.sleeveFit);
assert.ok(figure.shoulderEdgeY > figure.neckBottomY,
  'person shoulders slope down from the shortened neck toward armhole');
assert.equal(figure.neckBottomY - figure.shoulderY, 3,
  'person neck is kept short instead of descending into the shoulder');
const figureSvg = upper.sceneSvg({
  geometry: coatM, product: coat, garment: coat.sizes.find(size => size.size === 'M'),
  size: 'M', compact: false, body, showPersonModel: true
});
assert.ok(figureSvg.indexOf('class="svs-person-torso"') < figureSvg.indexOf('class="svs-garment-scene"'),
  'the complete torso-and-arms silhouette is painted beneath the garment');
assert.match(figureSvg, /id="svs-person-cover-desktop" clipPathUnits="userSpaceOnUse"/,
  'the connected body silhouette is constrained to the coat and calculated cuff regions');
assert.match(figureSvg, /class="svs-person-body svs-person-torso" clip-path="url\(#svs-person-cover-desktop\)"/,
  'the connected silhouette uses the measured garment clip');
assert.doesNotMatch(figureSvg, /svs-person-arm/,
  'integrated silhouette has no independent shoulder cap');
assert.ok(figureSvg.includes('svs-person-body svs-person-torso') &&
  figureSvg.includes('svs-person-body svs-person-head'),
  'the connected torso-and-arms contour and head remain part of the person model');
assert.equal((figureSvg.match(/class="svs-garment svs-sleeve-outline svs-sleeve-edge"/g) || []).length, 1,
  'person mode still uses exactly one continuous garment silhouette');

for (const shoulderCm of [38, 45, 55]) {
  const bodyAtShoulder = { ...body, shoulderCm };
  const person = upper.bodyPaths(
    bodyAtShoulder, 81, coatM, coat.sizes.find(size => size.size === 'M'), coat.sleeveFit
  );
  const expectedDepth = Math.max(7, Math.min(9.5, shoulderCm * 0.18));
  assert.equal(person.shoulderDepthCm, expectedDepth,
    `body shoulder depth responds to shoulder breadth ${shoulderCm} cm`);
  assert.equal(person.shoulderEdgeY, person.shoulderY + expectedDepth);
}

for (const product of products) {
  for (const garment of product.sizes) {
    const geometry = upper.makeGeometry(product, garment);
    const person = upper.bodyPaths(body, 81, geometry, garment, product.sleeveFit);
    assert.equal(person.armGuides.length, 2);
    for (const guide of person.armGuides) {
      const sideIndex = guide.side === -1 ? 0 : 1;
      const sleeve = geometry.sleeves[sideIndex];
      assert.equal(guide.start.x, guide.side * Number(body.shoulderCm) / 2,
        `${product.id} ${garment.size}: arm begins at the anatomical shoulder edge`);
      assert.equal(guide.start.y, person.shoulderEdgeY,
        `${product.id} ${garment.size}: arm begins at the torso shoulder datum`);
      const dx = sleeve.axis.end.x - guide.start.x;
      const dy = person.shoulderY + person.shoulderDepthCm - 8 + sleeve.axis.end.y - guide.start.y;
      const length = Math.hypot(dx, dy);
      assert.ok(Math.abs(guide.axis.x - dx / length) < 1e-9 &&
        Math.abs(guide.axis.y - dy / length) < 1e-9,
      `${product.id} ${garment.size}: arm follows the selected sleeve axis`);
      assert.ok(Math.abs(guide.shoulderRadiusCm - Number(body.upperArmCm) / (2 * Math.PI)) < 1e-9,
        `${product.id} ${garment.size}: shoulder width uses the full illustrative arm radius`);
      assert.ok(guide.elbowRadiusCm < guide.shoulderRadiusCm &&
        guide.elbowRadiusCm > guide.shoulderRadiusCm * 0.85,
      `${product.id} ${garment.size}: upper arm tapers gently toward the elbow`);
      const expectedUnderarmX = guide.side * Math.min(
        Number(body.chestCm) / 5 * 0.96,
        Number(body.shoulderCm) / 2 + guide.shoulderRadiusCm * 0.24
      );
      const chestY = Number(body.heightCm) * 0.3;
      assert.ok(Math.abs(guide.underarm.x - expectedUnderarmX) < 1e-9 &&
        guide.underarm.y > guide.start.y && guide.underarm.y < chestY,
      `${product.id} ${garment.size}: armpit joins higher and closer to the chest, not as a deep open gap`);
      assert.ok(Math.abs(guide.outerStart.x - guide.start.x) < 1e-9,
        `${product.id} ${garment.size}: connected shoulder contour begins on the anatomical shoulder boundary`);
    }
    const [leftArm, rightArm] = person.armGuides;
    assert.equal(leftArm.underarm.x, -rightArm.underarm.x);
    assert.equal(leftArm.underarm.y, rightArm.underarm.y);
    assert.equal(leftArm.start.x, -rightArm.start.x);
    assert.equal(leftArm.start.y, rightArm.start.y);
    assert.ok(Math.abs(leftArm.axis.x + rightArm.axis.x) < 1e-9 &&
      Math.abs(leftArm.axis.y - rightArm.axis.y) < 1e-9,
    `${product.id} ${garment.size}: arm axes stay bilaterally symmetric`);
    const torsoContour = person.paths.match(/class="svs-person-body svs-person-torso" d="([^"]+)"/)?.[1] || '';
    assert.equal((torsoContour.match(/\bM/g) || []).length, 1,
      `${product.id} ${garment.size}: both arms and torso share one connected path start`);
    assert.equal((torsoContour.match(/\bZ\b/g) || []).length, 1,
      `${product.id} ${garment.size}: connected torso-and-arms perimeter closes once`);
    assert.ok((torsoContour.match(/\bC/g) || []).length > 20,
      `${product.id} ${garment.size}: shoulder and arm transitions use rounded Bezier contours`);
    assert.equal(geometry.sleeves[0].axis.start.y, 8 + product.sleeveFit.shoulderDropCm,
      `${product.id} ${garment.size}: garment join is dropped below the body shoulder edge`);
    assert.equal(geometry.measurementGeometry.lengthCm.startY, 0);
    assert.equal(geometry.measurementGeometry.lengthCm.endY, garment.lengthCm);
    assert.equal(geometry.measurementGeometry.lengthCm.length, garment.lengthCm);
    assert.equal(geometry.measurementGeometry.chestCm.length, garment.chestCm / 2);
    assert.equal(geometry.measurementGeometry.shoulderCm.length, garment.shoulderCm);
    assert.equal(geometry.measurementGeometry.sleeveCm.length, garment.sleeveCm);
    assert.equal(geometry.measurementGeometry.sleeveUpperCm.length,
      2 * garment.sleeveUpperCm / (2 * Math.PI));
    assert.equal(geometry.measurementGeometry.cuffCm.length,
      2 * garment.cuffCm / (2 * Math.PI));
  }
}

for (const product of products) {
  for (const garment of product.sizes) {
    const geometry = upper.makeGeometry(product, garment);
    for (const compact of [false, true]) {
      const svg = upper.sceneSvg({ geometry, product, garment, size: garment.size,
        compact, body, showPersonModel: false });
      const transform = svg.match(/class="svs-garment-scene" transform="translate\([^ ]+ ([^)]+)\) scale\(([^)]+)\)"/);
      const translateY = Number(transform[1]);
      const scale = Number(transform[2]);
      const renderedLines = [...svg.matchAll(/<g class="svs-dimension" data-measurement="([^"]+)"([^>]*)>/g)];
      const byKey = new Map();
      for (const [, key, attrs] of renderedLines) {
        const get = name => attrs.match(new RegExp(`${name}="([^"]*)"`))?.[1];
        const lineLength = get('data-line-length');
        const value = get('data-measurement-value');
        const expected = geometry.measurementGeometry[key];
        assert.ok(expected, `${product.id} ${garment.size}: ${key} exposes known geometry metadata`);
        assert.ok(Math.abs(Number(lineLength) / scale - expected.length) < 1e-8,
          `${product.id} ${garment.size} ${compact ? 'mobile' : 'desktop'}: ${key} rendered line retains its chart length`);
        assert.equal(Number(value), expected.value);
        byKey.set(key, {
          y1: Number(get('data-line-y1')),
          y2: Number(get('data-line-y2'))
        });
      }
      assert.ok(Math.abs(byKey.get('lengthCm').y1 - translateY) < 1e-8,
        `${product.id} ${garment.size}: length marker begins on the garment high-point datum`);
      assert.ok(Math.abs((byKey.get('lengthCm').y2 - byKey.get('lengthCm').y1) / scale - garment.lengthCm) < 1e-8);
      assert.ok(Math.abs(byKey.get('shoulderCm').y1 -
        (translateY + (8 + product.sleeveFit.shoulderDropCm) * scale)) < 1e-8,
      `${product.id} ${garment.size}: shoulder marker uses the actual dropped seam coordinate`);
      const badges = [...svg.matchAll(/<g class="svs-dimension" data-measurement="([^"]+)"[^>]*data-badge-x="([^"]+)" data-badge-y="([^"]+)"/g)]
        .map(([, key, x, y]) => ({ key, x: Number(x), y: Number(y) }));
      assert.equal(badges.length, 8);
      const viewWidth = compact ? 360 : 900;
      const viewHeight = compact ? 470 : 550;
      for (const badge of badges) {
        assert.ok(badge.x >= 14 && badge.x <= viewWidth - 14 &&
          badge.y >= 14 && badge.y <= viewHeight - 14,
        `${product.id} ${garment.size} ${compact ? 'mobile' : 'desktop'}: ${badge.key} badge stays in viewBox`);
      }
      for (let i = 0; i < badges.length; i++) {
        for (let j = i + 1; j < badges.length; j++) {
          assert.ok(Math.hypot(badges[i].x - badges[j].x, badges[i].y - badges[j].y) > 12,
            `${product.id} ${garment.size} ${compact ? 'mobile' : 'desktop'}: ${badges[i].key}/${badges[j].key} badges do not overlap`);
        }
      }
    }
  }
}

console.log('fit-schematic-geometry: ok');
