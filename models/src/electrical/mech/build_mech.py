#!/usr/bin/env python3
"""Механизм розетки 2К+З Schneider Electric AtlasDesign (ATN00••43, винтовые клеммы) для Контура: тело по сечениям векторного чертежа каталога и ГОСТ 7396.1-89 (С2а).
Запуск:  python3 -I models/src/electrical/mech/build_mech.py <рабочая папка>     (нужен пакет solidcraft)
Пишет <папка>/atlas-socket.obj, .step, .sc; в библиотеку OBJ переносит tools/sc-obj.js (docs/MODELS.md, карточка «Механизм розетки»).

Построение — в координатах вида спереди: X вправо, Z вверх, глубина d от плоскости отделки в стену (лицо d = −12, зад d = 30).
Оси модели, мм: x = −X (смотрящий из комнаты видит модель спереди), y — из стены в комнату (y = −d), z — вверх; плоскость отделки (низ суппорта) y = 0.
Источники размеров: [Ч] подписано на чертеже, [Г] ГОСТ, [В] снято с вектора чертежа (±0,2), [У] условно (вида сзади у производителя нет) — список в MISSING-so1.md.
"""
import math
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'backbox'))
import solidcraft as sc  # noqa: E402
from build_backbox import Builder, MeshBuilder, poly, rd, rrect  # noqa: E402

NAME = 'atlas-socket'
FRONT, BACK = 12, 30          # [Ч] вылет и глубина за суппортом
FLOOR = 17.5 - FRONT          # [Г] глубина гнезда 17,5 → дно на d = 5,5


class Mech:
    """Общая часть двух построителей: призмы по глубине в координатах вида спереди и призмы вдоль X."""
    NC = 24                   # граней мелких окружностей сетки

    def prism_y(self, segs, d0, d1, nm=None, taper=0):
        """Призма: контур (X, Z) от глубины d0 до d1; taper — уклон стенок к лицу, градусы."""
        nm = nm or self.name()
        self.sketch({'origin': [0, rd(-d1), 0], 'x_dir': [-1, 0, 0], 'y_dir': [0, 0, 1]}, segs, nm)
        self.d.cmd.solid.extrude(distance=rd(d1 - d0), operation='new', body_name=nm, **({'taper': rd(taper)} if taper else {}))
        return nm

    def prism_back(self, segs, d0, d1, inset, nm=None):
        """Призма от глубины d0 вглубь до d1, к концу контур сужается на inset (скругление спинки)."""
        nm = nm or self.name()
        self.sketch({'origin': [0, rd(-d0), 0], 'x_dir': [1, 0, 0], 'y_dir': [0, 0, 1]}, [mirror(s) for s in segs], nm)
        self.d.cmd.solid.extrude(distance=rd(d1 - d0), operation='new', body_name=nm, taper=rd(-math.degrees(math.atan2(inset, d1 - d0))))
        return nm

    def prism_x(self, P, x0, x1, nm=None):
        """Призма вдоль X: контур [(Z, d)…]."""
        nm = nm or self.name()
        self.sketch({'origin': [rd(x0), 0, 0], 'x_dir': [0, 0, 1], 'y_dir': [0, -1, 0]}, poly(P), nm)
        self.d.cmd.solid.extrude(distance=rd(x1 - x0), operation='new', body_name=nm)
        return nm

    def prism_z(self, P, z0, z1, nm=None):
        """Призма вдоль Z: контур [(X, d)…]."""
        nm = nm or self.name()
        self.sketch({'origin': [0, 0, rd(z0)], 'x_dir': [-1, 0, 0], 'y_dir': [0, -1, 0]}, poly(P), nm)
        self.d.cmd.solid.extrude(distance=rd(z1 - z0), operation='new', body_name=nm)
        return nm

    def box(self, x0, x1, z0, z1, d0, d1, nm=None):
        return self.prism_y(poly([(x0, z0), (x1, z0), (x1, z1), (x0, z1)]), d0, d1, nm)

    def cyl(self, x, z, r, d0, d1, nm=None, taper=0):
        return self.prism_y(self.circ(x, z, r), d0, d1, nm, taper)

    def join(self, t, *T):
        return self.op('join', t, list(T))

    def cut(self, t, *T):
        for k in T:
            self.op('cut', t, [k])
        return t


