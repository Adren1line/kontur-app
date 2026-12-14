from dh_make import *
import dh_make, fl_paths

# источники правила подбора — База знаний «Цилиндр — подбор по толщине двери.md»; диапазон толщины полотна: вычислено при накладке 5…10 мм на сторону (допущение), уточнить
VERS = [(30, 30, '30/30'), (35, 35, '35/35'), (40, 40, '40/40')]


def make():
    fl_paths.use('fl1')
    out = dh_make.TMP + '/cyl'
    subprocess.run(['python3', '-B', '-I', os.path.join(HERE, 'build_cyl.py'), out], check=True)
    colors = {'collarA': '#9ea4aa', 'bridge': '#b4b9bf', 'body': '#b4b9bf', 'collarB': '#9ea4aa', 'cam': '#6f757b', 'knob': '#aeb3b9', 'neck': '#9ea4aa'}
    tag = {'*': 'Цилиндровый механизм', 'cam': 'Кулачок', 'knob': 'Вертушка'}
    for A, B, ab in VERS:
        L = A + B
        meta = {'kind': 'euro-cylinder', 'execution': 'ключ-вертушка', 'door': 'interior', 'L': L, 'A': A, 'B': B, 'sizes': ab,
                'profile': {'w': 17, 'faceD': 15, 'h': 33, 'tailW': 10, 'tailR': 5}, 'cam': {'w': 10, 'angleDeg': 29, 'reach': 16, 'blade': 8, 'at': 'x = A'}, 'clampScrew': 'M5 Ø5 на оси кулачка (x = A) вертикально сквозь перемычку хвостовика под окном кулачка (окно шириной 10, низ z −17,7)',
                'knob': {'ellipse': [20, 31], 'thickness': 9, 'gap': 2, 'reach': 22, 'shank': 8, 'fillet': 2.5, 'plug': {'d': 13, 'l': 1.5, 'chamfer': 0.4},
                         'finish': 'никель (Giesse: «Nickel-plated brass knob»); в v59.215 — чёрная', 'shape': 'барашек-«линза»: эллипсоид 20 × 31 × 9 (утонение к кромке, выпуклые грани) на хвостовике Ø8 с галтелью R2,5; у торца B — сердечник Ø13 × 1,5 (часть neck)',
                         'note': 'эллипс 20 × 31 и зазор 2 от торца — промер чертежа владельца; Ø13 сердечника — промер чертежа Giesse; толщина 9, хвостовик Ø8, галтель R2,5, вылет сердечника 1,5 — оценка по фото Giesse (knob type 3)',
                         'sources': ['Giesse, European profile cylinder with knob (products.quanex-international.com/…/FAC_CILINDRO_PROF_EUROPEO_POMOLO.pdf): высота вертушки 29, вылет от торца 20, три вида вертушек',
                                     'ASSA ABLOY CY110 Euro Thumbturn Cylinder Technical Datasheet: вертушка 18 × 35 (42 с хвостовиком), блок 14,5 вдоль оси']},
                'doorThickness': {'min': L - 20, 'max': L - 10, 'rule': 'L = A + B = толщина полотна + накладки с двух сторон; выступ цилиндра за накладку ≤ 3 мм (ABUS, Winkhaus)', 'note': 'диапазон вычислен при накладке 5…10 мм на сторону (допущение) — уточнить по паспорту замка'},
                'frame': 'X вдоль оси (x = 0 торец A с ключом, x = L торец B с вертушкой), ось y = z = 0, хвостовик профиля вниз (−Z); кулачок x = A ± 5',
                'dimsMeasured': ['торцевой поясок Ø15 длиной 1,5', 'вылет кулачка 16 и ширина лопасти 8 (чертёж: 13…19)', 'ключевой канал по виду торца профиля, глубина 6'],
                'doorRange': 'межкомнатные двери (не входные)'}
        ports = [{'id': 'axis', 'p': [0, 0, 0], 'dir': [1, 0, 0], 'd': 17, 's': '', 'n': 'ось цилиндра; x = 0 — торец A (ключ), x = %d — торец B (вертушка)' % L},
                 {'id': 'cam', 'p': [A, 0, 0], 'dir': [1, 0, 0], 's': '', 'n': 'плоскость кулачка (ширина 10), совпадает с осью замка (ригель — в этой плоскости)'},
                 {'id': 'm5', 'p': [A, 0, -24.5], 'dir': [0, 0, 1], 'd': 5, 's': '', 'n': 'отверстие M5 под стяжной винт на оси кулачка, со стороны хвостовика'}]
        J = base('cyl-euro-%d-%s' % (L, ab.replace('/', 'x')), 'doorcyl', '—', 'Цилиндр профильный ключ-вертушка', 'уточнить', 'Цилиндровый механизм %d (%s), ключ-вертушка' % (L, ab),
                 dh_make.SRC % ('База знаний Контур/10 Производители/Дверная фурнитура/img/цилиндр-евро-чертёж.jpg', 'build_cyl.py'), colors, tag, meta, ports, {'default': L == 70})
        f = place(out + '/cyl%d.obj' % L, 'doorcyl', J['id'], J, out + '/cyl%d' % L, 'cyl%d' % L)
        if L == 70:
            contact(f + '/model.obj', 'cyl70', 'Цилиндр 70 (35/35), ключ-вертушка')
            compare('cyl70', [('модель: спереди (вид вдоль профиля)', 'front', 'чертёж: вид сбоку', 'cylinder-euro.jpg', (60, 20, 720, 490)),
                              ('модель: слева (торец A)', 'left', 'чертёж: профиль', 'cylinder-euro.jpg', (130, 580, 420, 960))])
        else:
            dh_make.shots(f + '/model.obj', os.path.join(dh_make.SHOTS, 'cyl%d' % L), {'iso': VIEWS['iso'], 'front': VIEWS['front']}, size=600)
