#!/usr/bin/env python3
"""Механизмы Systeme Electric (Schneider Electric) AtlasDesign, кроме силовой розетки: выключатели, слаботочка, USB, диммер, термостат, аксессуары.
Запуск:  MECH=<папка с build_mech.py> python3 -I build_atlas.py <рабочая папка> [id …] [mesh]     (нужен пакет solidcraft)
Пишет <папка>/<id>.obj (сетка своих частей) и <id>[-вариант].step (механизм в сборе с общим суппортом). Данные записей — atlas_data.py.

Координаты построения — как в build_mech.py: X вправо (вид спереди), Z вверх, d — глубина от плоскости отделки в стену (в комнату d < 0).
Оси модели: x = −X, y = −d, z вверх. Источники: [Ч] подписано, [В] промер чертежа каталога, [Ф] промер фото, [У] условно — MISSING-at1.md.
"""
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
for p in (os.path.join(HERE, '..', 'backbox'), HERE, os.environ.get('MECH', HERE)):
    sys.path.insert(0, p)
import solidcraft as sc  # noqa: E402
from build_backbox import poly, rd, rrect  # noqa: E402
import screens  # noqa: E402
from build_mech import Solid as Solid0, Mesh as Mesh0, arcpts, ribbon, rngpts, rot, slot_outline  # noqa: E402

F = 55.5                                                      # накладка [Ч]


class Tilt:
    """Поворот построения вокруг оси X: B.tilt = (угол°, Z, d) — местные оси (Z, d) поворачиваются вокруг точки, верх идёт в комнату."""
    tilt = None

    def sketch(self, plane, segs, nm):
        if self.tilt:
            a, z0, d0 = self.tilt
            c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
            v = lambda q: [q[0], rd(q[1] * c + q[2] * s), rd(-q[1] * s + q[2] * c)]
            o = v(plane['origin'])
            plane = {'origin': [o[0], rd(o[1] - d0), rd(o[2] + z0)], 'x_dir': v(plane['x_dir']), 'y_dir': v(plane['y_dir'])}
        super().sketch(plane, segs, nm)

    def prism_x(self, P, x0, x1, nm=None):
        """Призма вдоль X в координатах вида спереди (в build_mech.py — в осях модели)."""
        return super().prism_x(P, -x1, -x0, nm)

    def cone(self, x, z, r0, r1, d0, d1, nm=None):
        """Усечённый конус по глубине: радиус r0 на d0, r1 на d1."""
        k = math.cos(math.pi / (self.N if r1 > 10 else self.NC)) if isinstance(self, Mesh0) else 1
        a = math.degrees(math.atan2((r0 - r1) * k, d1 - d0))
        return self.prism_y(self.circ(x, z, r1), d0, d1, nm, a if abs(a) > 1e-6 else 0)

    def bevel(self, cx, cz, w, h, r, d0, d1, k, nm=None):
        """Плита со снятой фаской k у лица d0."""
        t = self.prism_y(rrect(cx, cz, w, h, r), d0 + k, d1, nm)
        return self.join(t, self.prism_y(rrect(cx, cz, w, h, r), d0, d0 + k, taper=-45))


class Solid(Tilt, Solid0):
    pass


class Mesh(Tilt, Mesh0):
    pass


# ------------------------------------------------------------------ надписи и знаки
G = {'0': [[(.3, 1), (.08, .85), (0, .5), (.08, .15), (.3, 0), (.52, .15), (.6, .5), (.52, .85), (.34, .99)]],
     '1': [[(.08, .75), (.32, 1), (.32, 0)]],
     '2': [[(0, .76), (.12, .97), (.42, 1), (.58, .8), (.5, .55), (0, 0), (.62, 0)]],
     '3': [[(0, 1), (.55, 1), (.25, .6), (.5, .52), (.6, .28), (.45, .03), (.1, 0), (0, .14)]],
     '4': [[(.46, 0), (.46, 1)], [(.42, .95), (0, .3), (.64, .3)]],
     '5': [[(.56, 1), (.1, 1), (.03, .55), (.35, .6), (.6, .35), (.45, .03), (.1, 0), (0, .12)]],
     '6': [[(.5, 1), (.12, .65), (0, .3), (.15, .02), (.45, .02), (.6, .3), (.45, .56), (.3, .56)]],
     'A': [[(0, 0), (.32, 1), (.64, 0)], [(.13, .32), (.51, .32)]],
     'W': [[(0, 1), (.22, 0), (.42, .8), (.62, 0), (.84, 1)]],
     'T': [[(0, .97), (.66, .97)], [(.33, .9), (.33, 0)]], 'V': [[(0, 1), (.33, 0), (.66, 1)]],
     ',': [[(.12, .12), (.02, -.16)]], ' ': []}
GW = {',': .16, ' ': .12, 'W': .84, 'T': .66, 'V': .66, '1': .4, 'A': .64}


def stroke(B, P, w, d, nm='mark', h=0.1):
    """Штрих толщиной w по ломаной на плоскости d: тонкая накладка высотой h."""
    return (B.prism_y(poly(ribbon(P, w)), d - h, d + 0.05), nm)


def text(B, s, cx, cz, h, d, nm='mark', w=0.16, gap=0.24):
    W = sum(GW.get(c, .6) + gap for c in s) - gap
    x, out = cx - W * h / 2, []
    for c in s:
        out += [stroke(B, [(x + a * h, cz - h / 2 + b * h) for a, b in g], w * h, d, nm) for g in G[c]]
        x += (GW.get(c, .6) + gap) * h
    return out


def battery(B, cz, d):
    """Знак зарядки: контур батареи и два квадрата [В]."""
    P = [(6.7, cz + 1.2), (6.7, cz + 2.6), (-5.7, cz + 2.6), (-5.7, cz + 1.4), (-6.6, cz + .9), (-6.6, cz - .9), (-5.7, cz - 1.4), (-5.7, cz - 2.6), (6.7, cz - 2.6), (6.7, cz - 1.2)]
    return [stroke(B, P, .42, d)] + [(B.box(a, a + 2.9, cz - 1.45, cz + 1.45, d - .1, d + .05), 'mark') for a in (-.9, 2.75)]


# ------------------------------------------------------------------ накладка
def notch(B, t, x0=6.7):
    """Места под восемь зацепов рамки (x 7,0…17,2, глубина −2,6…−1,6) в накладке, шасси и суппорте с ушками."""
    for k in range(4):
        for sx in (1, -1):
            B.cut(t, B.prism_y(poly(rot([(sx * x0, 23.2), (sx * 17.5, 23.2), (sx * 17.5, 30), (sx * x0, 30)], k)), -2.7, -1.5))
    return t


def cover(B, f, w=F, nm='cover', flat=True):
    """Накладка w × w, лицо d = −f: стакан 1,2 мм с восемью выступами под рамку (как у розетки [В])."""
    B.bevel(0, 0, w, w, 1.2, -f, -1.2, 0.35, nm)
    if flat:
        B.cut(nm, B.prism_y(rrect(0, 0, w - 2.4, w - 2.4, .6), -f + 1.6, -1))
    a = w / 2 - .75
    for x in (-15.8, 15.8):
        for k in range(4):
            B.join(nm, B.prism_y(poly(rot([(x - 1.05, a), (x + 1.05, a), (x + .6, a + .95), (x - .6, a + .95)], k)), -5.4, -2.7))
    B.cut(nm, B.box(-29, -26, -3.4, 3.4, -3.3, -1), B.box(26, 29, -3.4, 3.4, -3.3, -1))
    for k in range(4):                                        # зацепы рамки проходят под край накладки
        for sx in (1, -1):
            B.cut(nm, B.prism_y(poly(rot([(sx * 6.7, 23.2), (sx * 17.5, 23.2), (sx * 17.5, 29), (sx * 6.7, 29)], k)), -2.7, -1))
    return nm


# ------------------------------------------------------------------ общие суппорты (отдельные записи библиотеки)
def mscrews(B):
    P = []
    for sx in (1, -1):
        m = B.cyl(sx * 30, 0, 2.6, -2.4, -1)
        B.join(m, B.cyl(sx * 30, 0, 1.25, -1.1, 9.6))
        B.cut(m, B.box(sx * 30 - 1.8, sx * 30 + 1.8, -.35, .35, -3, -1.7), B.box(sx * 30 - .35, sx * 30 + .35, -1.8, 1.8, -3, -1.7))
        P.append((m, 'mscrew'))
    return P


HEX = lambda x, z, c, e: [(-x + c, -z), (x - c, -z), (x, -z + e), (x, z - e), (x - c, z), (-x + c, z), (-x, z - e), (-x, -z + e)]


