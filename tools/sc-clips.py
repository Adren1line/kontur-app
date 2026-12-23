#!/usr/bin/env python3
"""Крепления гофры и труб (cl1, 2026-12-24): клипса гофры Ø16–32, опоры PP-R одинарные и двойные, гребёнка PEX, гребёнки TM и MPL.

Один список операций на деталь даёт тело SolidCraft (.sc и STEP — в scratchpad/cl1/step; в репозиторий .sc не кладётся: 0,7 МБ на размер) и сетку без прореживания (tools/clip_mesh.py).
Пометки чисел: «таблица» — чертёж владельца; «промер» — промер чертежа в пикселях, доля известного размера; «фото» — промер фото;
«оценка» — чисел в источнике нет.
Оси: X — поперёк трубы (вдоль ряда), Y — вдоль трубы, Z — от основания к трубе; начало — под осью трубы на плоскости основания.
Запуск: python3 -B tools/sc-clips.py [--mesh] [id …]   (--mesh — без SolidCraft, только сетка)
"""
import json, math, os, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import clip_mesh as C  # noqa: E402
D = C.D
WORK = '/tmp/cl1/sc'
STEPS = os.path.join(ROOT, 'scratchpad', 'cl1', 'step')
SEG = 44                       # звеньев на полный круг ложемента

GCLIP = {16: (26, 22, 10.5), 20: (28, 26, 10.5), 25: (31, 31, 10.5), 32: (44, 44, 14.5)}  # A, B, H — таблица (C 12, E 5, K 10)
PPR1 = {20: (30, 29, 18), 25: (35, 35.5, 21), 32: (46, 43, 25), 40: (56, 52, 30), 50: (67, 60, 35)}  # L, L1, L2 — таблица (50: L2 вычислено)
PPR2 = {20: (69, 40, 29, 18), 25: (80, 45, 35, 21), 32: (94, 52, 42, 26)}                 # L, L1, L2, L3 — таблица
MPL = {4: (115, 2.5, 11.5, 10), 6: (115, 2.5, 11.5, 10), 8: (144, 3.5, 14.5, 10), 10: (172, 4.5, 17.5, 10), 12: (78, 4.5, 20, 4), 14: (87, 4.1, 22.5, 4)}  # L, d, P, N — таблица (MPL 10: в таблице N = 4, по L = 172 — 10)
TM = {4: (6, 3.25, 72.5, 4.5, 8, 17, 5, 7.5, 2.2), 6: (7.5, 4.5, 91.5, 5.5, 10, 21, 6.5, 10, 2.8), 8: (9.5, 5.5, 77.5, 6, 11, 23, 7.5, 12, 2.8),
      10: (12.5, 7.5, 77.5, 6.5, 12, 25, 8.8, 14.3, 3.2), 12: (15, 9, 93, 6.5, 12, 25, 9.8, 16.3, 3.2)}  # P, L1, L2, W1, W2, W3, H1, H2, ØD — таблица


def mir(path):
    """Зеркало контура по X."""
    P = D.Path()
    for s in path.segs:
        if s[0] == 'L':
            P.line((-s[1][0], s[1][1]), (-s[2][0], s[2][1]))
        else:
            a, b = D.Path._ends(s)
            P.arc_c((-s[1][0], s[1][1]), (-a[0], a[1]), (-b[0], b[1]), s[4] < s[3])
    return P


def shift(path, dx, dz=0.0):
    P = D.Path()
    for s in path.segs:
        if s[0] == 'L':
            P.line((s[1][0] + dx, s[1][1] + dz), (s[2][0] + dx, s[2][1] + dz))
        else:
            P.segs.append(('A', (s[1][0] + dx, s[1][1] + dz), s[2], s[3], s[4]))
    return P


def closed(half):
    """Правая половина (от точки оси внизу до точки оси вверху) -> весь симметричный контур."""
    P = D.Path()
    P.segs = list(half.segs) + mir(half).segs
    return P


def pol(c, r, deg):
    return (c[0] + r * math.cos(math.radians(deg)), c[1] + r * math.sin(math.radians(deg)))


