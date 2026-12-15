#!/usr/bin/env python3
"""Скрытая петля Morelli HH-1/HH-2 (чертёж владельца 2026-12-14, 1-morelli-hh.jpg) — SolidCraft. Переделка fh1; mz4 — плечи звеньев у проушин.
Положение на чертеже — дверь закрыта: карты рядом в одной плоскости (24 | 13 | 24), звенья сверху.
Оси: X поперёк (начало — середина зазора 13), Y вдоль карт (начало — середина длины), Z вверх: лицевая плоскость карт z = 0, корпуса вниз (−Z).
Размерные линии чертежа: 24, 13, 26, 25,5, 92, 110, 105, Ø5. Остальное — промер чертежа (1,25 px/мм, точность ±0,5 мм) и форма по фото изделия
того же семейства (Morelli HH-4: те же 24 | 13 | 24, 110 / 105 / 92) — помечено «промер» / «фото, оценка» здесь и в model.json.
Что видно на схеме петли (вид без декоративных накладок): фланцы корпусов с отверстиями A (Ø5 с зенковкой) и овалами B, окна защёлок накладок,
болты C в колодцах, средний вырез фланца (карман звеньев) с блоком эксцентрика E (левая карта) и блоком болта D (правая), отверстия F Ø3,5 в окнах.
Кинематика модели — упрощённый плоский четырёхзвенник (оси звеньев на z = 1,0, как в первой версии: на них опирается meta.kin).
mz4 (2026-12-15): верхнее плечо звена у каждой проушины снято до окружности проушины R2,7 (раньше плечо выступало на 0,4 над проушиной и при 30–70°
задевало угол блока D: угол блока проходит на 3,58 от оси звена 2 в полотне) — в двери 30…110° звенья не ближе 0,3 мм к корпусам, картам, блокам и болтам
(проверка по замкнутым телам: closed.obj — все торцы, из него tests/fixtures/morelli-hh-solids.json для теста 1320).
Библиотека — dhlib_fh1.py (версия fh1, на которой написан этот файл; общий dhlib.py после слияний не компилируется).
Запуск: python3 -I -B build_morelli.py <папка-выхода>"""
import sys, os
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dhlib_fh1 import *

W, GAP = 24.0, 13.0                  # чертёж
LL, LR = 110.0, 105.0                # чертёж
HS = 92.0                            # чертёж
DL, DR = 26.0, 25.5                  # чертёж
PT = 3.7                             # толщина фланца (промер вида сбоку: линия на 4–5 мм от верха)
XL, XR = -(GAP / 2 + W / 2), GAP / 2 + W / 2
HOUS_W, LOW_W = 22.0, 19.0           # корпус под фланцем и его нижняя часть (вычислено / промер, как в первой версии)
Z_STEP = -PT - 10.3                  # ступень корпуса на 14 от лицевой плоскости (промер вида сбоку, как в первой версии)
Z_POCK = -9.5                        # дно кармана звеньев (оценка: на чертеже не видно)
NY = 18.5                            # полувысота среднего выреза фланца (промер: вырез 35,6 ± 1)
RIM = 2.0                            # перемычка фланца у дальней кромки (промер ~1–2)
CH = 0.5                             # фаска фланца по контуру (фото, оценка)
A_D, A_CS = 5.0, 10.0                # чертёж Ø5; зенковка Ø10 (промер: наружная окружность 12,5 px)
C_X, C_Y, C_HOLE = -3.3, 30.4, 10.5  # болты C: смещение от оси карты и от середины (промер), колодец Ø10,5
E_X, E_Y = -3.3, 9.7                 # эксцентрик E (промер)
D_X, D_Y = 3.0, -10.0                # болт D (промер)
F_Y, F_D = 27.1, 3.5                 # отверстия F Ø3,5 (текст чертежа), ±27,1 (промер)
CLIP_X, CLIP_Y = 9.5, 37.5           # окна защёлок накладок (промер)
LINK_W, LINK_H = 16.0, 2.7           # звенья: ширина 16 (промер 16,4–17,2), проушина R2,7 вокруг оси Ø3,5
PIN_D, PIN_Z = 3.5, 1.0              # оси звеньев (первая версия: вычислено)
P1L, P1R, P2L, P2R = -12.0, 17.7, -22.0, 12.9   # оси звеньев по X (первая версия; длины звеньев 29,7 и 34,9)
OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/sc/mz4/morelli'
os.makedirs(OUT, exist_ok=True)

