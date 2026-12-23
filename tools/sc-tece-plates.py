#!/usr/bin/env python3
"""Система монтажных пластин TECE: пластины, комплекты, прокладка, шумопоглощающий элемент, саморез, Seal System — SolidCraft + сетка (mp1, 2026-12-23).

Источник чисел — каталог «TECE Системы трубопроводов» 01/2026: таблицы и чертежи стр. 58–60, фото стр. 22–25. Чертежи векторные:
  «таблица» — число таблицы у чертежа (L1…L4, L, D);
  «чертёж»  — координата линии чертежа PDF, масштаб по подписанному размеру (отверстия, пазы, толщина листа, радиусы гиба);
  «фото»    — формы, которых на чертежах нет (оценка, список — MISSING-mp1.md).

Один контур даёт тело SolidCraft (source.sc, model.step) и сетку (общая библиотека models/src/building/doorhw/dhlib.py).
Оси Контура: X вдоль стены, Y в помещение, Z вверх. Начало модели пластины и комплекта: x — середина (у 720527 — ось уголка),
y = 0 — задняя грань листа, на котором стоят уголки, z = 0 — ось уголков (вылета резьбы). Из помещения +X смотрит ВЛЕВО: вид спереди
чертежа переносится зеркально по X (важно для несимметричных: отверстие и паз 720550, замок держателя 720565).

Запуск: python3 -B tools/sc-tece-plates.py [артикул …]      (без артикулов — все; рабочая папка SolidCraft — /tmp/mp1/sc)
"""
import gzip, importlib.util, json, math, os, shutil, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ONLY = sys.argv[1:]
sys.argv = sys.argv[:1]
sys.path.insert(0, os.path.join(ROOT, 'models', 'src', 'building', 'doorhw'))
import dhlib as D  # noqa: E402

_sp = importlib.util.spec_from_file_location('comb3p', os.path.join(HERE, 'sc-comb3p.py'))
COMB = importlib.util.module_from_spec(_sp)
_sp.loader.exec_module(COMB)  # strip(): контур гнутой полосы по осевой ломаной

FIT = os.path.join(ROOT, 'models', 'src', 'plumbing', 'fit')
WORK = '/tmp/mp1/sc'
_tri = D.triangulate
D.triangulate = lambda o, h, spacing=60.0: _tri(o, h, 60.0)  # длинные рёбра листа не дробить: шаг уменьшится сам, если сетка не сойдётся

ZN, BLACK, RED, FLEECE, BRASS, GREY = '#b4bac0', '#26282b', '#e23a22', '#ea8f95', '#c8a24a', '#6d7278'
COL = {'Plate': ZN, 'Elbow': BRASS, 'Foam': BLACK, 'Pad': BLACK, 'Holder': '#1f2124', 'Screw': '#c3c8cc', 'Sleeve': BLACK, 'Fleece': FLEECE,
       'Ring': RED, 'Plug': GREY, 'Thread': BRASS}

# ---------------------------------------------------------------- данные пластин
# wing: (от торца, вид) — полка одинаковая у 720527 / 720528 / 721005 / 720565 (чертёж): Ø5 на 6 и 50 мм от торца, паз 8×23 вертикальный на 16, горизонтальный на 38,5
WING_X = (6.0, 50.0)
SLOT_V, SLOT_H, SLOT_W, SLOT_L = 16.0, 38.5, 8.0, 23.0
PLATES = {
    # az — ось уголка от середины высоты листа (чертёж), at — допустимые оси уголков, wz — отверстия Ø5 полки от середины высоты
    '720527': dict(kind='z', L=(40, 150, 70, 47), t=2.0, r=3.0, az=-8.0, at=[0], wz=14.0),
    '721005': dict(kind='u', L=(50, 417, 263, 43), t=3.0, r=4.0, az=0.0, at=[-75, -50, 0, 50, 75], wz=19.0),
    '720565': dict(kind='u', L=(40, 308, 144, 54), t=2.0, r=2.0, az=-10.0, at=[-40, 40], wz=14.0, tilt=8.0),
    '720550': dict(kind='m', L=(32, 205, 91, 40), t=3.0, r=2.0, az=-10.0, at=[-75, 75], wz=0),
}
EAR = 20.0       # отверстия ушек уголка — на окружности R20 под 0 / 90 / 180° (чертёж: ряды Ø3 721005, 720527; модель 768516)
PAD_T = 4.2      # прокладка 718026 под фланцем уголка (чертёж 721009: лист — торец резьбы 46,2 при уголке 42)
FOAM_T = 10.0    # крышка шумопоглощающего элемента под фланцем (чертежи 720565 и 765130: лист — торец резьбы 52 при уголке 42)
ELB = 42.0       # уголок 768516 / 708610: фланец — торец резьбы, L3 (таблица стр. 55)