def hit(p, u, c, r):
    """Дальняя вниз точка луча p − u·t на окружности (c, r)."""
    dx, dz = p[0] - c[0], p[1] - c[1]
    b = dx * u[0] + dz * u[1]
    q = b * b - (dx * dx + dz * dz - r * r)
    t = b - math.sqrt(q) if b - math.sqrt(q) > 1e-6 else b + math.sqrt(q)
    return (p[0] - u[0] * t, p[1] - u[1] * t)


# ------------------------------------------------------------------ клипса гофры
def text_ops(s, x0, z0, h, y0, y1):
    """Выпуклая надпись: контуры букв (DejaVu Sans, упрощены до ломаных) — операции add / cut."""
    from matplotlib.textpath import TextPath
    from matplotlib.font_manager import FontProperties
    tp = TextPath((0, 0), s, size=h / 0.73, prop=FontProperties(family='DejaVu Sans'))
    out = []
    polys = tp.to_polygons(closed_only=True)
    w = max(p[0] for q in polys for p in q)
    for q in polys:
        q = [(float(a), float(b)) for a, b in q[:-1]]
        r = [q[0]]
        for i in range(1, len(q)):  # точки реже 0,55 мм и на прямой не нужны
            a, b, c = r[-1], q[i], q[(i + 1) % len(q)]
            la = math.hypot(c[0] - a[0], c[1] - a[1]) or 1
            if math.hypot(b[0] - a[0], b[1] - a[1]) > h * 0.13 and (abs(C.orient(a, c, b)) / la > h * 0.012 or math.hypot(b[0] - a[0], b[1] - a[1]) > h * .4):
                r.append(b)
        out.append((abs(D.area2(r)), D.area2(q), r))
    sgn = max(out, key=lambda o: o[0])[1]
    ops = []
    for _, a, r in sorted(out, key=lambda o: -o[0]):
        ops.append(('add' if a * sgn > 0 else 'cut', D.poly([(x0 - w / 2 + p[0], z0 + p[1]) for p in r]), y0, y1))
    return ops


