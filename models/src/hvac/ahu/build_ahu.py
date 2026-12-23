#!/usr/bin/env python3
"""Вентиляционные установки с рекуператором: Midea HRV-D (C), Gree FHBQGL-D, Breezart 500 Lux RP SB, Komfovent Domekt R 400 F / R 700 F (hv1).

Числа — таблицы ниже: [Ч] — размер чертежа / таблицы производителя; ± — снято с вектора DWG / PDF или растра; «условно» — нет на чертеже
(перечень — MISSING-ahu.md). Оси модели: x вдоль машины, улица слева (−x); y вверх на виде сверху; z вверх, z = 0 — низ корпуса; начало — середина
корпуса без электроотсека. Исполнение: Midea, Gree — единственное; Breezart — левое (L); Komfovent — R1. Зеркальное исполнение строит программа.

Запуск: python3 -B models/src/hvac/ahu/build_ahu.py [--out <папка STEP>] [id …]
Пишет: <id>/source.sc, model.obj.gz, model.mtl (tools/sc-obj.js), model.json (с проверкой габаритов) и STEP."""
import gzip, json, math, os, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from ahlib import A, D, rect, rrect, poly, circ  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
WORK = os.environ.get('SC_WORK', '/tmp/ahu-sc')
R = lambda v: round(v, 1)

# ------------------------------------------------------------------ Midea HRV-D (C): DWG «Dimensiones-HRV-D-C», М 1:1
S3 = dict(d=150, do=144, prof=[(128, 0), (128, 2.6), (111.9, 2.6), (90.9, 27), (82, 27), (82, 41.4), (72, 64.4), (72, 94)], rs=118, as_=0, zl=0)
S4 = dict(d=200, do=198, prof=[(135, 0), (135, 1.5), (123.8, 1.5), (107.3, 36), (103, 36), (103, 53.2), (99, 74.2), (99, 97.5)], rs=130, as_=0)
S5 = dict(d=250, do=244, prof=[(141, 0), (141, 1.5), (129, 1.5), (129, 22), (122, 59), (122, 86.5)], rs=135.5, as_=30)
MIDEA = {
    # L — корпус, HL — подвесы вдоль, W — корпус поперёк (план), door — вылет дверцы, all — ширина с электроотсеком, w2 — между осями, hl / hr — от задней грани слева / справа
    200: dict(L=1007, HL=1054, W=641, HW=588, H=272, zh=246, zo=136, w2=356, hl=142, hr=142, all=784, door=(243, 763), dt=19, eb=(774, 1002), sp=S3, es=((30, 219, 419, 608),) * 2, q=200, fla=.64),
    300: dict(L=1007, HL=1055, W=756, HW=701, H=272, zh=244, zo=136, w2=431, hl=163, hr=163, all=898, door=(245, 763), dt=19, eb=(775, 1003), sp=S3, es=((30, 238, 515, 723),) * 2, q=300, fla=.84),
    400: dict(L=1081, HL=1129, W=1046, HW=991, H=272, zh=244, zo=136, w2=595, hl=203, hr=248, all=1189, door=(282, 800), dt=19, eb=(830, 1058), sp=S4, es=((50, 310.5, 521.5, 732.5, 993),) * 2, q=400, fla=.97),
    500: dict(L=1138, HL=1071, W=949, HW=1005, H=390, zh=216, zo=195, w2=465, hl=227, hr=257, all=1090, door=(365.5, 778.5), dt=15, eb=(814, 1042), sp=S5, es=((61, 366, 582, 887), (61, 336, 612, 887)), q=500, qmax=650, pa=65, kg=62, fla=1.2),
    800: dict(L=1138, HL=1071, W=1129, HW=1185, H=390, zh=216, zo=195, w2=616, hl=229, hr=285, all=1270, door=(365.5, 778.5), dt=15, eb=(822, 1050), sp=S5, es=((61, 366, 762, 1067), (61, 396, 732, 1067)), q=800, qmax=1100, pa=100, kg=77, fla=2.4),
    1000: dict(L=1138, HL=1071, W=1375, HW=1431, H=390, zh=216, zo=195, w2=764, hl=230, hr=384, all=1510, door=(365.5, 778.5), dt=15, eb=(828.5, 1056.5), sp=S5, es=((61, 366, 708, 1008, 1313), (61, 396, 708, 978, 1313)), q=1000, qmax=1400, pa=110, kg=85, fla=2.9),
}


def body(a, L, W, H, f, t=1.0, bottom=True):
    """Листовой корпус: стенки, крышка и дно с отбортовкой f, загиб боковых листов на торцы."""
    a.box('Korpus', -L / 2 + t, -W / 2 + t, f if bottom else 0, L / 2 - t, W / 2 - t, H - f)
    a.box('Kryshka', -L / 2, -W / 2, H - f, L / 2, W / 2, H)
    if bottom:
        a.box('Dno', -L / 2, -W / 2, 0, L / 2, W / 2, f)
    for sx in (-1, 1):
        for sy in (-1, 1):
            a.box('Otbort', sx * (L / 2 - t - .3), sy * (W / 2 - t), f, sx * (L / 2 - t + .6), sy * (W / 2 - t - f), H - f)


def slot_plate(w, dep, open_w, sw, sl, sc, along):
    """Проушина с Т-образным пазом (u — вдоль кромки, v — наружу от корпуса): ширина w, вылет dep, вход open_w от наружной кромки, паз sl×sw с центром на sc."""
    r = sw / 2
    P = D.Path()
    o = open_w / 2
    lo = sl / 2 if along else sw / 2       # полуразмах паза вдоль u
    if along:                               # паз вдоль u (скругления по концам)
        P.line((-w / 2, 0), (w / 2, 0)).line((w / 2, 0), (w / 2, dep)).line((w / 2, dep), (o, dep)).line((o, dep), (o, sc + r))
        P.line((o, sc + r), (lo - r, sc + r)).arc_c((lo - r, sc), (lo - r, sc + r), (lo - r, sc - r), False)
        P.line((lo - r, sc - r), (-lo + r, sc - r)).arc_c((-lo + r, sc), (-lo + r, sc - r), (-lo + r, sc + r), False)
        P.line((-lo + r, sc + r), (-o, sc + r)).line((-o, sc + r), (-o, dep)).line((-o, dep), (-w / 2, dep)).line((-w / 2, dep), (-w / 2, 0))
    return P


