#!/usr/bin/env python3
"""Шины и клеммы N / PE щита — без марки, по чертежам и паспортам (задание pb1). Приёмы и сетка — tools/sc-din.py (класс Model, earcut, screws).
Б — em-bk-bN: быстрозажимной блок вдоль рейки; В — em-kl-25 / 60 / 160: клеммы на рейку, крышка, фиксатор, перемычки;
Г — em-sho-N: открытая шина 8 × 12 на двух угловых изоляторах, на задней стенке щита.
Оси — как у sc-din.py: x — вдоль рейки, у Г — вдоль шины (всё стоит горизонтально: правило владельца 2026-12-24), d = −y — от рейки (у Г — от стенки) к лицу, z — вверх.
Цвет: части ins (корпус, изолятор), pit (тёмные ямки), acc (второй цвет клеммы) — по роли из meta.colors; остальное — цвет модели.
usage: python3 -B tools/sc-pe.py [--sc [--step папка]] [--only id,id] [--out папка] [--check]     → models/src/electrical/din/<id>/{model.obj, model.mtl, model.json, source.sc}
"""
import importlib.util, json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
_s = importlib.util.spec_from_file_location('sc_din', HERE + '/sc-din.py'); D = importlib.util.module_from_spec(_s); _s.loader.exec_module(D)
Model, ngon, rect, X, Y, Z, BRASS, STEEL, SLOT, DARK, PIT, GREY = D.Model, D.ngon, D.rect, D.X, D.Y, D.Z, D.BRASS, D.STEEL, D.SLOT, D.DARK, D.PIT, D.GREY
BLUE, BLUE2, GRN, GRN2, YELW, WHT = '#2f6fd6', '#17468f', '#2f9a4a', '#1d5f2d', '#d8c92a', '#eceee9'
NEAR = ('near', 'ins', 'pit', 'acc', 'str', 'leg', 'met', 'wht')      # части ближней ступени
PE_BLOCK = '#b9c22e'      # цвет корпуса PE у блоков и изоляторов шины — жёлто-зелёный (решение владельца 2026-12-24), как у прежних шин щита; менять ЗДЕСЬ (зелёный — GRN); потом python3 -B tools/sc-pe.py и node tools/models.js
COL = {'N': {'ins': BLUE, 'pit': BLUE2, 'acc': '#3f7bdc', 'str': BLUE, 'leg': BLUE}, 'PE': {'ins': GRN, 'pit': GRN2, 'acc': YELW, 'str': YELW, 'leg': '#b4b9bd'}, 'L': {'ins': '#9aa0a5', 'pit': '#5c6166', 'acc': '#a3a9ae', 'str': '#9aa0a5', 'leg': '#9aa0a5'}}
IEK, ERA, EKF = 'IEK, каталог «Шины нулевые» с. 259–264', 'ЭРА, паспорт «Шины изолированные ШНИ»', 'EKF, каталог с. 530–531'
circ = lambda x, y, r: ngon(x, y, r, 24)


class PE(Model):
    """Сетка sc-din плюс тела SolidCraft призмами: S — [(имя, [призмы], [вычитания])], призма — (ось, контур, от, до): 'x' — контур (d, z), 'y' — (x, z) от d до d, 'z' — (x, d)."""

    def __init__(self): super().__init__(); self.S = []

    def solid(self, d, step=None):
        import solidcraft as sc
        dc = sc.headless(allow_paths=[d] + ([step] if step else [])); n = 0
        def prism(ax, P, a, b, nm):
            nonlocal n; n += 1
            o, u, v = {'x': ((b, 0, 0), D.D, Z), 'y': ((0, -a, 0), X, Z), 'z': ((0, 0, a), X, D.D)}[ax]
            if ax == 'z': o = (0, 0, b)      # x × d = −z: выдавливание идёт вниз
            if ax == 'x': o = (a, 0, 0)
            if ax == 'x': u, v, P = D.D, Z, P      # d × z = −x
            if ax == 'x': o = (b, 0, 0)
            P = P if D.area(P) > 0 else P[::-1]
            dc.cmd.sketch.create(plane={'origin': [round(c, 4) for c in o], 'x_dir': list(u), 'y_dir': list(v)}, name='s%d' % n)
            for i in range(len(P)): dc.cmd.sketch.line(points=[[round(c, 4) for c in P[i]], [round(c, 4) for c in P[(i + 1) % len(P)]]])
            dc.cmd.sketch.finish(); dc.cmd.solid.extrude(distance=round(b - a, 4), operation='new', body_name=nm)
        for nm, adds, cuts in self.S:
            T = []
            for i, (ax, P, a, b) in enumerate(adds): prism(ax, P, a, b, nm if i == 0 else nm + '_a%d' % i); T += [nm + '_a%d' % i] if i else []
            if T: dc.cmd.solid.combine(target=nm, tools=T, operation='join', body_name=nm)
            C = []
            for i, (ax, P, a, b) in enumerate(cuts): prism(ax, P, a, b, nm + '_c%d' % i); C.append(nm + '_c%d' % i)
            if C: dc.cmd.solid.combine(target=nm, tools=C, operation='cut', body_name=nm)
        dc.cmd.file.save_as(path=d + '/source.sc')
        if step: dc.cmd.file.export(path=step + '/' + os.path.basename(d) + '.step', format='step')
        r = dc.changes()
        dc.close() if hasattr(dc, 'close') else None
        return r


def term(i, x, d, z, dir_, r, n, pole=0): return {'id': i, 's': 'terminal', 'd': 0, 'p': [round(x, 3), round(-d, 3), round(z, 3)], 'dir': dir_, 'align': False, 'mirrorX': False, 'n': n, 'size': [2 * r, 2 * r], 'depth': 8, 'pole': pole}
BCOL = {'N': {**COL['N'], 'ink': '#e8ecee'}, 'PE': {**COL['PE'], 'ink': '#33383d', 'ins': PE_BLOCK, 'pit': '#%02x%02x%02x' % tuple(int(int(PE_BLOCK[i:i + 2], 16) * 0.62) for i in (1, 3, 5))}}      # блоки и шины; у клемм PE — COL


def head(m, x, z, d, r, n=14, dep=0.7):
    """Головка винта, вид с лица: круг в n граней, шлиц от края до края глубиной dep и поперечная риска креста (комбинированный шлиц — чертёж IEK). n + 6 треугольников."""
    P = [(p[0], -d, p[1]) for p in ngon(x, z, r, n)]; h = n // 2; lo = lambda p: (p[0], p[1] + dep, p[2])      # вершины ± π / n: полоса между ними — шлиц
    for H in (P[:h], P[h:]):
        for i in range(1, h - 1): m.tri('near', STEEL, H[0], H[i], H[i + 1])
        m.quad('near', '#565b61', H[-1], H[0], lo(H[0]), lo(H[-1]))
    m.quad('near', SLOT, *[lo(p) for p in (P[h - 1], P[h], P[n - 1], P[0])]); w, a = 0.15 * r, 0.68 * r
    m.flat('near', SLOT, x - w, x + w, d + 0.04, z - a, z + a)