def gclip(d):
    A, B, H = GCLIP[d]
    r, ax, hb = d / 2, H + d / 2, B / 2
    o = (0.0, ax)
    t = 3.0 if d == 32 else 1.4            # толщина лапки: 32 — промер (56 px / 18,8), 16–25 — фото Ø20 (23 px / 17)
    rt = max(t / 2, 0.75)                  # скругление кончика губы — промер / фото
    fr = 1.8 if d == 32 else 0.8           # сопряжение лапки с полкой основания — промер
    top = A - H - r
    th = min(35.0, math.degrees(math.asin((top - 2.3) / r)))  # высота зева: 35° — промер чертежа Ø32; у Ø20 и Ø25 ниже, чтобы осталась губа (фото: ≈ 30°)
    u = (math.sin(math.radians(20)), math.cos(math.radians(20)))  # наклон губы наружу 20° — промер
    n = (u[1], -u[0])
    K = pol(o, r, th)
    s = (A - rt - K[1] + rt * u[0]) / u[1]
    T1 = (K[0] + u[0] * s, K[1] + u[1] * s)
    c = (T1[0] + n[0] * rt, T1[1] + n[1] * rt)
    T2 = (c[0] + n[0] * rt, c[1] + n[1] * rt)
    Ko = hit(T2, u, o, r + t)
    E = (r + t, ax)
    h = D.Path()
    h.line((0, 0), (hb, 0)).line((hb, 0), (hb, H)).line((hb, H), (r + t + fr, H))
    h.arc_c((r + t + fr, H + fr), (r + t + fr, H), (r + t, H + fr), False).line((r + t, H + fr), E)
    h.arc_c(o, E, Ko, True).line(Ko, T2).arc_c(c, T2, T1, True).line(T1, K).arc_c(o, K, (0, H), False)
    ops = [('add', closed(h), -6, 6)]
    # ребро жёсткости посередине толщины: до ширины B, сверху — дуга, касательная к вертикали на высоте оси (чертёж)
    q = pol(c, rt, 35)
    dx, dz = hb - q[0], q[1] - ax
    R = (dx * dx + dz * dz) / (2 * dx)
    rm = r + t * 0.5
    rib = D.Path().line((hb, H - 0.6), (hb, ax)).arc_c((hb - R, ax), (hb, ax), q, True).line(q, c)
    ang = math.degrees(math.asin(min(1, (Ko[1] - ax) / rm)))
    k = pol(o, rm, ang)
    rib.line(c, k).arc_c(o, k, (rm, ax), False).line((rm, ax), (rm, H - 0.6)).line((rm, H - 0.6), (hb, H - 0.6))
    ops += [('add', rib, -1.45, 1.45), ('add', mir(rib), -1.45, 1.45)]  # толщина 2,9 — промер (вид сбоку)
    # карман под головку: открыт с одной стороны, задняя стенка 1 мм (фото); ширина 16,2 — промер Ø32, 13 — оценка (фото ≈ 11, но паз K = 10)
    pw = 8.1 if d == 32 else 6.5
    fz = H - 4.5                           # дно кармана — фото Ø20
    ops.append(('cut', D.rect(-pw, fz, pw, ax), -5, 6))
    for i in range(5):                     # рифление боковых стенок: 5 канавок (фото)
        z = fz + 0.55 + i * 0.8
        g = D.poly([(pw - 0.2, z), (pw + 0.35, z + 0.12), (pw + 0.35, z + 0.42), (pw - 0.2, z + 0.54)])
        ops += [('cut', g, -5, 6), ('cut', mir(g), -5, 6)]
    # «ласточкин хвост»: на каждой стороне шип и паз на разных половинах толщины (вид сверху); вылет 2,4 — промер; высоты — промер, фото;
    # ось замка 7,2 у всех диаметров — чтобы стыковались клипсы разных Ø
    zl = 7.2
    paz = D.poly([(hb, zl - 1.25), (hb, zl + 1.25), (hb - 2.45, zl + 1.95), (hb - 2.45, zl - 1.95)])
    ship = D.poly([(hb - 0.4, zl - 1.2), (hb, zl - 1.2), (hb + 2.4, zl - 1.9), (hb + 2.4, zl + 1.9), (hb, zl + 1.2), (hb - 0.4, zl + 1.2)])
    ops += [('cut', paz, -6, -0.1), ('cut', mir(paz), 0.1, 6), ('add', ship, 0.2, 5.2), ('add', mir(ship), -5.2, -0.2)]
    ops.append(('vslot', 0, 5.0, 2.5, 0, fz, lambda x: fz, 0.0))   # E × K = 5 × 10 — таблица
    ops += text_ops('Ø%d' % d, hb * 0.45, 2.6, 3.4, -6.25, -5.9)   # маркировка размера (фото), логотип не наносится
    return dict(body=ops), dict(kind='gofra', d=d, A=A, B=B, C=12, H=H, axis=ax, E=5, K=10, lock=2.4, screw=screw_prof(4.0, fz, 2.4, 1.6))


def screw_prof(rh, z, h, rs):
    """Головка самореза: плоско-выпуклая, на площадке z (оценка: Ø головки по гнезду)."""
    return [(0, z), (rh, z), (rh, z + h * 0.4), (rh * 0.72, z + h * 0.82), (rh * 0.3, z + h), (0, z + h)]