def cpath(x, z, d, n=12):
    """Отверстие Ø d в плоскости +Y (u = Z, v = X): (контур SolidCraft, ломаная сетки из n точек)."""
    pts = [(z + d / 2 * math.cos(2 * math.pi * (k + 0.5) / n), x + d / 2 * math.sin(2 * math.pi * (k + 0.5) / n)) for k in range(n)]
    return D.circ((z, x), d), D.poly(pts)


def slot(x, z, w, l, vert):
    """Паз w × l (полная длина) с центром x, z."""
    p = D.stadium_h(x, z - l / 2, z + l / 2, w) if vert else D.stadium_v(z, x - l / 2, x + l / 2, w)
    q = []
    for a in p.pts(0.02):
        if not q or math.hypot(a[0] - q[-1][0], a[1] - q[-1][1]) > 1.2:
            q.append(a)
    if math.hypot(q[0][0] - q[-1][0], q[0][1] - q[-1][1]) < 1.2:
        q.pop()
    return p, D.poly(q)


def wing_holes(x_end, sgn, zc, wz):
    """Отверстия полки с торцом x_end; sgn = +1 — полка идёт от торца в +X."""
    out = [cpath(x_end + sgn * a, zc + s * wz, 5.0, 16) for a in WING_X for s in (-1, 1)]
    out.append(slot(x_end + sgn * SLOT_V, zc, SLOT_W, SLOT_L, True))
    out.append(slot(x_end + sgn * SLOT_H, zc, SLOT_W, SLOT_L, False))
    return out


def mid_holes(art):
    """Отверстия листа под уголки (x, z от оси уголков)."""
    out = []
    P = PLATES[art]
    if art == '720527':  # шесть Ø3: уголок ставится вверх или вниз ушком (чертёж)
        out = [cpath(x, 8.0 + z, 3.0) for x, z in ((-20, 8), (-20, -8), (20, 8), (20, -8), (0, 12), (0, -12))]
    elif art == '721005':
        for c in (-75, 0, 75):
            out += [cpath(c + EAR * math.cos(math.radians(a)), EAR * math.sin(math.radians(a)), 3.1) for a in (k * 22.5 for k in range(16))]
        for s in (-1, 1):  # неполный круг ±50: наружу от соседнего круга часть отверстий опущена (чертёж)
            for a in (0, 22.5, -22.5, 67.5, -67.5, 90, -90, 157.5, -157.5, 180):
                out.append(cpath(s * (-50 + EAR * math.cos(math.radians(a))), EAR * math.sin(math.radians(a)), 3.1))
        out.append(slot(0, 0, 8, 23, False))
        for s in (-1, 1):
            for x, l in ((42.45, 15), (82.4, 15), (110.9, 23)):
                out.append(slot(s * x, 0, 8, l, False))
    elif art == '720565':
        t = math.radians(P['tilt'])
        for s in (-1, 1):
            for a in (0, 90, 180):
                b = math.radians(a) + s * t  # комплект собран: уголки повёрнуты низом наружу на 8° (чертёж)
                out.append(cpath(s * 40 + EAR * math.cos(b), EAR * math.sin(b), 3.0))
        out.append(cpath(0, 10.0, 4.0))
    elif art == '720550':
        for s in (-1, 1):
            for a in (0, 90, 180):
                out.append(cpath(s * 75 + EAR * math.cos(math.radians(a)), EAR * math.sin(math.radians(a)), 3.0))
    return out


