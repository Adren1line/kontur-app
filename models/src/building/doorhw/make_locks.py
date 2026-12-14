"""Замки (lck2): построение build_locks.py -> OBJ + MTL (tools/sc-obj.js) -> model.json -> снимки (6 сторон + изометрия, «до | после», рядом с чертежом).
Запуск из корня репозитория: python3 -I models/src/building/doorhw/dh_make.py locks   (или python3 -I models/src/building/doorhw/make_locks.py)."""
import os, sys, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dh_post
import dh_make
from dh_make import base, place, contact, compare, font, HERE

# пути — от этого репозитория (dh_post.ROOT указывает на рабочую папку dh1, где модели строились впервые)
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
dh_post.ROOT = ROOT
dh_make.ROOT = ROOT
dh_make.LIB = os.path.join(ROOT, 'models/src/building')
dh_make.SHOTS = os.path.join(ROOT, 'scratchpad/lck2/shots')
dh_make.IN = os.path.join(ROOT, 'scratchpad/lck2/in')
TMP = '/home/claude/sc/lck2/make'
OLD = '/home/claude/sc/lck2/old'          # копии моделей v59.215 для снимков «до»
os.makedirs(TMP, exist_ok=True)
os.makedirs(dh_make.SHOTS, exist_ok=True)
SRC = ('чертёж владельца 2026-12-14 (scratchpad/lck2/in/%s); модель — SolidCraft (models/src/building/doorhw/%s, переделка lck2: корпус-коробка со скруглениями, '
       'заклёпки, поводок с фланцами, зенковки, защёлка / магнитный язычок по сечению), сетка из тех же контуров (dhlib.py: mesh_lprism, mesh_lathe_open)')
WEB = {'agb': 'AGB WC Polaris магнитный — 21vek.by/door_locks/wcpolaris_agb_8090581.html (2026-12-14): высота 132, ширина 14, глубина 75,5, бэксет 50, межосевое 96, планка 196×18, вылет и ширина ригеля 11',
       'fuaro': 'Fuaro MAGNET M85C-50 — vseinstrumenti.ru (2026-12-14): длина 77, планка 196×18, толщина планки 2,5, межосевое 85; толщины корпуса нет; комплект — «ответная планка с магнитной вставкой»',
       'vela': 'VELA 285 / Arni 285 — 21vek.by (2026-12-14): межосевое 85, высота 132, глубина 76, бэксет 50, планка 196×18; толщины корпуса нет'}
FP = {'faceplate': '#a3a9ae', 'case': '#7d8389'}


def lock_meta(extra, ct, ct_note):
    m = {'kind': 'mortise-lock', 'door': 'interior',
         'faceplate': {'h': 196, 'w': 18, 't': 3, 'holeD': 5.5, 'countersink': 10, 'holeStep': 174, 'edge': 'наружная кромка — скругление R0,8, задняя — фаска 0,3',
                       'note': 'отверстия Ø5,5 — размер чертежа замка 4; для замка 3 вычислено по аналогии (не заданы); зенковка Ø10 (90°) — промер кольца на виде планки'},
         'case': {'h': 132, 't': ct, 'chamfer': 8, 'note': ct_note, 'form': 'коробка из листа: кромки дна скруглены (гиб), со стороны крышки — фаска 0,5; заклёпки Ø5 на обеих гранях'},
         'frame': 'X вглубь двери от наружной плоскости планки (x = 0, планка 0…3), Y поперёк полотна (корпус по центру), Z вверх, ось ригеля / язычка z = 0; ригель в −X',
         'doorRange': 'межкомнатные двери (не входные)'}
    m.update(extra)
    return m


