#!/usr/bin/env python3
"""Скрытая петля Morelli HH-1/HH-2 (модель hh6), раскрыта на 180°. Единицы — мм.
Оси: X поперёк карт, Y вдоль, Z вверх, лицо карт z=0.
[Ч] — размер с чертежа, [П] — промер чертежа, [О] — оценка.
Запуск: python3 build_morelli.py <папка вывода> — source.sc, model.step, mesh.obj; ставит в библиотеку install_morelli.py."""
import math, os, sys
import solidcraft as sc

HERE = os.path.abspath(sys.argv[1])
os.makedirs(HERE, exist_ok=True)
d = sc.headless(allow_paths=[HERE])
K, S = d.cmd.sketch, d.cmd.solid

PLANES = {  # начало, ось x эскиза, ось y эскиза; выдавливание вдоль их нормали
    'XY': lambda t: dict(origin=[0, 0, t], x_dir=[1, 0, 0], y_dir=[0, 1, 0]),
    'XZ': lambda t: dict(origin=[0, t, 0], x_dir=[-1, 0, 0], y_dir=[0, 0, 1]),  # нормаль +Y
}

def rounded(pts):
    """Контур из вершин (x, y[, r]): отрезки и дуги сопряжений."""
    n, segs, ends = len(pts), [], []
    for i in range(n):
        x, y, r = (*pts[i], 0)[:3]
        if not r:
            ends.append(((x, y), None, (x, y))); continue
        a, b = pts[i - 1][:2], pts[(i + 1) % n][:2]
        ua = (a[0] - x, a[1] - y); ub = (b[0] - x, b[1] - y)
        la, lb = math.hypot(*ua), math.hypot(*ub)
        ua = (ua[0] / la, ua[1] / la); ub = (ub[0] / lb, ub[1] / lb)
        half = math.acos(max(-1, min(1, ua[0] * ub[0] + ua[1] * ub[1]))) / 2
        t = r / math.tan(half)
        bis = (ua[0] + ub[0], ua[1] + ub[1]); lbis = math.hypot(*bis)
        k = (r / math.sin(half) - r) / lbis
        ends.append(((x + ua[0] * t, y + ua[1] * t), (x + bis[0] * k, y + bis[1] * k),
                     (x + ub[0] * t, y + ub[1] * t)))
    for i in range(n):
        p, m, q = ends[i]
        if m: segs.append(('arc', p, m, q))
        nx = ends[(i + 1) % n][0]
        if math.dist(q, nx) > 1e-6: segs.append(('line', q, nx))
    return segs

def sketch(plane, t, shape):
    K.create(plane=PLANES[plane](t))
    fx = (lambda p: [-p[0], p[1]]) if plane == 'XZ' else (lambda p: [p[0], p[1]])
    if shape[0] == 'circle':
        K.circle.center(center=fx(shape[1:3]), radius=shape[3])
    else:
        for s in (shape[1] if shape[0] == 'segs' else rounded(shape)):
            if s[0] == 'line': K.line(points=[fx(s[1]), fx(s[2])])
            else: K.arc.three_point(start=fx(s[1]), through=fx(s[2]), end=fx(s[3]))
    K.finish()

def ext(plane, a, b, shape, name=None, op='new', target=None):
    """Эскиз на плоскости в координате a, выдавливание до b."""
    a, b = min(a, b), max(a, b)
    sketch(plane, a, shape)
    kw = dict(distance=b - a, operation=op)
    if name: kw['body_name'] = name
    if target: kw['targets'] = [target]
    return S.extrude(**kw)

new = lambda name, pl, a, b, sh: ext(pl, a, b, sh, name=name)
cut = lambda tg, pl, a, b, sh: ext(pl, a, b, sh, op='cut', target=tg)
add = lambda tg, pl, a, b, sh: ext(pl, a, b, sh, op='join', target=tg)
circ = lambda x, y, r: ('circle', x, y, r)
rect = lambda x0, x1, y0, y1, r=0: [(x0, y0, r), (x1, y0, r), (x1, y1, r), (x0, y1, r)]
def slot(x, y0, y1, r):
    return ('segs', [('line', (x + r, y0), (x + r, y1)), ('arc', (x + r, y1), (x, y1 + r), (x - r, y1)),
                     ('line', (x - r, y1), (x - r, y0)), ('arc', (x - r, y0), (x, y0 - r), (x + r, y0))])