def plate(ctx, art):
    """Гнутая пластина: сечение (X, Y) выдавлено на высоту L1, отверстия вырезаны; сетка — плоские листы с отверстиями и гибы."""
    P = PLATES[art]
    h, L2, L3, L4 = P['L']
    t, r = P['t'], P['r']
    zc = -P['az']
    z0, z1 = zc - h / 2, zc + h / 2
    ym, yw = t / 2, L4 - t / 2          # осевые: лист уголков и полка
    g = r + 0.5                        # гиб в сетке с прямым участком 0,5 мм: дальше — плоский лист
    rs = r + t / 2
    if P['kind'] == 'z':
        xe, xv = 30.0 - L2, 30.0 - L3 - t / 2   # торец полки; осевая вертикали: L3 — от торца листа до грани вертикали (чертёж)
        line = [(xe, yw), (xv, yw), (xv, ym), (30.0, ym)]
        flats = [('w', xe, xv - t / 2 - g, wing_holes(xe, 1, zc, P['wz'])), ('m', xv + t / 2 + g, 30.0, mid_holes(art))]
        bends = [[(xv - t / 2 - g, yw), (xv, yw), (xv, ym), (xv + t / 2 + g, ym)]]
        rad = [rs, rs]
    else:
        xv, xe = (L3 - t) / 2, L2 / 2
        a, b = (yw, ym) if P['kind'] == 'u' else (ym, yw)
        line = [(-xe, a), (-xv, a), (-xv, b), (xv, b), (xv, a), (xe, a)]
        rad = [rs] * 4
        e1, e2 = xv + t / 2 + g, xv - t / 2 - g
        if P['kind'] == 'u':
            flats = [('w', -xe, -e1, wing_holes(-xe, 1, zc, P['wz'])), ('m', -e2, e2, mid_holes(art)), ('w', e1, xe, wing_holes(xe, -1, zc, P['wz']))]
        else:
            H = mid_holes(art)
            c = [cpath(20.0, zc, 8.5, 20)], [slot(-20.0, zc, 8.5, 16.5, True)]
            flats = [('m', -xe, -e1, H[:3]), ('w', -e2, e2, c[0] + c[1]), ('m', e1, xe, H[3:])]
        bends = [[(-e1, a), (-xv, a), (-xv, b), (-e2, b)], [(e2, b), (xv, b), (xv, a), (e1, a)]]
    ctx.prism('Plate', '+Z', z0, h, COMB.strip(line, rad, t), mesh=False)
    for kind, xa, xb, H in flats:
        y = (ym if kind == 'm' else yw) - t / 2
        out = D.rect(z0, xa, z1, xb)
        if art == '720550' and kind == 'm':  # срез верхнего наружного угла 45° и скругления R5 (чертёж)
            s = -1 if xa < 0 else 1
            X = L2 / 2
            q = [(z0, s * e1), (z0, s * (X - 5)), (z0 + 1.5, s * (X - 1.5)), (z0 + 5, s * X), (z0 + 6.4, s * X), (z0 + 9.9, s * (X - 1.5)),
                 (z1 - 1.5, s * (X - 22.1)), (z1, s * (X - 25.6)), (z1, s * e1)]
            out = D.poly(q)
            # тот же срез у тела SolidCraft: треугольники за контуром
            for cut in ([(z0 - 1, s * (X - 5)), (z0, s * (X - 5)), (z0 + 1.5, s * (X - 1.5)), (z0 + 5, s * X), (z0 + 5, s * (X + 1)), (z0 - 1, s * (X + 1))],
                        [(z0 + 6.4, s * (X + 1)), (z0 + 6.4, s * X), (z0 + 9.9, s * (X - 1.5)), (z1 - 1.5, s * (X - 22.1)), (z1, s * (X - 25.6)), (z1 + 1, s * (X - 25.6)), (z1 + 1, s * (X + 1))]):
                ctx.prism('c', '+Y', y - 1, t + 2, D.poly(cut), op='cut', targets=['Plate'], mesh=False)
        if H:
            ctx.prism('c', '+Y', y - 1, t + 2, H[0][0], [q[0] for q in H[1:]], op='cut', targets=['Plate'], mesh=False)
        ctx.mesh_prism('Plate', '+Y', y, t, out, [q[1] for q in H])
    for b in bends:
        ctx.mesh_prism('Plate', '+Z', z0, h, COMB.strip(b, [rs, rs], t), frac=0.03)


# ---------------------------------------------------------------- резиновые и прочие детали
def ears(R, rw, n=120, d=EAR, tilt=0.0):
    """Контур «диск R + три ушка шириной 2·rw на R20 под 0 / 90 / 180°» в плоскости (Z, X)."""
    out = []
    for k in range(n):
        th = 2 * math.pi * k / n
        rr = R
        for a in (0, math.pi / 2, math.pi):
            f = th - a
            c, s = math.cos(f), abs(math.sin(f))
            if c <= 0:
                continue
            if d * s < rw and d * c + math.sqrt(rw * rw - d * d * s * s) > 0:
                e = d * c + math.sqrt(rw * rw - d * d * s * s)
                if s * e <= rw + 1e-9:
                    rr = max(rr, e)
            if s > 1e-6 and rw / s * c <= d:
                rr = max(rr, rw / s)
        out.append((rr * math.sin(th + tilt), rr * math.cos(th + tilt)))
    return D.poly(out)


def pad(ctx, name='Pad', at=(0.0, 0.0), y=0.0):
    """718026: блин PAD_T под фланцем и бортик вокруг него (бортик — чертёж 721009: 8,5 от листа)."""
    H = [cpath(EAR * math.cos(a), EAR * math.sin(a), 3.5) for a in (0, math.pi / 2, math.pi)]
    ctx.prism(name, '+Y', y, PAD_T, ears(21.0, 8.0), [h[0] for h in H], mesh=False)
    ctx.prism(name, '+Y', y + PAD_T, 8.5 - PAD_T, ears(21.0, 8.0), [ears(19.4, 6.4)], op='join', targets=[name], mesh=False)
    ctx.mesh_prism(name, '+Y', y, PAD_T, ears(21.0, 8.0, 72), [h[1] for h in H])
    ctx.mesh_prism(name, '+Y', y + PAD_T, 8.5 - PAD_T, ears(21.0, 8.0, 72), [ears(19.4, 6.4, 72)])


