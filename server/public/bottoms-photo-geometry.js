(function (root, factory) {
    const common = typeof module === 'object' && module.exports;
    const api = factory(
        common ? require('./fit-engine') : root.SilverVyFit,
        common ? require('./fit-schematic-bottoms') : root.SilverVyBottomsSchematic
    );
    if (common) module.exports = api;
    else root.SilverVyBottomsPhotoGeometry = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (fit, schematic) {
    'use strict';

    const defaults = {
        crown: { x: .5, y: .04 },
        feet: { x: .5, y: .96 },
        waistLeft: { x: .40, y: .43 },
        waistRight: { x: .60, y: .43 },
        hipLeft: { x: .37, y: .51 },
        hipRight: { x: .63, y: .51 },
        crotch: { x: .50, y: .59 },
        kneeLeft: { x: .43, y: .71 },
        kneeRight: { x: .57, y: .71 },
        ankleLeft: { x: .46, y: .91 },
        ankleRight: { x: .54, y: .91 }
    };
    const labels = {
        crown: 'Макушка',
        feet: 'Нижняя точка подошв',
        waistLeft: 'Левая граница пояса брюк',
        waistRight: 'Правая граница пояса брюк',
        hipLeft: 'Левая граница бёдер',
        hipRight: 'Правая граница бёдер',
        crotch: 'Точка промежности',
        kneeLeft: 'Центр левого колена на фото',
        kneeRight: 'Центр правого колена на фото',
        ankleLeft: 'Центр левой щиколотки',
        ankleRight: 'Центр правой щиколотки'
    };
    const requiredBodyRanges = ['waistCm', 'hipCm', 'thighCm'];

    function validate(points, body) {
        const heightRange = fit.ranges.heightCm;
        if (!Number.isFinite(Number(body?.heightCm)) ||
            Number(body.heightCm) < heightRange[0] || Number(body.heightCm) > heightRange[1]) {
            throw new Error(`Для масштаба фото укажите рост ${heightRange[0]}–${heightRange[1]} см в лаборатории.`);
        }
        for (const key of requiredBodyRanges) {
            const value = Number(body?.[key]);
            const range = fit.ranges[key];
            if (!Number.isFinite(value) || body[key] === '' || value < range[0] || value > range[1]) {
                throw new Error(`Для примерки брюк укажите корректную мерку «${key}» в лаборатории.`);
            }
        }
        for (const key of Object.keys(defaults)) {
            if (!points?.[key] || !['x', 'y'].every(axis => typeof points[key][axis] === 'number' &&
                Number.isFinite(points[key][axis]) && points[key][axis] >= 0 && points[key][axis] <= 1)) {
                throw new Error('Отметьте все опорные точки в пределах фотографии.');
            }
        }
        const waistY = (points.waistLeft.y + points.waistRight.y) / 2;
        const hipY = (points.hipLeft.y + points.hipRight.y) / 2;
        const kneeY = (points.kneeLeft.y + points.kneeRight.y) / 2;
        const ankleY = (points.ankleLeft.y + points.ankleRight.y) / 2;
        const centerX = (points.waistLeft.x + points.waistRight.x) / 2;
        if (!(points.crown.y + .12 < waistY && waistY < hipY && hipY < points.crotch.y &&
            points.crotch.y < kneeY && kneeY < ankleY && ankleY < points.feet.y &&
            points.feet.y - points.crown.y > .5)) {
            throw new Error('Проверьте порядок точек на фото: макушка → пояс → бёдра → промежность → колени → щиколотки → подошвы.');
        }
        for (const zone of ['waist', 'hip', 'knee', 'ankle']) {
            if (points[`${zone}Right`].x - points[`${zone}Left`].x < .015 ||
                Math.abs(points[`${zone}Right`].y - points[`${zone}Left`].y) > .10) {
                throw new Error('Отметьте точки слева и справа на одном уровне, не перекрещивая ноги.');
            }
        }
        if (!(points.kneeLeft.x < centerX && points.kneeRight.x > centerX &&
            points.ankleLeft.x < centerX && points.ankleRight.x > centerX &&
            points.crotch.x > points.hipLeft.x && points.crotch.x < points.hipRight.x)) {
            throw new Error('Нужен фронтальный снимок без скрещённых ног; проверьте левую и правую стороны.');
        }
    }

    function imagePoints(points, width, height) {
        return Object.fromEntries(Object.entries(points).map(([key, point]) =>
            [key, { x: point.x * width, y: point.y * height }]));
    }

    function measures({ product, garment, body, points, width, height }) {
        if (product?.category !== 'bottoms') throw new Error('Выберите брюки для фото-примерки.');
        if (!garment || !['waistCm', 'hipCm', 'thighCm', 'inseamCm', 'lengthCm', 'legOpeningCm']
            .every(key => Number.isFinite(Number(garment[key])) && Number(garment[key]) > 0)) {
            throw new Error('Для выбранного размера нужны мерки талии, бёдер, бедра, внутреннего шва, длины и расчётного низа.');
        }
        if (![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 5000)) {
            throw new Error('Неверный размер фото.');
        }
        validate(points, body);
        const p = imagePoints(points, width, height);
        const pxPerCm = (p.feet.y - p.crown.y) / Number(body.heightCm);
        const waist = { x: (p.waistLeft.x + p.waistRight.x) / 2, y: (p.waistLeft.y + p.waistRight.y) / 2 };
        const hip = { x: (p.hipLeft.x + p.hipRight.x) / 2, y: (p.hipLeft.y + p.hipRight.y) / 2 };
        const crotchY = waist.y + (garment.lengthCm - garment.inseamCm) * pxPerCm;
        const hemY = waist.y + garment.lengthCm * pxPerCm;
        const kneeY = (p.kneeLeft.y + p.kneeRight.y) / 2;
        if (!(crotchY > hip.y && crotchY < kneeY && hemY > crotchY)) {
            throw new Error('Длина изделия и внутренний шов выбранного размера не помещаются между поясом и коленями на этой калибровке.');
        }
        const hemBeyondSoleCm = Number(((hemY - p.feet.y) / pxPerCm).toFixed(1));
        const waistSpan = p.waistRight.x - p.waistLeft.x;
        const hipSpan = p.hipRight.x - p.hipLeft.x;
        const waistHalf = waistSpan * Number(garment.waistCm) / Number(body.waistCm) / 2;
        const hipHalf = hipSpan * Number(garment.hipCm) / Number(body.hipCm) / 2;
        const thighWidth = schematic.thighFrontProjection(garment.thighCm) * pxPerCm;
        const hemWidth = schematic.legOpeningFrontProjection(garment.legOpeningCm) * pxPerCm;
        const legInnerHalfCm = Math.max(1.8, schematic.thighFrontProjection(garment.thighCm) * .08);
        const targetLegGapPx = legInnerHalfCm * 2 * pxPerCm;
        const bodyKneeCenterSeparation = p.kneeRight.x - p.kneeLeft.x;
        const targetKneeCenterSeparation = Math.max(
            bodyKneeCenterSeparation,
            thighWidth + targetLegGapPx
        );
        const targetKneeShiftPx = (targetKneeCenterSeparation - bodyKneeCenterSeparation) / 2;
        const bodyThighWidth = schematic.thighFrontProjection(body.thighCm) * pxPerCm;
        return {
            p, pxPerCm, waist, hip, crotchY, hemY, kneeY, waistHalf, hipHalf,
            thighWidth, hemWidth, bodyThighWidth, hemBeyondSoleCm,
            targetKneeLeftX: p.kneeLeft.x - targetKneeShiftPx,
            targetKneeRightX: p.kneeRight.x + targetKneeShiftPx,
            targetKneeCenterSeparation: targetKneeCenterSeparation,
            targetLegGapPx
        };
    }

    function bottomPadding(args) {
        const size = measures(args);
        const clearance = Math.max(1, 1.5 * size.pxPerCm);
        return Math.max(0, Math.ceil(size.hemY + clearance - args.height));
    }

    function makeSidePolygon(side, size, hemY, extra = 0, options = {}) {
        const sign = side === 'Left' ? -1 : 1;
        const p = size.p;
        const centerAtTop = side === 'Left'
            ? (size.hip.x - size.hipHalf + size.p.crotch.x) / 2
            : (size.hip.x + size.hipHalf + size.p.crotch.x) / 2;
        const knee = {
            ...p[`knee${side}`],
            x: options.targetCenterX ?? p[`knee${side}`].x
        };
        const ankle = p[`ankle${side}`];
        const anchors = [
            { x: centerAtTop, y: size.crotchY },
            { x: knee.x, y: size.kneeY },
            {
                x: options.straightBelowKnee ? knee.x : ankle.x,
                y: ankle.y
            }
        ];
        function centerAt(y) {
            for (let index = 1; index < anchors.length; index += 1) {
                const before = anchors[index - 1], after = anchors[index];
                if (y <= after.y) {
                    const ratio = (y - before.y) / Math.max(1, after.y - before.y);
                    return before.x + (after.x - before.x) * Math.max(0, Math.min(1, ratio));
                }
            }
            return anchors.at(-1).x;
        }
        const ySamples = [size.crotchY, size.kneeY, p[`ankle${side}`].y, hemY]
            .filter((value, index, values) => value <= hemY && (index === 0 || value > values[index - 1]))
            .filter((value, index, values) => index === 0 || value > values[index - 1]);
        const crossSections = ySamples.map((y, index) => {
            const ratio = Math.max(0, Math.min(1, (y - size.crotchY) / Math.max(1, hemY - size.crotchY)));
            const designWidth = size.thighWidth + (size.hemWidth - size.thighWidth) * ratio;
            return { x: centerAt(y), y, width: designWidth + extra };
        });
        if (!crossSections.length || crossSections.at(-1).y !== hemY) {
            crossSections.push({ x: centerAt(hemY), y: hemY, width: size.hemWidth + extra });
        }
        const outer = crossSections.map(section =>
            [section.x + sign * section.width / 2, section.y]);
        const inner = crossSections.slice().reverse().map(section =>
            [section.x - sign * section.width / 2, section.y]);
        return [...outer, ...inner];
    }

    function build(args) {
        const { product, garment, body, points, width, height } = args;
        const size = measures(args);
        const waistLeft = [size.waist.x - size.waistHalf, size.waist.y];
        const waistRight = [size.waist.x + size.waistHalf, size.waist.y];
        const hipLeft = [size.hip.x - size.hipHalf, size.hip.y];
        const hipRight = [size.hip.x + size.hipHalf, size.hip.y];
        const crotchX = size.p.crotch.x;
        const seatHalf = Math.max(size.pxPerCm, size.thighWidth * .12);
        const seatDrop = size.pxPerCm * 1.5;
        const targetSeat = [
            waistLeft, waistRight, hipRight,
            [crotchX + seatHalf, size.crotchY],
            [crotchX, size.crotchY + seatDrop],
            [crotchX - seatHalf, size.crotchY],
            hipLeft
        ];
        const targetLegs = ['Left', 'Right'].map(side =>
            makeSidePolygon(side, size, size.hemY, 0, {
                straightBelowKnee: true,
                targetCenterX: size[`targetKnee${side}X`]
            }));
        const eraseMargin = size.pxPerCm * 1.2;
        const eraseSeat = [
            [size.p.waistLeft.x - eraseMargin, size.waist.y],
            [size.p.waistRight.x + eraseMargin, size.waist.y],
            [size.p.hipRight.x + eraseMargin, size.hip.y],
            [crotchX + Math.max(seatHalf, size.bodyThighWidth / 2), size.p.crotch.y],
            [crotchX, size.p.crotch.y + seatDrop],
            [crotchX - Math.max(seatHalf, size.bodyThighWidth / 2), size.p.crotch.y],
            [size.p.hipLeft.x - eraseMargin, size.hip.y]
        ];
        const eraseLegs = ['Left', 'Right'].map(side =>
            makeSidePolygon(side, size, size.hemY, eraseMargin));
        const target = [targetSeat, ...targetLegs];
        const erase = [eraseSeat, ...eraseLegs];
        const polygons = [...erase, ...target];
        if (polygons.some(poly => poly.some(([x, y]) => x < 0 || x > width || y < 0))) {
            throw new Error('Контур брюк выходит за боковой край фото. Отодвиньтесь от камеры и оставьте свободное место вокруг ног.');
        }
        const warnings = [
            'Полная длина изделия задаёт положение низа; мерка внутреннего шва тела не используется для укорачивания.',
            'Расчётный обхват низа выведен из обхвата бедра и коэффициента силуэта, а не снят с физического образца.',
            'Ручная маска ограничивает область редактирования, но IDM-VTON не обучена на сантиметровую посадку и может изменить край или складки.'
        ];
        return {
            width, height, target, erase, polygons, pxPerCm: size.pxPerCm,
            waistY: size.waist.y, hipY: size.hip.y, bodyCrotchY: size.p.crotch.y,
            crotchY: size.crotchY, kneeY: size.kneeY, hemY: size.hemY,
            hemBeyondSoleCm: size.hemBeyondSoleCm,
            outseamCm: garment.lengthCm, inseamCm: garment.inseamCm,
            thighFrontWidthPx: size.thighWidth, hemFrontWidthPx: size.hemWidth,
            targetLegGapPx: size.targetLegGapPx,
            targetKneeCenterSeparationPx: size.targetKneeCenterSeparation,
            legOpeningCm: garment.legOpeningCm, waistHalfPx: size.waistHalf, hipHalfPx: size.hipHalf,
            bottomPaddingPx: bottomPadding(args),
            warnings,
            method: 'idm-vton-manual-lower-body-mask-v3'
        };
    }

    return { defaults, labels, validate, build, bottomPadding };
});
