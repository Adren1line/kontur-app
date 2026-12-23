#!/usr/bin/env python3
"""Канальные внутренние блоки Midea MTIU / MTI, AUX ALLD / ALMD, Haier AD…S2PS1FA: SolidCraft + сетка (ac1, 2026-12-24).

Один контур даёт тело SolidCraft (source.sc, STEP) и сетку (models/src/building/doorhw/dhlib.py). Пометки чисел:
  «таблица» — число таблицы у чертежа производителя; «±» — снято с того же чертежа по масштабу подписанных размеров;
  «условно» — на чертеже нет, список в meta.cond и в базе знаний.
Чертежи:
  Midea — «Schemi Dimensionali» MTIU / MTI …FNXD0, стр. 1 (рисунок в масштабе типоразмера 18K). Все виды нарисованы вверх дном: проушины
          подвеса внизу, дренаж вверху, G и H1 / H2 отсчитаны от низа машины;
  AUX   — лист каталога ALLD / ALMD On-Off [v2], стр. 69 (рисунок не в масштабе ни одного типоразмера; подача и план — вверх дном);
  Haier — руководство 0150557264, стр. 17 (рисунок в масштабе AD25 / AD35, машина стоит как висит).

Оси построения (правая тройка): X — вдоль ширины, сторона подключений — МИНУС X; Y — от торца заднего фланца (0) к подаче; Z вверх, 0 — низ.
Если смотреть на окно подачи, подключения справа (сошлось по всем видам трёх чертежей). В программу: axes ["-x","y","z"].

Запуск: python3 -B tools/sc-acduct.py [id …] [--check] [--mesh]   (--mesh — без STEP; --check — сверка model.json с таблицами, без SolidCraft)
"""
import gzip, json, math, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DST = os.path.join(ROOT, 'models', 'src', 'hvac', 'acduct')
WORK = os.environ.get('ACDUCT_WORK', '/tmp/ac1/sc')
CHECK = '--check' in sys.argv
MESH = '--mesh' in sys.argv
ONLY = [a for a in sys.argv[1:] if not a.startswith('--')]
T = 1.2  # толщина листа, условно

# ------------------------------------------------------------------ таблицы производителей
MIDEA_COLS = 'A B C D E F G H I J K L M H1 H2 W1 W2'.split()
MIDEA = {
    '12': [700, 200, 506, 450, 137, 537, 30, 152, 599, 186, 50, 741, 360, 84, 140, 84, 84],
    '18': [880, 210, 674, 600, 140, 706, 50, 136, 782, 190, 50, 920, 508, 78, 148, 88, 112],
    '24': [1100, 249, 774, 700, 140, 926, 50, 175, 1001, 228, 50, 1140, 598, 80, 150, 130, 155],
    '36': [1360, 249, 774, 700, 140, 1186, 50, 175, 1261, 228, 50, 1400, 598, 80, 150, 130, 155],
    '48': [1200, 300, 874, 800, 123, 1044, 50, 227, 1101, 280, 50, 1240, 697, 80, 150, 185, 210],
}
MIDEA_PIPE = {'12': (6.35, 9.52), '18': (6.35, 12.7), '24': (9.52, 15.88), '36': (9.52, 15.88), '48': (9.52, 15.88)}
MIDEA_NAME = {'12': 'MTIU-12', '18': 'MTIU-18', '24': 'MTI-24', '36': 'MTI-30 / 36', '48': 'MTI-42 / 48 / 55'}
AUX_COLS = 'A B C D E F G H I'.split()
AUX = {
    'h12': [700, 450, 532, 750, 412, None, None, 200, 110],
    'h18': [890, 735, 652, 927, 510, 810, 250, 290, 202],
    'h24': [890, 735, 652, 927, 510, 810, 250, 290, 202],
    'h36': [890, 735, 652, 927, 510, 810, 250, 290, 183],
    'h48': [1250, 735, 967, 1287, 510, 1175, 250, 290, 183],
}
AUX_PIPE = {'h12': (6.35, 12.7), 'h18': (6.35, 12.7), 'h24': (9.52, 15.88), 'h36': (9.52, 15.88), 'h48': (9.52, 19.05)}
AUX_NAME = {'h12': 'ALLD-H12', 'h18': 'ALMD-H18', 'h24': 'ALMD-H24', 'h36': 'ALMD-H36', 'h48': 'ALMD-H48 / H60'}
HAIER_COLS = 'A B C D E F G H I'.split()
HAIER = {'35': [420, 892, 370, 850, 185, 640, 90, 760, 152], '50': [420, 1212, 370, 1170, 185, 960, 90, 1080, 152],
         '71': [420, 1212, 370, 1170, 185, 960, 90, 1080, 152]}
HAIER_PIPE = {'35': (6.35, 9.52), '50': (6.35, 12.7), '71': (9.52, 15.88)}
HAIER_NAME = {'35': 'AD25 / AD35 S2PS1FA', '50': 'AD50S2PS1FA', '71': 'AD71S2PS1FA'}


def spec_midea(k):
    t = dict(zip(MIDEA_COLS, MIDEA[k]))
    s = t['C'] - t['D']
    ff = round(s * 34 / 74)  # ± вылет фланца подачи; остаток — задний фланец
    rf = s - ff
    sp = t['K'] + t['J'] + 12  # ± линия раздела нижних панелей
    dy = t['D'] - t['M']
    hr = round(dy * 0.52)  # ± задняя проушина от задней стенки корпуса
    hz = min(164, t['B'] - 36)
    yp = min(t['W2'] + 56 + 111, t['D'] - sp - 5 - 46)  # ± насос: у 12K отодвинут от электроотсека, иначе пластина ложится на него
    cond = ['толщина листа', 'саморезы', 'вентиляторы внутри']
    if k != '18':
        cond += ['ось дренажа по глубине', 'приток Ø125 по глубине', 'ось насоса', 'глубина электроотсека']
    return dict(id='midea-mtiu-fnxd0-' + k, brand='Midea', series='MTIU / MTI …FNXD0', art=MIDEA_NAME[k] + 'FNXD0', tab=t, w=t['A'], h=t['B'], c=t['C'], body=t['D'], rf=rf, ff=ff,
                sup=(t['E'], t['F'], t['G'], t['H']), ret=(t['A'] - t['I'], t['I'], 4, t['J']), bot=(t['K'], t['J']), split=sp,
                box=(t['A'] - t['I'], sp + 5), hang=(t['L'], t['M'], hr), hstyle='c',
                liq=(t['W1'], t['H1'], MIDEA_PIPE[k][0]), gas=(t['W2'], t['H2'], MIDEA_PIPE[k][1]), drain=(t['W2'] + 56, 25, 25),
                pump=(yp, hz, 25), cap=(yp, 93), fresh=(130, t['B'] / 2, 125), filt='x', style='midea', cond=cond,
                name=f"Канальный внутренний блок Midea {MIDEA_NAME[k]} (чертёж FNXD0)",
                src='Midea Italia, «Schemi Dimensionali» MTIU / MTI …FNXD0, стр. 1; руководство по монтажу, стр. 11–14')