def foam(ctx, name='Foam'):
    """718017: чашка с ушками (18 мм от листа), горловина вокруг резьбы до 51 мм, рукав вниз до 139 мм с четырьмя кольцами (чертежи 720565, 765130)."""
    ctx.prism(name, '+Y', 0, 18.0, ears(22.0, 9.2), mesh=False)
    ctx.mesh_prism(name, '+Y', 0, 18.0, ears(22.0, 9.2, 72))
    neck = [(14.2, 16.0), (18.2, 16.0), (17.8, 22.0), (15.8, 51.0), (14.2, 51.0)]
    ctx.lathe(name, 'Y', (0, 0, 0), neck, 28, op='join')
    yc = FOAM_T + 2.0 + 13.0  # ось трубы уголка: 15 от фланца, лист 2 мм учтён комплектом
    yc = FOAM_T + 15.0
    out = [(8.6, -139.0), (14.0, -139.0)]
    prof = lambda z: 14.0 - (z + 139.0) * (14.0 - 11.75) / 129.0  # noqa: E731
    for z in (-128.0, -120.0, -79.0, -68.0):
        out += [(prof(z - 1.2), z - 1.2), (prof(z) + 1.4, z - 0.6), (prof(z) + 1.4, z + 0.6), (prof(z + 1.2), z + 1.2)]
    out += [(prof(-10.0), -10.0), (8.6, -10.0)]
    ctx.lathe(name, 'Z', (0, yc, 0), out, 28, op='join')


def cover(ctx, name='Foam'):
    """Чехол уголка комплекта 765130 (фото стр. 22: гладкий, круглая головка со срезом снизу, короче 718017). Глубина головки и горловина — чертёж стр. 59;
    радиус головки 28,5, срез на 20 и длина рукава 96 от оси — промер фото по диаметру рукава 28."""
    Rh, zc = 28.5, -20.0
    a0 = math.asin(zc / Rh)
    a1 = math.pi - a0
    pts = [(Rh * math.sin(a0 + (a1 - a0) * k / 48), Rh * math.cos(a0 + (a1 - a0) * k / 48)) for k in range(49)]
    ctx.prism(name, '+Y', 0, 18.0, D.poly(pts))
    ctx.lathe(name, 'Y', (0, 0, 0), [(14.2, 16.0), (18.2, 16.0), (17.8, 22.0), (15.8, 51.0), (14.2, 51.0)], 32, op='join')
    ctx.lathe(name, 'Z', (0, FOAM_T + 15.0, 0), [(11.6, -96.0), (14.0, -96.0), (14.0, -8.0), (11.6, -8.0)], 32, op='join')


def holder(ctx, name='Holder'):
    """Держатель фанового отвода комплекта 720565: пластиковая планка с пазом, клипса под DN50 и замок (чертёж стр. 58; по глубине — вид снизу)."""
    zc = -79.3
    R0, R1 = 25.3, 30.0
    ctx.prism(name, '+Y', 2.0, 9.0, D.rrect(-45.0, -12.2, 44.3, 12.2, 4.0), [D.stadium_h(0, -35.4, 32.4, 6.3)])
    ctx.prism(name, '+Y', 2.0, 25.0, D.rect(-56.0, -9.7, -45.0, 9.7), op='join', targets=[name])
    a0, a1 = math.radians(-50), math.radians(230)
    n = 40
    A = [a0 + (a1 - a0) * k / n for k in range(n + 1)]
    ring = [(zc + R1 * math.sin(a), R1 * math.cos(a)) for a in A] + [(zc + R0 * math.sin(a), R0 * math.cos(a)) for a in reversed(A)]
    ctx.prism(name, '+Y', 11.2, 15.8, D.poly(ring), op='join', targets=[name])
    p, q = (-99.6, 16.0), (-127.2, -20.5)
    l = math.hypot(q[0] - p[0], q[1] - p[1])
    nz, nx = -(q[1] - p[1]) / l * 2.0, (q[0] - p[0]) / l * 2.0
    ctx.prism(name, '+Y', 14.0, 10.0, D.poly([p, q, (q[0] + nz, q[1] + nx), (p[0] + nz, p[1] + nx)]), op='join', targets=[name])


