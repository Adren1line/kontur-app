#!/usr/bin/env python3
"""Скрытая петля Morelli HH-1/HH-2 (чертёж владельца 2026-12-14, 1-morelli-hh.jpg; копия — scratchpad/hng2/in/) — SolidCraft.
Положение на чертеже — карты рядом в одной плоскости (24 | 13 | 24), звенья сверху.
Оси: X поперёк (начало — середина зазора 13), Y вдоль карт (начало — середина длины), Z вверх: лицевая плоскость карт z = 0, корпуса вниз (−Z).
Размерные линии чертежа: 24, 13, 26, 25,5, 92, 110, 105, Ø5; остальное — промер чертежа (6,125 px/мм по ширине 24) или оценка по рисунку чертежа
(изометрия в левом верхнем углу, «Схема петли»), помечено ниже и в model.json.

Переделка формы (hng2, 2026-12-14) — каждое тело из контура / сечения:
  - карты: таблетка 24 × 110 / 105, верхняя кромка скруглена R0,8, нижняя — фаска 0,3; отверстия A Ø5 с зенковкой 90° до Ø9 (промер Ø9–9,5),
    малые пазы 2 × 6 у краёв (±8,8 от оси карты, ±38,5 — промер «Схемы петли» и вида сверху, 14,4 px/мм), овалы B 5 × 8 со скосом 45° на 1,2
    (промер: паз 5 × 8,7 в углублении ≈ 9,4 × 13; длина урезана до 8 — углубление иначе выходит на скругление торца карты), колодцы C Ø9; центральное окно 19 × 36 (R2) — через него звенья уходят в корпус, в нём блоки регулировки
    (Схема петли: в средней части карт видны звенья и блоки E / D); квадратные окна 9 × 9 правой карты с площадками и винтами (F — «дополнительные отверстия Ø3,5» легенды указывают на них);
  - корпуса — литые: верх 22 × (L − 2) на 10,3 с фаской ступени, низ 19 × (L − 6) со скруглением дна R2,5 и рёбрами жёсткости по бокам
    (3 на сторону, 2 × 1,5; линии на виде сбоку чертежа; число и шаг — оценка);
  - звенья — профиль вида сбоку: сплошной горб между осями (верх — кривая с вершиной 9,5 над картой, промер; низ круто уходит вверх у осей),
    проушины R2,6 вокруг осей, ширина звена 16,6 / 16,3 (промер вида сверху), фаски 0,8 по обеим сторонам; оси шарниров Ø3,5 выступают на 0,6 (видны);
  - винты: C и F — цилиндрическая головка со шлицем 0,9, E — эксцентрик Ø8 со смещённым шлицевым винтом, D — шлицевой винт Ø6 на блоке.
Длины между осями звеньев (29,7 и 34,9) и положения осей прежние — решение четырёхзвенника для открытия 90° (make_morelli.py) не меняется.
Запуск: python3 -I build_morelli.py <папка-выхода>"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dhlib import *

W, GAP = 24.0, 13.0
LL, LR = 110.0, 105.0
HS = 92.0
DL, DR = 26.0, 25.5
PT = 3.7                        # толщина планки карты (промер)
XL, XR = -(GAP / 2 + W / 2), GAP / 2 + W / 2
HOUS_W, LOW_W, UP_H = 22.0, 19.0, 10.3
OUT = sys.argv[1] if len(sys.argv) > 1 else WORK
os.makedirs(OUT, exist_ok=True)

ctx = Ctx2(OUT)
CS_D = 9.0                                  # зенковка A: 90°, Ø5 → Ø9 (глубина 2)
CS_H = (CS_D - 5.0) / 2
PIN1L, PIN1R, PIN2L, PIN2R = (-12.0, 1.0), (17.7, 1.0), (-22.0, 1.0), (12.9, 1.0)
WIN = 9.5                                   # центральное окно: ±9,5 от оси карты по X, ±18 по Y (промер «Схемы петли»)
WIN_Y = 18.0

# ---------------------------------------------------------------- карты
PLATE_PROF = edge_prof(PT, bot=('c', 0.3), top=('r', 0.8), n=2)     # h = 0 — низ карты z = −3,7
CH_HOLE = [(0.0, 0.0), (PT - 0.3, 0.0), (PT, 0.3)]                  # фаска 0,3 у лицевой
SINK = [(0.0, 0.0), (PT - CS_H, 0.0), (PT, CS_H)]                  # зенковка 90°
FLAT = [(0.0, 0.0), (PT, 0.0)]
SINK_B = [(0.0, 0.0), (PT - 1.2, 0.0), (PT, 1.2)]                 # овал B: скос 45° на 1,2 (промер: паз 5 × 8,7 в углублении ≈ 9,4 × 13)

holesL, profL = [], []
for s_ in (-1, 1):
    holesL += [circ((XL, s_ * HS / 2), 5.0)]; profL += [SINK]                           # A
    holesL += [circ((XL - 3.5, s_ * 30.4), 9.0)]; profL += [FLAT]                     # колодцы C
    holesL += [rect(XL + dx - 1.0, s_ * 38.5 - 3.0, XL + dx + 1.0, s_ * 38.5 + 3.0) for dx in (-8.8, 8.8)]; profL += [FLAT, FLAT]   # малые пазы 2 × 6
holesL += [rrect(XL - WIN, -WIN_Y, XL + WIN, WIN_Y, 2.0)]; profL += [CH_HOLE]
ctx.slab('plateL', '+Z', -PT, PT, stadium_v(XL, -LL / 2, LL / 2, W), holesL, prof=PLATE_PROF, hprof=profL, step=60.0, guard=0.0, caps='top',
         sc_edges=[('fillet', 0.8, 'top', 0), ('chamfer', 0.3, 'bot', 0)])
for s_ in (-1, 1):
    ctx.sc_try('countersink A', ctx.d.cmd.solid.cone, diameter=CS_D, top_diameter=4.999, height=CS_H, base=[XL, s_ * HS / 2, 0], axis=[0, 0, -1], operation='cut')

holesR, profR = [], []
for s_ in (-1, 1):
    holesR += [stadium_v(XR, s_ * HS / 2 - 4.0, s_ * HS / 2 + 4.0, 5.0)]; profR += [SINK_B]                # овалы B 5 × 8 с зенковкой
    holesR += [rrect(XR - 4.5, s_ * 27.1 - 4.5, XR + 4.5, s_ * 27.1 + 4.5, 1.0)]; profR += [CH_HOLE]       # окна винтов F
    holesR += [rect(XR + dx - 1.0, s_ * 38.5 - 3.0, XR + dx + 1.0, s_ * 38.5 + 3.0) for dx in (-8.8, 8.8)]; profR += [FLAT, FLAT]
holesR += [rrect(XR - WIN, -WIN_Y, XR + WIN, WIN_Y, 2.0)]; profR += [CH_HOLE]
ctx.slab('plateR', '+Z', -PT, PT, stadium_v(XR, -LR / 2, LR / 2, W), holesR, prof=PLATE_PROF, hprof=profR, step=60.0, guard=0.15, caps='top',
         sc_edges=[('fillet', 0.8, 'top', 0), ('chamfer', 0.3, 'bot', 0)])



def lip(name, xc, L_):
    """Нижняя грань карты — только видимый напуск 1 мм над корпусом (кольцо между контуром карты с фаской 0,3 и корпусом 22 × (L − 2)); под корпусом грань скрыта."""
    O = offset_ring(subdiv_ring(_ccw(stadium_v(xc, -L_ / 2, L_ / 2, W).pts()), 60.0), 0.3)
    Hh = subdiv_ring(_ccw(stadium_v(xc, -(L_ - 2) / 2, (L_ - 2) / 2, HOUS_W).pts()), 60.0)[::-1]
    T = tri_exact(O, [Hh])
    B = ctx.M.body(name)
    base = len(B[0])
    B[0].extend((x, y, -PT) for x, y in O + Hh)
    for a, b, c in T:
        Mesh.tri(B, base + a, base + b, base + c, (0, 0, -1))


def _ccw(p):
    return p if area2(p) > 0 else p[::-1]


lip('plateL', XL, LL)
lip('plateR', XR, LR)

# ---------------------------------------------------------------- корпуса (литые)
RIB_Y = (-22.0, 0.0, 22.0)
for nm, xc, L_, D_ in (('bodyL', XL, LL, DL), ('bodyR', XR, LR, DR)):
    zt = -PT
    ctx.slab(nm + 'U', '+Z', zt - UP_H, UP_H, stadium_v(xc, -(L_ - 2) / 2, (L_ - 2) / 2, HOUS_W), prof=edge_prof(UP_H, bot=('c', 0.6)),
             step=30.0, sc_edges=[('chamfer', 0.6, 'bot', 0)])
    hl = D_ - PT - UP_H
    ctx.slab(nm + 'D', '+Z', -D_, hl + 0.5, stadium_v(xc, -(L_ - 6) / 2, (L_ - 6) / 2, LOW_W), prof=edge_prof(hl + 0.5, bot=('r', 2.5), n=2),
             step=30.0, caps='bot', sc_edges=[('fillet', 2.5, 'bot', 0)])
    for sx in (-1, 1):                                                   # рёбра жёсткости по длинным сторонам низа
        for y in RIB_Y:
            x0 = xc + sx * LOW_W / 2 - (0.3 if sx > 0 else -0.3)
            x1 = xc + sx * (LOW_W / 2 + 1.5)
            ctx.slab(nm + 'D', '+Z', -D_ + 2.0, hl - 1.5, rect(min(x0, x1), y - 1.0, max(x0, x1), y + 1.0), prof=edge_prof(hl - 1.5, bot=('c', 0.8)),
                     guard=0.0, caps='bot', op='join')


# ---------------------------------------------------------------- винты и блоки
def slotted(name, c, dia, z0, z1, slot=0.9, sdepth=0.8, op='new', axis_rot=0.0):
    """Винт с цилиндрической головкой и шлицем: стержень-тело вращения до дна шлица (верх виден в шлице) + две «половинки» головки."""
    r = dia / 2
    sdepth = min(sdepth, (z1 - z0) * 0.6)
    zs = z1 - sdepth
    ctx.lathe_vis(name, 'Z', (c[0], c[1], 0), [(0, z0), (r, z0), (r, zs), (0, zs)], [(r, z0), (r, zs), (0, zs)], segs=24, op=op)
    a = math.asin(slot / 2 / r)
    ca, sa = math.cos(axis_rot), math.sin(axis_rot)
    for sgn in (1, -1):
        P = Path()
        pts = []
        n = 11
        for k in range(n + 1):
            t = a + (math.pi - 2 * a) * k / n
            if sgn < 0:
                t += math.pi
            pts.append((r * math.cos(t), r * math.sin(t)))
        pts = [(c[0] + x * ca - y * sa, c[1] + x * sa + y * ca) for x, y in pts]
        ctx.slab(name, '+Z', zs, sdepth, poly(pts), guard=0.0, caps='top', op='join', step=30.0)


ZH = -PT                                   # верх корпуса в окнах
# C — винты глубины в колодцах левой карты
for k, s_ in ((1, -1), (2, 1)):
    slotted('boltL%d' % k, (XL - 3.5, s_ * 30.4), 6.5, ZH, -1.0, axis_rot=math.radians(20))
# F — винты в квадратных окнах правой карты на площадках
for k, s_ in ((1, -1), (2, 1)):
    ctx.slab('blockR%d' % k, '+Z', ZH, 1.5, rrect(XR - 3.9, s_ * 27.1 - 3.9, XR + 3.9, s_ * 27.1 + 3.9, 0.8), guard=0.0, caps='top')
    slotted('boltR%d' % k, (XR, s_ * 27.1), 4.5, ZH + 1.5, -0.8, axis_rot=math.radians(-30))
# E — блок с эксцентриком (левая карта, верхняя половина окна): площадка, эксцентрик Ø8, смещённый шлицевой винт Ø4,5
EX, EY = XL - 3.2, 9.7
ctx.slab('blockL', '+Z', ZH, 2.0, rrect(XL - WIN + 0.6, 2.4, -15.2, WIN_Y - 0.6, 1.2), guard=0.0, caps='top')
ctx.lathe_vis('boltE', 'Z', (EX, EY, 0), [(0, ZH + 2.0), (4.0, ZH + 2.0), (4.0, -1.3), (0, -1.3)],
              [(4.0, ZH + 2.0), (4.0, -1.3), (0, -1.3)], segs=24)
slotted('boltE', (EX + 0.9, EY), 4.5, -1.3, -0.3, op='join', axis_rot=math.radians(60))
# D — боковая регулировка (правая карта, нижняя половина окна), блок сдвинут к наружной стороне — проушина звена 2 у оси x = 12,9
ctx.slab('blockD', '+Z', ZH, 2.0, rrect(16.3, -16.2, XR + WIN - 0.6, -3.6, 1.2), guard=0.0, caps='top')
slotted('boltD', (21.9, -9.9), 6.0, ZH + 2.0, -0.6, axis_rot=math.radians(-15))

# ---------------------------------------------------------------- звенья (профиль вида сбоку, выдавливание вдоль Y)
RE, APEX = 2.6, 9.5                         # проушина R2,6 вокруг оси; горб над лицевой плоскостью 9,5 (промер вида сбоку)


def cubic(P0, P1, P2, P3, n):
    return [tuple((1 - u) ** 3 * P0[i] + 3 * u * (1 - u) ** 2 * P1[i] + 3 * u * u * (1 - u) * P2[i] + u ** 3 * P3[i] for i in range(2))
            for u in (k / n for k in range(n + 1))]


def link_path(A, B):
    """Контур звена в плоскости (z, x) для '+Y' — профиль вида сбоку: сплошной горб между осями (рисунок чертежа: «крышка» звеньев).
    Верх — кубическая кривая от проушины A до проушины B с вершиной APEX и пологим верхом; низ — кубическая кривая от низа проушин,
    круто уходящая вверх у осей (над перемычками карт x = ±6,5 … ±9 низ выше лицевой плоскости), в середине на высоте ≈ 2;
    проушины — дуги R2,6 вокруг осей с наружной стороны (24 отрезка на круг)."""
    L = B[0] - A[0]

    def P(c, ang):
        return (c[0] + RE * math.cos(math.radians(ang)), c[1] + RE * math.sin(math.radians(ang)))
    At, Bt, Ab, Bb = P(A, 110), P(B, 70), P(A, -50), P(B, 230)
    hc = (8 * APEX - At[1] - Bt[1]) / 6
    top = cubic(At, (At[0] + 0.3 * L, hc), (Bt[0] - 0.3 * L, hc), Bt, 8)
    bot = cubic(Bb, (Bb[0] - 1.0, Bb[1] + 4.0), (Ab[0] + 1.0, Ab[1] + 4.0), Ab, 8)
    eyeB = [P(B, 70 - 200 * k / 13) for k in range(1, 13)]
    eyeA = [P(A, -50 - 200 * k / 13) for k in range(1, 13)]
    ring = top + eyeB + bot + eyeA
    return poly([(z, x) for x, z in ring])          # '+Y': (u, v) = (z, x)


LINK_PROF = edge_prof(16.6, bot=('c', 0.8), top=('c', 0.8))
ctx.slab('link1', '+Y', 0.5, 16.6, link_path(PIN1L, PIN1R), prof=LINK_PROF, step=30.0, guard=0.0,
         sc_edges=[('chamfer', 0.8, 'bot', 0), ('chamfer', 0.8, 'top', 0)])
ctx.slab('link2', '+Y', -16.7, 16.3, link_path(PIN2L, PIN2R), prof=edge_prof(16.3, bot=('c', 0.8), top=('c', 0.8)), step=30.0, guard=0.0,
         sc_edges=[('chamfer', 0.8, 'bot', 0), ('chamfer', 0.8, 'top', 0)])
for nm, (x, z), y0, y1 in (('pin1L', PIN1L, -0.1, 17.7), ('pin1R', PIN1R, -0.1, 17.7), ('pin2L', PIN2L, -17.3, 0.2), ('pin2R', PIN2R, -17.3, 0.2)):
    pr = [(0, y0), (1.75, y0), (1.75, y1), (0, y1)]
    ctx.lathe_vis(nm, 'Y', (x, 0, z), pr, pr, segs=24)

print(ctx.d.changes())
print('sc_log', ctx.sc_log)
ctx.save(os.path.join(OUT, 'morelli'))
print('tris', ctx.M.tris(), {n: len(T) for n, (V, T) in ctx.M.bodies.items()})
