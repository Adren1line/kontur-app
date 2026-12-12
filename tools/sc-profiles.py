#!/usr/bin/env python3
"""Профили каркаса ГКЛ и прямой подвес в SolidCraft (задание gp1, 2026-12-13).

Размеры — ТОЛЬКО из чертежей владельца (scratchpad/gp1/src: профили-таблица.jpg, профили-сечения.jpg, подвес-прямой.webp)
и из данных программы (база знаний «10 Производители/Каркас ГКЛ/Профили — сечения, длины, масса.md»); таблица PROFILES вверху.
Ось отрезка — X (1000 мм), сечение в плоскости Y–Z: ось стенки y = 0, наружная грань стенки z = 0, полки к +Z (как у
models/src/building/profile/*, core/profile.js). Одно тело — одна часть (`Section`).
usage: python3 -I tools/sc-profiles.py <папка вывода>      → <out>/<id>/{model.obj, source.sc, source.step}
"""
import os, sys
import solidcraft as sc

# id: (марка, стенка W, полка F, отгиб lip (внутрь, 0 — нет), толщина t, источник чисел)
T06 = 0.6  # мм: названия Knauf «…х0,6» (база знаний); сверка по массе 1 м: ПН 50/40 (51+80)*0,6*7,85 = 0,617 кг/м, чертёж 0,61
PROFILES = {
    'pn-50x40':  ('ПН 50/40', 51, 40, 0, T06),   # чертёж: полка 40, стенка 51
    'pn-65x40':  ('ПН 65/40', 65, 40, 0, T06),   # стенка 65 (ПН 75 → 75, ПН 100 → 100); указание владельца 2026-12-13
    'pn-75x40':  ('ПН 75/40', 75, 40, 0, T06),
    'pn-100x40': ('ПН 100/40', 100, 40, 0, T06),
    'ps-50x50':  ('ПС 50/50', 50, 50, 6, T06),   # отгиб 6 — по модели владельца (Knauf №5), не чертёж
    'ps-65x50':  ('ПС 65/50', 64, 50, 6, T06),   # стенка 64 (65 − 1 по ПС 75 → 74, ПС 100 → 99; ровная часть 44 = 64 − 20), отгиб 6 — по соседним маркам; указание владельца 2026-12-13
    'ps-75x50':  ('ПС 75/50', 74, 50, 6, T06),   # чертёж: 74 габарит (54 ровная часть между рифами)
    'ps-100x50': ('ПС 100/50', 99, 50, 6, T06),  # чертёж: 99 габарит (79 ровная часть)
    'pp-60x27':  ('ПП 60/27', 60, 27, 7, T06),   # отгиб 7 — по модели владельца (ПП Knauf 27x60x3000)
    'pn-28x27':  ('ПН 28/27', 28, 27, 0, T06),   # ППН 27×28 чертежа
}
PU = ('ПУ 31/31', 31, 31, 0.32)  # угловой 31×31; толщина 0,32 подобрана по массе 0,2 кг/м таблицы для сечения с валиком (площадь 25,5 мм²)

import math

# Форма сечения (всё — по чертежам владельца «профили-таблица.jpg» / «профили-сечения.jpg»; числа с пометкой «оценка» — промер картинки или допущение, не размер):
#   rc — радиус гиба по осевой линии (оценка 1,0);  webs — продольные канавки стенки: (центр y, ширина, глубина внутрь) — ПС 75/100: рифы шириной 10 по краям стенки
#   (стенка 74 = 10 + 54 + 10, 99 = 10 + 79 + 10 — чертёж), глубина 1,5 — оценка;  beads — по высоте полки: 3 небольших «зуба» внутрь у ПС (чертёж-сечение, высоты оценка по рисунку);
#   lip — 'flat' (отгиб-полка внутрь, ПС: закатанный «[» на чертеже-таблице) или 'curl' (завиток ПП: «?»-крюк на чертеже), длина отгиба lip_len.
RC = 1.0
GROOVE_D = 1.5

def _sin2(y0, w, h, n=8):
    return [(y0 + w * i / n, h * math.sin(math.pi * i / n) ** 2) for i in range(n + 1)]