def before_after(prefix, old_folder, new_folder, caption, drawing, crop):
    """Лист «до | после | чертёж»: изометрия и вид спереди старой и новой модели и вырезка чертежа."""
    from PIL import Image, ImageDraw
    d = os.path.join(dh_make.SHOTS, prefix + '-old')
    dh_post.shots(os.path.join(old_folder, 'model.obj'), d, {'front': dh_post.VIEWS['front'], 'iso': dh_post.VIEWS['iso'], 'left': dh_post.VIEWS['left']}, size=700)
    n = os.path.join(dh_make.SHOTS, prefix)
    tiles = [('до (v59.215): изометрия', d + '/iso.png'), ('после (lck2): изометрия', n + '/iso.png'),
             ('до: спереди', d + '/front.png'), ('после: спереди', n + '/front.png'), ('до: слева (планка)', d + '/left.png'), ('после: слева', n + '/left.png')]
    S = 520
    dr_im = Image.open(os.path.join(dh_make.IN, drawing)).convert('RGB').crop(crop)
    dw = int(dr_im.size[0] * (2 * S + 30) / dr_im.size[1])
    W = Image.new('RGB', (3 * (S + 10) + dw + 30, 3 * (S + 30) + 50), 'white')
    g = ImageDraw.Draw(W)
    g.text((10, 8), caption, fill=(0, 0, 0), font=font(20))
    for i, (cap, f) in enumerate(tiles):
        r, c = i // 2, i % 2
        x, y = 10 + c * (S + 10), 44 + r * (S + 30)
        W.paste(Image.open(f).convert('RGB').resize((S, S)), (x, y + 24)); g.text((x + 6, y + 4), cap, fill=(0, 0, 0), font=font(16))
    x = 10 + 2 * (S + 10) + 10
    W.paste(dr_im.resize((dw, 2 * S + 30)), (x, 68)); g.text((x + 6, 48), 'чертёж владельца', fill=(0, 0, 0), font=font(16))
    W.save(os.path.join(dh_make.SHOTS, prefix + '-before-after.png'))
    import shutil
    shutil.rmtree(d, ignore_errors=True)