def lug_path(P, f):
    """Перенос контура (u, v) → плоскость +Z: f((u, v)) → (x, y); обход восстанавливается сеткой."""
    return P


def midea(n):
    m = MIDEA[n]
    L, W, H, sp = m['L'], m['W'], m['H'], m['sp']
    small = n <= 400
    a = A(WORK)
    f = 13 if small else 15
    body(a, L, W, H, f)
    X = lambda x: x - L / 2                      # x от левого торца корпуса
    Y = lambda r: W / 2 - r                      # y от задней грани
    # дверца рекуператора и фильтров: прокладка, лист, четыре поворотных замка (DWG ±)
    x0, x1 = X(m['door'][0]), X(m['door'][1])
    yd = -W / 2 - m['dt']
    a.box('Uplotnenie', x0 + 4, -W / 2 - 3, 4, x1 - 4, -W / 2 + 1, H - 4)
    a.box('Dverca', x0, yd, 1, x1, -W / 2 - 3, H - 1)
    zk = (12, H - 12) if small else (26, H - 26)
    for x in (x0 + (31 if small else 22), x1 - (31 if small else 22)):
        for z in zk:
            a.cyl('Zamki', 'Y', (x, yd, z), 14, -4, 0, 16)
            a.box('Shlic', x - 5, yd - 4.6, z - .9, x + 5, yd - 3.9, z + .9)
    # электроотсек: короб, съёмная крышка с отбортовкой 12, два кабельных ввода на торце к улице (ввод: рисунок руководства ±5)
    e0, e1 = X(m['eb'][0]), X(m['eb'][1])
    ye = -(m['all'] - W / 2)
    z0, z1 = (0, H - 1) if small else (68, 340)
    a.box('Elektrootsek', e0 + 1, ye + 8, z0 + 1, e1 - 1, -W / 2 + 1, z1 - 1)
    a.box('Kryshka_el', e0, ye, z0, e1, ye + 12, z1)
    if not small:                               # бортик крепления отсека к корпусу (DWG: полосы до −13,5)
        a.box('Elektrootsek', e0 - 1, -W / 2 - 13.5, z0 - 1, e1 + 1, -W / 2 + 1, z1 + 1)
    zp = (85, 45) if small else (144, 102)
    yv = ye + 40
    for z in zp:
        a.turn('Vvod', 'X', (e0 + 1, yv, z), [(0, 0), (15, 0), (15, -5), (11, -9), (8, -9), (8, -2), (0, -2)][::-1], 20)
    for x in (e0 + 14, e1 - 14):
        a.screw('Y', (x, ye, z0 + 16), -1, 6)
    # патрубки
    ax = {'eha': (-1, Y(m['hl'])), 'oda': (-1, Y(m['hl'] + m['w2'])), 'eta': (1, Y(m['hr'])), 'sup': (1, Y(m['hr'] + m['w2']))}
    for r, (sg, y) in ax.items():
        a.tube('Patrubki', sg, sg * L / 2, y, m['zo'], sp['prof'], 1.5)
        for k in range(6):
            t = math.radians(sp['as_'] + 60 * k)
            a.screw('X', (sg * (L / 2 + sp['prof'][1][1]), y + sp['rs'] * math.cos(t), m['zo'] + sp['rs'] * math.sin(t)), sg)
    # проушины подвеса
    ho = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            hx, hy = sx * m['HL'] / 2, sy * m['HW'] / 2
            ho.append([R(hx), R(hy), m['zh']])
            t = 3
            if small:                           # на торце: полка 52 × 44, отгиб вниз 15 с разрезом, щека-косынка 52 → 10 высотой 45 (DWG ±)
                xf = sx * (L / 2 - 1)
                yc = sy * (W / 2 - 1 - 26)       # середина полки 52
                sl = slot_plate(52, 45, 13, 12, 29, abs(hx) - L / 2 + 1, True)
                P = D.Path()
                pts = [(yc + u, xf + sx * v) for u, v in ring(sl)]
                a.prism('Proushiny', '+Z', m['zh'] - t, t, poly([(q[1], q[0]) for q in pts]))
                for s in (-1, 1):
                    a.box('Proushiny', xf + sx * 42, yc + s * 6.5, m['zh'] - 15, xf + sx * 45, yc + s * 26, m['zh'] - 1)
                a.prism('Proushiny', '+X', min(xf, xf + sx * t), t, poly([(yc - 26, m['zh'] - 1), (yc - 26, m['zh'] - 18), (yc - 5, m['zh'] - 45), (yc + 5, m['zh'] - 45), (yc + 26, m['zh'] - 18), (yc + 26, m['zh'] - 1)]))
                for u, z in ((-19, 18), (19, 18), (0, 38)):
                    a.screw('X', (xf + sx * t, yc + u, m['zh'] - z), sx)
            else:                               # на боковой стенке: полка 52 × 48,5, отгиб вниз 18, щека 46 (DWG ±)
                yf = sy * (W / 2 - 1)
                sl = slot_plate(52, 49.5, 13, 13, 30, abs(hy) - W / 2 + 1, True)
                a.prism('Proushiny', '+Z', m['zh'] - t, t, poly([(hx + u, yf + sy * v) for u, v in ring(sl)]))
                for s in (-1, 1):
                    a.box('Proushiny', hx + s * 6.5, yf + sy * 46.5, m['zh'] - 18, hx + s * 26, yf + sy * 49.5, m['zh'] - 1)
                a.box('Proushiny', hx - 26, yf, m['zh'] - 46, hx + 26, yf + sy * t, m['zh'] - 1)
                for u in (-19, 19):
                    a.screw('Y', (hx + u, yf + sy * t, m['zh'] - 27), sy)
    # саморезы отбортовок (DWG ±)
    fx = (39.5, 234) if small else (51.5, 346.5, 791.5, 1086.5)
    zz = (9, 263) if small else (10, 382)
    for i, z in enumerate(zz):
        for x in fx:
            a.screw('Y', (X(x), -W / 2, z), -1)
        for x in (fx + tuple(L - v for v in fx) if small else fx):
            a.screw('Y', (X(x), W / 2, z), 1)
        for r in m['es'][i]:
            for sx in (-1, 1):
                a.screw('X', (sx * L / 2, Y(r), z), sx)
    end = sp['prof'][-1][1]
    meta = dict(L=L, W=W, H=H, d=sp['d'], do=sp['do'],
                sp={r: [R(sg * (L / 2 + end)), R(y), m['zo'], sg] for r, (sg, y) in ax.items()},
                hang=ho, bolt='М10', box=[[R(x0), R(yd), R(x1), R(-W / 2)], [R(e0), R(ye), R(e1), R(-W / 2)]],
                pwr=[R(e0 - 8), R(yv), zp[0], -1, 0, 0], ctl=[R(e0 - 8), R(yv), zp[1], -1, 0, 0],
                hatch=[-225, R(-W / 2 - 850), 225, R(-W / 2 - 400)], zone=[R(-L / 2), R(-W / 2 - 1000), R(L / 2), R(-W / 2)], side='сбоку, со стороны электроотсека')
    mats = {'Korpus': ('Корпус, оцинкованный лист', '#c3c8cc'), 'Kryshka': ('Крышка корпуса', '#cdd1d5'), 'Dno': ('Дно корпуса', '#cdd1d5'), 'Otbort': ('Отбортовка корпуса', '#c8ccd0'),
            'Uplotnenie': ('Уплотнение дверцы', '#2b2e32'), 'Dverca': ('Дверца рекуператора и фильтров', '#d6dadd'), 'Zamki': ('Замок дверцы', '#6f767d'), 'Shlic': ('Замок дверцы', '#2b2e32'),
            'Elektrootsek': ('Электроотсек', '#b4babf'), 'Kryshka_el': ('Крышка электроотсека', '#d9dde0'), 'Vvod': ('Кабельный ввод', '#26292d'), 'Patrubki': ('Патрубок воздуховода', '#aeb5bb'),
            'Polost': ('Внутренняя полость', '#3a3f45'), 'Proushiny': ('Проушина подвеса', '#8f979e'), 'Samorezy': ('Саморез', '#7b838a')}
    src = 'DWG «Dimensiones-HRV-D-C» (midea.es, М 1:1), руководство MD23IU-060A-EN стр. 14–16, 21, 23–26'
    return a, meta, mats, dict(id='midea-hrv-d%d' % n, brand='Midea', series='HRV-D (C)', art='HRV-D%d(C)' % n, name='Midea HRV-D%d(C), приточно-вытяжная установка с рекуператором' % n, source=src)