def screw(ctx, name='Screw'):
    """720524: 3,5 × 16 (таблица), головка Ø7,1 × 2,4 (чертёж); резьба — кольцевыми гребнями. Начало — под головкой, стержень в −Y."""
    pr = [(0, -16.0), (1.0, -16.0), (1.0, -15.0), (1.3, -14.8)]
    z = -14.6
    while z < -1.6:
        pr += [(1.3, z), (1.75, z + 0.7), (1.3, z + 1.4)]
        z += 2.6
    pr += [(1.3, 0.0), (0, 0.0)]
    ctx.lathe(name, 'Y', (0, 0, 0), pr, 10)
    # головка — сферический купол: 24 грани по окружности, четыре пояса
    dome = [(0, 0.0), (3.55, 0.0), (3.55, 0.9)] + [(3.55 * math.cos(math.radians(a)), 0.9 + 1.5 * math.sin(math.radians(a))) for a in (22, 45, 68)] + [(0, 2.4)]
    ctx.lathe(name, 'Y', (0, 0, 0), dome, 24, op='join')


def sleeve(ctx, y0=0.0):
    """704801: муфта Ø34 × 80, внутри 16 продольных рёбер, на дальнем от уголка конце поясок (фото стр. 24; размеров в каталоге нет)."""
    n = 16
    inner = []
    for k in range(n):
        for f, r in ((0.0, 15.2), (0.42, 15.2), (0.58, 13.8), (0.84, 13.8)):
            a = 2 * math.pi * (k + f) / n
            inner.append((r * math.sin(a), r * math.cos(a)))
    ctx.prism('Sleeve', '+Y', y0, 70.0, D.circ((0, 0), 34.0), [D.poly(inner)])
    ctx.lathe('Sleeve', 'Y', (0, y0, 0), [(13.8, 70.0), (17.0, 70.0), (15.4, 71.5), (15.4, 74.0), (16.4, 75.0), (16.4, 79.0), (15.8, 80.0), (13.8, 80.0)], 36, op='join')


def collar(ctx):
    """704803: полотно 140 × 140 (таблица), красное кольцо вокруг отверстия под муфту (фото)."""
    c0, c1 = cpath(0, 0, 34.0, 36)
    ctx.prism('Fleece', '+Y', -0.6, 0.6, D.rect(-70, -70, 70, 70), [c0], mesh=False)
    ctx.mesh_prism('Fleece', '+Y', -0.6, 0.6, D.rect(-70, -70, 70, 70), [c1])
    ctx.prism('Ring', '+Y', 0, 0.5, cpath(0, 0, 46.0, 36)[0], [c0], mesh=False)
    ctx.mesh_prism('Ring', '+Y', 0, 0.5, cpath(0, 0, 46.0, 36)[1], [c1])


def plug(ctx):
    """704802: монтажная заглушка R½″ — конусный корпус 78 мм и шестигранник 27 (по чертежу 704809 той же серии и фото)."""
    pr = [(0, -13.0), (9.6, -13.0)]
    y = -12.4
    while y < -2.0:
        pr += [(9.6, y), (10.45, y + 0.9)]
        y += 1.8
    pr += [(9.6, -1.6), (9.6, 0), (0, 0)]
    ctx.lathe('Thread', 'Y', (0, 0, 0), pr, 24)
    ctx.lathe('Plug', 'Y', (0, 0, 0), [(0, 0), (12.0, 0), (12.0, 2.0), (11.0, 3.0), (13.2, 78.0), (0, 78.0)], 28)
    hx = D.poly([(27 / math.sqrt(3) * math.cos(math.radians(60 * k)), 27 / math.sqrt(3) * math.sin(math.radians(60 * k))) for k in range(6)])
    ctx.prism('Plug', '+Y', 78.0, 13.0, hx, op='join', targets=['Plug'])


# ---------------------------------------------------------------- сборка комплектов: уголок библиотеки 768516
def elbow():
    """Сетка уголка 768516 библиотеки в осях Контура: ось резьбы — ось Y (торец резьбы в y = 42 от фланца), труба вниз."""
    V, T = [], []
    for l in gzip.open(os.path.join(FIT, 'tece-768516', 'model.obj.gz'), 'rt'):
        if l.startswith('v '):
            a = [float(x) * 25.4 for x in l.split()[1:4]]
            V.append((-a[2], a[1] + 15.0, a[0] - 41.0))   # поворот (det +1): труба −X файла → −Z, резьба +Y → +Y
        elif l.startswith('f '):
            q = [int(s.split('/')[0]) - 1 for s in l.split()[1:]]
            T += [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
    # сварка одинаковых вершин
    idx, W, M = {}, [], []
    for v in V:
        k = tuple(round(c, 3) for c in v)
        if k not in idx:
            idx[k] = len(W)
            W.append(v)
        M.append(idx[k])
    return W, [t for t in ((M[a], M[b], M[c]) for a, b, c in T) if len(set(t)) == 3]


def put(M, name, src, x, y, tilt=0.0):
    """Переносит тело src = (V, T) в сетку M: поворот вокруг Y на tilt градусов (низ — в сторону +X при +tilt), сдвиг x, y."""
    c, s = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))
    V, T = M.body(name)
    b = len(V)
    V += [(v[0] * c - v[2] * s + x, v[1] + y, v[0] * s + v[2] * c) for v in src[0]]
    T += [(p + b, q + b, r + b) for p, q, r in src[1]]