def spec_aux(k):
    t = dict(zip(AUX_COLS, AUX[k]))
    rf, ff = 29, 28  # ±
    m = t['A'] - t['C']
    x0 = round(m * 0.762)  # ± 163 : 51 на рисунке
    gz = t['H'] - t['I']
    F, G = t['F'], t['G']
    cond = ['сдвиг окна подачи от края и от низа (рисунок не в масштабе)', 'оси труб и дренажа (рисунок не в масштабе)', 'диаметр дренажа', 'вылет фланцев', 'проём снизу', 'глубина электроотсека',
            'толщина листа', 'саморезы', 'наличие насоса']
    if F is None:
        F, G = 612, 172  # условно: доли рисунка 0,874·A и 0,862·H
        cond.insert(0, 'проём забора (в таблице прочерк)')
    x1 = round((t['A'] - F) * 0.875)
    ky = t['B'] / 794.0  # ± масштаб рисунка по глубине
    dy = t['B'] - t['E']
    split = min(round(274 * ky), t['B'] - 180)
    if G + 14 > split:
        split = G + 14
    H = t['H']
    yc = min(round(418 * ky), t['B'] - split - 24 - 28)  # у H12 рисунок не помещается рядом с электроотсеком
    yp = min(round(350 * ky), yc - 58)
    return dict(id='aux-almd-' + k if k != 'h12' else 'aux-alld-h12', brand='AUX', series='ALLD / ALMD On-Off [v2]', art=AUX_NAME[k], tab=t, w=t['A'], h=H, c=t['B'] + rf + ff, body=t['B'], rf=rf, ff=ff,
                sup=(x0, t['C'], round(gz * 0.6), t['I']), ret=(x1, F, (H - G) / 2, G), bot=(10, G), split=split,
                box=(min(x1, 112), split + 24), hang=(t['D'], t['E'], round(dy * 0.49)), hstyle='a',
                liq=(round(217 * ky), round(H * 0.502), AUX_PIPE[k][0]), gas=(round(146 * ky), round(H * 0.567), AUX_PIPE[k][1]), drain=(round(179 * ky), 28, 25),
                pump=(yp, round(H * 0.664), 25), cap=(yc, round(H * 0.70)), fresh=None, filt='v', style='aux', cond=cond,
                name=f"Канальный внутренний блок AUX {AUX_NAME[k]} [v2]", src='AUX, каталог полупромышленных систем, лист «ALLD и ALMD On-Off» [v2], стр. 69')


def spec_haier(k):
    t = dict(zip(HAIER_COLS, HAIER[k]))
    ff = 31  # ±
    cond = ['вылет фланца подачи', 'толщина листа', 'саморезы']
    if k != '35':
        cond += ['сдвиг окон от края (рисунок AD25 / AD35)', 'оси труб и дренажа (рисунок AD25 / AD35)', 'число вентиляторов']
    # окно подачи: справа от него (сторона подключений) 161 (±), слева 49
    return dict(id='haier-ads2ps1fa-' + k, brand='Haier', series='AD…S2PS1FA', art=HAIER_NAME[k], tab=t, w=t['D'], h=t['E'], c=t['A'] + ff, body=t['A'], rf=0, ff=ff,
                sup=(161, t['F'], 47, t['G']), ret=(80, t['H'], 16, t['I']), bot=None, split=205, box=(70, 200), hang=(t['B'], t['C'], 30), hstyle='u',
                liq=(84, 71, HAIER_PIPE[k][0]), gas=(49, 90, HAIER_PIPE[k][1]), drain=(184, 23, 25), pump=(158, 144, 25), cap=None, fresh=None, filt=None, style='haier', cond=cond,
                name=f"Канальный внутренний блок Haier {HAIER_NAME[k]}", src='Haier, руководство 0150557264, стр. 17 (AD25–71S2PS1FA)')


SPECS = [spec_midea(k) for k in MIDEA] + [spec_aux(k) for k in AUX] + [spec_haier(k) for k in HAIER]


def check_sums(s):
    """Суммы чертежа: корпус + фланцы = полная глубина, окна и подвесы помещаются."""
    e = []
    if abs(s['rf'] + s['body'] + s['ff'] - s['c']) > 0.01:
        e.append('фланцы + корпус ≠ C')
    for n in ('sup', 'ret'):
        x, w, z, h = s[n]
        if x < 0 or x + w > s['w'] + 0.01 or z < 0 or z + h > s['h'] + 0.01:
            e.append(n + ' вне корпуса')
    if s['hang'][0] <= s['w'] or s['hang'][1] + s['hang'][2] >= s['body']:
        e.append('подвесы')
    return e


# ------------------------------------------------------------------ model.json
MATS = {
    'Case': ('Корпус (оцинкованный лист)', '#c4c9cd'), 'Pan': ('Нижняя панель', '#bcc2c7'), 'Rib': ('Рёбра жёсткости панели', '#cdd2d6'),
    'Ebox': ('Электроотсек', '#d3d7da'), 'EboxCover': ('Крышка электроотсека', '#dfe2e4'), 'Gland': ('Кабельные вводы', '#25282b'),
    'SupFlange': ('Фланец подачи', '#d5d9dc'), 'Screw': ('Саморезы', '#8d949a'), 'Hanger': ('Проушины подвеса', '#aeb5bb'),
    'Plate': ('Пластина ввода труб', '#cfd3d6'), 'Liq': ('Штуцер жидкости', '#c08a3e'), 'Gas': ('Штуцер газа', '#c08a3e'), 'Nut': ('Гайки штуцеров', '#c9a24a'),
    'Drain': ('Дренажный патрубок', '#e8eaec'), 'Coil': ('Теплообменник', '#70777d'), 'Liner': ('Перегородка с утеплением', '#2f3336'),
    'Fan': ('Улитки вентиляторов', '#b9bec2'), 'Wheel': ('Крыльчатки', '#2b2e31'), 'Motor': ('Двигатель вентилятора', '#3b3f43'),
    'PumpCap': ('Крышка осмотра насоса', '#dadddf'),
    'RearWall': ('Задняя рама забора', '#c4c9cd'), 'RetFlange': ('Фланец забора', '#d5d9dc'), 'BotClosed': ('Нижняя панель (съёмная)', '#bcc2c7'),
    'BotWall': ('Рама забора снизу', '#bcc2c7'), 'BotFlange': ('Рамка забора снизу', '#d5d9dc'), 'RearClosed': ('Задняя панель (съёмная)', '#c4c9cd'),
    'FiltR': ('Рамка фильтра', '#eef0f1'), 'FiltRNet': ('Фильтр G2', '#4a5056'), 'FiltRBar': ('Сетка фильтра', '#8b9298'),
    'FiltB': ('Рамка фильтра', '#eef0f1'), 'FiltBNet': ('Фильтр G2', '#4a5056'), 'FiltBBar': ('Сетка фильтра', '#8b9298'),
    'Pump': ('Патрубок дренажного насоса', '#e8eaec'), 'FreshCap': ('Заглушка притока Ø125', '#cdd2d6'), 'FreshRing': ('Патрубок притока Ø125', '#d5d9dc'),
}
PARTS = [('inRear', ['RearWall', 'RetFlange', 'BotClosed']), ('inBot', ['BotWall', 'BotFlange', 'RearClosed']), ('filRear', ['FiltR', 'FiltRNet', 'FiltRBar']),
         ('filBot', ['FiltB', 'FiltBNet', 'FiltBBar']), ('pump', ['Pump']), ('freshCap', ['FreshCap']), ('freshRing', ['FreshRing'])]


