const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const sharp = require('sharp');
const geometry = require('../server/public/fit-geometry');
const { generate } = require('../server/controllers/tryOnController');
const measurements = { heightCm: 178, chestCm: 100, waistCm: 84, hipCm: 100, shoulderCm: 42, armLengthCm: 70, handLengthCm: 18 };

function response() {
    return {
        statusCode: 200, headers: {}, data: null,
        status(code) { this.statusCode = code; return this; },
        set(key, value) { this.headers[key] = value; return this; },
        json(data) { this.data = data; return this; }
    };
}
async function request(size = 'M') {
    const image = await fs.readFile('server/public/media/collection/shirt-model.jpg');
    return { user: { id: 'test-only-user', bodyMeasurements: { chestCm: 140, heightCm: 210 } }, body: {
        productId: 'shirt', size, measurements, personImage: 'data:image/jpeg;base64,' + image.toString('base64'),
        calibration: { confirmed: true, points: structuredClone(geometry.defaults) },
        garmentImage: 'https://untrusted.invalid/not-accepted.jpg',
        garmentDescription: 'untrusted client description'
    } };
}
function providerStub({ queue, onJoin, image, onUpload }) {
    return async (url, options = {}) => {
        const pathname = new URL(String(url)).pathname;
        if (pathname === '/upload') {
            if (onUpload) await onUpload(options.body);
            return Response.json(['/person.png', '/garment.png', '/mask.png']);
        }
        if (pathname === '/config') return Response.json({
            dependencies: [{ api_name: 'tryon', inputs: [5, 14, 17, 7, 10, 28, 29] }],
            components: [{ id: 5, type: 'imageeditor' }]
        });
        if (pathname === '/queue/join') {
            if (onJoin) onJoin(JSON.parse(options.body));
            return Response.json({ event_id: 'test-event' });
        }
        if (pathname === '/queue/data') return new Response(`data: ${JSON.stringify(queue || {
            msg: 'process_completed', success: true, output: { data: [{ path: '/result.png' }] }
        })}\n\n`);
        if (pathname.startsWith('/file=')) return new Response(image, { headers: { 'Content-Type': 'image/jpeg' } });
        throw new Error('Unexpected provider request');
    };
}

test('IDM adapter sends different measured masks AND references, live laboratory values, and identical seed across sizes', async t => {
    const original = global.fetch;
    t.after(() => { global.fetch = original; });
    const uploadedReferences = [];
    const uploadedMasks = [];
    const payloads = [];
    const image = await sharp('server/public/media/collection/shirt-model.jpg').resize(768, 1024).png().toBuffer();
    global.fetch = providerStub({
        image,
        onJoin: data => payloads.push(data),
        onUpload: async form => {
            assert.equal(form.getAll('files').length, 3);
            uploadedReferences.push(Buffer.from(await form.getAll('files')[1].arrayBuffer()));
            uploadedMasks.push(Buffer.from(await form.getAll('files')[2].arrayBuffer()));
        }
    });
    for (const size of ['XS', 'XL']) {
        const res = response();
        await generate(await request(size), res);
        assert.equal(res.statusCode, 200);
        assert.equal(res.data.size, size);
        assert.equal(res.data.sizeConditioning, 'calibrated-mask-reference-v1');
        assert.equal(res.data.geometry.measurements.chestCm, 100, 'must use laboratory, not stored profile measurement');
        assert.equal(res.data.geometry.measurements.heightCm, 178);
        assert.equal(res.data.geometry.sleeveControl, 'catalog-circumference-mask-v2');
        assert.equal(res.data.geometry.sleeves[0].upperCircumferenceCm, size === 'XS' ? 42 : 50);
        assert.equal(res.data.geometry.sleeves[0].cuffCircumferenceCm, size === 'XS' ? 24 : 28);
        assert.equal(res.data.geometry.sleeves[0].lengthCm, size === 'XS' ? 59.6 : 62.4);
        assert.equal(res.data.geometry.armCalibration, 'anatomical-trace-v1');
        assert.equal(res.data.geometry.measurements.armLengthCm, 70);
        assert.equal(res.data.geometry.sleeves[0].sources.armLengthCm, 'laboratory');
        assert.equal(res.data.geometry.sleeves[0].wristOffsetCm.toFixed(1), size === 'XS' ? '-6.7' : '-3.3');
        assert.match(res.data.image, /^data:image\/png;base64,/);
    }
    assert.notEqual(payloads[0].data[2], payloads[1].data[2]);
    assert.match(payloads[0].data[2], /Size XS; circumference ease: chest/);
    assert.match(payloads[1].data[2], /Size XL; circumference ease: chest/);
    assert.match(payloads[0].data[2], /left cuff must stop 6\.7 cm before wrist/);
    assert.match(payloads[0].data[2], /right cuff must stop 6\.7 cm before wrist/);
    assert.match(payloads[1].data[2], /left cuff must stop 3\.3 cm before wrist/);
    assert.match(payloads[1].data[2], /right cuff must stop 3\.3 cm before wrist/);
    for (const prompt of payloads.map(payload => payload.data[2])) {
        assert.match(prompt, /larger sizes must add chest, waist and hip volume, not only sleeve length/);
        assert.match(prompt, /Selected-size sleeve circumferences: upper sleeve \d+(?:\.\d+)? cm; cuff \d+(?:\.\d+)? cm/);
        assert.match(prompt, /Replace the original upper-body garment throughout the marked area/);
        assert.match(prompt, /Same person, face and pose/);
    }
    assert.equal(payloads[0].data[6], payloads[1].data[6]);
    assert.equal(payloads[0].data[3], false, 'automatic mask must be disabled, otherwise the size mask is ignored');
    assert.equal(payloads[0].data[0].layers.length, 1);
    assert.ok(!payloads[0].data[2].includes('untrusted client'));
    assert.ok(!uploadedReferences[0].equals(uploadedReferences[1]));
    assert.ok(!uploadedMasks[0].equals(uploadedMasks[1]));
});

