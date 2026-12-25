(() => {
  'use strict';
  const catalog = window.SilverVyCatalog;
  const fit = window.SilverVyFit;
  const upperSchematic = window.SilverVyUpperSchematic;
  const bottomsSchematic = window.SilverVyBottomsSchematic;
  const byId = id => document.getElementById(id);
  if (!catalog || !fit || !byId('bodyForm')) return;
  const apiReady = window.SilverVyApiReady ||= import('./api-client.js').then(() => window.SilverVyApi);
  const apiRequest = (...args) => apiReady.then(client => client.request(...args));
  const form = byId('bodyForm');
  const productSelect = byId('productSelect');
  const sizePicker = byId('sizePicker');
  const compare = byId('comparison');
  const recommendation = byId('recommendation');
  const warnings = byId('warnings');
  const schematicCanvas = byId('schematicCanvas');
  const schematicCopy = byId('schematicCopy');
  const products = catalog.products;
  const params = new URLSearchParams(location.search);
  let product = catalog.getProduct(params.get('product')) || products[0];
  let selectedSize = params.get('size') || 'M';
  let showPersonModel = false;
  let latestFit = null;
  let requestVersion = 0;
  let serviceStatus = null;
  let generationBusy = false;
  const storedKey = 'silvervy-fitting-body-v2';
  const editedKeys = new Set();
  let profileRequest = 0;
  let profileSaveVersion = 0;
  let profileSaveTimer = null;
  let photoRevision = 0;
  const bodyKeys = window.SilverVyMeasurements.keys;
  for (const [key, range] of Object.entries(fit.ranges)) {
    const input = form.elements.namedItem(key);
    if (input) { input.min = String(range[0]); input.max = String(range[1]); }
  }
  const labels = { chestCm: 'Обхват груди', waistCm: 'Обхват талии', hipCm: 'Обхват бёдер', shoulderCm: 'Ширина плеч', lengthCm: 'Длина изделия', sleeveCm: 'Длина рукава', sleeveUpperCm: 'Обхват рукава сверху', cuffCm: 'Обхват у манжеты', upperArmCm: 'Обхват верхней части руки', thighCm: 'Обхват бедра', legOpeningCm: 'Расчётный обхват низа штанины', inseamCm: 'Внутренний шов изделия' };
  const dimensionKeys = ['chestCm', 'waistCm', 'hipCm', 'shoulderCm', 'lengthCm', 'sleeveCm', 'sleeveUpperCm', 'cuffCm', 'thighCm', 'legOpeningCm', 'inseamCm'];
  const figureRequiredKeys = new Set(upperSchematic?.REQUIRED || []);
  const statusText = { tight: 'Меньше мерки', close: 'Плотнее желаемого', intended: 'Подходит', loose: 'Свободнее желаемого', unknown: 'Нет данных' };
  const calibration = window.SilverVyPhotoCalibration(byId('photoCalibration'), {
    getContext: () => ({ product, garment: product.sizes.find(row => row.size === selectedSize), body: bodyValues() }),
    onChange: () => { requestVersion += 1; clearPhoto(); }
  });
  function owner() {
    try { return String(JSON.parse(localStorage.getItem('user'))?.id || 'guest'); } catch { return 'guest'; }
  }
  let currentOwner = owner();
  function clearPhoto() {
    byId('photoResult').replaceChildren();
    byId('photoStatus').textContent = '';
  }

  function readStored() {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(storedKey) || '{}');
      if (!parsed || parsed.owner !== owner()) return {};
      (parsed.editedKeys || []).filter(key => bodyKeys.includes(key)).forEach(key => editedKeys.add(key));
      return parsed.values || {};
    } catch { return {}; }
  }
  function bodyValues() {
    return Object.fromEntries(bodyKeys.map(key => [key, form.elements[key].value]));
  }
  function selectedPreference() {
    return form.querySelector('input[name="preference"]:checked')?.value || 'intended';
  }
  function saveBody() {
    try { sessionStorage.setItem(storedKey, JSON.stringify({ owner: owner(), values: bodyValues(), editedKeys: [...editedKeys] })); } catch { /* session storage may be unavailable */ }
  }
  async function persistLabToProfile() {
    const token = localStorage.getItem('token');
    if (!token) return;
    const version = ++profileSaveVersion;
    const source = byId('profileSource');
    const measurements = Object.fromEntries(bodyKeys.map(key => {
      const value = bodyValues()[key];
      return [key, value === '' ? null : Number(value)];
    }));
    try {
      const response = await apiRequest('/api/auth/profile', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(measurements)
      });
      const data = await response.json().catch(() => ({}));
      if (version !== profileSaveVersion || localStorage.getItem('token') !== token) return;
      if (!response.ok) {
        source.textContent = data.message || 'Не удалось сохранить мерки лаборатории в профиль.';
        return;
      }
      localStorage.setItem('silvervy-profile-revision', String(Date.now()));
      source.textContent = 'Корректные мерки лаборатории синхронизированы с профилем. Вес и поля, которых нет в лаборатории, сохранены.';
    } catch {
      if (version === profileSaveVersion) source.textContent = 'Не удалось синхронизировать лабораторию с профилем. Значения сохранены в этой вкладке.';
    }
  }
  function scheduleProfileSave() {
    clearTimeout(profileSaveTimer);
    profileSaveVersion += 1;
    if (!localStorage.getItem('token')) {
      byId('profileSource').textContent = 'Гостевой режим: значения сохранены в этой вкладке. Войдите, чтобы синхронизировать лабораторию с профилем.';
      return;
    }
    if (Object.keys(fit.validate(bodyValues(), product.category)).length) {
      byId('profileSource').textContent = 'Исправьте некорректные или обязательные мерки; профиль сохранится после проверки значений.';
      return;
    }
    byId('profileSource').textContent = 'Сохраняем корректные мерки лаборатории в профиль…';
    profileSaveTimer = setTimeout(persistLabToProfile, 650);
  }
  function renderProductOptions() {
    productSelect.innerHTML = products.map(item => `<option value="${item.id}">${item.name} · ${item.category === 'tops' ? 'верх' : 'низ'}</option>`).join('');
    productSelect.value = product.id;
    const chestLabel = form.querySelector('[data-field="chestCm"] span');
    if (chestLabel) chestLabel.innerHTML = product.category === 'tops'
      ? 'Обхват груди, см <b>*</b>'
      : 'Обхват груди, см <em>необязательно для низа</em>';
    const thighLabel = form.querySelector('[data-field="thighCm"] span');
    if (thighLabel) thighLabel.innerHTML = product.category === 'bottoms'
      ? 'Обхват бедра одной ноги, см <b>*</b>'
      : 'Обхват бедра одной ноги, см <em>необязательно для верха</em>';
    renderPhotoAvailability();
  }
  function sizeBlockMessage(row) {
    const undersized = row?.checks?.filter(check => Number.isFinite(check.easeCm) && check.easeCm < 0) || [];
    if (!undersized.length) return '';
    const details = undersized.map(check => `${check.label.toLowerCase()} на ${Math.abs(check.easeCm).toFixed(1)} см`).join(', ');
    return `Размер ${row.size} мал по меркам: ${details}. Примерка этого размера недоступна.`;
  }
  function updateGenerationGuard() {
    const row = latestFit?.rows?.find(item => item.size === selectedSize);
    const blockMessage = sizeBlockMessage(row);
    const notice = byId('photoSizeFitNotice');
    const button = byId('generatePhoto');
    if (notice) notice.textContent = blockMessage;
    if (button) button.disabled = generationBusy || Boolean(blockMessage);
  }
  function renderSizePicker() {
    if (!product.sizes.some(row => row.size === selectedSize)) selectedSize = 'M';
    sizePicker.innerHTML = product.sizes.map(row => {
      const fitRow = latestFit?.rows?.find(item => item.size === row.size);
      const incompatible = latestFit?.status === 'ready' && fitRow?.tooSmall === true;
      return `<button type="button" data-size="${row.size}" class="${incompatible ? 'is-incompatible' : ''}" aria-pressed="${row.size === selectedSize}"${incompatible ? ' title="Этот размер не подходит по вашим меркам"' : ''}>${row.size}</button>`;
    }).join('');
  }
  function renderErrors(errors = {}) {
    bodyKeys.forEach(key => {
      const input = form.elements[key];
      const error = byId(`error-${key}`);
      const message = errors[key] || '';
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
      error.textContent = message;
    });
  }
  function syncFigureRequirements() {
    for (const key of new Set([...figureRequiredKeys, 'thighCm'])) {
      const input = form.elements.namedItem(key);
      if (!input) continue;
      const requiredForFigure = showPersonModel && ['tops', 'bottoms'].includes(product.category) &&
        (figureRequiredKeys.has(key) || product.category === 'bottoms' && key === 'thighCm');
      const requiredForBottoms = product.category === 'bottoms' && key === 'thighCm';
      const required = requiredForFigure || requiredForBottoms;
      input.required = required;
      input.setAttribute('aria-required', required ? 'true' : 'false');
      const optionalLabel = input.closest('label')?.querySelector('span em');
      if (optionalLabel) optionalLabel.textContent = key === 'thighCm'
        ? (requiredForBottoms ? 'обязательно для брюк' : 'необязательно для верха')
        : required ? 'обязательно для фигуры' : 'необязательно';
    }
  }
  function evaluateNow() {
    syncFigureRequirements();
    const preference = selectedPreference();
    latestFit = fit.evaluate(product, bodyValues(), preference);
    renderSizePicker();
    updateGenerationGuard();
    const figureErrors = showPersonModel && ['tops', 'bottoms'].includes(product.category) && upperSchematic
      ? upperSchematic.validateFigure(bodyValues()).errors : {};
    renderErrors({ ...latestFit.errors, ...figureErrors });
    renderRecommendation(latestFit);
    renderWarnings(latestFit.warnings || []);
    renderComparison(latestFit);
    renderSchematic(latestFit);
    calibration.refresh();
    byId('photoRequestMeta').textContent = `Для примерки: ${product.name}, размер ${selectedSize}. Используются мерки из этой формы.`;
    requestVersion += 1;
    return latestFit;
  }
  function renderRecommendation(result) {
    if (result.status === 'invalid') {
      recommendation.innerHTML = '<strong>Проверьте мерки</strong><p>Заполните обязательные поля.</p>';
    } else if (result.status === 'unavailable') {
      recommendation.innerHTML = '<strong>Размеры пока недоступны</strong><p>Для этой вещи ещё нет размерной сетки.</p>';
    } else if (!result.recommendedSize) {
      recommendation.innerHTML = '<strong>Подходящий размер не найден</strong><p>В текущей сетке нет размера, который не меньше всех указанных мерок. Сравните зоны в таблице.</p>';
    } else {
      const row = result.rows.find(item => item.size === result.recommendedSize);
      const notAllTarget = row?.checks.some(check => check.status !== 'intended');
      recommendation.innerHTML = `<strong>Подходящий размер: ${result.recommendedSize}</strong><p>${notAllTarget ? 'Размер не меньше ваших мерок, но прибавка в некоторых зонах отличается от выбранной посадки.' : 'Сравните посадку с вашими предпочтениями.'}</p>`;
    }
  }
  function renderWarnings(items) {
    warnings.innerHTML = items.map(item => `<li>${item}</li>`).join('');
  }
  function renderComparison(result) {
    if (result.status !== 'ready') {
      compare.innerHTML = '<p class="sv-note">Заполните мерки, чтобы сравнить все размеры изделия.</p>';
      return;
    }
    const dataRows = [];
    dimensionKeys.forEach(key => {
      if (product.sizes.some(row => Number.isFinite(row[key]))) {
        dataRows.push(`<tr><th>${labels[key] || key}, см</th>${result.rows.map(row => `<td>${Number.isFinite(row.garment[key]) ? row.garment[key].toFixed(1) : '—'}</td>`).join('')}</tr>`);
      }
      const checkKey = key === 'sleeveUpperCm' ? 'upperArmCm' : key;
      const checkRow = result.rows[0]?.checks.find(check => check.key === checkKey);
      if (checkRow) {
        const bodyValue = checkRow.bodyCm;
        dataRows.push(`<tr class="ease-row"><th>Тело: ${labels[key] || key}, см</th>${result.rows.map(row => {
          const check = row.checks.find(item => item.key === checkKey);
          return `<td>${check?.bodyCm?.toFixed(1) ?? bodyValue?.toFixed(1) ?? '—'}</td>`;
        }).join('')}</tr>`);
        dataRows.push(`<tr><th>Прибавка: ${labels[key] || key}, см</th>${result.rows.map(row => {
          const check = row.checks.find(item => item.key === checkKey);
          if (!check || check.easeCm === null) return '<td>—</td>';
          return `<td><strong>${check.easeCm > 0 ? '+' : ''}${check.easeCm.toFixed(1)}</strong><br><span class="status-tag ${check.status}">${statusText[check.status]}</span><br><small>цель ${check.target[0]}–${check.target[1]}</small></td>`;
        }).join('')}</tr>`);
      }
    });
    if (product.category === 'tops') {
      const number = value => value == null ? 'не оценивается' : value.toFixed(1);
      if (product.sleeveFit?.lengthMode === 'short') {
        dataRows.push(`<tr><th>Край короткого рукава от плечевой точки, см</th>${result.rows.map(row => `<td>${number(row.sleeve.effectiveSleeveCm)}</td>`).join('')}</tr>`);
      } else {
        dataRows.push(`<tr><th>Спуск плечевого шва, см</th>${result.rows.map(row => `<td>${number(row.sleeve.shoulderDropCm)}</td>`).join('')}</tr>`);
        dataRows.push(`<tr><th>Манжета относительно запястья, см<br><small>+ за запястьем; − выше него</small></th>${result.rows.map(row => `<td>${number(row.sleeve.cuffOffsetCm)}</td>`).join('')}</tr>`);
      }
      dataRows.push(`<tr><th>Посадка рукава</th>${result.rows.map(row => `<td>${row.sleeve.label}</td>`).join('')}</tr>`);
    }
    const sizes = result.rows.map(row => `<th>${row.size}${row.size === result.recommendedSize ? '<br><small>ближайший*</small>' : ''}</th>`).join('');
    const fitRows = result.rows.map(row =>
      `<td class="${row.tooSmall ? 'fit-no' : 'fit-yes'}">${row.tooSmall ? 'Не подходит' : 'Подходит'}</td>`
    ).join('');
    compare.innerHTML = `<table><thead><tr><th>Параметр</th>${sizes}</tr></thead><tbody>${dataRows.join('')}<tr class="selected"><th>Итог</th>${fitRows}</tr></tbody></table><p class="sv-note">Прибавка показывает разницу между вещью и вашими мерками. Отрицательное значение окружности означает, что изделие уже.${product.category === 'bottoms' ? ' Длина ноги влияет только на фигуру; длина и внутренний шов самих брюк указаны в таблице изделия.' : ''}</p>`;
  }
  function renderSchematic(result) {
    const rendered = window.SilverVySchematic.render({ product, size: selectedSize, result, body: bodyValues(), showPersonModel });
    schematicCanvas.innerHTML = rendered.svg;
    const sleeve = result.rows?.find(row => row.size === selectedSize)?.sleeve;
    const sleeveDetails = product.sleeveFit?.lengthMode === 'short'
      ? sleeve?.status === 'short'
        ? '<p class="sv-note">Для короткого рукава сравнение с запястьем не применяется.</p>'
        : '<p class="sv-note">Укажите ширину плеч, чтобы увидеть положение края рукава.</p>'
      : sleeve?.status === 'estimated'
        ? `<p>Спуск плечевого шва: ${sleeve.shoulderDropCm.toFixed(1)} см · манжета: ${sleeve.cuffOffsetCm > 0 ? '+' : ''}${sleeve.cuffOffsetCm.toFixed(1)} см от запястья.</p><p class="sv-note">Сравните длину с фото: схема не моделирует драпировку ткани.</p>`
        : '<p class="sv-note">Добавьте длину руки и ширину плеч, чтобы увидеть оценку манжеты.</p>';
    schematicCopy.innerHTML = rendered.copy + (sleeve ? `<section class="sv-sleeve-summary"><h3>Посадка рукава · ${selectedSize}</h3><p>${sleeve.label}.</p>${sleeveDetails}</section>` : '');
  }
  schematicCopy.addEventListener('change', event => {
    if (event.target.id !== 'showFigureModel') return;
    showPersonModel = event.target.checked;
    evaluateNow();
    byId('showFigureModel')?.focus();
  });

  renderProductOptions();
  const persisted = readStored();
  bodyKeys.forEach(key => { if (persisted[key] !== undefined) form.elements[key].value = persisted[key]; });
  renderSizePicker();
  evaluateNow();

  form.addEventListener('input', event => {
    if (event.target.matches('input[type="number"]')) {
      editedKeys.add(event.target.name);
      saveBody();
      scheduleProfileSave();
    }
    byId('photoResult').replaceChildren();
    byId('photoStatus').textContent = '';
    evaluateNow();
  });
  form.addEventListener('change', event => {
    if (event.target.name === 'preference') { clearPhoto(); evaluateNow(); }
  });
  productSelect.addEventListener('change', () => {
    product = catalog.getProduct(productSelect.value) || products[0];
    if (!['tops', 'bottoms'].includes(product.category)) showPersonModel = false;
    renderProductOptions();
    renderSizePicker();
    evaluateNow();
    byId('photoResult').replaceChildren();
    byId('photoStatus').textContent = '';
  });
  sizePicker.addEventListener('click', event => {
    const button = event.target.closest('[data-size]');
    if (!button) return;
    selectedSize = button.dataset.size;
    renderSizePicker();
    evaluateNow();
    byId('photoResult').replaceChildren();
    byId('photoStatus').textContent = '';
  });
  const burger = document.querySelector('.burger-icon');
  const links = document.querySelector('.nav-links');
  burger?.addEventListener('click', () => links?.classList.toggle('active'));
  document.addEventListener('click', event => { if (!event.target.closest('.burger-menu')) links?.classList.remove('active'); });

  async function loadServiceStatus() {
    const authHint = byId('photoAuthHint');
    try {
      const response = await apiRequest('/api/status', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('status unavailable');
      serviceStatus = await response.json();
    } catch {
      serviceStatus = { mode: 'catalog-only', tryOnAvailable: false };
    }
    renderPhotoAvailability();
    authHint.innerHTML = localStorage.getItem('token') ? '' : 'Для фото-примерки <a href="account.html">войдите в аккаунт</a>. Подбор размера доступен без входа.';
  }
  function renderPhotoAvailability() {
    const panel = byId('photoAvailability');
    if (!panel) return;
    if (!serviceStatus) {
      panel.textContent = 'Проверяем доступность фото-примерки…';
    } else if (serviceStatus.mode === 'catalog-only' || !serviceStatus.tryOnAvailable) {
      panel.textContent = 'Фото-примерка сейчас недоступна. Подбор размера работает.';
    } else if (product.category === 'bottoms') {
      panel.textContent = 'Экспериментальная фото-примерка брюк через IDM-VTON: используется ручная маска нижней части тела. Проверьте результат по схеме и меркам; точная посадка не гарантируется.';
    } else {
      panel.textContent = 'Фото-примерка доступна для верхней одежды.';
    }
  }
  loadServiceStatus();

  async function loadProfile(force = false) {
    const source = byId('profileSource');
    const token = localStorage.getItem('token');
    if (!token) { source.textContent = 'Гостевой режим: используйте поля лаборатории или войдите, чтобы загрузить профиль.'; return; }
    const version = ++profileRequest;
    source.textContent = 'Загружаем сохранённые мерки профиля…';
    try {
      const response = await apiRequest('/api/auth/profile', { headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json().catch(() => ({}));
      if (version !== profileRequest || localStorage.getItem('token') !== token) return;
      if (!response.ok) { source.textContent = data.message || 'Не удалось загрузить профиль. Введённые мерки сохранены в этой вкладке.'; return; }
      const before = JSON.stringify(bodyValues());
      const profile = data.user?.bodyMeasurements || {};
      if (force) editedKeys.clear();
      const current = force ? Object.fromEntries(bodyKeys.map(key => [key, ''])) : bodyValues();
      const merged = window.SilverVyMeasurements.mergeProfile(current, profile, editedKeys);
      bodyKeys.forEach(key => { form.elements[key].value = merged[key] ?? ''; });
      source.textContent = Object.keys(profile).length
        ? `Мерки профиля загружены. ${editedKeys.size ? 'Ваши изменения в лаборатории оставлены без перезаписи.' : 'Для примерки можно изменить любые поля ниже.'}`
        : 'В профиле пока нет сохранённых мерок. Заполните поля лаборатории.';
      saveBody();
      if (before !== JSON.stringify(bodyValues())) { clearPhoto(); evaluateNow(); }
    } catch { if (version === profileRequest) source.textContent = 'Профиль недоступен. Используйте текущие мерки лаборатории; они не потеряны.'; }
  }
  byId('importProfile').addEventListener('click', () => loadProfile(true));
  window.addEventListener('focus', () => loadProfile());
  window.addEventListener('storage', event => {
    if (!['user', 'token', 'silvervy-profile-revision'].includes(event.key)) return;
    if (owner() !== currentOwner) {
      currentOwner = owner(); editedKeys.clear();
      bodyKeys.forEach(key => { form.elements[key].value = ''; });
      calibration.clear(); photoInput.value = ''; photoRevision += 1;
      clearPhoto(); evaluateNow();
    }
    loadProfile();
  });
  window.addEventListener('silvervy:session-expired', event => {
    byId('profileSource').textContent = event.detail.message;
    byId('photoAuthHint').innerHTML = 'Сессия сайта завершена. <a href="account.html">Войти заново</a>. Текущие мерки в лаборатории не удалены.';
  });
  loadProfile();

  function compressPhoto(file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return Promise.reject(new Error('Выберите JPEG, PNG или WebP.'));
    }
    if (file.size > 12 * 1024 * 1024) return Promise.reject(new Error('Исходное фото должно быть не больше 12 МБ.'));
    return createImageBitmap(file).then(bitmap => {
      if (bitmap.width < 512 || bitmap.height < 768 || bitmap.height <= bitmap.width) {
        bitmap.close();
        throw new Error('Нужно вертикальное фото анфас в полный рост не меньше 512 × 768 пикселей.');
      }
      const max = 1200;
      const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#f3f1e9';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      return canvas.toDataURL('image/jpeg', .84);
    });
  }
  const photoInput = byId('personPhoto');
  photoInput.addEventListener('change', async () => {
    const file = photoInput.files?.[0];
    const revision = ++photoRevision;
    calibration.clear();
    byId('photoConsent').checked = false;
    byId('fileName').textContent = file ? `${file.name} · ${Math.round(file.size / 1024)} КБ` : 'Файл не выбран';
    requestVersion += 1;
    byId('photoResult').replaceChildren();
    byId('photoStatus').textContent = '';
    if (file) {
      try {
        const data = await compressPhoto(file);
        if (revision !== photoRevision) return;
        await calibration.load(data);
      } catch (error) { if (revision === photoRevision) byId('photoStatus').textContent = error.message; }
    }
  });
  byId('photoConsent').addEventListener('change', () => {
    requestVersion += 1;
    byId('photoResult').replaceChildren();
  });
  byId('generatePhoto').addEventListener('click', async () => {
    const status = byId('photoStatus');
    const resultArea = byId('photoResult');
    const currentFit = evaluateNow();
    const sizeReason = sizeBlockMessage(currentFit.rows?.find(row => row.size === selectedSize));
    if (sizeReason) { status.textContent = sizeReason; return; }
    const versionAtStart = requestVersion;
    const token = localStorage.getItem('token');
    const file = photoInput.files?.[0];
    if (!['tops', 'bottoms'].includes(product.category)) {
      status.textContent = 'Фото-примерка доступна для верхней одежды и брюк.';
      return;
    }
    if (!serviceStatus || !serviceStatus.tryOnAvailable || serviceStatus.mode !== 'full') {
      status.textContent = serviceStatus?.message || 'Фото-примерка сейчас недоступна. Сравнение размеров работает.';
      return;
    }
    if (!token) {
      status.innerHTML = 'Чтобы создать фото-примерку, <a href="account.html">войдите в аккаунт</a>.';
      return;
    }
    if (!file || !byId('photoConsent').checked) {
      status.textContent = 'Выберите фото и подтвердите отправку.';
      return;
    }
    if (currentFit.status !== 'ready' || !currentFit.rows.some(row => row.size === selectedSize)) {
      status.textContent = 'Сначала заполните обязательные мерки корректными значениями.';
      return;
    }
    generationBusy = true;
    updateGenerationGuard();
    resultArea.replaceChildren();
    status.textContent = 'Готовим фото…';
    let stage = null;
    try {
      if (!calibration.image) throw new Error('Дождитесь подготовки фото или выберите корректный файл.');
      const calibrationPayload = calibration.payload();
      const personImage = calibration.image;
      if (versionAtStart !== requestVersion) { status.textContent = 'Выбор изменился. Нажмите ещё раз.'; return; }
      stage = document.createElement('div');
      stage.className = 'tryon-stage is-generating';
      const beforeImage = document.createElement('img');
      beforeImage.className = 'tryon-stage-image tryon-before';
      beforeImage.src = personImage;
      beforeImage.alt = 'Исходное фото';
      const progress = document.createElement('div');
      progress.className = 'tryon-progress';
      progress.textContent = 'Подбираем выбранный размер…';
      stage.append(beforeImage, progress);
      resultArea.replaceChildren(stage);
      const measurements = Object.fromEntries(bodyKeys.map(key => {
        const value = bodyValues()[key];
        return [key, value === '' ? null : Number(value)];
      }));
      const response = await apiRequest('/api/try-on', {
        method: 'POST',
        signal: AbortSignal.timeout(300000),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ personImage, productId: product.id, size: selectedSize, measurements,
          preference: selectedPreference(), calibration: calibrationPayload })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401) byId('photoAuthHint').innerHTML = 'Срок входа истёк. <a href="account.html">Войдите ещё раз</a>.';
        throw new Error(data.message || 'Не удалось создать фото-примерку.');
      }
      if (versionAtStart !== requestVersion) {
        status.textContent = 'Выбор изменился во время обработки. Повторите примерку.';
        stage.classList.remove('is-generating');
        stage.querySelector('.tryon-progress')?.remove();
        return;
      }
      if (typeof data.image !== 'string' || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data.image)) {
        throw new Error('Не удалось получить изображение. Сравнение мерок остаётся доступным.');
      }
      const image = document.createElement('img');
      image.className = 'tryon-stage-image tryon-after';
      image.src = data.image;
      image.alt = `Примерка: ${product.name}, размер ${selectedSize}`;
      const notice = document.createElement('p');
      notice.className = 'sv-note';
      notice.textContent = product.category === 'bottoms'
        ? 'Экспериментальная визуализация: сверьте ширину бёдер и штанин, а также длину низа с таблицей и схемой. Длина ноги человека не ограничивает длину брюк; генерация может изменить посадку и складки.'
        : 'Сравните длину рукавов и общий объём. Фото помогает представить образ, но фактическая посадка может отличаться.';
      await image.decode().catch(() => {});
      if (versionAtStart !== requestVersion) {
        status.textContent = 'Выбор изменился во время обработки. Повторите примерку.';
        stage.classList.remove('is-generating');
        stage.querySelector('.tryon-progress')?.remove();
        return;
      }
      stage.querySelector('.tryon-progress')?.remove();
      stage.append(image);
      requestAnimationFrame(() => {
        stage.classList.remove('is-generating');
        stage.classList.add('is-revealing');
        image.classList.add('is-visible');
        beforeImage.classList.add('is-softened');
      });
      await new Promise(resolve => window.setTimeout(resolve, 900));
      if (versionAtStart !== requestVersion) {
        stage.className = 'tryon-stage';
        beforeImage.classList.remove('is-softened');
        stage.replaceChildren(beforeImage);
        status.textContent = 'Выбор изменился во время обработки. Повторите примерку.';
        return;
      }
      stage.className = 'tryon-stage is-result-ready';
      stage.replaceChildren(image, notice);
      status.textContent = product.category === 'bottoms'
        ? 'Готово. Сверьте ширину и длину брюк со схемой; проверьте складки и обувь вручную.'
        : 'Готово. Сравните рукава и общий силуэт выбранного размера.';
    } catch (error) {
      if (stage) {
        stage.classList.remove('is-generating', 'is-revealing');
        stage.querySelector('.tryon-progress')?.remove();
        stage.querySelector('.tryon-after')?.remove();
        stage.querySelector('.tryon-before')?.classList.remove('is-softened');
      }
      if (versionAtStart === requestVersion) status.textContent = error.name === 'TimeoutError'
        ? 'Не дождались фото-примерки. Попробуйте ещё раз.'
        : error.message || 'Фото-примерка временно недоступна.';
    } finally {
      generationBusy = false;
      updateGenerationGuard();
    }
  });
})();