def hexa(x, y, af):
    R = af / math.sqrt(3)
    return [(x + R * math.cos(math.radians(60 * i)), y + R * math.sin(math.radians(60 * i))) for i in range(6)]
def turn(x, y, prof, name=None, target=None):
    """Тело вращения вокруг вертикали (x, y): профиль [(r, z), …]."""
    K.create(plane=PLANES['XZ'](y))
    q = [[-(x + r), z] for r, z in prof]
    for i in range(len(q)): K.line(points=[q[i], q[(i + 1) % len(q)]])
    K.finish()
    kw = dict(axis=dict(origin=[x, y, 0], dir=[0, 0, 1]), operation='cut' if target else 'new')
    if name: kw['body_name'] = name
    if target: kw['targets'] = [target]
    S.revolve(**kw)
def sg(s, pts):  # отражение контура по Y
    return [(p[0], s * p[1], *p[2:]) for p in pts]

XL, XR = -18.5, 18.5            # оси карт [Ч]: 24 + 13 + 24
HOLE = 46.0                     # 92 / 2 [Ч]
ZL, ZR = -4.9, -6.9             # толщина карт [П, вид сбоку]
FL = -24.9                      # дно карманов [О]

# ---- звенья: крестовина («ножницы») по разрезу закрытой двери -------------------
# Замыкание при 0…180° — точное (docs: база знаний «Петля скрытая Morelli HH-1 HH-2», «Модель hh6»; тест 1320).
PIV = (10.5, -3.4)              # неподвижная ось: 4 от кромки, 4,9 от середины зазора закрытой двери (зазор 3) [П]
SLD = (-16.5, -10.647)          # ползун в вертикальном пазу [расчёт: замыкание при зазоре 3,0]
CEN = (0.0, 6.2)                # средняя ось скрещивания: 14,2 от осей [П], в закрытой двери — в середине зазора
R_EYE, R_TIP = 3.8, 2.5
def tangent(p, c, r, side):
    """Точка касания окружности (c, r) из точки p."""
    dx, dy = p[0] - c[0], p[1] - c[1]
    a = math.atan2(dy, dx) + side * math.acos(r / math.hypot(dx, dy))
    return (c[0] + r * math.cos(a), c[1] + r * math.sin(a))
def link_segs():
    """Профиль звена 2 (ось справа, ползун слева), вид сбоку [П]."""
    up0, lo0 = (12.7, 0.0), (6.6, 1.2)
    t1, t2 = tangent(up0, PIV, R_EYE, -1), tangent(lo0, PIV, R_EYE, 1)
    e1, e2 = (-18.6, -6.6), (-13.9, -8.0)
    s1, s2 = tangent(e1, SLD, R_TIP, 1), tangent(e2, SLD, R_TIP, -1)
    body = [t1, (*up0, 1.0), (7.5, 8.6, 1.5), (-2.4, 9.9, 2.0), (-18.2, 0.8, 1.5), (-20.9, -2.2, 1.0),
            (*e1, 6.0), s1, s2, (*e2, 3.0), (-12.6, -1.6, 3.0), (-9.1, 1.3, 2.0), (*lo0, 1.5), t2]
    segs = [s for s in rounded(body) if not (s[0] == 'line' and
            {tuple(s[1]), tuple(s[2])} in ({s1, s2}, {t2, t1}))]
    far = lambda c, r, p: (lambda v: (c[0] + r * v[0] / math.hypot(*v), c[1] + r * v[1] / math.hypot(*v)))(
        (c[0] - p[0], c[1] - p[1]))
    segs.append(('arc', s1, far(SLD, R_TIP, ((s1[0] + s2[0]) / 2, (s1[1] + s2[1]) / 2)), s2))
    segs.append(('arc', t2, far(PIV, R_EYE, ((t1[0] + t2[0]) / 2, (t1[1] + t2[1]) / 2)), t1))
    return segs