ctx = Ctx2(OUT)
TOPC = ('c', CH)
UNDER = 1.2                           # низ фланца — полоса 1,4 под свесом (корпус уже фланца на 1 мм); полный нижний торец под корпусом не строится
NS = [24, None, None, 24, 24] + [None] * 4    # дуги R12 контура и колодцы C — 24 сегмента на круг, остальное — по радиусу


def notch_plate(xc, L_, w, side, xn, r_end=None):
    """Контур «таблетка с вырезом»: ширина w, длина L_, вырез со стороны зазора (side = +1 — вырез у правой кромки) до x = xn, по высоте ±NY."""
    x0, x1 = xc - w / 2, xc + w / 2
    r = w / 2
    if side > 0:
        pts = [(x0, -L_ / 2), (x1, -L_ / 2), (x1, -NY), (xn, -NY), (xn, NY), (x1, NY), (x1, L_ / 2), (x0, L_ / 2)]
        rad = [r, r, 1.0, 1.5, 1.5, 1.0, r, r]
    else:
        pts = [(x0, -L_ / 2), (x1, -L_ / 2), (x1, L_ / 2), (x0, L_ / 2), (x0, NY), (xn, NY), (xn, -NY), (x0, -NY)]
        rad = [r, r, r, r, 1.0, 1.5, 1.5, 1.0]
    return rpoly(pts, rad)


def hexa(cx, cy, af):
    r = af / math.sqrt(3)
    return poly([(cx + r * math.cos(math.pi / 3 * k), cy + r * math.sin(math.pi / 3 * k)) for k in range(6)])


def bolt(name, cx, cy, zt, dia, af, sd=1.6):
    """Головка болта с внутренним шестигранником: диск Ø dia с фаской, гнездо под ключ af глубиной sd; ниже — стержень (только в SolidCraft)."""
    ctx.slab(name, '+Z', circ((cx, cy), dia), [hexa(cx, cy, af)], [edge_prof(zt - sd, zt, None, ('c', 0.35), guard=0), edge_prof(zt - sd, zt, guard=0)],
             caps=(False, True), edges=[(0, 'top', ('c', 0.35))])
    ctx.slab(name, '+Z', circ((cx, cy), dia), (), w=(zt - sd - 1.2, zt - sd), op='join', mesh=False)
    ctx.slab(name, '+Z', hexa(cx, cy, af), (), w=(zt - sd - 0.3, zt - sd), caps=(False, True), sc=False)     # дно гнезда


# ================= левая карта (коробка, 110): отверстия A, окна защёлок, колодцы болтов C, средний вырез
XNL, XNR = XL - W / 2 + RIM, XR + W / 2 - RIM
oL = notch_plate(XL, LL, W, +1, XNL)
hL = [circ((XL, s * HS / 2), A_D) for s in (-1, 1)]
hL += [circ((XL + C_X, s * C_Y), C_HOLE) for s in (-1, 1)]
hL += [rect(XL + dx - 1.2, s * CLIP_Y - 1.6, XL + dx + 1.2, s * CLIP_Y + 1.6) for s in (-1, 1) for dx in (-CLIP_X, CLIP_X)]
A_CONE = (A_CS - A_D) / 2
pl = edge_prof(-PT, 0, None, None, guard=0)
ctx.slab('plateL', '+Z', oL, hL, [edge_prof(-PT, 0, None, TOPC)] + [edge_prof(-PT, 0, None, ('c', A_CONE, A_CONE))] * 2 + [pl] * 6,
         under=UNDER, n=NS, edges=[(0, 'top', TOPC), (1, 'top', ('c', A_CONE)), (2, 'top', ('c', A_CONE))])
