const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');

async function verify() {
    const base = process.env.BASE_URL || (process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : 'http://127.0.0.1:5000');
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || '/repl/tools/bin/chromium',
        headless: true,
        args: ['--no-sandbox', '--disable-dev-shm-usage']
    });
    const errors = [];
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.stack || error.message));
    await fs.mkdir('generated-artifacts', { recursive: true });
    try {
        await page.goto(`${base}/catalog.html`, { waitUntil: 'networkidle' });
        assert.equal(await page.locator('.apparel-card').count(), 8);
        await page.locator('.apparel-card').last().scrollIntoViewIfNeeded();
        await page.waitForFunction(() => [...document.querySelectorAll('.apparel-image img')].every(image => image.complete && image.naturalWidth > 0));
        assert.equal(await page.locator('.shoes-preserved .product-card').count(), 2);
        await page.goto(`${base}/product-trousers.html`, { waitUntil: 'networkidle' });
        assert.match(await page.locator('.detail-table').innerText(), /Обхват бедра штанины[\s\S]*68\s+70\s+72\s+74\s+76/);
        assert.match(await page.locator('.detail-table').innerText(), /Длина\s+103\s+104\.5\s+106\s+107\.5\s+109/);
        await page.goto(`${base}/product-linen_trousers.html`, { waitUntil: 'networkidle' });
        assert.match(await page.locator('.detail-table').innerText(), /Обхват бедра штанины[\s\S]*70\s+72\s+74\s+76\s+78/);
        assert.match(await page.locator('.detail-table').innerText(), /Длина\s+104\s+105\.5\s+107\s+108\.5\s+110/);
        await page.goto(`${base}/product-shirt.html`, { waitUntil: 'networkidle' });
        assert.match(await page.locator('.product-info h2').innerText(), /Молочная хлопковая рубашка/);
        await page.locator('.size[data-size="XL"]').click();
        assert.match(await page.locator('.fit-cta').getAttribute('href'), /size=XL/);
        await page.locator('.thumbnail').last().click();
        await page.waitForFunction(() => document.querySelector('#mainImg').src.endsWith('shirt-model.jpg'));
        await page.locator('.buy-button').click();
        await page.locator('.auth-error-modal').waitFor({ state: 'visible' });
        await page.locator('.auth-error-close').click();
        await page.goto(`${base}/fitting.html?product=shirt&size=M`, { waitUntil: 'networkidle' });
        await page.locator('[name="preference"][value="intended"]').check();
        const values = { heightCm: '178', chestCm: '100', waistCm: '84', hipCm: '100', thighCm: '46', inseamCm: '79' };
        for (const [key, value] of Object.entries(values)) await page.locator(`[name="${key}"]`).fill(value);
        assert.match(await page.locator('#recommendation').innerText(), /размер: S/);
        assert.equal(await page.locator('#comparison thead th').count(), 6);
        await page.locator('[data-size="XS"]').click();
        const smallDiagram = await page.locator('#schematicCanvas').innerHTML();
        await page.locator('[data-size="XL"]').click();
        assert.notEqual(await page.locator('#schematicCanvas').innerHTML(), smallDiagram);
        assert.match(await page.locator('#schematicCopy').innerText(), /132,0 см/);
        await page.screenshot({ path: 'generated-artifacts/fitting-desktop.jpg', fullPage: true });
        await page.locator('#schematicCanvas').screenshot({ path: 'generated-artifacts/schematic-desktop.jpg' });

        await page.setViewportSize({ width: 390, height: 844 });
        for (const [key, value] of Object.entries({ shoulderCm: '45', armLengthCm: '64', upperArmCm: '32', handLengthCm: '19' })) {
            await page.locator(`[name="${key}"]`).fill(value);
        }
        await page.locator('[name="inseamCm"]').fill('');
        await page.locator('#showFigureModel').check();
        assert.equal(await page.locator('[name="shoulderCm"]').evaluate(input => input.required), true);
        assert.equal(await page.locator('[name="upperArmCm"]').evaluate(input => input.required), true);
        assert.equal(await page.locator('[name="inseamCm"]').evaluate(input => input.required), false);
        assert.match(await page.locator('#schematicCopy').innerText(), /оценим по росту: 81,0 см/);
        assert.ok(await page.locator('#schematicCanvas .svs-person-mode .svs-person-torso').count());
        assert.ok(await page.locator('#schematicCanvas .svs-person-mode .svs-garment').count());
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'mobile figure schematic overflows');
        await page.locator('#showFigureModel').uncheck();
        assert.equal(await page.locator('[name="shoulderCm"]').evaluate(input => input.required), false);

        await page.locator('[name="upperArmCm"]').fill('44');
        await page.locator('#productSelect').selectOption('linen');
        await page.locator('[data-size="XS"]').click();
        assert.match(await page.locator('[data-size="XS"]').getAttribute('class'), /is-incompatible/);
        assert.match(await page.locator('#comparison tr.selected').innerText(), /Не подходит/);
        assert.doesNotMatch(await page.locator('#comparison tr.selected').innerText(), /Мал/);
        await page.locator('#photoTitle').click();
        assert.match(await page.locator('#photoSizeFitNotice').innerText(), /Размер XS мал по меркам/);
        assert.match(await page.locator('#photoSizeFitNotice').innerText(), /верхняя часть руки/);
        await page.locator('[data-size="XL"]').click();
        assert.equal(await page.locator('#photoSizeFitNotice').innerText(), '');
        await page.locator('#photoTitle').click();
        await page.setViewportSize({ width: 1280, height: 900 });

        await page.locator('[name="chestCm"]').fill('80');
        await page.locator('[name="waistCm"]').fill('114');
        await page.locator('[name="hipCm"]').fill('126');
        assert.match(await page.locator('#recommendation').innerText(), /Подходящий размер: XL/);
        await page.locator('[name="chestCm"]').fill('0');
        assert.equal(await page.locator('[name="chestCm"]').getAttribute('aria-invalid'), 'true');
        await page.locator('[name="chestCm"]').fill('');
        await page.locator('[name="chestCm"]').fill('100');
        await page.locator('[name="waistCm"]').fill('86');
        await page.locator('[name="hipCm"]').fill('100');
        await page.locator('[name="thighCm"]').fill('53.8');
        await page.locator('[name="inseamCm"]').fill('82');
        await page.locator('#productSelect').selectOption('trousers');
        assert.equal(await page.locator('#showFigureModel').count(), 1, 'person model control is available for trousers');
        assert.match(await page.locator('#recommendation').innerText(), /Подходящий размер: M/,
            'the wide-leg grid uses enough positive thigh and hip ease for the sample body');
        assert.doesNotMatch(await page.locator('#recommendation').innerText(), /слишком свобод/,
            'roomier measurements must not be described as unsuitable');
        await page.locator('#showFigureModel').check();
        assert.equal(await page.locator('[name="heightCm"]').evaluate(input => input.required), true);
        assert.equal(await page.locator('[name="waistCm"]').evaluate(input => input.required), true);
        assert.equal(await page.locator('[name="hipCm"]').evaluate(input => input.required), true);
        assert.equal(await page.locator('[name="thighCm"]').evaluate(input => input.required), true);
        assert.equal(await page.locator('[name="shoulderCm"]').evaluate(input => input.required), true);
        assert.equal(await page.locator('[name="armLengthCm"]').evaluate(input => input.required), true);
        assert.equal(await page.locator('[name="upperArmCm"]').evaluate(input => input.required), true);
        assert.equal(await page.locator('[name="handLengthCm"]').evaluate(input => input.required), true);
        assert.equal(await page.locator('[name="thighCm"]').evaluate(input => input.required), true);
        await page.locator('[data-size="M"]').click();
        assert.doesNotMatch(await page.locator('[data-size="M"]').getAttribute('class'), /is-incompatible/,
            'a short inseam is shown separately and does not reject otherwise suitable waist, hip and thigh dimensions');
        assert.doesNotMatch(await page.locator('#comparison').innerText(), /Разница внутреннего шва, см/,
            'the body-to-garment inseam comparison is removed from fit results');
        assert.match(await page.locator('#comparison').innerText(), /Длина ноги влияет только на фигуру/);
        assert.ok(await page.locator('#schematicCanvas .svs-person-mode .svs-person-leg').count());
        await page.locator('#schematicCanvas').screenshot({ path: 'generated-artifacts/schematic-trousers-model.jpg' });
        await page.locator('[name="waistCm"]').fill('86');
        await page.locator('[name="hipCm"]').fill('100');
        await page.locator('[name="thighCm"]').fill('53.8');
        assert.match(await page.locator('#recommendation').innerText(), /размер: M/);
        assert.equal(await page.locator('[name="thighCm"]').getAttribute('max'), '78');
        await page.locator('[name="waistCm"]').fill('70');
        await page.locator('[name="hipCm"]').fill('80');
        await page.locator('[name="thighCm"]').fill('50');
        assert.match(await page.locator('#recommendation').innerText(), /размер: XS/);
        await page.locator('[data-size="M"]').click();
        assert.deepEqual(await page.locator('#comparison tr.selected td').allInnerTexts(),
            ['Подходит', 'Подходит', 'Подходит', 'Подходит', 'Подходит']);
        assert.doesNotMatch(await page.locator('[data-size="M"]').getAttribute('class'), /is-incompatible/);
        assert.doesNotMatch(await page.locator('[data-size="L"]').getAttribute('class'), /is-incompatible/);
        assert.doesNotMatch(await page.locator('[data-size="XL"]').getAttribute('class'), /is-incompatible/);
        const heightInput = page.locator('[name="heightCm"]');
        assert.equal(await heightInput.getAttribute('max'), '185');
        await heightInput.fill('186');
        assert.equal(await heightInput.getAttribute('aria-invalid'), 'true');
        assert.doesNotMatch(await page.locator('#schematicCanvas .svs-person-mode').first().getAttribute('class'), /svs-has-person/);
        await heightInput.fill('185');
        assert.equal(await heightInput.getAttribute('aria-invalid'), 'false');
        assert.match(await page.locator('#schematicCanvas .svs-person-mode').first().getAttribute('class'), /svs-has-person/);
        await page.locator('[name="waistCm"]').fill('84');
        await page.locator('#showFigureModel').uncheck();
        await page.locator('[name="thighCm"]').fill('');
        await page.locator('#showFigureModel').check();
        assert.doesNotMatch(await page.locator('#schematicCanvas .svs-person-mode').first().getAttribute('class'), /svs-has-person/);
        assert.equal(await page.locator('[name="thighCm"]').getAttribute('aria-invalid'), 'true');
        await page.locator('[name="thighCm"]').fill('46');
        assert.ok(await page.locator('#schematicCanvas .svs-person-mode .svs-person-leg').count());
        await page.locator('#showFigureModel').uncheck();
        await page.locator('#productSelect').selectOption('linen-trousers');
        assert.equal(await page.locator('#showFigureModel').count(), 1, 'person model control is available for linen trousers');
        assert.match(await page.locator('#schematicCanvas .svs-heading').first().textContent(), /Светло-бежевые льняные брюки/);
        await page.locator('#showFigureModel').check();
        assert.ok(await page.locator('#schematicCanvas .svs-person-mode .svs-person-leg').count());
        await page.locator('#showFigureModel').uncheck();
        await page.locator('[name="hipCm"]').fill('90');
        await page.locator('[data-size="XL"]').click();
        await page.locator('#productSelect').selectOption('trousers');
        await page.locator('#photoTitle').click();
        assert.match(await page.locator('#photoAvailability').innerText(), /Фото-примерка сейчас недоступна/);
        await page.locator('#generatePhoto').click();
        assert.match(await page.locator('#photoStatus').innerText(), /нужно подключить PostgreSQL/);
        await page.reload({ waitUntil: 'networkidle' });
        assert.equal(await page.locator('[name="waistCm"]').inputValue(), '84');
        assert.equal(await page.locator('[name="hipCm"]').inputValue(), '90');
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('#productSelect').selectOption('trousers');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'mobile page overflows');
        await page.locator('#showFigureModel').check();
        assert.ok(await page.locator('#schematicCanvas .svs-person-mode .svs-person-leg').count(),
            'mobile trousers figure is visible');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            'mobile trousers figure overflows');
        await page.screenshot({ path: 'generated-artifacts/fitting-mobile.jpg', fullPage: true });
        await page.locator('#schematicCanvas').screenshot({ path: 'generated-artifacts/schematic-mobile.jpg' });
        await page.goto(`${base}/index.html`, { waitUntil: 'networkidle' });
        assert.ok(await page.locator('img[src="media/collection/coat-model.jpg"]').evaluate(image => image.naturalWidth > 0));
        assert.deepEqual(errors, []);
        console.log('Browser checks passed: catalog, profile-linked measurements, upperwear and trouser figures, size markers and mobile layout.');
    } finally {
        await context.close();
        await browser.close();
    }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