def mirx(segs): return [(s[0], *[(-p[0], p[1]) for p in s[1:]]) for s in segs]
for n, k in ((2, 1), (1, -1)):
    body = f'link{n}'
    y0, y1 = (-16.1, -0.8) if n == 2 else (0.4, 16.2)                       # [П]
    segs = link_segs() if n == 2 else mirx(link_segs())
    new(body, 'XZ', y0, y1, ('segs', segs))
    cut(body, 'XZ', y0 - 1, y1 + 1, circ(k * PIV[0], PIV[1], 1.8))
    cut(body, 'XZ', y0 - 1, y1 + 1, circ(k * SLD[0], SLD[1], 1.5))
    a, b = (-13, 0) if n == 2 else (0, 13)
    cut(body, 'XZ', a, b, circ(*CEN, 2.0))                                  # глухое гнездо [О]
new('pinC', 'XZ', -13, 13, circ(*CEN, 2.0))
new('pin1L', 'XZ', 0.4, 21, circ(-PIV[0], PIV[1], 1.8))
new('pin2R', 'XZ', -21, -0.8, circ(PIV[0], PIV[1], 1.8))
new('pin2L', 'XZ', -21, 3.4, circ(*SLD, 1.5))
new('pin1R', 'XZ', -3.4, 21, circ(-SLD[0], SLD[1], 1.5))

# ---- левая карта ---------------------------------------------------------------
def plate(name, xc, half, z):
    new(name, 'XY', z, 0, slot(xc, -(half - 12), half - 12, 12))
plate('plateL', XL, 55.0, ZL)                                               # 110 [Ч]
S.chamfer(edges=[[XL, 55, 0]], distance=0.3, distance2=0.6)             # [О]
cut('plateL', 'XY', ZL - 1, 1, [                                           # окно с вырезами под C [П]
    (-29.1, -34.9, 5.5), (-14.1, -34.9, 5.5), (-14.1, -24.2, 0.6), (-5, -24.2), (-5, 24.2),
    (-14.1, 24.2, 0.6), (-14.1, 34.9, 5.5), (-29.1, 34.9, 5.5)])
for s in (1, -1):
    turn(XL, s * HOLE, [(0, 1), (5.2, 1), (5.2, -.2), (2.5, -2.9), (2.5, -7), (0, -7)], target='plateL')
    for x in (-28.1, -8.9 - 0.8):
        cut('plateL', 'XY', ZL - 1, 1, slot(x, s * 37.9 - 0.65, s * 37.9 + 0.65, 1.15))

# ---- правая карта --------------------------------------------------------------
plate('plateR', XR, 52.5, ZR)                                               # 105 [Ч]
S.chamfer(edges=[[XR, 52.5, 0]], distance=0.3, distance2=0.6)
cut('plateR', 'XY', ZR - 1, 1, [
    (5, -24.2), (11.6, -24.2), (11.6, -31.5, 0.6), (24.2, -31.5, 0.6), (24.2, -24.2), (27.9, -24.2),
    (28.9, -23.0), (28.9, 23.0), (27.9, 24.2), (24.2, 24.2), (24.2, 31.5, 0.6), (11.6, 31.5, 0.6),
    (11.6, 24.2), (5, 24.2)])
for s in (1, -1):
    # цековка открыта на торец (вырез виден на виде сбоку) и овал B
    c, r = s * 43.4, 4.7
    cut('plateR', 'XY', -4.0, 1, ('segs', [
        ('line', (XR + r, c), (XR + r, s * 56)), ('line', (XR + r, s * 56), (XR - r, s * 56)),
        ('line', (XR - r, s * 56), (XR - r, c)), ('arc', (XR - r, c), (XR, c - s * r), (XR + r, c))]))
    cut('plateR', 'XY', ZR - 1, 1, slot(XR, s * HOLE - 2.7, s * HOLE + 2.7, 2.6))
    for x in (8.9, 27.1):
        cut('plateR', 'XY', ZR - 1, 1, slot(x, s * 37.9 - 2.3, s * 37.9 + 2.3, 1.15))

# ---- корпуса -------------------------------------------------------------------
new('bodyLU', 'XY', -10.9, ZL, slot(XL, -27, 27, 12))                       # врезка 78 [Ч]
half = [(-30.5, 25.8, 2.0), (-26.4, 25.8, 1.8), (-26.4, 34.4, 4.45), (-17.4, 34.4, 4.45),
        (-17.4, 25.8, 3.0), (-6.5, 25.8, 3.5)]
