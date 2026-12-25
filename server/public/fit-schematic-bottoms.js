(function (root, factory) {
  const catalog = typeof module !== 'undefined' && module.exports
    ? require('./catalog-data') : root.SilverVyCatalog;
  const upper = typeof module !== 'undefined' && module.exports
    ? require('./fit-schematic-upper') : root.SilverVyUpperSchematic;
  const api = factory(catalog, upper);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SilverVyBottomsSchematic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (catalog, upper) {
  const REQUIRED = [...upper.REQUIRED, 'thighCm'];
  const THIGH_FRONT_VIEW_FACTOR = 0.9;
  const thighFrontProjection = circumferenceCm =>
    Number(circumferenceCm) / Math.PI * THIGH_FRONT_VIEW_FACTOR;
  const legOpeningFrontProjection = circumferenceCm => thighFrontProjection(circumferenceCm);
  const fmt = value => Number(value).toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  function validateFigure(body) {
    const validation = upper.validateFigure(body, 'bottoms');
    const errors = { ...validation.errors };
    if (!Number.isFinite(Number(body?.thighCm)) || body?.thighCm === '') {
      errors.thighCm = 'Нужно для фигуры и оценки брюк';
    }
    return {
      ...validation,
      valid: Object.keys(errors).length === 0,
      errors,
      required: REQUIRED.slice()
    };
  }

  function personPaths(body, validation, size) {
    if (!validation?.valid) return null;
    const referenceProduct = catalog.getProduct('shirt');
    const referenceGarment = referenceProduct.sizes.find(row => row.size === 'M');
    const referenceGeometry = upper.makeGeometry(referenceProduct, referenceGarment);
    return upper.bodyPaths(
      body,
      validation.legLengthCm,
      referenceGeometry,
      referenceGarment,
      referenceProduct.sleeveFit,
      null,
      { waistLevelRatio: 0.44, thighAffectsLowerLeg: true }
    );
  }

  function makeGeometry(product, garment, body = null) {
    // Match the shared mannequin's conservative front-view projection so
    // small circumference ease does not become an exaggerated garment width.
    const waistHalf = garment.waistCm / 5;
    const hipHalf = garment.hipCm / 5;
    // Flattened wide-leg fabric reads slightly narrower than a circular
    // circumference projection in this front-view educational schematic.
    const thighFlat = thighFrontProjection(garment.thighCm);
    const crotchY = garment.lengthCm - garment.inseamCm;
    const seatDropCm = 5;
    // Waist and hip landmarks are the mannequin's 44% / 49% body-height
    // levels. Their local garment separation is therefore 5% of height.
    const bodyHeight = Number(body?.heightCm);
    const hipY = (Number.isFinite(bodyHeight) && bodyHeight > 0 ? bodyHeight : 178) * 0.05;
    const legInner = Math.max(1.8, thighFlat * 0.08);
    const seatExtensionHalf = Math.max(legInner, 3.5);
    const legOuter = legInner + thighFlat;
    const hemMultiplier = garment.legOpeningCm / garment.thighCm;
    const hemFlat = legOpeningFrontProjection(garment.legOpeningCm);
    const hemHalf = legInner + hemFlat;
    const hemFlare = hemHalf - legOuter;
    const legWidth = Math.max(1.5, legOuter - hipHalf);
    const curve = [
      `M${-waistHalf} 0`,
      `C${-waistHalf * 0.99} ${hipY * 0.32} ${-hipHalf * 0.97} ${hipY * 0.66} ${-hipHalf} ${hipY}`,
      `C${-hipHalf - legWidth * 0.22} ${hipY + 3} ${-legOuter} ${Math.max(hipY + 5, crotchY - 5)} ${-legOuter} ${crotchY + 3}`,
      `C${-legOuter - hemFlare * 0.12} ${crotchY + 24} ${-hemHalf + hemFlare * 0.32} ${garment.lengthCm * 0.78} ${-hemHalf} ${garment.lengthCm}`,
      `Q${-hemHalf} ${garment.lengthCm + 1.2} ${-hemHalf + 1.4} ${garment.lengthCm + 1.2}`,
      `L${-legInner} ${garment.lengthCm + 1.2}`,
      `L${-legInner} ${crotchY + 3}`,
      `L${-seatExtensionHalf} ${crotchY + 3 + seatDropCm}`,
      `L${seatExtensionHalf} ${crotchY + 3 + seatDropCm}`,
      `L${legInner} ${crotchY + 3}`,
      `L${legInner} ${garment.lengthCm + 1.2}`,
      `L${hemHalf - 1.4} ${garment.lengthCm + 1.2}`,
      `Q${hemHalf} ${garment.lengthCm + 1.2} ${hemHalf} ${garment.lengthCm}`,
      `C${legOuter + hemFlare * 0.68} ${garment.lengthCm * 0.78} ${legOuter + hemFlare * 0.12} ${crotchY + 24} ${legOuter} ${crotchY + 3}`,
      `C${legOuter} ${Math.max(hipY + 5, crotchY - 5)} ${hipHalf + legWidth * 0.22} ${hipY + 3} ${hipHalf} ${hipY}`,
      `C${hipHalf * 0.97} ${hipY * 0.66} ${waistHalf * 0.99} ${hipY * 0.32} ${waistHalf} 0 Z`
    ].join(' ');

    return {
      waistHalf,
      hipHalf,
      thighFlat,
      hemFlat,
      legInner,
      legOuter,
      hemHalf,
      hemMultiplier,
      crotchY,
      seatDropCm,
      seatExtensionHalf,
      hipY,
      maxX: Math.max(waistHalf, hipHalf, hemHalf) + 9,
      measures: [
        { key: 'waistCm', number: 1 },
        { key: 'hipCm', number: 2 },
        { key: 'thighCm', number: 3 },
        { key: 'inseamCm', number: 4 },
        { key: 'lengthCm', number: 5 },
        { key: 'legOpeningCm', number: 6 }
      ],
      outline: curve
    };
  }

  function marker(x1, y1, x2, y2, label, key, value, compact = false, badgeOffset = {}) {
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const badgeX = cx + (badgeOffset.x || 0);
    const badgeY = cy + (badgeOffset.y || 0);
    const radius = compact ? 7 : 8;
    const fontSize = compact ? 9 : 10;
    const vertical = Math.abs(y2 - y1) >= Math.abs(x2 - x1);
    const ticks = vertical
      ? `<path d="M${x1 - 3.5} ${y1}h7 M${x2 - 3.5} ${y2}h7"/>`
      : `<path d="M${x1} ${y1 - 3.5}v7 M${x2} ${y2 - 3.5}v7"/>`;
    const leader = badgeOffset.x || badgeOffset.y
      ? `<path class="svs-leader" d="M${cx} ${cy}L${badgeX} ${badgeY}"/>`
      : '';
    return `<g class="svs-dimension" data-measurement="${key}" data-line-x1="${x1}" data-line-y1="${y1}" data-line-x2="${x2}" data-line-y2="${y2}" data-line-length="${Math.hypot(x2 - x1, y2 - y1)}" data-measurement-value="${value}">
      <path d="M${x1} ${y1}L${x2} ${y2}"/>${ticks}${leader}
      <circle cx="${badgeX}" cy="${badgeY}" r="${radius}"/>
      <text x="${badgeX}" y="${badgeY + fontSize * 0.34}">${label}</text>
    </g>`;
  }

  function trouserDetails(geometry, product) {
    const { waistHalf, hipHalf, hipY, legInner, hemHalf } = geometry;
    const loopPositions = [-0.72, -0.28, 0.28, 0.72];
    const beltLoops = loopPositions.map(position => {
      const loopX = waistHalf * position;
      return `<path class="svs-bottom-details svs-bottom-loop" d="M${loopX - 0.45} 0.6v3.8 M${loopX + 0.45} 0.6v3.8"/>`;
    }).join('');
    const pleatOffsets = product.id === 'trousers' ? [0.18, 0.31] : [0.24];
    const pleats = [-1, 1].flatMap(side => pleatOffsets.map(offset => {
      const startX = side * waistHalf * offset;
      const endX = side * (waistHalf * offset + 1.1);
      return `<path class="svs-bottom-details svs-bottom-pleat" d="M${startX} 3.5 Q${endX} 5.8 ${endX} 8.2"/>`;
    })).join('');
    return [
      `<path class="svs-bottom-details svs-bottom-waistband" d="M${-waistHalf} 0 Q0 0.8 ${waistHalf} 0 L${waistHalf} 3.3 Q0 4.1 ${-waistHalf} 3.3 Z"/>`,
      `<path class="svs-bottom-details" d="M${-waistHalf} 3.3 Q0 4.1 ${waistHalf} 3.3"/>`,
      beltLoops,
      pleats,
      `<path class="svs-bottom-details svs-bottom-pocket" d="M${-waistHalf * 0.72} 3.1 Q${-hipHalf * 0.83} ${hipY * 0.58} ${-hipHalf * 0.9} ${hipY + 1.5} M${waistHalf * 0.72} 3.1 Q${hipHalf * 0.83} ${hipY * 0.58} ${hipHalf * 0.9} ${hipY + 1.5}"/>`,
      `<circle class="svs-bottom-button" cx="2.2" cy="1.65" r="0.65"/>`,
      `<path class="svs-bottom-details" d="M${-hemHalf} ${geometry.length - 1.5} Q0 ${geometry.length + 0.8} ${hemHalf} ${geometry.length - 1.5}"/>`,
    ].join('');
  }

  function sceneSvg({ geometry: sourceGeometry, product, garment, size, compact, body, showPersonModel }) {
    const width = compact ? 360 : 900;
    const height = compact ? 470 : 550;
    const pad = compact ? { y: 65, h: 370, w: 326 } : { y: 72, h: 435, w: 772 };
    const measurements = validateFigure(body);
    const validation = showPersonModel ? measurements : null;
    const person = showPersonModel && validation?.valid ? personPaths(body, validation, garment.size) : null;
    const suppliedHeight = Number(body?.heightCm);
    const bodyHeight = person ? Number(suppliedHeight) : 178;
    const geometry = person ? makeGeometry(product, garment, body) : sourceGeometry;
    const referenceHeight = 190;
    const sizeWidths = product.sizes.map(row => makeGeometry(product, row).maxX * 2);
    const extentW = Math.max(136, ...sizeWidths);
    const scale = Math.min(pad.h / referenceHeight, pad.w / extentW);
    const cx = width / 2;
    const originY = pad.y + (pad.h - referenceHeight * scale) / 2;
    const bodyOriginY = originY + (referenceHeight - bodyHeight) * scale;
    const garmentTopY = bodyOriginY + (person ? person.waistY : bodyHeight * 0.44) * scale;
    const x = value => cx + value * scale;
    const y = value => garmentTopY + value * scale;
    const outlineClass = 'svs-garment';
    const color = /^#[0-9a-f]{6}$/i.test(product.tone || '') ? product.tone : '#b5a28d';
    const title = `${product.name}, размер ${garment.size}`;
    const dimensionMarkup = [
      marker(
        x(-geometry.waistHalf), y(0), x(geometry.waistHalf), y(0),
        '1', 'waistCm', Math.round(garment.waistCm * 0.4 * 10) / 10, compact, { y: compact ? -9 : -11 }
      ),
      marker(
        x(-geometry.hipHalf), y(geometry.hipY), x(geometry.hipHalf), y(geometry.hipY),
        '2', 'hipCm', Math.round(garment.hipCm * 0.4 * 10) / 10, compact, { x: compact ? 10 : 14, y: compact ? 6 : 8 }
      ),
      marker(x(-geometry.legOuter), y(geometry.crotchY + 14), x(-geometry.legInner), y(geometry.crotchY + 14), '3', 'thighCm', Math.round(geometry.thighFlat * 10) / 10, compact),
      marker(x(-geometry.legInner - 7), y(geometry.crotchY), x(-geometry.legInner - 7), y(garment.lengthCm), '4', 'inseamCm', garment.inseamCm, compact),
      marker(x(geometry.legOuter + 10), y(0), x(geometry.legOuter + 10), y(garment.lengthCm), '5', 'lengthCm', garment.lengthCm, compact),
      marker(
        x(-geometry.hemHalf), y(garment.lengthCm), x(-geometry.legInner), y(garment.lengthCm),
        '6', 'legOpeningCm', garment.legOpeningCm, compact, { y: compact ? 11 : 13 }
      )
    ].join('');
    const model = person
      ? `<g class="svs-person-scene" transform="translate(${cx} ${bodyOriginY}) scale(${scale})">${person.paths}</g>`
      : '';
    const garmentScene = `<g class="svs-garment-scene" transform="translate(${cx} ${garmentTopY}) scale(${scale})">
      <path class="${outlineClass}" d="${geometry.outline}" fill="${color}"/>
      ${trouserDetails({ ...geometry, length: garment.lengthCm }, product)}
    </g>`;
    const foot = showPersonModel && person
      ? 'Фигура — по меркам тела · талия 44%, бёдра 49% роста · размеры брюк — учебные данные.'
      : showPersonModel && !validation.valid
        ? 'Недопустимые мерки — фигура скрыта · размеры брюк — учебные данные.'
        : 'Размеры брюк — учебные данные проекта.';
    const classes = `sv-schematic-svg svs-bottoms ${compact ? 'svs-mobile' : 'svs-desktop'}${showPersonModel ? ` svs-person-mode${person ? ' svs-has-person' : ''}` : ''}`;
    return `<svg class="${classes}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
      <title>${esc(title)}</title>
      <text class="svs-eyebrow" x="${compact ? 24 : 38}" y="${compact ? 25 : 32}">ФИГУРА ПО МЕРКАМ · БРЮКИ</text>
      <text class="svs-heading" x="${compact ? 24 : 38}" y="${compact ? 47 : 58}">${esc(product.name)}</text>
      <text class="svs-size" x="${width - (compact ? 24 : 38)}" y="${compact ? 47 : 58}" text-anchor="end">Размер ${esc(garment.size)}</text>
      ${model}
      ${garmentScene}
      ${dimensionMarkup}
      <text class="svs-foot" x="${compact ? 24 : 38}" y="${height - 15}">${esc(foot)}</text>
    </svg>`;
  }

  function control(body, enabled) {
    return upper.control(body, enabled, 'bottoms');
  }

  return {
    REQUIRED, makeGeometry, thighFrontProjection, legOpeningFrontProjection,
    validateFigure, personPaths, sceneSvg, control
  };
});