def centerline_half(a, F, t, lip, lip_len, webs, beads, curl=False):
    """Правая половина осевой линии сечения: от центра стенки (y = 0) вверх по правой полке до конца отгиба. a — половина габаритной ширины стенки (по наружным граням),
    z — от наружной грани стенки. Возвращает точки (y, z)."""
    P = []
    yf = a - t / 2                 # ось полки
    zw = t / 2                     # ось стенки
    # стенка с канавками (канавка — вдавленная внутрь, т. е. в +z, «синусквадрат»)
    web = [(0.0, zw)]
    for (yc, w, h) in sorted(webs):
        if yc - w / 2 > 0 or yc > 0:
            for yy, hh in _sin2(yc - w / 2, w, h): web.append((yy, zw + hh))
    # вставка вдоль стенки до закругления
    P += [pt for pt in web if pt[0] <= yf - RC]
    if not P or P[-1][0] < yf - RC - 1e-9: P.append((yf - RC, zw))
    # гиб стенка → полка: дуга −90° → 0°
    for i in range(1, 7):
        g = math.radians(-90 + 90 * i / 6)
        P.append((yf - RC + RC * math.cos(g), zw + RC + RC * math.sin(g)))
    # полка вверх с «зубьями» внутрь (beads — высоты z), до начала верхнего гиба
    ztop = F - t / 2
    zend = ztop - (3.0 if curl else RC)
    for zb in sorted(beads):
        for dz, dy in _sin2(0, 6.0, 1.0):          # зуб: ширина 6 по высоте, глубина 1 внутрь (оценка)
            P.append((yf - dy, zb - 3.0 + dz))
    if curl:       # завиток ПП: полуокружность радиуса 3 внутрь и вниз, потом ещё 2 вниз
        rcurl = 3.0
        P.append((yf, zend))
        for i in range(1, 13):
            g = math.radians(180 * i / 12)
            P.append((yf - rcurl + rcurl * math.cos(g), zend + rcurl * math.sin(g)))
        P.append((yf - 2 * rcurl, zend - 2.0))
    elif lip:      # отгиб-полка внутрь: гиб 90° радиуса RC, затем горизонтально до lip_len от наружной грани
        P.append((yf, zend))
        for i in range(1, 7):
            g = math.radians(90 * i / 6)
            P.append((yf - RC + RC * math.cos(g), zend + RC * math.sin(g)))
        P.append((a - lip_len, ztop))
    else:
        P.append((yf, F))
    return P

def offset_outline(path, t):
    """Контур тонкой стенки толщиной t по осевой линии path (ломаная): смещение на ±t/2 с угловым (miter) сопряжением, торцы — срезом."""
    n = len(path)
    def norm(i, j):
        dx, dy = path[j][0] - path[i][0], path[j][1] - path[i][1]; L = math.hypot(dx, dy)
        return (-dy / L, dx / L)
    left, right = [], []
    for i in range(n):
        if i == 0: nx = norm(0, 1)
        elif i == n - 1: nx = norm(n - 2, n - 1)
        else:
            n1, n2 = norm(i - 1, i), norm(i, i + 1)
            bx, by = n1[0] + n2[0], n1[1] + n2[1]; bl = math.hypot(bx, by)
            k = 1 / max(bl / 2, 0.3) * 0.5 * 2 / 2   # miter: длина смещения t/2 / cos(θ/2)
            bx, by = bx / bl, by / bl
            c = max((bx * n1[0] + by * n1[1]), 0.3)
            nx = (bx / c, by / c)
        left.append((path[i][0] + nx[0] * t / 2, path[i][1] + nx[1] * t / 2))
        right.append((path[i][0] - nx[0] * t / 2, path[i][1] - nx[1] * t / 2))
    return left + right[::-1]

def profile_outline(W, F, t, lip=0, curl=False, webs=(), beads=()):
    """Полный замкнутый контур (y, z) сечения C-профиля: стенка W (по наружным граням), полки F, отгибы lip/завиток curl, канавки webs (по правой половине, зеркально), зубья beads."""
    a = W / 2
    half = centerline_half(a, F, t, lip, lip, [w for w in webs if w[0] > 0], beads, curl)
    right = half
    left = [(-y, z) for (y, z) in half[1:]][::-1]
    path = left + right
    return offset_outline(path, t)

def poly_area(P):
    return abs(sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P)))) / 2

def pu_outline(L=31.0, t=0.4):
    """ПУ 31/31 по сечению таблицы: горизонтальная полка 31, закатанный валик (петля R 3,8) в углу, вторая полка 31 под углом ≈ 65° к первой (промер рисунка: 190 × 400 px)."""
    pts = [(-L, 0.0), (0.0, 0.0)]
    cx, cy, R = 3.4, 0.7, 3.8   # центр петли (промер: 3,4 / 0,7 от конца полки)
    for i in range(1, 19):
        g = math.radians(180 + 270 * i / 18)
        pts.append((cx + R * math.cos(g), cy + R * math.sin(g)))
    ex, ey = pts[-1]
    dx, dy = -190 / 443.0, 400 / 443.0
    pts.append((ex + dx * L, ey + dy * L))
    return offset_outline(pts, t)

def box(d, name, x, y, z, L, W, H, join):
    d.cmd.solid.box(length=L, width=W, height=H, corner=[x, y, z], body_name=name, operation='join' if join else 'new')

def section_area(W, F, lip, t):
    return W * t + 2 * (F - t) * t + (2 * (lip - t) * t if lip else 0)