INK, LIGHT = '#33383d', '#e8ecee'      # печать тёмная и светлая: на белой планке, на синем
def marks(z1, *L, c='ink'):
    """Печать в формате din-print.js (ветка em1): ['t', x, вниз от верха z1, высота, текст, жирный, выравнивание, цвет | 'ink' — meta.colors[роль].ink]; {роль}, {арт}, {n} подставляет программа."""
    return [['t', round(x, 2), round(z1 - z, 2), h, s, b, a, c] for x, z, h, s, b, a in L]


FIN = {BRASS[1:]: 'semi', '8a6d2a': 'semi', STEEL[1:]: 'semi', 'b3b0a9': 'semi'}      # блеск металла: цвет → отделка core/surface.js; пластик — матовый


def tube(m, st, col, A, da, B, db):
    """Стенка между контурами (x, z) на глубинах da и db (к лицу — против часовой)."""
    for i in range(len(A)): j = (i + 1) % len(A); m.quad(st, col, (A[i][0], -da, A[i][1]), (A[j][0], -da, A[j][1]), (B[j][0], -db, B[j][1]), (B[i][0], -db, B[i][1]))


def cross(m, x, z, d, a, b):
    """Крестовой шлиц: две полоски на головке."""
    m.flat('near', SLOT, x - a, x + a, d, z - b, z + b); m.flat('near', SLOT, x - b, x + b, d + 0.02, z - a, z + a)


# ------------------------------------------------------------------ Б: быстрозажимной блок
BQ = {6: 30, 10: 45, 14: 60, 18: 75, 22: 90, 26: 105}      # число мест → ширина (Hager KN06…KN26); на 15 мм — винт 25 мм² и три пружины