test('coat fabric color is prioritized and short-arm measurements reach the provider', async t => {
    const original = global.fetch;
    t.after(() => { global.fetch = original; });
    const payloads = [];
    const image = await sharp({ create: { width: 768, height: 1024, channels: 3, background: '#b5a28d' } }).png().toBuffer();
    global.fetch = providerStub({ image, onJoin: value => { payloads.push(value); } });
    for (const size of ['XS', 'XL']) {
        const req = await request(size);
        req.body.productId = 'coat';
        req.body.measurements = { heightCm: 165, chestCm: 82, waistCm: 64, hipCm: 88, shoulderCm: 36, armLengthCm: 54, handLengthCm: 17 };
        const res = response();
        await generate(req, res);
        assert.equal(res.statusCode, 200);
        const prompt = payloads.at(-1).data[2];
        assert.match(prompt, /^warm muted taupe beige long wool coat\./);
        assert.match(prompt, /Size (XS|XL); circumference ease: chest/);
        assert.match(prompt, /Keep mid-calf-length coat \d+\.\d cm above shoe level; do not shorten or add trousers/);
        assert.match(prompt, /Keep the torso roomy and preserve the selected size width/);
        assert.equal(res.data.geometry.hemClearanceCm > 0 && res.data.geometry.hemClearanceCm <= 35, true);
        if (size === 'XS') {
            assert.equal(res.data.geometry.sleeves[0].wristOffsetCm.toFixed(1), '10.7');
            assert.match(prompt, /circumference ease: chest \+32, waist \+46, hips \+30 cm/);
            assert.match(prompt, /left cuff must cover 63% of the hand from wrist toward fingertips; leave only the final 6\.3 cm of fingertips visible/);
            assert.match(prompt, /right cuff must cover 63% of the hand from wrist toward fingertips; leave only the final 6\.3 cm of fingertips visible/);
        } else {
            assert.equal(res.data.geometry.sleeves[0].wristOffsetCm.toFixed(1), '14.1');
            assert.equal(res.data.geometry.sleeves[0].handCoverageRatio.toFixed(2), '0.83');
            assert.match(prompt, /circumference ease: chest \+56, waist \+70, hips \+54 cm/);
            assert.match(prompt, /left cuff must cover 83% of the hand from wrist toward fingertips; leave only the final 2\.9 cm of fingertips visible/);
            assert.match(prompt, /right cuff must cover 83% of the hand from wrist toward fingertips; leave only the final 2\.9 cm of fingertips visible/);
        }
    }
    assert.notEqual(payloads[0].data[2], payloads[1].data[2]);
});