def m_chassis(B, W):
    """Суппорт □71 × 1,0 [Ч, В] с шестигранным проёмом [В — вид сзади TV], кольцо шасси, лапки двух видов."""
    P = []
    if 'support' in W:
        s = B.prism_y(rrect(0, 0, 71, 71, 5), -1, 0, 'support')
        B.cut(s, B.prism_y(poly(HEX(22.6, 25.4, 9.6, 11)), -2, 1))
        for k in range(4):
            B.cut(s, B.prism_y(poly(rot(slot_outline(), k)), -2, 1), B.cyl(*rot([(31.5, 31.5)], k)[0], 2.0, -2, 1))
            for x in (-24.3, 24.3):
                B.cut(s, B.prism_y(poly(rot([(x - .7, 36), (x - .7, 32.7), (x - .3, 32.3), (x + .3, 32.3), (x + .7, 32.7), (x + .7, 36)], k)), -2, 1))
            R = arcpts(22.05, 33.65, .75, -90, 90, 4) + arcpts(-22.05, 33.65, .75, 90, 270, 4)
            B.join(s, B.prism_y(poly(rot(R, k)), -1.5, -1, taper=-38))
        for sx in (1, -1):
            B.cut(s, B.box(*sorted((sx * 21, sx * 25.9)), -1.8, 1.8, -2, 1))
        P.append((s, 'support'))
        for sx in (1, -1):                                    # отгибы под 45° у лапок [В — вид сбоку]
            for sz in (1, -1):
                g = B.prism_z([(sx * x, d) for x, d in ribbon([(22.95, .05), (22.95, 2.3), (27.3, 6.8)], .7)], *sorted((sz * 3, sz * 4.4)))
                P.append((B.join(g, B.prism_z([(sx * x, d) for x, d in ((22.7, .05), (28.2, .05), (28.4, 1.4), (22.7, .9))], *sorted((sz * 3, sz * 4.4)))), 'support'))
    if 'mscrew' in W:
        P += mscrews(B)
    if 'tray' in W:                                           # кольцо шасси: −2,3…3,4 [В]
        t = B.prism_y(poly(HEX(22.3, 25.1, 9.5, 11)), -1.05, 3.4, 'tray')
        B.join(t, B.prism_y(rrect(0, 0, 45, 46.4, 2), -2.3, -1.05))
        B.cut(t, B.prism_y(poly(HEX(20.7, 23.3, 8.8, 10)), -3, 4))
        for x in (-15.8, 15.8):                               # штыри и зацепы накладки
            for z in (-23.9, 23.9):
                B.join(t, B.box(x - 1, x + 1, z - .7, z + .7, -5, -2.2))
        P.append((notch(B, t), 'tray'))
    for i, sx in enumerate((1, -1)):
        if 'claw' in W:                                       # лапка слаботочных механизмов [В — TV, вид сбоку]
            C = [(22.6, 3.4), (27.2, 6.3), (26.7, 7.6), (24.9, 17.4), (23.2, 19), (24.9, 20.3), (26.2, 20.6), (23.2, 22), (21.9, 20), (21.9, 9)]
            T = [B.prism_z([(sx * x, d) for x, d in C], z0, z0 + 1) for z0 in (3.4, -4.4)]
            w = B.prism_z([(sx * x, d) for x, d in ribbon([(26.35, 7.6), (24.55, 17.3)], .7)], -4, 4)
            P.append((B.op('join', T[0], [w, T[1]]), 'claw'))
        if 'cscrew' in W:                                     # винт лапки Ø1,6 на ±21,7 [В]
            s = B.cyl(sx * 21.6, 0, 1.9, -2.2, -1)
            B.join(s, B.cyl(sx * 21.6, 0, .8, -1.1, 22))
            B.cut(s, B.box(sx * 21.6 - 3, sx * 21.6 + 3, -.3, .3, -3, -1.7))
            P.append((s, 'cscrew'))
        if 'clawS' in W:                                      # лапка выключателя [В — вид сбоку, ×24/22,6 по глубине]
            k = 24 / 22.6
            C = [(19.6, 10), (24, 10), (26.4, 12.5), (26.4, 17), (25.8, 20.2), (24.8, 22), (20.3, 22.6), (19.2, 22.2), (18.7, 20.5), (18.6, 17), (15.4, 16.4), (15.4, 12), (19.4, 12)]
            C = [(sx * x, d * k) for x, d in C]
            T = [B.prism_z(C, z0, z0 + 1) for z0 in (4, -5)]
            w = B.prism_z([(sx * x, d * k) for x, d in ribbon([(26.05, 12.8), (26.05, 17), (25.4, 20.2), (24.6, 21.6)], .6)], -4.2, 4.2)
            f = B.box(*sorted((sx * 15.4, sx * 19.4)), -4.2, 4.2, 12 * k, 13.2 * k)
            P.append((B.op('join', T[0], [w, f, T[1]]), 'clawS'))
        if 'cscrewS' in W:
            s = B.cyl(sx * 21.9, 0, 2.2, -2.2, -1)
            B.join(s, B.cyl(sx * 21.9, 0, 1.4, -1.1, 17))
            B.cut(s, B.box(sx * 21.9 - 3, sx * 21.9 + 3, -.35, .35, -3, -1.6))
            P.append((s, 'cscrewS'))
    return P


def m_ears(B, W):
    """Суппорт HDMI / термостата / адаптера: пластина 2,0 с четырьмя ушками до 71 мм [Ч, В], защёлки шасси."""
    P = []
    if 'support' in W:
        s = B.prism_y(rrect(0, 0, 53, 53, 1), -2, 0, 'support')
        slot = [(x * .86 - .9, z * .99) for x, z in slot_outline()]   # паз уже, чем у □71 [В]
        for k in range(4):
            E = [(-16.2, 25), (-15.2, 27.6), (-12.3, 34.4), (-11.6, 35.2), (-10.6, 35.5), (10.6, 35.5), (11.6, 35.2), (12.3, 34.4), (15.2, 27.6), (16.2, 25)]
            B.join(s, B.prism_y(poly(rot(E, k)), -2, 0))
        for k in range(4):
            B.cut(s, B.prism_y(poly(rot(slot, k)), -3, 1), B.prism_y(poly(rot([(-.3, 33), (.3, 33), (.3, 36), (-.3, 36)], k)), -3, 1))
        B.cut(s, B.prism_y(rrect(0, 0, 47, 47, 1), -3, 1))
        P.append((notch(B, s, 3.2), 'support'))
    if 'mscrew' in W:
        P += mscrews(B)
    if 'tray' in W:                                           # пластик внутри суппорта [В]
        t = B.prism_y(rrect(0, 0, 50, 50, 2), -4.3, -2, 'tray')
        B.join(t, B.prism_y(rrect(0, 0, 47, 47, 1), -2.1, 0))
        B.cut(t, B.prism_y(rrect(0, 0, 45.2, 45.2, .5), -5, 2))
        P.append((notch(B, t), 'tray'))
    if 'hook' in W:                                           # четыре защёлки: 13,4 шириной на ±11,4, до 10,2 [В]
        for x in (-11.4, 11.4):
            for sz in (1, -1):
                h = B.prism_x([(sz * z, d) for z, d in ((18.4, .4), (22.4, .4), (22.4, 1.8), (20.1, 5.6), (20.1, 10.2), (19.2, 10.2), (18.4, 9.4))], x - 6.7, x + 6.7)
                B.cut(h, B.box(x - 4, x + 4, *sorted((sz * 17, sz * 24)), 2.2, 7))
                P.append((h, 'hook'))
        t = B.prism_y(rrect(0, 0, 46, 45, 8), -.5, 1.6)
        B.cut(t, B.prism_y(rrect(0, 0, 42.6, 36.6, 1), -1, 2))
        P.append((t, 'hook'))
    return P


# ------------------------------------------------------------------ выключатели
KD, KT, KZ = -9.0, -4.27, 27.5                                # ось качания клавиши: d = −9, полувысота 27,5 (в окне рамки ±28,2 не цепляет), наклон 4,27° (кромка на 18 мм) [Ч 42 − 24, угол У]


def key(B, x0, x1, nm, r=0):
    """Клавиша: лицо в среднем положении d = −16 [Ч — таблица, F 16], наклонена низом в комнату, как на чертеже паспорта."""
    B.tilt = (KT, 0, KD)
    f = lambda e: rrect((x0 + x1) / 2, 0, x1 - x0 - 2 * e, 2 * KZ - 2 * e, max(.2, 1.2 - e)) if r else B_poly(x0 + e, x1 - e, KZ - e)
    B.prism_y(f(0), -6.6, 4.2, nm)
    B.join(nm, B.prism_y(f(0), -7, -6.6, taper=-45))
    B.cut(nm, B.prism_y(f(1.3), -5.2, 5))
    B.tilt = None
    return (nm, nm)


def B_poly(x0, x1, z):
    return poly([(x0, -z), (x1, -z), (x1, z), (x0, z)])


def lens(B, x0, x1, nm):
    """Окошко подсветки 12 × 1,6 на 20 мм ниже оси [Ф]."""
    B.tilt = (KT, 0, KD)
    B.box(x0, x1, -20.8, -19.2, -7.12, -6.5, nm)
    B.tilt = None
    return (nm, nm)