def ring(P):
    return P.pts(0.02)


# ------------------------------------------------------------------ Gree FHBQGL-D: сервисное руководство GC201908-I, табл. 3, 11, 12, рис. 7–9
GREE = {
    # B, E, C, D, H, F, G, I, K, Lw, M — буквы таблицы 11; xl — ширина левой панели; ft / gt — ось верхнего ряда от стороны, противоположной защёлкам (± по рисунку)
    '1.5': dict(A=1326, B=1160, E=700, C=220, D=1000, H=740, F=318, G=311, I=636, K=470, Lw=216, M=388, J=150, xl=261, ft=126, gt=129, mc=260, q=150, kg=50, w=50, cl=(75, 211), gl=(77, 115)),
    '2.5': dict(A=1326, B=1160, E=700, C=220, D=1000, H=740, F=318, G=311, I=636, K=470, Lw=216, M=388, J=150, xl=261, ft=126, gt=129, mc=260, q=250, kg=50, w=105, cl=(75, 211), gl=(77, 115)),
    '3.5': dict(A=1366, B=1200, E=785, C=240, D=897, H=825, F=424, G=377, I=650, K=555, Lw=277, M=343, J=150, xl=275, ft=150, gt=153, mc=315, q=350, kg=60, w=150, cl=(104, 190), gl=(56, 92)),
    '5': dict(A=1584, B=1385, E=785, C=240, D=1203, H=825, F=383, G=366, I=653, K=555, Lw=248, M=375, J=185, xl=331, ft=150, gt=153, mc=450, q=500, kg=71.5, w=300, cl=(93, 207), gl=(56, 92)),
}