test('short-garment prompts carry product-specific measurements across all five sizes', async t => {
    const original = global.fetch;
    t.after(() => { global.fetch = original; });
    const payloads = [];
    const image = await sharp({ create: { width: 768, height: 1024, channels: 3, background: '#b5a28d' } }).png().toBuffer();
    global.fetch = providerStub({ image, onJoin: value => { payloads.push(value); } });
    const wearer = { heightCm: 165, chestCm: 82, waistCm: 64, hipCm: 88, shoulderCm: 36, armLengthCm: 54, handLengthCm: 17, inseamCm: 78 };
    const products = [
        ['shirt', 'shirt-cropped-reference-v1', 'Long-sleeve cotton shirt'],
        ['bomber', 'bomber-cropped-reference-v1', 'Bomber jacket'],
        ['denim', 'denim-cropped-reference-v1', 'Denim jacket'],
        ['linen', 'linen-short-sleeve-reference-v1', 'Short-sleeve linen shirt']
    ];
    for (const [productId, profileId, style] of products) {
        const bySize = [];
        for (const size of ['XS', 'S', 'M', 'L', 'XL']) {
            const req = await request(size);
            req.body.productId = productId;
            req.body.measurements = wearer;
            const res = response();
            await generate(req, res);
            assert.equal(res.statusCode, 200, `${productId} ${size}`);
            assert.equal(res.data.geometry.preprocessing.id, profileId);
            const prompt = payloads.at(-1).data[2];
            assert.ok(prompt.includes(style), `${productId}: preserve its cut`);
            assert.ok(prompt.includes(`Selected ${size}: garment chest`));
            assert.match(prompt, /body length \d+(?:\.\d+)? cm, sleeve length \d+(?:\.\d+)? cm/);
            assert.match(prompt, /circumference ease: chest/);
            assert.match(prompt, /larger sizes must add chest, waist and hip volume, not only sleeve length/);
            assert.match(prompt, /Selected-size hem boundary: \d+(?:\.\d+)? cm below the hip line and \d+(?:\.\d+)? cm below the waist line/);
            assert.match(prompt, /selected-size hem is \d+(?:\.\d+)? cm (?:above|below|at) the measured crotch line/);
            if (productId === 'bomber') {
                assert.match(prompt, /Bomber jacket in a longline, not cropped or waist-length cut/);
                assert.match(prompt, /place the ribbed hem band there, not at the natural waist/);
            }
            if (productId !== 'linen') {
                assert.match(prompt, /extend over the wrist onto the hand and never stop at the forearm/);
            }
            assert.match(prompt, /Extend the garment to this exact mask boundary; do not stop at the waist or hip when the boundary is below it/);
            assert.match(prompt, /The reference guides construction and details; it does not cap the selected-size length/);
            assert.match(prompt, /Replace the original upper-body garment throughout the marked area/);
            assert.match(prompt, /Selected-size sleeve circumferences: upper sleeve \d+(?:\.\d+)? cm; cuff \d+(?:\.\d+)? cm/);
            assert.match(prompt, /calculated (?:cuff )?reach(?: is)? \d+(?:\.\d+)? cm from the anatomical shoulder/);
            assert.doesNotMatch(prompt, /do not lengthen|cropped reference|cropped body|Short bomber jacket|Short denim jacket/i);
            assert.ok(res.data.geometry.hemHipOffsetCm > 0);
            assert.ok(res.data.geometry.hemWaistOffsetCm > 0);
            if (productId === 'linen') {
                assert.match(prompt, /left short sleeve ends .*; its calculated reach is \d+(?:\.\d+)? cm from the anatomical shoulder/);
                assert.match(prompt, /right short sleeve ends .*; its calculated reach is \d+(?:\.\d+)? cm from the anatomical shoulder/);
            } else {
                assert.match(prompt, /Long-sleeve cuff targets: left cuff/);
                assert.match(prompt, /right cuff must/);
            }
            bySize.push(prompt);
        }
        for (let index = 1; index < bySize.length; index++) {
            assert.notEqual(bySize[index - 1], bySize[index], `${productId}: adjacent size prompts must differ`);
        }
    }
});

test('quota and missing image failures do not return fabricated success', async t => {
    const original = global.fetch;
    t.after(() => { global.fetch = original; });
    for (const [queue, expected] of [
        [{ msg: 'process_completed', success: false, output: { error: 'ZeroGPU quota exhausted' } }, 503],
        [{ msg: 'process_completed', success: true, output: { data: [] } }, 502]
    ]) {
        global.fetch = providerStub({ queue });
        const res = response();
        await generate(await request(), res);
        assert.equal(res.statusCode, expected);
        assert.ok(res.data.message);
        assert.equal(res.data.image, undefined);
    }
});