new('bodyLD', 'XY', -26.0, -10.9, half + [(x, -y, r) for x, y, r in half[::-1]])   # носки под C [П]
new('bodyRU', 'XY', -12.0, ZR, slot(XR, -27, 27, 12))
new('bodyRD', 'XY', -25.5, -12.0, slot(XR, -27, 27, 12))
for b, x0, x1 in (('bodyLU', -29.1, -7.7), ('bodyLD', -29.1, -7.7), ('bodyRU', 7.7, 29.1), ('bodyRD', 7.7, 29.1)):
    cut(b, 'XY', FL, 0, rect(x0, x1, -24.4, 24.4, 1.0))
cut('bodyLU', 'XY', -9.3, 0, rect(-8.5, -5, 0.1, 16.6))                     # выход проушины звена 1
cut('bodyRU', 'XY', -9.3, 0, rect(5, 8.5, -16.6, -0.1))

# ---- левый блок регулировки: щёки, проушины C, блок E ---------------------------
TOP, BLK = -1.0, -9.4           # верх щёк [О]; верх блоков E/D — по огибающей звена [расчёт]
new('blockL', 'XY', FL, -9.4, rect(-28.8, -12.5, -0.2, 17.1))               # блок E
for s in (1, -1):
    add('blockL', 'XY', FL, ZL, sg(s, [(-28.8, 17.0), (-8.0, 17.0), (-8.0, 24.1, .8), (-28.8, 24.1, .8)]))
    add('blockL', 'XY', ZL, TOP, sg(s, [(-28.8, 17.0), (-15.1, 17.0), (-15.1, 31.6, 4.6), (-28.8, 31.6, 4.6)]))
    add('blockL', 'XY', ZL, TOP, circ(-22.1, s * 29.7, 4.9))
    add('blockL', 'XY', ZL, -2.0, sg(s, [(-15.2, 17.0), (-7.7, 17.0), (-7.7, 24.1), (-15.2, 24.1)]))
add('blockL', 'XY', FL, -1.0, rect(-28.8, -28.3, -17.05, 17.05))            # стенка-перемычка, 0,5 — мимо спинки звена [О]
add('blockL', 'XY', FL, -22.6, rect(-27.8, -25.2, -17.05, 0))               # полка у дна
cut('blockL', 'XZ', -21.1, 3.5, slot(SLD[0], -22.3, SLD[1] + .1, 1.6))  # пазы ползуна, зазор 0,1 [О]
cut('blockL', 'XZ', 16, 21, circ(-PIV[0], PIV[1], 1.8))
cut('blockL', 'XY', -10.6, 0, rect(-20.6, -15.1, -1, 2.6))                  # уступ у блока E [П]
cut('blockL', 'XY', -9.7, 0, [(-27.4, 5.3), (-26.0, 6.2), (-26.0, 5.55), (-22.2, 5.55), (-22.2, 6.2),
                             (-20.8, 5.3), (-22.2, 4.4), (-22.2, 5.05), (-26.0, 5.05), (-26.0, 4.4)])

# ---- правая сторона: блок D и блоки F -------------------------------------------
new('blockD', 'XY', FL, BLK, rect(12.5, 28.8, -16.9, 0.2))
add('blockD', 'XY', FL, -1.0, rect(28.3, 28.8, -16.9, 16.9))
add('blockD', 'XY', FL, -22.6, rect(24.7, 27.8, 0, 16.9))
cut('blockD', 'XZ', -3.5, 1, slot(-SLD[0], -22.3, SLD[1] + .1, 1.6))
cut('blockD', 'XY', -10.6, 0, rect(13.6, 19.2, -2.6, 1))
arc = lambda r, a: (20.7 + r * math.cos(math.radians(a)), -10.4 + r * math.sin(math.radians(a)))
cut('blockD', 'XY', -9.7, 0, ('segs', [                                     # дуга-указатель
    ('arc', arc(5.6, -48), arc(5.6, 0), arc(5.6, 48)), ('line', arc(5.6, 48), arc(4.9, 48)),
    ('arc', arc(4.9, 48), arc(4.9, 0), arc(4.9, -48)), ('line', arc(4.9, -48), arc(5.6, -48))]))
