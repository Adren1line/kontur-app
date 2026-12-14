#!/usr/bin/env python3
"""Петля карточная PUNTO 100×70×2,5 (4 подшипника), чертёж владельца 2026-12-14 (scratchpad/hng2/in/5-hinge-punto-100.jpg) — SolidCraft.
Чертёж в плоском (раскрытом на 180°) положении. Оси: Z вдоль ствола (низ 0 .. 105), X поперёк (ось ствола x = 0), Y — по толщине;
ось ствола — (x, y) = (0, 0); нижняя (прилегающая к двери) плоскость карт y = −4,5, верхняя (лицевая, с зенковками) y = −2.

Размеры чертежа (размерные линии): 100 (карта), 105 (ствол), 70 (раскрытая ширина), Ø12 (ствол), Ø6 (отверстия), 9,5 / 27 / 27 / 27 / 9,5,
15 и 9 (оси отверстий от кромки), 2,5 и 1,5 (вид сверху).
Промер чертежа (4,5 px/мм) / вычислено:
  - ствол 0..105 = колпачок 2,5 + колена + колпачок 2,5 (карта 100 короче ствола на 2,5 с каждого торца — торцы ствола и есть колпачки);
  - подшипники на 21 / 42 / 63 / 84 (ряд колец чертежа 20,8 / 41,3 / 61,8 / 84), кольцо Ø13 × 5 (на 1 мм шире ствола) — прежние значения сохранены;
  - зенковка Ø6 → Ø8,5 (90°, глубина 1,25) на лицевой плоскости y = −2: двойные окружности вида спереди, наружная Ø8,4 по промеру;
  - углы карт R1 (на чертеже угол почти острый — R < 1,5; фото петель 100×70×2,5 — малое скругление, оценка), фаски кромок 0,3 (штамповка, оценка);
  - колпачок: скругление торца R1, канавка стыка с коленом 0,3 (фото, оценка); кромки колен — фаска 0,4; кольца подшипников — скругление R0,6.
Вид спереди чертежа — со стороны +Y (лицевая плоскость с зенковками): вид в плане над ним — вид снизу по ГОСТ (первая проекция), ствол выступает
на лицевую сторону, на прилегающую — 1,5. Поэтому ряд отверстий 15 / 9 у левой на чертеже карты — это карта B (x > 0), у карты A — 9 / 15.
Сетка — из тех же контуров (dhlib.Ctx2.slab / lathe), без прореживания.
Запуск: python3 -I build_punto.py <папка>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dhlib import *

OUT = sys.argv[1] if len(sys.argv) > 1 else WORK
os.makedirs(OUT, exist_ok=True)
H, L, T = 105.0, 100.0, 2.5
BAR, RING, RT = 12.0, 13.0, 5.0
Y_TOP, Y_BOT = -2.0, -4.5                 # лицевая и прилегающая плоскости карты (ствол: низ −6 = 1,5 ниже карты)
Z0, Z1 = (H - L) / 2, (H + L) / 2
CAP = Z0                                  # колпачки 2,5 на торцах ствола
SPLIT = [21.0, 42.0, 63.0, 84.0]
KN = [(0.0, SPLIT[0] - RT / 2), (SPLIT[0] + RT / 2, SPLIT[1] - RT / 2), (SPLIT[1] + RT / 2, SPLIT[2] - RT / 2),
      (SPLIT[2] + RT / 2, SPLIT[3] - RT / 2), (SPLIT[3] + RT / 2, H)]
OWN = ['A', 'B', 'A', 'B', 'A']
EDGE_NEAR, EDGE_GAP = 3.5, 6.5                 # зазор у чужих колен: кромка карты у ствола (вид спереди чертежа), 0,5 до Ø12
CS_D, CS_H = 8.5, 1.25                    # зенковка: Ø8,5, 90° (глубина (8,5 − 6) / 2)
R_CORNER, CH = 1.0, 0.3

ctx = Ctx2(OUT)


def leaf(side):
    """Карта: side = −1 (A, x < 0) / +1 (B). Наружные углы R1; внутренняя кромка у ствола ступенчатая: у своих колен уходит под ствол (x = ±3,5), у чужих — зазор до ±7,5."""
    s = side
    mine = [(a, b) for (a, b), o in zip(KN, OWN) if o == ('A' if s < 0 else 'B')]

    def x_at(z):
        for a, b in mine:
            if a - 1e-9 <= z <= b + 1e-9:
                return s * EDGE_NEAR
        return s * EDGE_GAP
    zs = sorted(set([Z0, Z1] + [v for a, b in KN for v in (a, b) if Z0 < v < Z1]))
    edge = []
    for i in range(len(zs) - 1):
        x = x_at((zs[i] + zs[i + 1]) / 2)
        edge += [(x, zs[i]), (x, zs[i + 1])]
    pts = []
    for p in edge:
        if not pts or abs(pts[-1][0] - p[0]) > 1e-9 or abs(pts[-1][1] - p[1]) > 1e-9:
            pts.append(p)
    # контур: внутренняя кромка снизу вверх, затем наружные углы R1
    X, r = s * 35.0, R_CORNER
    P = Path()
    for a, b in zip(pts, pts[1:]):
        P.line(a, b)
    top_in, bot_in = pts[-1], pts[0]
    P.line(top_in, (X - s * r, Z1))
    P.arc_c((X - s * r, Z1 - r), (X - s * r, Z1), (X, Z1 - r), ccw=(s < 0))
    P.line((X, Z1 - r), (X, Z0 + r))
    P.arc_c((X - s * r, Z0 + r), (X, Z0 + r), (X - s * r, Z0), ccw=(s < 0))
    P.line((X - s * r, Z0), bot_in)
    holes = []
    for i in range(4):
        z = Z1 - 9.5 - 27.0 * i
        dx = (9.0 if i % 2 == 0 else 15.0) if s < 0 else (15.0 if i % 2 == 0 else 9.0)
        holes.append(circ((s * (35.0 - dx), z), 6.0))
    return P, holes


# карта = два слоя одного тела: лицевой 1,25 с отверстиями Ø8,5 и нижний 1,25 с Ø6; конус зенковки — части csA / csB (заполняют уступ,
# видимая поверхность — конус 90° от Ø6 до Ø8,5). Так зенковка движется вместе с картой (kin), а карта остаётся одним телом.
UP_PROF = [(0.0, CH), (CH, 0.0), (CS_H, 0.0)]                   # h = 0 — лицевая y = −2
LO_PROF = [(0.0, 0.0), (T - CS_H - CH, 0.0), (T - CS_H, CH)]       # h = 0 — y = −3,25, h = 1,25 — прилегающая y = −4,5
for side, nm in ((-1, 'plateA'), (1, 'plateB')):
    o, h = leaf(side)
    ctx.slab(nm, '-Y', -Y_TOP, CS_H, o, [circ(c.segs[0][1], CS_D) for c in h], prof=UP_PROF, step=25.0, caps='bot',
             sc_edges=[('chamfer', CH, 'bot', 0)])
    ctx.slab(nm, '-Y', -Y_TOP + CS_H, T - CS_H, o, h, prof=LO_PROF, step=25.0, op='join', caps='top', guard=0.0,
             sc_edges=[('chamfer', CH, 'top', 0)])
for side, nm in ((-1, 'csA'), (1, 'csB')):
    o, h = leaf(side)
    for i, c in enumerate(h):
        cx, cz = c.segs[0][1]
        ctx.lathe_vis(nm, 'Y', (cx, 0, cz), [(3.0, Y_TOP - CS_H), (CS_D / 2, Y_TOP - CS_H), (CS_D / 2, Y_TOP)],
                      [(CS_D / 2, Y_TOP), (3.0, Y_TOP - CS_H)], segs=24, op='new' if i == 0 else 'join')

R = BAR / 2


def knuckle(a, b):
    """Профиль колена (r, z) от a до b: фаски 0,4 на стыках с подшипниками; на торцах ствола — колпачок 2,5: канавка стыка 0,3,
    торец со скруглением R1 и охранной точкой (плоский торец без размазанной тени). Видимая часть (vis) — без скрытых торцов у подшипников."""
    c = 0.4
    lo, hi = [], []
    if a < 1e-9:                                     # нижний колпачок
        lo += [(0, 0.0), (R - 1.3, 0.0), (R - 1.0, 0.0)]
        lo += [(R - 1.0 + 1.0 * math.sin(math.pi / 2 * k / 3), 1.0 - 1.0 * math.cos(math.pi / 2 * k / 3)) for k in (1, 2, 3)]
        lo += [(R, CAP - 0.3), (R - 0.3, CAP), (R, CAP + 0.3)]
        lo_hidden = []
    else:
        lo_hidden = [(0, a), (R - c - 0.25, a)]
        lo += [(R - c - 0.25, a), (R - c, a), (R, a + c)]
    if b > H - 1e-9:                                 # верхний колпачок
        hi += [(R, H - CAP - 0.3), (R - 0.3, H - CAP), (R, H - CAP + 0.3)]
        hi += [(R - 1.0 + 1.0 * math.cos(math.pi / 2 * k / 3), H - 1.0 + 1.0 * math.sin(math.pi / 2 * k / 3)) for k in (0, 1, 2)]
        hi += [(R - 1.0, H), (R - 1.3, H), (0, H)]
        hi_hidden = []
    else:
        hi += [(R, b - c), (R - c, b), (R - c - 0.25, b)]
        hi_hidden = [(R - c - 0.25, b), (0, b)]
    prof = lo_hidden[:1] + lo + hi + hi_hidden[1:]
    return prof, lo + hi


for k, ((a, b), o) in enumerate(zip(KN, OWN)):
    pr, vis = knuckle(a, b)
    ctx.lathe_vis('kn%d%s' % (k, o), 'Z', (0, 0, 0), pr, vis, segs=24)
rr = RING / 2
for k, z in enumerate(SPLIT):
    z0, z1 = z - RT / 2, z + RT / 2
    # кольцо подшипника Ø13 × 5: внутри — до Ø11 (под фаски колен), наружные кромки скруглены R0,5 (2 отрезка)
    vis = [(R - 0.75, z0), (rr - 0.5, z0), (rr - 0.5 + 0.5 * math.sin(math.pi / 4), z0 + 0.5 - 0.5 * math.cos(math.pi / 4)), (rr, z0 + 0.5),
           (rr, z1 - 0.5), (rr - 0.5 + 0.5 * math.sin(math.pi / 4), z1 - 0.5 + 0.5 * math.cos(math.pi / 4)), (rr - 0.5, z1), (R - 0.75, z1)]
    ctx.lathe_vis('brg%d' % (k + 1), 'Z', (0, 0, 0), vis, vis, segs=24)
print(ctx.d.changes())
print('sc_log', ctx.sc_log)
ctx.save(os.path.join(OUT, 'punto'))
print('tris', ctx.M.tris(), {n: len(T_) for n, (V, T_) in ctx.M.bodies.items()})