NAMES = {
    '720527': ('Монтажная пластина для настенного уголка ½″', 'plate1'),
    '721005': ('Усиленная монтажная пластина для 3-х настенных уголков ½″', 'plate3'),
    '718026': ('Звукоизолирующая прокладка для настенных уголков', 'pad'),
    '718017': ('Шумопоглощающий элемент для настенного уголка ½″', 'foam'),
    '720524': ('Саморез для настенных уголков 3,5 × 16 мм', 'screw'),
    '704801': ('Гидроизоляционная муфта Seal System ½″', 'seal'),
    '704803': ('Гидроизоляционная манжета Seal System 140 × 140 мм', 'seal'),
    '704802': ('Монтажная заглушка Seal System ½″ с гидроизоляционной муфтой', 'seal'),
    '720565': ('Монтажный комплект 16 × Rp ½″, шаг 80 мм: пластина, 2 уголка, шумопоглощающие элементы, держатель фанового отвода', 'mkit'),
    '721009': ('Монтажный комплект 16 × Rp ½″, шаг 150 мм: усиленная пластина, 2 уголка, 2 звукоизолирующие прокладки', 'mkit'),
    '765130': ('Монтажный комплект 16 × Rp ½″, шаг 150 мм: пластина, 2 настенных уголка с чехлами', 'mkit'),
    '720550': ('Монтажный комплект 16 × Rp ½″, шаг 150 мм: пластина с уголками на отогнутых полках', 'mkit'),
}
# комплект: пластина, оси уголков, что под фланцем
KITS = {
    '720565': dict(plate='720565', at=[-40, 40], under='foam', tilt=8.0, holder=True),
    '721009': dict(plate='721005', at=[-75, 75], under='pad'),
    '765130': dict(plate='720528', at=[-75, 75], under='cover'),
    '720550': dict(plate='720550', at=[-75, 75], under=''),
}
SRC = 'SolidCraft model (mp1, 2026-12-23, tools/sc-tece-plates.py): TECE pipe systems catalogue 01/2026, tables and vector drawings p. 58-60, photos p. 22-25. '


def plate_meta(art):
    """meta.plate — размеры и посадка: их берут вывод воды, ниша и закладная."""
    if art == '720528':
        return None
    P = PLATES[art]
    h, L2, L3, L4 = P['L']
    zc = -P['az']
    o = dict(L=list(P['L']), t=P['t'], at=P['at'], z=[zc - h / 2, zc + h / 2])
    if P['kind'] == 'z':
        o['mid'] = [30 - L3 - P['t'], 30]
        o['wings'] = [[30 - L2, 30 - L3 - P['t']]]
    elif P['kind'] == 'u':
        o['mid'] = [-L3 / 2, L3 / 2]
        o['wings'] = [[-L2 / 2, -L3 / 2], [L3 / 2, L2 / 2]]
    else:
        o['mid'] = [-L2 / 2, L2 / 2]      # в глубине стоят полки с уголками, к опоре крепится середина
        o['wings'] = [[-L3 / 2, L3 / 2]]
        o['seat'] = 'mid'
    return o


