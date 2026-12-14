#!/usr/bin/env python3
"""Петля карточная PUNTO 100×70×2,5 (4 подшипника), чертёж владельца 2026-12-14 (5-hinge-punto-100.jpg) — SolidCraft. Переделка fh1.
Чертёж в плоском (раскрытом на 180°) положении. Оси: Z вдоль ствола (низ 0 .. 105), X поперёк (ось ствола x = 0), Y — по толщине;
ось ствола — (x, y) = (0, 0); плоскость прилегания карт (к полотну / коробке) y = −4,5, лицевая (с зенковками) y = −2.
Размерные линии чертежа: 100 (карта), 105 (ствол), 70 (раскрытая ширина), Ø12 (ствол), Ø6 (отверстия), 9,5 / 27 / 27 / 27 / 9,5, 15 и 9 (оси отверстий
от наружной кромки), 2,5 (толщина карты), 1,5 (выступ ствола за плоскость прилегания).
Сторона зенковок (исправлено в fh1): верхний вид чертежа по ГОСТ (первая проекция) — вид снизу; ствол выступает на 8 мм в сторону зрителя вида
спереди, то есть зенковки — на той же стороне, куда выступает ствол (y = −2, взгляд из +Y), а не на плоскости прилегания. Это же видно на фото изделия.
При взгляде на лицевую сторону (из +Y): левая карта — B (x > 0), правая — A (x < 0); изделие стоит «вверх ногами» относительно чертежа
(универсальная петля, поворот на 180° в своей плоскости): у чертежа три колена у левой карты, в модели — у A (id частей сохранены).
Промер чертежа / фото (не размерные линии): колена шагом 21 (ряд колец 20,8 / 41,3 / 61,8 / 84); кольцо подшипника Ø13 × 5 (на чертеже на ~1 мм шире
ствола, высота 5,3–5,5); зенковка Ø9,5 (чертёж 9,4 при пересчёте по Ø6, фото 8,7) конусом 90° глубиной 1,75; радиус наружных углов карты 1,0 (чертёж — прямой
угол, фото — малый радиус); колпачки ствола: ступень Ø10 высотой 1,3 со скруглением 0,8 (фото, оценка); фаски кромок 0,25–0,4 (фото, оценка).
Запуск: python3 -I -B build_punto.py <папка>"""
import sys, os
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dhlib import *

OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/sc/fh1'
os.makedirs(OUT, exist_ok=True)
H, L, T = 105.0, 100.0, 2.5              # чертёж
BAR, RING, RT = 12.0, 13.0, 5.0          # чертёж Ø12; кольцо — промер
Y_TOP, Y_BOT = -2.0, -4.5                # лицевая плоскость (зенковки) и плоскость прилегания (ствол ниже её на 1,5 — чертёж)
Z0, Z1 = (H - L) / 2, (H + L) / 2
SPLIT = [21.0, 42.0, 63.0, 84.0]
KN = [(0.0, SPLIT[0] - RT / 2), (SPLIT[0] + RT / 2, SPLIT[1] - RT / 2), (SPLIT[1] + RT / 2, SPLIT[2] - RT / 2),
      (SPLIT[2] + RT / 2, SPLIT[3] - RT / 2), (SPLIT[3] + RT / 2, H)]
OWN = ['A', 'B', 'A', 'B', 'A']
EDGE_NEAR, EDGE_GAP = 3.5, 7.5           # кромка карты: у своего колена уходит в ствол, у чужого и у колец — зазор 1,5 от ствола (чертёж: ~1,1)
HOLE_D, CS_D = 6.0, 9.5                  # чертёж Ø6; зенковка — промер
CS = (CS_D - HOLE_D) / 2                 # конус 90°: 1,75 по радиусу и по глубине
R_CORNER, CH_LEAF = 1.0, 0.25            # фото, оценка
CH_KN, CH_RING = 0.35, 0.4               # фаски торцов колен и колец (фото: тёмные канавки у колец)
CAP_R, CAP_H, CAP_F = 5.0, 1.3, 0.8      # колпачок: ступень Ø10 × 1,3, скругление 0,8 (фото, оценка)
NBAR = 28                                # сегментов по окружности ствола (стрела 0,04 мм)

ctx = Ctx2(OUT)
# отверстия: ряд 1 — сверху (z = Z1 − 9,5), шаг 27; расстояние оси от наружной кромки сверху вниз: A — 9, 15, 9, 15; B — 15, 9, 15, 9
HOLE_DX = {'A': [9.0, 15.0, 9.0, 15.0], 'B': [15.0, 9.0, 15.0, 9.0]}


def leaf(s, own):
    """Контур карты в координатах эскиза (u, v) = (z, x): наружные углы R1, ступенчатая кромка у ствола; отверстия Ø6."""
    mine = [(a, b) for (a, b), o in zip(KN, OWN) if o == own]

    def x_at(z):
        return s * (EDGE_NEAR if any(a - 1e-9 <= z <= b + 1e-9 for a, b in mine) else EDGE_GAP)
    zs = sorted(set([Z0, Z1] + [v for a, b in KN for v in (a, b) if Z0 < v < Z1]))
    edge = []
    for i in range(len(zs) - 1):
        x = x_at((zs[i] + zs[i + 1]) / 2)
        edge += [(x, zs[i]), (x, zs[i + 1])]
    pts = [(s * 35.0, Z0), (s * 35.0, Z1)] + edge[::-1]
    out = []
    for p in pts:
        if not out or abs(out[-1][0] - p[0]) > 1e-9 or abs(out[-1][1] - p[1]) > 1e-9:
            out.append(p)
    rad = [R_CORNER, R_CORNER] + [0.0] * (len(out) - 2)
    holes = [((s * (35.0 - HOLE_DX[own][i])), Z1 - 9.5 - 27.0 * i) for i in range(4)]
    return rpoly([(z, x) for x, z in out], rad), [circ((z, x), HOLE_D) for x, z in holes]


