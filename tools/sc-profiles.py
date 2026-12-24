#!/usr/bin/env python3
"""Сечения профилей каркаса ГКЛ и тяга с ушком в SolidCraft (gp1, 2026-12-13; облегчены в ct1, 2026-12-24). Подвесы, крабы и крепёж — tools/sc-frame-parts.py.

Размеры — ТОЛЬКО из чертежей владельца (scratchpad/gp1/src: профили-таблица.jpg, профили-сечения.jpg, подвес-прямой.webp)
и из данных программы (база знаний «10 Производители/Каркас ГКЛ/Профили — сечения, длины, масса.md»); таблица PROFILES вверху.
Ось отрезка — X (1000 мм), сечение в плоскости Y–Z: ось стенки y = 0, наружная грань стенки z = 0, полки к +Z (как у
models/src/building/profile/*, core/profile.js). Одно тело — одна часть (`Section`).
usage: python3 -I tools/sc-profiles.py <папка вывода>      [--all] → <out>/<id>/{clean.obj, source.sc, source.step}
"""
import os, re, sys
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

BEND = 0.8     # фаска гиба вдоль каждой стороны (вместо дуги R 1,0): сгиб — одна фаска или одно ребро

def outline_points(ident):
    """Правая половина осевой линии (y, z) от оси стенки до конца отгиба; толщину даёт offset_outline, поэтому внутренняя и наружная линии имеют одинаковое число точек.
    Точки — только на переломах: риф — 3 (начало, вершина, конец), волна полки — вершина впадины и середина выступа, сгиб — одно ребро (ПН — фаска). Ограничение владельца (2026-12-24):
    ПС и ПП — не больше 40 точек контура, ПН — 12–16."""
    mark, W, F, lip, t = PROFILES[ident]
    y, z0, z1 = W / 2 - t / 2, t / 2, F - t / 2
    if ident.startswith('pn'):
        return [(y - BEND, z0), (y, z0 + BEND), (y, F)]
    if ident.startswith('pp'):
        # таблица владельца, промер (60 мм = 1202 px): риф стенки у ±18,1 шириной 7,5 глубиной 0,9; отгиб — крючок до 24 от оси (просвет 48 — он же размер 48 защёлок краба), конец на 23,6
        web = PP_FULL_WEB if FULL else [(14.3, z0), (18.1, z0 + 0.9), (21.9, z0)]
        dents = [(6.7, 1.1), (13.3, 1.1), (20.2, 1.1)] if FULL else [(8.0, 1.1), (18.0, 1.1)]
        hook = [(y, z1 - 2.2), (y - 2.6, z1), (24.0 + t / 2, 23.6)]
        return web + [(y, z0)] + wave(y, dents) + hook
    # ПС: три впадины полки на 12 / 26 / 39 глубиной 1 (как прежде), отгиб 6; рифы стенки шириной 10 по краям, глубина 1,5 (74 = 10 + 54 + 10, 99 = 10 + 79 + 10);
    # ПС 50 — один риф посередине стенки: так на его чертеже-сечении («профили-сечения.jpg», ПС50*50), ширина 7,4 и глубина 1,5 — прежние
    web = [(0.0, z0 + 1.5), (3.7, z0)] if ident == 'ps-50x50' else [(W / 2 - 10, z0), (W / 2 - 5, z0 + 1.5)]
    dents = [(12, 1.0), (39, 1.0)] if LIGHT else [(12, 1.0), (26, 1.0), (39, 1.0)]
    return web + [(y, z0)] + wave(y, dents) + [(y, z1), (W / 2 - lip, z1)]

FULL = LIGHT = False      # варианты для снимков рядом: ПП со всеми рифами чертежа (3 + 3), ПС с двумя впадинами полки (32 точки)
PP_FULL_WEB = [(0.0, 0.3 + 0.9), (2.0, 0.3), (14.3, 0.3), (16.0, 1.2), (20.2, 1.2), (21.9, 0.3)]