def write(art, ctx, base, bodies, meta, ports, note):
    out = os.path.join(FIT, 'tece-' + art)
    os.makedirs(out, exist_ok=True)
    M = ctx.M
    lines, voff = ['# TECE %s: tools/sc-tece-plates.py' % art, 'mtllib model.mtl'], 0
    mtl = []
    for n in bodies:
        V, T = M.bodies[n]
        lines += ['o ' + n, 'usemtl ' + n] + ['v %.3f %.3f %.3f' % v for v in V] + ['f %d %d %d' % (a + 1 + voff, b + 1 + voff, c + 1 + voff) for a, b, c in T]
        voff += len(V)
        k = [int(COL[n][i:i + 2], 16) / 255 for i in (1, 3, 5)]
        mtl += ['newmtl ' + n, 'Kd %.3f %.3f %.3f' % tuple(k), 'd 1', '']
    with gzip.GzipFile(os.path.join(out, 'model.obj.gz'), 'wb', mtime=0) as f:
        f.write(('\n'.join(lines) + '\n').encode())
    open(os.path.join(out, 'model.mtl'), 'w').write('\n'.join(mtl))
    name, kind = NAMES[art]
    open(os.path.join(out, 'NAME.txt'), 'w').write('%s %s\n' % (art, name))
    if base:
        shutil.copy(base + '.sc', os.path.join(out, 'source.sc'))
        shutil.copy(base + '.step', os.path.join(out, 'model.step'))
    part = lambda n: {'id': n.lower(), 'select': {'mat': [n]}}  # noqa: E731
    J = {'id': 'tece-' + art, 'section': 'plumbing', 'type': 'fit', 'brand': 'TECE', 'series': 'TECEflex', 'art': art, 'name': name, 'default': False,
         'source': SRC + note, 'units': 'mm', 'axes': ['x', 'y', 'z'], 'origin': [0, 0, 0],
         'materials': {n: {'tag': 'TECE %s: %s' % (art, {'Elbow': 'уголок настенный 16 × ½″', 'Foam': 'чехол уголка' if art == '765130' else 'шумопоглощающий элемент 718017', 'Pad': 'звукоизолирующая прокладка 718026',
                                                        'Screw': 'саморез 3,5 × 16', 'Holder': 'держатель фанового отвода'}.get(n, name) if kind == 'mkit' else name), 'col': COL[n]} for n in bodies},
         'parts': [part(n) for n in bodies], 'meta': {'fit': kind, 'thr': '1/2', 'c': [0, 0, 0], **meta}, 'ports': ports}
    open(os.path.join(out, 'model.json'), 'w').write(json.dumps(J, ensure_ascii=False, indent=2) + '\n')
    b = [[min(v[i] for n in bodies for v in M.bodies[n][0]), max(v[i] for n in bodies for v in M.bodies[n][0])] for i in range(3)]
    print(art, 'треугольников', sum(len(M.bodies[n][1]) for n in bodies), 'габарит', [[round(x, 2) for x in q] for q in b])


def check(ctx, names):
    """Объём сетки против тела SolidCraft (наложенные тела join — расхождение печатается, не ошибка)."""
    r = ctx.d.cmd.inspect.measure()
    bl = r.get('bodies', r) if isinstance(r, dict) else r
    vol = {(b.get('name') or b.get('body')): b.get('volume_mm3') for b in bl}
    print('   объём SolidCraft / сетка:', {n: (round(vol.get(n) or 0, 1), round(D.mesh_volume(*ctx.M.bodies[n]), 1)) for n in names})


def build(art):
    if art in KITS:
        return kit(art)
    ctx = D.Ctx(WORK)
    meta, note = {}, ''
    if art in PLATES:
        plate(ctx, art)
        meta = {'plate': plate_meta(art)}
        note = 'Table L1…L4; the sheet thickness, the bend radii, the holes and the slots are read from the vector drawing. x = 0 the axis of the elbow / the middle, y = 0 the back of the sheet with the elbows, z = 0 the axis of the elbows.'
    elif art == '718026':
        pad(ctx)
        meta, note = {'stand': PAD_T}, 'The thickness under the flange 4.2 and the rim 8.5 are read from the drawing of the kit 721009; the outline by the photo p. 23.'
    elif art == '718017':
        foam(ctx)
        meta, note = {'stand': FOAM_T}, 'The outline, the neck and the sleeve (139 below the axis) are read from the drawings of the kits 720565 and 765130.'
    elif art == '720524':
        screw(ctx)
        note = 'Table 3.5 x 16; the head 7.1 x 2.4 is read from the drawing p. 60; the thread is drawn as rings.'
    elif art == '704801':
        sleeve(ctx)
        meta, note = {'seal': 'sleeve', 'len': 80, 'od': 34}, 'No sizes in the catalogue: dia 34 x 80 is an estimate by the photo p. 24 (see MISSING-mp1.md).'
    elif art == '704803':
        collar(ctx)
        meta, note = {'seal': 'collar', 'size': 140}, '140 x 140 by the table; the hole and the ring are estimates by the photo p. 24.'
    elif art == '704802':
        sleeve(ctx, -2.5)  # муфта входит в артикул: надета на корпус заглушки
        plug(ctx)
        meta, note = {'seal': 'plug'}, 'No drawing in the catalogue: the body by the drawing of 704809 (p. 59) and the photo p. 24; the sleeve 704801 is a part of the article: it stands on the body.'
    names = [n for n, (V, T) in ctx.M.bodies.items() if T]
    base = os.path.join(WORK, 'tece-' + art)
    ctx.save(base, obj=False)
    ports = [{'id': 'b', 's': '', 'd': 15, 'p': [0, 0, 0], 'dir': [0, -1, 0], 'n': 'резьба R ½″', 'thr': '1/2'}] if art == '704802' else []
    write(art, ctx, base, names, meta, ports, note)
    check(ctx, names)