# галтель перехода карты в колено не строится: тест 1290 держит габарит частей plate* по толщине 2,5 и kn* по Ø12 (части и id менять нельзя)
for s, own in ((-1, 'A'), (1, 'B')):
    o, hs = leaf(s, own)
    profs = [edge_prof(Y_BOT, Y_TOP, None, ('c', CH_LEAF))] + [edge_prof(Y_BOT, Y_TOP, None, ('c', CS, CS))] * 4
    ctx.slab('plate' + own, '+Y', o, hs, profs, edges=[(0, 'top', ('c', CH_LEAF))] + [(i, 'top', ('c', CS)) for i in range(1, 5)])

def knuckle(k, a, b, own):
    """Колено ствола Ø12: торцы у колец — с фаской (канавка у кольца); крайние колена — с колпачком (ступень со скруглением)."""
    r = BAR / 2
    name = 'kn%d%s' % (k, own)
    g = 0.2

    def end(z, sg, cap):
        """Точки профиля от оси к цилиндру у торца z (sg = +1 — торец снизу)."""
        if not cap:
            return [(0.0, z), (r - CH_KN, z), (r, z + sg * CH_KN)], None
        P = [(0.0, z), (CAP_R - CAP_F, z), (CAP_R, z + sg * CAP_F), (CAP_R, z + sg * CAP_H), (r - CH_KN, z + sg * CAP_H), (r, z + sg * (CAP_H + CH_KN))]
        return P, ((CAP_R - CAP_F, z + sg * CAP_F), P[1], P[2])
    lo, alo = end(a, 1, k == 0)
    hi, ahi = end(b, -1, k == len(KN) - 1)
    pth = Path()
    seq = lo + hi[::-1]
    for i in range(len(seq)):
        p, q = seq[i], seq[(i + 1) % len(seq)]
        arc = None
        for A in (alo, ahi):
            if A and {p, q} == {A[1], A[2]}:
                arc = A
        if arc:
            c = arc[0]
            ccw = (p[0] - c[0]) * (q[1] - c[1]) - (p[1] - c[1]) * (q[0] - c[0]) > 0
            pth.arc_c(c, p, q, ccw)
        else:
            pth.line(p, q)
    # ломаная сетки: дуга колпачка в 3 шага, полосы-охрана у фасок на цилиндре; скрытые торцы у колец не строятся
    def arcpts(A, rev):
        c, p, q = A
        a0 = math.atan2(p[1] - c[1], p[0] - c[0]); a1 = math.atan2(q[1] - c[1], q[0] - c[0])
        if a1 - a0 > math.pi: a1 -= 2 * math.pi
        if a0 - a1 > math.pi: a1 += 2 * math.pi
        pts = [(c[0] + CAP_F * math.cos(a0 + (a1 - a0) * j / 3), c[1] + CAP_F * math.sin(a0 + (a1 - a0) * j / 3)) for j in range(4)]
        return pts[::-1] if rev else pts
    mp, skip = [], []
    for side, (E, A, sg) in enumerate(((lo, alo, 1), (hi, ahi, -1))):
        if A:
            q = [E[0]] + arcpts(A, False) + E[3:]
            if side == 0:
                q.insert(1, (E[1][0] - 0.2, E[1][1]))        # охрана на плоском торце колпачка
            else:
                q.insert(1, (E[1][0] - 0.2, E[1][1]))
        else:
            q = list(E)
        q.append((r, E[-1][1] + sg * g))                    # охрана на цилиндре
        if side == 0:
            if not A:
                skip.append(0)
            mp += q
        else:
            mp += q[::-1]
            if not A:
                skip.append(len(mp) - 2)
    ctx.turn(name, 'Z', (0, 0, 0), pth, segs=NBAR, mesh_prof=mp, skip=skip)


for k, ((a, b), o) in enumerate(zip(KN, OWN)):
    knuckle(k, a, b, o)
for k, z in enumerate(SPLIT):
    r = RING / 2
    a, b = z - RT / 2, z + RT / 2
    ri = BAR / 2 - CH_KN - 0.25
    ctx.turn('brg%d' % (k + 1), 'Z', (0, 0, 0), poly([(0, a), (r - CH_RING, a), (r, a + CH_RING), (r, b - CH_RING), (r - CH_RING, b), (0, b)]), segs=NBAR,
             mesh_prof=[(ri, a), (r - CH_RING, a), (r, a + CH_RING), (r, b - CH_RING), (r - CH_RING, b), (ri, b)], skip=[5])
ctx.check()
ctx.save(os.path.join(OUT, 'punto'))
print('tris', ctx.M.tris(), {n: len(T) for n, (V, T) in ctx.M.bodies.items()})