def model_json(s, mats):
    A, c, H = s['w'], s['c'], s['h']
    X = lambda x: x - A / 2  # от стороны подключений
    yb, yf = s['rf'], s['rf'] + s['body']
    P = []

    def port(i, n, p, dr, **k):
        P.append({'id': i, 'n': n, 'p': [round(v, 1) for v in p], 'dir': dr, **k})
    x, w, z, h = s['sup']
    port('sup', 'Подача', (X(x + w / 2), c, z + h / 2), [0, 1, 0], size=[w, h])
    x, w, z, h = s['ret']
    port('ret', 'Забор сзади', (X(x + w / 2), 0, z + h / 2), [0, -1, 0], size=[w, h])
    if s['bot']:
        k, j = s['bot']
        port('retb', 'Забор снизу', (X(x + w / 2), yb + k + j / 2, 0), [0, 0, -1], size=[w, j])
    e = fit_end(s)
    port('liq', 'Жидкость', (-A / 2 - e['liq'], yf - s['liq'][0], s['liq'][1]), [-1, 0, 0], d=s['liq'][2])
    port('gas', 'Газ', (-A / 2 - e['gas'], yf - s['gas'][0], s['gas'][1]), [-1, 0, 0], d=s['gas'][2])
    port('drain', 'Дренаж (сторона подключений)', (-A / 2 - 34, yf - s['drain'][0], s['drain'][1]), [-1, 0, 0], d=s['drain'][2])
    port('drain2', 'Дренаж (другая сторона)', (A / 2 + 34, yf - s['drain'][0], s['drain'][1]), [1, 0, 0], d=s['drain'][2])
    port('pump', 'Дренаж от насоса', (-A / 2 - 46, yf - s['pump'][0], s['pump'][1]), [-1, 0, 0], d=s['pump'][2])
    if s['fresh']:
        port('fresh', 'Приток свежего воздуха', (A / 2, yb + s['fresh'][0], s['fresh'][1]), [1, 0, 0], d=s['fresh'][2])
    ye, ze = gland(s)
    port('pwr', 'Питание', (-A / 2, ye[0], ze[0]), [-1, 0, 0])
    port('ctl', 'Управление', (-A / 2, ye[1], ze[1]), [-1, 0, 0])
    L, M, hr = s['hang']
    for i, (sx, y) in enumerate([(-1, yb + hr), (1, yb + hr), (1, yb + hr + M), (-1, yb + hr + M)]):
        port('hang%d' % (i + 1), 'Шпилька', (sx * L / 2, y, H), [0, 0, 1])
    bx = [m for m in mats if not any(m in g for _, g in PARTS)]
    return {
        'id': s['id'], 'section': 'hvac', 'type': 'acduct', 'brand': s['brand'], 'series': s['series'], 'art': s['art'], 'name': s['name'], 'default': False,
        'source': s['src'] + '; построено в SolidCraft: tools/sc-acduct.py (числа таблицы; ± — с рисунка; условное — meta.cond)',
        'units': 'mm', 'axes': ['-x', 'y', 'z'], 'origin': [0, 0, 0],
        'materials': {m: {'tag': MATS[m][0], 'col': MATS[m][1]} for m in mats},
        'parts': [{'id': 'base', 'select': {'mat': bx}}] + [{'id': i, 'select': {'mat': [m for m in g if m in mats]}} for i, g in PARTS if any(m in mats for m in g)],
        'meta': {'kind': 'acduct', 'w': A, 'd': c, 'h': H, 'body': [yb, yf], 'box': list(s['box']), 'split': s['split'], 'tab': s['tab'], 'cond': s['cond'], 'src': s['src']},
        'ports': P,
    }


def fit_end(s):
    """Вылет торцов штуцеров от стенки, мм (± чертёж: Haier 34 / 54, Midea 41 / 56, AUX ~ 71 / 66)."""
    return {'midea': {'liq': 46, 'gas': 57}, 'aux': {'liq': 72, 'gas': 66}, 'haier': {'liq': 34, 'gas': 54}}[s['style']]


def gland(s):
    """Кабельные вводы электроотсека (y; z): питание, управление. ± Haier и AUX — рисунок, Midea — условно на боковой крышке."""
    y1 = s['rf'] + s['box'][1]
    if s['style'] == 'aux':
        return (y1 - 14, y1 - 14), (round(s['h'] * 0.36), round(s['h'] * 0.14))
    if s['style'] == 'haier':
        return (y1 - 30, y1 - 30), (60, 95)
    return (y1 - 26, y1 - 26), (45, 85)