def bq(n):
    """Корпус W × 33 × 34 (паспорт), пружин W / 5 − 1 с шагом 5, винтов W / 15 − 1 с шагом 15 (сходится с числом мест всех шести размеров); форма боковины — фото."""
    m = PE(); W = BQ[n]; nk, nv = W // 5 - 1, W // 15 - 1; sx = [5.0 * (i + 1) for i in range(nk)]; vx = [15.0 * (i + 1) for i in range(nv)]
    # концы 8,5 мм — боковина с вырезом и крюком у верха (зев 1,8 мм вниз, к держателю), середина — сплошной лоб до z = 12: фото KN06, KN14
    E = [(0, 11), (0, -11.5), (33, -11.5), (33, 1.5), (24.8, 6.6), (28, 11), (34, 12.6), (34, 16.5), (21.5, 16.5), (21.5, 14.7), (30, 14.7), (30, 12), (4, 12), (4, 14), (0, 14)]; k = 8.5
    for a, b in ((0, k), (W - k, W)): m.ext('ins', BLUE, E, a, b, skip=(1, 2), sc=False)
    S = [(0, 11), (0, -11.5), (33, -11.5), (33, 12), (4, 12), (4, 14), (0, 14)]; m.ext('ins', BLUE, S, k, W - k, skip=(1, 2), sc=False)
    F = [(0, -11.5), (W, -11.5), (W, 1.5), (W - k, 1.5), (W - k, 12), (k, 12), (k, 1.5), (0, 1.5)]
    win = [15.0 * i + 7.5 for i in range(nv + 1)]
    m.panel('ins', BLUE, (0, -33, 0), X, Z, F, [(ngon(x, 1.5, 3.3, 14), 3.0, BLUE2, None) for x in vx] + [(rect(x - 1.6, -9, x + 1.6, -6.2), 2.0, BLUE2, BLUE2) for x in win])
    m.B.setdefault(('pit', BLUE2), []).extend(m.B.pop(('ins', BLUE2)))
    for x in vx:      # бортик колодца и винт
        A, B = ngon(x, 1.5, 4.6, 14), ngon(x, 1.5, 3.3, 14); tube(m, 'ins', BLUE, A, 33, B, 34); tube(m, 'pit', BLUE2, B, 34, B, 33); head(m, x, 1.5, 30, 3.3); m.flat('near', SLOT, x - 2.3, x + 2.3, 30.05, 1.1, 1.9)
    # белая колодка: откос с рёбрами и лунками пружин (d 31,5 → 17,5), ниже — плоскость больших гнёзд; a — верх откоса, b — губа
    a, b, c = (31.5, -11.9), (17.5, -16.24), (3.5, -13.2); x0, x1 = 1.0, W - 1.0; ln = math.dist(a, b); u = (0, -(a[0] - b[0]) / ln, (a[1] - b[1]) / ln); nv_ = D.cross(X, u)
    e_ = lambda x, v, w: tuple([0, -b[0], b[1]][i] + x * X[i] + v * u[i] + w * nv_[i] for i in range(3)); G = 6; IN = '#c9cbc3'
    ln2 = math.dist(b, c); u2 = (0, -(b[0] - c[0]) / ln2, (b[1] - c[1]) / ln2); vb = ln2 * 0.8; low = lambda x: tuple([0, -c[0], c[1]][i] + x * X[i] + vb * u2[i] for i in range(3))
    G = 8; q = 2.0; V = (ln, ln * 0.68, ln * 0.42)
    for x in sx:
        s = [-1 + 2 * i / G for i in range(G + 1)]
        m.quad('near', WHT, e_(x - q, V[1], 0), e_(x + q, V[1], 0), e_(x + q, V[0], 0), e_(x - q, V[0], 0))      # полка над окном
        m.quad('near', IN, e_(x - q, V[2], -2.4), e_(x + q, V[2], -2.4), e_(x + q, V[1], -2.4), e_(x - q, V[1], -2.4)); m.quad('near', '#a9aba3', e_(x - q, V[1], -2.4), e_(x + q, V[1], -2.4), e_(x + q, V[1], 0), e_(x - q, V[1], 0))      # рычажок пружины в окне и стенка полки
        m.quad('near', WHT, e_(x - 0.3, V[2] + 0.35, -1.5), e_(x + q, V[2] + 0.35, -1.5), e_(x + q, V[2] + 0.75, -1.7), e_(x - 0.3, V[2] + 0.75, -1.7))      # упор рычажка
        cv = lambda i: max(0, 1 - i * i)
        rows = [[e_(x + q * i, V[2], -1.0 - 1.4 * cv(i) ** 0.5) for i in s], [e_(x + q * i, ln * 0.27, -0.5 - 1.7 * cv(i) ** 0.5) for i in s], [e_(x + q * i, ln * 0.13, 0.2 - 1.75 * cv(i) ** 0.6) for i in s],
                [e_(x + 2.5 * i, 0.9 - 1.25 * cv(i) ** 0.6, 0.5 - 1.0 * cv(i) ** 0.6) for i in s], [e_(x + 2.5 * i, 0.55 - 1.55 * cv(i) ** 0.6, 0.35 - 0.95 * cv(i) ** 0.6) for i in s], [low(x + 2.5 * i) for i in s]]
        for n_, (R0, R1) in enumerate(zip(rows, rows[1:])):
            for i in range(G): m.quad('near', WHT if n_ > 1 else '#dfe0d9', R1[i], R1[i + 1], R0[i + 1], R0[i])
        m.quad('near', '#c3c5bd', e_(x - q, V[2], -1.0), e_(x + q, V[2], -1.0), e_(x + q, V[2], -2.4), e_(x - q, V[2], -2.4))
        C = [e_(x + 1.35 * math.cos(math.pi * i / 6), ln * 0.36 + 1.3 * math.sin(math.pi * i / 6), -1.95) for i in range(12)]      # вход провода
        for i in range(1, 11): m.tri('near', DARK, C[0], C[i], C[i + 1])
    L_ = [(0.6, 0.35), (3.0, 1.2), (ln * 0.6, 1.35), (ln * 0.84, 0.95), (ln * 0.95, 0.35), (ln * 0.985, -0.05)]
    for x in [2.5 + 5 * i for i in range(nk + 1)]:      # рёбра между лунками, скруглённые поперёк; сходят на нет у полки
        st = [[e_(x - 0.5, v, -2.5), e_(x - 0.5, v, w - 0.35), e_(x - 0.22, v, w), e_(x + 0.22, v, w), e_(x + 0.5, v, w - 0.35), e_(x + 0.5, v, -2.5)] for v, w in L_]
        for A_, B_ in zip(st, st[1:]):
            for i in range(5): m.quad('near', WHT, A_[i], A_[i + 1], B_[i + 1], B_[i])
        m.quad('near', WHT, e_(x - 0.5, ln * 0.9, 0), e_(x + 0.5, ln * 0.9, 0), e_(x + 0.5, ln, 0), e_(x - 0.5, ln, 0))
    for a_, b_ in ((x0, 2.0), (W - 2.0, x1)):
        m.quad('near', WHT, e_(a_, 0, 0), e_(b_, 0, 0), e_(b_, ln, 0), e_(a_, ln, 0)); u_, v_ = (a_, 2.5) if a_ == x0 else (W - 2.5, b_); z_ = lambda x: e_(x, 0.55, 0.35) if x in (2.5, W - 2.5) else e_(x, 0, 0); m.quad('near', WHT, low(u_), low(v_), z_(v_), z_(u_)); m.quad('near', WHT, z_(u_), z_(v_), e_(v_, 1.2, 0), e_(u_, 1.2, 0))
    arch = lambda x: [(x - 5, 1.0), (x + 5, 1.0), (x + 5, vb - 0.3), (x - 1.6, vb - 0.3), (x - 2.9, vb - 0.6), (x - 3.9, vb - 1.3), (x - 4.6, vb - 2.4), (x - 5, vb - 4)]      # гнездо под 25 мм²: у левого верха — закругление
    m.panel('near', WHT, (0, -c[0], c[1]), X, u2, rect(x0, 0, x1, vb), [(arch(x), 8.0, '#d3d7d6', DARK) for x in vx])
    T = [(32.4, -11.5), a, b, c, (3, -11.5)]
    for x in (x0, x1): m.tri('near', WHT, *[(x, -p[0], p[1]) for p in (T[0], a, b)]); m.tri('near', WHT, *[(x, -p[0], p[1]) for p in (T[0], b, c)]); m.tri('near', WHT, *[(x, -p[0], p[1]) for p in (T[0], c, T[4])])
    for q, r in ((T[0], a), (c, T[4])): m.quad('near', WHT, (x0, -r[0], r[1]), (x1, -r[0], r[1]), (x1, -q[0], q[1]), (x0, -q[0], q[1]))
    for a_, b_, d0, d1 in ((0, W, 0, 3), (0, W, 32.4, 33), (0, x0, 3, 32.4), (x1, W, 3, 32.4)): m.quad('ins', BLUE, (a_, -d0, -11.5), (b_, -d0, -11.5), (b_, -d1, -11.5), (a_, -d1, -11.5))      # полка корпуса вокруг колодки
    m.box('mid', BLUE, 0, W, 0, 33, -11.5, 13); m.box('mid', WHT, 1, W - 1, 4, 31, -16, -11.5); m.box('far', BLUE, 0, W, 0, 33, -16, 13)
    m.S.append(('Korpus', [('x', E, 0, k), ('x', S, k, W - k), ('x', E, W - k, W)] + [('y', circ(x, 1.5, 4.6), 33, 34) for x in vx], [('y', circ(x, 1.5, 3.3), 30, 34) for x in vx] + [('y', rect(x - 1.6, -9, x + 1.6, -6.2), 31, 33) for x in win]))
    yz = lambda v, w: (lambda p: (-p[1], p[2]))(e_(0, v, w)); fin = [yz(v, w) for v, w in L_[:-1]] + [yz(ln * 0.9, -1), yz(1.5, -1)]; duct = [yz(ln * 0.66, 2), yz(ln * 0.66, -2.4), yz(ln * 0.4, -2.4), yz(ln * 0.2, -2.3), yz(-0.7, -0.5), yz(-0.7, 2)]
    m.S.append(('Kolodka', [('x', T, x0, x1)] + [('y', circ(x, -14.2, 2.2), 14.2, 17.9) for x in sx] + [('x', fin, max(x0, x - 0.5), min(x1, x + 0.5)) for x in [2.5 + 5 * i for i in range(nk + 1)]], [('x', duct, x - 1.95, x + 1.95) for x in sx] + [('z', [(x - 5, 4.6), (x + 5, 4.6), (x + 5, 14), (x - 2.6, 14), (x - 4.2, 12.9), (x - 5, 10.7)], -17, -11.5) for x in vx]))
    for j, x in enumerate(vx): m.S.append(('Vint%d' % (j + 1), [('y', circ(x, 1.5, 3.2), 22, 30)], [('y', rect(x - 3.2, 1.0, x + 3.2, 2.0), 28.8, 30), ('y', rect(x - 0.5, -0.8, x + 0.5, 3.8), 28.8, 30)]))
    P = [term('v%d' % (j + 1), x, 9.5, -14.2, [0, 0, 1], 5, 'винтовой зажим %d: провод 1,5–25 мм² снизу, винт с лица' % (j + 1), j) for j, x in enumerate(vx)]
    P += [term('w%d' % (j + 1), x, 21, -15.4, [0, 0.342, 0.94], 1.9, 'пружинное гнездо %d: провод 1,5–4 мм² снизу, под углом к лицу' % (j + 1), nv + j) for j, x in enumerate(sx)]
    return m, {'w': W, 'mod': round(W / 17.5, 2), 'fixed': True, 'roles': ['N', 'PE'], 'strip': {'n': n, 'pitch': 5, 'w': W, 'bd': 34, 'bh': 33}, 'bd': 34, 'bh': 33, 'z': [-16.5, 16.5], 'places': {'screw': nv, 'spring': nk}, 'rail': {'z': 0, 'y': 0, 'w': 35, 'h': 5.5}, 'art': 'ЭМ-БК-{роль}-Б%d' % n, 'print': {'z': [-11.5, 12], 'q': [[k + 0.6, 6.6, 33, W - k - 0.6, 11.4, 33], [1, -5.9, 33, W - 1, -3.4, 33]]},
               'marks': marks(12, (k + 1.4, 9, 1.8, '{роль}', 1, 0), *([(k + 6.5, 9, 1.3, '63 A  230 V~', 0, 0)] if W > 30 else []), (k + 1.4, 7, 1.1, '{арт}', 0, 0), *[(x, -5.7, 1.3, '25 mm²', 0, 0.5) for x in vx])}, P, n