def sw_back(B, W, posts):
    """Основание под клавишей, корпус и зажимы выключателя: X и глубина — вид сбоку [В], высота — разрез карточного выключателя [В]."""
    P = []
    b = B.prism_y(rrect(0, 0, 51.5, 51.5, 2), -4.1, -1, 'base')
    B.cut(b, B.prism_y(poly(HEX(20.4, 23.4, 8.8, 10)), -2.2, 0), B.cyl(30, 0, 3.4, -5, 0), B.cyl(-30, 0, 3.4, -5, 0))
    B.join(b, B.prism_y(rrect(0, 0, 21, 30, 2), -8, -4), B.box(-24.6, -20.4, -23, 23, -5.1, -4), B.box(20.4, 24.6, -23, 23, -5.1, -4))
    P.append((notch(B, b), 'base'))
    k = 24 / 22.6
    c = B.prism_y(poly(HEX(22.3, 25.1, 9.5, 11)), -1, 3.1, 'body')
    B.cut(c, B.box(-23, -16.2, -6, 6, -.9, 4), B.box(16.2, 23, -6, 6, -.9, 4))
    B.join(c, B.prism_y(rrect(0, 0, 32, 23.2, 2), 3, 5), B.prism_y(rrect(0, 0, 26, 23.2, 2), 4.9, 12.6))
    B.join(c, B.prism_y(rrect(0, 0, 29.2, 44, 3), 8.4, 12.6), B.prism_y(rrect(0, 0, 29.2, 48, 5), 12.5, 19.6), B.prism_back(rrect(0, 0, 29.2, 48, 5), 19.5, 20.6 * k, 1.6))
    B.join(c, B.prism_y(rrect(.9, 0, 5.6, 9, 1), 20, 21.6 * k))
    for sz in (1, -1):                                        # вводы проводов сзади и окна зажимов сбоку [В, места У]
        for x in (-9.8, -3.6, 2.6):
            B.cut(c, B.cyl(x, sz * 18.4, 1.7, 17, 23))
        for x in (-9.6, -1.1):
            B.cut(c, B.box(x - 1.7, x + 1.7, *sorted((sz * 22.6, sz * 25)), 12.9 * k, 16 * k))
    P.append((c, 'body'))
    for sz in (1, -1):
        P += [(B.cyl(x, sz * 18.4, 1.68, 17, 17.3), 'cav') for x in (-9.8, -3.6, 2.6)]
        l = B.prism_y(rrect(9.5, sz * 18.2, 5.6, 9.6, .8), 19, 21.2 * k)   # клавиша зажима с насечкой [В]
        B.cut(l, *[B.box(6, 13, sz * 18.2 + u - .35, sz * 18.2 + u + .35, 22, 23) for u in (-3, -1, 1, 3)])
        P.append((l, 'lever'))
    return P


def m_switch(n):
    def f(B, W):
        g, P = .3, []                                         # щель между клавишами 0,6 [Ф]
        X = {1: [(-F / 2, F / 2)], 2: [(-F / 2, -g), (g, F / 2)], 3: [(-F / 2, -9.35 - g), (-9.35 + g, 9.35 - g), (9.35 + g, F / 2)]}[n]
        for i, (a, b) in enumerate(X):
            P.append(key(B, a, b, 'key%d' % (i + 1), n == 1))
        if 'led1' in W:
            P += [lens(B, -6, 6, 'led1')] if n == 1 else [lens(B, -6, -g, 'led1'), lens(B, g, 6, 'led2')]
        if n == 2 and 'arrow1' in W:                                     # стрелки жалюзи: слева вниз, справа вверх [Ф]
            B.tilt = (KT, 0, KD)
            P.append(stroke(B, [(-17.7, 3.1), (-14, -2), (-10.3, 3.1)], .4, -7, 'arrow1'))
            P.append(stroke(B, [(10.3, -2), (14, 3.1), (17.7, -2)], .4, -7, 'arrow2'))
            B.tilt = None
        return P + sw_back(B, W, n)
    return f


def m_card(B, W):
    """Карточный выключатель: профиль крышки и корпуса — разрез каталога [В], вылет 17,8 и глубина 22,2 [Ч]."""
    P = []
    pr = [(27.75, -1.2), (27.75, -8.7), (26.7, -10.2), (15.3, -17.6), (14.3, -17.8), (8, -17.5), (-4, -16.7), (-12, -15.6), (-26.6, -13.1), (-27.75, -12.2), (-27.75, -1.2)]
    B.prism_x(pr, -27.75, 27.75, 'cover')
    B.cut('cover', B.prism_x([(26.4, -19), (26.4, -10.4), (14.4, -12.3), (14.4, -19)], -25.9, 25.9))
    B.cut('cover', B.prism_x([(15, -16.3), (15, -12.2), (-18, -9.6), (-18, -12.6)], -24.6, 24.6))
    B.cut('cover', B.prism_y(rrect(0, 0, 53, 53, 1), -5.6, -1), B.box(-29, -26, -3.4, 3.4, -5.7, -1), B.box(26, 29, -3.4, 3.4, -5.7, -1))
    P.append((notch(B, 'cover'), 'cover'))
    P.append((B.prism_x([(14.2, -12.45), (14.2, -12.15), (-17.9, -9.62), (-17.9, -9.95)], -24.5, 24.5), 'cav'))
    a = math.degrees(math.atan2(12.3 - 10.4, 12))             # окошко индикатора на скосе вставки
    B.tilt = (-a, 20.4, -11.35)
    P.append((B.box(-6, 6, -.75, .75, -.12, .3), 'led1'))
    a = math.degrees(math.atan2(.8, 12))                     # знак карты и стрелка на крышке [Ф]
    B.tilt = (a, 2, -17.1)
    P += [stroke(B, [(0, 4.4), (-1.9, 4.4), (-1.9, -4.4), (1.9, -4.4), (1.9, 4.4), (.1, 4.4)], .4, 0), stroke(B, [(-1, 4.2), (-1, -4.2)], .3, 0)]
    a = math.degrees(math.atan2(1.1, 8))
    B.tilt = (a, -7.2, -16.26)
    P.append(stroke(B, [(-1.6, 1.5), (0, -1.5), (1.6, 1.5)], .4, 0))
    B.tilt = None
    c = B.prism_y(poly(HEX(22.3, 25.1, 9.5, 11)), -1.4, 3.1, 'body')
    B.cut(c, B.box(-23, -16.2, -6, 6, -2, 4), B.box(16.2, 23, -6, 6, -2, 4))
    B.join(c, B.prism_y(rrect(0, 0, 26, 23.2, 2), 3, 8), B.prism_y(rrect(0, 0, 29.2, 44, 2), 7.8, 11.7))
    B.join(c, B.prism_y(rrect(0, 0, 29.2, 48, 5), 9.8, 19.6), B.prism_back(rrect(0, 0, 29.2, 48, 5), 19.5, 21.6, 2.2))
    for z in (-5, 5):
        B.join(c, B.cyl(0, z, 2.6, 21, 22.2))
    for z in (-17, 17):                                       # колодцы винтов крышки [В]
        B.join(c, B.cyl(0, z, 3.4, 3, 8))
        for x in (-8.5, 0, 8.5):
            B.cut(c, B.cyl(x, z, 1.7, 18, 23))
            P.append((B.cyl(x, z, 1.66, 18, 18.3), 'cav'))
    P.append((c, 'body'))
    return P


# ------------------------------------------------------------------ разъёмы
def rj_port(B, cx, cz, d0, n, W, s=''):
    """Гнездо RJ: 8P8C 11,8 мм или 6P (RJ11) 9,7 мм, защёлка вверх, контакты снизу [В — RJ45+HDMI; 6P по стандарту]."""
    w, P = (5.9 if n == 8 else 4.85), []
    t = B.box(cx - 6.6, cx + 6.6, cz - 3.7, cz + 7.9, d0, d0 + 9.4)
    O = [(-w, -2.8), (w, -2.8), (w, 4.0), (3.2, 4.0), (3.2, 5.6), (2.05, 5.6), (2.05, 7.3), (-2.05, 7.3), (-2.05, 5.6), (-3.2, 5.6), (-3.2, 4.0), (-w, 4.0)]
    B.cut(t, B.prism_y(poly([(cx + x, cz + z) for x, z in O]), d0 - 1, d0 + 9))
    P.append((t, 'port%d' % n))
    P.append((B.box(cx - w + .05, cx + w - .05, cz - 2.75, cz + 3.95, d0 + 8.8, d0 + 9.05), 'cav%d' % n))
    m = 8 if n == 8 else 4
    for i in range(m):
        x = cx + (i - (m - 1) / 2) * 1.02
        P.append((B.prism_x([(cz + a, d0 + b) for a, b in ((-2.55, 1.0), (-2.2, .9), (.5, 8.7), (.1, 8.8), (-2.55, 1.4))], x - .24, x + .24), 'pin%d' % n))
    return P


def keystone(B, cx, cz, d0, L, W):
    """Модуль keystone: нос 14,7 × 16,2, корпус 19,6 [В — RJ45+HDMI, вид сверху], длина L."""
    P, k = [], 'jack'
    if k in W:
        t = B.box(cx - 7.35, cx + 7.35, cz - 8.1, cz + 8.1, d0, d0 + 9.6)
        B.cut(t, B.box(cx - 6.6, cx + 6.6, cz - 3.7, cz + 7.6, d0 - 1, d0 + 9.4))
        B.join(t, B.prism_y(rrect(cx, cz, 19.6, 17.2, .8), d0 + 9.5, d0 + L - 1.6), B.prism_y(rrect(cx, cz, 18.4, 14.6, .8), d0 + L - 1.7, d0 + L))
        for x in (-6, 6):                                     # прорези под жилы сзади [У]
            B.cut(t, *[B.box(cx + x - 2.2, cx + x + 2.2, cz + z - .4, cz + z + .4, d0 + L - 3.5, d0 + L + 1) for z in (-4.5, -1.5, 1.5, 4.5)])
        P.append((t, k))
    if 'port8' in W:
        P += rj_port(B, cx, cz - .2, d0 + .15, 8, W)
    if 'port6' in W:
        P += rj_port(B, cx, cz - .2, d0 + .15, 6, W)
    return P