class Solid(Mech, Builder):
    def circ(self, x, z, r):
        return [('C', (x, z), r)]


class Mesh(Mech, MeshBuilder):
    N = 56

    def circ(self, x, z, r, n=None):
        n = n or (self.N if r > 10 else self.NC if r > 2 else 10)
        return poly([(x + r * math.cos(2 * math.pi * k / n), z + r * math.sin(2 * math.pi * k / n)) for k in range(n)])


def mirror(s):
    """Контур для плоскости с осью x модели: X → −X."""
    f = lambda p: (-p[0], p[1])
    if s[0] == 'L':
        return ('L', f(s[1]), f(s[2]))
    if s[0] == 'C':
        return ('C', f(s[1]), s[2])
    return ('A', f(s[1]), f(s[2]), f(s[3]), not s[4])


def rot(P, k):
    """Поворот точек на k четвертей по часовой стрелке (вид спереди)."""
    for _ in range(k % 4):
        P = [(z, -x) for x, z in P]
    return P


def ribbon(C, t):
    """Полоса толщины t вокруг ломаной C — замкнутый контур."""
    L, R = [], []
    for i, p in enumerate(C):
        a, b = C[max(0, i - 1)], C[min(len(C) - 1, i + 1)]
        u = [(p[0] - a[0], p[1] - a[1]), (b[0] - p[0], b[1] - p[1])]
        u = [(x / (math.hypot(x, y) or 1), y / (math.hypot(x, y) or 1)) for x, y in u]
        if i == 0:
            u[0] = u[1]
        if i == len(C) - 1:
            u[1] = u[0]
        n = (-(u[0][1] + u[1][1]), u[0][0] + u[1][0])
        l = math.hypot(*n)
        c = (n[0] * -u[0][1] + n[1] * u[0][0]) / l
        k = t / 2 / l / c
        L.append((p[0] + n[0] * k, p[1] + n[1] * k))
        R.append((p[0] - n[0] * k, p[1] - n[1] * k))
    return L + R[::-1]


def arcpts(cx, cz, r, a0, a1, n):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def slot_outline():
    """Верхний дуговой паз суппорта [В]: ширина 3,2 на радиусе 30,1, конец слева — полукруг, справа — головка Ø6,1 с центром на 13,7° от оси."""
    r0, r1, k = 28.5, 31.7, 90 - 13.7
    kc = ((r0 + r1) / 2 * math.cos(math.radians(k)), (r0 + r1) / 2 * math.sin(math.radians(k)))
    e = 100.0
    ec = ((r0 + r1) / 2 * math.cos(math.radians(e)), (r0 + r1) / 2 * math.sin(math.radians(e)))
    arc = arcpts(0, 0, r1, 80.5, e, 5) + arcpts(ec[0], ec[1], 1.6, e, e + 180, 7)[1:-1] + arcpts(0, 0, r0, e, 81.5, 5)
    # головка: от внутренней кромки паза вокруг центра к наружной
    a0 = math.degrees(math.atan2(arc[-1][1] - kc[1], arc[-1][0] - kc[0]))
    a1 = math.degrees(math.atan2(arc[0][1] - kc[1], arc[0][0] - kc[0]))
    R = 3.05
    s, f = (a0 % 360) + 12, (a1 % 360) + 360 - 12
    return arc + arcpts(kc[0], kc[1], R, s, f, 14)


