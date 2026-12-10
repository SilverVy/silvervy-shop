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
        const values = { heightCm: '178', chestCm: '100', waistCm: '84', hipCm: '100', inseamCm: '79' };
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
        assert.match(await page.locator('[data-size="XS"]').getAttribute('class'), /is-too-small/);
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
        assert.match(await page.locator('#recommendation').innerText(), /не найден/);
        await page.locator('[name="chestCm"]').fill('0');
        assert.equal(await page.locator('[name="chestCm"]').getAttribute('aria-invalid'), 'true');
        await page.locator('[name="chestCm"]').fill('');
        await page.locator('[name="waistCm"]').fill('84');
        await page.locator('[name="hipCm"]').fill('100');
        await page.locator('#productSelect').selectOption('trousers');
        assert.equal(await page.locator('#showFigureModel').count(), 0, 'person model control is upperwear-only');
        assert.match(await page.locator('#recommendation').innerText(), /размер: M/);
        await page.locator('#photoTitle').click();
        assert.match(await page.locator('#photoAvailability').innerText(), /Для брюк можно сравнить мерки и длину/);
        await page.locator('#generatePhoto').click();
        assert.match(await page.locator('#photoStatus').innerText(), /Фото-примерка доступна для верхней одежды/);
        await page.reload({ waitUntil: 'networkidle' });
        assert.equal(await page.locator('[name="waistCm"]').inputValue(), '84');
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('#productSelect').selectOption('trousers');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'mobile page overflows');
        await page.screenshot({ path: 'generated-artifacts/fitting-mobile.jpg', fullPage: true });
        await page.locator('#schematicCanvas').screenshot({ path: 'generated-artifacts/schematic-mobile.jpg' });
        await page.goto(`${base}/index.html`, { waitUntil: 'networkidle' });
        assert.ok(await page.locator('img[src="media/collection/coat-model.jpg"]').evaluate(image => image.naturalWidth > 0));
        assert.deepEqual(errors, []);
        console.log('Browser checks passed: catalog, profile-linked measurements, live figure overlay, leg-length estimate, upper-arm size guard, bottoms-only restrictions and mobile layout.');
    } finally {
        await context.close();
        await browser.close();
    }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