# ------------------------------------------------------------------ В: клеммы на рейку
# профиль (d, z) — по фото паспортов в масштабе размерных линий; грани лица (низ, верх): e — гнездо провода, o — гнездо отвёртки, j — перемычка
K25 = dict(w=5.2, h=50.8, prof=[(-5.6, 28.6), (-5.6, 23), (0, 20.5), (0, -17.6), (-5, -17.9), (-5, -22.2), (3.4, -22.2), (5.4, -19.4), (17.4, -20.2), (28.6, -18), (29.4, -17), (29.4, -6.9), (32.9, -6.9), (32.9, -5.5), (26.8, -5.5), (26.8, 5), (32.9, 5), (32.9, 6.3), (29.4, 6.3), (29.4, 26.6), (28.4, 27.3), (19, 28.6), (6.4, 28.6), (0.5, 26.5)],
           e=((-17, -11.4), (20, 26.6)), o=((-11.4, -6.9), (14.8, 20)), mk=(7.4, 13.8), j=(-2.75, 2.5), r=2.05, slot=(3.2, 3.2), face=29.4, jd=26.8)
K60 = {**K25, 'w': 7.5, 'h': 57.4, 'prof': [(d, round(z * (32.6 / 28.6 if z > 0 else 24.8 / 22.2) if abs(z) > 17.7 or d > 6 else z, 2)) for d, z in K25['prof']],
       'e': ((-18.99, -12.4), (22.6, 30.32)), 'o': ((-12.4, -7.71), (16.4, 22.6)), 'mk': (8.6, 15), 'j': (-3.1, 2.9), 'r': 2.9, 'slot': (4.6, 3.6)}
K16 = dict(w=12.0, h=69.8, prof=[(-6.5, 37.5), (-6.5, 20), (0, 18.5), (0, -17.6), (-5.5, -17.9), (-5.5, -23), (0, -23), (9.8, -32.3), (22.2, -32.3), (31, -31.3), (35.4, -30.3), (35.4, -6.8), (36.9, -6.8), (36.9, -5.6), (25.3, -5.6), (25.3, 4.1), (36.9, 4.1), (36.9, 5.5), (35.4, 5.5), (35.4, 34), (32, 35.5), (22.2, 36.5), (4, 37.5), (0, 30)],
           e=((-30.3, -18.4), (22.4, 34)), o=((-18.4, -6.8), (13.6, 22.4)), mk=(6.2, 12.6), j=(-3, 1.7), r=4.6, slot=(6.5, 5), face=35.4, jd=25.3)
KL = {'em-kl-25': ('2,5', K25, '2002-1207: 5,2 × 50,8 × 32,9', [0.25, 4]), 'em-kl-60': ('6', K60, '2006-1207: 7,5 × 57,4 × 32,9', [0.5, 10]), 'em-kl-160': ('16', K16, '2016-1207: 12 × 69,8 × 36,9', [0.5, 25])}