# ------------------------------------------------------------------ построение
def build(s, variant, work):
    """variant: 'all' — сетка всех частей (без STEP); 'rear' / 'bottom' — тела SolidCraft одного исполнения."""
    sys.path.insert(0, os.path.join(ROOT, 'models', 'src', 'building', 'doorhw'))
    import dhlib as D
    D.triangulate = lambda o, h, spacing=0: D.triangulate_lazy(o, h)
    cad = variant != 'all'
    c = D.Ctx(work) if cad else None
    M = c.M if cad else D.Mesh()
    d = c.d if cad else None
    mx = type('X', (D.Ctx,), {'__init__': lambda self: None})()
    mx.M = M
    used = {}
    skn = [0]
    skip = {'rear': {'BotWall', 'BotFlange', 'RearClosed', 'FiltB', 'FiltBNet', 'FiltBBar', 'FreshRing'},
            'bottom': {'RearWall', 'RetFlange', 'BotClosed', 'FiltR', 'FiltRNet', 'FiltRBar', 'FreshRing'}, 'all': set()}[variant]

    def many(name, nrm, off, dist, outers, holes=(), frac=0.02, mesh_outers=None):
        """Одна операция выдавливания по нескольким контурам. nrm — ключ плоскости D.PL, off / dist — вдоль нормали."""
        if name in skip or not outers:
            return
        if cad:
            xd, yd = D.PL[nrm]
            nv = D.cross(xd, yd)
            skn[0] += 1
            d.cmd.sketch.create(plane={'origin': [D.rd(off * q) for q in nv], 'x_dir': xd, 'y_dir': yd}, name='sk%d' % skn[0])
            for o in list(outers) + list(holes):
                o.emit(d)
            d.cmd.sketch.finish()
            used[name] = used.get(name, 0) + 1
            d.cmd.solid.extrude(distance=D.rd(dist), operation='new', body_name='%s-%d' % (name, used[name]))
            return
        for i, o in enumerate(mesh_outers or outers):
            mx.mesh_prism(name, nrm, off, dist, o, holes if i == 0 else (), False, frac)

    def X_(name, x0, x1, outer, holes=(), **k):  # контур (y, z)
        many(name, '+X', x0, x1 - x0, outer if isinstance(outer, list) else [outer], holes, **k)

    def Y_(name, y0, y1, outer, holes=(), **k):  # контур (x, z)
        many(name, '-Y', -y1, y1 - y0, outer if isinstance(outer, list) else [outer], holes, **k)

    def Z_(name, z0, z1, outer, holes=(), **k):  # контур (x, y)
        many(name, '+Z', z0, z1 - z0, outer if isinstance(outer, list) else [outer], holes, **k)

    def ngon(p, r, n, a=0.0):
        return D.poly([(p[0] + r * math.cos(2 * math.pi * i / n + a), p[1] + r * math.sin(2 * math.pi * i / n + a)) for i in range(n)])

    def screws(plane, w, sgn, pts, r=4.0, h=1.4):
        """Головки саморезов на плоскости: plane 'X' | 'Y' | 'Z', w — уровень, sgn — наружу."""
        f = {'X': X_, 'Y': Y_, 'Z': Z_}[plane]
        a, b = (w, w + h) if sgn > 0 else (w - h, w)
        f('Screw', a, b, [D.circ(p, 2 * r) for p in pts], mesh_outers=[ngon(p, r, 8, math.pi / 8) for p in pts])

    def turn(name, y, z, prof, n=20):
        """Тело вращения вокруг оси X через (y, z): prof — (r, x)."""
        if name in skip:
            return
        if cad:
            used[name] = used.get(name, 0) + 1
            skn[0] += 1
            d.cmd.sketch.create(plane={'origin': [0, D.rd(y), D.rd(z)], 'x_dir': [0, 1, 0], 'y_dir': [1, 0, 0]}, name='sk%d' % skn[0])
            D.poly(prof).emit(d)
            d.cmd.sketch.finish()
            d.cmd.solid.revolve(axis='y', angle=360, body_name='%s-%d' % (name, used[name]), operation='new')
            return
        mx.mesh_lathe(name, 'X', (0, y, z), prof, n)

    A, H, C = s['w'], s['h'], s['c']
    x0, x1 = -A / 2, A / 2
    yb, yf = s['rf'], s['rf'] + s['body']
    ys = yb + s['split']
    bw, bd = s['box']
    xb, yb1 = x0 + bw, yb + bd
    st = s['style']
    R = D.rect
    # --- корпус: листы
    Z_('Case', H - T, H, R(x0, yb, x1, yf))
    sx, sw, sz, sh = s['sup']
    sx0, sx1 = x0 + sx, x0 + sx + sw
    Y_('Case', yf - T, yf, R(x0, T, x1, H - T), [R(sx0 + T, sz + T, sx1 - T, sz + sh - T)])
    fr = s['fresh']
    X_('Case', x1 - T, x1, R(yb, T, yf - T, H - T), [D.circ((yb + fr[0], fr[1]), fr[2])] if fr else [])
    X_('Case', x0, x0 + T, R(yb1, T, yf - T, H - T))
    # борта поддона: загиб нижнего листа на боковые стенки (± 12 мм)
    hem = 12 if st != 'haier' else 48
    if st == 'haier':  # нижний поясок окна подачи заходит на торец (± чертёж: 47 мм)
        Y_('Pan', yf, yf + 0.8, R(x0 + 0.5, 0, x1, sz - 1))
        Y_('Case', yf, yf + 0.8, [R(x1 - 49, sz - 0.4, x1, H), R(x0, sz - 0.4, sx0, H)])
    else:
        X_('Pan', x1, x1 + 0.8, R(ys, 0, yf, hem))
        X_('Pan', x0 - 0.8, x0, R(yb1 + 1, 0, yf, hem))
        # усиление под окном подачи (± чертёж: полка от окна до пояска)
        Y_('Pan', yf, yf + 0.8, R(x0, 0, x1, hem))
        Y_('Case', yf, yf + 1.2, R(sx0 - 14, hem + 2, sx1 + 14, sz - 0.6))
    if st == 'haier':
        Z_('Pan', 0, T, R(x0, yb1, x1, yf))
        Z_('Pan', 0, T, R(xb + 0.6, yb, x1, yb1 - 0.6))
        screws('Z', 0, -1, [(x0 + 6 + i * (A - 12) / 4, yf - 8) for i in range(5)] + [(xb + 8, yb + 8), (x1 - 8, yb + 8), (0, yb + 8), (x1 - 8, ys - 6), (xb + 8, ys - 6)])
    else:
        Z_('Pan', 0, T, D.poly([(xb + 0.6, ys + 0.6), (x1, ys + 0.6), (x1, yf), (x0, yf), (x0, yb1 + 0.6), (xb + 0.6, yb1 + 0.6)]))
        n = max(3, round(A / 300))
        screws('Z', 0, -1, [(x0 + 60 + i * (A - 120) / (n - 1), yf - 9) for i in range(n)])
        screws('Z', 0, -1, [(xb + 40 + i * (A - bw - 80) / n, ys - 8) for i in range(n + 1)] + [(p, q) for p in (xb + 9, x1 - 9) for q in (yb + 12, yb + s['split'] * 0.47)])
    # --- перегородка и теплообменник за окном подачи
    # внутренние детали не доходят до листов на 8 мм: иначе их рёбра просвечивают на панелях
    Y_('Liner', ys + 6, ys + 10, R(x0 + T + 8, T + 8, x1 - T - 8, H - T - 8))
    cy = yf - 60
    X_('Coil', max(sx0 - 30, x0 + 4), min(sx1 + 20, x1 - 4), D.poly([(cy - 70, T + 8), (cy - 25, T + 8), (cy + 40, H - T - 8), (cy - 5, H - T - 8)]))
    # --- электроотсек
    Z_('Ebox', T + 0.8, H - T - 8, R(x0 + 1.2, yb + 1.2, xb - 0.8, yb1 - 0.8))
    X_('EboxCover', x0, x0 + 1.2, D.rrect(yb + 1, 3, yb1 - 1, H - 3, 3))
    Z_('EboxCover', 0.6, T + 0.8, R(x0 + 1.2, yb + 1.2, xb - 1.2, yb1 - 1.2))
    Y_('EboxCover', yb, yb + 1.2, R(x0 + 1.2, 3, xb - 1.2, H - 3))
    screws('X', x0, -1, [(y, z) for y in (yb + 10, yb1 - 10) for z in ((H * 0.12, H * 0.88) if st != 'aux' else (H * 0.9,))])
    screws('Y', yb, -1, [(x0 + 12, H - 12), (xb - 10, 12)])
    (yp, yc), (zp, zc) = gland(s)
    for y, z, r in ((yp, zp, 13.0), (yc, zc, 10.0)):  # вводы: резиновая втулка
        turn('Gland', y, z, [(0, x0 - 0.2), (r, x0 - 0.2), (r, x0 - 3.0), (r - 3, x0 - 4.0), (r - 5, x0 - 4.0), (r - 5, x0 - 1.2), (0, x0 - 1.2)], 20)
    if st == 'aux':  # выштамповка крышки отсека (± рисунок)
        a, b, u, v = yb + bd * 0.10, yb1 - bd * 0.08, H * 0.07, H * 0.86
        out = D.poly([(a, u), (a + (b - a) * 0.80, u), (a + (b - a) * 0.88, u + H * 0.1), (a + (b - a) * 0.88, u + H * 0.33), (b, u + H * 0.45), (b, v), (a + 45, v), (a + 35, v + 9), (a, v + 9)])
        inn = D.poly([(a + 5, u + 5), (a + (b - a) * 0.80 - 3, u + 5), (a + (b - a) * 0.88 - 5, u + H * 0.1 + 2), (a + (b - a) * 0.88 - 5, u + H * 0.33 + 2), (b - 5, u + H * 0.45 + 2), (b - 5, v - 5), (a + 43, v - 5), (a + 33, v + 4), (a + 5, v + 4)])
        X_('EboxCover', x0 - 1.6, x0, out, [inn])
    if st == 'midea':  # защёлки крышки и скоба кабеля снизу (± чертёж)
        Z_('Case', -1.2, 0.6, [R(xb - 12, yb + bd * f, xb - 1, yb + bd * f + 16) for f in (0.13, 0.50)])
        Z_('Gland', -2.0, 0.6, D.rrect(xb - 26, yb1 - 78, xb - 4, yb1 - 46, 9), [D.rrect(xb - 21, yb1 - 73, xb - 9, yb1 - 51, 5)])
        Y_('Gland', yb - 0.8, yb, [R(x0 + 30, H * 0.22, x0 + 38, H * 0.33), R(x0 + 30, H * 0.67, x0 + 38, H * 0.78)])
    if st == 'haier':  # вводы на заднем торце отсека: Ø30 и Ø26 (± чертёж)
        Y_('Gland', yb - 1.0, yb, [D.circ((x0 + 29, 22), 30), D.circ((x0 + 29, 60), 26)], mesh_outers=[ngon((x0 + 29, 22), 15, 20), ngon((x0 + 29, 60), 13, 20)])
    # --- рёбра AUX: штампованные рамки на нижних панелях (± рисунок)
    if st == 'aux':
        def frame(a, b, cc, dd, r, w):
            Z_('Rib', -1.8, 0, D.rrect(a, b, cc, dd, r), [D.rrect(a + w, b + w, cc - w, dd - w, r - w)], frac=0.05)
        a, b = x0 + A * 0.027, x1 - A * 0.027
        ya, yz = yb1 + 10, yf - 40
        frame(a, ya, b, yz, 24, 5)
        hh = (yz - ya - 48 - 24) / 3
        for i in range(3):
            q = ya + 24 + i * (hh + 12)
            frame(a + 26, q, b - 26, q + hh, 16, 5)
    # --- фланец подачи: рамка из листа с отверстиями
    def ring(name, y0, y1, X0, Z0, X1, Z1, ax='Y'):
        f = Y_ if ax == 'Y' else Z_
        f(name, y0, y1, R(X0, Z0, X1, Z1), [R(X0 + T, Z0 + T, X1 - T, Z1 - T)])
    ring('SupFlange', yf, C, sx0, sz, sx1, sz + sh)
    ym = (yf + C) / 2
    n = max(4, round(sw / 175))
    hx = [sx0 + sw * (i + 0.3) / (n - 0.4) for i in range(n)]
    for z in (sz, sz + sh):  # отверстия под саморезы показаны тёмными кружками на листе фланца
        Z_('Gland', z - 0.25 if z == sz else z - T, z + T if z == sz else z + 0.25, [D.circ((q, ym), 5) for q in hx], mesh_outers=[ngon((q, ym), 2.5, 8) for q in hx])
    # --- забор сзади
    rx, rw, rz, rh = s['ret']
    X0, X1 = x0 + rx, x0 + rx + rw
    if s['rf']:
        X1i = min(X1, x1 - T)
        Y_('RearWall', yb, yb + T, R(xb, T, x1 - T, H - T), [R(max(X0, xb) + 9, rz + 7, X1i - 8, rz + rh - 7)])
        ring('RetFlange', 0, yb, X0, rz, X1, rz + rh)
        m = max(4, round(rw / 165))
        qx = [X0 + 24 + i * (rw - 48) / (m - 1) for i in range(m)]
        for z in (rz, rz + rh):
            Z_('RetFlange', z - 0.25 if z == rz else z - T, z + T if z == rz else z + 0.25, [D.circ((q, yb * 0.32), 5) for q in qx], mesh_outers=[ngon((q, yb * 0.32), 2.5, 8) for q in qx])
        Y_('RearClosed', yb, yb + T, R(xb, T, x1 - T, H - T))
        Z_('BotClosed', 0, T, R(xb + 0.6, yb, x1, ys - 0.6))
        if st == 'aux':
            z0, z1 = yb + 26, ys - 26
            Z_('BotClosed', -1.8, 0, D.rrect(xb + 26, z0, x1 - 26, z1, 24), [D.rrect(xb + 31, z0 + 5, x1 - 31, z1 - 5, 19)], frac=0.05)
            Z_('BotClosed', -1.8, 0, D.rrect(xb + 52, z0 + 26, x1 - 52, z1 - 26, 16), [D.rrect(xb + 57, z0 + 31, x1 - 57, z1 - 31, 11)], frac=0.05)
    else:  # Haier: заднего фланца нет, рама с отгибами-трапециями (± чертёж)
        Y_('RearWall', yb, yb + T, R(xb, T, x1 - T, H - T), [R(X0, rz, X1, rz + rh)])
        k = 3 if A < 1000 else 4
        for i in range(k):
            m = X0 + rw * (i + 0.5) / k + (0 if i != 0 else 14)
            for z, q in ((rz, 1), (rz + rh, -1)):
                Y_('RearWall', yb, yb + T, D.poly([(m - 62, z), (m + 62, z), (m + 51, z + 10 * q), (m - 51, z + 10 * q)] if q > 0 else [(m + 62, z), (m - 62, z), (m - 51, z - 10), (m + 51, z - 10)]))
            screws('Y', yb, -1, [(m - 42 * (i % 2), rz + 5), (m + 42 * (i % 2 == 0), rz + rh - 5)])
        screws('Y', yb, -1, [(xb + 5, 8), (xb + 5, H / 2), (x1 - 6, 8), (x1 - 6, H / 2), (0, 7), (X0 + 120, 7), (X1 - 120, 7)])
        # верх: четыре винта и накладка (± чертёж, вид сверху)
        g = lambda v: x1 - v * A / 850
        screws('Z', H, 1, [(g(39), yb + 217), (g(313), yb + 217), (g(466), yb + 217), (g(800), yb + 217)], 5.5)
        Z_('Case', H, H + 1, R(g(778), yb + 54, g(763), yb + 149))
    # --- забор снизу
    if s['bot']:
        k, j = s['bot']
        Y0, Y1 = yb + k, yb + k + j
        X1i = min(X1, x1 - T)
        Z_('BotWall', 0, T, R(xb + 0.6, yb, x1, ys - 0.6), [R(max(X0, xb) + 6, Y0 + 6, X1i - 6, Y1 - 6)])
        Z_('BotFlange', T, 22, R(max(X0, xb) + 4.8, Y0 + 4.8, X1i - 4.8, Y1 - 4.8), [R(max(X0, xb) + 6, Y0 + 6, X1i - 6, Y1 - 6)])
    # --- фильтры: рамка из двух полей, полотно, сетка
    def filt(tag, a0, b0, a1, b1, w0, face, f):
        """Поле фильтра в плоскости (a, b); w0 — наружная грань, face = +1: толщина растёт вдоль оси."""
        net = 'Filt' + tag + 'Net'
        bar = 'Filt' + tag + 'Bar'
        am = (a0 + a1) / 2
        W = lambda p, q: (w0 + min(p * face, q * face), w0 + max(p * face, q * face))
        fields = [(a0 + 14, b0 + 12, am - 7, b1 - 12), (am + 7, b0 + 12, a1 - 14, b1 - 12)]
        lo, hi = W(0, 9)
        f('Filt' + tag, lo, hi, R(a0, b0, a1, b1), [R(*q) for q in fields])
        lo, hi = W(6, 7.5)
        f(net, lo, hi, [R(*q) for q in fields])
        for li, sg in enumerate((1, -1)):
            polys = []
            for (p0, q0, p1, q1) in fields:
                if s['filt'] == 'x':
                    step, t = 44.0, 1.3
                    k0 = p0 - (q1 - q0)
                    while k0 < p1:
                        k0 += step
                        u = [(k0 - t, q0), (k0 + t, q0), (k0 + t + (q1 - q0), q1), (k0 - t + (q1 - q0), q1)]
                        if sg < 0:
                            u = [(p, q0 + q1 - q) for p, q in u][::-1]
                        for lim, key in ((p0, 1), (p1, -1)):
                            v = []
                            for i in range(len(u)):
                                g, h = u[i], u[(i + 1) % len(u)]
                                ig, ih = (g[0] - lim) * key >= 0, (h[0] - lim) * key >= 0
                                if ig:
                                    v.append(g)
                                if ig != ih:
                                    k_ = (lim - g[0]) / (h[0] - g[0])
                                    v.append((lim, g[1] + (h[1] - g[1]) * k_))
                            u = v
                            if len(u) < 3:
                                break
                        v = []
                        for g in u:
                            if not v or math.hypot(g[0] - v[-1][0], g[1] - v[-1][1]) > 0.05:
                                v.append(g)
                        if len(v) > 2 and math.hypot(v[0][0] - v[-1][0], v[0][1] - v[-1][1]) <= 0.05:
                            v.pop()
                        if len(v) >= 3 and abs(D.area2(v)) > 12:
                            polys.append(D.poly(v))
                elif sg > 0:
                    m = int((p1 - p0) / 14)
                    polys += [R(p0 + (i + 0.5) * (p1 - p0) / m - 1.6, q0, p0 + (i + 0.5) * (p1 - p0) / m + 1.6, q1) for i in range(m)]
                else:
                    polys.append(R(p0, (q0 + q1) / 2 - 5, p1, (q0 + q1) / 2 + 5))
            lo, hi = W(5 - li, 6 - li)
            f(bar, lo, hi, polys)
    if s['filt']:
        X1i = min(X1, x1 - T)
        filt('R', X0 + T + 0.5, rz + T + 0.5, X1 - T - 0.5, rz + rh - T - 0.5, 10, 1, Y_)
        k, j = s['bot']
        filt('B', max(X0, xb) + 6.5, yb + k + 6.5, X1i - 6.5, yb + k + j - 6.5, 2, 1, Z_)
    # --- вентиляторы: улитки, крыльчатки, двигатель (Haier — ± чертёж, остальные — условно)
    if st == 'haier':
        fx = [x0 + (548 - 162) * 0.3846 + 411 * i for i in range(2 if A < 1000 else 3)]
        fw, zc_, rr = 211, H * 0.5, H * 0.43
    else:
        nf = 2 if rw < 1150 else 3
        fw = 190
        fx = [X0 + rw * (i + 0.5) / nf - fw / 2 + (0 if nf == 3 else (-1 if i == 0 else 1) * rw * 0.03) for i in range(nf)]
        zc_, rr = H * 0.5, H * 0.40
    yc_ = min(yb + 28 + rr, ys - rr * 0.6)
    arc = [(yc_ + rr * math.cos(a), zc_ + rr * math.sin(a)) for a in [math.radians(90 + i * 15) for i in range(13)]]
    for q in fx:
        X_('Fan', q, q + fw, D.poly([(ys + 5, zc_ + rr), *arc, (ys + 5, zc_ - rr)][::-1]))
        for a, b in ((q - 1.5, q), (q + fw, q + fw + 1.5)):
            X_('Wheel', a, b, D.circ((yc_, zc_), rr * 1.35), mesh_outers=[ngon((yc_, zc_), rr * 0.675, 20)])
    for i in range(len(fx) - 1 if len(fx) == 2 else 1):
        a, b = fx[i] + fw, fx[i + 1]
        m = (a + b) / 2
        X_('Motor', m - 45.5, m + 45.5, D.rrect(yc_ - 48, zc_ - 48, yc_ + 48, zc_ + 48, 12), frac=0.05)
    for i in range(len(fx) - 1):
        turn('Motor', yc_, zc_, [(0, fx[i] + fw), (6, fx[i] + fw), (6, fx[i + 1]), (0, fx[i + 1])], 10)
    # --- проушины подвеса
    L, Mh, hr = s['hang']
    px = (L - A) / 2
    for sg in (-1, 1):
        for i, yh in enumerate((yb + hr, yb + hr + Mh)):
            o = lambda u, v: (sg * (A / 2 + u), yh + v)
            hs = s['hstyle']
            if hs == 'c':  # Midea: 40 × 69, паз 16 × 41, проход 12 к наружному краю (± чертёж)
                pr, hl, sr, sl, g = px + 19.5, 34.5, 8, 20.5, 6
            elif hs == 'a':  # AUX: 38 × 67 со срезанными углами (± рисунок)
                pr, hl, sr, sl, g = px + 19.5, 33.5, 6.5, 17, 6
            else:  # Haier: 46 × 35, паз 11 от наружного края до оси шпильки (± чертёж)
                pr, hl, sr, sl, g = px + 25, 17.5, 5.5, 0, 5.5
            N = 6
            if hs == 'u':
                pts = [(0, -hl), (pr, -hl), (pr, -g), (px, -g)] + [(px - sr * math.sin(math.pi * k / N), -sr * math.cos(math.pi * k / N)) for k in range(1, N)] + [(px, g), (pr, g), (pr, hl), (0, hl)]
            else:
                ch = 9 if hs == 'a' else 0
                pts = [(0, -hl), (pr - ch, -hl)] + ([(pr, -hl + ch)] if ch else []) + [(pr, -g), (px + sr, -g), (px + sr, -sl + sr)]
                pts += [(px + sr * math.cos(math.pi * k / N), -sl + sr - sr * math.sin(math.pi * k / N)) for k in range(1, N)]
                pts += [(px - sr, -sl + sr), (px - sr, sl - sr)] + [(px - sr * math.cos(math.pi * k / N), sl - sr + sr * math.sin(math.pi * k / N)) for k in range(1, N)]
                pts += [(px + sr, sl - sr), (px + sr, g), (pr, g)] + ([(pr, hl - ch)] if ch else []) + [(pr - ch, hl), (0, hl)]
            P2 = [o(u, v) for u, v in pts]
            Z_('Hanger', H - 3, H - 1, D.poly(P2 if sg > 0 else P2[::-1]))
            # отгибы: вниз по наружному краю и полка на стенке
            lip = 5
            for v0, v1 in ((-hl + (9 if hs == 'a' else 0), -g), (g, hl - (9 if hs == 'a' else 0))):
                a, b = sorted((sg * (A / 2 + pr - 2), sg * (A / 2 + pr)))
                X_('Hanger', a, b, R(yh + v0, H - 3 - lip, yh + v1, H - 3))
            a, b = sorted((sg * (A / 2), sg * (A / 2 + 2)))
            leg = 44 if hs != 'u' else 42
            X_('Hanger', a, b, D.rrect(yh - hl, H - 3 - leg, yh + hl, H - 3, 4), frac=0.06)
            screws('X', sg * (A / 2 + 2), sg, [(yh - hl + 9, H - leg + 8), (yh + hl - 9, H - leg + 8)])
    # --- трубы
    e = fit_end(s)
    ly, lz, ld = yf - s['liq'][0], s['liq'][1], s['liq'][2]
    gy, gz_, gd = yf - s['gas'][0], s['gas'][1], s['gas'][2]
    if st == 'aux':
        X_('Plate', x0 - 1.4, x0, D.rrect(min(ly, gy) - 26, 34, max(ly, gy) + 20, H * 0.70, 4), frac=0.06)
    else:
        # Midea — от крышки насоса до штуцеров (± чертёж 18K: 77…215 мм от подачи, 54…191 по высоте)
        a = yf - s['pump'][0] + 64 if st == 'midea' else gy - 12
        X_('Plate', x0 - 1.6, x0, D.rrect(min(a, gy - 22), 54 if st == 'midea' else 40, max(ly, gy) + 13, min(gz_ + 43, H - 16), 4), frac=0.06)
    for nm, y, z, dd, end in (('Liq', ly, lz, ld, e['liq']), ('Gas', gy, gz_, gd, e['gas'])):
        r = dd / 2
        # трубка, тело штуцера, резьба, конус 45°
        k = end
        turn(nm, y, z, [(0, x0 - 0.5), (r + 5, x0 - 0.5), (r + 5, x0 - 5), (r, x0 - 5), (r, x0 - k + 24), (r + 2.4, x0 - k + 24), (r + 2.4, x0 - k + 4), (r * 0.75, x0 - k), (r * 0.6, x0 - k), (r * 0.6, x0 - k + 6), (0, x0 - k + 6)], 20)
        X_('Nut', x0 - k + 13, x0 - k + 24, ngon((y, z), (dd + 9) / math.sqrt(3), 6))
        for q in range(3):
            turn(nm, y, z, [(r + 2.2, x0 - k + 5.6 + q * 2.4), (r + 3.1, x0 - k + 6.4 + q * 2.4), (r + 2.2, x0 - k + 7.2 + q * 2.4)][::-1], 20)
    # --- дренаж с двух сторон: прокладка-подкова и патрубок Ø25
    dy, dz, dd = yf - s['drain'][0], s['drain'][1], s['drain'][2]
    for sg in (-1, 1):
        xs = sg * A / 2
        U = D.Path()
        r = 20
        z0 = 2
        U.line((dy - r, z0), (dy + r, z0)).line((dy + r, z0), (dy + r, dz)).arc_c((dy, dz), (dy + r, dz), (dy - r, dz)).line((dy - r, dz), (dy - r, z0))
        a, b = sorted((xs + sg * 0.8, xs + sg * 5))
        X_('Gland', a, b, U, frac=0.05)
        q = lambda v: xs + sg * v
        turn('Drain', dy, dz, [(9.8, q(5)), (dd / 2, q(5)), (dd / 2, q(34)), (9.8, q(34))] if sg > 0 else [(9.8, q(34)), (dd / 2, q(34)), (dd / 2, q(5)), (9.8, q(5))], 24)
        turn('Wheel', dy, dz, [(0, q(5)), (9.8, q(5)), (9.8, q(12)), (0, q(12))], 20)
    # --- насос: пластина, крышка осмотра, патрубок
    py, pz, pd = yf - s['pump'][0], s['pump'][1], s['pump'][2]
    if s['cap']:
        cy_, cz_ = yf - s['cap'][0], s['cap'][1]
        lo, hi = min(py, cy_) - (55 if st == 'midea' else 34), max(py, cy_) + (55 if st == 'midea' else 34)
        lo = max(lo, yb1 + 4)
        zl, zh = (min(cz_ - 34, 58), min(pz + 32, H - 5)) if st == 'midea' else (H * 0.23, H * 0.87)
        X_('PumpCap', x0 - 1.4, x0, D.rrect(lo, zl, hi, zh, 6), frac=0.06)
        screws('X', x0 - 1.4, -1, [(lo + 8, zl + 8), (hi - 8, zl + 8), (lo + 8, zh - 8), (hi - 8, zh - 8)], 3.2)
        rc = 27 if st == 'midea' else 24
        turn('Ebox', cy_, cz_, [(0, x0 - 1.4), (rc, x0 - 1.4), (rc, x0 - 4.5), (rc - 3, x0 - 6), (0, x0 - 6)], 28)
        X_('Ebox', x0 - 9, x0 - 6, R(cy_ - rc + 8, cz_ - 2.5, cy_ + rc - 8, cz_ + 2.5))
        if st == 'midea':
            X_('Ebox', x0 - 2.6, x0 - 1.4, D.rrect(py - 24, pz - 24, py + 24, min(pz + 24, H - 6), 3), frac=0.06)
        else:  # AUX: круглый фланец насоса и два ввода Ø39 (± рисунок)
            turn('Ebox', py, pz, [(0, x0 - 1.4), (32, x0 - 1.4), (32, x0 - 3), (0, x0 - 3)], 28)
            X_('Rib', x0 - 2.0, x0 - 1.4, [D.circ((q, H * 0.385), 38) for q in (py, cy_)], mesh_outers=[ngon((q, H * 0.385), 19, 24) for q in (py, cy_)])
    turn('Wheel', py, pz, [(0, x0 - 1.4), (pd / 2, x0 - 1.4), (pd / 2, x0 - 3.4), (0, x0 - 3.4)], 20)
    turn('Pump', py, pz, [(9.8, x0 - 46), (pd / 2, x0 - 46), (pd / 2, x0 - 1.6), (9.8, x0 - 1.6)], 24)
    # --- приток Ø125: заглушка заподлицо или патрубок (вылет 40 — условно), шесть отверстий на Ø160 (руководство, стр. 14)
    if fr:
        fy, fz, fd = yb + fr[0], fr[1], fr[2]
        turn('FreshCap', fy, fz, [(0, x1 - T), (fd / 2 - 0.6, x1 - T), (fd / 2 - 0.6, x1), (0, x1)], 36)
        turn('FreshRing', fy, fz, [(fd / 2 - 1.2, x1), (fd / 2, x1), (fd / 2, x1 + 40), (fd / 2 - 1.2, x1 + 40)], 36)
        zok = [(fy + 80 * math.cos(math.radians(a)), fz + 80 * math.sin(math.radians(a))) for a in range(30, 390, 60)]
        screws('X', x1, 1, [p for p in zok if 6 < p[1] < H - 6], 2.5, 0.8)
    if cad:
        base = os.path.join(work, s['id'] + ('-zabor-snizu' if variant == 'bottom' else '-zabor-szadi' if s['bot'] else ''))
        d.cmd.file.save_as(path=base + '.sc')
        d.cmd.file.export(path=base + '.step', format='step')
        return base
    return M


