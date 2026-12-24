#!/usr/bin/env python3
"""Механизмы и рамки Systeme Electric (Schneider Electric) ArtGallery для Контура: лицо 70,2 × 70,2 во всё окно рамки; нутро — готовые части записей atlas-*.
Запуск:  python3 -I build_gal.py <рабочая папка> [id …] [mesh]     (нужен пакет solidcraft)
Пишет <папка>/<id>.obj (только свои части записи) и <название>.step (механизм в сборе). Данные записей — gal_data.py, упаковка — pack_atlas.py.

Плоские накладки ArtGallery стоят на 10,4 мм от стены (у AtlasDesign 10,5…12), окна и гнёзда те же [В], поэтому механизм строится функцией build_atlas
в координатах AtlasDesign с накладкой `gcover` вместо `cover` и целиком утапливается на S = f − 10,4; в библиотеку идёт одна накладка, остальное — `use` c `sink` = S.
Координаты, источники [Ч] / [В] / [Ф] / [У] — как в build_atlas.py; список условного — MISSING-ag1.md.
"""
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_atlas as A  # noqa: E402
import build_frames as R  # noqa: E402
import build_mech as M  # noqa: E402
from atlas_data import DATA  # noqa: E402
from build_atlas import HEX, arcpts, poly, rot, rrect, sc, stroke  # noqa: E402

F, FRONT, BOT = 70.2, 10.4, 2.9                               # накладка [В — паспорта ..45S, ..88, ..89], низ накладки 2,9 [В]
A.G.update({'I': [[(.1, 1), (.1, 0)]], 'P': [[(0, 0), (0, 1), (.42, 1), (.58, .87), (.58, .62), (.42, .48), (0, .48)]]})
A.GW.update({'I': .2, 'P': .58})


class Sink:
    """Сдвиг всего построения: B.S — в стену, B.Z — вверх, мм; B.pre — приставка имён тел (в одной сборке — несколько записей с одинаковыми именами)."""
    S, Z, pre, flip = 0, 0, '', False

    def nm(self, n):
        return n if not self.pre or n is None or n.startswith(self.pre) or re.match(r'[bz]\d+$', n) else self.pre + n

    def op(self, kind, t, tools, *a, **k):
        return super().op(kind, self.nm(t), [self.nm(x) for x in tools], *a, **k)

    def solid(self, L, nm=None):
        return super().solid(L, self.nm(nm))

    def prism_back(self, segs, d0, d1, inset, nm=None):
        return super().prism_back(segs, d0, d1, inset, self.nm(nm))

    def prism_y(self, segs, d0, d1, nm=None, taper=0):
        return super().prism_y(segs, d0, d1, self.nm(nm), taper)

    def prism_x(self, P, x0, x1, nm=None):
        return super().prism_x(P, *((-x1, -x0) if self.flip else (x0, x1)), self.nm(nm))

    def prism_z(self, P, z0, z1, nm=None):
        return super().prism_z(P, z0, z1, self.nm(nm))

    def sketch(self, plane, segs, nm):
        o = plane['origin']
        super().sketch({**plane, 'origin': [o[0], A.rd(o[1] - self.S), A.rd(o[2] + self.Z)]}, segs, nm)


class Mesh(A.Tilt, Sink, A.Mesh0):
    pass


class Solid(A.Tilt, Sink, A.Solid0):
    pass


# ------------------------------------------------------------------ накладка
def gcover(B, f, w=F, nm='cover', flat=True):
    """Накладка 70,2, лицо d = −f, высота 7,5; у низа — уступ до 70,9 (на чертеже 71 с выступами) [В]."""
    b = f - FRONT + BOT
    B.bevel(0, 0, F, F, 1.0, -f, -b, .5, nm)
    for k in range(4):
        B.join(nm, B.prism_y(poly(rot([(-24, 34), (24, 34), (24, 35.45), (-24, 35.45)], k)), -b - .9, -b))
    B.cut(nm, B.prism_y(rrect(0, 0, F - 3.2, F - 3.2, .5), -f + 1.6, -b + 1))
    return nm


A.cover = gcover                                              # функции build_atlas строят с накладкой ArtGallery


def only(P, *own):
    return P, set(own)