def section(d, W, F, lip, t, L=1000):
    n = 'Section'
    box(d, n, 0, -W / 2, 0, L, W, t, False)                       # стенка
    box(d, n, 0, -W / 2, 0, L, t, F, True)                        # полки
    box(d, n, 0, W / 2 - t, 0, L, t, F, True)
    if lip:                                                       # отгибы внутрь
        box(d, n, 0, -W / 2 + t, F - t, L, lip - t, t, True)
        box(d, n, 0, W / 2 - lip, F - t, L, lip - t, t, True)


def clean_obj(raw, out, name, vol, L=1000):
    """Минимальная сетка отрезка: SolidCraft разбивает плоские грани сеткой (29 778 треугольников на ПН), а программе нужен только контур торца.
    Берётся контур торца x = 0 из выгрузки SolidCraft (рёбра, входящие в один треугольник; соосные точки сливаются), торцы — по ушам, бока — по два треугольника."""
    V = []; F = []
    for l in open(raw):
        if l.startswith('v '): V.append(tuple(round(float(x), 4) for x in l.split()[1:4]))
        elif l.startswith('f '): F.append([int(x.split('/')[0]) - 1 for x in l.split()[1:]])
    key = {}  # одинаковые точки — одна вершина (у выгрузки они бывают дублями)
    for i, v in enumerate(V): key.setdefault(v, i)
    F = [[key[V[i]] for i in t] for t in F]
    x0 = min(v[0] for v in V)
    cap = [t for t in F if all(V[i][0] == x0 for i in t)]
    cnt = {}
    for t in cap:
        for a, b in zip(t, t[1:] + t[:1]):
            k = (min(a, b), max(a, b)); cnt[k] = cnt.get(k, 0) + 1
    nxt = {}
    for t in cap:  # ориентированные рёбра, у которых нет парного
        for a, b in zip(t, t[1:] + t[:1]):
            if cnt[(min(a, b), max(a, b))] == 1: nxt[a] = b
    start = next(iter(nxt)); loop = [start]; c = nxt[start]
    while c != start: loop.append(c); c = nxt[c]
    P = [(V[i][1], V[i][2]) for i in loop]
    changed = True
    while changed:  # убрать точки на прямых
        changed = False
        for i in range(len(P)):
            a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]
            if abs((b[0]-a[0])*(c[1]-b[1]) - (b[1]-a[1])*(c[0]-b[0])) < 1e-9:
                P.pop(i); changed = True; break
    area = sum(P[i][0]*P[(i+1) % len(P)][1] - P[(i+1) % len(P)][0]*P[i][1] for i in range(len(P)))
    if abs(abs(area) / 2 * L - vol) > max(1, 1e-4 * vol): raise RuntimeError(f'площадь контура {abs(area)/2} не совпадает с объёмом SolidCraft {vol/L}')
    if area < 0: P.reverse()  # против часовой в плоскости (y, z)
    idx = list(range(len(P))); tris = []
    def cross(o, a, b): return (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0])
    def inside(p, a, b, c): return cross(a, b, p) >= -1e-9 and cross(b, c, p) >= -1e-9 and cross(c, a, p) >= -1e-9
    while len(idx) > 3:
        for k in range(len(idx)):
            i, j, m = idx[k-1], idx[k], idx[(k+1) % len(idx)]
            if cross(P[i], P[j], P[m]) <= 1e-9: continue
            if any(inside(P[q], P[i], P[j], P[m]) for q in idx if q not in (i, j, m)): continue
            tris.append((i, j, m)); idx.pop(k); break
        else: raise RuntimeError('ear clipping failed')
    tris.append(tuple(idx))
    n = len(P)
    o = ['# контур торца из SolidCraft, минимальная сетка (tools/sc-profiles.py clean_obj)', 'o ' + name]
    for x in (0, L):
        for y, z in P: o.append(f'v {x} {y} {z}')
    o.append('usemtl ' + name)
    for a, b, c in tris:
        o.append(f'f {a+1} {b+1} {c+1}')                       # торец x = 0 (нормаль −X)
        o.append(f'f {n+a+1} {n+c+1} {n+b+1}')                 # торец x = L (нормаль +X)
    for i in range(n):
        j = (i + 1) % n
        o.append(f'f {i+1} {n+j+1} {j+1}'); o.append(f'f {i+1} {n+i+1} {n+j+1}')
    open(out, 'w').write('\n'.join(o) + '\n')
    return len(P), len(tris)

def save(d, out, ident, clean=None, vol=0, chord=0.2):
    os.makedirs(out, exist_ok=True)
    d.cmd.file.save_as(path=f'{out}/source.sc')
    d.cmd.file.export(path=f'{out}/source.step', format='step')
    d.cmd.file.export_obj(path=f'{out}/raw.obj', chord=chord)
    if clean:
        print('  контур', clean_obj(f'{out}/raw.obj', f'{out}/clean.obj', clean, vol))
    print(ident, d.changes().splitlines()[0])

