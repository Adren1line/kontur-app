#!/usr/bin/env python3
"""BTicino Living Now для Контура: механизмы, клавиши, рамки, суппорты K4702–K4706 и подрозетники 502E–506L (кирпич, бетон), PB502N–PB506N (гипсокартон).
Запуск:  python3 -I build_bt.py <рабочая папка> [id …] [mesh]     (нужен пакет solidcraft)
Пишет <папка>/<id>.obj (сетка) и <id>.step. Данные записей — bt_data.py, в библиотеку переносит pack_bt.py.

Координаты построения — как в ../mech/build_mech.py: X вправо (вид спереди), Z вверх, d — глубина от плоскости отделки в стену (в комнату d < 0); оси модели x = −X, y = −d.
Коробка: Z — вдоль длинной стороны, X — поперёк. Источники: [Ч] размер листа производителя, [В] промер чертежа, [Ф] промер фото, [У] условно — MISSING-bt1.md.
"""
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
for p in (os.path.join(HERE, '..', 'backbox'), os.path.join(HERE, '..', 'mech'), HERE):
    sys.path.insert(0, p)
import solidcraft as sc  # noqa: E402
from build_backbox import poly, rrect  # noqa: E402
from build_atlas import Mesh, Solid, collect  # noqa: E402
from build_mech import ribbon  # noqa: E402
import screens  # noqa: E402

M = 22.5                                                      # модуль: 102,5 / 125 / 147,5 / 192,5 [Ч]
FACE = -9.7                                                   # лицо рамки на 3 и 4 модуля [Ч]; остальные рамки сдвигает программа
BANDS = 9                                                     # полос подсветки экрана термостата: переход тона [Ф]
CW = {1: 22, 2: 45, 3: 67}                                    # ширина клавиши [Ч]


# ------------------------------------------------------------------ клавиши (лицевые накладки) 86 × 22 / 45 / 67 × 7
def cover(B, w, nm, *holes):
    """Накладка на w модулей: лицо, отогнутые верх и низ, упоры; holes — построители вырезов (d0, d1) → тело."""
    W = CW[w] - .1
    B.bevel(0, 0, W, 86, .4, FACE, FACE + 1.5, .25, nm)
    for s in (1, -1):
        B.join(nm, B.box(-W / 2, W / 2, *sorted((s * 41.7, s * 42.95)), FACE + 1, FACE + 7))
        B.join(nm, B.box(-W / 2 + 3, W / 2 - 3, *sorted((s * 26, s * 27.2)), FACE + 1, FACE + 7))
    for h in holes:
        B.cut(nm, h(FACE - 1, FACE + 2.5))
    return (nm, nm)


def two(B, W, *holes):
    """Клавиша на 1 модуль и на 2 модуля (варианты «opt») с одинаковыми вырезами; при двух — заглушки 1/2 модуля K4949 по бокам."""
    P = []
    if 'cover1' in W:
        P.append(cover(B, 1, 'cover1', *holes))
    if 'cover2' in W:
        P.append(cover(B, 2, 'cover2', *holes))
    if 'half' in W:
        for s in (1, -1):                                     # 11,1 × 45,2, глубина 10,8 + 1,5 [Ч]
            h = B.box(*sorted((s * 11.3, s * 22.4)), -22.6, 22.6, -1.5, 0)
            B.join(h, B.box(*sorted((s * 12, s * 21.6)), -21.5, 21.5, -.1, 3))
            for z in (1, -1):
                B.join(h, B.box(*sorted((s * 12.4, s * 21)), *sorted((z * 14, z * 21)), 2.9, 10.8))
            P.append((h, 'half'))
    return P


def led(B, h=30, w=.8):
    """Световая черта клавиши 30 × 0,8 [Ф]."""
    return (B.box(-w / 2, w / 2, -h / 2, h / 2, FACE - .05, FACE + 1.4), 'led')


def body1(B, back, front=-1.5, w=22, nm='body'):
    """Корпус механизма на 1 модуль 22 × 45 [Ч]: лицевая плата, ушки, ступени спинки по виду сбоку K4001 [В]."""
    b = B.box(-w / 2, w / 2, -22.5, 22.5, front, .6, nm)
    B.join(b, B.box(-w / 2 + .6, w / 2 - .6, -21.6, 21.6, .5, min(9, back * .4)), B.box(-w / 2 + .9, w / 2 - .9, -20.4, 20.4, min(9, back * .4) - .1, back * .62))
    B.join(b, B.prism_back(rrect(0, 0, w - 2, 33.4, 1.2), back * .62 - .1, back, .8))
    for s in (1, -1):
        B.cut(b, B.box(-4.2, 4.2, *sorted((s * 21.4, s * 23)), front - 1, 3))
    return (b, nm)