test('corrupt images are rejected while trousers use IDM manual lower-body masks', async t => {
    const original = global.fetch;
    t.after(() => { global.fetch = original; });
    global.fetch = async () => { throw new Error('Provider should not be called'); };
    let req = await request();
    const fakeJpeg = Buffer.alloc(20); fakeJpeg[0] = 255; fakeJpeg[1] = 216; fakeJpeg[2] = 255;
    req.body.personImage = 'data:image/jpeg;base64,' + fakeJpeg.toString('base64');
    const corrupt = response();
    await generate(req, corrupt);
    assert.equal(corrupt.statusCode, 400);
    const image = await fs.readFile('server/public/media/collection/trousers-model.jpg');
    const requests = [];
    global.fetch = providerStub({
        image: await sharp(image).resize(768, 1024).png().toBuffer(),
        onJoin: data => requests.push(data)
    });
    req = await request();
    req.body.productId = 'trousers';
    req.body.size = 'M';
    req.body.personImage = 'data:image/jpeg;base64,' + image.toString('base64');
    req.body.measurements = { heightCm: 165, waistCm: 84, hipCm: 100, thighCm: 50, inseamCm: 70 };
    req.body.calibration = { confirmed: true, points: structuredClone(geometry.bottomDefaults) };
    const bottoms = response();
    await generate(req, bottoms);
    assert.equal(bottoms.statusCode, 200, JSON.stringify(bottoms.data));
    assert.equal(bottoms.data.provider, 'IDM-VTON');
    assert.equal(bottoms.data.sizeConditioning, 'idm-vton-manual-lower-body-mask-v3');
    assert.equal(bottoms.data.geometry.preprocessing.mode, 'bottoms');
    assert.equal(bottoms.data.geometry.outseamCm, 106);
    assert.equal(bottoms.data.geometry.inseamCm, 77);
    assert.equal(bottoms.data.geometry.measurements.inseamCm, 70);
    assert.ok(bottoms.data.geometry.preprocessing.bottomPaddingPx > 0,
        'a longer selected outseam extends the photo canvas instead of being clipped');
    const payload = requests[0].data;
    assert.equal(payload.length, 7);
    assert.equal(payload[3], false, 'provider automatic upper-body mask must be disabled');
    assert.equal(payload[4], false);
    assert.equal(payload[0].layers[0].path, '/mask.png', 'the custom lower-body mask is supplied as an editor layer');
    assert.match(payload[2], /full outseam 106 cm from waistband to hem/);
    assert.match(payload[2], /body inseam is not a shortening limit/);
    assert.match(payload[2], new RegExp(`extends ${bottoms.data.geometry.hemBeyondSoleCm} cm below the calibrated bottom of the shoe soles`));
    assert.match(payload[2], /folds and fabric pooling in proportion to this exact excess/);
    assert.match(payload[2], /do not impose a fixed maximum or minimum amount of pooling/);
    assert.doesNotMatch(payload[2], /small natural break|large accordion|hide the shoe sole/i);
    assert.doesNotMatch(payload[2], /body inseam: 70/);
});

test('concurrent requests for one user are rate-limited and lock is released', async t => {
    const original = global.fetch;
    t.after(() => { global.fetch = original; });
    let release;
    let started;
    const waiting = new Promise(resolve => { release = resolve; });
    const ready = new Promise(resolve => { started = resolve; });
    global.fetch = providerStub({
        image: await sharp('server/public/media/collection/shirt-model.jpg').resize(768, 1024).png().toBuffer(),
        onUpload: async () => { started(); await waiting; }
    });
    const req = await request();
    const first = response();
    const processing = generate(req, first);
    await ready;
    const second = response();
    await generate(req, second);
    assert.equal(second.statusCode, 429);
    release();
    await processing;
    assert.equal(first.statusCode, 200);
    const third = response();
    await generate(req, third);
    assert.equal(third.statusCode, 200);
});

test('HF access failure remains distinct from site authentication and includes safe diagnostic ID', async t => {
    const original = global.fetch;
    t.after(() => { global.fetch = original; });
    global.fetch = async () => new Response('', { status: 401 });
    const res = response();
    await generate(await request(), res);
    assert.equal(res.statusCode, 502, 'provider auth must not clear the site session');
    assert.equal(res.data.code, 'HF_AUTH');
    assert.match(res.data.message, /Hugging Face/);
    assert.ok(res.data.requestId);
});

test('calibration is mandatory and any negative circumference ease blocks generation', async t => {
    const original = global.fetch;
    t.after(() => { global.fetch = original; });
    global.fetch = async () => { throw new Error('Provider should not be contacted'); };
    const req = await request();
    delete req.body.calibration;
    const noGuide = response();
    await generate(req, noGuide);
    assert.equal(noGuide.statusCode, 422);
    req.body.calibration = { confirmed: true, points: structuredClone(geometry.defaults) };
    req.body.size = 'XS';
    for (const [key, value] of [['chestCm', 118], ['waistCm', 112], ['hipCm', 120]]) {
        req.body.measurements = { ...measurements, [key]: value };
        const tooSmall = response();
        await generate(req, tooSmall);
        assert.equal(tooSmall.statusCode, 422, `${key} smaller than size XS`);
        assert.match(tooSmall.data.message, /меньше тела/);
    }
});