def like(fn, f, *own):
    """Механизм AtlasDesign с накладкой ArtGallery: f — вылет его накладки."""
    def g(B, W):
        B.S = f - FRONT
        return only(fn(B, W), *own)
    return g


def g_socket(B, W):
    """Розетка ..43 / ..45: накладка с гнездом Ø40 [В]; гнездо с винтом по центру [В] — от розетки с USB AtlasDesign, корпус — от её обычной розетки."""
    B.S = 12 - FRONT
    gcover(B, 12)
    B.cut('cover', B.cyl(0, 0, 20.0, -13, -9))
    return only([('cover', 'cover')], 'cover')


# ------------------------------------------------------------------ клавиши: 11,4 вверху и 15,6 внизу [В — вид сбоку, Ч 38 − 23], толщина 6,8 [В]
KD, KT = -6.0, -3.6


def g_key(B, x0, x1, nm):
    B.tilt = (KT, 0, KD)
    f = lambda e: rrect((x0 + x1) / 2, 0, x1 - x0 - 2 * e, F - 2 * e, 1)
    B.prism_y(f(0), -7.1, -.8, nm)
    B.join(nm, B.prism_y(f(0), -7.6, -7.1, taper=-45))
    B.cut(nm, B.prism_y(f(1.5), -6, 1))
    B.tilt = None
    return (nm, nm)


def g_switch(n):
    def f(B, W):
        a, g = F / 2, .55                                     # щель между клавишами 1,1 [В]
        P = [g_key(B, -a, a, 'key1')] if n == 1 else [g_key(B, -a, -g, 'key1'), g_key(B, g, a, 'key2')]
        B.tilt = (KT, 0, KD)
        w = lambda x0, x1, h, nm: (B.prism_y(rrect((x0 + x1) / 2, -23.3, x1 - x0, h, .5), -7.72, -7), nm)
        if 'led1' in W:                                       # окошки подсветки [В — ..13S, ..53S]
            P += [w(-7.9, 7.9, 2.3, 'led1')] if n == 1 else [w(-10, -1.5, 2.2, 'led1'), w(1.5, 10, 2.2, 'led2')]
        if n == 2 and 'arrow1' in W:                          # стрелки жалюзи 10,9 × 3,4 на ±17,7 [В — ..19S]
            P += [stroke(B, [(-23.1, 1.7), (-17.7, -1.7), (-12.3, 1.7)], .5, -7.6, 'arrow1'), stroke(B, [(12.3, -1.7), (17.7, 1.7), (23.1, -1.7)], .5, -7.6, 'arrow2')]
        if n == 1 and 'ip44' in W:                            # знак IP44 на клавише и крышке [Ф]
            P += A.text(B, 'IP44', 26.4, -27.6, 3.2, -7.6, 'ip44')
        B.tilt = None
        if n == 2:                                            # тёмная планка под щелью клавиш [У]
            P += [(B.box(-2, 2, -33.5, 33.5, -4.4, -3), 'cav'), (B.box(-2, 2, -15.2, 15.2, -8.3, -7.9), 'cav')]
        return only(P, 'cav', 'key1', 'key2', 'led1', 'led2', 'arrow1', 'arrow2', 'ip44')
    return f


def g_card(B, W):
    """Карточный ..14S: скос сверху 11,6 → 15,7 до z 15,1 [В], карман карты — трапеция ±29,3 / ±27,5 [В], знак карты по фото."""
    pr = [(35.1, -BOT), (35.1, -11.2), (34.5, -11.8), (15.1, -15.7), (-34.6, -15.7), (-35.1, -15.2), (-35.1, -BOT)]
    B.prism_x(pr, -35.1, 35.1, 'cover')
    B.cut('cover', B.prism_x([(33.4, -1), (33.4, -9.6), (14, -11.6), (-33.4, -13.9), (-33.4, -1)], -33.4, 33.4))
    pk = B.prism_x([(36, -17), (36, -10.9), (15.1, -14.4), (15.1, -17)], -31, 31)
    for s in (1, -1):                                         # наклонные бока кармана
        B.cut(pk, B.prism_y(poly([(s * 29.4, 36.5), (s * 27.5, 14.5), (s * 32, 14.5), (s * 32, 36.5)]), -18, -9))
    B.cut('cover', pk, B.prism_x([(15.2, -15.2), (15.2, -14.4), (9, -13.9), (9, -14.9)], -27.4, 27.4))
    P = [('cover', 'cover'), (B.prism_x([(15.1, -14.46), (15.7, -14.36), (15.7, -14), (15.1, -14)], -27.3, 27.3), 'cav')]
    a = math.degrees(math.atan2(3.5, 20.9))
    B.tilt = (-a, 23.6, -12.98)
    P.append((B.prism_y(rrect(0, 0, 15.2, 1.6, .3), -.12, .3), 'led1'))
    B.tilt = None
    q = lambda e: [(0, 2.4 - e), (-5.3 + e, 2.4 - e), (-5.3 + e, -13.2 + e), (5.3 - e, -13.2 + e), (5.3 - e, 2.4 - e), (.1, 2.4 - e)]
    P += [stroke(B, q(.3), .5, -15.7), stroke(B, [(-3.4, 2), (-3.4, -12.8)], .9, -15.7), stroke(B, [(-5.3, -15), (0, -18), (5.3, -15)], .6, -15.7)]
    return only(P, 'cover', 'cav', 'led1', 'mark')