def hdmi(B, cx, cz, d0, d1):
    """Гнездо HDMI тип A 14,0 × 4,6 мм вертикально, у правого края окна [В]; проходной модуль 16 × 16,6."""
    t = B.box(cx - 7.35, cx + 7.35, cz - 8.1, cz + 8.1, d0, 1)
    B.join(t, B.box(cx - 8, cx + 8, cz - 8.3, cz + 8.3, -1, 7.5), B.box(cx - 7.8, cx + 7.8, cz - 8.1, cz + 8.1, 7.4, d1))
    O = [(1.5, -5), (3.2, -7.1), (6.3, -7.1), (6.3, 7.1), (3.2, 7.1), (1.5, 5)]
    pl = lambda e: poly([(cx + 3.9 + (x - 3.9) * (1 - e / 2.4), cz + z * (1 - e / 7.1)) for x, z in O])
    B.cut(t, B.prism_y(pl(0), d0 - 1, d0 + 9))
    r = B.prism_y(pl(.02), d0 + .1, d0 + 8.9)
    B.cut(r, B.prism_y(pl(.34), d0 - 1, d0 + 8.6))
    P = [(t, 'jackH'), (r, 'shellH'), (B.box(cx + 3.35, cx + 4.25, cz - 5, cz + 5, d0 + .9, d0 + 8.7), 'tongue')]
    P += [(B.box(cx + 4.24, cx + 4.32, cz - 4.7 + i, cz - 4.3 + i, d0 + 1.3, d0 + 7), 'pinH') for i in range(10)]
    # второй разъём сзади: проходной модуль А-А [Ч — «Тип разъема А-А»]
    B.cut(t, B.prism_y(poly([(cx + x - 3.9, cz + z) for x, z in O]), d1 - 6, d1 + 1))
    q = B.prism_y(poly([(cx + x - 3.9, cz + z) for x, z in O]), d1 - 6.2, d1 - .1)
    B.cut(q, B.prism_y([(s[0], *[(cx + (p[0] - cx) * .86, cz + (p[1] - cz) * .95) for p in s[1:]]) for s in poly([(cx + x - 3.9, cz + z) for x, z in O])], d1 - 5.9, d1 + 1))
    return P + [(q, 'shellH'), (B.box(cx - .55, cx + .35, cz - 5, cz + 5, d1 - 6, d1 - .9), 'tongue')]


def iec(B, cx, cz, f, male):
    """Гнездо антенны IEC 9,5 мм: воронка Ø18,4 → Ø13, кольцо, диэлектрик, штырь [В]; male — коннектор ATN••93 с прорезью."""
    P = []
    B.cone(cx, cz, 9.15, 8.7, -f, -f + .5, 'fun')
    fl = -f + 6.5
    B.join('fun', B.cone(cx, cz, 8.7, 8.4, -f + .5, fl + 1))
    B.cut('fun', B.cone(cx, cz, 8.55, 6.6, -f - .01, fl))
    P.append(('fun', 'fun'))
    ro, ri = (5.0, 4.2) if male else (4.85, 4.0)
    t = B.cyl(cx, cz, ro, -f + .1, fl + .9)
    B.cut(t, B.cyl(cx, cz, ri, -f - 1, fl + .5))
    if male:
        B.cut(t, B.box(cx + 3.5, cx + 6, cz - .35, cz + .35, -f - 1, fl))
    P.append((t, 'conn'))
    if male:                                                  # лыски диэлектрика ±3 и трубка центрального контакта [В]
        q = B.cyl(cx, cz, 4.15, -f + 3.5, fl + .6)
        B.cut(q, B.box(cx - 5, cx + 5, cz + 3, cz + 5, -f + 3, -f + 5), B.box(cx - 5, cx + 5, cz - 5, cz - 3, -f + 3, -f + 5))
        c = B.cyl(cx, cz, 1.95, -f + 1.6, -f + 3.7)
    else:
        q = B.cyl(cx, cz, 3.95, -f + 1.2, fl + .6)
        c = B.cyl(cx, cz, 1.2, -f + .7, -f + 1.5)
    P.append((q, 'diel'))
    B.cut(c, B.cyl(cx, cz, 1.2 if male else .6, -f, -f + 3.2 if male else -f + 1.4))
    P.append((c, 'pin'))
    return P


def usb_a(B, cx, cz, f, s, bez=True):
    """Гнездо USB A 12,5 × 5,1 мм с язычком и четырьмя контактами; обойма 15,6 × 8,1 [В]."""
    P = []
    if bez:
        t = B.bevel(cx, cz, 15.6, 8.1, 2.2, -f, 8, .15)
    else:
        t = B.box(cx - 6.95, cx + 6.95, cz - 3.2, cz + 3.2, -f - .1, -1)
    B.cut(t, B.prism_y(rrect(cx, cz, 12.6, 5.2, .4), -f - 1, 7.5 - f + 4))
    P.append((t, 'bez' + s))
    r = B.prism_y(rrect(cx, cz, 12.58, 5.18, .4), -f, -f + 11)
    B.cut(r, B.prism_y(rrect(cx, cz, 11.98, 4.58, .3), -f - 1, -f + 10.8))
    for x in (-3, 3):                                         # пружинящие лепестки оболочки [В]
        B.cut(r, B.box(cx + x - .7, cx + x + .7, cz - 3, cz - 2, -f + 1, -f + 4))
    P.append((r, 'shell' + s))
    P.append((B.box(cx - 5.55, cx + 5.55, cz + .05, cz + 1.95, -f + .8, -f + 10.9), 'tongue' + s))
    P += [(B.box(cx + x - .5, cx + x + .5, cz - .02, cz + .1, -f + 1.4, -f + 8), 'pin' + s) for x in (-3.5, -1, 1, 3.5)]
    return P


def usb_c(B, cx, cz, f, s, bez=True):
    """Гнездо USB C 8,4 × 2,6 мм с язычком 6,7 × 0,7; обойма 15,6 × 8,1, выступ 10,2 × 4,8 [В]."""
    t = B.bevel(cx, cz, 15.6, 8.1, 2.2, -f, 8, .15) if bez else B.box(cx - 6.7, cx + 6.7, cz - 3.2, cz + 3.2, -f - .1, -1)
    if bez:
        B.join(t, B.prism_y(rrect(cx, cz, 10.2, 4.8, 2.35), -f - .1, -f + .2))
    B.cut(t, B.prism_y(rrect(cx, cz, 9, 3.2, 1.55), -f - 1, -f + 9))
    r = B.prism_y(rrect(cx, cz, 8.98, 3.18, 1.54), -f - .05, -f + 8.9)
    B.cut(r, B.prism_y(rrect(cx, cz, 8.4, 2.6, 1.28), -f - 1, -f + 8.6))
    P = [(t, 'bez' + s), (r, 'shell' + s), (B.box(cx - 3.35, cx + 3.35, cz - .35, cz + .35, -f + .9, -f + 8.7), 'tongue' + s)]
    return P + [(B.box(cx - 2.8, cx + 2.8, cz + z - .03, cz + z + .03, -f + 1.4, -f + 5), 'pin' + s) for z in (.36, -.36)]


# ------------------------------------------------------------------ слаботочка
def m_net(n):
    """Розетка RJ45 / RJ11 и накладка keystone: скошенное окно [Ф], модуль под 30°, общая глубина 38 = 12 + 26 [Ч]."""
    def f(B, W):
        P, f0 = [], 12
        w = 8.85 if n == 1 else 19.1
        X = [0] if n == 1 else [-10.2, 10.2]
        cover(B, f0)
        pk = [(4.4, -11.6), (4.4, -9.9), (-9.2, -2.3), (-17.9, -11.6)]
        B.join('cover', B.prism_x(pk, -w - 1.2, w + 1.2))
        B.cut('cover', B.prism_x([(3.1, -13), (3.1, -10.6), (-8.8, -3.85), (-16.5, -11.9), (-16.5, -13)], -w, w))
        B.tilt = (30, -2.85, -7.2)
        for x in X:
            B.cut('cover', B.box(x - 7.4, x + 7.4, -6.6, 6.0, -3, 4))
        if n == 2:                                            # канавка между местами [Ф]
            B.cut('cover', B.box(-.35, .35, -6.4, 5.8, -.2, .5))
        P.append(('cover', 'cover'))
        for x in X:
            P += keystone(B, x, -3.1, 1.5, 30.85, W)
        B.tilt = None
        h = B.prism_y(poly(HEX(20.6, 23.2, 8.8, 10)), .6, 2.8, 'hold')
        q = 10 if n == 1 else 20.2
        B.cut(h, B.prism_y(rrect(0, 2, 2 * q, 23.4, 1), 0, 4))
        return P + [(h, 'hold')]
    return f


