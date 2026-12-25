(function (root, factory) {
  'use strict';
  const fit = typeof module === 'object' && module.exports ? require('./fit-engine') : root.SilverVyFit;
  const upper = typeof module === 'object' && module.exports ? require('./fit-schematic-upper') : root.SilverVyUpperSchematic;
  const bottoms = typeof module === 'object' && module.exports ? require('./fit-schematic-bottoms') : root.SilverVyBottomsSchematic;
  const api = factory(fit, upper, bottoms);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SilverVySchematic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (fit, upper, bottoms) {
  'use strict';

  const METRICS = {
    chestCm: { label: 'Грудь', body: 'chestCm', bodyLabel: 'Обхват тела', type: 'girth' },
    waistCm: { label: 'Талия', body: 'waistCm', bodyLabel: 'Обхват тела', type: 'girth' },
    hipCm: { label: 'Бёдра', body: 'hipCm', bodyLabel: 'Обхват тела', type: 'girth' },
    shoulderCm: { label: 'Ширина плеч', body: 'shoulderCm', bodyLabel: 'Ширина тела', type: 'linear' },
    lengthCm: { label: 'Длина изделия', body: null, type: 'linear' },
    sleeveCm: { label: 'Длина рукава', body: 'armLengthCm', bodyLabel: 'Длина руки', type: 'linear' },
    sleeveUpperCm: { label: 'Обхват рукава сверху', body: 'upperArmCm', bodyLabel: 'Обхват руки', check: 'upperArmCm', type: 'girth' },
    cuffCm: { label: 'Обхват у манжеты', body: null, type: 'girth' },
    thighCm: { label: 'Обхват бедра штанины', body: 'thighCm', bodyLabel: 'Обхват одной ноги', type: 'girth' },
    legOpeningCm: { label: 'Расчётный обхват низа штанины', body: null, type: 'girth' },
    inseamCm: { label: 'Внутренний шов изделия', body: null, type: 'linear' }
  };
  const ORDER = {
    tops: ['chestCm', 'waistCm', 'hipCm', 'shoulderCm', 'sleeveCm', 'lengthCm', 'sleeveUpperCm', 'cuffCm'],
    bottoms: ['waistCm', 'hipCm', 'thighCm', 'legOpeningCm', 'inseamCm', 'lengthCm']
  };
  const LIMITS = { ...fit.ranges };
  const STATUS = {
    tight: 'Отрицательная прибавка',
    close: 'Ниже целевого диапазона',
    intended: 'В целевом диапазоне',
    loose: 'Выше целевого диапазона',
    unknown: 'Нет сравнения'
  };

  const finite = value => value !== '' && value !== null && value !== undefined && Number.isFinite(Number(value));
  const fmt = value => Number(value).toFixed(1).replace('.', ',');
  const signed = value => `${Number(value) > 0 ? '+' : ''}${fmt(value)}`;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const isBodyValue = (body, key, errors) => {
    if (!key || !finite(body && body[key]) || errors && errors[key]) return false;
    const value = Number(body[key]);
    const range = LIMITS[key];
    return !range || (value >= range[0] && value <= range[1]);
  };
  const display = value => finite(value) ? `${fmt(value)} см` : '—';

  function makeGeometry(product, garment) {
    if (product.category === 'tops') return upper.makeGeometry(product, garment);
    return bottoms.makeGeometry(product, garment);
  }

  function sceneSvg({ geometry, product, garment, size, compact, body, showPersonModel }) {
    if (geometry.kind === 'tops') {
      return upper.sceneSvg({ geometry, product, garment, size, compact, body, showPersonModel });
    }
    return bottoms.sceneSvg({ geometry, product, garment, size, compact, body, showPersonModel });
  }

  function render({ product, size, result, body, showPersonModel = false } = {}) {
    const category = product && product.category === 'bottoms' ? 'bottoms' : 'tops';
    const heading = category === 'tops' ? 'Верхняя одежда' : 'Брюки';
    const garment = product && Array.isArray(product.sizes)
      ? product.sizes.find(row => row.size === size) : null;
    const errors = result && result.errors || {};
    const bodyValues = body && typeof body === 'object' ? body : {};
    const fitRow = result && Array.isArray(result.rows)
      ? result.rows.find(row => row.size === size) : null;
    const checks = fitRow && Array.isArray(fitRow.checks) ? fitRow.checks : [];
    const keys = ORDER[category].filter(key => garment && finite(garment[key]));
    const sizeText = esc(size || '—');

    if (!product || !garment) {
      return {
        svg: '<div class="sv-schematic-empty">Контур недоступен: для выбранного размера нет данных изделия.</div>',
        copy: '<p class="sv-schematic-empty">Мерки тела не используются вместо размерных данных изделия.</p>'
      };
    }

    const geometry = makeGeometry(product, garment);
    const svg = `${sceneSvg({ geometry, product, garment, size: sizeText, compact: false, body: bodyValues, showPersonModel })}${sceneSvg({ geometry, product, garment, size: sizeText, compact: true, body: bodyValues, showPersonModel })}`;
    const cards = keys.map(key => {
      const meta = METRICS[key];
      const zone = geometry.measures.find(item => item.key === key);
      const index = zone ? zone.number : '–';
      const check = checks.find(item => item.key === (meta.check || key));
      const assessed = !!(check && finite(check.easeCm));
      const bodyAvailable = isBodyValue(bodyValues, meta.body, errors);
      const bodyText = bodyAvailable ? display(bodyValues[meta.body]) : 'не указана';
      const garmentText = display(garment[key]);
      const isGirth = meta.type === 'girth';
      const bottomProjection = category === 'bottoms';
      const projectedWidth = bottomProjection
        ? ['thighCm', 'legOpeningCm'].includes(key)
          ? bottoms.thighFrontProjection(garment[key])
          : Number(garment[key]) * 0.4
        : Number(garment[key]) / 2;
      const half = isGirth ? `${fmt(projectedWidth)} см` : null;
      const widthLabel = bottomProjection ? 'ширина фронтальной проекции' : 'в развёртке';
      const comparison = assessed
        ? `<span class="sv-schematic-ease">Прибавка ${signed(check.easeCm)} см</span><span class="sv-schematic-status sv-schematic-status--${esc(check.status)}">${esc(STATUS[check.status] || 'Проверено')}</span>${Array.isArray(check.target) ? `<span class="sv-schematic-target">Цель ${fmt(check.target[0])}–${fmt(check.target[1])} см</span>` : ''}`
        : key === 'inseamCm'
          ? '<span class="sv-schematic-unassessed">Положение шагового шва относительно низа изделия; не участвует в подборе размера</span>'
        : key === 'legOpeningCm'
          ? '<span class="sv-schematic-unassessed">Проектная оценка по силуэту изделия; не является физическим обмером</span>'
        : ['shoulderCm', 'sleeveCm'].includes(key)
          ? '<span class="sv-schematic-unassessed">Учитывается совместно в расчёте манжеты ниже, если заполнены мерки руки и плеч</span>'
          : '<span class="sv-schematic-unassessed">Движок не оценивает эту зону</span>';
      const bodyLine = key === 'inseamCm'
        ? '<span class="sv-schematic-body">Мерка ноги влияет только на фигуру человека</span>'
        : key === 'legOpeningCm'
          ? `<span class="sv-schematic-body">Расчёт из обхвата бедра штанины и коэффициента силуэта ${fmt(product.legOpeningRatio * 100)}%</span>`
        : meta.body
        ? `<span class="sv-schematic-body">${esc(meta.bodyLabel)}: ${esc(bodyText)}</span>`
        : '<span class="sv-schematic-body">Сопоставимой мерки тела нет</span>';
      return `<li class="sv-schematic-card" data-measurement="${esc(key)}">
        <span class="sv-schematic-index">${esc(index)}</span>
        <div class="sv-schematic-card-main">
          <strong>${esc(meta.label)}</strong>
          <span class="sv-schematic-garment">${isGirth ? `Окружность изделия ${garmentText} · ${widthLabel} ${half}` : `Мерка изделия ${garmentText}`}</span>
          ${bodyLine}
          ${comparison}
        </div>
      </li>`;
    }).join('');
    const missingBody = keys.some(key => METRICS[key].body && !isBodyValue(bodyValues, METRICS[key].body, errors));
    const bodyNotice = missingBody
      ? '<p class="sv-schematic-body-note">Заполните мерки, чтобы сравнить размер с параметрами изделия.</p>' : '';
    const compatibility = fitRow
      ? `<p class="sv-schematic-engine">${fitRow.tooSmall ? 'Изделие меньше одной или нескольких мерок.' : 'Изделие не меньше указанных мерок.'} Посадка зависит от ткани и предпочтений.</p>`
      : '';
    const mapping = 'Номер у линии совпадает с номером карточки мерки ниже.';
    const copy = `<section class="sv-schematic-info" aria-label="Мерки выбранного размера">
      <div class="sv-schematic-heading"><span class="sv-schematic-kicker">Выбранный размер</span><strong>${esc(heading)} · ${sizeText}</strong></div>
       ${category === 'bottoms' ? bottoms.control(bodyValues, showPersonModel) : upper.control(bodyValues, showPersonModel, category)}
      <p class="sv-schematic-map">${mapping}</p>
      ${bodyNotice}
      <ul class="sv-schematic-metrics">${cards}</ul>
      <div class="sv-schematic-legend">
        <strong>Как читать схему</strong>
        <p>Размеры изделия указаны в сантиметрах. Прибавка — разница между вещью и вашими мерками: чем она больше, тем свободнее посадка.</p>
        <p>Схема помогает сравнить размеры, но не показывает, как ткань ведёт себя в движении.</p>
      </div>
      ${compatibility}
      <span class="schematic-caption">Посадка зависит от ткани и ваших предпочтений.</span>
    </section>`;
    return { svg, copy };
  }

  return { render, makeGeometry };
});