def gree(n):
    m = GREE[n]
    B, E, C, K = m['B'], m['E'], m['C'], m['K']
    fig3 = n in ('1.5', '2.5')
    a = A(WORK)
    X = lambda x: x - B / 2
    Y = lambda r: -E / 2 + r                     # от стороны, противоположной защёлкам (на виде снизу — верх рисунка)
    t = 1.5
    # корпус-короб и три нижних листа, на 1 мм шире корпуса
    a.box('Korpus', X(1), Y(1), t, X(B - 1), Y(E - 1), C - 12)
    a.box('Kryshka', X(0), Y(0), C - 12, X(B), Y(E), C)
    xm0, xm1 = m['xl'], m['xl'] + m['I']
    hy = E - K                                   # линия петель
    for x0, x1 in ((0, xm0 - 1), (xm1 + 1, B)):
        a.box('Paneli', X(x0), Y(0), 0, X(x1), Y(E), t)
        a.box('Paneli', X(x0), Y(0), 0, X(x1), Y(1), 14)
        a.box('Paneli', X(x0), Y(E - 1), 0, X(x1), Y(E), 14)
    a.box('Paneli', X(xm0 + 1), Y(0), 0, X(xm1 - 1), Y(hy - 21), t)
    edge = m['I'] - m['Lw'] - m['M']
    a.box('Paneli', X(xm0 + 1), Y(hy - 20), .2, X(xm0 + edge - 1), Y(E), t)
    a.box('Uplotnenie', X(xm0 + 1), Y(hy - 21), 1, X(xm1 - 1), Y(E - 1), t + .5)
    d1, d2 = xm0 + edge, xm0 + edge + m['Lw']
    for x0, x1, nm in ((d1, d2 - 1, 'Dverca_1'), (d2 + 1, xm1 - 1, 'Dverca_2')):
        a.box(nm, X(x0), Y(hy), 0, X(x1), Y(E), t)
        a.box(nm, X(x0), Y(E - .5), 0, X(x1), Y(E + 1.5), 19)      # загиб дверцы на боковую стенку (рис. 1: 2,8 ед = 19)
    hinges = ((d1 + 57, d1 + 181) if fig3 else (d1 + 53, d1 + 194, d2 + 80, d2 + 298 if m['M'] > 350 else d2 + 266))
    for x in hinges:
        a.box('Petli', X(x - 32), Y(hy - 17), -2.5, X(x - 1), Y(hy - 1), 1)
        a.box('Petli', X(x + 1), Y(hy - 19), -4, X(x + 30), Y(hy + 1), 1)
    if fig3:                                     # широкая панель у D1.5 / D2.5 на винтах
        for x in (d2 + 13, d2 + 235, d2 + 365):
            a.screw('Z', (X(x), Y(hy - 12), .2), -1, 7, 3)
    # защёлки
    xc = (d1 + m['cl'][0], d2 + m['cl'][1])
    for x in xc:
        y = E + 1.5
        a.box('Zashchelki', X(x - 32), Y(y - 1), 2, X(x + 32), Y(y + 10), 70)
        for s in (-1, 1):
            a.box('Zashchelki', X(x + s * 18 - 11), Y(y + 8), 6, X(x + s * 18 + 11), Y(y + 15), 52)
            a.box('Zashchelki', X(x + s * 18 - 17.2), Y(y - 1), 70, X(x + s * 18 + 17.2), Y(y + 54.5), 115)
        a.box('Zashchelki', X(x - 34), Y(y - 1), 78, X(x + 34), Y(y + 51), 108)
        for s in (-1, 1):
            a.screw('Y', (X(x + s * 19), Y(y + 15), 14), 1, 9, 3)
    # кабельные вводы
    xg = [xc[1] + g for g in m['gl']]
    for x in xg:
        a.turn('Vvod', 'Y', (X(x), Y(E), 37), [(0, 0), (14, 0), (14, 5), (11, 10), (8, 10), (8, 3), (0, 3)], 20)
    # патрубки: фланец-пластина, воронка, труба
    r = m['J'] / 2
    ext = (m['A'] - B) / 2
    fw, fh = (236, C - 4) if fig3 else (266, C - 4)
    if n == '3.5':
        fw = 236
    c0, c1 = (6, ext - 39) if m['J'] == 150 else (6, ext - 47.7)
    ax = {'eha': (-1, Y(m['ft'])), 'oda': (-1, Y(m['ft'] + m['F'])), 'eta': (1, Y(m['gt'])), 'sup': (1, Y(m['gt'] + m['G']))}
    for k, (sg, y) in ax.items():
        xf = sg * B / 2
        a.prism('Patrubki', '+X', min(xf, xf + sg * 6), 6, rrect(y - fw / 2, C / 2 - fh / 2, y + fw / 2, C / 2 + fh / 2, 14))
        a.loft('Patrubki', sg, xf, y, C / 2, fw - 14, fh - 10, 60, r + 4, c0, c1, 3)
        a.tube('Patrubki', sg, xf, y, C / 2, [(r + 4, c1 - 6), (r + 4, c1), (r + .5, c1), (r, ext)], 3)
        # тёмное дно — у входа в воронку
        a.cyl('Polost', 'X', (xf + sg * (c1 - 5.5), y, C / 2), 2 * r + 1, min(0, sg * .5), max(0, sg * .5), 32)
        for u in (-1, 1):
            for v in (-1, 1):
                a.screw('X', (xf + sg * 6, y + u * (fw / 2 - 9), C / 2 + v * (fh / 2 - 9)), sg, 7)
    # подвесы: уголок 78 (81) × 41, щека 38, паз 30 × 9 с входом 12; центр паза — 20 от корпуса
    ho = []
    w = 81 if fig3 else 78
    for sx in (-1, 1):
        for sy in (-1, 1):
            hx, hyy = sx * m['D'] / 2, sy * m['H'] / 2
            ho.append([hx, hyy, C])
            sl = slot_plate(w, 42, 12, 11, 30, 21, True)
            yf = sy * (E / 2 - 1)
            a.prism('Proushiny', '+Z', C - 4, 3, poly([(hx + u, yf + sy * v) for u, v in ring(sl)]))
            a.box('Proushiny', hx - w / 2, yf, C - 38, hx + w / 2, yf + sy * 4, C - 1)
            for u in (-20, 20):
                a.screw('Y', (hx + u, yf + sy * 4, C - 25), sy, 14, 6)
    # саморезы панелей
    q = 9
    xs = [18, xm0 * .57, xm0 - 12, xm1 + 17, xm1 + 17 + (B - xm1) * .43, B - 17]
    for x in xs:
        for y in (q, E - q):
            a.screw('Z', (X(x), Y(y), 0), -1, 6)
    for k in range(4):
        a.screw('Z', (X(xm0 + 19 + k * (m['I'] - 52) / 3), Y(q), 0), -1, 6)
    for x in (xm0 + 46, xm1 - 46):
        a.screw('Z', (X(x), Y(hy - 34), 0), -1, 6)
    for x in [B * k / 8 for k in range(1, 8)]:
        for sy in (-1, 1):
            if all(abs(X(x) - h[0]) > 60 for h in ho):
                a.screw('Y', (X(x), sy * E / 2, C - 6), sy, 6)
    meta = dict(L=B, W=E, H=C, d=m['J'], do=m['J'], sp={k: [R(sg * (B / 2 + ext)), R(y), C / 2, sg] for k, (sg, y) in ax.items()},
                hang=ho, bolt='М10', box=[], pwr=[R(X(xg[0])), R(Y(E + 10)), 37, 0, 1, 0], ctl=[R(X(xg[1])), R(Y(E + 10)), 37, 0, 1, 0],
                hatch=[R(B / 2 - m['mc'] - 600), R(E / 2 + 80 - 600), R(B / 2 - m['mc']), R(E / 2 + 80)], side='снизу, люк в потолке 600×600')
    dk = '#4b4d48' if fig3 else '#2f3133'
    lt = '#565852' if fig3 else '#393b3d'
    mats = {'Korpus': ('Корпус', dk), 'Kryshka': ('Крышка корпуса', dk), 'Paneli': ('Нижняя панель', lt), 'Uplotnenie': ('Уплотнение дверцы', '#141516'),
            'Dverca_1': ('Дверца фильтров', lt), 'Dverca_2': ('Дверца рекуператора', lt), 'Petli': ('Петля дверцы', '#1f2123'), 'Zashchelki': ('Защёлка дверцы', '#1b1d1f'),
            'Vvod': ('Кабельный ввод', '#101112'), 'Patrubki': ('Патрубок воздуховода', '#222426'), 'Polost': ('Внутренняя полость', '#0f1011'), 'Proushiny': ('Проушина подвеса', '#8f979e'),
            'Samorezy': ('Саморез', '#9aa1a8')}
    return a, meta, mats, dict(id='gree-fhbqgl-d%s' % n.replace('.', '_'), brand='Gree', series='FHBQGL-D', art='FHBQGL-D%sDA-T' % n,
                               name='Gree FHBQGL-D%sDA-T, приточно-вытяжная установка с рекуператором' % n, source='Gree, сервисное руководство GC201908-I (вектор PDF), табл. 3, 11, 12, рис. 1, 7–9')