def tv_back(B, x0=0, wide=True):
    """Экран и винты TV-розетки [В — виды сбоку и сзади]."""
    P = []
    h = B.prism_y(poly(HEX(20.6, 23.2, 8.8, 10)), .4, 3.2, 'hold')
    P.append((h, 'hold'))
    s = B.prism_y(rrect(0, -6, 29.2, 25.4, 1.4), 3.1, 14.8, 'shield')
    B.join(s, B.box(-15.6, 15.6, -7.2, 7.2, 14.7, 16.9), B.cyl(0, -13, 2.6, 14.7, 17.6))
    for z in (-13.4, 13.4):
        for x in (-10.7, 10.7):
            B.join(s, B.box(x - 2.9, x + 2.9, *sorted((z * .55, z * .55 + 1.2)), 14.7, 18))
    P.append((s, 'shield'))
    for x, r in ((-12.4, 2.6), (-5.2, 2.3), (4.7, 1.9), (12, 2.6)):
        c = B.cyl(x, 0, r, 16.8, 18.2)
        B.cut(c, B.box(x - 3, x + 3, -.3, .3, 17.6, 19), B.box(x - .3, x + .3, -3, 3, 17.6, 19))
        P.append((c, 'term'))
    P.append((B.cyl(4.7, -6.2, 1.6, 14.7, 20.3), 'term'))
    return P


def m_tv(B, W):
    cover(B, 12)
    B.cut('cover', B.cyl(0, 0, 9.2, -13, -9))
    return [('cover', 'cover')] + text(B, 'TV', 0, 13.5, 4, -12, w=.1, gap=.2) + iec(B, 0, 0, 12, False) + tv_back(B)


def m_tvc(B, W):
    """TV-коннектор ATN••93: сзади три винта Ø5,6 и скоба кабеля [В]."""
    cover(B, 12)
    B.cut('cover', B.cyl(0, 0, 9.2, -13, -9))
    P = [('cover', 'cover')] + text(B, 'TV', 0, 13.5, 4, -12, w=.1, gap=.2) + iec(B, 0, 0, 12, True)
    P.append((B.prism_y(poly(HEX(20.6, 23.2, 8.8, 10)), .4, 3.2, 'hold'), 'hold'))
    P.append((B.prism_y(rrect(0, 0, 22.4, 13, 1.5), 3.1, 4.8, 'shield'), 'shield'))
    q = B.prism_x([(z, d) for z, d in ribbon([(-4.6, 4.7), (-4.6, 7), (-3, 8.6), (3, 8.6), (4.6, 7), (4.6, 4.7)], .8)], -3, 3)
    P.append((q, 'shield'))
    for x, d in ((-7.9, 4.7), (0, 8.9), (7.9, 4.7)):
        c = B.cone(x, 0, 2.85, 2.0, d, d + 2.1)
        B.cut(c, B.box(x - 3, x + 3, -.35, .35, d + 1.1, d + 3), B.box(x - .35, x + .35, -3, 3, d + 1.1, d + 3))
        P.append((c, 'term'))
    return P


def m_tvnet(B, W):
    """TV + RJ45 ATN••89: C 31,9, D 48,8, E 10,6 [Ч]; прямое окно 15 × 16,4 на −9,65, антенна на +10,3 [Ф]."""
    f0 = 10.6
    cover(B, f0)
    B.cut('cover', B.box(-17.15, -2.15, -8.2, 8.2, -12, -8), B.cyl(10.3, 0, 8.8, -12, -8))
    P = [('cover', 'cover')]
    t = B.prism_y(rrect(0, 0, 48.8, 48.8, 2), -4.2, -1.05, 'hold')
    B.join(t, B.prism_y(poly(HEX(22.2, 25, 9.5, 11)), -1.1, 3.0))
    notch(B, t)
    B.cut(t, B.box(-19.6, .1, -8.7, 8.7, -5, 4), B.cyl(10.3, 0, 8.6, -5, -1), B.box(-26, -20.6, -4.6, 4.6, -1.2, 4), B.box(20.6, 26, -4.6, 4.6, -1.2, 4))
    P.append((t, 'hold'))
    P += keystone(B, -9.65, 0, -10.2, 31.5, W)
    P += iec(B, 10.3, 0, f0, True)
    c = B.cyl(10.3, 0, 7, 2.9, 9, 'shield')
    B.join(c, B.box(4.5, 16.1, -5, 5, 8.9, 12))
    P.append((c, 'shield'))
    for z in (-3, 3):
        q = B.cyl(10.3, z, 2, 11.9, 13.4)
        B.cut(q, B.box(7, 13, z - .3, z + .3, 12.8, 14))
        P.append((q, 'term'))
    return P


def cover_in(B, f, two=False, win=()):
    """Накладка HDMI: рамка 55,5 и вставка 45 × 45, поднятая на 0,8 мм, с окнами 17,6 × 19,1 под фаской [В]."""
    cover(B, f - .8, flat=False)
    B.cut('cover', B.prism_y(rrect(0, 0, 53.1, 53.1, .6), -f + 2.6, -1))
    r = B.prism_y(rrect(0, 0, 46.1, 46.1, .9), -f - 1, -f + 1.8)
    B.cut(r, B.prism_y(rrect(0, 0, 45, 45, .4), -f - 2, -f + 3))
    B.cut('cover', r)
    t = B.bevel(0, 0, 45, 45, .4, -f, -f + 1.6, .25)
    if two:
        B.cut(t, B.box(-.3, .3, -23, 23, -f - 1, -f + 1))
    B.join('cover', t)
    for x in win:
        B.cut('cover', B.prism_y(rrect(x, 0, 14.75, 16.25, .1), -f - .01, -f + 1.45, taper=45), B.box(x - 7.4, x + 7.4, -8.15, 8.15, -f, -f + 4))
    return 'cover'


def ear_plate(B, X, h=18):
    """Плата держателя модулей HDMI [В: ±17,8 × 1,6]."""
    t = B.prism_y(rrect(0, 0, 42.4, 36.4, 1), -4, 1.6, 'hold')
    for x, w in X:
        B.cut(t, B.box(x - w, x + w, -8.7, 8.7, -5, 3))
    return (t, 'hold')


def m_hdmi(B, W):
    cover_in(B, 11.5, win=(0,))
    return [('cover', 'cover'), ear_plate(B, [(0, 8.1)])] + hdmi(B, 0, 0, -9.9, 20.5)


def m_hdminet(B, W):
    cover_in(B, 12, True, (-11.3, 11.3))
    return [('cover', 'cover'), ear_plate(B, [(-11.3, 9.9), (11.3, 8.1)])] + hdmi(B, 11.3, 0, -10.4, 19.8) + keystone(B, -11.3, 0, -10.4, 32.4, W)


# ------------------------------------------------------------------ USB
def m_usb(B, W):
    """USB A+A / A+C: 39 / 26,9, корпус 34 × 40 [Ч]; лицо плоское, как на фото AtlasDesign (на чертеже — Glossa)."""
    f = 12.1
    cover(B, f, 55.3)
    B.cut('cover', *[B.prism_y(rrect(x, -11.4, 15.7, 8.2, 2.2), -f - 1, -f + 3) for x in (-7.95, 7.95)])
    P = [('cover', 'cover')] + battery(B, .2, -f)
    P += usb_a(B, -7.95, -11.4, f, 'AL')
    for v, l, r in (('AA', '2,1 A', '1,05 A'), ('AC', '1,2 A', '2,4 A')):
        if 'mark' + v in W:
            P += text(B, l, -8, -5.2, 2.1, -f, 'mark' + v) + text(B, r, 8, -5.2, 2.1, -f, 'mark' + v)
    if 'bezAR' in W:
        P += usb_a(B, 7.95, -11.4, f, 'AR')
    if 'bezCR' in W:
        P += usb_c(B, 7.95, -11.4, f, 'CR')
    t = B.prism_y(rrect(0, 0, 45, 46.4, 2), -2.3, -1.05, 'hold')
    B.join(t, B.prism_y(poly(HEX(22.2, 25, 9.5, 11)), -1.1, 1.6))
    B.cut(t, B.box(-17, 17, -16.5, -6.5, -3, 0))
    P.append((t, 'hold'))
    c = B.prism_y(rrect(0, 0, 39.6, 40, 2), 1.5, 7, 'body')
    B.join(c, B.prism_y(rrect(0, 0, 34, 40, 2), 6.9, 24.2), B.prism_y(poly([(-16.99, -19.99), (16.99, -19.99), (16.99, 19.99), (-16.99, 19.99)]), 24.1, 24.2),
           B.prism_back(rrect(0, 0, 34, 40, 2), 24.2, 26.9, 2.6))
    for sz in (1, -1):                                        # вентиляционные прорези: 9 сверху и снизу, 6 по бокам [В]
        B.cut(c, *[B.box(x - .45, x + .45, *sorted((sz * 18.6, sz * 21)), 13.8, 28) for x in range(-12, 13, 3)])
        B.cut(c, *[B.box(*sorted((sz * 15.8, sz * 18)), z - .4, z + .4, 10, 28) for z in (-13.5, -10.5, -7.4, 7.4, 10.5, 13.5)])
        B.cut(c, B.box(*sorted((sz * 16.2, sz * 18)), -4.6, 4.6, 8, 25))
        for x in (-4.6, 3.4):                                 # защёлки корпуса [В]
            B.join(c, B.box(x, x + 1.2, *sorted((sz * 19.8, sz * 21)), 1.5, 10.2))
        P.append((B.box(*sorted((sz * 20.3, sz * 21.8)), -4, 4, 1.5, 10.4), 'hold'))
    for x in (-5.2, 5.2):                                     # вводы питания [У]
        B.cut(c, B.cyl(x, 12.5, 2, 24, 28))
        P.append((B.cyl(x, 12.5, 1.95, 24, 24.4), 'cav'))
    P.append((c, 'body'))
    return P