def kit(art):
    K = KITS[art]
    ctx = D.Ctx(WORK)
    pa = K['plate']
    if pa in PLATES:
        plate(ctx, pa)
        t, az = PLATES[pa]['t'], 0
    else:  # 720528 — модель TECE из библиотеки, повёрнутая полками в помещение (180° вокруг Z), ось уголков на 17 мм выше низа (чертёж: −3 от середины)
        t = 2.1
        V, T = [], []
        for l in gzip.open(os.path.join(FIT, 'tece-720528', 'model.obj.gz'), 'rt'):
            if l.startswith('v '):
                a = [float(x) * 25.4 for x in l.split()[1:4]]
                V.append((-a[0], -a[1], a[2] - 17.0))
            elif l.startswith('f '):
                q = [int(s.split('/')[0]) - 1 for s in l.split()[1:]]
                T += [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
        ctx.M.bodies['Plate'] = (V, T)
    aux = D.Ctx(WORK)
    st = 0.0
    if K['under'] == 'foam':
        foam(aux)
        st = FOAM_T
    elif K['under'] == 'cover':
        cover(aux)
        st = FOAM_T
    elif K['under'] == 'pad':
        pad(aux)
        st = PAD_T
    screw(aux)
    E = elbow()
    names = ['Plate']
    tl = K.get('tilt', 0.0)
    for x in K['at']:
        a = (tl if x > 0 else -tl)
        put(ctx.M, 'Elbow', E, x, t + st, a)
        if st:
            n = 'Pad' if K['under'] == 'pad' else 'Foam'
            put(ctx.M, n, aux.M.bodies[n], x, t, a)
        for b in (0, 90, 180):
            b = math.radians(b + a)
            V, T = aux.M.bodies['Screw']
            W, U = ctx.M.body('Screw')
            o = len(W)
            W += [(v[0] + x + EAR * math.cos(b), v[1] + t + st + 5.0, v[2] + EAR * math.sin(b)) for v in V]
            U += [(p + o, q + o, r + o) for p, q, r in T]
    names += ['Elbow'] + (['Foam'] if K['under'] in ('foam', 'cover') else ['Pad'] if K['under'] == 'pad' else []) + ['Screw']
    if K.get('holder'):
        holder(ctx)
        names.append('Holder')
    base = None
    if pa in PLATES:
        base = os.path.join(WORK, 'tece-' + art)
        ctx.save(base, obj=False)
    y1 = t + st + ELB
    ports, pipe = [], []
    for i, x in enumerate(K['at']):
        a = math.radians(tl if x > 0 else -tl)
        dv = [math.sin(a), 0.0, -math.cos(a)]
        r3 = lambda v: [round(c, 3) + 0.0 for c in v]  # noqa: E731
        ports.append({'id': 'a%d' % (i + 1), 's': '', 'd': 16, 'p': r3([x + 41 * dv[0], y1 - 27.0, 41 * dv[2]]), 'dir': r3(dv), 'n': 'труба Ø16'})
        ports.append({'id': 'b%d' % (i + 1), 's': '', 'd': 15, 'p': [x, round(y1, 2), 0], 'dir': [0, 1, 0], 'n': 'резьба ½″', 'thr': '1/2'})
        pipe.append({'id': 'a%d' % (i + 1), 'd': 16, 'stop': 25.8, 'c': [x, round(y1 - 27.0, 2), 0]})
    pm = plate_meta(pa) or json.load(open(os.path.join(FIT, 'tece-720528', 'model.json')))['meta']['plate']
    pm = {k: v for k, v in pm.items() if k not in ('turn', 'dz')}
    pm['at'] = K['at']
    meta = {'d': [16], 'kit': {'plate': pa, 'pitch': K['at'][1] - K['at'][0], 'under': K['under'], 'stand': st, 'tilt': tl}, 'plate': pm, 'pipe': pipe}
    note = ('The kit is assembled of the models: the plate %s, two wall elbows (the library model 768516: the sizes of 708610 / 768516 are equal in the table p. 55), '
            'the screws 720524%s. x = 0 the middle, y = 0 the back of the sheet with the elbows, z = 0 the axis of the elbows.') % (
                pa, {'foam': ', the sound elements 718017', 'cover': ', the smooth covers of the kit (the photo p. 22, no article of their own)', 'pad': ', the pads 718026', '': ''}[K['under']] + (', the holder of the drain bend' if K.get('holder') else ''))
    write(art, ctx, base, names, meta, ports, note)
    if pa in PLATES:
        check(ctx, ['Plate'])


if __name__ == '__main__':
    for a in NAMES:
        if not ONLY or a in ONLY:
            build(a)