# ------------------------------------------------------------------ Breezart 500 Lux RP SB: лист 500_Lux_RP-BC-SB.pdf стр. 2 (растр)
def breezart(_):
    L, W, H = 1230, 787, 370                     # W, H [Ч]; L ± 2: 963 пкс × 1,2777; отверстия 1267 [Ч] = L + 2 × 18,5
    a = A(WORK)
    z0 = 16                                      # толщина нижних крышек ± (12 пкс)
    a.box('Korpus', -L / 2 + 1, -W / 2 + 1, z0, L / 2 - 1, W / 2 - 1, H - 2)
    a.box('Kryshka', -L / 2, -W / 2, H - 2, L / 2, W / 2, H)
    for s in (-1, 1):                            # отбортовка крышки на боковые и торцевые стенки, 20
        a.box('Otbort', -L / 2, s * (W / 2 - 1.2), H - 3, L / 2, s * (W / 2 - 24), H + .8)
        a.box('Otbort', s * (L / 2 - 1.2), -W / 2, z0, s * L / 2, -W / 2 + 14, H - 2)
        a.box('Otbort', s * (L / 2 - 1.2), W / 2 - 14, z0, s * L / 2, W / 2, H - 2)
    # нижние крышки: со стороны улицы 395, средняя 354, со стороны помещения 481 (±)
    a.box('Uplotnenie', -L / 2 + 5, -W / 2 + 5, z0 - 2, L / 2 - 5, W / 2 - 5, z0 + .5)
    xa, xb = -L / 2 + 395, -L / 2 + 395 + 354
    a.box('Krishka_ul', -L / 2 - 1, -W / 2 - 2, 0, xa - 1, W / 2 + 2, z0 - 1.5)
    a.box('Krishka_sr', xa + 1, -W / 2, 2, xb - 1, W / 2, z0 - 1.5)
    a.box('Krishka_pom', xb + 1, -W / 2 - 2, 0, L / 2 + 1, W / 2 + 2, z0 - 1.5)
    for x in (-L / 2 + 197, L / 2 - 245):        # ручки 158 × 48, вылет 32 (±)
        for s in (-1, 1):
            a.cyl('Ruchki', 'Z', (x, s * 55, 0), 48, -8, 0, 20)
            a.box('Ruchki', x - 13, s * 48, -28, x + 13, s * 62, -6)
        a.box('Ruchki', x - 13, -62, -32, x + 13, 62, -24)
    ax = {'eha': (-1, -189.5), 'oda': (-1, 189.5), 'eta': (1, -189.5), 'sup': (1, 189.5)}
    for k, (sg, y) in ax.items():
        a.tube('Patrubki', sg, sg * L / 2, y, 220, [(82, 0), (82, 2), (79, 2), (79, 59)], 1.5)
        a.cyl('Uplotnenie', 'X', (sg * L / 2, y, 220), 172, min(0, sg * 1), max(0, sg * 1), 40)
    # дренаж Ø16 на торце улицы, 35 от оси к выбросу; ось z ± 40
    a.turn('Drenazh', 'X', (-L / 2, -35, 40), [(6.5, 0), (13, 0), (13, -4), (8, -4), (8, -84), (6.5, -84)][::-1], 20)
    # электроподключения на торце помещения (место ±, вводы условно)
    for y in (26, 56):
        a.turn('Vvod', 'X', (L / 2 - 1, y, 60), [(0, 0), (12, 0), (12, 6), (9, 12), (6, 12), (6, 3), (0, 3)], 18)
    ho = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            hx, hy = sx * 633.5, sy * 372
            ho.append([hx, hy, H - 2])
            xf = sx * L / 2
            x0, x1 = sorted((xf, xf + sx * 30.5))
            yo = sy * W / 2
            y0, y1 = sorted((yo, yo - sy * 34))
            a.prism('Proushiny', '+Z', H - 5, 3, rect(x0, y0, x1, y1), [circ((hx, hy), 13)])
            a.box('Proushiny', xf, y0, H - 76, xf + sx * 3, y1, H - 3)
            a.box('Proushiny', xf, yo, H - 76, xf + sx * 30.5, yo - sy * 3, H - 3)
            for z in (H - 32, H - 60):
                a.screw('X', (xf + sx * 3, sy * 374, z), sx, 11, 5)
    for x in [-L / 2 + 104 + k * 255 for k in range(5)]:
        for s in (-1, 1):
            a.screw('Z', (x, s * (W / 2 - 13), H + .8), 1, 6)
    for z in (30, 105, 180, 260, 340):
        for sx in (-1, 1):
            for s in (-1, 1):
                a.screw('Y', (sx * (L / 2 - 9), s * (W / 2 - 1), z), s, 6)
    for x0, x1 in ((-L / 2 + 38, xa - 23), (xb + 23, L / 2 - 38)):
        for x in (x0, (x0 + x1) / 2, x1):
            for y in (-355, 355) if x == (x0 + x1) / 2 else (-355, -163, 0, 163, 355):
                a.screw('Z', (x, y, 0), -1, 6)
    for x in (xa + 28, (xa + xb) / 2, xb - 28):
        for y in (-380, 380):
            a.screw('Z', (x, y, 2), -1, 6)
    meta = dict(L=L, W=W, H=H, d=160, do=158, sp={k: [sg * (L / 2 + 59), y, 220, sg] for k, (sg, y) in ax.items()}, hang=ho, bolt='М10', box=[],
                pwr=[L / 2 + 11, 26, 60, 1, 0, 0], ctl=[L / 2 + 11, 56, 60, 1, 0, 0], drain=[-L / 2 - 84, -35, 40, -1, 0, 0, 16], side='снизу, свободно не менее ширины установки', exec='L')
    mats = {'Korpus': ('Корпус', '#c4c7ca'), 'Kryshka': ('Крышка корпуса', '#b9bdc0'), 'Otbort': ('Отбортовка корпуса', '#c9cccf'), 'Uplotnenie': ('Уплотнение', '#1f2123'),
            'Krishka_ul': ('Крышка обслуживания, сторона улицы (фильтр)', '#a4a8ab'), 'Krishka_sr': ('Нижняя панель', '#b9bdc0'), 'Krishka_pom': ('Крышка обслуживания, сторона помещения (фильтр)', '#a4a8ab'),
            'Ruchki': ('Ручка крышки', '#2c2f32'), 'Patrubki': ('Патрубок воздуховода', '#d3d7da'), 'Polost': ('Внутренняя полость', '#2d3135'), 'Drenazh': ('Патрубок дренажа Ø16', '#d9d5c3'),
            'Vvod': ('Кабельный ввод', '#26292d'), 'Proushiny': ('Проушина подвеса, отверстие Ø13', '#34383c'), 'Samorezy': ('Саморез', '#6f767d')}
    return a, meta, mats, dict(id='breezart-500-lux-rp-sb', brand='Breezart', series='Lux RP SB', art='500 Lux RP SB', name='Breezart 500 Lux RP SB, приточно-вытяжная установка с рекуператором',
                               source='Breezart, лист «500 Lux RP SB» (500_Lux_RP-BC-SB.pdf), стр. 1–2')