def clamps(B, back, xs=(-5, 5), zs=(-11, 11)):
    """Зажимы: углубления на спинке, дно — тёмная часть [У — места]."""
    P = []
    for x in xs:
        for z in zs:
            P.append((B.cyl(x, z, 2.1, back - .4, back + .15), 'term'))
    return P


def m_switch(back, arrows=False):
    def f(B, W):
        P = two(B, W, lambda a, b: B.box(-.4, .4, -15, 15, a, b)) + [led(B), body1(B, back)] + clamps(B, back)
        P.append((B.box(-6.5, 6.5, -15, 15, -2, -1.4), 'rock'))   # качалка в плоскости стены: выступ 2 [Ч]
        if arrows:                                            # стрелки «вверх» / «вниз» KW06 [Ф]
            for s in (1, -1):
                P += [(B.box(-2, 2, *sorted((s * 27, s * 27.5)), FACE - .06, FACE + .2), 'mark'), (B.box(-2, 2, *sorted((s * 29.6, s * 30.1)), FACE - .06, FACE + .2), 'mark')]
        return P
    return f


def m_socket(usb=False):
    """KW4141: 44,8 × 45,2, вылет 10, глубина 31,5 [Ч]; стакан Ø41,8, внутри Ø39 [В]; дно гнезда 17,5 (ГОСТ 7396.1, С2а). С USB — KW4140A16USB, 48 [Ч]."""
    back = 48 if usb else 31.5

    def f(B, W):
        hole = [lambda a, b: B.cyl(0, 0, 21.3, a, b)]
        port = (15.8, 30.2)
        if usb:
            hole.append(lambda a, b: B.prism_y(rrect(*port, 11, 5, 2), a, b))
        P = [cover(B, 2, 'cover2', *hole)] if 'cover2' in W else []
        if not usb and 'cover3' in W:                         # KW04M3 на 3 модуля, по бокам заглушки 1/2 модуля
            P.append(cover(B, 3, 'cover3', *hole))
            for s in (1, -1):
                P.append((B.box(*sorted((s * 22.55, s * 33.6)), -22.6, 22.6, -1.5, 10.8), 'half'))
        c = B.cyl(0, 0, 20.9, -10, 9.4, 'cup')
        fl = B.box(-22.4, 22.4, -22.6, 22.6, -8, 7.3)
        for s in (1, -1):
            B.cut(fl, B.box(*sorted((s * 20.4, s * 23)), -9.5, 9.5, -9, 8), B.box(-10, 10, *sorted((s * 21.6, s * 23)), -9, 8))
        B.join(c, fl)
        B.cut(c, B.cyl(0, 0, 19.5, -11, 7.5))
        for s in (1, -1):
            B.cut(c, B.cyl(s * 9.5, 0, 2.9, 7, 10))
            B.join(c, B.box(*sorted((s * 17.6, s * 20)), 3.4, 6.2, -7.5, 7.6), B.box(*sorted((s * 17.6, s * 20)), -6.2, -3.4, -7.5, 7.6))
        P.append((c, 'cup'))
        for s in (1, -1):                                     # отверстия штырей Ø5,6 на 19 мм, за ними шторки; лепестки заземления в окнах дна [Ф]
            P.append((B.cyl(s * 9.5, 0, 2.95, 9.2, 9.5), 'cav'))
            P.append((B.box(s * 9.5 - 2.2, s * 9.5 + 2.2, -2.75, -1.1, 8.7, 9.3), 'shutter'))
            B.cut(c, B.box(-2, 2, *sorted((s * 15.4, s * 19)), 7, 10))
            P.append((B.box(-2.1, 2.1, *sorted((s * 15.3, s * 19.1)), 9.2, 9.5), 'cav'))
            g = B.prism_x(ribbon([(s * 18, 9), (s * 18.6, 2), (s * 18.5, -1), (s * 16.6, -4.2), (s * 18.7, -6.6)], .8), -1.5, 1.5)
            P.append((g, 'earth'))
        b = B.box(-20.4, 20.4, -20.8, 20.8, 9.3, back * .7, 'body')
        for sx in (1, -1):
            for sz in (1, -1):
                B.join(b, B.prism_back(rrect(sx * 12, sz * 12.6, 15.6, 15.2, 1), back * .7 - .1, back, .8))
                P.append((B.cyl(sx * 12, sz * 12.6, 3, back - .3, back + .12), 'term'))
        B.join(b, B.box(-6, 6, -6.4, 6.4, back * .7 - .1, back - .4))
        P.append((b, 'body'))
        if usb:
            P += [(B.prism_y(rrect(*port, 10.6, 4.6, 1.9), FACE - .1, FACE + 4), 'usb'), (B.prism_y(rrect(*port, 8.4, 2.6, 1.25), FACE - .2, FACE), 'cav')]
        return P
    return f