# ------------------------------------------------------------------ опоры PP-R
def cradle(x0, dn, d, uw, H, ax, boss):
    """Кожух опоры (наружный прямоугольник со скруглёнными губами и ложементом) и его боковые карманы."""
    o = (0.0, ax)
    rs, rp = d / 2, dn / 2 + 0.02
    K = pol(o, rp, 30.8)                   # зацеп: угол — промер (143, 85 px), вершина — на поверхности трубы (труба не задета)
    S = pol(o, rs, 24.4)                   # промер (165, 75 px)
    m = max(1.3, 0.068 * d)                # толщина ободов — промер (24 px)
    c = 0.05 * d
    # губа: наружная стенка вертикальна до 0,28 d над осью, дальше дуга к округлой верхушке; наклон от зацепа к верхушке (промер)
    rt = 0.036 * d
    q = (0.52 * d, H - rt)
    z1 = min(ax + 0.28 * d, H - 0.14 * d)
    e = pol(q, rt, 40)
    dx, dz = uw - e[0], e[1] - z1
    R = (dx * dx + dz * dz) / (2 * dx)
    l = math.hypot(q[0] - K[0], q[1] - K[1])
    f = math.atan2(q[1] - K[1], q[0] - K[0]) + math.asin(rt / l)
    g = math.sqrt(l * l - rt * rt)
    T = (K[0] + g * math.cos(f), K[1] + g * math.sin(f))
    P = D.Path().line((0, 0), (uw - c, 0)).arc_c((uw - c, c), (uw - c, 0), (uw, c), True).line((uw, c), (uw, z1))
    P.arc_c((uw - R, z1), (uw, z1), e, True).arc_c(q, e, T, True).line(T, K).line(K, S).arc_c(o, S, (0, ax - rs), False)
    out = closed(P)
    ro, xi = rs + m, uw - m
    x1 = min(xi, ro) - 0.45                # острый верх кармана: до него доходит дуга обода
    zt = min(ax - 0.05 * d, ax - math.sqrt(max(0, ro * ro - x1 * x1)))
    if ro * ro - (ax - zt) ** 2 < x1 * x1:
        x1 = math.sqrt(ro * ro - (ax - zt) ** 2)
    pk = D.Path()
    pk.line((xi, m), (xi, zt)).line((xi, zt), (x1, zt))
    if boss:
        xb = max(0.23 * d, 5.3)            # стойка под саморез — промер, но не тоньше 1,2 мм вокруг гнезда
        e = (xb, ax - math.sqrt(ro * ro - xb * xb))
        pk.arc_c(o, (x1, zt), e, False).line(e, (xb - 0.05 * d, m)).line((xb - 0.05 * d, m), (xi, m))
        pks = [pk, mir(pk)]
    else:
        pk.arc_c(o, (x1, zt), (0, ax - ro), False)
        h = D.Path().line((0, m), (xi, m))
        h.segs += [s for s in pk.segs[0:]]
        pks = [closed(h)]
    return shift(out, x0), [shift(p, x0) for p in pks]


def width(dn):
    """Длина опоры вдоль трубы: в таблице нет — прежнее допущение программы (14…20 мм)."""
    return max(14.0, min(20.0, dn * 0.7))


def lock(L, uw, m):
    """Замок ряда: справа язычок с валиком, слева губки, охватывающие валик соседа; ось замка — на ±L/2 (выносные линии размера L)."""
    z, rb = 3.6, 0.8                       # высота оси — промер Ø32 (52 px ≈ 3–4,7 мм), одна для всех размеров; валик — промер
    hx = L / 2
    a = math.asin(0.4 / rb)
    e = (hx - rb * math.cos(a), z)
    tg = D.Path().line((uw - m * 0.5, z - 1.2), (uw, z - 1.2)).line((uw, z - 1.2), (e[0], z - 0.4))
    tg.arc_c((hx, z), (e[0], z - 0.4), (e[0], z + 0.4), True).line((e[0], z + 0.4), (uw, z + 1.2))
    tg.line((uw, z + 1.2), (uw - m * 0.5, z + 1.2)).line((uw - m * 0.5, z + 1.2), (uw - m * 0.5, z - 1.2))
    # губки: от стенки −uw до −hx − 0,35; внутри — окружность валика + 0,05
    ri, x1 = rb + 0.05, -hx - 0.35
    zi = math.sqrt(ri * ri - 0.35 ** 2)
    jw = D.Path().line((-uw + m * 0.5, z - 1.7), (-uw + m * 0.5, z + 1.7)).line((-uw + m * 0.5, z + 1.7), (x1, z + 1.45))
    jw.line((x1, z + 1.45), (x1, z + zi)).arc_c((-hx, z), (x1, z + zi), (x1, z - zi), False).line((x1, z - zi), (x1, z - 1.45))
    jw.line((x1, z - 1.45), (-uw + m * 0.5, z - 1.7))
    return tg, jw