def kl(c):
    m = PE(); w, F = c['w'], c['face']; a = 0.05; b = w - 0.05; ch = 0.3; k0, k1 = c['mk']; g0, g1 = k0 - 0.4, k1 + 0.4
    pr = []      # паз маркировки в контуре лица
    for i, p in enumerate(c['prof']):
        pr.append(p); q = c['prof'][(i + 1) % len(c['prof'])]
        if p[0] == q[0] == F and p[1] < k0 < q[1]: pr += [(F, g0), (F - 1.6, g0), (F - 1.6, g1), (F, g1)]
    f = [i for i in range(len(pr)) if abs(pr[i][0] - F) < 0.01 and abs(pr[(i + 1) % len(pr)][0] - F) < 0.01]; js = [i for i in range(len(pr)) if pr[i][0] == pr[(i + 1) % len(pr)][0] == c['jd']]
    assert D.area(pr) > 0, 'контур против часовой'
    x = w / 2; sw, sh = c['slot']; zt, zb = max(p[1] for p in pr), min(p[1] for p in pr); cp = [(d - ch if d == F else d, z) for d, z in pr]; n = len(cp); Q = lambda x_, p: (x_, -p[0], p[1])
    foot = {i for i in range(n) if min(cp[i][1], cp[(i + 1) % n][1]) < -17 and max(cp[i][0], cp[(i + 1) % n][0]) < 4}; tops = [i for i in range(n) if min(cp[i][1], cp[(i + 1) % n][1]) > 26 and cp[i][0] > 5 and i not in f]
    for i in range(n):      # торцы контура по толщине: лапка и полосы PE — своими частями
        if i in f + js: continue
        st = 'leg' if i in foot else 'str' if i in tops[1::2] else 'ins'; m.quad(st, BLUE, Q(a, cp[i]), Q(b, cp[i]), Q(b, cp[(i + 1) % n]), Q(a, cp[(i + 1) % n]))
    zs = lambda k: k * (zt / 28.6 if k > 0 else -zb / 22.2); ds = lambda d: d * F / 29.4
    pk = [[(ds(d), zs(z)) for d, z in P_] for P_ in (((4, 6), (4, 20), (13, 22), (13, 6)), ((19, 9), (19, 15), (24, 18), (25.5, 9)), ((4, -13), (4, 2), (11, 2), (13.5, -13)), ((18, -15), (18, -9), (24, -8.5), (24.5, -14)))]; pk = [P_ if D.area(P_) > 0 else P_[::-1] for P_ in pk]      # карманы боковины
    pins = [(ds(d), zs(z)) for d, z in ((21, -3), (10.5, -16.4), (9, 23.6), (21.5, 3.5))]; pin = [ngon(d, z, 0.9, 8) for d, z in pins]
    for s_, x_ in ((-1, a), (1, b)):
        P, T = D.earcut(cp, pk + pin if s_ < 0 else [])
        for t in T: m.tri('ins', BLUE, *[Q(x_, P[i]) for i in (t if s_ < 0 else t[::-1])])
    for H_, dep in [(h_, 0.9) for h_ in pk] + [(h_, 1.4) for h_ in pin]:
        for i in range(len(H_)): p, q = H_[i], H_[(i + 1) % len(H_)]; m.quad('ins', BLUE, Q(a, p), Q(a, q), Q(a + dep, q), Q(a + dep, p))
        for i in range(1, len(H_) - 1): m.tri('ins' if dep < 1 else 'pit', BLUE if dep < 1 else BLUE2, *[Q(a + dep, H_[j]) for j in (0, i, i + 1)])
    def side(st, P_, o):      # накладка на обе боковины
        for s_, x_ in ((-1, a - o), (1, b + o)):
            P, T = D.earcut(P_, [])
            for t in T: m.tri(st, BLUE, *[Q(x_, P[i]) for i in (t if s_ < 0 else t[::-1])])
    ye = [(cp[i], cp[(i + 1) % n]) for i in tops[1::2]]; st_ = lambda k: k * k * (3 - 2 * k)      # полосы PE на боковине продолжают жёлтые полосы верха: от их кромки — между карманами до низа корпуса
    for (p, q), d0, d1, z1 in zip(sorted(ye, key=lambda e: -e[0][0]), (13.7, 0.7), (17.9, 3.7), (-19.3, -14.4)):
        q = q if q[0] > 0.7 else (0.7, q[1] + (p[1] - q[1]) * (0.7 - q[0]) / (p[0] - q[0])); m0 = min(p[1], q[1]); K_ = (0.12, 0.28, 0.5, 0.72, 1.0); ze = zs(19.5)      # плавный сход к ширине просвета, ниже — ровная полоса
        A_ = [(p[0] + (ds(d1) - p[0]) * st_(k), p[1] + (ze - p[1]) * k) for k in K_]; B_ = [(q[0] + (ds(d0) - q[0]) * st_(k), q[1] + (ze - q[1]) * k) for k in K_]
        side('str', [q, *B_, (ds(d0), zs(z1)), (ds(d1), zs(z1)), *A_[::-1], p], 0.03)
    ft = min(p[0] for p in cp if p[1] < -17.6); fz = min(p[1] for p in cp if p[0] < 0 and p[1] < 0); side('leg', [(0, -17.6), (ft, -17.9), (ft, fz), (ds(2.8), fz), (ds(6.5), -17.5), (ds(3), -14.5)], 0.04)      # лапка на рейку (у PE — сталь)
    def face(st, y0, y1, holes=()):      # участок лица с фасками по толщине клеммы и по концам
        G_ = BLUE if st == 'ins' else COL['N'][st]; A_, B_ = rect(a, y0, b, y1), rect(a + ch, y0 + 0.02, b - ch, y1 - 0.02); m.panel(st, G_, (0, -F, 0), X, Z, B_, holes); tube(m, st, G_, A_, F - ch, B_, F)
    for (z0, z1), (y0, y1) in zip(c['e'], c['o']):
        zc, r0 = (z0 + z1) / 2, min(c['r'], (z1 - z0) / 2 - 0.3); A, B = ngon(x, zc, r0, 16), ngon(x, zc, r0 * 0.72, 16)
        face('ins', z0, z1, [(A, 0.01, None, None)]); tube(m, 'ins', BLUE, A, F, B, F - 2.2); tube(m, 'pit', BLUE2, B, F - 2.2, B, F - 7)      # воронка и гнездо
        for i in range(1, 15): m.tri('near', DARK, *[(p[0], 7 - F, p[1]) for p in (B[0], B[i], B[i + 1])])
        y0 = max(y0, g1) if y0 > 0 else y0; zo = (y0 + y1) / 2; q0, q1 = zo - sh / 2, zo + sh / 2; face('acc', y0, y1, [(rect(x - sw / 2, q0, x + sw / 2, q1), 6.0, BLUE2, DARK)])
        s_ = 1 if zc > zo else -1; w2 = sw * 0.36; zz = lambda k: zo + s_ * sh * k      # пружина: дуга ленты в окне отвёртки, виток к гнезду провода
        A = [(F - 5.6, 0.46), (F - 2.6, 0.42), (F - 1.5, 0.22), (F - 1.4, -0.02), (F - 2.4, -0.2), (F - 5.6, -0.34)]
        for (d0, h0), (d1, h1) in zip(A, A[1:]): m.quad('near', '#b3b0a9', (x + s_ * w2, -d0, zz(h0)), (x - s_ * w2, -d0, zz(h0)), (x - s_ * w2, -d1, zz(h1)), (x + s_ * w2, -d1, zz(h1)))
    face('ins', pr[f[1]][1], g0)      # полка у паза; маркировочная планка с фаской, 0,5 мм над лицом
    A_, B_ = rect(0.35, k0, w - 0.35, k1), rect(0.65, k0 + 0.3, w - 0.65, k1 - 0.3); tube(m, 'near', '#f7f8f4', A_, F - 1.6, A_, F + 0.2); tube(m, 'near', '#f7f8f4', A_, F + 0.2, B_, F + 0.5); m.panel('near', '#f7f8f4', (0, -F - 0.5, 0), X, Z, B_)
    i = js[0]; j0, j1 = sorted((pr[i][1], pr[(i + 1) % len(pr)][1])); m.panel('ins', BLUE, (0, -c['jd'], 0), X, Z, rect(a, j0, b, j1), [(rect(x - w * 0.24, z - 0.95, x + w * 0.24, z + 0.95), 5.0, BLUE2, STEEL) for z in c['j']])      # гнёзда перемычки
    for st, q, nn in (('ins', BLUE2, 'pit'), ('ins', DARK, 'near'), ('ins', STEEL, 'near'), ('acc', BLUE2, 'pit'), ('acc', '#c0602a', 'near')):
        if (st, q) in m.B: m.B.setdefault((nn, q), []).extend(m.B.pop((st, q)))
    m.box('mid', BLUE, a, b, 0, F, zb + 2, zt - 1); m.box('mid', COL['N']['acc'], a, b, F, F + 0.4, c['o'][1][0], c['o'][1][1]); m.box('far', BLUE, a, b, 0, F, zb + 2, zt - 1)
    m.S.append(('Korpus', [('x', pr, a, b)], [('y', circ(x, (z0 + z1) / 2, min(c['r'], (z1 - z0) / 2 - 0.3)), F - 12, F) for z0, z1 in c['e']] + [('y', rect(x - sw / 2, (y0 + y1) / 2 - sh / 2, x + sw / 2, (y0 + y1) / 2 + sh / 2), F - 10, F) for y0, y1 in c['o']]
                + [('y', rect(x - w * 0.24, z - 0.95, x + w * 0.24, z + 0.95), c['jd'] - 9, c['jd']) for z in c['j']] + [('x', h_, a, a + 0.9) for h_ in pk] + [('x', circ(d, z, 0.9), a, a + 1.4) for d, z in pins]))
    m.S.append(('Markirovka', [('y', rect(0.35, k0, w - 0.35, k1), F - 1.6, F + 0.5)], []))
    P = [term(k, x, F, (z0 + z1) / 2, [0, 1, 0], c['r'], 'гнездо провода с лица, %s' % s) for (z0, z1), k, s in zip(c['e'][::-1], ('t0', 'b0'), ('верхнее', 'нижнее'))]
    P += [{'id': 'j%d' % i, 's': 'jumper', 'd': 0, 'p': [x, -c['jd'], z], 'dir': [0, 1, 0], 'align': False, 'mirrorX': False, 'n': 'гнездо перемычки %d' % (i + 1), 'size': [1.9, round(w * 0.48, 2)], 'depth': 9} for i, z in enumerate(c['j'])]
    return m, w, P


def cover(c, s):
    """Торцевая крышка: контур клеммы внутрь на (h − h крышки) / 2, без защёлок; 0,8 мм."""
    m = PE(); h, dmax = c['h'], max(p[0] for p in c['prof']); pr = c['prof']; zs = [p[1] for p in pr]; zt, zb = max(zs), min(zs)
    i = 1.25; q = [(1.2 if d < 1.2 else min(d, dmax - 2.8), max(zb + i, min(zt - i, z))) for d, z in pr if d > -0.1]; P = [p for k, p in enumerate(q) if p != q[k - 1]]
    P = [(d, z) for d, z in P if not (d == 1.2 and -17 < z < 17)]
    m.ext('near', '#8d9398', P, 0, 0.8, sc=False); m.box('mid', '#8d9398', 0, 0.8, 1, dmax - 3, zb + 2, zt - 2); m.box('far', '#8d9398', 0, 0.8, 1, dmax - 3, zb + 2, zt - 2)
    m.S.append(('Kryshka', [('x', P, 0, 0.8)], [])); return m, {'w': 0.8, 'fixed': True, 'for': s}, []