# Перфорация Ø4 ×40 прямого подвеса (промер чертежа подвес-прямой.webp: 300 мм = 345 px): по 2 ряда × 10 на каждой лапке, шахматно; шаг 9,75,
# ближайшее к центру отверстие верхнего ряда на 57,75 от центра развёртки, нижнего ряда — на 53,5; ряды y = ±6,5 (8,3 от кромки). Зубцы кромок — на тех же x, что отверстия ряда у кромки.
HOLE_P = 9.75
ROW_A = (6.5, 57.75)     # (y ряда, x первого отверстия от центра развёртки), верхний ряд
ROW_B = (-6.5, 53.5)     # нижний ряд
FOLD = 30                # линии гиба — по открытой стороне C-прорезей, размер 60 чертежа (замечание владельца 2026-12-13)
LEG = 120                # (300 − 60) / 2

def hanger(out, folded=True):
    """Прямой подвес по чертежу подвес-прямой.webp: развёртка 300×30, гибы на ±30 (по разрыву C-прорезей, размер 60), основание 60 с пазом и Ø6 на ±23, лапки по 120 вниз/вверх (по +Z),
    язычки C-прорезей с Ø6 на ±39 при гибе остаются в плоскости основания и торчат наружу над лапками («ушки»). Размеры 100, 78, 46, 60, 92, Ø6 ×4, Ø4 ×40 — чертёж; прочее — промер (см. комментарии)."""
    t = 1.0  # по модели владельца «Knauf №2» (на чертеже нет), уточнить
    d = sc.headless(allow_paths=[out])
    if not folded:
        box(d, 'Hanger', -150, -15, 0, 300, 30, t, False)
    else:
        box(d, 'Hanger', -FOLD, -15, 0, 2 * FOLD, 30, t, False)                     # основание 60
        box(d, 'Hanger', FOLD - t, -15, 0, t, 30, LEG, True)                         # лапки 120
        box(d, 'Hanger', -FOLD, -15, 0, t, 30, LEG, True)
    def hole(x, y, dia):
        d.cmd.solid.cylinder(diameter=dia, height=t + 2, base=[x, y, -1], axis='Z', operation='cut')
    # окно лапки под язычок: 3 стороны C-прорези и язычок отделены от лапки (в сложенном виде язычок торчит наружу в плоскости основания)
    if folded:
        for s_ in (-1, 1):
            xs0 = FOLD - t - 1 if s_ > 0 else -FOLD - 1
            d.cmd.solid.box(length=t + 2, width=17, height=16 - t, corner=[xs0, -8.5, t], operation='cut', body_name='Hanger')
    # центральная часть: Ø6 на ±23 (размер 46), овальный паз ≈ 24 × 4 (промер)
    for x in (-23, 23): hole(x, 0, 6)
    d.cmd.solid.box(length=24, width=4, height=t + 2, corner=[-12, -2, -1], operation='cut')
    sl = 1.5
    for s_ in (-1, 1):
        a_, b_ = sorted((s_ * 30, s_ * 46))
        if not folded:   # развёртка: C-прорезь 16 × 17 (размеры 60 / 92), язычок с Ø6 на ±39, перемычка со стороны центра
            d.cmd.solid.box(length=b_ - a_, width=17, height=t + 2, corner=[a_, -8.5, -1], operation='cut')
            d.cmd.solid.box(length=b_ - a_ - 2 * sl, width=17 - 2 * sl, height=t, corner=[a_ + sl, -8.5 + sl, 0], operation='join', body_name='Hanger')
            d.cmd.solid.box(length=sl + 0.2, width=6, height=t, corner=[(a_ if s_ > 0 else b_ - sl - 0.1), -3, 0], operation='join', body_name='Hanger')
            hole(s_ * 39, 0, 6)
        else:            # ушко: перемычка у основания (x от 29 до 31,5) и язычок 13 × 14 до x = 44,5; Ø6 на ±39
            x0 = 29 if s_ > 0 else -31.5
            d.cmd.solid.box(length=2.5, width=6, height=t, corner=[x0, -3, 0], operation='join', body_name='Hanger')
            xa = 30 + sl if s_ > 0 else -(30 + sl + 13)
            d.cmd.solid.box(length=13, width=14, height=t, corner=[xa, -7, 0], operation='join', body_name='Hanger')
            hole(s_ * 39, 0, 6)
    # перфорация Ø4 ×40 и зубцы кромок
    for side in (-1, 1):
        for (yr, x1) in (ROW_A, ROW_B):
            for i in range(10):
                xb = x1 + HOLE_P * i                      # от центра развёртки
                if folded:
                    z = xb - FOLD                          # по высоте лапки
                    xs = side * FOLD
                    xc = (xs - t - 1) if side > 0 else (xs - 1)
                    d.cmd.solid.cylinder(diameter=4, height=t + 2, base=[xc, yr, z], axis='X', operation='cut')
                    d.cmd.solid.cylinder(diameter=5, height=t + 2, base=[xc, 15 * (1 if yr > 0 else -1), z], axis='X', operation='cut')
                else:
                    x = side * xb
                    d.cmd.solid.cylinder(diameter=4, height=t + 2, base=[x, yr, -1], axis='Z', operation='cut')
                    d.cmd.solid.cylinder(diameter=5, height=t + 2, base=[x, 15 * (1 if yr > 0 else -1), -1], axis='Z', operation='cut')
    return d