def g_hdmi(B, W):
    """HDMI ..80: окно 16,6 × 15, гнездо горизонтально в верхней части [Ф]; глубина 20,5 — как у ATN..80."""
    f = FRONT
    gcover(B, f)
    B.cut('cover', B.box(-8.3, 8.3, -7.5, 7.5, -f - 1, -f + 4))
    t = B.box(-8.2, 8.2, -7.4, 7.4, -f + .3, 7.5, 'jackH')
    B.join(t, B.box(-7.4, 7.4, -7.1, 7.1, 7.4, 20.5))
    O = [(-7.1, 6.5), (7.1, 6.5), (7.1, 3.4), (5, 1.7), (-5, 1.7), (-7.1, 3.4)]
    pl = lambda e: poly([(x * (1 - e / 7.1), 4.1 + (z - 4.1) * (1 - e / 2.4)) for x, z in O])
    B.cut(t, B.prism_y(pl(0), -f - 1, -f + 9), B.prism_y(pl(0), 14.5, 21))
    P = [('cover', 'cover'), (t, 'jackH')]
    for a, b in ((-f + .4, -f + 8.9), (14.6, 20.4)):          # оболочки гнезда спереди и сзади: проходной модуль
        r = B.prism_y(pl(.02), a, b)
        B.cut(r, B.prism_y(pl(.34), a - 1 if a < 0 else a + .3, b - .3 if a < 0 else b + 1))
        P.append((r, 'shellH'))
    P += [(B.box(-5, 5, 3.65, 4.55, -f + 1.2, -f + 8.7), 'tongue'), (B.box(-5, 5, 3.65, 4.55, 14.8, 19.6), 'tongue')]
    P += [(B.box(-4.7 + i, -4.3 + i, 4.54, 4.62, -f + 1.6, -f + 7), 'pinH') for i in range(10)]
    h = B.prism_y(poly(HEX(20.6, 23.2, 8.8, 10)), .4, 3.2, 'hold')
    B.cut(h, B.box(-8.3, 8.3, -7.5, 7.5, 0, 4))
    return only(P + [(h, 'hold')], 'cover', 'jackH', 'shellH', 'tongue', 'pinH', 'hold')


def g_dimmer(B, W):
    """Диммер ..23: всего 46,5 [Ч] = 16 + 30,5 (корпус — как у AtlasDesign); ручка Ø39,4 с фаской в прорези Ø39,9 [Ф]."""
    gcover(B, FRONT)
    B.cut('cover', B.cyl(0, 0, 20, -13, -8))
    c = B.cyl(0, 0, 21, -FRONT + 1, -5)
    B.cut(c, B.cyl(0, 0, 20, -13, -6.2), B.cyl(0, 0, 5.5, -7, -4))
    B.join('cover', c)
    k = B.cyl(0, 0, 19.7, -14.6, -6.6, 'knob')
    B.join(k, B.cone(0, 0, 18.4, 19.7, -16, -14.6))
    return only([('cover', 'cover'), (k, 'knob'), (B.cyl(0, 0, 3, -6.7, 1), 'shaft')], 'cover', 'knob', 'shaft')