def m_jack(back, port):
    """RJ45 KW4279 / RJ11 KW4258: вставка 18,2 × 40,2, вылет 10; шторка внизу, окно маркировки вверху [Ч, В]."""
    w, h = port

    def f(B, W):
        P = two(B, W, lambda a, b: B.box(-9.3, 9.3, -20.3, 20.3, a, b)) + [body1(B, min(back, 14), -1.5, 22, 'insert')]
        B.join('insert', B.box(-9.1, 9.1, -20.1, 20.1, -10, -1.4))
        B.cut('insert', B.box(-7.7, 7.7, .8, 18.2, -11, -9.2), B.box(-w / 2, w / 2, -17.2, -17.2 + h, -11, 2))
        P.append((B.box(-7.5, 7.5, 1, 18, -9.8, -9.1), 'label'))
        P.append((B.box(-w / 2, w / 2, -17.2, -17.2 + h, 1.4, 2.1), 'cav'))
        n = 8 if w > 11 else 4
        for i in range(n):
            x = (i - (n - 1) / 2) * 1.02
            P.append((B.box(x - .25, x + .25, -16.4 + h - 5, -16.4 + h - 1, -4, 1.5), 'pin'))
        if back > 20:                                         # соединитель с тремя ступенями [В]
            b = B.box(-9.4, 9.4, -18, 9.6, 1, back - 5, 'body')
            B.join(b, B.prism_x([(-9, back - 5.1), (-7.5, back - 2), (-3, back), (1, back), (5, back - 2), (7, back - 5.1)], -7.5, 7.5))
            P.append((b, 'body'))
        return P
    return f


def barrel(B, z, screw):
    """Гнездо ТВ: Ø16,2, вылет 9 [Ч, В]; F — резьбовая втулка 3/8″."""
    if screw:
        r = B.cyl(0, z, 7.6, -5, -1, 'nut%g' % z)
        t = B.cyl(0, z, 4.7, -9.2, -4.9)
        for k in range(4):
            B.join(t, B.cyl(0, z, 4.95, -9 + k * 1, -8.6 + k * 1))
        return [(r, 'plug'), (B.cut(t, B.cyl(0, z, 3.4, -10, -5)), 'ring'), (B.cyl(0, z, 3.4, -5.2, -4.8), 'cav'), (B.cyl(0, z, .5, -8.6, -5), 'pin')]
    p = B.cyl(0, z, 8.1, -8, -1, 'plug%g' % z)
    B.cut(p, B.cyl(0, z, 6, -9, -2))
    q = B.cyl(0, z, 4.75, -9.2, -1.9)
    B.cut(q, B.cyl(0, z, 3.6, -10, -2.4))
    return [(p, 'plug'), (q, 'ring'), (B.cyl(0, z, 6, -2.2, -1.9), 'cav'), (B.cyl(0, z, 1.1, -8.4, -2.2), 'pin')]


def m_tv(zs, screw):
    def f(B, W):
        holes = [(lambda z: lambda a, b: B.cyl(0, z, 8.6, a, b))(z) for z in zs]
        P = two(B, W, *holes) + [body1(B, 22, -1.5)]
        for i, z in enumerate(zs):
            P += barrel(B, z, screw or i == 0 and len(zs) == 2)
        return P
    return f


def m_hdmi(B, W):
    """K4284P: вылет 6,5 [Ч], глубина 40 с кабелем [Ч — карточка изделия]."""
    oct_ = lambda e: poly([(-4 + e, -6.6), (-2.2 + e, -9 + e), (4 - e, -9 + e), (4 - e, 9 - e), (-2.2 + e, 9 - e), (-4 + e, 6.6)])
    P = [cover(B, 1, 'cover1', lambda a, b: B.prism_y(oct_(-.4), a, b)), body1(B, 14, -1.5)]
    B.join('body', B.prism_y(oct_(.1), -6.5, -1.4))
    B.cut('body', B.box(-2.6, 2.6, -7.4, 7.4, -7, 3))
    P += [(B.box(-1, 1, -6, 6, -5.6, 2.9), 'pin'), (B.box(-2.6, 2.6, -7.4, 7.4, 2.8, 3.2), 'cav')]
    c = B.prism_back(rrect(0, 0, 13, 22, 3), 13.9, 24, 2.5, 'cord')
    B.join(c, B.cyl(0, 0, 3.6, 23, 40))
    P.append((c, 'cord'))
    return P