# ------------------------------------------------------------------ Komfovent Domekt R … F, листы C6M (вектор PDF)
KOMF = {
    # yt — ось ряда «выброс / приток» от стороны ETB, dy — между осями, zb — ось от задней стенки (верха), etb = (от торца улицы, z от низа)
    400: dict(L=1170, W=700, H=310, LL=1215, d=200, yt=240, dy=285, zb=145, etb=(392, 110), ro=(105, 100), door=33, hang=((35, 24), (1136, 24)), gland=(868, 52), knob=((1070.6, 115), (1070.6, 585)), seam=(), kg=65, serv=300),
    700: dict(L=1240, W=850, H=420, LL=1285, d=250, yt=180, dy=435, zb=199, etb=(410, 131), ro=(132, 125), door=33, hang=((119, 18), (1143, 18)), gland=(984, 88), knob=((316, 92), (316, 753), (920, 92), (920, 753)), seam=(412, 827), kg=93, serv=500),
}


def komf(n):
    m = KOMF[n]
    L, W, H, dt = m['L'], m['W'], m['H'], m['door']
    a = A(WORK)
    X = lambda x: x - L / 2
    Y = lambda r: -W / 2 + r                     # от стороны ETB (вид снизу — верх рисунка)
    a.box('Korpus', -L / 2 + 1, -W / 2 + 1, dt + 4, L / 2 - 1, W / 2 - 1, H - 1.5)
    a.box('Kryshka', -L / 2, -W / 2, H - 1.5, L / 2, W / 2, H)
    a.box('Uplotnenie', -L / 2 + 4, -W / 2 + 4, dt - 1, L / 2 - 4, W / 2 - 4, dt + 5)
    xs = [0] + list(m['seam']) + [L]
    names = ['Dver'] if len(xs) == 2 else ['Dver', 'Panel', 'Dver_2']
    for k, nm in enumerate(names):
        a.box(nm, X(xs[k] + (1 if k else 0)), -W / 2, 0, X(xs[k + 1] - (1 if k + 1 < len(xs) - 1 else 0)), W / 2, dt)
    # замки-ручки на крышке: розетка, поворотный рычаг
    dr = 36 if n == 400 else 55
    for x, y in m['knob']:
        a.cyl('Ruchki', 'Z', (X(x), Y(y), 0), dr, -5, 0, 28)
        a.cyl('Ruchki', 'Z', (X(x), Y(y), -5), 22, -12, 0, 20)
        a.prism('Ruchki', '+Z', -20, 9, D.stadium_v(X(x), Y(y) - 11, Y(y) + 50, 18))
    if m['seam']:                                # средняя панель на винтах с заглушками: 3 × 4 по контуру (вектор ±)
        for x in (440, 618, 795):
            for y in ((24, 292, 562, 826) if x != 618 else (24, 826)):
                a.cyl('Zaglushki', 'Z', (X(x), Y(y), 0), 17, -1.2, 0, 16)
    # петли и страховочные скобы на торцах
    ends = ((-1,) if n == 400 else (-1, 1))
    for sx in (-1, 1):
        for y in ((115, W - 115) if n == 400 else (100, W - 92)):
            x = sx * L / 2
            a.box('Petli', x, Y(y - 22), dt - 22, x + sx * 3, Y(y + 22), dt + 34)
            a.cyl('Petli', 'Y', (x + sx * 4, Y(y), dt + 2), 9, -20, 20, 14)
            for u, z in ((-13, 14), (13, 14), (0, 26)):
                a.screw('X', (x + sx * 3, Y(y + u), dt + z), sx, 6)
    zo = H - m['zb']
    ext = (m['LL'] - L) / 2
    ax = {'eha': (-1, Y(m['yt'])), 'sup': (1, Y(m['yt'])), 'oda': (-1, Y(m['yt'] + m['dy'])), 'eta': (1, Y(m['yt'] + m['dy']))}
    ro, ri = m['ro']
    for k, (sg, y) in ax.items():
        e = ext + .5
        a.tube('Patrubki', sg, sg * L / 2, y, zo, [(ro, 0), (ro, 4), (ri, 5), (ri, ext)], 3)
    # ETB: патрубок Ø125 на боковой стенке, штатно закрыт заглушкой
    ex, ez = m['etb']
    yb = -W / 2
    a.turn('Patrubok_ETB', 'Y', (X(ex), yb, ez), [(62.5, 0), (62.5, -17), (59.5, -17), (59.5, 0)], 40)
    a.cyl('Polost', 'Y', (X(ex), yb, ez), 118, -.4, 0, 32)
    a.turn('Zaglushka_ETB', 'Y', (X(ex), yb, ez), [(0, -10), (59, -10), (59, -18), (66, -18), (66, -26), (62, -30), (46, -30), (44, -22), (0, -22)][::-1], 40)
    a.box('Zaglushka_ETB', X(ex) - 40, yb - 30, ez - 7, X(ex) + 40, yb - 21, ez + 7)
    # кабель питания: сальник на стороне, противоположной ETB; рядом вводы управления
    gx, gz = m['gland']
    zg = H - gz
    a.turn('Salnik', 'Y', (X(gx), W / 2 - 1, zg), [(0, 0), (13, 0), (13, 8), (11, 9), (11, 17), (7, 22), (0, 22)], 20)
    a.cyl('Kabel', 'Y', (X(gx), W / 2 + 20, zg), 8, 0, 40, 12)
    gc = [(740 + 30 * i, 70) for i in range(4)] if n == 400 else [(792 + 31 * i, 102) for i in range(4)]
    for x, z in gc:
        a.turn('Vvod', 'Y', (X(x), W / 2 - 1, z), [(0, 0), (11, 0), (11, 3), (8, 5), (0, 5)], 18)
    # подвесы
    ho = []
    if n == 400:                                 # четыре кронштейна 31 × 103 с виброопорой (вектор ±)
        for x, o in m['hang']:
            for s in (-1, 1):
                yf = s * W / 2
                hy = yf + s * o
                ho.append([R(X(x)), R(hy), H - 28])
                a.prism('Podvesy', '-Y', *((W / 2 - 1, 4) if s < 0 else (-W / 2 - 3, 4)), rrect(X(x) - 15.5, H - 131, X(x) + 15.5, H - 28, 4))
                a.prism('Podvesy', '+Z', H - 31, 3, rect(X(x) - 15.5, min(yf, yf + s * 40), X(x) + 15.5, max(yf, yf + s * 40)), [circ((X(x), hy), 18)])
                a.turn('Vibroopora', 'Z', (X(x), hy, H - 45), [(5.5, 0), (13, 0), (13, 13), (9, 14), (9, 17), (13, 18), (13, 28), (5.5, 28)], 20)
                for dx, z in ((-6, 118), (6, 118), (0, 62), (-6, 68), (6, 68)):
                    a.screw('Y', (X(x) + dx, yf + s * 3, H - z), s, 8, 3)
    else:                                        # две перфорированные планки вдоль длинных сторон, L 1204, 31 × 26, паз 28 × 9 шагом 40,7 (вектор ±)
        xr0, xr1 = 19, 1223
        for s in (-1, 1):
            yf = s * W / 2
            xh = (119, 1143) if s < 0 else (95, 1120)
            y0, y1 = sorted((yf, yf + s * 31))
            hc = yf + s * 18
            holes = [D.stadium_h(hc, X(x) - 14, X(x) + 14, 9) for x in [xr0 + 27 + 40.7 * k for k in range(29)] if all(abs(x - h) > 32 for h in xh)]
            holes += [circ((X(h), hc), 12) for h in xh]
            a.prism('Podvesy', '+Z', H - 3, 2, rect(X(xr0), y0, X(xr1), y1), holes, coarse=3)
            a.box('Podvesy', X(xr0), yf - s * .5, H - 27, X(xr1), yf + s * 2, H - 1)
            for h in xh:
                ho.append([R(X(h)), R(hc), H - 1])
                a.turn('Vibroopora', 'Z', (X(h), hc, H - 13), [(5.5, 0), (14, 0), (14, 9.8), (5.5, 9.8)], 20)
                a.turn('Vibroopora', 'Z', (X(h), hc, H - 1), [(5.5, 0), (14, 0), (14, 5), (5.5, 5)], 20)
            for x in (45, 412, 805, 1190):
                a.screw('Y', (X(x), yf + s * 2, H - 14), s, 14, 5)
    # саморезы боковых листов
    for sx in (-1, 1):
        for s in (-1, 1):
            for z in ((44, 129, 215, 300) if n == 400 else (46, 133, 222, 309)):
                a.screw('Y', (sx * (L / 2 - 14), s * (W / 2 - 1), z), s, 7)
    meta = dict(L=L, W=W, H=H, d=m['d'], do=m['d'], sp={k: [R(sg * (L / 2 + ext)), R(y), zo, sg] for k, (sg, y) in ax.items()},
                etb=[R(X(ex)), R(yb - 17), ez, 125], hang=ho, bolt='М8', box=[], pwr=[R(X(gx)), R(W / 2 + 60), zg, 0, 1, 0], ctl=[R(X(gc[0][0])), R(W / 2 + 4), gc[0][1], 0, 1, 0],
                side='снизу, свободно %d мм' % m['serv'], serv=m['serv'], exec='R')
    mats = {'Korpus': ('Корпус', '#e9e8e2'), 'Kryshka': ('Задняя стенка корпуса', '#dedcd5'), 'Uplotnenie': ('Уплотнение крышки', '#26282a'), 'Dver': ('Крышка обслуживания', '#eeede8'),
            'Panel': ('Средняя панель (ротор)', '#eeede8'), 'Dver_2': ('Крышка обслуживания', '#eeede8'), 'Ruchki': ('Замок-ручка крышки', '#26282a'), 'Zaglushki': ('Заглушка винта', '#d3d2cb'),
            'Petli': ('Петля и страховочная скоба крышки', '#8d9399'), 'Patrubki': ('Патрубок воздуховода', '#2a2c2e'), 'Polost': ('Внутренняя полость', '#141516'),
            'Patrubok_ETB': ('Патрубок доп. вытяжки ETB Ø125', '#d8d7d0'), 'Zaglushka_ETB': ('Заглушка ETB', '#26282a'), 'Salnik': ('Сальник кабеля питания', '#7d8389'), 'Kabel': ('Кабель питания', '#26282a'),
            'Vvod': ('Кабельный ввод', '#cfcec7'), 'Podvesy': ('Подвес установки', '#a9b0b6'), 'Vibroopora': ('Виброопора', '#26282a'), 'Samorezy': ('Саморез', '#9aa1a8')}
    return a, meta, mats, dict(id='komfovent-r%df' % n, brand='Komfovent', series='Domekt R F', art='Domekt R %d F' % n, name='Komfovent Domekt R %d F, приточно-вытяжная установка с роторным рекуператором' % n,
                               source='Komfovent, лист Domekt R %d F C6M (вектор PDF), исполнение R1' % n)