SEG = {'0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '5': 'afgcd', '6': 'afgedc'}


def digit(B, c, x, z, w, h, t, d):
    """Семисегментная цифра: центр (x, z), ширина w, высота h, толщина сегмента t."""
    q, P = t * .55, []
    H, L = {'a': h / 2, 'g': 0, 'd': -h / 2}, {'b': (1, 1), 'c': (1, -1), 'f': (-1, 1), 'e': (-1, -1)}
    for s in SEG[c]:
        p = [(-w / 2 + q, H[s]), (w / 2 - q, H[s])] if s in H else [(L[s][0] * w / 2, L[s][1] * q), (L[s][0] * w / 2, L[s][1] * (h / 2 - q))]
        P.append(stroke(B, [(x + a, z + b) for a, b in p], t, d))
    return P


def screen(B, d):
    """Экран термостата: 23,5 °C, часы и пять значков [Ф]; логотип не рисуется."""
    P = digit(B, '2', -4.4, 4.5, 8.2, 15, 1.9, d) + digit(B, '3', 9, 4.5, 8.2, 15, 1.9, d) + digit(B, '5', 21.6, .3, 3.6, 6.6, .9, d)
    P.append((B.cyl(16, -2.6, .9, d - .1, d + .05), 'mark'))
    P += [stroke(B, [(22.8, 12), (19.8, 12), (19.8, 6.8), (22.8, 6.8)], .8, d)]
    for c, x in (('1', 15.2), ('6', 18.7), ('0', 23.6), ('3', 28)):
        P += digit(B, c, x, 24.5, 2.6, 4.8, .55, d)
    P += [(B.cyl(21.1, 24.5 + s, .35, d - .1, d + .05), 'mark') for s in (-1.2, 1.2)]
    z = -27
    P += [stroke(B, [(24.6, z), (27.4, z)], .55, d), stroke(B, [(11.4, z), (14.2, z)], .55, d), stroke(B, [(12.8, z - 1.4), (12.8, z + 1.4)], .55, d)]
    P += [stroke(B, arcpts(-.6, z, 1.4, 130, 410, 10), .45, d), stroke(B, [(-.6, z + .2), (-.6, z + 1.9)], .45, d)]
    P += [stroke(B, arcpts(-14, z, 1.5, 0, 356, 14), .35, d), stroke(B, [(-14, z + .9), (-14, z), (-13.2, z)], .35, d)]
    P += [(B.box(-27.4 + a, -27.4 + a + 1.2, z + b, z + b + 1.2, d - .1, d + .05), 'mark') for a in (0, 1.7) for b in (-1.5, .2)]
    return P + [stroke(B, arcpts(-27, 23, r, 45, 135, 6), .4, d) for r in (1.2, 2.3, 3.4)]


def th_body(B, r=28.5):
    """Корпус термостата: восьмигранник [Ч — схема паспорта ..38], глубина 43 − 14,5."""
    b = B.prism_y(poly(HEX(24.8, 24.8, 11, 11)), -.1, r - 1.2, 'body')
    B.join(b, B.prism_back(poly(HEX(24.8, 24.8, 11, 11)), r - 1.3, r, 1))
    for sx in (1, -1):
        B.cut(b, B.box(*sorted((sx * 22.6, sx * 26)), -3.6, 3.6, -1, r + 1))
    P = [(b, 'body')]
    for x in (-12, -7, -2, 3, 9, 13):                         # зажимы [Ч — схема]
        B.cut(b, B.cyl(x, -15, 1.9, r - 1.2, r + 1))
        q = B.cyl(x, -15, 1.85, r - 1.3, r - .4)
        B.cut(q, B.box(x - 3, x + 3, -15.3, -14.7, r - .8, r))
        P.append((q, 'term'))
    return P


def g_thermo(B, W):
    """Термостат рамочный ..35: 71 × 71 [Ч], стеклянное лицо [Ф]; глубина — как у ..38 [У]."""
    gcover(B, FRONT)
    B.join('cover', B.prism_y(rrect(0, 0, 45, 45, 2), -FRONT + 1.5, -1))
    return only([('cover', 'cover')] + screen(B, -FRONT) + th_body(B), 'cover', 'mark', 'body', 'term')


def g_mono(B, W):
    """Термостат моноблочный ..38: 87 × 87, всего 43, толщина у стены 14,5 max, углы R4 [Ч, В]."""
    t = B.prism_y(rrect(0, 0, 87, 87, 4), -14, -4.2, 'cover')
    B.join(t, B.prism_y(rrect(0, 0, 87, 87, 4), -14.5, -14, taper=-45), B.prism_back(rrect(0, 0, 87, 87, 4), -4.2, -.6, 3.2))
    B.tilt = None
    return only([('cover', 'cover')] + screen(B, -14.5) + th_body(B), 'cover', 'mark', 'body', 'term')


def lid(B, W):
    """Крышка на оси вверху: 13,1 у оси, 17 внизу, выемка 39,4 у нижней кромки [В — ..46S, ..99], под ней плита 2 мм."""
    P = [(31.2, -4.9)] + arcpts(31.2, -9.0, 4.1, 90, 0, 8)
    P = [(31.2, -5.3)] + [(31.2 + 4.0 * math.sin(math.radians(a)), -9.1 - 4.0 * math.cos(math.radians(a))) for a in range(90, -1, -15)] + [(-33.2, -17.0), (-34.3, -16.7), (-34.9, -15.9), (-35.1, -5.3)]
    B.prism_x(P, -35.1, 35.1, 'lid')
    B.cut('lid', B.prism_x([(30, -5), (30, -11.2), (-32.6, -15.2), (-33.4, -5)], -33.6, 33.6))
    B.prism_y(rrect(0, 0, F, F, 1), -5.2, -BOT, 'cover')
    for k in range(4):
        B.join('cover', B.prism_y(poly(rot([(-24, 34), (24, 34), (24, 35.45), (-24, 35.45)], k)), -BOT - .9, -BOT))
    return [('lid', 'lid'), ('cover', 'cover')]


def g_lid(B, W):
    """Розетка с крышкой ..46: 47 = 17 + 30 [Ч]."""
    P = lid(B, W)
    B.cut('lid', B.prism_y(poly([(-19.7, -36), (19.7, -36), (19.2, -34.2), (-19.2, -34.2)]), -14, -5))
    B.cut('cover', B.cyl(0, 0, 20.3, -6, -1))
    if 'ip44' in W:
        a = math.degrees(math.atan2(3.9, 64.4))
        B.tilt = (-a, -27.4, -16.66)
        P += A.text(B, 'IP44', 26.4, 0, 3.2, 0, 'ip44')
        B.tilt = None
    return only(P, 'lid', 'cover', 'ip44')


def g_cable(B, W):
    """Вывод кабеля ..99: 28 = 17 + 11 [Ч], выход вниз под крышкой [В]."""
    P = lid(B, W)
    B.cut('lid', B.box(-19.7, 19.7, -36, -32, -13.9, -5))
    B.cut('cover', B.prism_y(rrect(0, 2, 24, 16, 3), -6, -1))
    return only(P, 'lid', 'cover')


def g_cap(B, W):
    gcover(B, FRONT)
    return only([('cover', 'cover')], 'cover')


def g_adapter(B, W):
    """Адаптер ..08 для механизмов AtlasDesign: 9,5 мм [Ч], окно 56,4 с зацепами, как у рамки AtlasDesign [Ф]; лицо вровень с накладкой AtlasDesign, 11,8 [У]."""
    f = 11.8
    t = B.bevel(0, 0, F, F, 1.0, -f, -BOT, .5, 'adapter')
    B.cut(t, B.prism_y(rrect(0, 0, F - 3.2, F - 3.2, .5), -f + 1.6, 0))
    B.join(t, B.prism_y(rrect(0, 0, 59.6, 59.6, 2), -f + 1.5, -1.6))
    B.cut(t, B.prism_y(rrect(0, 0, R.WIN, R.WIN, R.WR), -13, 0))
    for k in range(4):                                        # головки винтов суппорта
        B.cut(t, B.prism_y(poly(rot([(-3.4, 26), (3.4, 26), (3.4, 34), (-3.4, 34)], k)), -3.6, 0))
    for k in range(4):                                        # углы проёма рамки срезаны
        B.cut(t, B.prism_y(poly(rot([(20, 20), (31, 20), (31, 31), (20, 31)], k)), -2.92, 0))
    B.join(t, *R.hooks(B, 1))
    return only([(t, 'adapter')], 'adapter')


# ------------------------------------------------------------------ рамки: общее окно 71,4 на все посты, шаг 71
WIN, T, P0 = 71.4, 12, 71                                     # окно [В], глубина 12 [К]


def wide(n, w):
    return rrect((n - 1) * P0 / 2, 0, w + (n - 1) * P0, w, 1)


def tray(B, t, n, hole, d0=-BOT + .05, d1=-1.65):
    """Дно рамки между накладкой и суппортом (рёбра суппорта — до d −1,5, у диммера −1,6) с проёмом на пост."""
    q = B.prism_y(wide(n, WIN + 2), d0, d1)
    for i in range(n):
        B.cut(q, B.prism_y(poly([(x + i * P0, z) for x, z in hole]), d0 - 1, d1 + 1))
    B.join(t, q)


O8 = [(-22, 32), (-24.2, 30.2), (-26.5, 29), (-28.6, 26.5), (-30, 24), (-32, 22)]
OPEN = [p for k in range(4) for p in rot([(-5, 32.8), (-5, 32)] + O8 + [(-32, 5), (-32.8, 5)], -k)]   # проём 64 со срезанными углами [В]


def g_frame(size, T=T, seal=False):
    def f(B, n):
        a = (size - WIN) / 2
        L = [(2.8, -T), (1.5, -T + .45), (1.0, -T + 1.1), (0, 0)]                                      # скругление и уклон наружу [В — ..01 с. 212, IP44]
        t = None
        for (e0, d0), (e1, d1) in zip(L, L[1:]):
            k = R.slab(B, n, size, e0, d0, e1, d1, 2.6 if t is None else 2.4, 'frame' if t is None else None)
            t = k if t is None else B.op('join', t, [k])
        B.cut(t, B.prism_y(wide(n, WIN), -20, 5), B.prism_y(wide(n, WIN + .02), -T - .001, -T + 1.0, taper=45))   # окно с фаской 1 мм внутрь [В]
        P = [(t, 'frame')]
        if not seal:
            tray(B, t, n, OPEN)
        else:                                                 # IP44: рант □63 и проём 54 с уплотнением [В — паспорт ..44..01]
            tray(B, t, n, [(-31.6, -31.6), (31.6, -31.6), (31.6, 31.6), (-31.6, 31.6)])
            for i in range(n):
                q = B.prism_y(rrect(i * P0, 0, 63.4, 63.4, 4), -BOT + .05, -1.55)
                B.cut(q, B.prism_y(rrect(i * P0, 0, 54, 54, 3), -4, 0))
                for sx in (1, -1):                            # карманы 12,4 у винтов крепления [В — язычки по бокам на чертеже]
                    k = B.prism_y(rrect(i * P0 + sx * 30.6, 0, 8, 12.4, 1.5), -4, 0)
                    B.op('cut', t, [k], True)
                    B.cut(q, k)
                P.append((q, 'seal'))
        return P
    return f


def g_pure(B, n):
    """Pure 90: плоская плита [Ч — 90 / 161 / 232 / 303 / 374], края скруглены [Ф], толщина плиты 3 и основание — [У]."""
    p = R.slab(B, n, 90, .5, -T, 0, -T + .5, 2, 'plate')
    p = B.op('join', p, [R.slab(B, n, 90, 0, -T + .5, 0, -T + 3, 2)])
    B.cut(p, B.prism_y(wide(n, WIN + 1), -20, 5))
    t = R.slab(B, n, 90, 1.4, -T + 3, 2.2, 0, 2, 'fbase')
    B.join(t, B.prism_y(wide(n, WIN + 1.02), -T + .4, -T + 3.1))                                        # кромка основания в окне плиты [Ф]
    B.cut(t, B.prism_y(wide(n, WIN), -20, 5))
    tray(B, t, n, OPEN)
    return [(p, 'plate'), (t, 'base')]


FRAMES = {'gal-frame': g_frame(83.5), 'gal-frame-aqua': g_frame(83.5, 13, True), 'gal-frame-pure': g_pure}
MAKE = {'gal-socket': g_socket, 'gal-lid': g_lid, 'gal-switch1': g_switch(1), 'gal-switch2': g_switch(2), 'gal-card': g_card,
        'gal-net1': like(A.m_net(1), 12, 'cover'), 'gal-net2': like(A.m_net(2), 12, 'cover'), 'gal-tv': like(A.m_tv, 12, 'cover'), 'gal-tvnet': like(A.m_tvnet, 10.6, 'cover'),
        'gal-hdmi': g_hdmi, 'gal-usbpd': like(A.m_usbpd, 10.5, 'cover'), 'gal-socketusb': like(A.m_socketusb, 11, 'cover'), 'gal-dimmer': g_dimmer, 'gal-thermo': g_thermo, 'gal-mono': g_mono,
        'gal-cable': g_cable, 'gal-cap': g_cap, 'gal-adapter': g_adapter}


def keep(path, own):
    """Оставляет в OBJ части own (вершины остальных выбрасывает sc-obj.js)."""
    out, on = [], True
    for l in open(path, encoding='utf-8'):
        if l.startswith('o '):
            on = l[2:].strip() in own
        if on or l.startswith('v '):
            out.append(l)
    open(path, 'w', encoding='utf-8').write(''.join(out))


def used(B, u, k, have):
    """Тела общей записи `use` для сборки: только её части parts, а из opt — названные изделием (have)."""
    B.pre, B.S, B.Z, B.tilt = 'u%d_' % k, u.get('sink', 0), u.get('z', 0), None
    if u['id'] == 'atlas-socket':                             # build_mech.py: призма вдоль X — в осях модели, части — имена или пары
        B.flip = True
        P = [p if isinstance(p, tuple) else (B.nm(p), p) for p in M.build(B)]
        B.flip = False
    else:
        P = A.MAKE[u['id']](B, u['parts'] if u['id'] in ('atlas-chassis', 'atlas-ears') else A.Want(DATA[u['id']].get('drop', [])))
    P = [(B.nm(b), n) for b, n in P if n in u['parts'] and (n not in u.get('opt', []) or n in have)]
    B.pre, B.S, B.Z, B.tilt = '', 0, 0, None
    return P


def whole(B, i, D, have):
    """Механизм в сборе: свои части записи и части всех её `use`."""
    P, own = MAKE[i](B, A.Want((set(D.get('opt', [])) - set(have)) | set(D.get('drop', []))))
    B.pre, B.S, B.tilt = '', 0, None
    P = [p for p in P if p[1] in own]
    for k, u in enumerate(D.get('use', [])):
        P += used(B, u, k, have)
    return P


if __name__ == '__main__':
    from gal_data import GDATA, GFRAMES
    out = os.path.abspath(sys.argv[1])
    os.makedirs(out, exist_ok=True)
    want = [a for a in sys.argv[2:] if a in MAKE or a in FRAMES]
    for i in [k for k in MAKE if not want or k in want]:
        D, p = GDATA[i], os.path.join(out, i + '.obj')
        with sc.headless(allow_paths=[out]) as d:
            P, own = MAKE[i](Mesh(d), A.Want(D.get('drop', [])))
            d.cmd.file.export_obj(path=p, chord=0.05, curved_faces='chord', flat_faces='compact')
        n = A.collect(p, dict(P))
        keep(p, own)
        print(i, sum(v for k, v in n.items() if k in own), {k: v for k, v in n.items() if k in own}, flush=True)
        if 'mesh' in sys.argv:
            continue
        for a in D.get('arts', []):
            if a.get('step'):
                with sc.headless(allow_paths=[out]) as d:
                    P = whole(Solid(d), i, D, a.get('parts', []))
                    d.cmd.file.export(path=os.path.join(out, 'ArtGallery %s.step' % a['step']), format='step', bodies=sorted({b for b, _ in P}))
    for i in [k for k in FRAMES if not want or k in want]:
        p = os.path.join(out, i + '.obj')
        with sc.headless(allow_paths=[out]) as d:
            P = FRAMES[i](Mesh(d), 2)
            d.cmd.file.export_obj(path=p, chord=0.05, curved_faces='chord', flat_faces='compact')
        n = R.cut_obj(p, dict(P))
        print(i, sum(n.values()), n, flush=True)
        if 'mesh' in sys.argv:
            continue
        for k in GFRAMES[i]['posts']:
            with sc.headless(allow_paths=[out]) as d:
                FRAMES[i](Solid(d), k)
                d.cmd.file.export(path=os.path.join(out, 'Рамка %s %d.step' % (GFRAMES[i]['series'], k)), format='step')