def m_rca(B, W):
    P = two(B, W, lambda a, b: B.box(-9.3, 9.3, -20.3, 20.3, a, b)) + [body1(B, 21.5, -1.5)]
    B.join('body', B.box(-9.1, 9.1, -20.1, 20.1, -8.4, -1.4))
    for z, k in ((9, 'white'), (-9, 'red')):
        r = B.cyl(0, z, 4.15, -9.4, -8.3)
        s = B.cyl(0, z, 6, -8.8, -8.3)
        P += [(s, k), (B.cut(r, B.cyl(0, z, 1.6, -10, -8.2)), 'ring'), (B.cyl(0, z, 1.6, -8.5, -8.3), 'cav')]
    return P


def m_speaker(B, W):
    P = two(B, W, lambda a, b: B.box(-9.3, 9.3, -20.3, 20.3, a, b)) + [body1(B, 20, -1.5)]
    B.join('body', B.box(-9.1, 9.1, -20.1, 20.1, -8.4, -1.4))
    for x, k in ((-4.4, 'red'), (4.4, 'cord')):
        P += [(B.prism_x([(1, -8.3), (13, -8.3), (13, -9.4), (1, -10.4)], x - 3.4, x + 3.4), 'red' if k == 'red' else 'black'), (B.cyl(x, -6, 1.9, -8.6, -8.3), 'cav')]
    return P


def m_usb(B, W):
    """K4192C: вылет 8, глубина 33 [Ч]; окно KW11C 14 × 6,4 [Ф]."""
    P = [cover(B, 1, 'cover1', lambda a, b: B.box(-7, 7, -3.2, 3.2, a, b)), body1(B, 33, -1.5)]
    B.join('body', B.box(-8.6, 8.6, -19.5, 19.5, -8, -1.4))
    P += [(B.prism_y(rrect(0, 0, 13, 5.6, 1.2), -9, -7.9), 'usb'), (B.prism_y(rrect(0, 0, 9, 3.2, 1.5), -9.1, -8.9), 'cav'), (B.box(-3.2, 3.2, -.35, .35, -9.3, -9), 'pin')]
    for x in (-6, 0, 6):
        P.append((B.box(x - 1, x + 1, 22.4, 22.62, 14, 18), 'term'))
    B.join('body', B.box(-10, 10, -21.6, 21.6, 8, 31))
    return P


def m_card(B, W):
    """K4549 (57 × 45,2, глубина 31,3) с клавишей KW22 на 3 модуля [Ч]; кожух клавиши — вид сбоку листа клавиш [В]."""
    F = FACE
    k = B.bevel(0, 0, 66.9, 86, .4, F, F + 1.5, .25, 'cover')
    pr = [(19.5, F + .5), (19.5, F - 2.4), (8, F - 6.6), (-6, F - 11.8), (-17, F - 15), (-20, F - 14.4), (-24.5, F + .5)]
    B.join(k, B.prism_x(pr, -33.45, 33.45))
    B.cut(k, B.prism_x([(23, F - 8), (23, F + 3), (17.6, F + 3), (17.6, F - 1.4), (20.4, F - 8)], -28.5, 28.5))
    for s in (1, -1):
        B.join(k, B.box(-33.4, 33.4, *sorted((s * 41.7, s * 42.95)), F + 1, F + 7))
    P = [(k, 'cover'), (B.box(-28, 28, 17.6, 23, F + 2.8, F + 3.2), 'cav')]
    b = B.box(-28.5, 28.5, -22.6, 22.6, F + 3.4, 2, 'body')
    B.join(b, B.box(-26, 26, -21, 21, 1.9, 20), B.prism_back(rrect(0, 0, 50, 36, 2), 19.9, 31.3, 1.5))
    P.append((b, 'body'))
    for s in (1, -1):                                         # две заглушки по 1/2 модуля K4949 рядом [Ч — каталог, с. 78]: видна только узкая полоса
        P.append((B.box(*sorted((s * 28.6, s * 33.6)), -22.6, 22.6, -1.5, 3), 'half'))
    for x in (-15, -5, 5, 15):
        P.append((B.cyl(x, 12, 2.1, 31, 31.45), 'term'))
    return P