# ================= правая карта (полотно, 105): овалы B, окна защёлок (узкие), окна F, средний вырез
oR = notch_plate(XR, LR, W, -1, XNR)
hR = [slot_v(XR, s * HS / 2, 4.5, 7.5) for s in (-1, 1)]
hR += [rrect(XR - 4.5, s * F_Y - 4.5, XR + 4.5, s * F_Y + 4.5, 1.0) for s in (-1, 1)]
hR += [slot_v(XR + dx, s * CLIP_Y, 1.8, 5.0) for s in (-1, 1) for dx in (-CLIP_X, CLIP_X)]
ctx.slab('plateR', '+Z', oR, hR, [edge_prof(-PT, 0, None, TOPC)] + [edge_prof(-PT, 0, None, ('c', 1.0, 1.0))] * 2 + [pl] * 6,
         under=UNDER, n=[24] + [None] * 4 + [8] * 4, edges=[(0, 'top', TOPC), (1, 'top', ('c', 1.0)), (2, 'top', ('c', 1.0))])

# ================= корпуса: литое тело под фланцем (22) с карманом звеньев, ниже — узкая часть (19) со скруглённым дном
for nm, xc, L_, D_, side, xn in (('bodyL', XL, LL, DL, +1, XNL), ('bodyR', XR, LR, DR, -1, XNR)):
    ctx.slab(nm + 'U', '+Z', notch_plate(xc, L_ - 2, HOUS_W, side, xn), (), w=(Z_POCK, -PT), caps=(False, True), n=24)
    ctx.slab(nm + 'U', '+Z', stadium_v(xc, -(L_ - 2) / 2, (L_ - 2) / 2, HOUS_W), (), [edge_prof(Z_STEP, Z_POCK, ('c', 0.6), None, guard=0)], caps=(True, True), op='join', n=24,
             edges=[(0, 'bot', ('c', 0.6))])
    ctx.slab(nm + 'D', '+Z', stadium_v(xc, -(L_ - 6) / 2, (L_ - 6) / 2, LOW_W), (), [edge_prof(-D_, Z_STEP, ('f', 2.0, 2), None)], caps=(True, False), n=24,
             edges=[(0, 'bot', ('f', 2.0))])

# ================= блоки регулировки в среднем вырезе и болты
ZB = -0.4                                   # верх блоков чуть ниже лицевой плоскости
bx0, bx1 = XNL + 0.4, -15.4
ctx.slab('blockL', '+Z', rrect(bx0, 1.2, bx1, NY - 0.4, 1.0), [circ((XL + E_X, E_Y), 7.6)], [edge_prof(Z_POCK, ZB, None, ('c', 0.4)), edge_prof(Z_POCK, ZB, guard=0)],
         caps=(False, True), edges=[(0, 'top', ('c', 0.4))])
bolt('boltE', XL + E_X, E_Y, ZB - 0.2, 7.0, 4.0)
dx0, dx1 = 16.2, XNR - 0.4
ctx.slab('blockD', '+Z', rrect(dx0, -(NY - 0.4), dx1, -1.2, 1.0), [circ((XR + D_X, D_Y), 8.6)], [edge_prof(Z_POCK, ZB, None, ('c', 0.4)), edge_prof(Z_POCK, ZB, guard=0)],
         caps=(False, True), edges=[(0, 'top', ('c', 0.4))])
bolt('boltD', XR + D_X, D_Y, ZB - 0.2, 8.0, 5.0)
for s in (-1, 1):
    k = 1 if s < 0 else 2
    bolt('boltL%d' % k, XL + C_X, s * C_Y, -0.9, 8.0, 4.0)                                   # болты C в колодцах
    # окно F: ползун с втулкой отверстия Ø3,5 (зенковка 90° до Ø6,4)
    ctx.slab('blockR%d' % k, '+Z', rrect(XR - 4.1, s * F_Y - 4.1, XR + 4.1, s * F_Y + 4.1, 0.8), [circ((XR, s * F_Y), 6.4)], w=(-PT, -1.0), caps=(False, True))
    r0, r1, zt = F_D / 2, 3.2, -1.0
    ctx.turn('boltR%d' % k, 'Z', (XR, s * F_Y, 0), poly([(r0, -PT), (r1, -PT), (r1, zt), (r0 + 1.45, zt), (r0, zt - 1.45)]), segs=24, skip=[0, 1])

