const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');

async function verify() {
    const base = process.env.BASE_URL || (process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : 'http://127.0.0.1:5000');
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH || '/repl/tools/bin/chromium',
        headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']
    });
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.stack || error.message));
    const image = 'data:image/jpeg;base64,' + (await fs.readFile('server/public/media/collection/shirt-model.jpg')).toString('base64');
    const requests = [];
    const profileWrites = [];
    let scenario = 'success';
    let finishDelay;
    let startDelay;
    await page.route('**/photo-landmarks.js', route => route.fulfill({
        contentType: 'application/javascript',
        body: `window.SilverVyPhotoLandmarks = { estimate: async (_image, defaults, category) => {
            const proposed = category === 'bottoms'
                ? ['kneeLeft', 'kneeRight', 'ankleLeft', 'ankleRight']
                : ['shoulderLeft', 'shoulderRight', 'elbowLeft', 'elbowRight', 'wristLeft', 'wristRight'];
            const automaticKeys = proposed.filter(key => Object.hasOwn(defaults, key));
            return { points: structuredClone(defaults), automaticKeys,
                estimatedKeys: Object.keys(defaults).filter(key => !automaticKeys.includes(key)), warnings: ['Browser-test estimate'] };
        } };`
    }));
    await page.route('**/api/auth/profile', async route => {
        if (route.request().method() === 'GET') return route.fulfill({ json: { user: { bodyMeasurements: {
            chestCm: 100, waistCm: 84, hipCm: 100, heightCm: 178, shoulderCm: 36,
            armLengthCm: 54, handLengthCm: 17, weightKg: 85
        } } } });
        const payload = route.request().postDataJSON();
        profileWrites.push(payload);
        return route.fulfill({ json: { message: 'Параметры сохранены', bodyMeasurements: payload } });
    });
    await page.route('**/api/status', route => route.fulfill({
        json: { mode: 'full', tryOnAvailable: true, message: 'Controlled browser-test fixture; not a live provider.' }
    }));
    await page.route('**/api/try-on', async route => {
        requests.push(route.request().postDataJSON());
        const selected = scenario;
        if (selected === 'deferred') await new Promise(resolve => { finishDelay = resolve; startDelay(); });
        if (selected === 'quota') return route.fulfill({ status: 503, json: { message: 'У модели исчерпана квота. Попробуйте позже.' } });
        if (selected === 'expired') return route.fulfill({ status: 401, json: { code: 'AUTH_EXPIRED', message: 'Сеанс истёк. Войдите заново.' } });
        if (selected === 'invalid') return route.fulfill({ json: {} });
        return route.fulfill({ json: {
            image, provider: 'Fixture only — no live inference', sizeConditioning: 'calibrated-mask-reference-v1',
            fitNotice: 'Browser test fixture, not real generated output.', fit: { recommendedSize: 'S' }
        } });
    });
    async function waitText(text) {
        try {
            await page.waitForFunction(value => document.querySelector('#photoStatus').textContent.includes(value), text);
        } catch (error) {
            console.error(JSON.stringify({ expectedStatus: text, actualStatus: await page.locator('#photoStatus').textContent(), pageErrors: errors }));
            throw error;
        }
    }
    try {
        await page.goto(`${base}/fitting.html?product=shirt&size=M`, { waitUntil: 'networkidle' });
        for (const [key, value] of Object.entries({ chestCm: '100', waistCm: '84', hipCm: '100', heightCm: '178',
            shoulderCm: '36', armLengthCm: '54', handLengthCm: '17' })) {
            await page.locator(`[name="${key}"]`).fill(value);
        }
        await page.locator('#photoTitle').click();
        await page.locator('#generatePhoto').click();
        await waitText('войдите в аккаунт');
        assert.equal(requests.length, 0);
        await page.evaluate(() => localStorage.setItem('token', 'browser-fixture-only-not-a-real-token'));
        await page.evaluate(() => localStorage.setItem('user', JSON.stringify({
            id: 'browser-fixture', name: 'Test', email: 'test@example.invalid'
        })));
        await page.locator('#importProfile').click();
        await page.waitForFunction(() => document.querySelector('[name="handLengthCm"]').value === '17');
        assert.equal(await page.locator('[name="weightKg"]').count(), 0, 'profile-only weight must stay out of lab inputs');
        await page.locator('#generatePhoto').click();
        await waitText('Выберите фото и подтвердите отправку');
        await page.locator('#personPhoto').setInputFiles('server/public/media/collection/shirt-model.jpg');
        await page.locator('#generatePhoto').click();
        assert.equal(requests.length, 0, 'photo must not be sent before consent');
        await page.locator('#photoConsent').check();
        try {
            await page.locator('.calibration-stage svg').waitFor({ timeout: 10000 });
        } catch (error) {
            console.error(JSON.stringify({
                photoStatus: await page.locator('#photoStatus').textContent(),
                calibrationStatus: await page.locator('.calibration-status').textContent(),
                detectionStatus: await page.locator('.calibration-detection-status').textContent(),
                pageErrors: errors
            }));
            throw error;
        }
        await page.waitForFunction(() => !document.querySelector('.calibration-detection-status').textContent.includes('Выполняется'));
        assert.match(await page.locator('.calibration-detection-status').textContent(), /Распознано: 6 точек/);
        assert.match(await page.locator('.calibration-review-status').textContent(), /6 из 17/);
        assert.match(await page.locator('.calibration-status').textContent(), /рукав 61 см/);
        await page.locator('#generatePhoto').click();
        await waitText('опорные точки на фото');
        assert.equal(requests.length, 0);
        assert.ok(await page.locator('.calibration-confirm').isDisabled(), 'estimated upper-body points still require review');
        for (let i = 0; i < 11; i++) await page.locator('.calibration-review').click();
        assert.ok(await page.locator('.calibration-confirm').isEnabled());
        assert.match(await page.locator('.calibration-reference img').getAttribute('src'), /coat-calibrated-XL\.png/);
        await page.locator('.calibration-reset').click();
        assert.ok(await page.locator('.calibration-confirm').isDisabled());
        assert.match(await page.locator('.calibration-review-status').textContent(), /отмечено: 0 из 17/);
        for (let i = 0; i < 17; i++) await page.locator('.calibration-review').click();
        await page.locator('.calibration-confirm').check();
        await page.locator('#photoCalibration').screenshot({ path: 'generated-artifacts/calibration-desktop.jpg' });
        await page.locator('#generatePhoto').click();
        await waitText('Готово. Сравните рукава');
        assert.match(await page.locator('#photoStatus').textContent(), /Готово\. Сравните рукава/);
        assert.match(await page.locator('#photoResult').textContent(), /Сравните длину рукавов и общий объём/i);
        assert.equal(await page.locator('#photoResult img').count(), 1);
        assert.equal(requests[0].productId, 'shirt');
        assert.equal(requests[0].size, 'M');
        assert.equal(requests[0].measurements.chestCm, 100);
        assert.equal(requests[0].calibration.confirmed, true);
        assert.equal(Object.keys(requests[0].calibration.points).length, 17);
        assert.equal(requests[0].measurements.shoulderCm, 36);
        assert.equal(requests[0].measurements.armLengthCm, 54);
        assert.equal(requests[0].measurements.handLengthCm, 17);
        assert.equal(requests[0].garmentImage, undefined);
        assert.match(requests[0].personImage, /^data:image\/jpeg;base64,/);
        await page.locator('[name="waistCm"]').fill('85');
        assert.equal(await page.locator('#photoResult img').count(), 0, 'previous photo must disappear when measurements change');
        await page.waitForFunction(() => document.querySelector('#profileSource').textContent.includes('синхронизированы'));
        assert.equal(profileWrites.at(-1).waistCm, 85);
        assert.equal(Object.hasOwn(profileWrites.at(-1), 'weightKg'), false, 'lab sync must not overwrite profile-only weight');
        await page.locator('[data-size="XL"]').click();
        assert.match(await page.locator('.calibration-status').textContent(), /рукав 62.4 см/);
        await page.locator('[name="chestCm"]').fill('118');
        await page.locator('[data-size="XS"]').click();
        assert.equal(await page.locator('#generatePhoto').isDisabled(), true);
        assert.match(await page.locator('#photoSizeFitNotice').textContent(), /грудь на 10\.0 см/);
        await page.locator('[name="chestCm"]').fill('100');
        await page.locator('[data-size="XL"]').click();
        assert.equal(await page.locator('#generatePhoto').isEnabled(), true);
        for (const [selected, text] of [['quota', 'исчерпана квота'], ['expired', 'Войдите заново'], ['invalid', 'Не удалось получить изображение']]) {
            await page.evaluate(() => localStorage.setItem('token', 'browser-fixture-only-not-a-real-token'));
            scenario = selected;
            await page.locator('#generatePhoto').click();
            await waitText(text);
            assert.equal(await page.locator('#photoResult .tryon-after').count(), 0);
            assert.equal(await page.locator('#generatePhoto').isEnabled(), true);
            if (selected === 'expired') assert.equal(await page.evaluate(() => localStorage.getItem('token')), null);
        }
        assert.equal(requests.at(-1).size, 'XL');
        scenario = 'deferred';
        const started = new Promise(resolve => { startDelay = resolve; });
        await page.locator('#generatePhoto').click();
        await started;
        await page.locator('[name="chestCm"]').fill('101');
        finishDelay();
        await waitText('Выбор изменился во время обработки');
        assert.equal(await page.locator('#photoResult .tryon-after').count(), 0);
        scenario = 'success';
        await page.goto(`${base}/fitting.html?product=trousers&size=M`, { waitUntil: 'networkidle' });
        await page.locator('[name="thighCm"]').fill('50');
        await page.locator('[name="inseamCm"]').fill('70');
        await page.locator('#photoTitle').click();
        assert.match(await page.locator('#photoAvailability').innerText(), /Экспериментальная фото-примерка брюк/);
        await page.locator('#personPhoto').setInputFiles('server/public/media/collection/trousers-model.jpg');
        await page.locator('#photoConsent').check();
        await page.locator('.calibration-stage svg').waitFor();
        await page.waitForFunction(() => !document.querySelector('.calibration-detection-status').textContent.includes('Распознаются'));
        assert.match(await page.locator('.calibration-status').textContent(), /полная длина от пояса 106 см/);
        assert.match(await page.locator('.calibration-mask-note').textContent(), /напуск и складки зависят от расстояния до подошв/i);
        assert.match(await page.locator('.calibration-status').textContent(), /см ниже подошв; складки строятся по этому напуску/);
        await page.locator('#photoCalibration').screenshot({ path: 'generated-artifacts/calibration-trousers-desktop.jpg' });
        for (let i = 0; i < 11; i++) await page.locator('.calibration-review').click();
        await page.locator('.calibration-confirm').check();
        await page.locator('#generatePhoto').click();
        await waitText('Готово. Сверьте ширину');
        const trousersRequest = requests.at(-1);
        assert.equal(trousersRequest.productId, 'trousers');
        assert.equal(trousersRequest.size, 'M');
        assert.equal(trousersRequest.measurements.thighCm, 50);
        assert.equal(trousersRequest.measurements.inseamCm, 70);
        assert.equal(trousersRequest.calibration.confirmed, true);
        assert.equal(Object.keys(trousersRequest.calibration.points).length, 11);
        assert.match(await page.locator('#photoResult').innerText(), /длина ноги человека не ограничивает длину брюк/i);
        const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
        assert.ok(!stored.includes('data:image/'), 'photo must never be put in browser storage');
        assert.deepEqual(errors, []);
        console.log('Photo UI fixture checks passed: profile import/save, upper and lower calibration review, reference images, consent, payloads, too-small-size block, provider failure states, stale-result suppression and no photo storage. No live inference request was made.');
    } finally {
        if (finishDelay) finishDelay();
        await context.close();
        await browser.close();
    }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
