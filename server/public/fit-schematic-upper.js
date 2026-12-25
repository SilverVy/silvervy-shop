(function (root, factory) {
  'use strict';
  const fit = typeof module === 'object' && module.exports ? require('./fit-engine') : root.SilverVyFit;
  const api = factory(fit);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SilverVyUpperSchematic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (fit) {
  'use strict';

  const REQUIRED = ['heightCm', 'chestCm', 'waistCm', 'hipCm', 'shoulderCm', 'armLengthCm', 'upperArmCm', 'handLengthCm'];
  const CUTS = {
    coat: { torso: 'straight', hem: 'straight', sleeve: 'coat', cuff: 'open', collar: 'lapel' },
    bomber: { torso: 'boxy', hem: 'ribbed', sleeve: 'full', cuff: 'ribbed', collar: 'bomber' },
    trench: { torso: 'straight', hem: 'straight', sleeve: 'wide', cuff: 'tab', collar: 'trench' },
    denim: { torso: 'boxy', hem: 'straight', sleeve: 'tapered', cuff: 'button', collar: 'shirt' },
    shirt: { torso: 'shirt', hem: 'shirt-tail', sleeve: 'tapered', cuff: 'button', collar: 'shirt' },
    linen: { torso: 'relaxed', hem: 'straight', sleeve: 'short-open', cuff: 'open', collar: 'camp' }
  };
  const MEASUREMENT_LABELS = {
    chestCm: 'Обхват груди',
    waistCm: 'Обхват талии',
    hipCm: 'Обхват бёдер',
    thighCm: 'Обхват бедра',
    shoulderCm: 'Ширина плеч',
    armLengthCm: 'Длина руки',
    sleeveCm: 'Длина рукава',
    lengthCm: 'Длина изделия',
    upperArmCm: 'Обхват верхней части руки',
    handLengthCm: 'Длина кисти',
    inseamCm: 'Длина ноги по внутреннему шву'
  };
  const finite = value => value !== '' && value !== null && value !== undefined && Number.isFinite(Number(value));
  const fmt = value => Number(value).toFixed(1).replace('.', ',');
  const bodyShoulderDepth = shoulderCm => Math.max(7, Math.min(9.5, Number(shoulderCm) * 0.18));
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  function cutFor(product) {
    const base = CUTS[product?.id] || CUTS.shirt;
    return {
      ...base,
      shoulderDropCm: Number(product?.sleeveFit?.shoulderDropCm) || 3,
      angle: Number(product?.sleeveFit?.axisAngle) || 0.2
    };
  }

  function makeGeometry(product, garment) {
    const cut = cutFor(product);
    const length = Number(garment.lengthCm);
    const shoulder = Number(garment.shoulderCm);
    const chestHalf = Number(garment.chestCm) / 4;
    const waistHalf = Number(garment.waistCm) / 4;
    const hipHalf = Number(garment.hipCm) / 4;
    const upperHalf = Number(garment.sleeveUpperCm) / (2 * Math.PI);
    const cuffHalf = Number(garment.cuffCm) / (2 * Math.PI);
    const shoulderHalf = shoulder / 2;
    const chestY = length * 0.25;
    const waistY = length * 0.49;
    const hipY = length * 0.73;
    const hemHalf = cut.hem === 'ribbed' ? Math.min(hipHalf, waistHalf + 1.5)
      : cut.torso === 'boxy' ? Math.max(hipHalf, chestHalf * 0.92) : hipHalf;
    const collarHalf = Math.min(7.2, shoulderHalf * 0.23);
    let hemPath;
    if (cut.hem === 'shirt-tail') {
      hemPath = `L ${-hemHalf} ${length - 6} Q 0 ${length + 5} ${hemHalf} ${length - 6}`;
    } else if (cut.hem === 'ribbed') {
      hemPath = `L ${-hemHalf} ${length - 4} Q 0 ${length - 2} ${hemHalf} ${length - 4}`;
    } else {
      hemPath = `L ${-hemHalf} ${length - 1} Q 0 ${length + 1} ${hemHalf} ${length - 1}`;
    }
    const sleeves = [-1, 1].map(side => {
      const angle = cut.angle;
      // Garment-local y=0 is aligned with the high-point/length datum. The
      // anatomical shoulder edge is eight centimetres below it; drop is
      // measured from that edge, not from the neckline datum.
      const shoulderJoinY = 8 + cut.shoulderDropCm;
      const start = { x: side * shoulderHalf, y: shoulderJoinY };
      const sleeveLength = Number(garment.sleeveCm);
      const end = { x: start.x + side * sleeveLength * angle, y: start.y + sleeveLength * Math.sqrt(1 - angle * angle) };
      const normal = { x: Math.sqrt(1 - angle * angle) * side, y: -angle };
      const profileWidth = cut.sleeve === 'full' ? 1.14
        : cut.sleeve === 'wide' ? 1.2 : cut.sleeve === 'coat' ? 1.08
          : cut.sleeve === 'short-open' ? 1.04 : 0.96;
      const startHalf = upperHalf * profileWidth;
      const taper = cut.sleeve === 'wide' ? 0.94
        : cut.sleeve === 'coat' ? 0.86 : cut.sleeve === 'full' ? 0.78
          : cut.sleeve === 'short-open' ? 0.9 : 0.7;
      const point = (t, offset, taperAt = 1) => ({
        x: start.x + (end.x - start.x) * t + normal.x * offset * taperAt,
        y: start.y + (end.y - start.y) * t + normal.y * offset * taperAt
      });
      // The garment perimeter uses sleeve edges as part of one path. This
      // short armscye seam marks the sleeve-to-bodice join without duplicating
      // the outer contour or extending into the neckline.
      const underarm = {
        x: side * Math.min(chestHalf * 0.98, shoulderHalf + startHalf * 0.62),
        y: Math.max(shoulderJoinY + startHalf * 0.9, chestY * 0.78)
      };
      const outerEnd = point(1, cuffHalf);
      const innerEnd = point(1, -cuffHalf);
      const outerNearCuff = point(0.92, cuffHalf * 1.05);
      const innerNearCuff = point(0.92, -cuffHalf * 1.05);
      const outerControl = point(0.72, startHalf * taper);
      const innerControl = point(0.72, -startHalf * taper);
      const capA = {
        x: start.x + side * startHalf * 0.32,
        y: start.y + startHalf * 0.07
      };
      const capB = {
        x: start.x + side * startHalf * 0.84,
        y: start.y + startHalf * 0.25
      };
      // The upper-sleeve measuring line is a true front projection of the
      // catalog circumference (C / π), so its ends coincide with this section.
      const outerMid = point(0.42, upperHalf);
      const innerMid = point(0.42, -upperHalf);
      const underarmOuterControl = {
        x: side * (underarm.x * 0.72 + shoulderHalf * 0.28),
        y: underarm.y - startHalf * 0.18
      };
      const underarmInnerControl = {
        x: underarm.x * 0.72 + start.x * 0.28,
        y: underarm.y + startHalf * 0.1
      };
      const chestPoint = { x: side * chestHalf, y: chestY };
      const chestGap = Math.max(0, chestHalf - Math.abs(underarm.x));
      const underarmTransition = {
        from: underarm,
        control1: {
          x: underarm.x + side * chestGap * 0.35,
          y: underarm.y + (chestY - underarm.y) * 0.35
        },
        control2: {
          x: side * (chestHalf - chestGap * 0.15),
          y: underarm.y + (chestY - underarm.y) * 0.78
        },
        to: chestPoint
      };
      // Inset the join from the cap outline so the armhole reads as a
      // sleeve/bodice seam rather than a duplicate external contour.
      const seamControl1 = {
        x: capA.x - side * startHalf * 0.75,
        y: capA.y + startHalf * 0.4
      };
      const seamControl2 = {
        x: start.x - side * startHalf * 0.08,
        y: underarm.y - startHalf * 0.15
      };
      const armholeSeam = `M${start.x} ${start.y} C${seamControl1.x} ${seamControl1.y} ${seamControl2.x} ${seamControl2.y} ${underarm.x} ${underarm.y}`;
      const innerApproach = point(0.26, -startHalf * 0.55);
      const perimeter = [
        `C ${capA.x} ${capA.y} ${capB.x} ${capB.y} ${outerMid.x} ${outerMid.y}`,
        `C ${outerControl.x} ${outerControl.y} ${outerNearCuff.x} ${outerNearCuff.y} ${outerEnd.x} ${outerEnd.y}`,
        `Q ${end.x + normal.x * cuffHalf * 0.32} ${end.y + normal.y * cuffHalf * 0.32} ${innerEnd.x} ${innerEnd.y}`,
        `C ${innerNearCuff.x} ${innerNearCuff.y} ${innerControl.x} ${innerControl.y} ${innerMid.x} ${innerMid.y}`,
        `C ${innerApproach.x} ${innerApproach.y} ${underarmInnerControl.x} ${underarmInnerControl.y} ${underarm.x} ${underarm.y}`
      ].join(' ');
      const reversePerimeter = [
        `C ${underarmInnerControl.x} ${underarmInnerControl.y} ${innerApproach.x} ${innerApproach.y} ${innerMid.x} ${innerMid.y}`,
        `C ${innerControl.x} ${innerControl.y} ${innerNearCuff.x} ${innerNearCuff.y} ${innerEnd.x} ${innerEnd.y}`,
        `Q ${end.x + normal.x * cuffHalf * 0.32} ${end.y + normal.y * cuffHalf * 0.32} ${outerEnd.x} ${outerEnd.y}`,
        `C ${outerNearCuff.x} ${outerNearCuff.y} ${outerControl.x} ${outerControl.y} ${outerMid.x} ${outerMid.y}`,
        `C ${capB.x} ${capB.y} ${capA.x} ${capA.y} ${start.x} ${start.y}`
      ].join(' ');
      const path = `M ${start.x} ${start.y} ${perimeter}`;
      const edge = `M ${start.x} ${start.y} ${perimeter}`;
      const cuffLine = `<path class="svs-cuff-line" d="M${outerEnd.x} ${outerEnd.y} Q${end.x} ${end.y + 1.5} ${innerEnd.x} ${innerEnd.y}"/>`;
      const armholeLine = `<path class="svs-armhole-seam" d="${armholeSeam}"/>`;
      const ribbing = cut.cuff === 'ribbed'
        ? `<path class="svs-cuff-line svs-cuff-rib" d="M${point(.94, cuffHalf * 0.88).x} ${point(.94, cuffHalf * 0.88).y} Q${point(.94, 0).x} ${point(.94, 0).y} ${point(.94, -cuffHalf * 0.88).x} ${point(.94, -cuffHalf * 0.88).y}"/>`
        : '';
      return {
        path, edge, perimeter, reversePerimeter, underarm, underarmTransition, armholeSeam,
        capA, capB, seamControl1, seamControl2, underarmInnerControl,
        details: `${armholeLine}${cuffLine}${ribbing}`,
        axis: { start, end },
        lengthMarker: point(0.56, 0),
        upperMarker: { a: outerMid, b: innerMid },
        upperSection: { outer: outerMid, inner: innerMid },
        cuffMarker: { a: outerEnd, b: innerEnd }
      };
    });

    const transitionPath = (transition, reverse = false) => {
      const { from, control1, control2, to } = transition;
      const point = value => `${value.x} ${value.y}`;
      return reverse
        ? `C ${point(control2)} ${point(control1)} ${point(from)}`
        : `C ${point(control1)} ${point(control2)} ${point(to)}`;
    };
    const torsoSide = (side, sleeve) => {
      const sign = side;
      const waistX = sign * waistHalf;
      const hipX = sign * hipHalf;
      const hemX = sign * hemHalf;
      const chestToWaist = `C ${sign * chestHalf * 1.02} ${chestY + (waistY - chestY) * 0.38} ${sign * waistHalf * 1.02} ${waistY - 4} ${waistX} ${waistY}`;
      const waistToHip = `C ${sign * waistHalf * 0.99} ${waistY + (hipY - waistY) * 0.4} ${sign * hipHalf * 1.02} ${hipY - 4} ${hipX} ${hipY}`;
      const hipToHem = `C ${sign * hipHalf * 0.99} ${hipY + 5} ${sign * hemHalf * 1.02} ${length - 9} ${hemX} ${length - 1}`;
      return [
        transitionPath(sleeve.underarmTransition),
        chestToWaist, waistToHip, hipToHem
      ].join(' ');
    };
    const leftSleeve = sleeves[0];
    const rightSleeve = sleeves[1];
    const outline = [
      `M ${-collarHalf} -7`,
      `C ${-collarHalf - 2} -1 ${-shoulderHalf * 0.84} ${8 + cut.shoulderDropCm - 1} ${-shoulderHalf} ${8 + cut.shoulderDropCm}`,
      leftSleeve.perimeter,
      torsoSide(-1, leftSleeve),
      hemPath,
      `C ${hemHalf * 1.02} ${length - 9} ${hipHalf * 0.99} ${hipY + 5} ${hipHalf} ${hipY}`,
      `C ${hipHalf * 1.02} ${hipY - 4} ${waistHalf * 0.99} ${waistY + (hipY - waistY) * 0.4} ${waistHalf} ${waistY}`,
      `C ${waistHalf * 1.02} ${waistY - 4} ${chestHalf * 1.02} ${chestY + (waistY - chestY) * 0.38} ${chestHalf} ${chestY}`,
      transitionPath(rightSleeve.underarmTransition, true),
      // The right sleeve perimeter is traversed in reverse: underarm, cuff,
      // sleeve cap, shoulder. This keeps one continuous closed garment contour.
      rightSleeve.reversePerimeter,
      `C ${shoulderHalf * 0.84} ${8 + cut.shoulderDropCm - 1} ${collarHalf + 2} -1 ${collarHalf} -7 Z`
    ].join(' ');

    let collarDetails = '';
    if (cut.collar === 'lapel' || cut.collar === 'trench') {
      collarDetails = `<path class="svs-collar-detail" d="M${-collarHalf} -7 Q${-collarHalf - 1} -1 ${-collarHalf - 4} 4 L-2 16 L-6 4 Z M${collarHalf} -7 Q${collarHalf + 1} -1 ${collarHalf + 4} 4 L2 16 L6 4 Z"/>`;
    } else if (cut.collar === 'shirt') {
      collarDetails = `<path class="svs-collar-detail" d="M${-collarHalf} -7 L-2 -3 L-5 8 L${-collarHalf - 3} 1 Z M${collarHalf} -7 L2 -3 L5 8 L${collarHalf + 3} 1 Z"/>`;
    } else if (cut.collar === 'bomber') {
      const compactTipY = -7 + collarHalf * 1.45;
      collarDetails = `<path class="svs-collar-detail svs-bomber-collar" d="M${-collarHalf} -7 L${-collarHalf * 0.34} -5.5 L${-collarHalf * 0.48} ${compactTipY} L${-collarHalf * 1.08} -1.2 Q${-collarHalf * 1.13} -4.5 ${-collarHalf} -7 Z M${collarHalf} -7 L${collarHalf * 0.34} -5.5 L${collarHalf * 0.48} ${compactTipY} L${collarHalf * 1.08} -1.2 Q${collarHalf * 1.13} -4.5 ${collarHalf} -7 Z"/>`;
    } else if (cut.collar === 'camp') {
      const campTipY = -7 + collarHalf * 2.2;
      const outerDropY = -7 + collarHalf * 0.85;
      collarDetails = `<path class="svs-collar-detail svs-camp-collar" d="M${-collarHalf} -7 C${-collarHalf * 1.1} -6.4 ${-collarHalf * 1.24} ${outerDropY} ${-collarHalf * 1.2} ${outerDropY} L${-collarHalf * 0.36} ${campTipY} L${-collarHalf * 0.18} -1 L${-collarHalf * 0.46} -5 Z M${collarHalf} -7 C${collarHalf * 1.1} -6.4 ${collarHalf * 1.24} ${outerDropY} ${collarHalf * 1.2} ${outerDropY} L${collarHalf * 0.36} ${campTipY} L${collarHalf * 0.18} -1 L${collarHalf * 0.46} -5 Z"/>`;
    } else {
      collarDetails = `<path class="svs-collar-detail" d="M${-collarHalf} -7 Q0 2 ${collarHalf} -7"/>`;
    }
    const hemDetails = cut.hem === 'ribbed'
      ? `<path class="svs-hem-detail" d="M${-hemHalf} ${length - 5} Q0 ${length - 3} ${hemHalf} ${length - 5} M${-hemHalf + 1} ${length - 2} Q0 ${length} ${hemHalf - 1} ${length - 2}"/>`
      : `<path class="svs-hem-detail" d="M${-hemHalf * .94} ${length - 3} Q0 ${length - (cut.hem === 'shirt-tail' ? -3 : 1)} ${hemHalf * .94} ${length - 3}"/>`;
    const centerDetail = product.id === 'bomber' || product.id === 'denim' || product.id === 'shirt'
      ? `<path class="svs-front-detail" d="M0 12 C-1 ${length * .35} 1 ${length * .7} 0 ${length - 8}"/>`
      : '';
    const shoulderSeams = sleeves.map(sleeve => {
      const side = sleeve.axis.start.x < 0 ? -1 : 1;
      const startX = side * collarHalf;
      const endX = side * (shoulderHalf - 1.1);
      const controlX = side * (collarHalf + (shoulderHalf - collarHalf) * 0.52);
      return `<path class="svs-shoulder-seam" d="M${startX} -6 C${side * (collarHalf + 2)} -1 ${controlX} ${8 + cut.shoulderDropCm - 1} ${endX} ${8 + cut.shoulderDropCm + 0.8}"/>`;
    }).join('');
    const details = `${collarDetails}${shoulderSeams}${hemDetails}${centerDetail}${sleeves.map(item => item.details).join('')}`;
    const sleeveEndY = Math.max(...sleeves.map(item => item.axis.end.y));
    const maxX = Math.max(shoulderHalf, chestHalf, waistHalf, hipHalf, ...sleeves.map(item => Math.max(Math.abs(item.axis.end.x), Math.abs(item.upperMarker.a.x))));
    const measurementGeometry = {
      chestCm: { length: Number(garment.chestCm) / 2, value: Number(garment.chestCm) / 2 },
      waistCm: { length: Number(garment.waistCm) / 2, value: Number(garment.waistCm) / 2 },
      hipCm: { length: Number(garment.hipCm) / 2, value: Number(garment.hipCm) / 2 },
      shoulderCm: { length: shoulder, value: shoulder },
      sleeveCm: { length: Number(garment.sleeveCm), value: Number(garment.sleeveCm) },
      lengthCm: { length, value: length, startY: 0, endY: length },
      sleeveUpperCm: { length: upperHalf * 2, value: Number(garment.sleeveUpperCm), radius: upperHalf },
      cuffCm: { length: cuffHalf * 2, value: Number(garment.cuffCm), radius: cuffHalf }
    };
    return {
      kind: 'tops', cut, length, maxX, height: Math.max(length, sleeveEndY) + 10,
      minY: -10, outline, sleeves, details,
      shoulder, chestHalf, waistHalf, hipHalf, hemHalf, chestY, waistY, hipY,
      measurementGeometry,
      measures: [
        { key: 'chestCm', number: '1', label: 'Грудь', value: Number(garment.chestCm) / 2, y: chestY },
        { key: 'waistCm', number: '2', label: 'Талия', value: Number(garment.waistCm) / 2, y: waistY },
        { key: 'hipCm', number: '3', label: 'Бёдра', value: Number(garment.hipCm) / 2, y: hipY },
        { key: 'shoulderCm', number: '4', label: 'Плечи', value: shoulder, y: 8 + cut.shoulderDropCm },
        { key: 'sleeveCm', number: '5', label: 'Рукав', value: Number(garment.sleeveCm), diagonal: true },
        { key: 'lengthCm', number: '6', label: 'Длина', value: length, vertical: true },
        { key: 'sleeveUpperCm', number: '7', label: 'Рукав сверху', value: Number(garment.sleeveUpperCm), width: true },
        { key: 'cuffCm', number: '8', label: 'Манжета', value: Number(garment.cuffCm), width: true, cuff: true }
      ]
    };
  }

  function validateFigure(body = {}, category = 'tops') {
    // The model must not draw outside the same supported ranges shown on the
    // measurement fields. Keep those range errors visible alongside geometry
    // checks so the UI can explain why the person silhouette is hidden.
    const fitErrors = fit.validate(body, category);
    const errors = { ...fitErrors };
    for (const key of REQUIRED) {
      if (!finite(body[key])) errors[key] = 'Нужно для фигуры по меркам';
      else if (Number(body[key]) <= 0) errors[key] = 'Мерка должна быть больше нуля.';
    }
    if (finite(body.inseamCm) && Number(body.inseamCm) <= 0) {
      errors.inseamCm = 'Длина ноги должна быть больше нуля.';
    } else if (finite(body.inseamCm) &&
      (Number(body.inseamCm) < fit.ranges.inseamCm[0] || Number(body.inseamCm) > fit.ranges.inseamCm[1])) {
      errors.inseamCm = `Допустимо ${fit.ranges.inseamCm[0]}–${fit.ranges.inseamCm[1]} см`;
    }
    const has = key => finite(body[key]) && !errors[key];
    if (has('heightCm') && has('armLengthCm')) {
      const ratio = Number(body.armLengthCm) / Number(body.heightCm);
      if (ratio < 0.24 || ratio > 0.48) errors.armLengthCm = 'Сверьте длину руки с ростом: такая пропорция не помещается в модель.';
    }
    if (has('heightCm') && has('inseamCm')) {
      const ratio = Number(body.inseamCm) / Number(body.heightCm);
      if (ratio < 0.32 || ratio > 0.60) errors.inseamCm = 'Сверьте длину ноги с ростом.';
    }
    if (has('chestCm') && has('shoulderCm') && Number(body.shoulderCm) / Number(body.chestCm) > 0.68) {
      errors.shoulderCm = 'Проверьте обхват груди и ширину плеч: эти значения сильно расходятся.';
    }
    if (has('armLengthCm') && has('handLengthCm') && Number(body.handLengthCm) / Number(body.armLengthCm) > 0.48) {
      errors.handLengthCm = 'Проверьте длину кисти относительно длины руки.';
    }
    if (has('chestCm') && has('upperArmCm') && Number(body.upperArmCm) / Number(body.chestCm) > 0.68) {
      errors.upperArmCm = 'Проверьте обхват верхней части руки относительно обхвата груди.';
    }

    const height = has('heightCm') ? Number(body.heightCm) : null;
    const legLengthCm = has('inseamCm') ? Number(body.inseamCm)
      : height ? Math.round(height * 0.455 * 10) / 10 : null;
    return {
      valid: Object.keys(errors).length === 0,
      errors,
      fitErrors,
      legLengthCm,
      legLengthEstimated: Boolean(height && !has('inseamCm')),
      required: REQUIRED.slice()
    };
  }

  function bodyPaths(body, legLengthCm, geometry, garment, sleeveProfile, bodyClipId = null, options = {}) {
    const height = Number(body.heightCm);
    const shoulderY = height * 0.225;
    const chestY = height * 0.30;
    const hipY = height * 0.49;
    const requestedWaistLevel = Number(options?.waistLevelRatio);
    const waistLevelRatio = Number.isFinite(requestedWaistLevel)
      ? Math.max(0.35, Math.min(0.47, requestedWaistLevel))
      : 0.405;
    const waistY = height * waistLevelRatio;
    const waistHipSpan = hipY - waistY;
    const waistHipControl = Number.isFinite(requestedWaistLevel)
      ? Math.min(8, Math.max(2, waistHipSpan * 0.35))
      : null;
    const waistToHipControl = waistHipControl ?? 8;
    const hipToWaistControl = waistHipControl ?? 6;
    const crotchY = height - legLengthCm;
    // A circumference is not a front-view width. Use a conservative 1/5
    // projection for the illustrative body contour; garment geometry remains
    // based on its own chart dimensions.
    const chestHalf = Number(body.chestCm) / 5;
    const waistHalf = Number(body.waistCm) / 5;
    const hipHalf = Number(body.hipCm) / 5;
    const shoulderHalf = Number(body.shoulderCm) / 2;
    const neckHalf = Math.max(4.6, Math.min(6.4, shoulderHalf * 0.24));
    // When supplied, one-leg circumference is projected to a circular
    // front-view width. Upperwear can still use the legacy illustrative
    // estimate; trouser figures require this body measurement.
    const hasThigh = finite(body.thighCm) &&
      Number(body.thighCm) >= fit.ranges.thighCm[0] &&
      Number(body.thighCm) <= fit.ranges.thighCm[1];
    const estimatedThighHalf = Math.max(10, Math.min(26, hipHalf * 0.82 * height / 178));
    const thighHalf = hasThigh
      ? Number(body.thighCm) / Math.PI
      : estimatedThighHalf;
    // The measured upper thigh may modestly shape the rest of the trouser
    // figure, but it cannot determine calf anatomy. Keep the effect damped and
    // local to the bottoms schematic; upperwear keeps its existing estimates.
    const thighRatio = options?.thighAffectsLowerLeg && hasThigh
      ? Math.max(0.8, Math.min(1.25, thighHalf / estimatedThighHalf))
      : 1;
    const kneeHalf = estimatedThighHalf * 0.8 * (1 + 0.35 * (thighRatio - 1));
    const calfHalf = estimatedThighHalf * 0.78 * (1 + 0.25 * (thighRatio - 1));
    const ankleHalf = estimatedThighHalf * 0.58 * (1 + 0.1 * (thighRatio - 1));
    const innerRootHalf = Math.max(1.2, thighHalf * 0.06);
    const innerThighHalf = Math.max(1.6, thighHalf * 0.12);
    const innerKneeHalf = Math.max(1.6, kneeHalf * 0.14);
    const innerCalfHalf = Math.max(1.4, calfHalf * 0.14);
    const innerAnkleHalf = Math.max(1.1, ankleHalf * 0.22);
    const kneeY = crotchY + legLengthCm * 0.47;
    const calfY = crotchY + legLengthCm * 0.72;
    const ankleY = crotchY + legLengthCm * 0.94;
    const footY = height;
    const armLength = Number(body.armLengthCm);
    const headWidth = Math.max(7.1, Math.min(8.7, height * 0.045));
    const headTop = shoulderY - height * 0.15;
    const headBottom = shoulderY - height * 0.025;
    const armRadius = Number(body.upperArmCm) / (2 * Math.PI);
    const wristRadius = armRadius * 0.62;
    const handLength = Number(body.handLengthCm);
    const handHalf = Math.max(2.6, handLength * 0.17);

    const torsoShoulderHalf = shoulderHalf;
    // A waist measurement should shape the abdomen near the waist datum, not
    // pull the chest or hip control points outward with it.
    const waistToChestHalf = chestHalf + (waistHalf - chestHalf) * 0.08;
    const waistToHipHalf = hipHalf + (waistHalf - hipHalf) * 0.08;
    const shoulderDepthCm = bodyShoulderDepth(body.shoulderCm);
    const shoulderEdgeY = shoulderY + shoulderDepthCm;
    const neck = `M${-neckHalf * .66} ${shoulderY - 9} Q0 ${shoulderY - 5} ${neckHalf * .66} ${shoulderY - 9} L${neckHalf * .68} ${shoulderY - 1} Q0 ${shoulderY + 3} ${-neckHalf * .68} ${shoulderY - 1} Z`;
    const head = `M0 ${headTop} C${headWidth} ${headTop} ${headWidth * 1.1} ${headBottom - 5} ${headWidth * .7} ${headBottom} Q0 ${headBottom + 3} ${-headWidth * .7} ${headBottom} C${-headWidth * 1.1} ${headBottom - 5} ${-headWidth} ${headTop} 0 ${headTop} Z`;
    const legs = [-1, 1].map(side => {
      const footLength = Math.max(10, height * 0.052);
      const footInner = Math.max(1.4, ankleHalf * 0.3);
      // Follow each leg from the hip down its full outer contour, then back up
      // the inner contour. The hip start sits under the torso so the thigh
      // emerges from the pelvis instead of forming a detached cap.
      const d = [
        `M${side * hipHalf} ${hipY}`,
        `C${side * (hipHalf * 1.04)} ${hipY + 11} ${side * (thighHalf * 1.18)} ${crotchY - 8} ${side * (thighHalf * 1.04)} ${crotchY + 17}`,
        `C${side * (thighHalf * 1.08)} ${crotchY + 31} ${side * (kneeHalf * 1.08)} ${kneeY + 13} ${side * kneeHalf} ${kneeY + 2}`,
        `C${side * (kneeHalf * 1.08)} ${kneeY + 12} ${side * (calfHalf * 1.16)} ${calfY - 8} ${side * calfHalf} ${calfY}`,
        `C${side * (calfHalf * .96)} ${calfY + 12} ${side * (ankleHalf * 1.12)} ${ankleY - 8} ${side * ankleHalf} ${ankleY}`,
        `L${side * (ankleHalf * .96)} ${footY - footLength * .26}`,
        `C${side * (ankleHalf + footLength * .42)} ${footY - footLength * .14} ${side * (ankleHalf + footLength * .82)} ${footY - footLength * .08} ${side * (ankleHalf + footLength)} ${footY}`,
        `Q${side * (ankleHalf + footLength * .48)} ${footY} ${side * footInner} ${footY}`,
        `C${side * (innerAnkleHalf * .72)} ${footY - 3} ${side * (innerAnkleHalf * .9)} ${Math.min(ankleY + 5, footY)} ${side * innerAnkleHalf} ${ankleY}`,
        `C${side * (innerAnkleHalf * 1.2)} ${ankleY - 6} ${side * innerCalfHalf * 1.05} ${calfY + 12} ${side * innerCalfHalf} ${calfY}`,
        `C${side * innerCalfHalf} ${calfY - 9} ${side * innerKneeHalf} ${kneeY + 12} ${side * innerKneeHalf} ${kneeY + 2}`,
        `C${side * innerKneeHalf * 1.08} ${kneeY - 4} ${side * innerThighHalf * 1.08} ${kneeY - 16} ${side * innerThighHalf} ${crotchY + 25}`,
        `C${side * innerThighHalf * .92} ${crotchY + 16} ${side * (innerRootHalf + innerThighHalf) * .5} ${crotchY + 8} ${side * innerRootHalf} ${crotchY + 2}`,
        `L${side * hipHalf} ${hipY} Z`
      ].join(' ');
      return `<path class="svs-person-body svs-person-leg" d="${d}"/>`;
    }).join('');
    const sleeveAssessment = fit.evaluateSleeve(garment, body, sleeveProfile);
    const shoulderProjection = Number(sleeveAssessment.shoulderProjectionCm) || 0;
    const armFromSeamCm = Math.max(1, armLength - shoulderProjection);
    const armGuides = [];
    const armContours = [-1, 1].map((side, index) => {
      const sleeve = geometry.sleeves[index];
      const origin = {
        x: side * torsoShoulderHalf,
        y: shoulderEdgeY
      };
      const sleeveEnd = {
        x: sleeve.axis.end.x,
        y: shoulderY + shoulderDepthCm - 8 + sleeve.axis.end.y
      };
      const axisLength = Math.hypot(sleeveEnd.x - origin.x, sleeveEnd.y - origin.y) || 1;
      const ux = (sleeveEnd.x - origin.x) / axisLength;
      const uy = (sleeveEnd.y - origin.y) / axisLength;
      const nx = side * uy;
      const ny = -Math.abs(ux);
      const at = distance => ({ x: origin.x + ux * distance, y: origin.y + uy * distance });
      const offsetAxis = (value, amount) => ({ x: value.x + nx * amount, y: value.y + ny * amount });
      const elbowDistance = Math.max(1, Math.min(armLength * 0.48, armLength * 0.52 - shoulderProjection));
      const axisElbow = at(elbowDistance);
      const elbowSleeveBlend = 0.38;
      const elbow = {
        x: origin.x + (axisElbow.x - origin.x) * elbowSleeveBlend,
        y: axisElbow.y
      };
      const wrist = at(armLength);
      const handEnd = at(armLength + handLength);
      const upperLength = Math.hypot(elbow.x - origin.x, elbow.y - origin.y) || 1;
      const forearmLength = Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y) || 1;
      const upperAxis = {
        x: (elbow.x - origin.x) / upperLength,
        y: (elbow.y - origin.y) / upperLength
      };
      const forearmAxis = {
        x: (wrist.x - elbow.x) / forearmLength,
        y: (wrist.y - elbow.y) / forearmLength
      };
      const upperNormal = { x: side * upperAxis.y, y: -Math.abs(upperAxis.x) };
      const forearmNormal = { x: side * forearmAxis.y, y: -Math.abs(forearmAxis.x) };
      const upperAt = ratio => ({
        x: origin.x + (elbow.x - origin.x) * ratio,
        y: origin.y + (elbow.y - origin.y) * ratio
      });
      const forearmAt = ratio => ({
        x: elbow.x + (wrist.x - elbow.x) * ratio,
        y: elbow.y + (wrist.y - elbow.y) * ratio
      });
      const offsetUpper = (value, amount) => ({
        x: value.x + upperNormal.x * amount,
        y: value.y + upperNormal.y * amount
      });
      const offsetForearm = (value, amount) => ({
        x: value.x + forearmNormal.x * amount,
        y: value.y + forearmNormal.y * amount
      });
      const elbowRadius = armRadius * 0.92;
      const outerElbow = offsetUpper(elbow, elbowRadius);
      const innerElbow = offsetUpper(elbow, -elbowRadius);
      const outerWrist = offsetForearm(wrist, wristRadius);
      const innerWrist = offsetForearm(wrist, -wristRadius);
      const upperOuterControl = offsetUpper(upperAt(0.42), armRadius * 1.02);
      const lowerOuterControl = offsetForearm(forearmAt(0.56), wristRadius * 1.08);
      const upperInnerControl = offsetUpper(upperAt(0.42), -armRadius * 1.02);
      const lowerInnerControl = offsetForearm(forearmAt(0.56), -wristRadius * 1.08);
      const elbowTangent = Math.min(3, upperLength * 0.22, forearmLength * 0.3);
      const elbowOuterBefore = offsetUpper(upperAt(1 - elbowTangent / upperLength), elbowRadius);
      const elbowOuterAfter = offsetForearm(forearmAt(elbowTangent / forearmLength), elbowRadius);
      const elbowInnerBefore = offsetUpper(upperAt(1 - elbowTangent / upperLength), -elbowRadius);
      const elbowInnerAfter = offsetForearm(forearmAt(elbowTangent / forearmLength), -elbowRadius);
      const palmOuter = offsetAxis(at(armLength + handLength * 0.38), handHalf);
      const palmInner = offsetAxis(at(armLength + handLength * 0.38), -handHalf);
      const thumbTip = offsetAxis(at(armLength + handLength * 0.28), handHalf * 1.5);
      const knuckleOuter = offsetAxis(at(armLength + handLength * 0.76), handHalf * 0.88);
      const knuckleInner = offsetAxis(at(armLength + handLength * 0.76), -handHalf * 0.88);
      const fingertip = handEnd;
      const fingertipOuter = offsetAxis(fingertip, handHalf * 0.58);
      const fingertipInner = offsetAxis(fingertip, -handHalf * 0.58);
      const handOuterControl = offsetAxis(at(armLength + handLength * 0.58), handHalf * 1.08);
      const handInnerControl = offsetAxis(at(armLength + handLength * 0.58), -handHalf * 1.08);
      const shoulderToChest = Math.max(1, chestY - shoulderEdgeY);
      const underarm = {
        x: side * Math.min(chestHalf * 0.96, torsoShoulderHalf + armRadius * 0.24),
        y: shoulderEdgeY + shoulderToChest * 0.72
      };
      const point = value => `${value.x} ${value.y}`;
      const segments = [
        [offsetUpper(upperAt(0.12), armRadius * 0.42), upperOuterControl, outerElbow],
        [elbowOuterAfter, lowerOuterControl, outerWrist],
        [offsetAxis(at(armLength + handLength * 0.12), handHalf * 0.8), thumbTip, palmOuter],
        [handOuterControl, knuckleOuter, fingertipOuter],
        [offsetAxis(fingertip, handHalf * 0.24), offsetAxis(fingertip, -handHalf * 0.24), fingertipInner],
        [knuckleInner, handInnerControl, palmInner],
        [offsetAxis(at(armLength + handLength * 0.12), -handHalf * 0.8), innerWrist, innerWrist],
        [lowerInnerControl, elbowInnerAfter, innerElbow],
        [elbowInnerBefore, upperInnerControl, underarm]
      ];
      const forwardSegments = segments.map(segment =>
        `C${point(segment[0])} ${point(segment[1])} ${point(segment[2])}`).join(' ');
      const reverseSegments = segments.slice().reverse().map(([c1, c2], index) => {
        const previousEnd = index === segments.length - 1
          ? origin : segments[segments.length - 2 - index][2];
        return `C${point(c2)} ${point(c1)} ${point(previousEnd)}`;
      }).join(' ');
      const cuff = sleeveEnd;
      const clipReach = armLength + handLength + armRadius * 3;
      const clipHalfWidth = Math.max(armRadius, wristRadius, handHalf) * 2;
      armGuides.push({
        side, start: origin, outerStart: origin, underarm, elbow, axisElbow, wrist, handEnd, axis: { x: ux, y: uy },
        axisLength, shoulderRadiusCm: armRadius, elbowRadiusCm: elbowRadius,
        cuff, clipReach, clipHalfWidth,
        armFromShoulderCm: armLength, armFromSeamCm, shoulderProjectionCm: shoulderProjection
      });
      return { side, origin, underarm, forwardSegments, reverseSegments };
    });

    const leftArm = armContours[0];
    const rightArm = armContours[1];
    const svgPoint = value => `${value.x} ${value.y}`;
    const armpitCurve = (side, reverse = false) => {
      const underarm = side < 0 ? leftArm.underarm : rightArm.underarm;
      const chest = { x: side * chestHalf, y: chestY };
      const depth = Math.max(0.5, chestY - underarm.y);
      const horizontalSpace = Math.max(0.5, chestHalf - Math.abs(underarm.x));
      const first = {
        x: underarm.x + side * horizontalSpace * 0.58,
        y: underarm.y + depth * 0.34
      };
      const second = {
        x: side * (chestHalf - horizontalSpace * 0.22),
        y: chestY - depth * 0.28
      };
      return reverse
        ? `C${svgPoint(second)} ${svgPoint(first)} ${svgPoint(underarm)}`
        : `C${svgPoint(first)} ${svgPoint(second)} ${svgPoint(chest)}`;
    };
    const torsoSide = side => [
      armpitCurve(side),
      `C${side * chestHalf * 1.02} ${chestY + 8} ${side * waistToChestHalf * 1.02} ${waistY - 6} ${side * waistHalf} ${waistY}`,
      `C${side * waistToHipHalf * 1.02} ${waistY + waistToHipControl} ${side * hipHalf * 1.03} ${hipY - hipToWaistControl} ${side * hipHalf} ${hipY}`,
      `C${side * hipHalf * .92} ${hipY + 12} ${side * thighHalf * 1.2} ${crotchY - 7} ${side * thighHalf} ${crotchY}`
    ].join(' ');
    const torso = [
      `M${-neckHalf} ${shoulderY - 3}`,
      `C${-neckHalf - 1} ${shoulderY + 1} ${-torsoShoulderHalf * .76} ${shoulderY + shoulderDepthCm * .62} ${leftArm.origin.x} ${leftArm.origin.y}`,
      leftArm.forwardSegments,
      torsoSide(-1),
      `Q0 ${crotchY + 4} ${thighHalf} ${crotchY}`,
      `C${thighHalf * 1.2} ${crotchY - 7} ${hipHalf * .92} ${hipY + 12} ${hipHalf} ${hipY}`,
       `C${hipHalf * 1.03} ${hipY - hipToWaistControl} ${waistToHipHalf * 1.02} ${waistY + waistToHipControl} ${waistHalf} ${waistY}`,
       `C${waistToChestHalf * 1.02} ${waistY - 6} ${chestHalf * 1.02} ${chestY + 8} ${chestHalf} ${chestY}`,
      armpitCurve(1, true),
      rightArm.reverseSegments,
      `C${torsoShoulderHalf * .76} ${shoulderY + shoulderDepthCm * .62} ${neckHalf + 1} ${shoulderY + 1} ${neckHalf} ${shoulderY - 3} Z`
    ].join(' ');
    const torsoClip = bodyClipId ? ` clip-path="url(#${esc(bodyClipId)})"` : '';
    return {
      shoulderY,
      shoulderEdgeY,
      shoulderDepthCm,
      headTop,
      headBottom,
      waistY,
      crotchY,
      kneeY,
      calfY,
      ankleY,
      footY,
      neckBottomY: shoulderY + 3,
      width: Math.max(shoulderHalf, chestHalf, waistHalf, hipHalf, geometry.maxX) * 2 + 8,
      bodyWidths: { chestHalf, waistHalf, hipHalf },
      legMetrics: {
        thighHalf, kneeHalf, calfHalf, ankleHalf,
        innerRootHalf, innerThighHalf, innerKneeHalf, innerCalfHalf, innerAnkleHalf
      },
      armGuides,
      paths: `<g class="svs-person">${legs}<path class="svs-person-body svs-person-torso"${torsoClip} d="${torso}"/><path class="svs-person-body svs-person-neck" d="${neck}"/><path class="svs-person-body svs-person-head" d="${head}"/></g>`
    };
  }

  function marker(x1, y1, x2, y2, label, key, vertical = false, badge = {}, value = null, view = null) {
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const badgeX = view ? clamp(cx + (badge.x || 0), 14, view.width - 14) : cx + (badge.x || 0);
    const badgeY = view ? clamp(cy + (badge.y || 0), 14, view.height - 14) : cy + (badge.y || 0);
    const lineLength = Math.hypot(x2 - x1, y2 - y1);
    const ticks = vertical
      ? `<path d="M${x1 - 4} ${y1}h8 M${x2 - 4} ${y2}h8"/>`
      : `<path d="M${x1} ${y1 - 4}v8 M${x2} ${y2 - 4}v8"/>`;
    const leader = badge.x || badge.y ? `<path class="svs-leader" d="M${cx} ${cy}L${badgeX} ${badgeY}"/>` : '';
    return `<g class="svs-dimension" data-measurement="${esc(key)}" data-line-x1="${x1}" data-line-y1="${y1}" data-line-x2="${x2}" data-line-y2="${y2}" data-line-length="${lineLength}" data-measurement-value="${value == null ? '' : value}" data-badge-x="${badgeX}" data-badge-y="${badgeY}" aria-label="${esc(label)} — ${esc(MEASUREMENT_LABELS[key] || key)}"><path d="M${x1} ${y1}L${x2} ${y2}"/>${ticks}${leader}<circle cx="${badgeX}" cy="${badgeY}" r="6"/><text x="${badgeX}" y="${badgeY + 2.8}">${esc(label)}</text></g>`;
  }

  function sceneSvg({ geometry, product, garment, size, compact, body, showPersonModel }) {
    const width = compact ? 360 : 900;
    const height = compact ? 470 : 550;
    const pad = compact ? { y: 68, h: 380, w: 320 } : { y: 70, h: 440, w: 780 };
    const color = /^#[0-9a-f]{6}$/i.test(product.tone || '') ? product.tone : '#b5a28d';
    const validation = showPersonModel ? validateFigure(body) : null;
    const bodyClipId = `svs-person-cover-${compact ? 'mobile' : 'desktop'}`;
    const person = validation?.valid
      ? bodyPaths(body, validation.legLengthCm, geometry, garment, product.sleeveFit, bodyClipId)
      : null;
    const allSizes = product.sizes.map(row => makeGeometry(product, row));
    const referenceHeight = 190;
    const referenceWidth = 136;
    const extentW = Math.max(...allSizes.map(item => item.maxX * 2), referenceWidth);
    const bodyShoulderDepthCm = finite(body?.shoulderCm)
      ? bodyShoulderDepth(body.shoulderCm) : bodyShoulderDepth(45);
    const extentH = Math.max(referenceHeight, ...allSizes.map(item => item.height));
    const scale = Math.min(pad.w / extentW, pad.h / extentH);
    const cx = width / 2;
    const originY = pad.y + (pad.h - extentH * scale) / 2;
    const bodyHeight = finite(body?.heightCm) ? Number(body.heightCm) : 178;
    const bodyOriginY = originY + (extentH - bodyHeight) * scale;
    const bodyShoulderY = bodyHeight * 0.225;
    const x = value => cx + value * scale;
    const y = value => bodyOriginY + value * scale;
    const garmentOffsetY = bodyShoulderY + bodyShoulderDepthCm - 8;
    const garmentTransform = `translate(${cx} ${bodyOriginY + garmentOffsetY * scale}) scale(${scale})`;
    const bodyClip = person ? (() => {
      const cuffRegions = person.armGuides.map(guide => {
        const { x: ux, y: uy } = guide.axis;
        const nx = -uy;
        const ny = ux;
        const { x, y: cuffY } = guide.cuff;
        const half = guide.clipHalfWidth;
        const reach = guide.clipReach;
        const a = { x: x + nx * half, y: cuffY + ny * half };
        const b = { x: x - nx * half, y: cuffY - ny * half };
        const c = { x: b.x + ux * reach, y: b.y + uy * reach };
        const d = { x: a.x + ux * reach, y: a.y + uy * reach };
        return `<path d="M${a.x} ${a.y} L${b.x} ${b.y} L${c.x} ${c.y} L${d.x} ${d.y} Z"/>`;
      }).join('');
      return `<defs><clipPath id="${bodyClipId}" clipPathUnits="userSpaceOnUse"><path d="${geometry.outline}" transform="translate(0 ${garmentOffsetY})"/>${cuffRegions}</clipPath></defs>`;
    })() : '';
    const bodyArt = person
      ? `<g transform="translate(${cx} ${bodyOriginY}) scale(${scale})">${bodyClip}${person.paths}</g>`
      : '';
    const art = `${bodyArt}<g class="svs-garment-scene" transform="${garmentTransform}"><path class="svs-garment svs-sleeve-outline svs-sleeve-edge" d="${geometry.outline}" fill="${esc(color)}"/>${geometry.details}</g>`;
    const levelMarker = (half, level, number, key, value) => marker(
      x(-half), y(level + garmentOffsetY), x(half), y(level + garmentOffsetY), number, key, false,
      { x: -half * scale - 10 }, value, { width, height }
    );
    const rightSleeve = geometry.sleeves[1];
    const dimensions = [
      levelMarker(geometry.chestHalf, geometry.chestY, '1', 'chestCm', geometry.measurementGeometry.chestCm.value),
      levelMarker(geometry.waistHalf, geometry.waistY, '2', 'waistCm', geometry.measurementGeometry.waistCm.value),
      levelMarker(geometry.hipHalf, geometry.hipY, '3', 'hipCm', geometry.measurementGeometry.hipCm.value),
      marker(x(-geometry.shoulder / 2), y(8 + geometry.cut.shoulderDropCm + garmentOffsetY), x(geometry.shoulder / 2), y(8 + geometry.cut.shoulderDropCm + garmentOffsetY), '4', 'shoulderCm', false, { x: -geometry.shoulder / 2 * scale - 30, y: -8 }, geometry.shoulder, { width, height }),
      marker(x(rightSleeve.axis.start.x), y(rightSleeve.axis.start.y + garmentOffsetY), x(rightSleeve.axis.end.x), y(rightSleeve.axis.end.y + garmentOffsetY), '5', 'sleeveCm', false, { x: 22, y: -14 }, Number(garment.sleeveCm), { width, height }),
      marker(cx - geometry.maxX * scale - 14, y(garmentOffsetY), cx - geometry.maxX * scale - 14, y(geometry.length + garmentOffsetY), '6', 'lengthCm', true, { x: -10 }, geometry.length, { width, height }),
      marker(x(rightSleeve.upperMarker.a.x), y(rightSleeve.upperMarker.a.y + garmentOffsetY), x(rightSleeve.upperMarker.b.x), y(rightSleeve.upperMarker.b.y + garmentOffsetY), '7', 'sleeveUpperCm', false, { x: 26, y: 18 }, Number(garment.sleeveUpperCm), { width, height }),
      marker(x(rightSleeve.cuffMarker.a.x), y(rightSleeve.cuffMarker.a.y + garmentOffsetY), x(rightSleeve.cuffMarker.b.x), y(rightSleeve.cuffMarker.b.y + garmentOffsetY), '8', 'cuffCm', false, { x: 22, y: 22 }, Number(garment.cuffCm), { width, height })
    ].join('');
    const figureIssues = Object.entries(validation?.errors || {})
      .map(([key, message]) => `${MEASUREMENT_LABELS[key] || key}: ${message}`)
      .join('; ');
    const description = showPersonModel
      ? `Схема ${product.name}, размер ${size}${validation?.valid
        ? `, фигура по меркам; длина ноги ${fmt(validation.legLengthCm)} см${validation.legLengthEstimated ? ', оценка по росту' : ''}`
        : `; фигура не построена: ${figureIssues || 'проверьте введённые мерки'}`}.`
      : `Плавный контур ${product.name}, размер ${size}; номера показывают мерки изделия.`;
    const foot = showPersonModel && validation?.valid
      ? 'Условная 2D-схема · ширина корпуса ≈ обхват / 5; ширина ног — оценка по росту и бёдрам, не скан тела'
      : showPersonModel ? `Не удалось построить фигуру: ${figureIssues || 'проверьте введённые мерки'}.`
        : 'Контур учитывает крой, ширину рукава и форму манжеты.';
    const kicker = showPersonModel ? 'СРАВНЕНИЕ ПО МЕРКАМ · ВЕРХ' : 'КОНТУР ИЗДЕЛИЯ · ВЕРХ';
    return `<svg class="sv-schematic-svg ${compact ? 'svs-mobile' : 'svs-desktop'} ${showPersonModel ? 'svs-person-mode' : ''} ${person ? 'svs-has-person' : ''}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(description)}">
      <title>${esc(description)}</title>
      <text x="${compact ? 16 : 26}" y="25" class="svs-eyebrow">${kicker}</text>
      <text x="${compact ? 16 : 26}" y="53" class="svs-heading">${esc(product.name || '')}</text>
      <text x="${compact ? 344 : 874}" y="53" text-anchor="end" class="svs-size">Размер ${esc(size)}</text>
      ${art}<g class="svs-overlays">${dimensions}</g>
      <text x="${compact ? 16 : 26}" y="${height - 13}" class="svs-foot">${esc(foot)}</text>
    </svg>`;
  }

  function control(body, enabled, category = 'tops') {
    const estimate = finite(body?.heightCm) && !finite(body?.inseamCm)
      ? `Длину ноги оценим по росту: ${fmt(Number(body.heightCm) * 0.455)} см.`
      : 'Если длину ноги не укажете, оценим её по росту.';
    return `<fieldset class="svs-figure-control">
      <legend>Вид схемы</legend>
      <label class="svs-figure-toggle" for="showFigureModel">
        <input id="showFigureModel" type="checkbox" ${enabled ? 'checked' : ''} aria-controls="schematicCanvas">
        <span class="svs-toggle-mark" aria-hidden="true"></span>
        <span class="svs-toggle-copy"><strong>Показать фигуру по меркам</strong><small>Одежда будет наложена поверх силуэта человека.</small></span>
      </label>
      ${enabled ? `<p class="svs-leg-estimate">${esc(estimate)} ${category === 'bottoms' ? 'Ширина бедра фигуры строится по обхвату одной ноги; остальные ширины ног остаются иллюстративными.' : 'Ширина корпуса спереди условно оценивается как обхват / 5; ширина ног — иллюстративно по росту и обхвату бёдер.'} Это 2D-схема, не скан тела и не 3D-примерка.</p>` : ''}
    </fieldset>`;
  }

  return { REQUIRED, CUTS, makeGeometry, validateFigure, bodyPaths, sceneSvg, control, measurementLabels: MEASUREMENT_LABELS };
});