import math

def arc_pts(cx, cy, r, a0, a1, n):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

def poly_xy(d, name, pts, h, join):
    """многоугольник в плоскости X–Y (точки (x, y)), выдавлен по +Z на h"""
    pts = dedupe(pts)
    d.cmd.sketch.create(plane='XY')
    d.cmd.sketch.line(points=[list(p) for p in pts] + [list(pts[0])])
    d.cmd.solid.extrude(distance=h, body_name=name, operation='join' if join else 'new')

def dedupe(pts):
    out = []
    for p in pts:
        if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > 1e-6: out.append(p)
    if math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) < 1e-6: out.pop()
    return out

def prism_yz(d, name, pts, dist, join):
    pts = dedupe(pts)
    d.cmd.sketch.create(plane='YZ')
    d.cmd.sketch.line(points=[list(p) for p in pts] + [list(pts[0])])
    d.cmd.solid.extrude(distance=dist, body_name=name, operation='join' if join else 'new')

def prism_xz(d, name, pts, y0, dist, join):
    """многоугольник в плоскости X–Z (точки (x, z)), выдавлен по +Y от y0"""
    pts = dedupe(pts)
    d.cmd.sketch.create(plane='XZ')
    d.cmd.sketch.line(points=[[x, -z] for x, z in pts] + [[pts[0][0], -pts[0][1]]])
    d.cmd.solid.extrude(distance=dist, body_name=name, operation='join' if join else 'new')