def ppr1(dn):
    L, H, ax = PPR1[dn]
    d = dn + 0.5
    w, uw = width(dn), 0.907 * L / 2       # кожух — промер: 460 / 507 px от L (у двойной 32: 94 − 52 = 42 = 0,91 · 46)
    out, pks = cradle(0, dn, d, uw, H, ax, True)
    y, tw = w / 2, 1.2
    m = max(1.3, 0.068 * d)
    ops = [('add', out, -y, y)]
    for p in pks:                          # карманы с двух сторон, посередине стенка 2,4 мм (рисунок: оценка)
        ops += [('cut', p, -y, -tw), ('cut', p, tw, y)]
    tg, jw = lock(L, uw, m)
    ops += [('add', tg, -y, y), ('add', jw, -y, y)]
    zc, rs = 0.104 * d, d / 2              # дно гнезда — промер (37 px)
    zc = max(zc, 2.0)
    seat = lambda x: ax - math.sqrt(rs * rs - min(abs(x), rs) ** 2)  # noqa: E731
    ops += [('vslot', 0, 0, 2.0, 0, zc, lambda x: zc, 0.0), ('vslot', 0, 0, 4.1, zc, ax - rs + 2.2, seat, 0.0)]  # отверстие 4 / гнездо 8,2 — промер Ø32
    return dict(body=ops), dict(kind='ppr', d=dn, L=L, H=H, axis=ax, seat=d, w=w, U=round(2 * uw, 2), screw=screw_prof(3.7, zc, 2.2, 1.8))


def ppr2(dn):
    L, L1, H, ax = PPR2[dn]
    d = dn + 0.5
    w, uw = width(dn), (L - L1) / 2
    y, tw = w / 2, 1.2
    ops, cuts = [], []
    for sx in (-1, 1):
        out, pks = cradle(sx * L1 / 2, dn, d, uw, H, ax, False)
        ops.append(('add', out, -y, y))
        cuts += [(k, p, a, b) for p in pks for k, a, b in (('cut', -y, -tw), ('cut', tw, y))]
    xi = L1 / 2 - uw                       # стойка между кожухами
    zb = 0.353 * d                         # верх стойки — промер (113 / 320 px)
    m = max(1.3, 0.068 * d)
    ops.append(('add', D.rect(-xi - m * 0.6, 0, xi + m * 0.6, zb), -y, y))
    ops += cuts
    zc = 0.156 * d                         # дно гнезда — промер (50 / 320 px)
    ops += [('vslot', 0, 0, 2.0, 0, zc, lambda x: zc, 0.0), ('vslot', 0, 0, 4.1, zc, zb, lambda x: zb, 0.0)]
    return dict(body=ops), dict(kind='ppr2', d=dn, L=L, L1=L1, H=H, axis=ax, seat=d, w=w, U=2 * uw, xi=xi, screw=screw_prof(3.7, zc, 2.2, 1.8))


# ------------------------------------------------------------------ гребёнки
def comb_section(D_, ls, hole, x0=0.0, A=19.0, zp=2.6, seatz=4.2, k=1.0):
    """Секция гребёнки по фото и чертежу MPL: плита основания со скруглёнными углами и две стенки с зацепами. ls — длина секции."""
    r, ax = D_ / 2, D_ / 2 + seatz
    hs, o = ls / 2, (0.0, ax)
    xo = hs - 0.8 * k                      # стенка отступает от края плиты (фото)
    xo = max(xo, r + 0.9)
    K = pol(o, r, 30)                      # зацеп 30° над осью: зев 0,87 D (фото: оценка)
    zt = K[1] + 2.0 * k                    # верх стенки (фото: наклонная грань от зацепа к верху)
    xe = min(K[0] + 1.6 * k, xo - 0.7 * k)
    h = D.Path().line((0, zp), (xo, zp)).line((xo, zp), (xo, zt)).line((xo, zt), (xe, zt)).line((xe, zt), K).arc_c(o, K, (0, seatz), False)
    yw = 0.737 * A / 2                     # длина стенок 14 из 19 — промер (68 / 92 px)
    rc = min(hole * 0.95, r * 0.93, xo - 0.6)
    ops = [('add', shift(closed(h), x0), -yw, yw)]
    seat = lambda x: ax - math.sqrt(max(0, r * r - min(abs(x - x0), r) ** 2))  # noqa: E731
    ops.append(('vslot', x0, 0, rc, zp, seatz + r - math.sqrt(max(0, r * r - rc * rc)) + 0.3, seat, 0.0))
    ops.append(('plate', D.rrect(x0 - hs, -A / 2, x0 + hs, A / 2, 2.2 * min(1, ls / 12)), [D.circ((x0, 0), hole)], 0, zp))
    return ops, ax, rc, xo, zt, yw


