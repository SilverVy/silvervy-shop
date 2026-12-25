from pathlib import Path
from textwrap import dedent

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches as DocxInches, Pt as DocxPt, RGBColor as DocxRGBColor
from PIL import Image, ImageOps
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.util import Inches, Pt


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "reports"
ASSETS = OUT / "integration_assets"
PPTX_PATH = OUT / "SilverVy_Интеграции_презентация.pptx"
DOCX_PATH = OUT / "SilverVy_Интеграции_доклад.docx"

W, H = 13.333, 7.5
BG = "F3F1EB"
PAPER = "FFFEFA"
INK = "252B28"
MUTED = "69716D"
TEAL = "2F6D63"
TEAL_LIGHT = "DCE9E3"
RUST = "B66E4F"
LINE = "D9D7D0"
PALE = "E9E5DC"
WHITE = "FFFFFF"
FONT = "Arial"


def rgb(hex_color):
    return RGBColor.from_string(hex_color)


def add_text(slide, text, x, y, w, h, size=18, color=INK, bold=False,
             font=FONT, align=PP_ALIGN.LEFT, valign=MSO_ANCHOR.TOP,
             margin=0.02, italic=False, all_caps=False):
    shape = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = shape.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.margin_left = Inches(margin)
    tf.margin_right = Inches(margin)
    tf.margin_top = Inches(margin)
    tf.margin_bottom = Inches(margin)
    tf.vertical_anchor = valign
    p = tf.paragraphs[0]
    p.alignment = align
    p.space_after = Pt(0)
    p.space_before = Pt(0)
    p.line_spacing = 1.05
    run = p.add_run()
    run.text = text
    run.font.name = font
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    run.font.color.rgb = rgb(color)
    if all_caps:
        run.font.all_caps = True
    return shape


def add_box(slide, x, y, w, h, fill=PAPER, line=None, radius=True):
    shape = slide.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE,
        Inches(x), Inches(y), Inches(w), Inches(h)
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = rgb(fill)
    shape.line.color.rgb = rgb(line or fill)
    if line is None:
        shape.line.transparency = 100
    return shape


def add_line(slide, x1, y1, x2, y2, color=LINE, width=1.0):
    shape = slide.shapes.add_connector(
        1, Inches(x1), Inches(y1), Inches(x2), Inches(y2)
    )
    shape.line.color.rgb = rgb(color)
    shape.line.width = Pt(width)
    return shape