def crab(out):
    """Соединитель одноуровневый «краб» ПП 60×27 по чертежу краб-чертёж.png (ООО «Металлист») и фото краб-фото.jpg, толщина 0,8 (чертёж).
    ЧИСЛА ЧЕРТЕЖА: габарит 148×148, центральный квадрат 77, Ø8 в центре, Ø6 ×4 на осях в ±57,5, 4 ребра жёсткости (выштамповки по диагонали 45°, длина 51, ширина 8),
    8 плоских ушек с 2 отв. Ø4,5 (16 отв.), 8 загнутых лапок шириной 10 с R5 внизу (размеры «10, 8 мест», «R5 8 мест»), высота лапки после гиба 14,
    крючки 8 шт. (деталь А на виде сбоку, 14).
    ПРОМЕР ЧЕРТЕЖА (пиксели → мм по габариту 148): ширина рукава 55, центры ушек (57,5), лапок (46) и крючков (67) вдоль рукава, центры рёбер (±26; ±26).
    ОЦЕНКА ПО ФОТО (не размеры): выштамповка 0,8 над листом, подгиб крючка 3, лапка стоит на ±30
    (наружная грань полки ПП 60/27), крючок — на краю рукава (±27,5)."""
    t = 0.8
    d = sc.headless(allow_paths=[out])
    a = 55 / 2; s = 74.0; c = 38.5
    cross = [(-a, -s), (a, -s), (a, -c), (c, -c), (c, -a), (s, -a), (s, a), (c, a), (c, c), (a, c), (a, s), (-a, s), (-a, c), (-c, c), (-c, a), (-s, a), (-s, -a), (-c, -a), (-c, -c), (-a, -c)]
    poly_xy(d, 'Crab', cross, t, False)
    # ребра жёсткости: «стадион» 51 × 8, касательный к ромбу
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = sx * 26, sy * 26
            r = math.radians(-45 if sx * sy > 0 else 45)
            half = 51 / 2 - 4
            pts = arc_pts(half, 0, 4, -90, 90, 12) + arc_pts(-half, 0, 4, 90, 270, 12)
            pts = [(cx + x * math.cos(r) - y * math.sin(r), cy + x * math.sin(r) + y * math.cos(r)) for x, y in pts]
            poly_xy(d, 'Crab', pts, t + 0.8, True)
    d.cmd.solid.cylinder(diameter=8, height=t + 4, base=[0, 0, -1], axis='Z', operation='cut')
    for (x, y) in ((-57.5, 0), (57.5, 0), (0, -57.5), (0, 57.5)):
        d.cmd.solid.cylinder(diameter=6, height=t + 4, base=[x, y, -1], axis='Z', operation='cut')
    # 8 плоских ушек с двумя отв. Ø4,5 (шаг 11,5): ширина 10, R5 на конце, вылет до 45,3 от оси (промер чертежа), центры вдоль рукава ±57,5 (размер 115)
    for sa in (-1, 1):
        for sb in (-1, 1):
            u = sa * 57.5
            e = arc_pts(40.3, u, 5, -90, 90, 12)
            poly_xy(d, 'Crab', [(sb * x, y) for x, y in [(24, u - 5)] + e + [(24, u + 5)]], t, True)
            poly_xy(d, 'Crab', [(y, sb * x) for x, y in [(24, u - 5)] + e + [(24, u + 5)]], t, True)
            for x in (28.75, 40.25):
                d.cmd.solid.cylinder(diameter=4.5, height=t + 4, base=[sb * x, u, -1], axis='Z', operation='cut', body_name='Crab')
                d.cmd.solid.cylinder(diameter=4.5, height=t + 4, base=[u, sb * x, -1], axis='Z', operation='cut', body_name='Crab')
    H, w, R = 14.0, 10.0, 5.0
    lug = lambda u: [(u - w / 2, t), (u + w / 2, t), (u + w / 2, -H + R)] + [(u + w / 2 - R + R * math.cos(math.radians(g)), -H + R + R * math.sin(math.radians(g))) for g in range(0, -91, -15)][1:] + \
          [(u - w / 2 + R + R * math.cos(math.radians(g)), -H + R + R * math.sin(math.radians(g))) for g in range(-90, -181, -15)] + [(u - w / 2, -H + R)]
    hook = lambda x0, sg, u: None
    names = []
    n = 0
    for sa in (-1, 1):
        for sb in (-1, 1):
            u = sa * 46
            # рукав вдоль Y: лапка в плоскости x = ±30; мостик от края рукава (27,5) к лапке
            nm = f'L{n}'; n += 1
            prism_yz(d, nm, lug(u), t, False)
            xs = 30 if sb > 0 else -30 - t
            d.cmd.solid.move(bodies=[nm], translate=[xs, 0, 0])
            d.cmd.solid.box(length=30 + t - 27.5 + 0.0, width=w, height=t, corner=[27.5 if sb > 0 else -30 - t, u - w / 2, 0], operation='join', body_name='Crab')
            names.append(nm)
            # рукав вдоль X: лапка в плоскости y = ±30
            nm = f'L{n}'; n += 1
            prism_xz(d, nm, lug(u), 0, t, False)
            ys = 30 if sb > 0 else -30 - t
            d.cmd.solid.move(bodies=[nm], translate=[0, ys, 0])
            d.cmd.solid.box(length=w, width=30 + t - 27.5, height=t, corner=[u - w / 2, 27.5 if sb > 0 else -30 - t, 0], operation='join', body_name='Crab')
            names.append(nm)
    # крючки (деталь А): тонкая стенка на краю рукава (±27,5), высота 14, носок 3 внутрь; по 4 на каждый рукав (8 шт.), центры вдоль рукава ±67
    for sa in (-1, 1):
        for sb in (-1, 1):
            u = sa * 67
            pts = [(sb * (27.5 - t), t), (sb * 27.5, t), (sb * 27.5, -H), (sb * (27.5 - t - 3), -H), (sb * (27.5 - t - 3), -H + t), (sb * (27.5 - t), -H + t)]
            nm = f'L{n}'; n += 1
            prism_xz(d, nm, pts, 0, w, False)
            d.cmd.solid.move(bodies=[nm], translate=[0, u - w / 2, 0])
            names.append(nm)
            nm = f'L{n}'; n += 1
            prism_yz(d, nm, pts, w, False)
            d.cmd.solid.move(bodies=[nm], translate=[u - w / 2, 0, 0])
            names.append(nm)
    for nm in names:   # часть тел уже слилась с плитой при соединении мостиков — объединяем оставшиеся
        try:
            d.cmd.solid.combine(target='Crab', tools=[nm], operation='join', body_name='Crab')
        except Exception:
            pass
    return d

