#!/usr/bin/env python3
"""Петля карточная PUNTO 100×70×2,5 (4 подшипника), чертёж владельца 2026-12-14 (scratchpad/dh1/in/5-hinge-punto-100.jpg) — SolidCraft.
Чертёж в плоском (раскрытом на 180°) положении. Оси: Z вдоль ствола (низ 0 .. 105), X поперёк (ось ствола x = 0), Y — по толщине;
ось ствола — (x, y) = (0, 0); нижняя (прилегающая к двери) плоскость карт y = −4,5, верхняя y = −2.
Размеры чертежа: 100 (карта), 105 (ствол), 70 (раскрытая ширина), Ø12 (ствол), Ø6 (отверстия), 9,5/27/27/27/9,5, 15 и 9 (оси отверстий от кромки), 2,5 и 1,5 (виды сверху).
Промер чертежа / вычислено: ствол по Z 0..105 делится на 5 колен шагом 21 (подшипники на 21 / 42 / 63 / 84 — по пикселям ряда колец 20,8 / 41,3 / 61,8 / 84);
кольцо подшипника Ø13 толщиной 5 (промер: на 1 мм шире ствола, 5,5 по высоте); 1,5 — выступ ствола под плоскостью карты, 2,5 — толщина карты (по виду сверху).
Запуск: python3 -I build_punto.py <папка>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dhlib import *

OUT = sys.argv[1] if len(sys.argv) > 1 else WORK
os.makedirs(OUT, exist_ok=True)
H, L, T = 105.0, 100.0, 2.5
BAR, RING, RT = 12.0, 13.0, 5.0
Y_TOP, Y_BOT = -2.0, -4.5                 # верх и низ карты (ствол: низ −6 = 1,5 ниже карты)
Z0, Z1 = (H - L) / 2, (H + L) / 2
SPLIT = [21.0, 42.0, 63.0, 84.0]
KN = [(0.0, SPLIT[0] - RT / 2), (SPLIT[0] + RT / 2, SPLIT[1] - RT / 2), (SPLIT[1] + RT / 2, SPLIT[2] - RT / 2),
      (SPLIT[2] + RT / 2, SPLIT[3] - RT / 2), (SPLIT[3] + RT / 2, H)]
OWN = ['A', 'B', 'A', 'B', 'A']
EDGE_NEAR, EDGE_GAP = 3.5, 7.5
CS_T, CS_D = 1.0, 10.0

ctx = Ctx()


def leaf(side):
    """Карта: side = -1 (A, слева, x < 0) / +1 (B). Внутренняя кромка у ствола — ступенчатая: у своих колен к стволу, у чужих — зазор."""
    s = side
    mine = [(a, b) for (a, b), o in zip(KN, OWN) if o == ('A' if s < 0 else 'B')]
    pts = [(s * 35.0, Z0), (s * 35.0, Z1)]
    # внутренняя кромка сверху вниз
    def x_at(z):
        for a, b in mine:
            if a - 1e-9 <= z <= b + 1e-9:
                return s * EDGE_NEAR
        return s * EDGE_GAP
    edge = []
    zs = sorted(set([Z0, Z1] + [v for a, b in KN for v in (a, b)]))
    zs = [z for z in zs if Z0 - 1e-9 <= z <= Z1 + 1e-9]
    prev = None
    for i in range(len(zs) - 1):
        zm = (zs[i] + zs[i + 1]) / 2
        x = x_at(zm)
        edge.append((x, zs[i])); edge.append((x, zs[i + 1]))
    edge.reverse()                                   # сверху вниз
    pts = [(s * 35.0, Z0), (s * 35.0, Z1)] + edge
    # убрать повторы
    out = []
    for p in pts:
        if not out or abs(out[-1][0] - p[0]) > 1e-9 or abs(out[-1][1] - p[1]) > 1e-9:
            out.append(p)
    # отверстия: ряд 1 — сверху; от внутренней кромки (чертёж): A: 15, 9, 15, 9 от наружной кромки; B: 9, 15, 9, 15
    holes = []
    for i in range(4):
        z = Z1 - 9.5 - 27.0 * i
        if s < 0:
            dx = 15.0 if i % 2 == 0 else 9.0
        else:
            dx = 9.0 if i % 2 == 0 else 15.0
        holes.append(circ((s * (35.0 - dx), z), 6.0))
    return poly(out), holes


for side, nm in ((-1, 'plateA'), (1, 'plateB')):
    o, h = leaf(side)
    # зенковка отверстий — со стороны нижней плоскости (на чертеже двойные окружности): слой 1,0 с отверстиями Ø10 и слой 1,5 с отверстиями Ø6 (ступенчатая зенковка, промер чертежа: внешний круг ≈ Ø10)
    ctx.prism(nm, '-Y', -Y_TOP, T - CS_T, o, h)             # '-Y': (u,v)=(x,z); смещение по нормали −Y: y = −off
    ctx.prism(nm, '-Y', -Y_TOP + (T - CS_T), CS_T, o, [circ(c.segs[0][1], CS_D) for c in h], op='join')
# коническая часть зенковки: кольцо (r 3 → 5 на глубине 1,0) в выемке Ø10 — даёт скос, видимый на виде спереди (чертёж: двойные окружности)
for side, nm in ((-1, 'csA'), (1, 'csB')):
    o, h = leaf(side)
    for i, c in enumerate(h):
        cx, cz = c.segs[0][1]
        ctx.lathe(nm, 'Y', (cx, 0, cz), [(3.0, Y_BOT + CS_T), (CS_D / 2, Y_BOT + CS_T), (CS_D / 2, Y_BOT)], op='new' if i == 0 else 'join')
for k, ((a, b), o) in enumerate(zip(KN, OWN)):
    ctx.cyl('kn%d%s' % (k, o), 'Z', (0, 0, 0), BAR, a, b)
for k, z in enumerate(SPLIT):
    ctx.cyl('brg%d' % (k + 1), 'Z', (0, 0, 0), RING, z - RT / 2, z + RT / 2)
print(ctx.d.changes())
ctx.save(os.path.join(OUT, 'punto'))
print('tris', ctx.M.tris(), {n: len(T) for n, (V, T) in ctx.M.bodies.items()})