def build(B):
    """Тела механизма; возвращает имена частей."""
    # ---------- накладка □55,5 [В], лицо d = −12 [Ч]
    B.prism_y(rrect(0, 0, 55.5, 55.5, 1.2), -11.6, -1.2, 'cover')
    B.join('cover', B.prism_y(rrect(0, 0, 55.5, 55.5, 1.2), -FRONT, -11.6, taper=-45))
    B.cut('cover', B.prism_y(rrect(0, 0, 53.1, 53.1, 0.6), -10.2, -1), B.cyl(0, 0, 20.3, -13, -10))
    for x in (-15.8, 15.8):                                   # восемь выступов по бокам, прижимают рамку [В]
        for k in range(4):
            P = rot([(x - 1.05, 27), (x + 1.05, 27), (x + 0.6, 27.95), (x - 0.6, 27.95)], k)
            B.join('cover', B.prism_y(poly(P), -5.4, -2.7))
    B.cut('cover', B.box(-29, -26, -3.4, 3.4, -3.3, -1), B.box(26, 29, -3.4, 3.4, -3.3, -1))   # место головок винтов коробки [У]
    for k in range(4):                                        # места зацепов рамки (x 7,0…17,2, d −2,6…−1,6 — build_frames.py): рамка входит под накладку
        for sx in (1, -1):
            B.cut('cover', B.prism_y(poly(rot([(sx * 6.7, 23.2), (sx * 17.5, 23.2), (sx * 17.5, 29), (sx * 6.7, 29)], k)), -2.7, -1))

    # ---------- гнездо: вход Ø39,8, стенка до Ø38 у дна [В, Г 39±1], глубина 17,5 [Г]
    well = B.solid([(20.3, -FRONT), (20.3, -10.2)], 'well')
    B.join(well, B.solid([(21, -10.2), (21, 7.5)]))
    B.cut(well, B.solid([(19.95, -FRONT - 0.05), (19.6, -11.6), (19.35, -10.9), (19.0, FLOOR)]))
    for sx in (1, -1):                                        # рёбра: 33 мм между ними [Г 33,5−0,8], паз 5,2, выше дна на 15 [Г]
        for sz in (1, -1):
            P = [(16.5, 3.2), (16.65, 2.75), (17.1, 2.6)] + arcpts(0, 0, 20.1, 7.4, 34.8, 6)
            P = [(sx * x, sz * z) for x, z in P]
            B.join(well, B.prism_y(poly(P), -9.1, FLOOR + 0.5), B.prism_y(poly(P), -9.5, -9.1, taper=-45))
    for sx in (1, -1):                                        # отверстия Ø5,6 с фаской Ø7,0, 19 мм между [Г, В]
        B.cut(well, B.cyl(sx * 9.5, 0, 2.8, FLOOR - 1, 8), B.cyl(sx * 9.5, 0, 2.8, FLOOR - 0.001, FLOOR + 0.7, taper=45))
    B.cut(well, B.cyl(0, -8.7, 2.9, FLOOR - 1, 8))            # винт накладки на 8,7 ниже центра [В]
    for sz in (1, -1):                                        # Т-образные окна заземляющих контактов [В]
        B.cut(well, B.box(-1.98, 1.98, *sorted((sz * 14.05, sz * 17.5)), FLOOR - 1, 8), B.box(-3.45, 3.45, *sorted((sz * 17.4, sz * 18.8)), FLOOR - 1, 8))

    # ---------- тёмные полости за отверстиями и сами контакты
    B.cyl(9.5, 0, 3.4, 7.5, 14, 'cav')
    cav2 = B.cyl(-9.5, 0, 3.4, 7.5, 14, 'cavL')
    B.cut('cav', B.cyl(9.5, 0, 3.0, 7.4, 13.6))
    B.cut(cav2, B.cyl(-9.5, 0, 3.0, 7.4, 13.6))
    parts = ['cover', 'well', 'cav', (cav2, 'cav')]
    n = 0
    for sx in (1, -1):                                        # две губки в каждом отверстии [В]
        for sj in (1, -1):
            C = [(0.45, 2.45), (1.75, 0.3), (1.75, -0.3), (0.45, -2.45)]
            P = ribbon([(sx * 9.5 + sj * x, z) for x, z in C], 0.55)
            n += 1
            parts.append((B.prism_y(poly(P), 7.6, 13.5, 'sleeve%d' % n), 'sleeve'))
    # заземляющие контакты: 14,25 мм от оси [Г 14,5−0,5], загиб R3,5 [Г], язычок 2,4, полка 4,0 [В]
    for sz in (1, -1):
        C = [(18.15 - 3.5 * math.cos(math.radians(a)), -5.4 - 3.5 * math.sin(math.radians(a))) for a in (80, 64, 48, 32, 16, 0)]
        top = [(19.0, -8.9)] + C + [(14.65, -1.6), (15.2, -0.4)]
        low = [(14.65, -2.4), (14.65, -1.6), (16.6, 2.0), (16.6, 8.3)]
        t = B.prism_x([(sz * z, d) for z, d in ribbon(top, 0.8)], -1.2, 1.2)
        q = B.prism_x([(sz * z, d) for z, d in ribbon(low, 0.8)], -1.98, 1.98, 'earth' + ('T' if sz > 0 else 'B'))
        parts.append((B.join(q, t), 'earth'))
    # винт накладки: Ø5,5, шлиц под 45° и крест [В]
    B.cyl(0, -8.7, 2.75, 5.7, 7.6, 'screw')
    B.join('screw', B.cyl(0, -8.7, 1.5, 7.5, 12))
    r2 = math.sqrt(0.5)
    bar = lambda l, w, s: poly([((u + s * v) * r2, -8.7 + (v - s * u) * r2) for u, v in ((-l, -w), (l, -w), (l, w), (-l, w))])
    B.cut('screw', B.prism_y(bar(4, 0.42, 1), 5, 6.6), B.prism_y(bar(1.9, 0.4, -1), 5, 6.9))
    parts.append('screw')
    # тёмное дно шлица: иначе прямо спереди шлиц не виден
    slot = B.prism_y(bar(2.6, 0.4, 1), 6.5, 6.62, 'slot')
    parts.append((B.join(slot, B.prism_y(bar(1.88, 0.38, -1), 6.5, 6.62)), 'cav'))

    # ---------- суппорт □71 × 1,0, углы R5 [Ч, В]
    sup = B.prism_y(rrect(0, 0, 71, 71, 5), -1, 0, 'support')
    B.cut(sup, B.cyl(0, 0, 22.6, -2, 1))
    for k in range(4):
        B.cut(sup, B.prism_y(poly(rot(slot_outline(), k)), -2, 1))
        B.cut(sup, B.cyl(*rot([(31.5, 31.5)], k)[0], 2.0, -2, 1))
        for x in (-24.3, 24.3):                               # прорези 1,4 × 3,2 на ±24,3 [В]
            P = [(x - 0.7, 36), (x - 0.7, 32.7), (x - 0.3, 32.3), (x + 0.3, 32.3), (x + 0.7, 32.7), (x + 0.7, 36)]
            B.cut(sup, B.prism_y(poly(rot(P, k)), -2, 1))
        # выдавленное ребро 45,6 × 1,5 [В], высота 0,5 (вид сбоку)
        P = arcpts(22.05, 33.65, 0.75, -90, 90, 4) + arcpts(-22.05, 33.65, 0.75, 90, 270, 4)
        B.join(sup, B.prism_y(poly(rot(P, k)), -1.5, -1, taper=-38))
    for sx in (1, -1):                                        # вырезы под распорные лапки [У]
        B.cut(sup, B.box(*sorted((sx * 21, sx * 25.9)), -1.8, 1.8, -2, 1))
        for sz in (1, -1):
            B.cut(sup, B.box(*sorted((sx * 21, sx * 27.2)), *sorted((sz * 2.9, sz * 4.5)), -2, 1))
    parts.append('support')

    # ---------- корпус сзади: ширины и глубины — вид сбоку [В], в плане — условно [У]
    body = B.solid([(22.3, -1.6), (22.3, 7.7), (21.6, 8.5)], 'body')
    B.cut(body, B.solid([(21.15, -2), (21.15, 7.6)]))
    for sx in (1, -1):                                        # направляющие лапок
        for sz in (1, -1):
            b = B.box(*sorted((sx * 17.8, sx * 22.6)), *sorted((sz * 5.6, sz * 9.2)), -0.1, 10)
            B.cut(b, B.solid([(21.15, -2), (21.15, 7.6)]))
            B.join(body, b)
    B.join(body, B.prism_y(rrect(0, -1.5, 29, 27, 2), 8.4, 14.4), B.prism_y(rrect(0, 0, 29, 32, 2), 14.3, 15.8))
    for x in (-9.9, 9.9):                                     # колодцы контактов
        B.join(body, B.cyl(x, 12.2, 3.4, 8.4, 14.4))
    B.join(body, B.prism_y(rrect(0, 0, 28.4, 30, 3), 15.7, 23.7), B.prism_y(rrect(0, 0, 33, 30, 4), 23.6, 27.0), B.prism_back(rrect(0, 0, 33, 30, 4), 27.0, 28.4, 0.6), B.prism_back(rrect(0, 0, 31.8, 28.8, 3.4), 28.4, 29.7, 2.2))
    for sx in (1, -1):                                        # место лапок по бокам корпуса
        B.cut(body, B.box(*sorted((sx * 12.6, sx * 18)), -6.2, 6.2, 8.6, 24.4))
        B.cut(body, B.cyl(sx * 9.5, 0, 3.5, 7, 14.1))
        B.cut(body, B.cyl(sx * 10.2, -9.5, 1.6, 27.5, 31))    # технологические отверстия спинки [У]
    B.cut(body, B.box(-3.45, 3.45, 13.9, 18.9, 7, 8.4), B.box(-3.45, 3.45, -18.9, -13.9, 7, 8.4), B.cyl(0, -8.7, 1.7, 7, 12.2))
    # держатель заземляющей шины по центру и его хвост
    B.join(body, B.prism_z([(-5, 12), (5, 12), (5, 24), (4.2, 25), (-4.2, 25), (-5, 24)], 11, 17.4), B.prism_z([(-3.3, 24.5), (3.3, 24.5), (3.3, 28.4), (-3.3, 28.4)], 12, 16.2))
    for sx in (1, -1):                                        # карманы клемм с окном [В — вид сбоку]
        P = [(5.6, 15.7), (6.1, 20.4), (6.9, 21.8), (8, 22.3), (11.4, 22.3), (12.4, 21.8), (13.1, 20.4), (13.6, 15.7)]
        B.join(body, B.prism_z([(sx * x, d) for x, d in P], 14, 18.6))
        P = [(7.4, 15.75), (8.1, 19.4), (8.8, 20.4), (10.4, 20.4), (11.1, 19.4), (11.8, 15.75)]
        B.cut(body, B.prism_z([(sx * x, d) for x, d in P], 15, 19))
    for x0, x1 in ((-10, -6), (-2.3, 2.8), (5.2, 9.7)):       # рельефная маркировка — плашки [В]
        B.join(body, B.box(x0, x1, 2.0, 3.6, 29.6, BACK))
    parts.append('body')

    # ---------- клеммы: зажим и винт в окне кармана [У]
    for i, sx in enumerate((1, -1)):
        t = B.box(*sorted((sx * 8.2, sx * 11.0)), 14.9, 15.7, 15.9, 19.2, 'term%d' % i)
        c = B.prism_z(rngpts(sx * 9.6, 17.5, 1.35, 12), 15.6, 16.8)
        B.cut(c, B.prism_z([(sx * 9.6 - 1.5, 17.25), (sx * 9.6 + 1.5, 17.25), (sx * 9.6 + 1.5, 17.75), (sx * 9.6 - 1.5, 17.75)], 16.3, 17))
        parts.append((B.join(t, c), 'term'))
    # заземляющая шина поверх держателя [В — вид сбоку]
    parts.append((B.box(-2.95, 2.95, 17.4, 18.2, 8.6, 17.2, 'strap'), 'earth'))

    # ---------- распорные лапки: контур — вид сбоку [В], ширина и ход — [У]
    P = [(16, 10), (24.5, 10), (26.6, 12.4), (26.5, 16), (26.1, 20.3), (26.5, 20.9), (25.6, 21.3), (24.8, 22), (20.8, 23.2), (19.7, 22.7), (19.1, 21.3), (13.1, 23.2), (14.7, 15.8), (15.8, 12.5), (16, 12.5)]
    W = [(18, 16.5), (20, 15.2), (22, 14.8), (23.8, 15.2), (23.8, 16.4), (21, 16.4), (17.6, 18.8), (16.4, 18.6)]
    P, W = ([(x, d * 1.024) for x, d in q] for q in (P, W))   # вид сбоку короче подписанных 30 мм в 1,024 раза
    for i, sx in enumerate((1, -1)):
        T = []
        for z0, z1 in ((4, 5), (-5, -4)):
            c = B.prism_z([(sx * x, d) for x, d in P], z0, z1, 'claw%d%d' % (i, z0 > 0))
            T.append(B.cut(c, B.prism_z([(sx * x, d) for x, d in W], z0 - 1, z1 + 1)))
        web = [(26.45, 13), (26.35, 16), (25.95, 20.3), (25.3, 21.4)]
        w = B.prism_z([(sx * x, d) for x, d in ribbon([(x - 0.35, d) for x, d in web], 0.6)], -4.2, 4.2)
        parts.append((B.op('join', T[0], [w, T[1]]), 'claw'))
        for j, sz in enumerate((1, -1)):                      # отгибы суппорта под 45° и зацепы у плоскости отделки
            z = sorted((sz * 3.0, sz * 4.4))
            g = B.prism_z([(sx * x, d) for x, d in ribbon([(22.95, 0.05), (22.95, 2.3), (27.3, 6.8)], 0.7)], z[0], z[1], 'tab%d%d' % (i, j))
            B.join(g, B.prism_z([(sx * x, d) for x, d in ((22.7, 0.05), (28.2, 0.05), (28.4, 1.4), (22.7, 0.9))], z[0], z[1]))
            parts.append((g, 'support'))
        s = B.cyl(sx * 24.15, 0, 2.2, -2.2, -1, 'cscrew%d' % i)
        B.join(s, B.cyl(sx * 24.15, 0, 1.55, -1.1, 19))
        B.cut(s, B.box(sx * 24.15 - 3, sx * 24.15 + 3, -0.35, 0.35, -3, -1.6))
        parts.append((s, 'cscrew'))
        # винты крепления к стойкам подрозетника: 60 мм между осями [В], головка [У]
        m = B.cyl(sx * 30, 0, 2.6, -2.4, -1, 'mscrew%d' % i)
        B.join(m, B.cyl(sx * 30, 0, 1.25, -1.1, 9.6))
        B.cut(m, B.box(sx * 30 - 1.8, sx * 30 + 1.8, -0.35, 0.35, -3, -1.7), B.box(sx * 30 - 0.35, sx * 30 + 0.35, -1.8, 1.8, -3, -1.7))
        parts.append((m, 'mscrew'))
    return parts