# Подвес с зажимом для ПП 60×27 и тяга с ушком (таблица ТУ 25.11.23-003-19209435-2017, подвес-с-зажимом-таблица.png / -вид.png).
# ИСТОЧНИК ЧИСЕЛ: по таблице — 98×60, толщина пластины 0,9, пружинного зажима 0,6, тяга Ø4, длина 250–1000. ВСЁ ОСТАЛЬНОЕ ВЫЧИСЛЕНО по схеме (вид сверху и сбоку,
# масштаб по габариту 98 мм = 123 px на схеме) — РАЗРЕШЕНИЕ ВЛАДЕЛЬЦА 2026-12-13 на вычисление недостающих размеров по габаритам и схеме.
CL = dict(L=98, W=60, t=0.9, tc=0.6)   # таблица: 98×60, толщина 0,9 / 0,6; ОСТАЛЬНОЕ — промер схем «вид сверху» и «вид сбоку» таблицы (пиксели → мм по габариту 98 × 60), см. clamp_hanger
ROD = dict(d=4.0, eye_h=21.0, eye_w=17.0)  # ушко-«капля» по чертежу тяги таблицы (промер: проволока Ø4 = 54 px → 13,5 px/мм; наружный размер ушка 17 поперёк × 21 вдоль, конец проволоки ложится на тягу)

def clamp_hanger(out):
    """Подвес с зажимом для ПП 60×27 по таблице (подвес-с-зажимом-таблица.png, вид сверху и сбоку) и виду владельца (подвес-с-зажимом-вид.png).
    ИЗ ТАБЛИЦЫ: габарит 98×60, толщина пластины 0,9, пружинной части 0,6. ПРОМЕР СХЕМЫ (пиксели → мм, масштаб по 98 и 60; разрешение владельца 2026-12-13 — вычислять недостающее):
    головка 60 шириной на последних 18 мм с дугой до ширины 26 на торце (x = 98), ступенька к корпусу шириной 31 на 28…34 мм от торца, пазы-прорези по бокам (±12, шириной 3),
    язык шириной 16 со скруглённым концом (R8), отверстие под тягу Ø6,7 на 32 от конца языка (z = 66), 2 овала и 2 малых отверстия на оси, 2 пружинных крыла «V» (вид сбоку),
    крюк на торце головки: вынос 11, возврат 33, ширина 26 (торец). Зубчатые кромки (фото) не смоделированы.
    Ось модели: пластина в плоскости Y–Z (ось тяги — Z вверх от торца головки z = 0), центр y = yc = 30, крюк в −X."""
    c = CL; t = c['t']; yc = 30
    d = sc.headless(allow_paths=[out])
    arc = [(13 + 17 * math.sin(math.radians(g)), 20 - 20 * math.cos(math.radians(g))) for g in range(0, 91, 10)]   # торец → ширина 30
    half = arc + [(30, 20.3), (25, 20.3), (25, 22.8), (30, 22.8), (30, 28), (24, 29.5), (19, 31), (15.7, 34), (15.7, 69)] + \
           [(11.7 + 4 * math.cos(math.radians(g)), 69 + 4 * math.sin(math.radians(g))) for g in range(0, 91, 15)][:] + [(8, 73), (8, 90)] + \
           [(8 * math.cos(math.radians(g)), 90 + 8 * math.sin(math.radians(g))) for g in range(0, 91, 15)][1:-1]
    left = [(-y, z) for y, z in reversed(half)]
    pts = [(yc + y, z) for y, z in half] + [(yc, 98)] + [(yc + y, z) for y, z in left]
    prism_yz(d, 'Clamp', pts, t, False)
    for sgn in (-1, 1):   # боковые прорези корпуса (по схеме сверху: две длинные, 3 шириной)
        d.cmd.solid.box(length=t + 2, width=3, height=48, corner=[-1, yc + sgn * 12 - 1.5, 20], operation='cut', body_name='Clamp')
    d.cmd.solid.cylinder(diameter=6.7, height=t + 2, base=[-1, yc, 66.0], axis='X', operation='cut', body_name='Clamp')       # под тягу
    for z in (75.0, 57.3):
        d.cmd.solid.cylinder(diameter=2, height=t + 2, base=[-1, yc, z], axis='X', operation='cut', body_name='Clamp')
    for z in (88.0, 44.0):                                      # овалы
        d.cmd.solid.box(length=t + 2, width=3, height=5, corner=[-1, yc - 1.5, z - 2.5], operation='cut', body_name='Clamp')
    # крюк на торце (ширина 26): вынос 11 в −X, возврат 33 вверх
    d.cmd.solid.box(length=11 + t, width=26, height=t, corner=[-11, yc - 13, 0], operation='join', body_name='Clamp')
    d.cmd.solid.box(length=t, width=26, height=33, corner=[-11, yc - 13, 0], operation='join', body_name='Clamp')
    # пружинные крылья 0,6 «V» (вид сбоку): верхнее — от конца языка вверх-наружу, нижнее — от середины к головке
    for k, (zf, zt, rise, wd) in enumerate(((96.0, 117.6, 22.5, 16), (62.7, 40.2, 21.0, 16))):
        nm = 'Spring' if k == 0 else 'Spring2'
        prism_xz(d, nm, [(t, zf), (t + rise, zt), (t + rise + c['tc'], zt), (t + c['tc'], zf)], 0, wd, False)
        d.cmd.solid.move(bodies=[nm], translate=[0, yc - wd / 2, 0])
    return d