def m_thermo(B, W):
    """Термостат 4441: 2 модуля, 45 × 86, всего 50 [Ч] = 10 + 40; лицо — стекло без отдельной клавиши, полоса подсветки за цифрами [Ф]."""
    b, _ = body1(B, 40, w=44.6)
    for s in (1, -1):                                         # срез корпуса у нижнего угла и прорези [В — вид сзади листа]
        B.cut(b, *[B.box(x - .5, x + .5, *sorted((s * 15.2, s * 23)), 26, 41) for x in (-14, -10, -6)])
    P = [(b, 'body')]
    B.box(-22.3, 22.3, -42.9, 42.9, FACE + .8, FACE + 3, 'rim')
    for s in (1, -1):
        B.join('rim', B.box(-22.3, 22.3, *sorted((s * 41.7, s * 42.9)), FACE + 2, FACE + 7))
    P.append(('rim', 'cover'))
    P.append((B.bevel(0, 0, 44.9, 86, .4, FACE - .1, FACE + .9, .3, 'glass'), 'glass'))
    for i, h in enumerate(23 - 2 * k for k in range(BANDS)):                    # подсветка: к середине темнее [Ф]
        P.append((B.box(-22.2, 22.2, 1 - h, 1 + h, FACE - .115 - .004 * i, FACE), 'band%d' % (i + 1)))
    P += screens.kw4441(B, FACE - .15)
    for x in (1, 6, -2, 3, 8):                                # клеммы N, L и NC, C, NO [Ч — схема]
        z = 9 if x in (1, 6) else -9
        P.append((B.box(x - 1.9, x + 1.9, z - 2.4, z + 2.4, 39.6, 40.1), 'term'))
    return P


def m_cable(B, W):
    """K4953: вывод кабеля Ø9, 17,9 + 10 [Ч]."""
    P = two(B, W, lambda a, b: B.cyl(0, 0, 8.1, a, b)) + [body1(B, 17.9, -1.5)]
    t = B.cyl(0, 0, 7.6, -10, -1.4, 'plug')
    B.cut(t, B.cyl(0, 0, 4.5, -11, 1))
    B.cut('body', B.cyl(0, 0, 4.5, -3, 19))
    return P + [(t, 'plug'), (B.cyl(0, 0, 4.5, 3, 3.4), 'cav')]


def m_blank(B, W):
    return two(B, W) + [body1(B, 12, -1.5)]


# ------------------------------------------------------------------ рамки: полосы и планка модуля
def m_plate(B, W):
    """Боковая полоса 28,75, средняя 26 (71 − 45), планка под клавиши на модуль [Ч]; два слоя по виду сбоку [В]."""
    P = []
    for nm, w in (('side', 28.65), ('mid', 25.9)):
        a = B.bevel(0, 0, w, 86, .8, FACE, FACE + 4.2, .5, nm)
        B.join(a, B.prism_y(rrect(0, 0, w - 2.6, 83, 1), FACE + 4.1, 0))
        B.cut(a, B.box(-w / 2 + 2.6, w / 2 - 2.6, -40, 40, -3.3, 1))   # полость под фланец суппорта
        P.append((a, nm))
    b = []
    for s in (1, -1):
        r = B.box(-M / 2, M / 2, *sorted((s * 27.4, s * 41)), -5.4, -2.2)
        B.cut(r, B.box(-7.4, -3.6, *sorted((s * 30, s * 34)), -6, -2), B.box(3.6, 7.4, *sorted((s * 30, s * 34)), -6, -2))
        b.append((r, 'bar'))
    return P + b


# ------------------------------------------------------------------ суппорты
def screw(B, x, z, d, l=23):
    m = B.cyl(x, z, 3.1, d - 1.8, d)
    B.join(m, B.cyl(x, z, 1.5, d - .1, d + min(l, 20)))
    B.cut(m, B.box(x - 2, x + 2, z - .4, z + .4, d - 2.5, d - 1), B.box(x - .4, x + .4, z - 2, z + 2, d - 2.5, d - 1))
    return (m, 'screw')


def m_sup(n, W0, back, t, r, scr):
    """Суппорт на n модулей: фланец W0 × 72 × t, стакан до back [Ч]; окно по модулям, зубцы на полмодуля [В]."""
    def f(B, W):
        w = n * M + .4
        s = B.bevel(0, 0, W0, 72, r, -t, 0, min(1, t - .6), 'support')
        B.join(s, B.prism_y(rrect(0, 0, w + 5, 50.4, 1), -.1, back - 3))
        B.cut(s, B.box(-w / 2, w / 2, -22.8, 22.8, -9, 20))
        for i in range(2 * n):
            x = (i - n + .5) * M / 2
            for q in (1, -1):
                B.join(s, B.box(x - 2.2, x + 2.2, *sorted((q * 21.9, q * 24.5)), 3, back))
        for x, z in scr:
            B.cut(s, B.prism_y(rrect(x, z, 5.2, 10, 2.5) if n < 6 else rrect(x, z, 10, 5.2, 2.5), -9, 20))
        return [(s, 'support')] + [screw(B, x, z, -t + .9) for x, z in scr]
    return f