def stop():
    """Концевой фиксатор 6 × 45 × 28,2 (249-116): вид сбоку — фото паспорта в масштабе."""
    m = PE(); c = '#8d9398'
    P = [(-4, 22), (-4, 18), (0, 17.6), (0, -17.8), (-3, -18.5), (-5, -20.5), (-3, -23), (1, -23), (2.2, -20.8), (12, -20.4), (18.5, -19), (20.5, -17), (26, -11.5), (28.2, -11.5), (28.2, -3), (26, -3), (26, 4.5), (28.2, 4.5), (28.2, 13), (20.5, 21), (20.5, 22)]
    m.ext('near', c, P, 0, 6, sc=False, holes=[('f', rect(1, -10.8, 5, -3.8), 1.5, '#5c6166', '#5c6166'), ('f', rect(1, 5.3, 5, 12.3), 1.5, '#5c6166', '#5c6166')])
    m.box('near', '#f7f8f4', 0.6, 5.4, 26, 27.2, -2.6, 4.1)
    for z in (-9.5, 11): m.panel('near', PIT, (6.03, 0, 0), D.D, Z, ngon(18.8, z, 1.5, 12)[::-1]); m.panel('near', PIT, (-0.03, 0, 0), D.D, Z, ngon(18.8, z, 1.5, 12))
    m.box('mid', c, 0, 6, 0, 28, -20, 21); m.box('far', c, 0, 6, 0, 28, -20, 21)
    m.S.append(('Fiksator', [('x', P, 0, 6)], [('x', circ(18.8, z, 1.5), 0, 6) for z in (-9.5, 11)])); m.S.append(('Markirovka', [('y', rect(0.6, -2.6, 5.4, 4.1), 26, 27.2)], []))
    return m, {'w': 6.0, 'fixed': True}, []


def jumper(k, p=5.2):
    """Перемычка на k клемм 2,5 мм²: спинка p · (k − 1) + 3,4 (2 полюса — 8,6), толщина 4,1, глубина 19 с ножками; стоит в гнёздах d = 26,8."""
    m = PE(); w = p * (k - 1) + 3.4; o = '#e0602a'; zc = 2.5; f = 26.8      # ножки уходят в гнёзда на 13 мм — в сетке не строятся
    m.ext('near', o, [(f, zc - 1.6), (f + 4.6, zc - 1.6), (f + 6, zc - 0.9), (f + 6, zc + 0.9), (f + 4.6, zc + 1.6), (f, zc + 1.6)], 0, w, skip=(5,), sc=False)
    for i in range(1, k): x = 1.7 + p * (i - 0.5); m.flat('near', '#9c3f18', x - 0.15, x + 0.15, f + 6.05, zc - 0.85, zc + 0.85)
    m.box('mid', o, 0, w, f, f + 6, zc - 1.6, zc + 1.6); m.box('far', o, 0, w, f, f + 6, zc - 1.6, zc + 1.6)
    m.S.append(('Spinka', [('x', [(f, zc - 2.05), (f + 4.6, zc - 2.05), (f + 6, zc - 1.2), (f + 6, zc + 1.2), (f + 4.6, zc + 2.05), (f, zc + 2.05)], 0, w)], []))
    for i in range(k): x = 1.7 + p * i; m.S.append(('Nozhka%d' % (i + 1), [('y', rect(x - 1.1, zc - 0.4, x + 1.1, zc + 0.4), f - 13, f)], []))
    return m, {'w': round(w, 2), 'fixed': True, 'poles': k, 'pitch': p, 'x0': round(p / 2 - 1.7, 2)}, []


# ------------------------------------------------------------------ Г: открытая шина 8 × 12 на двух угловых изоляторах
SHO = {8: 77, 12: 105, 16: 133, 24: 189}      # число отверстий → A (длина шины, IEK 8×12 n/2; EKF sn0-125-n-2)


def sho(n):
    """Изолятор 29 × 15 × 15, ступень 9,3, отверстие Ø4,2; лапы наружу: L = A + 33, крепёж L1 = A + 18 (ЭРА: 8 → 110 / 95, 12 → 138 / 123, 16 → 166 / 151, 24 → 222 / 207); H = 29,3."""
    m = PE(); A = SHO[n]; L = A + 33; b0 = 16.5; xs = [b0 + 14 + 7 * i for i in range(n)]; top = 29.3
    for s in (0, 1):
        f = (lambda x: x) if s == 0 else (lambda x: L - x); R = 7.5
        arc = lambda cx, r, a0, a1, k: [(f(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / k))), r * math.sin(math.radians(a0 + (a1 - a0) * i / k))) for i in range(k + 1)]
        lows = arc(R, R, 90, 270, 24) + arc(21.5, R, -90, 90, 24); ccw = lambda P: P if D.area(P) > 0 else P[::-1]
        st_ = lambda r_: ccw(arc(R, r_, 90, 270, 10) + arc(21.5, r_, -90, 90, 10)); dk = lambda r_: ccw(arc(21.5, r_, 0, 337.5, 15)); w_ = ngon(f(R), 0, 3.7, 14)
        tube(m, 'ins', BLUE, st_(R), 0, st_(R), 8.7); tube(m, 'ins', BLUE, st_(R), 8.7, st_(R - 0.6), 9.3); m.panel('ins', BLUE, (0, -9.3, 0), X, Z, st_(R - 0.6), [(w_, 3.6, BLUE2, BLUE2)])      # лапа со скруглённой кромкой и колодцем
        tube(m, 'ins', BLUE, dk(R), 8.7, dk(R), 14.5); tube(m, 'ins', BLUE, dk(R), 14.5, dk(R - 0.5), 15); m.panel('ins', BLUE, (0, -15, 0), X, Z, dk(R - 0.5))
        C = ngon(f(R), 0, 3.3, 14); C2 = ngon(f(R), 0, 2.9, 14); tube(m, 'near', STEEL, C, 5.7, C, 7.3); tube(m, 'near', STEEL, C, 7.3, C2, 7.9); head(m, f(R), 0, 7.9, 2.9)      # крепёжный винт
        m.S.append(('Izolyator%d' % (s + 1), [('y', lows, 0, 9.3), ('y', circ(f(21.5), 0, R), 9.3, 15)], [('y', circ(f(R), 0, 2.1), 0, 9.3), ('y', circ(f(R), 0, 3.7), 5.7, 9.3)])); m.S.append(('Krepezh%d' % (s + 1), [('y', circ(f(R), 0, 3.3), 5.7, 7.9)], [('y', rect(f(R) - 3.3, -0.5, f(R) + 3.3, 0.5), 7.0, 7.9)]))
    m.B.setdefault(('pit', BLUE2), []).extend(m.B.pop(('ins', BLUE2)))
    big = lambda i: 3.75 if i in (0, n - 1) else 2.5; HO = [ngon(x, 21, big(i), 12) for i, x in enumerate(xs)]; b1 = b0 + A
    for s in (-1, 1):      # бока полосы со сквозными отверстиями
        P, T = D.earcut(rect(b0, 15.4, b1, 26.6), HO)
        for t_ in T: q = [(P[i][0], -P[i][1], 4.0 * s) for i in t_]; m.tri('near', BRASS, *(q if s < 0 else q[::-1]))
    for H_ in HO:
        for i in range(12): p, q = H_[i], H_[(i + 1) % 12]; m.quad('near', '#8a6d2a', (q[0], -q[1], -4), (q[0], -q[1], 4), (p[0], -p[1], 4), (p[0], -p[1], -4))
    pf = [(15, -3.6), (15.4, -4), (26.6, -4), (27, -3.6), (27, 3.6), (26.6, 4), (15.4, 4), (15, 3.6)]      # полоса с фасками 0,4
    for i in (0, 2, 3, 4, 6, 7): p, q = pf[i], pf[(i + 1) % 8]; m.quad('near', BRASS, (b0, -p[0], p[1]), (b1, -p[0], p[1]), (b1, -q[0], q[1]), (b0, -q[0], q[1]))
    for x, s in ((b0, 1), (b1, -1)):
        for i in range(1, 7): q = [(x, -pf[j][0], pf[j][1]) for j in (0, i, i + 1)]; m.tri('near', BRASS, *(q if s < 0 else q[::-1]))
    for x in (b0 + 5, b1 - 5):
        C = ngon(x, 0, 2.6, 12)
        for i in range(1, 11): m.tri('near', DARK, *[(p[0], -27.05, p[1]) for p in (C[0], C[i], C[i + 1])])
    for x in xs: C, C2 = ngon(x, 0, 3.1, 14), ngon(x, 0, 2.75, 14); tube(m, 'near', STEEL, C, 27, C, top - 0.4); tube(m, 'near', STEEL, C, top - 0.4, C2, top); head(m, x, 0, top, 2.75)
    m.S.append(('Shina', [('z', rect(b0, 15, b0 + A, 27), -4, 4)], [('z', circ(x, 21, 3.75 if i in (0, n - 1) else 2.5), -4, 4) for i, x in enumerate(xs)] + [('y', circ(x, 0, 2.6), 15, 27) for x in (b0 + 5, b0 + A - 5)]))
    for i, x in enumerate(xs): m.S.append(('Vint%d' % (i + 1), [('y', circ(x, 0, 3.1), 27, top)], [('y', rect(x - 3.1, -0.45, x + 3.1, 0.45), top - 1.2, top)]))
    for a in (0, L - 29): m.box('mid', BLUE, a, a + 29, 0, 12, -7.5, 7.5)
    m.box('mid', BRASS, b0, b0 + A, 15, 28, -4, 4); m.box('far', BRASS, 0, L, 0, 28, -6, 6)
    P = D.screws(xs, 27) + [term('w%d' % (i + 1), x, 21, -4, [0, 0, 1], 3.75 if i in (0, n - 1) else 2.5, 'отверстие провода %d: снизу (или сверху) сквозь шину' % (i + 1), i) for i, x in enumerate(xs)]
    P += [{'id': 'f%d' % (i + 1), 's': 'mount', 'd': 4.2, 'p': [x, 0, 0], 'dir': [0, 1, 0], 'align': False, 'mirrorX': False, 'n': 'крепление изолятора к стенке'} for i, x in enumerate((7.5, L - 7.5))]
    return m, {'w': L, 'mount': 'back', 'roles': ['N', 'PE'], 'strip': {'n': n, 'pitch': 7, 'w': L, 'face': 27, 'bd': top, 'bh': 15, 'stand': 15}, 'bd': top, 'bh': 15, 'bar': [b0, b0 + A, 15, 27, 4], 'fix': [7.5, L - 7.5], 'print': {'z': [-7.5, 7.5], 'q': [[11.4, -2, 9.3, 14, 2, 9.3]]}, 'marks': marks(7.5, (12.7, -0.8, 1.7, '{роль}', 1, 0.5)), 'art': 'ЭМ-ШО-{роль}-%d' % n, 'wire': [2.5, 25]}, P, n


