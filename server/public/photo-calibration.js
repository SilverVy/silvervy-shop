(function (root) {
    'use strict';
    root.SilverVyPhotoCalibration = function (container, { getContext, onChange }) {
        const geometry = root.SilverVyGeometry;
        const categoryFor = context => context.product.category === 'bottoms' ? 'bottoms' : 'tops';
        let activeCategory = categoryFor(getContext());
        let image = null, source = '', points = structuredClone(geometry.defaultsForProduct(getContext().product));
        let selected = 'crown', dragging = false;
        let current = null, loadVersion = 0;
        const reviewed = new Set();
        let autoDetectedKeys = new Set();
        container.innerHTML = `<h4>Калибровка фото по вашим меркам</h4>
          <p class="sv-note calibration-intro"></p>
          <div class="calibration-layout">
            <section class="calibration-work"><div class="calibration-stage" tabindex="0" aria-label="Фото с опорными точками и областью перерисовки"></div>
            <p class="calibration-detection-status" role="status" aria-live="polite"></p></section>
            <aside class="calibration-reference"><h5>Эталон разметки</h5>
              <img alt="">
              <p></p>
            </aside>
          </div>
          <div class="calibration-fields"><label>Опорная точка<select class="calibration-point"></select></label>
          <label>X, % ширины<input class="calibration-x" type="number" min="0" max="100" step="0.1"></label>
          <label>Y, % высоты<input class="calibration-y" type="number" min="0" max="100" step="0.1"></label></div>
          <p class="sv-note calibration-mask-note"></p>
          <button class="calibration-review" type="button">Точка проверена — перейти дальше</button>
          <p class="calibration-review-status" role="status">Проверьте каждую автоматически предложенную или оценочную точку вручную.</p>
          <button class="calibration-reset" type="button">Сбросить точки</button>
          <p class="calibration-status" role="status"></p>
          <label class="photo-consent"><input class="calibration-confirm" type="checkbox"><span class="calibration-confirm-copy"></span></label>`;
        const stage = container.querySelector('.calibration-stage');
        const xInput = container.querySelector('.calibration-x');
        const yInput = container.querySelector('.calibration-y');
        const status = container.querySelector('.calibration-status');
        const detectionStatus = container.querySelector('.calibration-detection-status');
        const confirm = container.querySelector('.calibration-confirm');
        const selector = container.querySelector('.calibration-point');
        function defaultsFor(context = getContext()) { return geometry.defaultsForProduct(context.product); }
        function labelsFor(context = getContext()) { return geometry.labelsForProduct(context.product); }
        function updateCopy(context = getContext()) {
            const isBottoms = context.product.category === 'bottoms';
            container.querySelector('.calibration-intro').textContent = isBottoms
                ? 'Распознавание позы и контура выполняется локально в браузере. Нужен снимок в полный рост анфас: ноги не скрещены, пояс, колени, щиколотки и обувь видны. Проверьте каждую точку вручную; особенно пояс брюк и промежность. Фото отправляется только после отдельного согласия.'
                : 'Поза и видимые кисти автоматически оцениваются локально в браузере для каждого фото. Это предварительная разметка, не измерение тела: проверьте каждую точку и поправьте её на фото. Нужен полный рост, фронтальная поза и руки немного отведены от туловища. Плечевые точки ставьте на тело, не на спущенный шов. Фото отправляется только после отдельного согласия.';
            const reference = container.querySelector('.calibration-reference img');
            reference.src = isBottoms ? `/${context.product.images.model}` : '/media/calibration/coat-calibrated-XL.png';
            reference.alt = isBottoms
                ? `Модель брюк ${context.product.name}, пример для фронтального кадра`
                : 'Пример полного фронтального фото с контрольными точками и маской пальто';
            container.querySelector('.calibration-reference p').textContent = isBottoms
                ? 'Фото модели показывает общую посадку, но его точки нельзя копировать: калибровка рассчитывается для вашего кадра.'
                : 'Пример расположения точек и зоны маски. Координаты рассчитываются заново для каждого фото.';
            container.querySelector('.calibration-mask-note').textContent = isBottoms
                ? 'Коричневая область — зона замены прежней одежды и новых брюк. Светлый контур — геометрия выбранного размера; длина низа строится от пояса по полной длине изделия. Напуск и складки зависят от расстояния до подошв; их количество не ограничивается. IDM-VTON может отклониться от схемы.'
                : 'Выберите точку и нажмите на фото или перетащите маркер. Коричневая область — вся зона перерисовки, включая удаление прежней одежды; светлый контур — ориентир выбранного размера, красные пунктиры — расчётные манжеты. Это не обещание точной формы результата.';
            container.querySelector('.calibration-confirm-copy').textContent = isBottoms
                ? `Я проверил все ${Object.keys(points).length} точек на фото. Положение штанин связано с выбранным размером, обхватами и полной длиной изделия; длина моего внутреннего шва не укорачивает брюки.`
                : `Я проверил все ${Object.keys(points).length} точек на фото. Масштаб торса рассчитан по росту; для рук используются текущие мерки лаборатории, а при их отсутствии — приближённая оценка по фото.`;
            selector.innerHTML = Object.entries(labelsFor(context)).map(([key, label], index) =>
                `<option value="${key}">${index + 1}. ${label}</option>`).join('');
        }
        async function detectImage(next, version, context) {
            const category = categoryFor(context);
            detectionStatus.textContent = category === 'bottoms'
                ? 'Фото остаётся в браузере. Распознаются поза, пояс, бёдра и ноги…'
                : 'Фото остаётся в браузере. Выполняется локальное распознавание позы, контура и кистей…';
            try {
                if (!root.SilverVyPhotoLandmarks) throw new Error('Модуль локального распознавания не загрузился.');
                const detection = await root.SilverVyPhotoLandmarks.estimate(next, defaultsFor(context), category);
                if (version !== loadVersion) return;
                points = detection.points;
                autoDetectedKeys = new Set(detection.automaticKeys);
                reviewed.clear();
                if (category === 'tops') autoDetectedKeys.forEach(key => reviewed.add(key));
                detectionStatus.textContent = category === 'bottoms'
                    ? `Автоматически предложено: ${autoDetectedKeys.size}; оценено геометрически: ${detection.estimatedKeys.length}. Каждую точку нужно проверить вручную. ${detection.warnings.join(' ') || 'Результат предварительный.'} Фото не отправлялось на сервер.`
                    : `Распознано: ${autoDetectedKeys.size} точек; геометрически оценено: ${detection.estimatedKeys.length}. Оценочные точки нужно проверить вручную. ${detection.warnings.join(' ') || 'Поза, силуэт и кисти определены предварительно.'} Фото не отправлялось на сервер.`;
            } catch (error) {
                if (version !== loadVersion) return;
                detectionStatus.textContent = `Авторазметка недоступна; точки оставлены условными, расставьте их вручную. ${error.message || ''} Фото не отправлялось на сервер.`;
            }
            refresh();
        }
        function controls() {
            selector.value = selected;
            xInput.value = (points[selected].x * 100).toFixed(1);
            yInput.value = (points[selected].y * 100).toFixed(1);
            confirm.disabled = reviewed.size !== Object.keys(points).length;
            if (confirm.disabled) confirm.checked = false;
            const remaining = Object.keys(points).length - reviewed.size;
            container.querySelector('.calibration-review-status').textContent = `Автоматически предложено: ${autoDetectedKeys.size}. Проверено или вручную отмечено: ${reviewed.size} из ${Object.keys(points).length}. ` +
                (remaining ? `Осталось подтвердить ${remaining} точек. Выберите каждую и отметьте её или перетащите на фото.` : 'Просмотрите схему целиком и подтвердите её ниже.');
        }
        function refresh() {
            if (!image) { container.hidden = true; return; }
            const context = getContext();
            const nextCategory = categoryFor(context);
            if (activeCategory !== nextCategory) {
                activeCategory = nextCategory;
                points = structuredClone(defaultsFor(context));
                selected = Object.keys(points)[0];
                reviewed.clear(); autoDetectedKeys.clear(); confirm.checked = false;
                updateCopy(context);
                const version = ++loadVersion;
                detectionStatus.textContent = 'Товар изменён; пересчитываем точки для новой зоны примерки…';
                void detectImage(image, version, context);
            } else {
                updateCopy(context);
            }
            container.hidden = !['tops', 'bottoms'].includes(context.product.category);
            let overlay = '', target = '', cuffs = '';
            current = null;
            try {
                current = geometry.build({ ...context, points, width: image.naturalWidth, height: image.naturalHeight });
                overlay = current.polygons.map(poly => `<polygon points="${poly.map(p=>p.join(',')).join(' ')}"/>`).join('');
                target = current.target.map(poly => `<polygon points="${poly.map(p=>p.join(',')).join(' ')}"/>`).join('');
                if (context.product.category === 'tops') {
                    cuffs = current.target.slice(1).map(poly => {
                        const n = poly.length / 2, a = poly[n - 1], b = poly[n];
                        return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
                    }).join('');
                    const sleeves = current.sleeves.map(item => `${item.side === 'Left' ? 'Слева' : 'Справа'}: спуск плеча ${item.shoulderDropCm.toFixed(1)} см; ${item.label.toLowerCase()}; ${Object.values(item.sources).includes('photo-estimate') ? 'часть мерок оценена по фото' : 'по меркам лаборатории'}`).join('. ');
                    status.textContent = `Размер ${context.garment.size}: грудь изделия ${context.garment.chestCm} см, тело ${context.body.chestCm} см; длина ${context.garment.lengthCm} см; рукав ${context.garment.sleeveCm} см от плечевого шва. Расчёт манжет: ${sleeves}. ${current.warnings.join(' ')}`;
                } else {
                    const soleRelation = current.hemBeyondSoleCm >= 0
                        ? `${current.hemBeyondSoleCm.toFixed(1)} см ниже подошв`
                        : `${Math.abs(current.hemBeyondSoleCm).toFixed(1)} см выше подошв`;
                    status.textContent = `Размер ${context.garment.size}: талия ${context.garment.waistCm} см, бёдра ${context.garment.hipCm} см, бедро штанины ${context.garment.thighCm} см; внутренний шов изделия ${context.garment.inseamCm} см, полная длина от пояса ${context.garment.lengthCm} см. Расчётный обхват низа ${context.garment.legOpeningCm} см. Низ по этой разметке будет ${soleRelation}; складки строятся по этому напуску. Длина ноги не ограничивает длину брюк. ${current.warnings.join(' ')}`;
                }
                status.className = 'calibration-status';
            } catch (error) {
                status.textContent = error.message;
                status.className = 'calibration-status field-error';
            }
            const radius = image.naturalWidth * .016;
            stage.innerHTML = `<svg viewBox="0 0 ${image.naturalWidth} ${image.naturalHeight}" role="img" aria-label="Фото с отметками, которые можно перемещать">
              <image href="${source}" width="${image.naturalWidth}" height="${image.naturalHeight}"/>
              <g fill="#a76f48" fill-opacity=".3">${overlay}</g>
              <g fill="none" stroke="#ffe6ac" stroke-width="${Math.max(2, radius / 4)}">${target}</g>
              <g stroke="#963d2e" stroke-width="${Math.max(3, radius / 3)}" stroke-dasharray="6 4">${cuffs}</g>
              ${Object.entries(points).map(([key, point], i) => `<g data-point="${key}"><circle cx="${point.x * image.naturalWidth}" cy="${point.y * image.naturalHeight}" r="${radius * (selected === key ? 1.4 : 1)}" fill="${selected === key ? '#ffe6ac' : '#fff'}" stroke="#2f392e" stroke-width="2"/><text x="${point.x * image.naturalWidth}" y="${point.y * image.naturalHeight + radius * .35}" text-anchor="middle" fill="#263325" font-size="${radius * 1.25}" font-family="sans-serif">${i + 1}</text></g>`).join('')}
              </svg>`;
            controls();
        }
        function move(event) {
            const rect = stage.querySelector('svg').getBoundingClientRect();
            points[selected] = { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
                y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) };
            reviewed.add(selected); confirm.checked = false; refresh(); onChange();
        }
        stage.addEventListener('pointerdown', event => {
            if (!image) return;
            event.preventDefault();
            selected = event.target.closest('[data-point]')?.dataset.point || selector.value;
            dragging = true; stage.setPointerCapture(event.pointerId); move(event);
        });
        stage.addEventListener('pointermove', event => { if (dragging) move(event); });
        stage.addEventListener('pointerup', () => { dragging = false; });
        stage.addEventListener('pointercancel', () => { dragging = false; });
        selector.addEventListener('change', () => { selected = selector.value; refresh(); });
        [xInput, yInput].forEach(input => input.addEventListener('change', () => {
            if (xInput.value === '' || yInput.value === '') return;
            const x = Number(xInput.value) / 100, y = Number(yInput.value) / 100;
            if (![x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) return;
            points[selected] = { x, y }; reviewed.add(selected); confirm.checked = false; refresh(); onChange();
        }));
        confirm.addEventListener('change', onChange);
        container.querySelector('.calibration-review').addEventListener('click', () => {
            if (!image) return;
            reviewed.add(selected);
            selected = Object.keys(points).find(key => !reviewed.has(key)) || selected;
            confirm.checked = false; refresh(); onChange();
        });
            container.querySelector('.calibration-reset').addEventListener('click', () => {
            reviewed.clear(); autoDetectedKeys.clear(); selected = 'crown';
            points = structuredClone(defaultsFor()); confirm.checked = false;
            detectionStatus.textContent = 'Точки сброшены. Авторазметка будет рассчитана заново при следующей загрузке фото.';
            refresh(); onChange();
        });
        container.hidden = true;
        return {
            async load(dataUrl) {
                const version = ++loadVersion;
                const next = new Image();
                next.src = dataUrl;
                await next.decode();
                if (version !== loadVersion) return;
                image = next; source = dataUrl; activeCategory = categoryFor(getContext());
                points = structuredClone(defaultsFor()); reviewed.clear(); autoDetectedKeys.clear(); selected = 'crown'; confirm.checked = false;
                updateCopy();
                refresh();
                await detectImage(next, version, getContext());
            },
            refresh,
            clear() { loadVersion += 1; image = null; source = ''; current = null; reviewed.clear(); autoDetectedKeys.clear(); confirm.checked = false; detectionStatus.textContent = ''; stage.replaceChildren(); container.hidden = true; },
            get image() { return source; },
            payload() {
                refresh();
                if (!current) throw new Error(status.textContent || 'Загрузите и откалибруйте фото.');
                if (reviewed.size !== Object.keys(points).length || !confirm.checked) throw new Error('Проверьте и вручную подтвердите все опорные точки на фото.');
                return { points: structuredClone(points), confirmed: true };
            }
        };
    };
})(window);