def wave(y, dents):
    """Полка с впадинами внутрь: вершина каждой впадины и одна точка выступа посередине между соседними."""
    P = []
    for i, (z, h) in enumerate(dents):
        if i: P.append((y, (dents[i - 1][0] + z) / 2))
        P.append((y - h, z))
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

def profile_outline(ident):
    """Полный замкнутый контур (y, z) сечения: правая половина осевой линии и её зеркало, смещённые на ± половину толщины."""
    half = outline_points(ident)
    left = [(-y, z) for y, z in half[::-1] if y > 1e-9]
    W, F = PROFILES[ident][1:3]     # углы смещённых линий не выходят за габарит чертежа
    return [(max(-W / 2, min(W / 2, y)), max(0.0, min(F, z))) for y, z in offset_outline(left + half, PROFILES[ident][4])]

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

def poly_sign(P):
    return sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P)))

def obj_lines(P, name, L=1000):
    """Строки OBJ отрезка по контуру против часовой: торцы — ушами, бока — по два треугольника на ребро, без поясов вдоль хлыста."""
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
    return o

def save(d, out, ident, clean=None, outline=None, L=1000, chord=0.2):
    """Сохраняет проект и STEP. Профиль (clean — имя тела, outline — его контур): сетка строится из того же контура, что и эскиз (выгрузка SolidCraft дробит плоские грани на сотни полос),
    объём тела SolidCraft сверяется с площадью контура. Остальное — выгрузка raw.obj."""
    os.makedirs(out, exist_ok=True)
    d.cmd.file.save_as(path=f'{out}/source.sc')
    d.cmd.file.export(path=f'{out}/source.step', format='step')
    info = d.changes().splitlines()[0]
    if clean:
        vol = float(re.search(r'vol ([\d.]+)', info).group(1))
        if abs(vol / (poly_area(outline) * L) - 1) > 1e-3: raise RuntimeError(f'{ident}: объём SolidCraft {vol} и контура {poly_area(outline) * L}')
        write_obj(outline, f'{out}/clean.obj', clean, L)
    else: d.cmd.file.export_obj(path=f'{out}/raw.obj', chord=chord)
    print('  ', info)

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

ROD = dict(d=4.0, eye_h=21.0, eye_w=17.0)  # ушко-«капля» по чертежу тяги таблицы (промер: Ø4 = 54 px; наружный размер ушка 17 поперёк × 21 вдоль, конец проволоки ложится на тягу)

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

def write_obj(P, out, name, L=1000):
    """Сетка отрезка из контура без SolidCraft (варианты для снимков)."""
    P = P if poly_sign(P) > 0 else P[::-1]
    open(out, 'w').write('\n'.join(obj_lines(P, name, L)) + '\n')

if __name__ == '__main__':
    base = sys.argv[1]
    os.makedirs(base, exist_ok=True)
    for ident, (mark, W, F, lip, t) in PROFILES.items():
        out = f'{base}/{ident}'
        P = profile_outline(ident)
        print(mark, 'точек', len(P), 'масса 1 м', round(poly_area(P) * 7.85e-3, 3))
        d = sc.headless(allow_paths=[base])
        prism_yz(d, 'Section', P, 1000, False)
        save(d, out, mark, 'Section', P)
    FULL = LIGHT = True
    for ident in ('pp-60x27', 'ps-75x50'):
        os.makedirs(f'{base}/variant-{ident}', exist_ok=True)
        P = profile_outline(ident); print('вариант', ident, 'точек', len(P)); write_obj(P, f'{base}/variant-{ident}/model.obj', 'Section')
    if '--all' in sys.argv:      # ПУ и тяга ct1 не менялись: строятся по требованию
        mark, W, F, t = PU
        d = sc.headless(allow_paths=[base])
        P = pu_outline(W, t)
        prism_yz(d, 'Section', P, 1000, False)
        save(d, f'{base}/pu-31x31', mark, 'Section', P)
        for L in (50, 250, 1000):
            out = f'{base}/rod-{L}'; os.makedirs(out, exist_ok=True)
            d = rod_eye(out, L); save(d, out, f'rod {L}', chord=0.05)