# ------------------------------------------------------------------ рейка ТН 35 × 7,5
def rail35():
    """Рейка 35 × 27 × 7,5, лист 1, R0,8, отверстия 15 × 6,2 с шагом 25 (чертёж РМ-35/7,5). Часть near — период 25 мм с отверстием, plain — 1 мм гладкой полосы (тянется по x до торца), cap — торец листа при x = 0.
    y = 0 — плоскость полок, к которой прижаты аппараты; дно полосы на d = −6,5 (лицо), зад −7,5."""
    m = PE(); Zc = '#aeb4b8'; ar = lambda cz, cd, r, a0, a1, k=2: [(cd + r * math.sin(math.radians(a0 + (a1 - a0) * i / k)), cz + r * math.cos(math.radians(a0 + (a1 - a0) * i / k))) for i in range(k + 1)]
    fr = lambda k=2: [(0, 17.5)] + ar(14.3, -1.8, 1.8, 90, 180, k) + ar(11.7, -5.7, 0.8, 0, -90, k - 1 if k == 2 else k)      # лицевая линия верхней половины: полка, гиб R1,8, стенка, гиб R0,8
    bk_ = lambda k=2: [(-1, 17.5)] + ar(14.3, -1.8, 0.8, 90, 180, k) + ar(11.7, -5.7, 1.8, 0, -90, k - 1 if k == 2 else k)
    U = fr(); A = U + [(d, -z) for d, z in U[::-1]]; lo = len(U) - 1
    def strip(st, x0, x1):
        for i in range(len(A) - 1):
            if st == 'near' and i == lo: continue
            m.quad(st, Zc, (x0, -A[i + 1][0], A[i + 1][1]), (x1, -A[i + 1][0], A[i + 1][1]), (x1, -A[i][0], A[i][1]), (x0, -A[i][0], A[i][1]))
        for s in (1, -1): q = [(x0, 0, 17.5 * s), (x1, 0, 17.5 * s), (x1, 1, 17.5 * s), (x0, 1, 17.5 * s)]; m.quad(st, Zc, *(q if s > 0 else q[::-1]))
    strip('near', 0, 25); strip('plain', 0, 1); zb = A[lo][1]
    sl = lambda k: [(12.5 + 4.4 + 3.1 * math.cos(math.radians(-90 + 180 * i / k)), 3.1 * math.sin(math.radians(-90 + 180 * i / k))) for i in range(k + 1)] + [(12.5 - 4.4 - 3.1 * math.cos(math.radians(-90 + 180 * i / k)), -3.1 * math.sin(math.radians(-90 + 180 * i / k))) for i in range(k + 1)]
    m.panel('near', Zc, (0, 6.5, 0), X, Z, rect(0, -zb, 25, zb), [(sl(4), 1.0, '#8d9397', None)])
    B = bk_() + [(d, -z) for d, z in bk_()[::-1]]
    for i in range(len(A) - 1): m.quad('cap', '#9aa0a4', (0, -A[i][0], A[i][1]), (0, -A[i + 1][0], A[i + 1][1]), (0, -B[i + 1][0], B[i + 1][1]), (0, -B[i][0], B[i][1]))
    C = [(0, 17.5), (0, 12.8), (-6.5, 12.5), (-6.5, -12.5), (0, -12.8), (0, -17.5)]
    for p, q in zip(C, C[1:]): m.quad('mid', Zc, (0, -q[0], q[1]), (25, -q[0], q[1]), (25, -p[0], p[1]), (0, -p[0], p[1]))
    m.flat('far', Zc, 0, 25, 0, -17.5, 17.5)
    f_, b_ = fr(8), bk_(8); sec = f_ + [(d, -z) for d, z in f_[::-1]] + [(d, -z) for d, z in b_] + b_[::-1]
    m.S.append(('Reyka', [('x', sec, 0, 200)], [('y', [(x + 25 * i, z) for x, z in sl(12)], -8, -6) for i in range(8)]))
    return m, {'w': 25, 'mod': 1, 'fixed': True, 'pitch': 25, 'H': 35, 'h': 7.5, 't': 1, 'slot': [15, 6.2], 'art': 'ЭМ-DIN-35', 'cut': 'near × n периодов, остаток — plain с растяжением по x, торцы — cap (второй зеркально)'}, []


