#!/usr/bin/env python3
"""Скрытая петля Morelli HH-1/HH-2 (чертёж владельца 2026-12-14, scratchpad/dh1/in/1-morelli-hh.jpg) — SolidCraft.
Положение на чертеже — дверь закрыта: карты рядом в одной плоскости (24 | 13 | 24), звенья сверху.
Оси: X поперёк (начало — середина зазора 13), Y вдоль карт (начало — середина длины), Z вверх: лицевая плоскость карт z = 0, корпуса вниз (−Z).
Размерные линии чертежа: 24, 13, 26, 25,5, 92, 110, 105, Ø5; остальное — промер чертежа (6,125 px/мм по ширине 24), помечено в model.json.
Доработка 2: окна карт с блоками регулировки и винтами (D, E), зенковка отверстий A, малые F Ø3,5, овальные B, корпус со ступенькой, одна арка звеньев с осями шарниров.
Запуск: python3 -I build_morelli.py <папка-выхода>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dhlib import *

W, GAP = 24.0, 13.0
LL, LR = 110.0, 105.0
HS = 92.0
DL, DR = 26.0, 25.5
PT = 3.7                        # толщина планки карты (промер)
XL, XR = -(GAP / 2 + W / 2), GAP / 2 + W / 2
HOUS_W = 22.0                   # ширина корпуса под планкой (вычислено: планка 24 с напуском 1 мм)
OUT = sys.argv[1] if len(sys.argv) > 1 else WORK
os.makedirs(OUT, exist_ok=True)

ctx = Ctx()
CS_T, CS_D = 1.2, 9.5                       # зенковка отверстий A: слой 1,2 с Ø9,5 (промер чертежа)
YL, YR = HS / 2, HS / 2
# --- левая карта (A, длина 110): отверстия A Ø5 с зенковкой, малые F Ø3,5, колодцы C под болты, окно блока E со шлицевым винтом
common_L = []
for s_ in (-1, 1):
    common_L += [circ((XL - 3.5, s_ * 30.4), 9.0)] + [circ((XL + dx, s_ * 39.4), 3.5) for dx in (-9.5, 9.5)]
common_L += [rect(XL - 3.2 - 7, 9.7 - 7, XL - 3.2 + 7, 9.7 + 7)]
holesA = [circ((XL, s_ * HS / 2), 5.0) for s_ in (-1, 1)]
holesA_cs = [circ((XL, s_ * HS / 2), CS_D) for s_ in (-1, 1)]
ctx.prism('plateL', '+Z', -CS_T, PT - CS_T, stadium_v(XL, -LL / 2, LL / 2, W), common_L + holesA, flip=True)
ctx.prism('plateL', '+Z', 0, CS_T, stadium_v(XL, -LL / 2, LL / 2, W), common_L + holesA_cs, flip=True, op='join')
# --- правая карта (B, длина 105): овальные пазы B 7 × 12, квадратные площадки 9 × 9 (D), окно большого блока 12 × 12 с винтом
common_R = []
for s_ in (-1, 1):
    common_R += [stadium_v(XR, s_ * HS / 2 - 6.0, s_ * HS / 2 + 6.0, 7.0), rect(XR - 4.5, s_ * 27.1 - 4.5, XR + 4.5, s_ * 27.1 + 4.5)]
    common_R += [circ((XR + dx, s_ * 39.4), 3.5) for dx in (-9.4, 9.4)]
common_R += [rect(XR + 2.4 - 6, -9.9 - 6, XR + 2.4 + 6, -9.9 + 6)]
ctx.prism('plateR', '+Z', 0, PT, stadium_v(XR, -LR / 2, LR / 2, W), common_R, flip=True)
# --- корпуса: узкая верхняя часть 22 и ещё уже нижняя 19 (ступенька видна на виде сбоку)
for nm, xc, L_, D_ in (('bodyL', XL, LL, DL), ('bodyR', XR, LR, DR)):
    ctx.prism(nm + 'U', '+Z', -PT, 10.3, stadium_v(xc, -(L_ - 2) / 2, (L_ - 2) / 2, HOUS_W), flip=True)
    ctx.prism(nm + 'D', '+Z', -PT - 10.3, D_ - PT - 10.3, stadium_v(xc, -(L_ - 6) / 2, (L_ - 6) / 2, 19.0), flip=True)
# --- блоки регулировки и винты (под окнами карт)
for s_ in (-1, 1):
    k = 1 if s_ < 0 else 2
    ctx.cyl('boltL%d' % k, 'Z', (XL - 3.5, s_ * 30.4, 0), 5.0, -PT - 1.0, -PT + 3.0)                       # болты C
    ctx.prism('blockR%d' % k, '+Z', -PT, 1.5, rect(XR - 3.5, s_ * 27.1 - 3.5, XR + 3.5, s_ * 27.1 + 3.5), flip=True)  # площадка в квадратном окне (верх z = −2,2)
    ctx.cyl('boltR%d' % k, 'Z', (XR, s_ * 27.1, 0), 4.5, -PT + 0.2, -PT + 1.8)
ctx.prism('blockL', '+Z', -PT, 2.2, rect(XL - 3.2 - 6, 9.7 - 6, XL - 3.2 + 6, 9.7 + 6), flip=True)
ctx.cyl('boltE', 'Z', (XL - 3.2, 9.7, 0), 5.0, -PT + 0.1, -PT + 2.6)
ctx.prism('blockD', '+Z', -PT, 2.2, rect(XR + 2.4 - 5, -9.9 - 5, XR + 2.4 + 5, -9.9 + 5), flip=True)
ctx.cyl('boltD', 'Z', (XR + 2.4, -9.9, 0), 6.0, -PT + 0.1, -PT + 2.6)

# --- звенья: одна арка (силуэт вида сбоку), два звена в плане; оси шарниров Ø3,5 вдоль Y
HUMP = [(-24.5, 0.4), (-19.5, 0.4), (-14.0, 3.5), (-7.8, 6.5), (-1.7, 9.0), (1.0, 9.6), (9.5, 8.0), (13.8, 5.5), (17.5, 3.6), (20.2, 2.5)]


def hh(x):
    for (xa, ha), (xb, hb) in zip(HUMP, HUMP[1:]):
        if xa <= x <= xb:
            return ha + (hb - ha) * (x - xa) / (xb - xa)
    return HUMP[0][1] if x < HUMP[0][0] else HUMP[-1][1]


def link(x0, x1, y0, y1, name):
    xs = sorted(set([x0, x1] + [x for x, h in HUMP if x0 < x < x1]))
    pts = [(x, hh(x)) for x in xs] + [(x1, -1.0), (x0, -1.0)]
    ctx.prism(name, '+Y', y0, y1 - y0, poly([(z, x) for x, z in pts]))   # '+Y': (u, v) = (z, x)


link(-14.7, 20.2, 0.5, 17.1, 'link1')
link(-24.5, 13.9, -16.7, -0.4, 'link2')
for nm, x, y0, y1 in (('pin1L', -12.0, 0.0, 17.6), ('pin1R', 17.7, 0.0, 17.6), ('pin2L', -22.0, -17.2, 0.0), ('pin2R', 12.9, -17.2, 0.0)):
    ctx.cyl(nm, 'Y', (x, 0, 1.0), 3.5, y0, y1)
print(ctx.d.changes())
ctx.save(os.path.join(OUT, 'morelli'))
print('tris', ctx.M.tris(), {n: len(T) for n, (V, T) in ctx.M.bodies.items()})