def pex(dn):
    P = dn + 8.5                           # шаг — прежнее допущение программы (как у MPL 12 / 14)
    ls = dn + 6.0                          # длина секции — как у MPL 12 (18) и MPL 14 (19,5): L − (N − 1)·P
    ops, ax, rc, xo, zt, yw = comb_section(dn, ls, 4.5)
    link = [('add', D.rect(ls / 2, 0, P / 2, 1.2), -yw, yw)]  # перемычка между секциями (чертёж: две линии на ширине стенок), толщина — оценка
    return dict(body=ops, link=link), dict(kind='pex', d=dn, P=P, sec=ls, axis=ax, w=19, H=round(zt, 2), screw=screw_prof(rc - 0.35, 2.6, 1.5, 2))


def mpl(d):
    L, hole, P, N = MPL[d]
    ls = L - (N - 1) * P
    ops = []
    k = min(1.0, (ls - d) / 6)
    secs = []
    for i in range(N):
        o, ax, rc, xo, zt, yw = comb_section(d, ls, hole, (i - (N - 1) / 2) * P, k=k)
        secs.append(o)
        if i and P - ls > 0.05:
            xm = (i - N / 2) * P
            secs[-1].append(('add', D.rect(xm - (P - ls) / 2, 0, xm + (P - ls) / 2, 1.2), -yw, yw))
    return dict(('s%d' % i, s) for i, s in enumerate(secs)), dict(kind='mpl', d=d, L=L, A=19, hole=hole, P=P, n=N, axis=ax)


def tm(d):
    P, L1, L2, W1, W2, W3, H1, H2, hole = TM[d]
    N = round((L2 - 2 * L1) / P) + 1
    r = d / 2
    x = [-L2 / 2 + L1 + i * P for i in range(N)]
    top = H2
    K = pol((0, H1), r, 35)
    dz = top - K[1]
    ops = [('add', D.rect(-L2 / 2, 0, L2 / 2, top), 0, W3)]
    for xc in x:                           # ложемент и раскрытие губ (чертёж: наклон ≈ 30° от вертикали)
        ops.append(('cut', D.circ((xc, H1), d), 0, W3))
        w = min(P / 2 - 0.25, K[0] + dz * 0.45)
        ops.append(('cut', D.poly([(xc - K[0], K[1]), (xc, K[1] - r * 0.5), (xc + K[0], K[1]), (xc + w, top + 0.01), (xc - w, top + 0.01)]), 0, W3))
    ym = W1 + W2 / 2
    for i, xc in enumerate(x):             # отверстия в шахматном порядке, над отверстием губ нет — доступ отвёртки (вид сверху)
        a, b = (ym, W3) if i % 2 == 0 else (0, ym)
        y = W1 + W2 if i % 2 == 0 else W1
        xa, xb = max(-L2 / 2 - 0.01, xc - P / 2), min(L2 / 2 + 0.01, xc + P / 2)
        ops.append(('cut', D.rect(xa, H1, xb, top + 0.02), a, b))
        zf = H1 - r
        seat = lambda q, xc=xc: H1 - math.sqrt(max(0, r * r - min(abs(q - xc), r) ** 2))
        rk = min(r * 0.8, hole)
        ops.append(('vslot', xc, 0, hole / 2, 0, zf * 0.5, lambda q, zf=zf: zf * 0.5, y))
        ops.append(('vslot', xc, 0, rk, zf * 0.5, H1 - math.sqrt(r * r - rk * rk) + 0.3, seat, y))  # гнездо под головку (вид сверху)
        if i:                              # канавка для отрезания — по чертежу, снизу
            xs = xc - P / 2
            ops.append(('cut', D.rect(xs - 0.3, -0.01, xs + 0.3, (H1 - r) * 0.8 + 0.2), 0, W3))
    return dict(body=ops), dict(kind='tm', d=d, P=P, L=L2, n=N, W=W3, axis=H1, H=H2, hole=hole)