def make():
    out = TMP + '/locks'
    subprocess.run(['python3', '-I', os.path.join(HERE, 'build_locks.py'), out], check=True)
    # ---- замок под цилиндр 85
    colors = dict(FP, latch='#c9cdd1', latchBase='#6f757b', strike='#a3a9ae', strikeLip='#a3a9ae')
    tag = {'*': 'Замок врезной под цилиндр 85', 'latch': 'Ригель замка', 'latchBase': 'Ригель замка', 'strike': 'Ответная планка', 'strikeLip': 'Ответная планка'}
    meta = lock_meta({
        'backset': 50, 'axes': {'cylinder': {'x': 50, 'z': -40, 'profile': 'евро'}, 'handle': {'x': 50, 'z': 45, 'square': 8, 'hub': 16.5}, 'spacing': 85}, 'depth': 77,
        'bolt': {'protrusion': 12, 'h': 25.5, 'w': 11, 'rod': 15, 'form': 'защёлка: сечение по виду снизу — скос 8 / 12 к одной грани и 3,2 / 12 к другой, нос 0,7; кромки — фаска 0,5'},
        'fix': {'holesX': [31, 69], 'span': 38, 'slots': {'w': 5.5, 'h': 8.2, 'z': -48, 'note': 'центр пазов на 8 ниже оси цилиндра — размер «8» чертежа; 5,5 × 8,2 — промер'}},
        'strike': {'plate': [82, 22, 2], 'holeStep': 60, 'holeD': 5, 'countersink': 8.6, 'window': [12.4, 34.4], 'tab': [42, 8], 'width': 30,
                   'lip': {'angle': 57, 'length': 10, 'chord': 42, 'dir': '−X (к наличнику)', 'note': 'угол и длина — промер вида сбоку; направление — по фото изделий'},
                   'note': 'грань к замку x = 0, толщина x −2…0; зазор между дверью и коробкой на чертеже не задан (принят 0) — уточнить; коробочка ответной планки на чертеже отсутствует'},
        'dimsFromDrawing': ['196×18×3', '174', 'Ø5,5', '77', '50', '85', '45', '132', '38', '8 (квадрат)', '8 (пазы от оси цилиндра)', '12', '25,5', '15', 'ответная 82×22, 60, 42, Ø5, 30, 2'],
        'dimsMeasured': ['окно планки 12,3 × 26,5; отверстие под винт цилиндра Ø5,5 на z −59 (промер вида спереди)', 'срезы углов корпуса 8; пазы 5,5 × 8,2; втулка ручки Ø16,5 — промер',
                         'защёлка: толщина 11, вершина в 3,2 от грани +Y (вид снизу); внутренний блок 12 × 31 × 15 (вид сбоку и вид снизу), стержень до x = 77 не смоделирован (внутри корпуса)',
                         'окно ответной планки 12,4 × 34,4, отгиб 57° длиной 10 по дуге с хордой 42 — промер'],
        'cylinder': {'profile': 'евро Ø17, высота 33; ось на x = 50, z = −40; хвостовик вниз; отбортовка — валик 0,6 × 0,4 по профилю'},
        'notes': ['толщина корпуса 16 — не задана на чертеже и не найдена у производителей: ' + WEB['fuaro'] + '; ' + WEB['vela'] + ' — уточнить',
                  'заклёпки крышки (3 на грань, Ø5) — по фото изделий этого формата, на чертеже не показаны (оценка)']},
        16, 'толщина корпуса поперёк полотна на чертеже не задана, у производителей (Fuaro M85C-50, VELA / Arni 285) не указана — оставлено 16 (больше стержня 15) — уточнить')
    ports = [{'id': 'face', 'p': [0, 0, 0], 'dir': [-1, 0, 0], 's': '', 'n': 'лицевая планка (наружная плоскость), глубина врезки 77'},
             {'id': 'cyl', 'p': [50, 0, -40], 'dir': [0, 1, 0], 's': '', 'n': 'ось цилиндра (бэксет 50), профиль евро; ось хвостовика вниз'},
             {'id': 'handle', 'p': [50, 0, 45], 'dir': [0, 1, 0], 's': '', 'n': 'ось ручки, квадрат 8, межосевое с цилиндром 85'},
             {'id': 'latch', 'p': [0, 0, 0], 'dir': [-1, 0, 0], 's': '', 'n': 'ось ригеля, выход 12'},
             {'id': 'strike', 'p': [0, 0, 0], 'dir': [1, 0, 0], 's': '', 'n': 'ответная планка (грань к замку)'}]
    J = base('lockcyl-85-196', 'doorlock', '—', 'Замок врезной под цилиндр, межосевое 85', 'уточнить', 'Замок врезной под цилиндр 85, планка 196×18',
             SRC % ('4-lock-cylinder-85.jpg', 'build_locks.py'), colors, tag, meta, ports)
    f4 = place(out + '/cyl85.obj', 'doorlock', 'lockcyl-85-196', J, out + '/cyl85', 'cyl85')
    contact(f4 + '/model.obj', 'lock-cyl85', 'Замок под цилиндр 85, планка 196×18 (lck2; ригель в −X, ответная планка рядом)')
    compare('lock-cyl85', [('модель: спереди', 'front', 'чертёж: вид сбоку', '4-lock-cylinder-85.jpg', (300, 100, 760, 900)),
                           ('модель: слева (планка, ответная)', 'left', 'чертёж: ответная, планка', '4-lock-cylinder-85.jpg', (0, 100, 1000, 800))])
    before_after('lock-cyl85', OLD + '/lockcyl-85-196', f4, 'Замок под цилиндр 85: до | после | чертёж', '4-lock-cylinder-85.jpg', (0, 90, 1000, 910))
    # ---- магнитный, три бэксета
    for E in (35, 50, 60):
        colors = dict(FP, tongue='#c9cdd1', strike='#a3a9ae', strikeInsert='#5d6368')
        tag = {'*': 'Замок магнитный межкомнатный', 'tongue': 'Язычок магнитный', 'strike': 'Ответная планка', 'strikeInsert': 'Ответная планка'}
        meta = lock_meta({
            'backset': E, 'depth': E + 25.5, 'backsets': [35, 50, 60], 'axes': {'handle': {'x': E, 'z': 45, 'square': 8, 'drill': 18, 'hub': 13}, 'turn': {'x': E, 'z': -51, 'drill': 18}},
            'fix': {'holesX': [E - 19, E + 19], 'span': 38},
            'tongue': {'protrusion': 10.8, 'h': 26.3, 'w': 11, 'form': 'нос — цилиндрическая поверхность (ось по Z, стрела 3), кромки — фаска 0,5 (фото изделий)'},
            'mortise': {'height': 150, 'depthFromEdge': E + 28, 'edgeSlot': 16, 'drill': 18, 'note': 'размеры правого вида чертежа 3 (150, E + 28, 16, Ø18)'},
            'strike': {'plate': [82, 22, 2], 'holeStep': 60, 'holeD': 5, 'window': [12.4, 34.4], 'box': [14.4, 36.4, 12.6], 'insert': [11.4, 33, 1.5],
                       'note': 'на чертеже 3 ответной нет — вычислено по аналогии с ответной замка 4 (82×22, R11, Ø5 шаг 60, окно 12,4 × 34,4), без отгиба; коробка и стальная вставка под магнит — вычислено (Fuaro: «ответная планка с магнитной вставкой»)'},
            'dimsFromDrawing': ['196×18×3', '35 / 50 / 60 (E)', '25,5', '132', '21', '45', '51', '15', '38', 'Ø18', '150', '28', '16'],
            'dimsMeasured': ['язычок 10,8 × 26,3 (промер вида сбоку), окно планки 11,7 × 27 (26,3 + зазор)', 'квадрат ручки 8, втулка Ø13, отверстие под фиксатор Ø9 — промер',
                             'индикатор (овал 2,5 × 6 на z +57…+63 планки) — промер', 'срезы углов корпуса 7,5 — промер',
                             'заклёпки (17,6; 57,7), (E+14,7; 30,3), (E+14,7; −25,7), (11; −50,9), винт (22; 0) — промер (на чертеже E = 50)',
                             'накладка фиксатора x E−9,4…E+13,6, z −64,1…−36,7; паз E−7,2…E+8,2 на оси язычка; косой паз у поводка — промер'],
            'notes': ['ответная планка на чертеже 3 не показана — по аналогии (вычислено), см. strike.note', 'межосевые 45 / 51 от оси язычка: ручка выше, фиксатор ниже',
                      'толщина корпуса 14 — ' + WEB['agb'], 'форма магнитного язычка и ответной со вставкой — по фото изделий AGB Polaris / Fuaro Magnet (оценка)']},
            14, 'толщина корпуса 14 — AGB WC Polaris магнитный того же формата (132 / 75,5 / 96 / 196×18), 21vek.by: «Ширина 14 мм»')
        ports = [{'id': 'face', 'p': [0, 0, 0], 'dir': [-1, 0, 0], 's': '', 'n': 'лицевая планка, глубина корпуса %s' % (E + 25.5)},
                 {'id': 'handle', 'p': [E, 0, 45], 'dir': [0, 1, 0], 's': '', 'n': 'ось ручки (квадрат 8), отверстие в двери Ø18'},
                 {'id': 'turn', 'p': [E, 0, -51], 'dir': [0, 1, 0], 's': '', 'n': 'ось фиксатора, отверстие в двери Ø18'},
                 {'id': 'tongue', 'p': [0, 0, 0], 'dir': [-1, 0, 0], 's': '', 'n': 'магнитный язычок, выход 10,8'},
                 {'id': 'strike', 'p': [0, 0, 0], 'dir': [1, 0, 0], 's': '', 'n': 'ответная планка со стальной вставкой (грань к замку)'}]
        J = base('lockmag-196-e%d' % E, 'doorlock', '—', 'Замок магнитный межкомнатный, бэксет %d' % E, 'уточнить', 'Замок магнитный межкомнатный, планка 196×18, бэксет %d' % E,
                 SRC % ('3-lock-magnetic.jpg', 'build_locks.py'), colors, tag, meta, ports, {'default': E == 50})
        f3 = place(out + '/mag%d.obj' % E, 'doorlock', 'lockmag-196-e%d' % E, J, out + '/mag%d' % E, 'mag%d' % E)
        contact(f3 + '/model.obj', 'lock-mag%d' % E, 'Замок магнитный, бэксет %d (lck2)' % E)
        if E == 50:
            compare('lock-mag50', [('модель: спереди', 'front', 'чертёж: вид сбоку', '3-lock-magnetic.jpg', (0, 0, 200, 320)),
                                   ('модель: слева', 'left', 'чертёж: планка', '3-lock-magnetic.jpg', (190, 30, 265, 285))])
        before_after('lock-mag%d' % E, OLD + '/lockmag-196-e%d' % E, f3, 'Замок магнитный, бэксет %d: до | после | чертёж' % E, '3-lock-magnetic.jpg', (0, 0, 280, 320))


if __name__ == '__main__':
    make()