def m_usbpd(B, W):
    """USB A+C 45 Вт и C 65 Вт: 40,7 / 30,2, корпус □51 [Ч], вид сзади — схема с. 199 [В]."""
    f = 10.5
    cover(B, f, 55.3)
    B.cut('cover', *[B.prism_y(rrect(x, -11.4, 15.7, 8.2, 2.2), -f - 1, -f + 3) for x in (-8, 8)])
    P = [('cover', 'cover')] + battery(B, 2.2, -f) + usb_c(B, 8, -11.4, f, 'CR')
    if 'mark45' in W:
        P += text(B, '1,5 A', -8.7, -5.1, 2.2, -f, 'mark45') + text(B, '3 A 45 W', 8.6, -5.1, 2.2, -f, 'mark45')
        P += usb_a(B, -8, -11.4, f, 'AL')
    if 'mark65' in W:
        P += text(B, '3,25 A', 8, -5.1, 2.2, -f, 'mark65')
        P.append((B.bevel(-8, -11.4, 15.6, 8.1, 2.2, -f, -f + 3, .15, 'plate65'), 'plate65'))
        P += text(B, '65W', -8, -11.4, 4, -f, 'num65', w=.15, gap=.16)
    t = B.prism_y(rrect(0, 0, 45, 46.4, 2), -2.3, -1.05, 'hold')
    B.join(t, B.prism_y(poly(HEX(22.2, 25, 9.5, 11)), -1.1, 5))
    B.cut(t, B.box(-17, 17, -16.5, -6.5, -3, 0))
    P.append((t, 'hold'))
    c = B.prism_y(poly(HEX(25.5, 25.5, 10.2, 10.2)), 4.9, 18, 'body')
    B.join(c, B.prism_back(poly(HEX(25.5, 25.5, 10.2, 10.2)), 18, 30.2, 3.6))
    for sx in (1, -1):                                        # ниши лапок ±8,4 и окна защёлок [В]
        B.cut(c, B.box(*sorted((sx * 21.6, sx * 27)), -8.4, 8.4, 4, 31))
        P.append((B.box(*sorted((sx * 21.5, sx * 24.6)), -3.2, 3.2, 5, 17.2), 'hold'))
        for sz in (1, -1):
            B.cut(c, B.box(*sorted((sx * 17.6, sx * 12.6)), *sorted((sz * 24.6, sz * 27)), 8.6, 11))
    B.cut(c, B.box(-15.8, 3, -26, -11.5, 26.6, 31))
    for x, k in ((-10.9, 0), (-1.8, 1)):                      # зажимы L, N [В — схема]
        B.cut(c, B.cyl(x, -16, 2.3, 20, 27))
        q = B.cyl(x, -16, 2.25, 23, 24.5)
        B.cut(q, B.box(x - 3, x + 3, -16.35, -15.65, 24, 26))
        P.append((q, 'term'))
    P.append((c, 'body'))
    return P


def m_socketusb(B, W):
    """Силовая розетка с USB: 38,6 / 27,3 / 11,3 [Ч]; ступенчатый суппорт, гнездо на 3,2 ниже центра, шторки закрыты [Ф]; гнездо — ГОСТ 7396.1 С2а."""
    f, zc, fl = 11.3, -3.2, 6.2
    P = []
    s = B.prism_y(poly([p for k in range(4) for p in rot([(-24.6, 32.4), (-24.6, 34), (-16.7, 34), (-16.7, 35.5), (16.7, 35.5), (16.7, 34), (24.6, 34), (24.6, 32.4), (29.8, 32.4), (31.6, 31.6), (32.4, 29.8)], k)]), -1, 0, 'supportS')
    B.cut(s, B.prism_y(rrect(0, 0, 50.4, 50.4, 2), -2, 1))
    for k in range(4):
        B.cut(s, B.cyl(*rot([(28.6, 28.6)], k)[0], 1.75, -2, 1))
        B.cut(s, B.prism_y(poly(rot([(-3.7, 28.6), (3.7, 28.6), (3.7, 32.2), (-3.7, 32.2)] if k % 2 == 0 else slot_outline(), k)), -2, 1))
    P.append((s, 'supportS'))
    cover(B, f - .3)
    B.cut('cover', B.cyl(0, zc, 20.6, -13, -9))
    for x in (-13.4, 13.4):
        B.cut('cover', B.box(x - 7, x + 7, 17.8, 24.3, -13, -9))
    P.append(('cover', 'cover'))
    w = B.cyl(0, zc, 21.1, -f, fl + 2, 'well')          # буртик Ø42,2 [Ф]
    B.cut(w, B.cone(0, zc, 20.4, 19.8, -f - .01, -f + .4), B.cone(0, zc, 19.8, 19.1, -f + .39, fl))
    B.cut(w, B.box(-22, 22, 17.6, 24, -9, 9))
    for sx in (1, -1):
        for sz in (1, -1):
            R = [(16.5, 3.2), (16.65, 2.75), (17.1, 2.6)] + arcpts(0, 0, 20.1, 7.4, 34.8, 6)
            R = [(sx * x, zc + sz * z) for x, z in R]
            B.join(w, B.prism_y(poly(R), -8.4, fl + .5))
        B.cut(w, B.cyl(sx * 9.5, zc, 2.8, fl - 1, fl + 1.1), B.cyl(sx * 9.5, zc, 2.8, fl - .001, fl + .5, taper=45))
        P.append((B.cyl(sx * 9.5, zc, 2.75, fl + .9, fl + 1.6), 'shutter'))
    B.cut(w, B.cyl(0, zc, 2.9, fl - 1, 9))
    for sz in (1, -1):
        B.cut(w, B.box(-1.98, 1.98, *sorted((zc + sz * 14.05, zc + sz * 17.5)), fl - 1, 9))
        C = [(18.15 - 3.5 * math.cos(math.radians(a)), -4.7 - 3.5 * math.sin(math.radians(a))) for a in (80, 48, 16, 0)]
        t = B.prism_x([(zc + sz * z, d) for z, d in ribbon([(18.9, -8.1)] + C + [(14.65, -1), (16.4, 3), (16.4, 8)], .8)], -1.7, 1.7)
        P.append((t, 'earth'))
    P.append(('well', 'well'))
    c = B.cyl(0, zc, 2.75, fl + .2, 9, 'screw')
    r2 = math.sqrt(.5)
    bar = lambda l, q, m: poly([((u + m * v) * r2, zc + (v - m * u) * r2) for u, v in ((-l, -q), (l, -q), (l, q), (-l, q))])
    B.cut(c, B.prism_y(bar(4, .42, 1), 5, fl + 1.2), B.prism_y(bar(1.9, .4, -1), 5, fl + 1.3))
    P.append((c, 'screw'))
    P += usb_a(B, -13.4, 21.05, f - .3, 'AL', False)
    if 'bezAR' in W:
        P += usb_a(B, 13.4, 21.05, f - .3, 'AR', False)
    if 'bezCR' in W:
        P += usb_c(B, 13.4, 21.05, f - .3, 'CR', False)
    for b, n in P:                                            # обоймы USB не доходят до зацепов рамки
        if n[:3] in ('bez', 'she'):
            notch(B, b)
    t = B.prism_y(rrect(0, 0, 50, 50, 1.6), -2.2, 0, 'hold')  # шасси, корпус со скруглённым верхом [В — рис. «Установка», глубина Ч]
    B.cut(t, B.cyl(0, zc, 21.2, -3, 2), B.box(-22, 22, 16, 25.5, -3, 0))
    notch(B, t)
    P.append((t, 'hold'))
    A = arcpts(0, 0, 25.4, 20, 160, 14)
    c = B.prism_y(poly(A + [(-23.9, -9), (23.9, -9)]), -.1, 25.2, 'body')
    B.cut(c, B.cyl(0, zc, 21.2, 0, 8.3))
    B.join(c, B.prism_back(poly(A + [(-23.9, -9), (23.9, -9)]), 25.1, 27.3, 1.8), B.prism_y(rrect(0, -11, 32, 24, 2), 8.2, 21))
    B.cut(c, *[B.box(x - .4, x + .4, 22, 26, 13, 24) for x in range(-10, 11, 4)])
    for x in (-10, 0, 10):                                    # безвинтовые вводы снизу [В — рис. «Установка»]
        B.cut(c, B.box(x - 2.2, x + 2.2, -24, -19, 11, 15.4))
        P.append((B.box(x - 2.2, x + 2.2, -19.4, -19.05, 11, 15.4), 'cav'))
    P.append((c, 'body'))
    return P


# ------------------------------------------------------------------ диммер, термостат
def tooth(r0, r1, n):
    """Накатка: контур из n зубцов между радиусами."""
    return [(r * math.cos(math.radians(a)), r * math.sin(math.radians(a))) for i in range(n) for r, a in ((r1, (i - .25) * 360 / n), (r1, (i + .1) * 360 / n), (r0, (i + .2) * 360 / n), (r0, (i + .65) * 360 / n))]