def items():
    out = []
    for d in GCLIP:
        out.append(('gclip-%d' % d, 'electrical', 'gclip', gclip, d, 'Держатель с защёлкой для гофрированной трубы Ø%d' % d, '#e2e3df'))
    for d in PPR1:
        out.append(('pclip-ppr-%d' % d, 'plumbing', 'pclip', ppr1, d, 'Опора-клипса для труб PPR Ø%d (одинарная)' % d, '#e4e6e8'))
    for d in PPR2:
        out.append(('pclip-ppr2-%d' % d, 'plumbing', 'pclip', ppr2, d, 'Опора-клипса для труб PPR Ø%d двойная' % d, '#e4e6e8'))
    for d in (16, 20, 25):
        out.append(('pclip-pex-%d' % d, 'plumbing', 'pclip', pex, d, 'Держатель-гребёнка для труб PE (PEX, металлопластик) Ø%d, секция' % d, '#2a3fb5'))
    for d in MPL:
        out.append(('pclip-mpl-%d' % d, 'plumbing', 'pclip', mpl, d, 'Держатель-гребёнка MPL %d' % d, '#2a3fb5'))
    for d in TM:
        out.append(('pclip-tm-%02d' % d, 'plumbing', 'pclip', tm, d, 'Держатель-гребёнка TM-%02d' % d, '#d9dbdc'))
    return out


# подпись детали в 3D — прежняя, программы (pipe-holders.js)
TAG = {'ppr': 'Опоры-клипсы PPR', 'ppr2': 'Опоры-клипсы PPR двойные', 'pex': 'Держатели-гребёнки PE'}
SRC = {
    'gofra': 'Owner drawing 2026-12-01 (IMG_0248, table A B C H E K for 16 / 20 / 25 / 32, three views) and photo (IMG_0249). Table: A, B, C 12, H, E 5, K 10. Measured on the drawing (O32, 18.8 px/mm): leg, rib 2.9, lip 20 deg, mouth 35 deg, dovetail 2.4 deep, tenon and groove on the two halves of the thickness. By the photo (O20): leg 1.4, open pocket under the seat 4.5 deep, 5 grooves in its sides. Estimated: pocket width 13, screw head. The logo of the photo is not made.',
    'ppr': 'Owner picture 2026-12-05 (images_21, table d L L1 L2). Table: L (between the lock axes), L1 total height, L2 base to axis; 50: L2 reads 48, impossible (the lips would end 12 mm above the axis), 35 = 60 / 1.72 (the ratio L1 / L2 of 25, 32, 40) - to check. Measured on the drawing: body 0.907 L, rims, lips, catch 30.8 deg, screw seat. Estimated: length along the pipe (as before in the program), the middle web 2.4.',
    'ppr2': 'Owner picture 2026-12-05 (images_21, table d L L1 L2 L3). Table: L, L1 between axes, L2 total height, L3 base to axis; 32: L1 52 (94 - 52 = 42, wall 4.75 as at 25), L2 42, L3 26. Measured on the drawing: rims, lips, the post between the bodies, screw seat. Estimated: length along the pipe, the middle web 2.4.',
    'pex': 'Shape by the owner drawing of MPL and photos of the blue comb; the sizes for 16 / 20 / 25 are an ASSUMPTION (no drawing): pitch d + 8.5 (as MPL 12 / 14), section d + 6 (as MPL 12 / 14), strip 19 (MPL A), axis d/2 + 4.2 over the base.',
    'mpl': 'Owner drawing mpl_draw (table D L A d P N). MPL 10: N reads 4, but L 172 = 9 x 17.5 + 14.5 - 10 sections as on the drawing. Height of the axis, walls and lips by the photo - estimated.',
    'tm': 'Owner drawing 301_original (table P L1 L2 W1 W2 W3 H1 H2 D). Number of sections (L2 - 2 L1) / P + 1; the tube diameter is the number of the type; the screw-access half without jaws by the top view; grooves for cutting - estimated.'}