def rngpts(cx, cz, r, n):
    return [(cx + r * math.cos(2 * math.pi * k / n), cz + r * math.sin(2 * math.pi * k / n)) for k in range(n)]


if __name__ == '__main__':
    out = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '/tmp/so1/sc')
    os.makedirs(out, exist_ok=True)
    base = os.path.join(out, NAME)
    for cls in ((Mesh,) if 'mesh' in sys.argv else (Mesh, Solid)):
        with sc.headless(allow_paths=[out]) as d:
            parts = build(cls(d))
            names = {p[0]: p[1] for p in parts if isinstance(p, tuple)}
            if cls is Solid:
                d.cmd.file.save_as(path=base + '.sc')
                d.cmd.file.export(path=base + '.step', format='step')
                continue
            d.cmd.file.export_obj(path=base + '.obj', chord=0.05, curved_faces='chord', flat_faces='compact')
    # несколько тел одной части — под одним именем (sc-obj.js даёт материал по имени тела): грани собираются по частям
    V, F, cur = [], {}, None
    for l in open(base + '.obj', encoding='utf-8'):
        if l[:2] in ('o ', 'g '):
            b = re.sub(r' \(\d+\)$', '', l[2:].strip())
            cur = names.get(l[2:].strip(), names.get(b, b))
        elif l.startswith('v '):
            V.append(l.rstrip())
        elif l.startswith('f '):
            F.setdefault(cur, []).append('f ' + ' '.join(t.split('/')[0] for t in l.split()[1:]))
    with open(base + '.obj', 'w', encoding='utf-8') as f:
        f.write('\n'.join(V) + '\n')
        for k, L in F.items():
            f.write('o ' + k + '\n' + '\n'.join(L) + '\n')
    print({k: len(L) for k, L in F.items()}, 'всего', sum(map(len, F.values())))