def m_dimmer(B, W):
    """Диммер ATN••23: всего 52 [Ч]; вылет ручки 21,5 — промер фото, за суппортом 30,5 [Ф]; суппорт со срезанными углами [В]."""
    P, f = [], 11.5
    O = [p for k in range(4) for p in rot([(-31, 35.5), (-17, 35.5), (-17, 33.8), (17, 33.8), (17, 35.5), (31, 35.5), (35.5, 31)], k)]
    O = [p for i, p in enumerate(O) if p not in O[:i]]
    s = B.prism_y(poly(O), -1, 0, 'supportD')
    B.cut(s, B.cyl(0, 0, 6, -2, 1))
    for k in range(4):
        B.cut(s, B.cyl(*rot([(30.6, 30.6)], k)[0], 2.1, -2, 1), B.prism_y(poly(rot([(x * .9, z - .5) for x, z in slot_outline()], k)), -2, 1))
        B.join(s, B.prism_y(poly(rot(ribbon(arcpts(0, -2, 34.9, 66, 114, 10), 1.1), k)), -1.6, -.9))   # рёбра-дуги [Ф]
    P.append((s, 'supportD'))
    cover(B, f)
    B.cut('cover', B.cyl(0, 0, 22.6, -13, 0))
    t = B.cyl(0, 0, 23.6, -f - .5, -4)                        # стакан ручки с буртиком [Ф]
    B.cut(t, B.cyl(0, 0, 21.9, -13, -5.2), B.cyl(0, 0, 5.5, -6, -3))
    B.join('cover', t)
    P.append(('cover', 'cover'))
    k = B.cyl(0, 0, 21, -20.7, -5.6, 'knob')                  # ручка Ø42 [Ф]
    B.join(k, B.cone(0, 0, 20.2, 21, -21.5, -20.7))
    for i in range(24):                                       # риски по ободу [Ф]
        a = math.radians(i * 15)
        c, e = math.cos(a), math.sin(a)
        B.join(k, B.prism_y(poly([(20.7 * c - .25 * e, 20.7 * e + .25 * c), (20.7 * c + .25 * e, 20.7 * e - .25 * c), (21.3 * c + .25 * e, 21.3 * e - .25 * c), (21.3 * c - .25 * e, 21.3 * e + .25 * c)]), -17.5, -6))
    P.append((k, 'knob'))
    P.append(stroke(B, [(-13.6, -13.6), (-11.4, -11.4)], .8, -21.5, 'dot'))
    P.append((B.cyl(0, 0, 3, -5.5, 1), 'shaft'))
    b = B.prism_y(poly(HEX(24.4, 25, 11, 11)), 0, 27.4, 'body')   # корпус: восьмигранник с пазами [Ф, В]
    B.join(b, B.prism_back(poly(HEX(24.4, 25, 11, 11)), 27.3, 30.5, 1.6))
    for sx in (1, -1):
        B.cut(b, B.box(*sorted((sx * 22.6, sx * 26)), -3.6, 3.6, 4, 32))
        for z in (-9.6, 9.6):
            B.cut(b, B.box(*sorted((sx * 23.6, sx * 26)), z - .6, z + .6, 4, 32))
    B.cut(b, B.box(-11.8, 11.8, -26, -20.6, 6, 14))
    P.append((b, 'body'))
    for x in (-7.5, -2.5, 2.5, 7.5):                          # четыре зажима снизу [В — схема]
        P.append((B.box(x - 2, x + 2, -24.6, -20.5, 7, 13), 'term'))
    return P


def m_thermo(B, W):
    """Термостат 10 А ATN••35: C 51,5, D 48, E 17,9 [Ч]; ручка, кольцо со ступенькой, рельефная шкала 5…45 в цвет лица, два индикатора [Ф — с. 64, рисунок — с. 190]."""
    f = 11
    cover(B, f)
    B.cut('cover', B.cyl(0, 0, 17.2, -13, -8))
    t = B.cone(0, 0, 17.9, 18.3, -f - .7, -f - .2)              # кольцо вокруг ручки: скат, полка и внутренняя ступенька [Ф]
    B.join(t, B.cyl(0, 0, 18.3, -f - .25, -5))
    B.cut(t, B.cyl(0, 0, 17.4, -13, -f - .25), B.cyl(0, 0, 16.9, -13, -6.4))
    B.join('cover', t)
    B.cut('cover', *[B.prism_y(rrect(x, -18.8, 12.2, 1.6, .75), -12, -10.4) for x in (-12.2, 12.2)])
    P = [('cover', 'cover')]
    k = B.cyl(0, 0, 16, -17.2, -9.95, 'knob')
    B.join(k, B.cone(0, 0, 15.4, 16, -17.9, -17.2))
    B.cut(k, B.prism_y(poly(ribbon([(-11.6, -6.9), (-8.4, -5.0)], 1.1)), -18.5, -17.3))
    P.append((k, 'knob'))
    P.append(stroke(B, [(-11.55, -6.87), (-8.45, -5.03)], 1.05, -17.38, 'dot'))   # дно углубления
    P.append((B.cyl(0, 0, 16.85, -9.9, -6.3), 'cav'))         # тёмная щель 0,9 вокруг ручки [Ф]
    r = B.prism_y(rrect(0, 0, 56.3, 56.3, 1.5), -2.68, -2.62, 'slit')   # дно щели между накладкой и рамкой: сквозь неё не видно коробки [У]
    B.cut(r, B.prism_y(rrect(0, 0, 55.6, 55.6, 1.2), -3, -2))
    P.append((r, 'slit'))
    for s, x, z in (('5', -17.6, -11), ('10', -21.7, 0), ('15', -19.3, 11), ('20', -11.8, 18.6), ('25', 0, 21.8), ('30', 11.8, 18.6), ('35', 19.2, 11), ('40', 21.8, 0), ('45', 17.9, -11)):
        P += [(b, 'scale') for b, _ in text(B, s, x, z, 3.4, -f, w=.15, gap=.2)]
    P += [(B.prism_y(rrect(x, -18.8, 12.1, 1.5, .7), -10.75, -10.4), n) for x, n in ((-12.2, 'ledA'), (12.2, 'ledB'))]
    b = B.prism_y(rrect(0, 0, 48, 48, 10), -.1, 31.6, 'body')
    B.join(b, B.prism_y(rrect(0, 0, 45, 45, 2), -5, 0), B.prism_back(rrect(0, 0, 48, 48, 10), 31.5, 33.6, 1.2))
    for sz in (1, -1):                                        # вентиляционные прорези [В — рис.]
        B.cut(b, *[B.box(x - .6, x + .6, *sorted((sz * 23, sz * 25)), d, d + 9) for x in (-15, -11, -7, 7, 11, 15) for d in (8, 19.5)])
    for i, x in enumerate((-15, -9, -3, 6, 12)):              # зажимы LOUT, L, N и датчик [В — схема]
        B.cut(b, B.cyl(x, -16, 2.2, 31, 35), B.box(x - 2, x + 2, -25, -22, 24, 29))
        q = B.cyl(x, -16, 2.1, 31.2, 32.4)
        B.cut(q, B.box(x - 3, x + 3, -16.3, -15.7, 32, 33))
        P.append((q, 'term'))
    P.append((b, 'body'))
    return P


def m_mono(B, W):
    """Термостат программируемый ATN000138: 86 × 86 × 43 = 17 + 26 [Ч — с. 213]; рамка лица, экран 62,7 × 45,8, планка с пятью кнопками [Ф — с. 67, рисунок — с. 189]."""
    f = 17
    t = B.prism_y(rrect(0, 0, 86, 86, 3), -13.4, -4, 'cover')
    B.join(t, B.prism_back(rrect(0, 0, 86, 86, 3), -4, 0, 2.4), B.prism_y(rrect(0, 0, 86, 86, 3), -15.4, -13.4, taper=-26))
    u = B.prism_y(poly([(-42, -29.9), (42, -29.9), (42, 40.6), (40.6, 42), (-40.6, 42), (-42, 40.6)]), -f, -15.2)   # лицевая панель над планкой
    B.join(t, u, B.prism_y(poly([(-40.6, -42), (40.6, -42), (42, -40.6), (42, -35.4), (-42, -35.4), (-42, -40.6)]), -f + .3, -15.2))
    B.cut(t, B.prism_y(rrect(0, 9.1, 63.4, 46.5, .8), -f - 1, -f + .8), B.box(-44, 44, -35.35, -34.75, -f - 1, -14.4))
    P = [(t, 'cover')]
    X = [-42, -20.6, -6.8, 6.8, 20.6, 42]                     # пять кнопок планки
    P += [(B.prism_y(poly([(a + .25, -34.7), (b - .25, -34.7), (b - .25, -30.45), (a + .25, -30.45)]), -f - .1, -15.2), 'btn') for a, b in zip(X, X[1:])]
    P.append((B.box(-41.9, 41.9, -35.4, -29.9, -16.85, -15.2), 'gap'))
    P.append((B.prism_y(rrect(0, 9.1, 63.3, 46.4, .8), -f + .35, -f + .9), 'lcd'))
    P += screens.atn138(B, -f + .35, -f)
    b = B.prism_y(poly(HEX(24.8, 24.8, 11, 11)), -.1, 24.8, 'body')   # корпус восьмигранный [Ч — схема]
    B.join(b, B.prism_back(poly(HEX(24.8, 24.8, 11, 11)), 24.7, 26, 1))
    for sx in (1, -1):
        B.cut(b, B.box(*sorted((sx * 22.6, sx * 26)), -3.6, 3.6, -1, 27))
    P.append((b, 'body'))
    for x in (-12, -7, -2, 3, 9, 13):
        B.cut(b, B.cyl(x, -15, 1.9, 24.8, 27))
        q = B.cyl(x, -15, 1.85, 24.7, 25.6)
        B.cut(q, B.box(x - 3, x + 3, -15.3, -14.7, 25.2, 26))
        P.append((q, 'term'))
    return P