W_ = 'WAGO TOPJOB S, паспорт '
IT = {}      # id → (название, построитель → (модель, meta, порты), источник, предел треугольников)
for _n in BQ: IT['em-bk-b%d' % _n] = ('Клеммный блок быстрозажимной, %d мест' % _n, (lambda n=_n: bq(n)[:3]), 'Hager KN%02d: %d × 33 × 34 (паспорт), вход провода — инструкция 6KN00200c; форма — фото' % (_n, BQ[_n]), 200 * _n)
for _i, (_s, _c, _t, _w) in KL.items():
    def _f(c=_c, s=_s, wr=_w):
        m, w, P = kl(c); F = c['face']; k0, k1 = c['mk']; return m, {'print': {'z': [k0, k1], 'q': [[0.7, k0 + 0.3, F + 0.5, w - 0.7, k1 - 0.3, F + 0.5]]}, 'marks': marks(k1, (w / 2, k0 + 2.7, 2.4, '{n}', 1, 0.5), (w / 2, k0 + 0.7, 1.0 if w < 6 else 1.2, '{роль} ' + s, 0, 0.5), c=INK), 'w': w, 'fixed': True, 'art': 'ЭМ-КЛ-{роль}-' + s, 'sec': float(s.replace(',', '.')), 'wire': wr, 'z': [min(p[1] for p in c['prof']), max(p[1] for p in c['prof'])], 'bd': max(p[0] for p in c['prof'])}, P
    IT[_i] = ('Клемма на рейку, %s мм²' % _s, _f, W_ + _t + '; контур — фото паспорта в масштабе размерных линий' + ('; наружный контур растянут с 2,5 мм² по размерам 57,4 / 24,8' if _i == 'em-kl-60' else ''), 900)
    IT[_i.replace('kl-', 'kl-kr-')] = ('Крышка торцевая для клемм %s мм²' % _s, (lambda c=_c, i=_i: cover(c, i)), W_ + ('2002-1291: 0,8 × 48,3 × 28,9' if _i == 'em-kl-25' else '2002-1291 (толщина 0,8); контур — по клемме, отступы как у 2,5 мм² (оценка)'), 250)
IT['em-kl-fix'] = ('Фиксатор концевой на рейку', stop, 'WAGO, паспорт 249-116: 6 × 45 × 28,2', 250)
for _k in (2, 3, 5, 10): IT['em-kl-pm-%d' % _k] = ('Перемычка на %d клемм%s 2,5 мм²' % (_k, 'ы' if _k < 5 else ''), (lambda k=_k: jumper(k)), W_ + '2002-402: 8,6 × 4,1 × 19 (2 полюса); остальные — шагом 5,2', 250)
for _n in SHO: IT['em-sho-%d' % _n] = ('Шина открытая на изоляторах, %d отверстий' % _n, (lambda n=_n: sho(n)[:3]), IEK + ' (ШНИ-8×12-%d-У2: H 29,3; A %d); ' % (_n, SHO[_n]) + ERA + ', рис. 3 и таблица (L, L1, 15, 29); головка винта Ø6,2 — оценка', 150 * _n + 800)


IT['em-rail-35'] = ('DIN-рейка 35 × 7,5 перфорированная', rail35, 'РМ-35/7,5, чертёж изготовителя (ГОСТ IEC 60715-2021): 35 × 27 × 7,5, лист 1, R0,8, отверстия 15 × 6,2, шаг 25', 60)


def build(ident, d):
    name, fn, src, lim = IT[ident]; m, meta, P = fn(); os.makedirs(d, exist_ok=True)
    role = ident != 'em-rail-35' and (ident[:6] != 'em-kl-' or ident in KL); fin = {k: v for k, v in {**FIN, 'aeb4b8': 'semi'}.items() if any(c == '#' + k for _, c in m.B)}; meta.update({'fin': fin} if fin else {})
    meta.setdefault('mod', 1 if 'rail' in meta else round(meta['w'] / 17.5, 2))
    if role: meta['colors'] = {k: v for k, v in (COL if ident in KL else BCOL).items()}
    if ident != 'em-rail-35':      # части по материалу: met — металл (блеск meta.fin), wht — белая вставка и планка, near — тёмное и мелочь
        for st, c in list(m.B):
            nn = 'met' if st == 'near' and c[1:] in FIN else 'wht' if st == 'near' and c in (WHT, '#f7f8f4', '#dfe0d9', '#c9cbc3', '#c3c5bd', '#a9aba3', '#d3d7d6') else None
            if nn and 'mid' in {s for s, _ in m.B}: m.B.setdefault((nn, c), []).extend(m.B.pop((st, c)))
    m.write(d, {'id': ident, 'type': 'din', 'name': name, 'src': src, 'ports': P, 'meta': meta, 'tags': {'ins': 'Корпус' if 'sho' not in ident else 'Изолятор шины', 'pit': 'Корпус' if 'sho' not in ident else 'Изолятор шины', 'acc': 'Корпус', 'str': 'Корпус', 'leg': 'Корпус', 'met': 'Шина и винты', 'wht': 'Корпус'}})
    for f in ('model.json', 'model.obj'): t = open(d + '/' + f).read().replace('tools/sc-din.py', 'tools/sc-pe.py'); open(d + '/' + f, 'w').write(t)
    return m, meta, lim


if __name__ == '__main__':
    A = sys.argv[1:]; opt = lambda k: A[A.index(k) + 1] if k in A else None
    base = opt('--out') or D.ROOT + '/models/src/electrical/din'; only = opt('--only').split(',') if opt('--only') else None; step = opt('--step'); bad = 0
    if '--check' in A:      # файлы в репозитории = таблица скрипта
        import filecmp, tempfile
        with tempfile.TemporaryDirectory() as t:
            for i in IT:
                build(i, t + '/' + i); r = [f for f in ('model.obj', 'model.mtl', 'model.json') if not (os.path.exists('%s/%s/%s' % (base, i, f)) and filecmp.cmp('%s/%s/%s' % (t, i, f), '%s/%s/%s' % (base, i, f), False))]
                if r: bad += 1; print(i, 'отличается:', ', '.join(r))
        print('sc-pe: %d моделей, расхождений %d' % (len(IT), bad)); sys.exit(1 if bad else 0)
    if step: os.makedirs(step, exist_ok=True)
    for i in IT:
        if only and i not in only: continue
        d = base + '/' + i; m, meta, lim = build(i, d); c = sum(m.count(s) for s in NEAR); bad += c > lim
        q = [p for (s, _), T in m.B.items() if s in NEAR for t in T for p in t]; bb = [round(max(p[k] for p in q) - min(p[k] for p in q), 2) for k in range(3)]
        n = (meta.get('strip') or {}).get('n'); print('%-12s %-42s %5d%s  %s%s' % (i, IT[i][0], c, ' (%d на место)' % (c / n) if n else '', bb, '  !!! предел %d' % lim if c > lim else ''))
        if '--sc' in A: print('   ', (m.solid(d, step) or '').splitlines()[:1])
    sys.exit(1 if bad else 0)
