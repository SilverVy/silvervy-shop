(function (root, factory) {
    const catalog = typeof module === 'object' && module.exports ? require('./catalog-data') : root.SilverVyCatalog;
    const engine = factory(catalog);
    if (typeof module === 'object' && module.exports) module.exports = engine;
    else root.SilverVyFit = engine;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (catalog) {
    'use strict';
    const GARMENT_MEASUREMENT = { upperArmCm: 'sleeveUpperCm' };
    const OPTIONAL_EASE_KEYS = new Set(['upperArmCm']);
    function chartRange(key, bodyFloor = 0) {
        const candidates = [];
        for (const product of catalog?.products || []) {
            const ease = product.ease?.[key];
            if (!ease) continue;
            const garmentKey = GARMENT_MEASUREMENT[key] || key;
            const outerAllowance = product.category === 'bottoms' && key === 'waistCm' ? 4 : 12;
            for (const garment of product.sizes || []) {
                if (!Number.isFinite(garment[garmentKey])) continue;
                candidates.push({
                    minimumBody: garment[garmentKey] - ease[1] - outerAllowance,
                    maximumBody: garment[garmentKey] - ease[0]
                });
            }
        }
        if (!candidates.length) throw new Error(`Нет размерных данных для ${key}`);
        return [
            Math.max(bodyFloor, Math.round(Math.min(...candidates.map(item => item.minimumBody)) * 10) / 10),
            Math.round(Math.max(...candidates.map(item => item.maximumBody)) * 10) / 10
        ];
    }
    // Circumference maxima follow the size chart; lower bounds keep inputs
    // within a broad, plausible adult menswear range for the supported heights.
    const ranges = {
        heightCm: [165, 190],
        chestCm: chartRange('chestCm', 80),
        waistCm: chartRange('waistCm', 60),
        hipCm: chartRange('hipCm', 80),
        upperArmCm: chartRange('upperArmCm', 22),
        shoulderCm: [36, 58],
        armLengthCm: [54, 72],
        handLengthCm: [16, 23],
        inseamCm: [70, 91],
        weightKg: [50, 160]
    };
    const labels = { chestCm: 'Грудь', waistCm: 'Талия', hipCm: 'Бёдра', upperArmCm: 'Верхняя часть руки' };
    function evaluateSleeve(garment, body, profile = {}) {
        const shoulderDropCm = Number(profile.shoulderDropCm) || 0;
        const bodyArmAngle = Math.min(0.8, Math.max(-0.8, Number(profile.bodyArmAngle) || 0.2));
        const sleeveAngle = Math.min(0.8, Math.max(-0.8, Number(profile.axisAngle) || bodyArmAngle));
        const bodyArmVertical = Math.sqrt(1 - bodyArmAngle * bodyArmAngle);
        const sleeveVertical = Math.sqrt(1 - sleeveAngle * sleeveAngle);
        const directionDot = bodyArmAngle * sleeveAngle + bodyArmVertical * sleeveVertical;
        const shoulderShiftCm = Number.isFinite(Number(garment?.shoulderCm)) && Number.isFinite(Number(body?.shoulderCm))
            ? (Number(garment.shoulderCm) - Number(body.shoulderCm)) / 2 : null;
        const shoulderProjectionCm = shoulderShiftCm === null ? null
            : shoulderShiftCm * bodyArmAngle + shoulderDropCm * bodyArmVertical;
        const sleeveProjectionCm = Number.isFinite(Number(garment?.sleeveCm))
            ? Number(garment.sleeveCm) * directionDot : null;
        const effectiveSleeveCm = shoulderProjectionCm === null || sleeveProjectionCm === null
            ? null : shoulderProjectionCm + sleeveProjectionCm;
        if (profile.lengthMode === 'short' && effectiveSleeveCm !== null) {
            return {
                status: 'short',
                label: `Короткий рукав: край примерно в ${effectiveSleeveCm.toFixed(1)} см от плечевой точки; длину до запястья не сравниваем.`,
                shoulderShiftCm, shoulderDropCm, shoulderProjectionCm, sleeveProjectionCm, effectiveSleeveCm,
                cuffOffsetCm: null, handCoverageRatio: null, handLengthCm: Number(body?.handLengthCm) || null,
                assumption: 'Положение края короткого рукава оценивается по проекции плечевого шва и длине рукава; локоть и форма ткани не моделируются.'
            };
        }
        const names = profile.lengthMode === 'short'
            ? { shoulderCm: 'ширину плеч' }
            : { shoulderCm: 'ширину плеч', armLengthCm: 'длину руки' };
        const missing = Object.keys(names).filter(key => !Number(body?.[key]));
        if (missing.length || !Number.isFinite(garment?.sleeveCm) || !Number.isFinite(garment?.shoulderCm)) {
            return { status: 'unknown', label: `Для оценки манжеты укажите ${missing.map(key => names[key]).join(' и ') || 'обмеры рукава изделия'}.`,
                shoulderShiftCm, shoulderDropCm, shoulderProjectionCm, sleeveProjectionCm, effectiveSleeveCm,
                cuffOffsetCm: null, handCoverageRatio: null };
        }
        const offset = effectiveSleeveCm - Number(body.armLengthCm);
        const hand = Number(body.handLengthCm) || null;
        const coverage = hand ? Math.max(0, Math.min(1, offset / hand)) : null;
        const label = offset < -1 ? `Манжета выше запястья на ${Math.abs(offset).toFixed(1)} см`
            : offset <= 1 ? 'Манжета у запястья'
                : !hand ? `Манжета за запястьем на ${offset.toFixed(1)} см; укажите длину кисти, чтобы увидеть перекрытие`
                    : offset >= hand ? `Манжета закрывает всю кисть${offset > hand + 1 ? ` и выходит за кончики пальцев на ${(offset - hand).toFixed(1)} см` : ''}`
                        : `Манжета закрывает около ${Math.round(coverage * 100)}% кисти`;
        return { status: 'estimated', shoulderShiftCm, shoulderDropCm, shoulderProjectionCm, sleeveProjectionCm,
            effectiveSleeveCm, cuffOffsetCm: Math.round(offset * 10) / 10, handCoverageRatio: coverage,
            handLengthCm: hand, label,
            assumption: 'Длина до манжеты = проекция смещения плечевого шва + проекция длины рукава вдоль направления руки. Это 2D-приближение, драпировка не моделируется.' };
    }
    function validate(body, category) {
        const errors = {};
        const required = category === 'bottoms' ? ['waistCm', 'hipCm'] : ['chestCm', 'waistCm', 'hipCm'];
        for (const key of Object.keys(ranges)) {
            const value = body && body[key];
            if (value === '' || value === undefined || value === null) {
                if (required.includes(key)) errors[key] = 'Укажите мерку в сантиметрах';
                continue;
            }
            const number = Number(value);
            if (!['number', 'string'].includes(typeof value) || !Number.isFinite(number) ||
                number < ranges[key][0] || number > ranges[key][1]) {
                errors[key] = `Допустимо ${ranges[key][0]}–${ranges[key][1]} ${key === 'weightKg' ? 'кг' : 'см'}`;
            }
        }
        return errors;
    }
    function evaluate(product, body, preference = 'intended') {
        if (!product || !Array.isArray(product.sizes) || !product.ease ||
            !['tops', 'bottoms'].includes(product.category)) {
            return { status: 'unavailable', errors: {}, recommendedSize: null, rows: [], warnings: ['Для этой вещи пока нет размерной сетки.'] };
        }
        const errors = validate(body, product.category);
        if (!['intended', 'closer', 'roomier'].includes(preference)) errors.preference = 'Неизвестная посадка';
        if (Object.keys(errors).length) return { status: 'invalid', errors, rows: [], recommendedSize: null, warnings: [] };
        const shift = preference === 'closer' ? -4 : preference === 'roomier' ? 4 : 0;
        const rows = product.sizes.map(garment => {
            let score = 0;
            const checks = Object.entries(product.ease).map(([key, target]) => {
                const garmentKey = GARMENT_MEASUREMENT[key] || key;
                const hasBodyValue = body[key] !== '' && body[key] !== null && body[key] !== undefined &&
                    Number.isFinite(Number(body[key]));
                if (!Number.isFinite(garment[garmentKey]) || !hasBodyValue) {
                    return { key, label: labels[key], status: 'unknown', easeCm: null };
                }
                // Waistbands stay at their designed circumference: a preference is not elastic stretch.
                const adjustment = product.category === 'bottoms' && key === 'waistCm' ? 0 : shift;
                const min = Math.max(0, target[0] + adjustment);
                const max = Math.max(min, target[1] + adjustment);
                const easeCm = Math.round((garment[garmentKey] - Number(body[key])) * 10) / 10;
                const distance = easeCm < min ? min - easeCm : easeCm > max ? easeCm - max : 0;
                score += distance * (easeCm < min ? 4 : 1) + Math.abs(easeCm - (min + max) / 2) * 0.08;
                return {
                    key, garmentKey, label: labels[key], bodyCm: Number(body[key]), garmentCm: garment[garmentKey],
                    easeCm, target: [min, max],
                    status: easeCm < 0 ? 'tight' : easeCm < min ? 'close' : easeCm > max ? 'loose' : 'intended'
                };
            });
            const compatibilityChecks = checks.filter(check =>
                !(OPTIONAL_EASE_KEYS.has(check.key) && check.status === 'unknown'));
            const compatible = compatibilityChecks.length > 0 && compatibilityChecks.every(check =>
                check.status !== 'unknown' && check.easeCm >= 0 &&
                check.easeCm <= check.target[1] + (product.category === 'bottoms' && check.key === 'waistCm' ? 4 : 12));
            const inseamDifferenceCm = product.category === 'bottoms' && Number(body.inseamCm)
                ? Math.round((garment.inseamCm - Number(body.inseamCm)) * 10) / 10 : null;
            if (inseamDifferenceCm !== null) score += Math.max(0, Math.abs(inseamDifferenceCm) - 3) * 0.5;
            return { size: garment.size, garment, checks, score: Math.round(score * 100) / 100, compatible, inseamDifferenceCm,
                sleeve: product.category === 'tops' ? evaluateSleeve(garment, body, product.sleeveFit) : null };
        });
        const best = rows.filter(row => row.compatible).sort((a, b) => a.score - b.score)[0];
        const recommendationKind = best
            ? best.checks.every(check => check.status === 'intended') ? 'intended' : 'closest'
            : null;
        return {
            status: 'ready', errors: {}, recommendedSize: best ? best.size : null, recommendationKind, rows,
            warnings: [
                'На посадку влияют ткань, одежда под низом и ваши предпочтения.',
                ...(recommendationKind === 'closest' ? ['Ближайший размер подходит не по всем меркам — проверьте сравнение по зонам.'] : []),
                ...(!Number(body.upperArmCm) && product.category === 'tops' ? ['Без обхвата верхней части руки не оценивается ширина рукава.'] : []),
                ...(product.category === 'bottoms' && !Number(body.inseamCm) ? ['Без длины внутреннего шва нельзя оценить длину брюк.'] : [])
            ]
        };
    }
    return { evaluate, validate, ranges, evaluateSleeve, garmentMeasurement: key => GARMENT_MEASUREMENT[key] || key };
});