def dump(o, ind=0):
    """JSON в стиле репозитория: короткие массивы и объекты — в строку."""
    t = json.dumps(o, ensure_ascii=False)
    if len(t) + ind <= 150 and not (isinstance(o, dict) and ind == 0):
        return t
    pad = ' ' * (ind + 2)
    if isinstance(o, dict):
        return '{\n' + ',\n'.join(pad + json.dumps(k, ensure_ascii=False) + ': ' + dump(v, ind + 2) for k, v in o.items()) + '\n' + ' ' * ind + '}'
    if isinstance(o, list):
        return '[\n' + ',\n'.join(pad + dump(v, ind + 2) for v in o) + '\n' + ' ' * ind + ']'
    return t


def main():
    bad = 0
    for s in SPECS:
        if ONLY and s['id'] not in ONLY:
            continue
        e = check_sums(s)
        if e:
            print(s['id'], 'НЕ СХОДИТСЯ:', '; '.join(e))
            bad += 1
        out = os.path.join(DST, s['id'])
        jp = os.path.join(out, 'model.json')
        if CHECK:
            J = json.load(open(jp))
            K = json.loads(json.dumps(model_json(s, list(J['materials']))))
            if J != K:
                print(s['id'], 'model.json расходится с tools/sc-acduct.py')
                bad += 1
            continue
        os.makedirs(out, exist_ok=True)
        os.makedirs(WORK, exist_ok=True)
        M = build(s, 'all', WORK)
        raw = os.path.join(WORK, s['id'] + '.obj')
        M.write(raw, '# Kontur: tools/sc-acduct.py')
        mats = [m for m in MATS if m in M.bodies]
        subprocess.check_call(['node', os.path.join(HERE, 'sc-obj.js'), raw, out] + [a for m in mats for a in ('--color', m + '=' + MATS[m][1])], stdout=subprocess.DEVNULL)
        with open(os.path.join(out, 'model.obj'), 'rb') as f, open(os.path.join(out, 'model.obj.gz'), 'wb') as g:
            g.write(gzip.compress(f.read(), 9, mtime=0))
        os.remove(os.path.join(out, 'model.obj'))
        open(jp, 'w').write(dump(model_json(s, mats)) + '\n')
        nt = {m: len(M.bodies[m][1]) for m in mats}
        print(s['id'], sum(nt.values()), 'треугольников;', 'условно:', '; '.join(s['cond']))
        if not MESH:
            for v in ['rear'] + (['bottom'] if s['bot'] else []):
                b = build(s, v, WORK)
                print('  ', b + '.step', os.path.getsize(b + '.step') // 1024, 'КБ')
                if v == 'rear':
                    with open(b + '.sc', 'rb') as f, open(os.path.join(out, 'source.sc'), 'wb') as g:
                        g.write(f.read())
    sys.exit(1 if bad else 0)


main()