def m_sup2(B, W):
    """K4702: 76 × 72, вылет 6,3, глубина 12 [Ч]; крюки сцепки по бокам, четыре ушка под винты 60 мм [В, Ф]."""
    c = 9
    o = [(-35.4 + c, -36), (35.4 - c, -36), (35.4, -36 + c), (35.4, 36 - c), (35.4 - c, 36), (-35.4 + c, 36), (-35.4, 36 - c), (-35.4, -36 + c)]
    s = B.prism_y(poly(o), -2.4, 0, 'support')
    for q in (1, -1):                                         # крюки: слева выше, справа ниже — соседние суппорты заходят друг в друга
        B.cut(s, B.box(-36, -32.4, *sorted((q * 10.6, q * 16.4)), -3, 1), B.box(32.4, 36, *sorted((q * 16.8, q * 22.6)), -3, 1))
        B.join(s, B.box(-38, -32, *sorted((q * 17.2, q * 22.2)), -2.4, 0), B.box(32, 38, *sorted((q * 11, q * 16)), -2.4, 0))
    B.join(s, B.prism_y(rrect(0, 0, 51, 51, 3), -6.3, 9))
    B.cut(s, B.prism_y(rrect(0, 0, 45.4, 45.6, 1), -9, 20))
    for i in range(4):
        x = (i - 1.5) * M / 2
        for q in (1, -1):
            B.join(s, B.box(x - 2.2, x + 2.2, *sorted((q * 21.9, q * 24.5)), 3, 12))
    P = []
    for x, z in ((30, 0), (-30, 0), (0, 30), (0, -30)):
        a, b = (6, 17) if x else (17, 6)
        B.cut(s, B.prism_y(rrect(x, z, a, b, 2.9), -3, 1))
        e = B.prism_y(rrect(x, z, a - .1, b - .1, 2.8), -1.2, -.2)
        B.cut(e, B.prism_y(rrect(x, z, a - 2.6 if x else a - 5, b - 5 if x else b - 2.6, 1.6), -3, 1))
        P.append((e, 'metal'))
    return [(s, 'support')] + P + [screw(B, x, 0, -1.2, 12) for x in (30, -30)]


# ------------------------------------------------------------------ подрозетники
def arch(c, w, d0, d1):
    """Ввод в стенке: арка шириной w (по длине стенки) от глубины d0 до d1."""
    r = w / 2
    return [(c - r, d1), (c + r, d1), (c + r, d0 + r)] + [(c + r * math.cos(math.radians(a)), d0 + r - r * math.sin(math.radians(a))) for a in range(15, 180, 15)] + [(c - r, d0 + r)]


def wall_kos(B, body, side, half, kos, out):
    """Вводы стенки: side 'x' — длинные стенки (|X| = half), 'z' — короткие (|Z| = half); kos — [(id, знак, центр, ширина, d0, d1)]."""
    pr = B.prism_x if side == 'x' else B.prism_z
    for i, s, c, w, d0, d1 in kos:
        a, b = sorted((s * (half - 4), s * (half + 3)))
        B.cut(body, pr(arch(c, w, d0, d1), a, b))
        a, b = sorted((s * (half - 1.7), s * (half - .1)))
        out.append((pr(arch(c, w - 1.4, d0 + .7, d1 - .7), a, b, i), i))
    return out


