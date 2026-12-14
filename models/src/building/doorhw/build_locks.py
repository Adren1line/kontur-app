#!/usr/bin/env python3
"""Дверные замки по чертежам владельца 2026-12-14 (scratchpad/dh1/in/3-lock-magnetic.jpg, 4-lock-cylinder-85.jpg) — SolidCraft.
Система координат замка: X — вглубь двери (наружная плоскость лицевой планки x = 0, планка x 0..3, корпус от x = 3), Y — поперёк полотна (середина корпуса y = 0),
Z — вверх (ось ригеля / язычка z = 0). Ригель выступает в −X. Размеры — размерные линии чертежей; что снято промером или вычислено — помечено в model.json.
Запуск: python3 -I build_locks.py <папка-выхода>   (строит cyl85, mag35, mag50, mag60)"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dhlib import *

OUT = sys.argv[1] if len(sys.argv) > 1 else WORK
os.makedirs(OUT, exist_ok=True)
FP_T, FP_W, FP_H = 3.0, 18.0, 196.0           # лицевая планка: толщина, ширина, длина (чертёж)
CT = 16.0                                     # толщина корпуса поперёк полотна: на чертеже не задана — вычислено (больше стержня 15, меньше планки 18)
CH = 132.0                                    # высота корпуса (чертёж)


def euro_hole(cx, cz):
    """Профиль под евроцилиндр в плоскости (x, z): круг Ø17 и хвост шириной 10 вниз с R5 на конце, общая высота 33 (чертёж цилиндра 6; в замке 4 — как на виде сбоку)."""
    r, w, tail = 8.5, 5.0, 24.5
    zt = cz - math.sqrt(r * r - w * w)
    P = Path()
    P.line((cx + w, zt), (cx + w, cz - tail + w))
    P.arc_c((cx, cz - tail + w), (cx + w, cz - tail + w), (cx - w, cz - tail + w), ccw=False)
    P.line((cx - w, cz - tail + w), (cx - w, zt))
    P.arc_c((cx, cz), (cx - w, zt), (cx + w, zt), ccw=False)
    return P


def case_outline(depth, ch=8.0):
    """Корпус в плоскости (x, z): x от FP_T до depth, z ±66, срезы углов у задней стенки (промер: 8 мм)."""
    h = CH / 2
    return poly([(FP_T, -h), (depth - ch, -h), (depth, -h + ch), (depth, h - ch), (depth - ch, h), (FP_T, h)])


def faceplate(ctx, holes_z, window, extra=()):
    holes = [circ((0, z), 5.5) for z in holes_z] + [rect(-window[0] / 2, -window[1] / 2, window[0] / 2, window[1] / 2)] + list(extra)
    ctx.prism('faceplate', '+X', 0, FP_T, stadium_v(0, -FP_H / 2, FP_H / 2, FP_W), holes)   # '+X': (u, v) = (y, z)


def tongue(ctx, name, prot, zh, yt, tip=3.0, ytip=None):
    """Язычок / ригель: контур в плоскости (x, y) со срезом носа, высота zh вдоль Z; от x = −prot до x = FP_T."""
    yt2 = yt / 2
    yn = (ytip if ytip is not None else yt - 2 * 3.0) / 2
    pts = [(-prot, -yn), (-prot + tip, -yt2), (FP_T, -yt2), (FP_T, yt2), (-prot + tip, yt2), (-prot, yn)]
    ctx.prism(name, '+Z', -zh / 2, zh, poly(pts))


def lock_cyl85():
    ctx = Ctx()
    faceplate(ctx, (87, -87, -60), (12.3, 26.5))
    ctx.prism('case', '-Y', -CT / 2, CT, case_outline(77.0),
              [euro_hole(50, -40), rect(46, 41, 54, 49), circ((31, 45), 4.0), circ((69, 45), 4.0),
               stadium_v(31, -44, -36, 4.0), stadium_v(69, -44, -36, 4.0)])       # (u, v) = (x, z)
    tongue(ctx, 'latch', 12.0, 25.5, 11.0, tip=3.0, ytip=5.0)
    ctx.prism('latchBase', '+X', FP_T, 12.0, rect(-7.5, -15.5, 7.5, 15.5))        # внутренний блок ригеля 12 × 31 (вид сбоку), толщина 15 (вид ригеля)
    # ответная планка: плоскость x −2..0 (грань к замку — x = 0), язычок-ограничитель с отгибом (толщина 2, ширина 30)
    P = Path()
    P.line((-11, -30), (-11, 30)).arc_c((0, 30), (-11, 30), (11, 30), ccw=False).line((11, 30), (11, 21)).line((11, 21), (19, 21))
    P.line((19, 21), (19, -21)).line((19, -21), (11, -21)).line((11, -21), (11, -30)).arc_c((0, -30), (11, -30), (-11, -30), ccw=False)
    ctx.prism('strike', '+X', -2.0, 2.0, P, [circ((0, 30), 5.0), circ((0, -30), 5.0), rect(-6.2, -17.2, 6.2, 17.2)])
    s, c = math.sin(math.radians(35)), math.cos(math.radians(35))
    ctx.prism('strikeLip', '+Z', -21, 42, poly([(-2, 19), (0, 19), (5 * s, 19 + 5 * c), (-2 + 5 * s, 19 + 5 * c)]))
    return ctx


def lock_mag(E):
    ctx = Ctx()
    faceplate(ctx, (87, -87), (11.7, 26.3), extra=[stadium_v(0, 57.0, 63.0, 2.5)])
    depth = E + 25.5
    ctx.prism('case', '-Y', -CT / 2, CT, case_outline(depth, 7.5),
              [rect(E - 4, 41, E + 4, 49), circ((E, -51), 9.0), circ((E - 19, 45), 4.0), circ((E + 19, 45), 4.0),
               circ((E - 19, -51), 4.0), circ((E + 19, -51), 4.0)])
    tongue(ctx, 'tongue', 10.8, 26.3, 11.0, tip=2.5, ytip=7.0)
    return ctx


if __name__ == '__main__':
    for nm, fn in (('cyl85', lock_cyl85), ('mag35', lambda: lock_mag(35.0)), ('mag50', lambda: lock_mag(50.0)), ('mag60', lambda: lock_mag(60.0))):
        ctx = fn()
        print(nm, ctx.d.changes().split('\n')[-1] if hasattr(ctx.d.changes(), 'split') else '')
        ctx.save(os.path.join(OUT, nm))
        print(nm, 'tris', ctx.M.tris(), {n: len(T) for n, (V, T) in ctx.M.bodies.items()})