# ------------------------------------------------------------------ прочее
def m_audio(B, W):
    """Аудиорозетка ATN••87: два винтовых зажима на ±12 [Ф]; 42 — длина с зажимами (29 от стены, 13 сзади) [Ч, доли Ф]."""
    cover(B, 12)
    B.cut('cover', B.cyl(-12, 0, 4, -13, -9), B.cyl(12, 0, 4, -13, -9))
    P = [('cover', 'cover'), (B.prism_y(poly(HEX(20.6, 23.2, 8.8, 10)), .4, 3.2, 'hold'), 'hold')]
    for x, n in ((-12, 'ringR'), (12, 'ringB')):
        h = B.prism_y(poly([(x + 6.35 * math.cos(math.radians(a)), 6.35 * math.sin(math.radians(a))) for a in range(0, 360, 60)]), -15.2, -12)
        T = [(x + a, z) for a, z in tooth(4.95, 5.35, 18)]
        B.join(h, B.prism_y(poly(T), -18.6, -15.1), B.cyl(x, 0, 3.6, -20.5, -18.5))
        P.append((h, 'post'))
        P.append((B.cyl(x, 0, 5.5, -20, -18.6), n))
        k = B.prism_y(poly([(x + a, z) for a, z in tooth(5.35, 5.75, 18)]), -28.4, -20)
        B.join(k, B.cone(x, 0, 4.9, 5.35, -29, -28.4))
        B.cut(k, B.cyl(x, 0, 2.1, -30, -21))
        P += [(k, 'post'), (B.cyl(x, 0, 2.05, -21.6, -21.2), 'cav')]
        r = B.cyl(x, 0, 2, -11, 13)
        B.join(r, B.prism_y(poly([(x + 4.6 * math.cos(math.radians(a)), 4.6 * math.sin(math.radians(a))) for a in range(0, 360, 60)]), 3.1, 6.2), B.cyl(x, 0, 4.2, 6.1, 7))
        P.append((r, 'post'))
    return P


def m_cable(B, W):
    """Вывод кабеля ATN••99: всего 49 [Ч] = 27 + 22; козырёк с выходом вниз [Ф]."""
    cover(B, 12)
    pr = [(27.2, -11.9), (27.2, -12.3), (12, -17.2), (-4, -22.0), (-16, -25.1), (-24, -26.7), (-27.4, -27), (-27.4, -11.9)]
    B.join('cover', B.prism_x(pr, -24.7, 24.7))
    B.cut('cover', B.prism_x([(9, -10), (9, -16.4), (-4, -20.4), (-16, -23.5), (-24, -25.1), (-28.5, -25.4), (-28.5, -12.1), (-12, -10)], -23.2, 23.2))
    P = [('cover', 'cover')]
    h = B.prism_y(poly(HEX(20.6, 23.2, 8.8, 10)), .4, 3.2, 'hold')
    B.cut(h, B.prism_y(rrect(0, 4, 22, 16, 3), 0, 4))
    P.append((h, 'hold'))
    P.append((B.box(-9, 9, -9.5, -5, -2.2, .5), 'clamp'))     # прижим кабеля с двумя винтами [У]
    for x in (-6.8, 6.8):
        q = B.cyl(x, -7.2, 1.9, -3.4, -2.1)
        B.cut(q, B.box(x - 3, x + 3, -7.5, -6.9, -4, -2.8))
        P.append((q, 'term'))
    return P


def m_cap(B, W):
    """Заглушка без суппорта ATN••09: 56,2 × 56,2 × 9,1 [Ч] (55,5 накладка, 56,2 — по зацепам). Лицо на 12 мм от стены, как у соседних механизмов [У]."""
    f, b = 12, 12 - 9.1
    B.bevel(0, 0, F, F, 1.2, -f, -b, .35, 'cover')
    B.cut('cover', B.prism_y(rrect(0, 0, 52.7, 52.7, .6), -f + 1.6, -b + 1))
    a = 27.6
    for x in (-15.8, 15.8):
        for k in range(4):
            B.join('cover', B.prism_y(poly(rot([(x - 1.4, a), (x + 1.4, a), (x + 1, 28.1), (x - 1, 28.1)], k)), -5.4, -b))
    B.join('cover', B.box(-.6, .6, -26.5, 26.5, -f + 1.5, -7), B.box(-26.5, 26.5, -.6, .6, -f + 1.5, -7))
    return [('cover', 'cover')]


def m_adapter(B, W):
    """Адаптер 45 × 45 ATN••08: 71 × 71 × 12 [Ч], проём 45 × 45, суппорт с ушками [Ф]."""
    cover(B, 12, flat=False)
    B.cut('cover', B.prism_y(rrect(0, 0, 53.1, 53.1, .6), -9.8, -1), B.prism_y(rrect(0, 0, 45.2, 45.2, .4), -13, 0))
    t = B.prism_y(rrect(0, 0, 47.4, 47.4, .8), -9.9, -4.2)
    B.cut(t, B.prism_y(rrect(0, 0, 45.2, 45.2, .4), -13, 0))
    B.join('cover', t)
    return [('cover', 'cover')]


MAKE = {'atlas-chassis': m_chassis, 'atlas-ears': m_ears, 'atlas-switch1': m_switch(1), 'atlas-switch2': m_switch(2), 'atlas-switch3': m_switch(3), 'atlas-card': m_card,
        'atlas-net1': m_net(1), 'atlas-net2': m_net(2), 'atlas-tv': m_tv, 'atlas-tvc': m_tvc, 'atlas-tvnet': m_tvnet, 'atlas-hdmi': m_hdmi, 'atlas-hdminet': m_hdminet,
        'atlas-usb': m_usb, 'atlas-usbpd': m_usbpd, 'atlas-socketusb': m_socketusb, 'atlas-dimmer': m_dimmer, 'atlas-thermo': m_thermo, 'atlas-mono': m_mono,
        'atlas-audio': m_audio, 'atlas-cable': m_cable, 'atlas-cap': m_cap, 'atlas-adapter': m_adapter}


class Want:
    """Какие части строить: все, кроме названных в off."""

    def __init__(self, off):
        self.off = set(off)

    def __contains__(self, k):
        return k not in self.off


def collect(path, names):
    """Несколько тел одной части — под одним именем; пустые вершины остаются, грани собираются по частям."""
    V, T, cur = [], {}, None
    for l in open(path, encoding='utf-8'):
        if l[:2] in ('o ', 'g '):
            n = l[2:].strip()
            cur = names.get(n) or names.get(re.sub(r' \(\d+\)$', '', n)) or n
        elif l.startswith('v '):
            V.append(l.rstrip())
        elif l.startswith('f '):
            T.setdefault(cur, []).append('f ' + ' '.join(t.split('/')[0] for t in l.split()[1:]))
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(V) + '\n')
        for k, L in T.items():
            f.write('o ' + k + '\n' + '\n'.join(L) + '\n')
    return {k: len(L) for k, L in T.items()}


if __name__ == '__main__':
    from atlas_data import DATA
    out = os.path.abspath(sys.argv[1])
    os.makedirs(out, exist_ok=True)
    ids = [a for a in sys.argv[2:] if a in MAKE] or list(MAKE)
    for i in ids:
        with sc.headless(allow_paths=[out]) as d:
            P = MAKE[i](Mesh(d), Want(DATA[i].get('drop', [])))
            d.cmd.file.export_obj(path=os.path.join(out, i + '.obj'), chord=0.05, curved_faces='chord', flat_faces='compact')
        n = collect(os.path.join(out, i + '.obj'), dict(P))
        print(i, sum(n.values()), n, flush=True)
        bad = set(n) - {p for _, p in P}
        if bad:
            print('   ЛИШНИЕ ТЕЛА', bad)
        if 'mesh' in sys.argv or not DATA[i].get('arts'):
            continue
        for a in DATA[i]['arts']:
            if not a.get('step'):
                continue
            with sc.headless(allow_paths=[out]) as d:
                B = Solid(d)
                MAKE[i](B, Want((set(DATA[i].get('opt', [])) - set(a.get('parts', []))) | set(DATA[i].get('drop', []))))
                for u in DATA[i].get('use', []):
                    MAKE[u['id']](B, u['parts'])
                d.cmd.file.export(path=os.path.join(out, a['step'] + '.step'), format='step')
            print('   ', a['step'], os.path.getsize(os.path.join(out, a['step'] + '.step')) // 1024, 'КБ', flush=True)