def add_dot(slide, x, y, diameter=0.12, color=TEAL):
    shape = slide.shapes.add_shape(
        MSO_SHAPE.OVAL, Inches(x), Inches(y), Inches(diameter), Inches(diameter)
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = rgb(color)
    shape.line.transparency = 100
    return shape


def crop_image(source, target, width, height, centering=(0.5, 0.5)):
    image = Image.open(source).convert("RGB")
    fitted = ImageOps.fit(
        image, (width, height), method=Image.Resampling.LANCZOS,
        centering=centering
    )
    fitted.save(target, quality=92)
    return target


def add_picture(slide, path, x, y, w, h):
    return slide.shapes.add_picture(str(path), Inches(x), Inches(y), Inches(w), Inches(h))


def new_slide(prs, page, title, eyebrow=None):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = rgb(BG)
    if eyebrow is not None:
        add_text(slide, "SILVER.VY  /  ИНТЕГРАЦИЯ", 0.55, 0.25, 4.5, 0.24,
                 9, TEAL, True, all_caps=True)
        add_text(slide, f"{page:02d}", 12.15, 0.25, 0.55, 0.24,
                 9, MUTED, True, align=PP_ALIGN.RIGHT)
        add_text(slide, title, 0.55, 0.64, 12.15, 0.72, 28, INK, True)
        if eyebrow:
            add_text(slide, eyebrow, 0.58, 1.43, 11.9, 0.35, 12, MUTED)
        add_line(slide, 0.55, 7.08, 12.78, 7.08, LINE, 0.7)
        add_text(slide, "СФУ  ·  09.03.04 Программная инженерия", 0.58, 7.16,
                 7.8, 0.18, 8, MUTED)
    return slide


def add_bullet(slide, text, x, y, w, size=15, color=INK, dot_color=TEAL,
               height=0.57):
    add_dot(slide, x, y + 0.10, 0.09, dot_color)
    return add_text(slide, text, x + 0.2, y, w - 0.2, height, size, color)


def draw_node(slide, x, y, w, h, title, detail, label, accent=TEAL):
    add_box(slide, x, y, w, h, PAPER)
    add_box(slide, x, y, 0.10, h, accent, radius=False)
    add_text(slide, label, x + 0.25, y + 0.19, w - 0.5, 0.22, 9, accent, True)
    add_text(slide, title, x + 0.25, y + 0.55, w - 0.5, 0.52, 17, INK, True)
    add_text(slide, detail, x + 0.25, y + 1.13, w - 0.5, h - 1.27, 11, MUTED)


TALK = [
    (
        "Интеграции в проекте Silver.Vy",
        "В проекте Silver.Vy пользователь выбирает одежду, вводит мерки и может посмотреть фото-примерку выбранного размера. Для этого связаны несколько частей: веб-интерфейс, серверное API, модуль расчёта размеров, браузерная обработка фотографии и внешний сервис генерации. Отдельно подключены хранилище данных и отправка письма о заказе. В докладе я разберу путь запроса: какие данные передаются между компонентами, как формируется запрос к IDM-VTON и как результат возвращается в интерфейс. Отдельно покажу роль каждой интеграции, а не только список используемых технологий. Основная задача связей — передать контекст выбранной вещи между интерфейсом, расчётом и генератором."
    ),
    (
        "Один пользовательский сценарий",
        "Сценарий начинается в браузере. Интерфейс загружает каталог через API и показывает параметры выбранной вещи. Введённые пользователем мерки поступают на сервер для расчёта размера. При фото-примерке браузер подготавливает точки и маску, после чего сервер отправляет изображение человека, изображение вещи и маску в IDM-VTON. Ответ генератора возвращается через сервер в интерфейс. В проекте также подключены PostgreSQL для аккаунтов и корзины и Resend для отправки подтверждения заказа. У каждой части своя задача, а обмен между ними проходит через понятные интерфейсы. Так веб-клиент не зависит от внутреннего устройства базы, модели примерки или сервиса электронной почты. Интерфейс отвечает за ввод и отображение, сервер — за правила предметной области и соединение с внешними системами."
    ),
    (
        "Собственный API проекта",
        "Собственный сервер написан на Express. Клиент получает каталог запросом GET /api/catalog. Чтобы сравнить размеры, он отправляет POST /api/fit с идентификатором товара, размером и мерками в JSON. Сервер проверяет типы и диапазоны значений, затем вызывает fit-engine. В ответе есть выбранный товар, рассчитанный размер и таблица проверок по каждой мерке. Для аккаунтов, корзины, заказов и фото-примерки предусмотрены отдельные маршруты: /api/auth, /api/cart, /api/orders и /api/try-on. Авторизация защищает пользовательские операции, а единый API позволяет интерфейсу работать с разными серверными модулями одинаковым способом. Например, тело запроса на подбор содержит productId, size и объект measurements, а ответ включает productId, size и расчёт fit. Такой контракт отделяет передачу данных от реализации формул: клиенту не нужно повторять алгоритм fit-engine."
    ),
    (
        "Разметка фото до отправки",
        "Для построения области примерки проект использует MediaPipe Tasks Vision. Браузер загружает JavaScript-модуль с jsDelivr и файлы моделей позы и кистей из Google Cloud Storage. Модель находит опорные точки тела и рук, а также формирует сегментационную маску. На экране показаны 17 контрольных точек. Пользователь проверяет автоматическую разметку и при необходимости корректирует её. После подтверждения код Silver.Vy использует точки для расчёта геометрии тела и одежды. Так в запрос к генератору попадает не только фотография, но и заранее подготовленная область, где должна измениться одежда. Для запуска задач распознавания код сначала использует GPU, а при невозможности создаёт задачу на CPU. Отдельный модуль сводит результаты позы и кистей к координатам, с которыми работает калибровка."
    ),
    (
        "Вызов внешней модели",
        "Сервер подключается к IDM-VTON как клиент к Gradio API. Сначала три файла отправляются на внешний сервис: фото человека, референс вещи и PNG-маска. Затем сервер запрашивает конфигурацию и находит в ней функцию tryon. Перед запуском проверяется структура входа редактора изображений, потому что именно через его слой передаётся рассчитанная маска. После этого задача отправляется в очередь методом POST /queue/join. Для неё создаётся session hash и рассчитывается seed на основе подготовленных изображений. Сервер открывает поток SSE, получает событие завершения, извлекает ссылку на результат и загружает изображение. Затем исходная фотография используется для сохранения областей за пределами маски. В итоге асинхронная работа внешней модели оформлена для клиента как обычный запрос к API Silver.Vy."
    ),
    (
        "Как меняются данные",
        "На каждом этапе используются подходящие форматы. Мерки, размер и параметры товара передаются между интерфейсом и сервером как JSON. Загруженное фото сначала представлено как data URL, затем сервер декодирует его в бинарное изображение. Для IDM-VTON три файла упаковываются в multipart-запрос, а маска кодируется в PNG. Состояние генерации приходит в формате SSE. Из события сервер получает путь к изображению, скачивает файл и проверяет его MIME-тип. Для ответа интерфейсу результат снова кодируется как data URI внутри JSON. В этой цепочке адаптер переводит данные между формами, которые ожидают браузер, Express и внешний сервис. Такая последовательность важна для совместимости: каждый участник получает именно тот тип данных, который умеет обработать. Обмен изображениями при этом отделён от передачи числовых мерок и параметров товара."
    ),
    (
        "Серверный цикл примерки",
        "Маршрут фото-примерки начинается с проверки авторизации и входных данных. Сервер сверяет мерки, выбранный товар и размер, разбирает изображение пользователя и загружает референс из каталога. Затем сервис подготовки строит размерную маску и дополнительные параметры изображения. Для пользователя хранится признак выполняющейся задачи, чтобы второй запрос не заменил результат первого. После ответа IDM-VTON контроллер возвращает клиенту готовое изображение, идентификатор товара, размер, расчёт fit и requestId. Идентификатор сопровождает запрос в журнале: по нему можно связать старт, завершение и этап обработки. Такой порядок отделяет проверку данных, подготовку файлов, обращение к провайдеру и формирование ответа. В логах используются отдельные события tryon_started и tryon_completed, поэтому ход конкретного запроса можно проследить. Весь цикл остаётся в одном маршруте, а внутренние сервисы отвечают за отдельные операции."
    ),
    (
        "Размер управляет фото-запросом",
        "Расчёт размера связан с подготовкой фото через данные выбранного товара. Fit-engine сравнивает мерки тела с параметрами изделия и формирует прибавки по груди, талии и бёдрам. Затем выбранный размер используется при подготовке изображения вещи и маски. Для рукавов отдельно рассчитывается положение манжеты с учётом длины руки, кисти и геометрии плеча. Для подола задаётся целевой уровень длины. Эти значения входят в текст запроса к IDM-VTON вместе с описанием вещи и её размерными параметрами. Текущие поля лаборатории участвуют в расчёте и передаются дальше, поэтому редактируемые пользователем мерки сохраняют приоритет. Измерения превращаются в размер, размер — в геометрические цели, а они — в данные внешнего сервиса. За счёт этого размер влияет не только на подпись рядом с результатом, но и на подготовленный вход генератора."
    ),
    (
        "Связи сервисов в Silver.Vy",
        "На схеме показаны связи сервисов Silver.Vy. В браузере находятся каталог, формы мерок и MediaPipe. Express API принимает запросы, передаёт мерки в fit-engine и готовит изображения. Контроллер примерки связывается с IDM-VTON через Gradio API, загрузку файлов и очередь. Sequelize соединяет сервер с PostgreSQL: в базе находятся данные аккаунта и корзины, а мерки сохраняются в профиле. Контроллер заказов отправляет подтверждение через API Resend. Интерфейс не обращается к базе и почтовой системе напрямую — эти операции выполняет сервер. Весь пользовательский путь выглядит так: выбор вещи, расчёт размера, подготовка маски, генерация изображения и возврат результата на экран. API связывает компоненты в один процесс. При оформлении заказа письмо получает адрес пользователя и состав заказа, после отправки сервер очищает корзину."
    )
]


def make_presentation():
    prs = Presentation()
    prs.slide_width = Inches(W)
    prs.slide_height = Inches(H)
    prs.core_properties.title = "Интеграции в проекте Silver.Vy"
    prs.core_properties.subject = "Разработка интеграционных систем — СФУ"
    prs.core_properties.author = "Silver.Vy"
    prs.core_properties.keywords = "API, REST, MediaPipe, IDM-VTON, интеграция"

    catalog = ASSETS / "catalog-screen.jpg"
    fitting = ASSETS / "fitting-screen.jpg"
    calibration = ROOT / "server/public/media/calibration/coat-calibrated-XL.png"
    coat = ROOT / "server/public/media/collection/coat-front.jpg"
    catalog_crop = crop_image(catalog, ASSETS / "catalog-crop.jpg", 1500, 900, (0.5, 0.47))
    fitting_crop = crop_image(fitting, ASSETS / "fitting-crop.jpg", 1500, 940, (0.5, 0.54))

    # 1 — Cover
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    slide.background.fill.solid()
    slide.background.fill.fore_color.rgb = rgb(BG)
    add_text(slide, "СФУ   /   09.03.04", 0.72, 0.52, 3.5, 0.3, 10, TEAL, True)
    add_text(slide, "РАЗРАБОТКА\nИНТЕГРАЦИОННЫХ\nСИСТЕМ", 0.72, 1.22, 7.0, 2.35,
             31, INK, True)
    add_text(slide, "Интеграции в проекте Silver.Vy", 0.77, 3.9, 6.6, 0.58,
             21, TEAL, True)
    add_text(slide, "От мерок пользователя — к API и фото-примерке", 0.78, 4.57,
             6.5, 0.55, 15, MUTED)
    add_line(slide, 0.78, 5.43, 6.75, 5.43, LINE, 0.9)
    add_text(slide, "Выполнил(а): ____________________", 0.78, 5.7, 4.8, 0.32, 11, MUTED)
    add_text(slide, "Красноярск  ·  2026", 0.78, 6.69, 4.0, 0.25, 9, MUTED)
    add_box(slide, 8.25, 0.55, 4.45, 6.35, TEAL_LIGHT)
    add_picture(slide, coat, 9.26, 0.84, 2.42, 5.80)
    add_text(slide, "КОЛЛЕКЦИЯ SILVER.VY", 8.64, 6.54, 3.7, 0.2, 9, TEAL, True)

    # 2 — Scenario
    slide = new_slide(prs, 2, "Один сценарий — несколько систем",
                      "Пользовательский путь связывает интерфейс, расчёт и сервисы обработки фото.")
    add_box(slide, 0.58, 1.95, 6.35, 4.64, PAPER)
    add_picture(slide, fitting_crop, 0.73, 2.10, 6.05, 3.79)
    add_text(slide, "Экран подбора размера в проекте", 0.78, 6.01, 5.9, 0.28, 10, MUTED)
    add_text(slide, "Три участка интеграции", 7.35, 2.03, 4.95, 0.42, 19, INK, True)
    add_bullet(slide, "Интерфейс ⇄ Express API: каталог и расчёт мерок", 7.38, 2.7, 5.1, 14)
    add_bullet(slide, "Браузер ⇄ MediaPipe: точки тела и маска фото", 7.38, 3.63, 5.1, 14)
    add_bullet(slide, "Сервер ⇄ IDM-VTON: асинхронная генерация", 7.38, 4.56, 5.1, 14)
    add_box(slide, 7.38, 5.55, 4.98, 0.83, TEAL_LIGHT)
    add_text(slide, "PostgreSQL хранит данные аккаунтов и корзины.\nResend отправляет письма о заказе.",
             7.62, 5.71, 4.5, 0.55, 11, TEAL, True)

    # 3 — Own API
    slide = new_slide(prs, 3, "Собственный API: контракт между UI и сервером",
                      "Запросы идут по HTTP; данные каталогов и расчёта передаются в JSON.")
    draw_node(slide, 0.72, 2.08, 3.15, 2.36, "Браузер", "Форма мерок\nВыбор товара и размера", "КЛИЕНТ", TEAL)
    add_text(slide, "HTTP  ·  JSON", 4.00, 2.92, 1.58, 0.32, 11, TEAL, True, align=PP_ALIGN.CENTER)
    add_text(slide, "→", 4.52, 3.33, 0.55, 0.45, 24, TEAL, True, align=PP_ALIGN.CENTER)
    draw_node(slide, 5.75, 2.08, 3.15, 2.36, "Express API", "Маршрутизация\nПроверка входных данных", "СЕРВЕР", RUST)
    add_text(slide, "вызов модуля", 9.02, 2.92, 1.22, 0.32, 10, MUTED, True, align=PP_ALIGN.CENTER)
    add_text(slide, "→", 9.55, 3.33, 0.55, 0.45, 24, TEAL, True, align=PP_ALIGN.CENTER)
    draw_node(slide, 10.3, 2.08, 2.32, 2.36, "fit-engine", "Подбор размера\nи прибавок", "РАСЧЁТ", TEAL)
    add_box(slide, 0.72, 4.88, 5.78, 1.22, PAPER)
    add_text(slide, "GET  /api/catalog", 0.98, 5.10, 2.35, 0.29, 14, TEAL, True)
    add_text(slide, "Каталог товаров", 3.36, 5.1, 2.55, 0.3, 12, MUTED)
    add_line(slide, 0.98, 5.55, 6.17, 5.55, LINE, 0.7)
    add_text(slide, "POST  /api/fit", 0.98, 5.71, 2.35, 0.28, 14, RUST, True)
    add_text(slide, "Мерки → таблица размеров", 3.36, 5.71, 2.8, 0.28, 12, MUTED)
    add_box(slide, 6.83, 4.88, 5.78, 1.22, PAPER)
    add_text(slide, "Ответ", 7.10, 5.10, 1.1, 0.29, 14, INK, True)
    add_text(slide, "{ productId, size, fit: { rows, checks } }",
             8.30, 5.10, 4.0, 0.3, 12, TEAL, True)
    add_text(slide, "Дополнительные маршруты: /api/auth, /api/cart, /api/orders и /api/try-on.",
             0.77, 6.49, 11.9, 0.32, 11, MUTED)

    # 4 — MediaPipe
    slide = new_slide(prs, 4, "Фото сначала размечается в браузере",
                      "MediaPipe используется как локальный компонент подготовки входа.")
    add_box(slide, 0.70, 2.04, 7.15, 4.45, PAPER)
    add_text(slide, "1", 1.03, 2.35, 0.42, 0.4, 18, TEAL, True)
    add_text(slide, "Загрузка моделей", 1.55, 2.34, 4.6, 0.35, 17, INK, True)
    add_text(slide, "JS-модуль — jsDelivr\nМодель позы и кистей — Google Cloud Storage",
             1.55, 2.81, 5.8, 0.62, 12, MUTED)
    add_line(slide, 1.03, 3.66, 7.42, 3.66, LINE, 0.7)
    add_text(slide, "2", 1.03, 3.92, 0.42, 0.4, 18, TEAL, True)
    add_text(slide, "Оценка изображения", 1.55, 3.91, 4.6, 0.35, 17, INK, True)
    add_text(slide, "Позные точки, кисти и сегментационная маска", 1.55, 4.38,
             5.8, 0.35, 12, MUTED)
    add_line(slide, 1.03, 5.08, 7.42, 5.08, LINE, 0.7)
    add_text(slide, "3", 1.03, 5.33, 0.42, 0.4, 18, TEAL, True)
    add_text(slide, "Проверка перед отправкой", 1.55, 5.32, 4.9, 0.35, 17, INK, True)
    add_text(slide, "Пользователь подтверждает точки; геометрия строит маску редактирования.",
             1.55, 5.79, 5.8, 0.48, 12, MUTED)
    add_picture(slide, calibration, 9.17, 1.91, 2.85, 4.27)
    add_text(slide, "Контрольная разметка из проекта", 8.78, 6.28, 3.6, 0.25, 10, MUTED,
             align=PP_ALIGN.CENTER)
    add_text(slide, "После проверки точек их координаты и маска передаются в подготовку фото-запроса.",
             0.78, 6.66, 11.8, 0.25, 10, TEAL, True)

    # 5 — Provider API
    slide = new_slide(prs, 5, "IDM-VTON: запрос проходит через очередь",
                      "Интеграция реализована серверным адаптером к Gradio API Hugging Face Space.")
    steps = [
        ("01", "Загрузить", "человек · вещь · PNG-маска"),
        ("02", "Проверить API", "GET /config\nфункция tryon и image-editor"),
        ("03", "Запустить", "POST /queue/join\nсессия и параметры"),
        ("04", "Забрать ответ", "SSE → ссылка на файл → PNG")
    ]
    xs = [0.68, 3.88, 7.08, 10.28]
    for idx, (num, title, body) in enumerate(steps):
        add_box(slide, xs[idx], 2.20, 2.35, 2.40, PAPER)
        add_text(slide, num, xs[idx] + 0.20, 2.42, 0.52, 0.30, 12, RUST, True)
        add_text(slide, title, xs[idx] + 0.20, 2.92, 1.95, 0.36, 16, INK, True)
        add_text(slide, body, xs[idx] + 0.20, 3.43, 1.95, 0.84, 11, MUTED)
        if idx < 3:
            add_text(slide, "→", xs[idx] + 2.52, 3.10, 0.55, 0.40, 23, TEAL, True,
                     align=PP_ALIGN.CENTER)
    add_box(slide, 0.70, 5.12, 11.9, 1.10, TEAL_LIGHT)
    add_text(slide, "На вход", 0.98, 5.36, 1.15, 0.29, 12, TEAL, True)
    add_text(slide, "фото пользователя  +  референс товара  +  рассчитанная маска",
             2.08, 5.35, 5.38, 0.33, 13, INK, True)
    add_text(slide, "На выход", 7.78, 5.36, 1.18, 0.29, 12, RUST, True)
    add_text(slide, "изображение в ответе API", 8.95, 5.35, 3.25, 0.33, 13, INK, True)
    add_text(slide, "Ответ API включает изображение, выбранный размер, данные fit и requestId.",
             0.78, 6.48, 11.9, 0.30, 11, MUTED)

    # 6 — Transformation
    slide = new_slide(prs, 6, "Адаптер согласует несколько форматов",
                      "Данные проходят валидацию и преобразование на каждом участке.")
    data_steps = [
        ("Форма", "JSON", "мерки · товар · размер", TEAL),
        ("Подготовка", "PNG + бинарные файлы", "геометрия маски и референса", RUST),
        ("Провайдер", "multipart + SSE", "загрузка и событие выполнения", TEAL),
        ("Интерфейс", "JSON + data URI", "изображение результата", RUST),
    ]
    for idx, (title, fmt, detail, accent) in enumerate(data_steps):
        x = 0.72 + idx * 3.17
        add_box(slide, x, 2.18, 2.82, 2.30, PAPER)
        add_box(slide, x, 2.18, 2.82, 0.10, accent, radius=False)
        add_text(slide, f"ЭТАП  {idx + 1}", x + 0.22, 2.49, 2.2, 0.22, 9, accent, True)
        add_text(slide, title, x + 0.22, 2.87, 2.35, 0.34, 15, INK, True)
        add_text(slide, fmt, x + 0.22, 3.37, 2.42, 0.32, 11, accent, True)
        add_text(slide, detail, x + 0.22, 3.82, 2.38, 0.46, 10, MUTED)
        if idx < 3:
            add_text(slide, "→", x + 2.84, 3.08, 0.34, 0.38, 20, TEAL, True,
                     align=PP_ALIGN.CENTER)
    add_box(slide, 0.72, 5.05, 11.9, 1.15, PALE)
    add_text(slide, "Проверка данных", 0.98, 5.28, 2.4, 0.32, 14, INK, True)
    add_text(slide, "тип изображения  ·  формат маски  ·  структура ответа",
             3.28, 5.29, 8.7, 0.32, 12, MUTED)
    add_text(slide, "После обработки результата сервер возвращает изображение клиенту в JSON.",
             0.98, 5.76, 10.8, 0.25, 10, TEAL, True)

    # 7 — Server-side request lifecycle
    slide = new_slide(prs, 7, "Сервер ведёт запрос от проверки до ответа",
                      "Контроллер объединяет подготовку данных, вызов модели и возврат результата.")
    lifecycle = [
        ("Проверка запроса", "Авторизация, мерки, товар, выбранный размер и изображение.", TEAL),
        ("Подготовка", "Референс из каталога, калибровка и размерная маска.", RUST),
        ("Внешний вызов", "Загрузка файлов, очередь IDM-VTON и поток SSE.", TEAL),
        ("Ответ клиенту", "Изображение, размер, результат fit и requestId.", RUST)
    ]
    for idx, (title, body, accent) in enumerate(lifecycle):
        col, row = idx % 2, idx // 2
        x, y = 0.78 + col * 6.15, 2.02 + row * 1.75
        add_box(slide, x, y, 5.62, 1.42, PAPER)
        add_dot(slide, x + 0.26, y + 0.30, 0.13, accent)
        add_text(slide, title, x + 0.53, y + 0.22, 4.65, 0.34, 16, INK, True)
        add_text(slide, body, x + 0.53, y + 0.68, 4.70, 0.56, 12, MUTED)
    add_box(slide, 0.78, 5.76, 11.78, 0.62, TEAL_LIGHT)
    add_text(slide, "requestId связывает этапы обработки с журналом и ответом API.",
             1.04, 5.94, 11.1, 0.28, 12, TEAL, True)

    # 8 — Size-conditioned inputs
    slide = new_slide(prs, 8, "Размер передаётся в фото-запрос",
                      "Результат fit-engine участвует в подготовке изображения для IDM-VTON.")
    size_steps = [
        ("Мерки", "грудь · талия · бёдра · рука", "Параметры пользователя", TEAL),
        ("Расчёт", "размер · прибавки · fit", "Результат fit-engine", RUST),
        ("Геометрия", "точки · маска · длина рукава", "Размерная подготовка", TEAL),
        ("Запрос", "референс · описание · размер", "Вход IDM-VTON", RUST),
    ]
    for idx, (title, fmt, detail, accent) in enumerate(size_steps):
        x = 0.72 + idx * 3.17
        add_box(slide, x, 2.18, 2.82, 2.30, PAPER)
        add_box(slide, x, 2.18, 2.82, 0.10, accent, radius=False)
        add_text(slide, f"ЭТАП  {idx + 1}", x + 0.22, 2.49, 2.2, 0.22, 9, accent, True)
        add_text(slide, title, x + 0.22, 2.87, 2.35, 0.34, 15, INK, True)
        add_text(slide, fmt, x + 0.22, 3.37, 2.42, 0.48, 11, accent, True)
        add_text(slide, detail, x + 0.22, 4.00, 2.38, 0.30, 10, MUTED)
        if idx < 3:
            add_text(slide, "→", x + 2.84, 3.08, 0.34, 0.38, 20, TEAL, True,
                     align=PP_ALIGN.CENTER)
    add_box(slide, 0.72, 5.05, 11.9, 1.15, PALE)
    add_text(slide, "Параметры генерации", 0.98, 5.28, 2.4, 0.32, 14, INK, True)
    add_text(slide, "целевые прибавки  ·  ширина и длина рукава  ·  положение подола",
             3.28, 5.29, 8.7, 0.32, 12, MUTED)
    add_text(slide, "Так расчёт размера передаёт свои значения в геометрию маски и запрос модели.",
             0.98, 5.76, 10.8, 0.25, 10, TEAL, True)

    # 9 — Integration map
    slide = new_slide(prs, 9, "Связи сервисов в Silver.Vy",
                      "Интерфейс, сервер и внешние компоненты объединены одним пользовательским сценарием.")
    draw_node(slide, 0.72, 2.43, 2.90, 2.12, "Клиент", "UI каталога и мерок\nMediaPipe: точки и маска",
              "БРАУЗЕР", TEAL)
    add_text(slide, "HTTP / JSON", 3.64, 2.70, 1.10, 0.30, 10, TEAL, True,
             align=PP_ALIGN.CENTER)
    add_text(slide, "→", 3.96, 3.35, 0.50, 0.40, 22, TEAL, True,
             align=PP_ALIGN.CENTER)
    draw_node(slide, 4.82, 2.43, 3.18, 2.12, "Express API",
              "fit-engine · подготовка фото\nконтроллер примерки и заказа",
              "СЕРВЕР SILVER.VY", RUST)
    add_text(slide, "multipart / SSE", 8.02, 2.08, 1.12, 0.28, 9, RUST, True,
             align=PP_ALIGN.CENTER)
    add_text(slide, "→", 8.34, 2.48, 0.48, 0.38, 22, RUST, True,
             align=PP_ALIGN.CENTER)
    add_box(slide, 8.98, 1.90, 3.64, 1.45, PAPER)
    add_text(slide, "ВНЕШНИЙ СЕРВИС", 9.22, 2.12, 3.15, 0.22, 9, RUST, True)
    add_text(slide, "IDM-VTON · Gradio API", 9.22, 2.48, 3.15, 0.32, 15, INK, True)
    add_text(slide, "обработка фото и очередь задач", 9.22, 2.90, 3.15, 0.24, 10, MUTED)
    add_line(slide, 8.00, 3.92, 8.55, 3.92, LINE, 1)
    add_line(slide, 8.55, 3.92, 8.55, 4.86, LINE, 1)
    add_line(slide, 8.55, 4.86, 8.90, 4.86, LINE, 1)
    add_text(slide, "→", 8.63, 4.66, 0.32, 0.38, 18, TEAL, True,
             align=PP_ALIGN.CENTER)
    add_text(slide, "Sequelize · Resend", 8.02, 4.12, 0.90, 0.42, 8, MUTED,
             align=PP_ALIGN.CENTER)
    add_box(slide, 8.98, 4.12, 3.64, 1.58, PAPER)
    add_text(slide, "ДАННЫЕ И УВЕДОМЛЕНИЯ", 9.22, 4.31, 3.15, 0.20, 8, TEAL, True)
    add_text(slide, "PostgreSQL", 9.22, 4.67, 1.48, 0.27, 12, INK, True)
    add_text(slide, "аккаунт · корзина", 9.22, 5.08, 1.48, 0.24, 9, MUTED)
    add_line(slide, 10.82, 4.62, 10.82, 5.46, LINE, 0.7)
    add_text(slide, "Resend", 11.08, 4.67, 1.27, 0.27, 12, INK, True)
    add_text(slide, "письма о заказе", 11.08, 5.08, 1.30, 0.24, 9, MUTED)
    add_text(slide, "Мерки → размер → маска → генерация → изображение в интерфейсе",
             0.82, 6.22, 11.8, 0.36, 13, TEAL, True, align=PP_ALIGN.CENTER)

    prs.save(PPTX_PATH)


def format_docx(doc):
    section = doc.sections[0]
    section.top_margin = DocxInches(0.7)
    section.bottom_margin = DocxInches(0.7)
    section.left_margin = DocxInches(0.82)
    section.right_margin = DocxInches(0.82)
    normal = doc.styles["Normal"]
    normal.font.name = "Arial"
    normal.font.size = DocxPt(11)
    normal.font.color.rgb = DocxRGBColor(37, 43, 40)
    normal.paragraph_format.space_after = DocxPt(7)
    normal.paragraph_format.line_spacing = 1.12
    for style_name in ["Title", "Heading 1", "Heading 2"]:
        style = doc.styles[style_name]
        style.font.name = "Arial"
        style.font.color.rgb = DocxRGBColor(47, 109, 99)
    doc.styles["Title"].font.size = DocxPt(24)
    doc.styles["Heading 1"].font.size = DocxPt(16)
    doc.styles["Heading 2"].font.size = DocxPt(13)


def make_talk():
    doc = Document()
    format_docx(doc)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run("ДОКЛАД К ПРЕЗЕНТАЦИИ")
    run.bold = True
    run.font.name = "Arial"
    run.font.size = DocxPt(10)
    run.font.color.rgb = DocxRGBColor(182, 110, 79)

    title = doc.add_paragraph(style="Title")
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.add_run("Интеграции в проекте Silver.Vy")
    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle.add_run("Дисциплина «Разработка интеграционных систем»\n")
    subtitle.add_run("СФУ · 09.03.04 «Программная инженерия»")

    note = doc.add_paragraph()
    note.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = note.add_run("Текст рассчитан примерно на 8 минут выступления.")
    r.italic = True
    r.font.size = DocxPt(9)
    r.font.color.rgb = DocxRGBColor(105, 113, 109)

    for index, (heading, body) in enumerate(TALK, start=1):
        doc.add_heading(f"Слайд {index}. {heading}", level=1)
        doc.add_paragraph(body)

    doc.add_heading("Материалы для подготовки", level=1)
    sources = [
        "Рабочая программа дисциплины «Разработка интеграционных систем», СФУ, 2026–2027 учебный год: раздел 3 «Содержание дисциплины».",
        "Коренюгина Л. М. Разработка интеграционных систем: учебно-методическое пособие. Красноярск: СФУ, 2025.",
        "Исходный код Silver.Vy: server/app.js, server/routes/, server/controllers/tryOnController.js, server/controllers/orderController.js, server/public/photo-landmarks.js.",
        "Проверки проекта: tests/catalog-api.test.js, tests/tryon-controller.test.js."
    ]
    for source in sources:
        doc.add_paragraph(source, style="List Bullet")

    doc.core_properties.title = "Доклад к презентации: интеграции в Silver.Vy"
    doc.core_properties.subject = "Разработка интеграционных систем"
    doc.save(DOCX_PATH)


if __name__ == "__main__":
    make_presentation()
    make_talk()
    print(PPTX_PATH)
    print(DOCX_PATH)