def m_brick(key):
    """503E, 504E, 506L: манжета 13 мм, фланец B × A, корпус; вводы по листу BT00261 [Ч, В]."""
    from bt_data import BOX
    D = BOX[key]

    def f(B, W):
        A, L, H, base = D['A'], D['B'], D['E'], 1.3
        cA, cL = D['collar']
        bA, bL = D['body']
        b = B.prism_y(rrect(0, 0, cA, cL, 3), 0, 13.2, 'body')
        if D.get('ends'):                                     # 506L: фланец сужается к торцам [Ф]
            e, k = D['ends']
            fl = B.prism_y(poly([(-A / 2 + k, -L / 2), (A / 2 - k, -L / 2), (A / 2, -L / 2 + e), (A / 2, L / 2 - e), (A / 2 - k, L / 2), (-A / 2 + k, L / 2), (-A / 2, L / 2 - e), (-A / 2, -L / 2 + e)]), 12, 13.8)
        else:
            fl = B.prism_y(rrect(0, 0, A, L, 7), 12, 13.8)
        B.join(b, fl, B.prism_back(rrect(0, 0, bA, bL, 3), 13.7, H, 1.2))
        B.cut(b, B.prism_y(rrect(0, 0, cA - 3.5, cL - 4, 2), -1, 14), B.prism_back(rrect(0, 0, bA - 3.6, bL - 3.6, 2), 13.9, H - base, 1.2))
        out = [(b, 'body')]
        for z, x in D['screws']:                              # металлические ушки и винты [Ч — межосевое, Ф — вид]
            e = B.box(x - 4, x + 4, *sorted((z - math.copysign(4, z), z + math.copysign(6 if not x else 4, z))), 13.4, 14.4)
            out += [(e, 'clip'), (B.cut(B.cyl(x, z, 3, 12, 13.5), B.cyl(x, z, 1.2, 11, 14)), 'clip')]
        wall_kos(B, 'body', 'x', bA / 2, D['kx'], out)
        wall_kos(B, 'body', 'z', bL / 2, D['kz'], out)
        for i, z in D['kb']:                                  # решётки 32 × 32 в дне
            B.cut('body', B.prism_y(rrect(0, z, 32, 32, 3), H - 3, H + 1))
            B.prism_y(rrect(0, z, 30.8, 30.8, 2.6), H - base, H - .1, i)
            out.append((i, i))
        return out
    return f


def m_502e(B, W):
    """502E: 71 × 70,8 × 52,7, внутри 48; винты на 60 мм по обеим осям; вводы Ø20: по два на стенку и четыре в дне [Ч, Ф]."""
    H = 52.7
    b = B.prism_y(rrect(0, 0, 71, 70.8, 1.5), 0, 9, 'body')
    B.join(b, B.prism_back(rrect(0, 0, 68, 68, 2), 8.9, H, .8))
    B.cut(b, B.prism_y(rrect(0, 0, 65, 65, 1.5), -1, 9), B.prism_back(rrect(0, 0, 65, 65, 1.5), 8.9, 48, .8))
    for x, z in ((30, 0), (-30, 0), (0, 30), (0, -30)):
        p = B.prism_y(rrect(x * 1.04, z * 1.04, 7, 7, 1), 1, 24)
        B.cut(p, B.cyl(x, z, 1.4, 0, 20))
        B.join(b, p)
    out = [(b, 'body')]
    from bt_data import BOX
    D = BOX['bt-502e']
    for side, ks in (('x', D['kx']), ('z', D['kz'])):
        pr = B.prism_x if side == 'x' else B.prism_z
        for i, s, c, w, d0, d1 in ks:
            C = lambda r: [(c + r * math.cos(k * math.pi / 12), (d0 + d1) / 2 + r * math.sin(k * math.pi / 12)) for k in range(24)]
            B.cut(b, pr(C(10.3), *sorted((s * 29.5, s * 37))))
            out.append((pr(C(9.6), *sorted((s * 32.3, s * 33.6)), i), i))
    for i, x, z in D['kbase']:
        B.cut(b, B.cyl(x, z, 10.3, 46, 54))
        out.append((B.cyl(x, z, 9.6, 50, H - .2, i), i))
    return out