for n, s in ((1, 1), (2, -1)):
    b = f'blockR{n}'
    new(b, 'XY', ZR, TOP, sg(s, [(6.6, 17.0), (28.6, 17.0), (28.6, 23.0), (27.7, 24.1), (23.9, 24.1),
                                 (23.9, 31.2, .4), (11.9, 31.2, .4), (11.9, 24.1), (6.6, 24.1)]))
    add(b, 'XY', FL, ZR, sg(s, [(8.0, 17.0), (28.6, 17.0), (28.6, 24.1, .8), (8.0, 24.1, .8)]))
    add(b, 'XY', -3, -0.4, circ(XR, s * 25.6, 3.5))                         # бобышка F
cut('blockR1', 'XZ', 16, 21.1, slot(-SLD[0], -22.3, SLD[1] + .1, 1.6))
cut('blockR2', 'XZ', -21, -16, circ(PIV[0], PIV[1], 1.8))

# упорные стержни у дна карманов: полоса 3 мм на плане [П], глубина [О]; ход звеньев не задевают
new('rodL', 'XZ', -18, 1, circ(-23.4, -23.3, 1.4)); cut('blockL', 'XZ', -18, 1, circ(-23.4, -23.3, 1.4))
new('rodR', 'XZ', -1, 18, circ(23.4, -23.3, 1.4))
for b in ('blockD', 'blockR1'): cut(b, 'XZ', -1, 18, circ(23.4, -23.3, 1.4))

# ---- винты: тела вращения с шестигранным гнездом ---------------------------------
def bolt(name, x, y, top, rh, hh, rs, bottom, af, deep, hosts, cone=False):
    neck = top - hh
    prof = [(0, bottom), (rs - .4, bottom), (rs, bottom + .4), (rs, neck),
            *([] if cone else [(rh, neck)]), (rh, top - .5), (rh - .25, top), (0, top)]
    for h in hosts:
        turn(x, y, [(0, bottom), (rs, bottom), (rs, neck), *([] if cone else [(rh, neck)]), (rh, top - .5),
                    (rh, 2), (0, 2)], target=h)
    turn(x, y, prof, name=name)
    cut(name, 'XY', top - deep, top + 1, hexa(x, y, af))
for n, s in ((1, 1), (2, -1)):
    bolt(f'boltL{n}', -22.1, s * 29.7, -0.6, 4.1, 2.2, 2.5, -20, 4.0, 1.7, ['blockL', 'bodyLU', 'bodyLD'])   # C
    bolt(f'boltR{n}', XR, s * 25.6, -0.6, 2.7, 1.8, 1.75, -18, 2.0, 1.3, [f'blockR{n}', 'bodyRU', 'bodyRD'], cone=True)  # F Ø3,5 [Ч]
bolt('boltE', -22.5, 11.0, -9.2, 3.5, 2.2, 2.5, -19, 3.0, 1.7, ['blockL'])
bolt('boltD', 20.7, -10.4, -9.2, 3.5, 2.2, 2.5, -19, 3.0, 1.7, ['blockD'])

# ---- цвет, проверка, выгрузка ----------------------------------------------------
want = ('plateL plateR bodyLU bodyLD bodyRU bodyRD blockL blockD blockR1 blockR2 boltL1 boltL2 boltR1 boltR2 '
        'boltE boltD link1 link2 pin1L pin1R pin2L pin2R pinC rodL rodR').split()
for pat, col in (('plate', '#c9ccd0'), ('body', '#8d9298'), ('block', '#aeb3b8'), ('link', '#d9dbde'),
                 ('bolt', '#5c6066'), ('pin', '#6f747a'), ('rod', '#6f747a')):
    d.cmd.appearance.assign(bodies=[w for w in want if w.startswith(pat)], color=col, name=pat)
d.cmd.file.save(path=HERE + '/source.sc')
print(d.cmd.file.export_step(path=HERE + '/model.step'))
CHORD = float(sys.argv[2]) if len(sys.argv) > 2 else 0.12
print(d.cmd.file.export_obj(path=HERE + '/mesh.obj', chord=CHORD, curved_faces='chord', flat_faces='compact'))
print(d.cmd.inspect.interference())
d.close()