def rod_eye(out, length):
    """Тяга Ø4 длиной length с ушком-«каплей» (проволока, загнутая петлёй и прижатая концом к тяге — чертёж таблицы). Ось тяги — Z (низ z = 0), ушко в плоскости X–Z выше z = length,
    ось тяги на x = 0, y = 30. Путь: прямой участок → касательная → дуга R 6,5 (по оси проволоки) → касательная → конец у тяги; тело — труба Ø4 по этому пути (solid.pipe)."""
    d = sc.headless(allow_paths=[out])
    r = ROD['d'] / 2; yc = 30
    Rc = (ROD['eye_w'] - ROD['d']) / 2                 # радиус дуги по оси проволоки (6,5)
    cu = r + Rc                                       # центр дуги от наружной точки ушка (8,5)
    P1 = (ROD['eye_h'], 0.0)                          # где проволока отходит от оси тяги (u — от наружной точки ушка вдоль оси)
    E = (ROD['eye_h'] - 1.4, 4.2)                     # конец проволоки (промер чертежа: 19,6 / 4,2)
    def tangent(P, sign):
        dx, dy = P[0] - cu, P[1]; dd = math.hypot(dx, dy)
        return math.atan2(dy, dx) + sign * math.acos(Rc / dd)
    f1 = tangent(P1, -1)       # нижняя касательная (v < 0)
    f2 = tangent(E, +1)        # верхняя
    n = 40
    arc = []
    start, end = f1, f2 - 2 * math.pi                   # идём по часовой стрелке через самую левую точку
    for i in range(n + 1):
        g = start + (end - start) * i / n
        arc.append((cu + Rc * math.cos(g), Rc * math.sin(g)))
    path = [(ROD['eye_h'] + length, 0.0), P1] + arc + [E]
    zt = length + ROD['eye_h']                       # z вершины ушка; z = zt − u
    s_ = d.cmd.sketch.create(plane='XZ')
    pts = [[v, -(zt - u)] for (u, v) in path]       # эскиз XZ: (x, −z)
    ids = d.cmd.sketch.line(points=pts)['curves']
    d.cmd.solid.pipe(path_sketch=s_['name'], path=ids, diameter=ROD['d'], body_name='Rod')
    d.cmd.solid.move(bodies=['Rod'], translate=[0, yc, 0])
    return d

if __name__ == '__main__':
    base = sys.argv[1]
    os.makedirs(base, exist_ok=True)
    SHAPE = {   # ident: (curl, канавки стенки (центр y, ширина, глубина), зубья полки (высоты z))
        'ps-50x50': (False, [(13, 7.4, 1.5)], (12, 26, 39)), 'ps-65x50': (False, [(27, 10, GROOVE_D)], (12, 26, 39)),
        'ps-75x50': (False, [(32, 10, GROOVE_D)], (12, 26, 39)), 'ps-100x50': (False, [(44.5, 10, GROOVE_D)], (12, 26, 39)),
        'pp-60x27': (True, [(19, 5.6, 1.0)], (13.5,)),
    }
    for ident, (mark, W, F, lip, t) in PROFILES.items():
        out = f'{base}/{ident}'
        d = sc.headless(allow_paths=[base])
        curl, webs, beads = SHAPE.get(ident, (False, [], ()))
        P = profile_outline(W, F, t, 0 if curl else lip, curl, webs, beads)
        prism_yz(d, 'Section', P, 1000, False)
        save(d, out, mark, 'Section', poly_area(P) * 1000)
    mark, W, F, t = PU
    d = sc.headless(allow_paths=[base])
    P = pu_outline(W, t)
    prism_yz(d, 'Section', P, 1000, False)
    save(d, f'{base}/pu-31x31', mark, 'Section', poly_area(P) * 1000)
    for name, fo in (('hanger-u', True), ('hanger-blank', False)):
        out = f'{base}/{name}'
        os.makedirs(out, exist_ok=True)
        d = hanger(out, fo)
        save(d, out, name, chord=0.05)
    out = f'{base}/crab-pp'
    os.makedirs(out, exist_ok=True)
    d = crab(out)
    save(d, out, 'crab', chord=0.05)
    # подвес с зажимом, тяга с ушком (модель — ушко + пробный отрезок 50 мм, дальше программа тянет трубку; STEP — тяги 250 и 1000 целиком)
    out = f'{base}/clamp-hanger'; os.makedirs(out, exist_ok=True)
    d = clamp_hanger(out); save(d, out, 'clamp', chord=0.05)
    for L in (50, 250, 1000):
        out = f'{base}/rod-{L}'; os.makedirs(out, exist_ok=True)
        d = rod_eye(out, L); save(d, out, f'rod {L}', chord=0.05)