ALL = [(midea, k) for k in MIDEA] + [(gree, k) for k in GREE] + [(breezart, 0)] + [(komf, k) for k in KOMF]


def run(fn, key, out):
    a, meta, mats, rec = fn(key)
    pid = rec['id']
    dst = os.path.join(HERE, pid)
    os.makedirs(dst, exist_ok=True)
    os.makedirs(WORK, exist_ok=True)
    base = os.path.join(WORK, pid)
    names = a.finish(base)
    assert sorted(names) == sorted(a.parts), (names, list(a.parts))
    V = [v for b in a.M.bodies.values() for v in b[0]]
    bb = [min(v[i] for v in V) for i in range(3)] + [max(v[i] for v in V) for i in range(3)]
    subprocess.check_call(['node', os.path.join(ROOT, 'tools', 'sc-obj.js'), base + '.obj', dst] + [q for k, v in mats.items() if k in a.parts for q in ('--color', '%s=%s' % (k, v[1]))], stdout=subprocess.DEVNULL)
    obj = os.path.join(dst, 'model.obj')
    open(obj + '.gz', 'wb').write(gzip.compress(open(obj, 'rb').read(), 9, mtime=0))
    os.remove(obj)
    shutil.copy(base + '.sc', os.path.join(dst, 'source.sc'))
    shutil.copy(base + '.step', os.path.join(out, rec['name'].split(',')[0] + '.step'))
    cap = 'Zaglushka_ETB' in a.parts
    parts = []
    if cap:
        parts = [{'id': 'etbCap', 'select': {'mat': ['Zaglushka_ETB']}}]
    js = dict(id=pid, section='hvac', type='ahu', brand=rec['brand'], series=rec['series'], art=rec['art'], name=rec['name'],
              source='SolidCraft, models/src/hvac/ahu/build_ahu.py: ' + rec['source'], units='mm', axes=['x', 'y', 'z'], origin=[0, 0, 0],
              materials={k: {'tag': v[0], 'col': v[1]} for k, v in mats.items() if k in a.parts}, parts=parts, meta=meta, ports=[])
    json.dump(js, open(os.path.join(dst, 'model.json'), 'w'), ensure_ascii=False, indent=2)
    open(os.path.join(dst, 'model.json'), 'a').write('\n')
    print(pid, 'треугольников', a.M.tris(), 'тел', len(names), 'габарит', [round(v, 1) for v in bb], flush=True)


if __name__ == '__main__':
    av = sys.argv[1:]
    out = '/tmp/hv1/step'
    if '--out' in av:
        i = av.index('--out'); out = av[i + 1]; del av[i:i + 2]
    os.makedirs(out, exist_ok=True)
    for fn, key in ALL:
        pid = '%s-%s' % (fn.__name__, key)
        if av and not any(s in pid for s in av):
            continue
        run(fn, key, out)