# ================= звенья: литой профиль — проушины R2,7 вокруг осей, горб с площадкой (верх 9,7), снизу выборка; фаски по торцам
def link(name, xl, xr, top, und, y0, y1):
    """top = (x начала, x конца площадки горба), und = (x начала, x конца выборки снизу). Контур — в (x, z), в эскиз идёт как (u, v) = (z, x)."""
    R = LINK_H
    zb, ze, zt, zu = PIN_Z - R, PIN_Z + R, HUMP, HUMP - LINK_T

    def shoulder(xe, xt):
        """Высота вершины контура у проушины (x = xe), при которой скругление R вершины — дуга окружности проушины (центр на оси звена):
        плечо не выступает за R2,7 от оси и не задевает блоки при повороте звена (mz4)."""
        z = ze
        for _ in range(30):
            th = math.acos(max(-1.0, min(1.0, -(zt - z) / math.hypot(xt - xe, zt - z))))      # угол между кромкой вниз и кромкой к площадке горба
            z = PIN_Z + R / math.tan(th / 2)
        return z
    pts = [(xl - R, zb), (xl + R + 1.3, zb), (und[0], zu), (und[1], zu), (xr - R - 1.3, zb), (xr + R, zb),
           (xr + R, shoulder(xr + R, top[1])), (top[1], zt), (top[0], zt), (xl - R, shoulder(xl - R, top[0]))]
    rad = [R, 1.6, 3.0, 3.0, 1.6, R, R, 2.5, 2.5, R]
    e = ('c', 0.6)
    ctx.slab(name, '+Y', rpoly([(z, x) for x, z in pts], rad), (), [edge_prof(y0, y1, e, e, guard=0)], edges=[(0, 'bot', e), (0, 'top', e)])


HUMP, LINK_T = 9.7, 6.0              # верх горба над лицевой плоскостью (вид сбоку: 9,6–10,4); толщина звена под площадкой (фото, оценка)
link('link1', P1L, P1R, (-2.5, 5.0), (-4.5, 8.5), 0.5, 0.5 + LINK_W)
link('link2', P2L, P2R, (-7.0, 1.5), (-10.5, 4.0), -0.5 - LINK_W, -0.5)
# ================= оси шарниров Ø3,5 с опорной щекой у наружного торца звена (щека стоит на дне кармана)
for nm, x, sg in (('pin1L', P1L, 1), ('pin1R', P1R, 1), ('pin2L', P2L, -1), ('pin2R', P2R, -1)):
    ya, yb = (0.05, NY - 0.3) if sg > 0 else (-(NY - 0.3), -0.05)
    r = PIN_D / 2
    ctx.turn(nm, 'Y', (x, 0, PIN_Z), poly([(0, ya), (r, ya), (r, yb), (0, yb)]), segs=24, skip=[0] if sg > 0 else [2])     # торец оси в шве между звеньями не виден
    ca, cb = (0.5 + LINK_W + 0.3, NY - 0.5) if sg > 0 else (-(NY - 0.5), -(0.5 + LINK_W + 0.3))
    cheek = rpoly([(Z_POCK, x - 3.0), (Z_POCK, x + 3.0), (PIN_Z + 3.0, x + 3.0), (PIN_Z + 3.0, x - 3.0)], [0, 0, 3.0, 3.0])     # (u, v) = (z, x)
    ctx.slab(nm, '+Y', cheek, (), w=(ca, cb), op='join', caps=(True, True))
ctx.check()
ctx.save(os.path.join(OUT, 'morelli'))
ctx.Q.write(os.path.join(OUT, 'closed.obj'))          # замкнутые тела (все торцы) — для проверки пересечений (тест 1320)
print('tris', ctx.M.tris(), {n: len(T) for n, (V, T) in ctx.M.bodies.items()})
