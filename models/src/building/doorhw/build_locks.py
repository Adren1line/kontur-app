#!/usr/bin/env python3
"""Дверные замки по чертежам владельца 2026-12-14 (3-lock-magnetic.jpg, 4-lock-cylinder-85.jpg) — SolidCraft, переделка fl1 (форма до уровня изделия).
Система координат замка: X — вглубь двери (наружная плоскость лицевой планки x = 0, планка x 0..3, корпус от x = 3), Y — поперёк полотна (середина корпуса y = 0),
Z — вверх (ось ригеля / язычка z = 0). Ригель выступает в −X. Вид «спереди» (из −Y) — сторона крышки корпуса (как на чертежах).
Откуда числа: «чертёж» — размерная линия чертежа владельца; «промер» — снято с чертежа в увеличении; «AGB» — паспорт AGB Polaris 2XT (Atlantic UK, Technical Data Sheet
AGB2XTWC: чертёж UNI 9171 и таблица); «вычислено» — по аналогии, на чертеже нет. Полный список — в meta модели (make_locks.py) и в базе знаний.
Каждая деталь — плита с кромками (dhlib.Ctx2.slab): тело SolidCraft (extrude + fillet / chamfer) и сетка слоями из тех же контуров, без прореживания.
Запуск: python3 -I build_locks.py <папка-выхода>   (строит cyl85, mag35, mag50, mag60)"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dhlib import *

OUT = sys.argv[1] if len(sys.argv) > 1 else WORK
os.makedirs(OUT, exist_ok=True)
FP_T, FP_W, FP_H = 3.0, 18.0, 196.0           # лицевая планка: толщина, ширина, длина (чертёж)
CT_CYL = 15.0                                 # толщина корпуса замка 4 поперёк полотна: чертёж, вид снизу («15»)
CT_MAG = 14.0                                 # толщина корпуса магнитного замка: AGB Polaris 2XT, «Case thickness: 14mm» (на чертеже владельца: паз 16)
CH = 132.0                                    # высота корпуса (чертёж)
E_FIL = ('f', 0.6)                            # скругление кромок корпуса и планки (гнутый лист / штамповка) — оценка по фото
BOSS = 0.8                                    # выступ втулки поводка над крышкой — оценка по фото


def euro(cx, cz, g=0.0):
    """Профиль под евроцилиндр в плоскости (x, z): круг Ø17 и хвост шириной 10 вниз с R5, общая высота 33 (чертёж цилиндра); g — припуск наружу (отбортовка)."""
    r, w, tail = 8.5 + g, 5.0 + g, 24.5
    zt = cz - math.sqrt(r * r - w * w)
    zb = cz - tail + 5.0
    P = Path()
    P.line((cx + w, zt), (cx + w, zb))
    P.arc_c((cx, zb), (cx + w, zb), (cx - w, zb), ccw=False)
    P.line((cx - w, zb), (cx - w, zt))
    P.arc_c((cx, cz), (cx - w, zt), (cx + w, zt), ccw=False)
    return P


def sq(cx, cz, a):
    return rect(cx - a / 2, cz - a / 2, cx + a / 2, cz + a / 2)


def faceplate(ctx, holes_z, hole_d, csk, window):
    """Лицевая планка 196 × 18 × 3 со скруглёнными концами: кромка наружной грани скруглена, отверстия зенкованы с наружной стороны (csk — глубина зенковки 90°)."""
    holes = [circ((0, z), hole_d) for z in holes_z] + [rect(-window[0] / 2, -window[1] / 2, window[0] / 2, window[1] / 2)]
    ctx.slab('faceplate', '+X', 0, FP_T, stadium_v(0, -FP_H / 2, FP_H / 2, FP_W), holes, bot=E_FIL,
             hbot={i: ('c', csk) for i in range(len(holes_z))})                    # '+X': (u, v) = (y, z)


def boss(ctx, name, ct, outer, holes=(), h=BOSS, ch=0.25, sides=(1, -1)):
    """Выступ на крышке (sides: 1 — сторона крышки y = −ct/2, −1 — обратная): плита высотой h с фаской, скрытая грань не строится."""
    for sd in sides:
        if sd > 0:
            ctx.slab(name, '-Y', ct / 2, ct / 2 + h, outer, holes, top=('c', ch), caps=(False, True), op='join', guard=0)
        else:
            ctx.slab(name, '-Y', -ct / 2 - h, -ct / 2, outer, holes, bot=('c', ch), caps=(True, False), op='join', guard=0)


def lock_cyl85():
    ctx = Ctx2(OUT)
    CT = CT_CYL
    # планка: крепёж Ø5,5 через 174 (чертёж), зенковка до Ø9,5 (промер), отверстие стяжного винта цилиндра на z = −59 (ось цилиндра −40, винт на 19 ниже — чертёж Giesse; промер −59)
    faceplate(ctx, (87, -87, -59), 5.5, 2.0, (12.3, 26.5))
    # корпус: коробка 132 × (77 − 3) × 15, срезы углов 8 (промер), окно ригеля у планки 12,5 × 30 (промер вида сбоку)
    h, D = CH / 2, 77.0
    outline = poly([(FP_T, -h), (D - 8, -h), (D, -h + 8), (D, h - 8), (D - 8, h), (FP_T, h), (FP_T, 15), (15.5, 15), (15.5, -15), (FP_T, -15)])
    holes = [euro(50, -40), sq(50, 45, 8.0), circ((31, 45), 5.0), circ((69, 45), 5.0), stadium_v(31, -52, -44, 5.0), stadium_v(69, -52, -44, 5.0)]
    ctx.slab('case', '-Y', -CT / 2, CT / 2, outline, holes, bot=E_FIL, top=E_FIL)   # '-Y': (u, v) = (x, z), w1 — сторона крышки
    boss(ctx, 'case', CT, circ((50, 45), 16.0), [sq(50, 45, 8.0)])                   # втулка поводка Ø16 (промер) с квадратом 8 (чертёж)
    boss(ctx, 'case', CT, euro(50, -40, 1.2), [euro(50, -40)], h=0.6)                # отбортовка отверстия под цилиндр (вычислено: 1,2 × 0,6)
    for p in ((10, 58), (10, -58), (62, 59), (62, -59)):                             # заклёпки крышки Ø4,5 (вычислено: на чертеже нет)
        boss(ctx, 'case', CT, circ(p, 4.5), h=0.5)
    # ригель-защёлка: сечение (x, y) по виду снизу — плоская сторона, скруглённый нос R2, скос (промер); высота 25,5, выход 12 (чертёж)
    C = (-10.0, 2.4)
    P2 = (C[0] + 2 * math.cos(math.radians(100)), C[1] + 2 * math.sin(math.radians(100)))
    P3 = (C[0] + 2 * math.cos(math.radians(215)), C[1] + 2 * math.sin(math.radians(215)))
    P = Path()
    P.line((FP_T, 5.5), P2).arc_c(C, P2, P3, ccw=True).arc3(P3, (-2.0, -5.5), (-6.97, -2.87)).line((-2.0, -5.5), (FP_T, -5.5)).line((FP_T, -5.5), (FP_T, 5.5))
    ctx.slab('latch', '+Z', -12.75, 12.75, P, bot=('c', 0.6), top=('c', 0.6))
    ctx.slab('latchBase', '+X', FP_T, 15.5, rect(-5.5, -15, 5.5, 15), caps=(False, False))   # тело ригеля в окне корпуса: 12,5 × 30 (промер), толщина 11
    # ответная планка 82 × 22 × 2 (чертёж): грань к замку x = 0; язычок 42 до ширины 30 (чертёж); Ø5 через 60 (чертёж), зенковка до Ø8,2 (промер ~9, ограничена толщиной 2)
    S = Path()
    S.line((-11, -30), (-11, 30)).arc_c((0, 30), (-11, 30), (11, 30), ccw=False).line((11, 30), (11, 21)).line((11, 21), (19, 21))
    S.line((19, 21), (19, -21)).line((19, -21), (11, -21)).line((11, -21), (11, -30)).arc_c((0, -30), (11, -30), (-11, -30), ccw=False)
    ctx.slab('strike', '+X', -2.0, 0.0, S, [circ((0, 30), 5.0), circ((0, -30), 5.0), rect(-6.2, -17.2, 6.2, 17.2)], top=('f', 0.4), htop={0: ('c', 1.6), 1: ('c', 1.6)})
    # отгиб-язычок: от линии сгиба (ширина 30) под 54° от плоскости планки в сторону коробки (−X), кромка — дуга: хорда 42, вылет 9,5 (промер вида и сечения)
    a = math.radians(54)
    d = (-math.sin(a), math.cos(a), 0.0)
    plane_frame('lip', [0, 0, 1], d)                                                 # (u, v) = (z, вдоль отгиба), нормаль (−cos a, −sin a, 0) — от замка
    nv = cross([0, 0, 1], d)
    wf = 19 * nv[1]                                                                   # плоскость лицевой грани через линию сгиба (x = 0, y = 19)
    vf = 19 * d[1]
    Lp = Path()
    Lp.line((-21, vf - 0.8), (21, vf - 0.8)).line((21, vf - 0.8), (21, vf + 1.0)).arc3((21, vf + 1.0), (-21, vf + 1.0), (0, vf + 9.5)).line((-21, vf + 1.0), (-21, vf - 0.8))
    ctx.slab('strikeLip', 'lip', wf, wf + 2.0, Lp, bot=('c', 0.3), guard=0, frac=0.001)       # у краёв язычка отгиб 1 мм (вычислено: на чертеже дуга сходится к линии сгиба)
    return ctx


def lug(p, w=7.0, h=8.0, r=2.0):
    return rrect(p[0] - w / 2, p[1] - h / 2, p[0] + w / 2, p[1] + h / 2, r)


def lock_mag(E):
    ctx = Ctx2(OUT)
    CT = CT_MAG
    # планка: винты Ø5 с зенковкой Ø8 на 11 от концов (AGB: «Ø8 / Ø5», «11», «174»); окно 11,7 × 26,3 (промер)
    faceplate(ctx, (87, -87), 5.0, 1.5, (11.7, 26.3))
    depth = E + 25.5
    h = CH / 2
    outline = poly([(FP_T, -h), (depth - 7.5, -h), (depth, -h + 7.5), (depth, h - 7.5), (depth - 7.5, h), (FP_T, h)])
    holes = [sq(E, 45, 8.0), sq(E, -51, 6.0), circ((E - 19, 45), 4.0), circ((E + 19, 45), 4.0), circ((E - 19, -51), 4.0), circ((E + 19, -51), 4.0)]
    ctx.slab('case', '-Y', -CT / 2, CT / 2, outline, holes, bot=E_FIL, top=E_FIL)
    boss(ctx, 'case', CT, circ((E, 45), 12.5), [sq(E, 45, 8.0)])                     # втулка поводка ручки Ø12,5 (промер), квадрат 8 (AGB «□8»)
    # узел фиксатора (WC): накладка 23,5 × 28 со скруглёнными углами на стороне крышки (промер), квадрат 6 (AGB «WC hole: 6mm»); с обратной стороны — втулка Ø11 (вычислено)
    boss(ctx, 'case', CT, rrect(E - 8.5, -65.5, E + 15.0, -37.5, 2.5), [sq(E, -51, 6.0)], sides=(1,))
    boss(ctx, 'case', CT, circ((E, -51), 11.0), [sq(E, -51, 6.0)], sides=(-1,))
    # лапки крепления крышки (на чертеже — четыре D-образных выступа) и лапки планки у z = ±20: положение — промер чертежа (бэксет 50)
    for p in ((18.0, 57.0), (depth - 8.0, 31.0), (depth - 8.0, -26.5), (min(13.0, E - 26.0), -51.5)):
        boss(ctx, 'case', CT, lug(p), h=0.5, sides=(1,))
    for z in (20.0, -20.0):
        boss(ctx, 'case', CT, lug((7.0, z), 5.0, 6.0, 1.8), h=0.5, sides=(1,))
    boss(ctx, 'case', CT, circ((24.5, 0.0), 4.5), h=0.5, sides=(1,))                  # винт на оси язычка (промер)
    # магнитный язычок: брусок 9 × 26 (AGB «9», «26») со скруглёнными рёбрами R2 и скруглённой кромкой носа, выход 10,5 (AGB)
    ctx.slab('tongue', '+X', -10.5, FP_T, rrect(-4.5, -13.0, 4.5, 13.0, 2.0), bot=('f', 1.2), caps=(True, False), nf=4)
    # ответная планка AGB Easy-Fix: 82 × 22, глубина 15,5 (AGB), толщина 1,2 (AGB, буклет XT); окно, шаг винтов и чаша — вычислено
    ctx.slab('strike', '+X', -1.2, 0.0, stadium_v(0, -41, 41, 22.0), [circ((0, 30), 5.0), circ((0, -30), 5.0), rect(-6.5, -15, 6.5, 15)], top=('f', 0.3),
             htop={0: ('c', 1.0), 1: ('c', 1.0)})
    ctx.slab('strikeBox', '+X', -14.0, -1.2, rrect(-8, -20, 8, 20, 2.0), [rect(-6.5, -15, 6.5, 15)], caps=(False, False))
    ctx.slab('strikeInsert', '+X', -15.5, -14.0, rrect(-8, -20, 8, 20, 2.0))          # стальная вставка — дно чаши (к ней притягивается язычок)
    return ctx


if __name__ == '__main__':
    for nm, fn in (('cyl85', lock_cyl85), ('mag35', lambda: lock_mag(35.0)), ('mag50', lambda: lock_mag(50.0)), ('mag60', lambda: lock_mag(60.0))):
        ctx = fn()
        ctx.save(os.path.join(OUT, nm))
        print(nm, 'tris', ctx.M.tris(), {n: len(T) for n, (V, T) in ctx.M.bodies.items()})
        for w in ctx.warn:
            print('  WARN', w)
        print('  SC', ctx.d.changes().replace('\n', ' | ')[:900])