def main():
    args = sys.argv[1:]
    only = [a for a in args if not a.startswith('--')]
    nosc = '--mesh' in args
    os.makedirs(WORK, exist_ok=True)
    os.makedirs(STEPS, exist_ok=True)
    for id_, sec, typ, fn, d, name, col in items():
        if only and id_ not in only:
            continue
        bodies, meta = fn(d)
        screw = meta.pop('screw', None)
        M = D.Mesh()
        ctx = None if nosc else D.Ctx(WORK)
        rep = []
        for bn, ops in bodies.items():
            zp = 2.6
            sk = (lambda n, p: abs(p[0][2] - zp) < 1e-4 and abs(p[1][2] - zp) < 1e-4 and abs(p[2][2] - zp) < 1e-4 and n[2] < -0.9) if any(o[0] == 'plate' for o in ops) else None
            v = C.mesh(M, bn, ops, SEG, sk)
            if ctx:
                C.solid(ctx, bn, ops)
                q = ctx.d.cmd.inspect.measure()
                bl = q.get('bodies', q) if isinstance(q, dict) else q
                got = sum(b['volume_mm3'] for b in bl if (b.get('name') or b.get('body')) == bn)
                rep.append('%s сетка %.1f SC %.1f (%.2f%%)' % (bn, v, got, (v / got - 1) * 100 if got else 999))
                assert got and abs(v / got - 1) < 0.02, rep
            else:
                rep.append('%s сетка %.1f' % (bn, v))
        if screw:
            tmp = D.Ctx.mesh_lathe
            holder = type('H', (), {'M': M})()
            tmp(holder, 'screw', 'Z', (0, 0, 0), [(0, screw[0][1]), *screw[1:]], 12)
            C.weld(M.bodies['screw'])
            if ctx:
                ctx.lathe('screw', 'Z', (0, 0, 0), screw, mesh=False)
        dst = os.path.join(ROOT, 'models', 'src', sec, typ, id_)
        os.makedirs(dst, exist_ok=True)
        raw = os.path.join(WORK, id_ + '.obj')
        M.write(raw, '# %s: tools/sc-clips.py (SolidCraft body and mesh from one list of operations)' % id_)
        cols = [x for b in [*bodies, *(['screw'] if screw else [])] for x in ('--color', '%s=%s' % (b, '#8a9097' if b == 'screw' else col))]
        subprocess.run(['node', os.path.join(HERE, 'sc-obj.js'), raw, dst, *cols], check=True, stdout=subprocess.DEVNULL)
        subprocess.run(['gzip', '-9nf', os.path.join(dst, 'model.obj')], check=True)
        if ctx:
            ctx.d.cmd.file.save_as(path=os.path.join(WORK, id_ + '.sc'))
            ctx.d.cmd.file.export(path=os.path.join(WORK, id_ + '.step'), format='step')
            shutil.copy(os.path.join(WORK, id_ + '.sc'), os.path.join(STEPS, id_ + '.sc'))
            shutil.copy(os.path.join(WORK, id_ + '.step'), os.path.join(STEPS, name.replace(' / ', '-') + '.step'))
        tag = TAG.get(meta['kind'], name)
        parts = [dict(id='body', tag=tag, select=dict(mat=[b for b in bodies if b != 'link']))]
        if 'link' in bodies:
            parts.append(dict(id='link', tag=tag, select=dict(mat=['link'])))
        if screw:
            parts.append(dict(id='screw', tag='Саморез крепления', select=dict(mat=['screw'])))
        J = dict(id=id_, section=sec, type=typ, brand='уточнить', art='уточнить', name=name,
                 source='SolidCraft model (cl1, 2026-12-24, tools/sc-clips.py builds the body and the mesh from one list of operations). ' + SRC[meta['kind']] + ' Item frame: x across the pipe, y along it, z from the base to the pipe; origin on the base plane under the pipe axis (a double: the middle between the pipes).',
                 units='mm', axes=['x', 'y', 'z'], origin=[0, 0, 0], parts=parts, meta=meta, ports=[])
        json.dump(J, open(os.path.join(dst, 'model.json'), 'w'), ensure_ascii=False, indent=2)
        open(os.path.join(dst, 'model.json'), 'a').write('\n')
        print(id_, 'треугольников', {b: len(t[1]) for b, t in M.bodies.items()}, *rep, flush=True)


if __name__ == '__main__':
    main()