def m_dry(key):
    """PB502N…PB506N: корпус под отверстия Ø68, борт A × B, мягкие вводы на скруглённых углах [Ч — размеры, сверление; Ф — места вводов]."""
    from bt_data import BOX
    D = BOX[key]

    def f(B, W):
        A, L, H = 71, D['B'], D['E']
        s = D['step'] * (D['n'] - 1) / 2                      # центры крайних отверстий
        R = 33.4
        out_ = lambda e: rrect(0, 0, 2 * (R - e), 2 * (s + R - e), R - e - (.2 if s < 1 else 4))
        b = B.prism_y(rrect(0, 0, A, L, 9), 0, 1.4, 'body')
        B.join(b, B.prism_back(out_(0), 1.3, H, 1))
        B.cut(b, B.prism_back(out_(1.7), -1, H - 2, 1))
        for z, x in D['screws']:
            p = B.cyl(x, z, 3.1, 1, H - 6)
            B.cut(p, B.cyl(x, z, 1.3, 0, 26))
            B.join(b, p)
        P = [(b, 'body')]
        inner = B.prism_back(out_(1.5), 2, H - .5, 1, 'tool')
        for i, x, z, a, w in D['soft']:                       # мембрана: сектор стенки, наружу — кольцо под гофру
            c, q = math.cos(math.radians(a)), math.sin(math.radians(a))
            at = lambda u, v: (x + u * c - v * q, z + u * q + v * c)
            W_ = w / 2 + 3
            m = B.prism_y(poly([at(-5, -W_), at(6, -W_), at(6, W_), at(-5, W_)]), 22, H - 3)
            hole = B.prism_y(poly([at(-5, -W_), at(6, -W_), at(6, W_), at(-5, W_)]), 22, H - 3)
            shell = B.prism_back(out_(-.25), 1.4, H - .4, 1)
            B.op('intersect', m, [shell])
            B.op('cut', m, [inner], keep=True)
            B.cut(b, hole)
            P.append((m, i))
        for z, x in D['claws']:                               # лапки: винт в борту и металлический захват
            P += [(B.cyl(x, z, 2.6, -.6, 1.2), 'clip'), (B.cyl(x, z, 1.2, 1, 34), 'clip')]
        return P + [(inner, '_tool')]
    return f


MAKE = {'bt-switch': m_switch(32), 'bt-switch4': m_switch(30), 'bt-shutter': m_switch(29, True), 'bt-dimmer': m_switch(35), 'bt-socket': m_socket(), 'bt-socketusb': m_socket(True),
        'bt-rj45': m_jack(31, (11.9, 13)), 'bt-rj11': m_jack(16, (9.6, 12)), 'bt-tv': m_tv((0,), False), 'bt-tvf': m_tv((0,), True), 'bt-tvsat': m_tv((9.4, -9.4), False),
        'bt-hdmi': m_hdmi, 'bt-rca': m_rca, 'bt-speaker': m_speaker, 'bt-usbc': m_usb, 'bt-card': m_card, 'bt-cable': m_cable, 'bt-thermo': m_thermo, 'bt-blank': m_blank,
        'bt-plate': m_plate, 'bt-k4702': m_sup2, 'bt-k4703': m_sup(3, 113, 17, 2, 16, [(41.75, 0), (-41.75, 0)]), 'bt-k4704': m_sup(4, 135.5, 17, 2, 16, [(54.25, 0), (-54.25, 0)]),
        'bt-k4706': m_sup(6, 187, 17, 3, 24, [(x, z) for x in (50, -50) for z in (30, -30)]),
        'bt-502e': m_502e, 'bt-503e': m_brick('bt-503e'), 'bt-504e': m_brick('bt-504e'), 'bt-506l': m_brick('bt-506l'),
        'bt-pb502n': m_dry('bt-pb502n'), 'bt-pb503n': m_dry('bt-pb503n'), 'bt-pb504n': m_dry('bt-pb504n'), 'bt-pb506n': m_dry('bt-pb506n')}


class Want:
    """Какие части строить: все, кроме названных."""

    def __init__(self, *off):
        self.off = off

    def __contains__(self, k):
        return k not in self.off


if __name__ == '__main__':
    out = os.path.abspath(sys.argv[1])
    os.makedirs(out, exist_ok=True)
    for i in [a for a in sys.argv[2:] if a in MAKE] or list(MAKE):
        p = os.path.join(out, i)
        with sc.headless(allow_paths=[out]) as d:
            P = MAKE[i](Mesh(d), Want())
            d.cmd.file.export_obj(path=p + '.obj', chord=0.05, curved_faces='chord', flat_faces='compact')
        n = collect(p + '.obj', dict(P))
        T, skip = [], False                                   # инструменты построения в сетку не идут
        for l in open(p + '.obj', encoding='utf-8').read().split('\n'):
            if l.startswith('o '):
                skip = l == 'o _tool'
            if not skip or l.startswith('v '):
                T.append(l)
        open(p + '.obj', 'w', encoding='utf-8').write('\n'.join(T))
        n.pop('_tool', None)
        print(i, sum(n.values()), n, flush=True)
        bad = set(n) - {q for _, q in P}
        if bad:
            print('   ЛИШНИЕ ТЕЛА', bad)
        if 'mesh' in sys.argv:
            continue
        with sc.headless(allow_paths=[out]) as d:
            MAKE[i](Solid(d), Want(*({'bt-socket': ('cover3', 'half')}.get(i, () if i in ('bt-socketusb',) else ('cover2', 'half')))))
            d.cmd.file.export(path=p + '.step', format='step')
        print('   step', os.path.getsize(p + '.step') // 1024, 'КБ', flush=True)
