#!/usr/bin/env python3
"""Крепёж каркаса подвесного потолка в УСТАНОВЛЕННОМ виде (задание ct1): краб, прямой подвес, подвес с зажимом, тяга с ушком, двухуровневый соединитель, саморез LN, дюбели.

Лист описан панелями (плоский контур + отверстия + рамка в пространстве). Из одних и тех же панелей получаются
  — тело SolidCraft настоящей толщины (source.sc, source.step);
  — лёгкая сетка программы: одна поверхность листа и торцы видимых кромок (материалы программы двусторонние, задних граней нет),
    отверстия 4–6 граней, головки 6 граней; рядом средняя ступень `mid` (силуэт без отверстий).
Числа: «чертёж» — размер, «промер» — снято с рисунка по известному размеру, «фото, оценка» — на глаз по фотографии.
usage: python3 -I -B tools/sc-frame-parts.py <папка вывода> [--no-sc]      → <out>/<id>/{model.obj, model.mtl, source.sc, source.step}
"""
import math, os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(ROOT, 'models/src/building/doorhw'))
import dhlib
from dhlib import Ctx, circ, poly, triangulate_lazy

STEEL, SPRING, BLACK, ZINC = '#c3c9d0', '#aeb5bd', '#3a3f45', '#a3a9b0'


def ngon(cx, cy, r, n, a0=0.0):
    """Отверстие-многоугольник той же площади, что круг радиуса r."""
    k = math.sqrt(math.pi / (n / 2 * math.sin(2 * math.pi / n)))
    return [(cx + r * k * math.cos(a0 + 2 * math.pi * i / n), cy + r * k * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)]


def earcut(out, holes):
    """Триангуляция без новых точек (ровно n + 2·отверстий − 2 треугольника): сначала Делоне, если он теряет рёбра контура — уши с мостиками к отверстиям."""
    want = len(out) + sum(map(len, holes)) + 2 * len(holes) - 2
    P, T = triangulate_lazy(out, holes)
    if len(T) == want: return P, T
    P = list(out) + [q for h in holes for q in h]; A = dhlib.area2
    ring = list(range(len(out))) if A(out) > 0 else list(range(len(out)))[::-1]
    base = len(out); left = []
    for h in holes:
        idx = list(range(base, base + len(h))); base += len(h)
        left.append(idx if A(h) < 0 else idx[::-1])
    cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    def hit(a, b, c, d): return cr(a, b, c) * cr(a, b, d) < -1e-9 and cr(c, d, a) * cr(c, d, b) < -1e-9
    while left:
        best = None
        edges = [(ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring))] + [(h[i], h[(i + 1) % len(h)]) for h in left for i in range(len(h))]
        for hi, h in enumerate(left):
            for j, a in enumerate(h):
                for i, b in enumerate(ring):
                    d = math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1])
                    if best and d >= best[0]: continue
                    if any(hit(P[a], P[b], P[c], P[e]) for c, e in edges if a not in (c, e) and b not in (c, e)): continue
                    best = (d, hi, j, i)
        _, hi, j, i = best; h = left.pop(hi)
        ring = ring[:i + 1] + h[j:] + h[:j + 1] + ring[i:]
    T = []
    while len(ring) > 3:
        cand = None
        for k in range(len(ring)):
            a, b, c = ring[k - 1], ring[k], ring[(k + 1) % len(ring)]
            s = cr(P[a], P[b], P[c])
            if s <= 1e-9: continue
            if any(P[q] not in (P[a], P[b], P[c]) and cr(P[a], P[b], P[q]) >= -1e-9 and cr(P[b], P[c], P[q]) >= -1e-9 and cr(P[c], P[a], P[q]) >= -1e-9 for q in ring): continue
            l = max(math.dist(P[a], P[b]), math.dist(P[b], P[c]), math.dist(P[c], P[a])); score = s / l / l     # толще ухо — раньше
            if cand is None or score > cand[0]: cand = (score, k, (a, b, c))
        if cand is None: raise RuntimeError('уши кончились')
        T.append(cand[2]); ring.pop(cand[1])
    T.append(tuple(ring))
    return P, T


class Part:
    """Одна модель: тела сетки по материалам + очередь команд SolidCraft."""

    def __init__(self):
        self.B, self.col, self.sc, self.k = {}, {}, [], 0

    def body(self, m, col=STEEL):
        self.col.setdefault(m, col)
        return self.B.setdefault(m, [])

    def tri(self, m, a, b, c, col=STEEL):
        self.body(m, col).append((tuple(a), tuple(b), tuple(c)))

    def quad(self, m, a, b, c, d, col=STEEL):
        self.tri(m, a, b, c, col); self.tri(m, a, c, d, col)

    def sheet(self, m, o, u, v, out, holes=(), t=0.8, walls=None, col=STEEL, sc=True, sc_out=None, sc_holes=None):
        """Панель листа: контур out (против часовой в осях u, v) на видимой плоскости; толщина уходит против нормали u × v.
        holes — [(cx, cy, r, граней)] или готовые многоугольники; walls — рёбра контура с торцом (None — все, () — без торцов);
        sc_out — контур тела SolidCraft, если он подробнее сетки."""
        n = dhlib.cross(u, v)
        W = lambda p, w=0.0: tuple(o[i] + p[0] * u[i] + p[1] * v[i] + w * n[i] for i in range(3))
        H = [ngon(*h) if not isinstance(h[0], (tuple, list)) else list(h) for h in holes]
        P, T = earcut(list(out), H)
        want = len(out) + sum(len(h) for h in H) + 2 * len(H) - 2
        if len(T) != want: print('   !', m, 'триангуляция', len(T), 'вместо', want)
        for a, b, c in T:
            A, Bp, C = P[a], P[b], P[c]
            if (Bp[0] - A[0]) * (C[1] - A[1]) - (Bp[1] - A[1]) * (C[0] - A[0]) < 0: Bp, C = C, Bp
            self.tri(m, W(A), W(Bp), W(C), col)
        k = len(out)
        for i in range(k) if walls is None else walls:
            a, b = out[i], out[(i + 1) % k]
            self.quad(m, W(a), W(a, -t), W(b, -t), W(b), col)
        if sc:
            self.sc.append(('sheet', m, o, u, v, list(sc_out or out), [h if not isinstance(h[0], (tuple, list)) else list(h) for h in (sc_holes if sc_holes is not None else holes)], t))

    def roof(self, m, o, u, v, L, w, h, col=STEEL):
        """Выштампованное ребро: гребень длиной L шириной w высотой h (8 треугольников), сглаживается в валик."""
        n = dhlib.cross(u, v)
        W = lambda x, y, z: tuple(o[i] + x * u[i] + y * v[i] + z * n[i] for i in range(3))
        e = L / 2; f = e - w * 0.7
        A, B = W(-e, 0, 0), W(e, 0, 0); a, b = W(-f, 0, h), W(f, 0, h)
        p, q, r, s = W(-f, -w / 2, 0), W(f, -w / 2, 0), W(f, w / 2, 0), W(-f, w / 2, 0)
        self.quad(m, p, q, b, a, col); self.quad(m, r, s, a, b, col)
        for t in ((A, p, a), (A, a, s), (B, b, q), (B, r, b)): self.tri(m, *t, col)
        self.sc.append(('rib', m, o, u, v, L, w, h))

    def turn(self, m, o, ax, prof, n=6, col=STEEL, cap=True, sc=None):
        """Тело вращения вокруг оси ax (единичный вектор) из точки o: prof — [(r, s)], первая точка — открытый низ, последняя закрывается веером."""
        ref = (0, 0, 1) if abs(ax[2]) < 0.9 else (1, 0, 0)
        e1 = dhlib.cross(ref, ax); l = math.sqrt(sum(c * c for c in e1)); e1 = [c / l for c in e1]; e2 = dhlib.cross(ax, e1)
        R = [[tuple(o[i] + s * ax[i] + r * (math.cos(2 * math.pi * k / n) * e1[i] + math.sin(2 * math.pi * k / n) * e2[i]) for i in range(3)) for k in range(n)] for r, s in prof]
        for a, b in zip(R, R[1:]):
            for k in range(n): self.quad(m, a[k], a[(k + 1) % n], b[(k + 1) % n], b[k], col)
        if cap:
            for k in range(1, n - 1): self.tri(m, R[-1][0], R[-1][k], R[-1][k + 1], col)
        self.sc.append(('turn', m, o, ax, sc or prof))

    def tube(self, m, path, r, n=6, col=STEEL, caps=(True, True)):
        """Проволока радиуса r по плоской ломаной (плоскость X–Z)."""
        R = []
        for i, p in enumerate(path):
            a, b = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]
            d = [b[j] - a[j] for j in range(3)]; l = math.sqrt(sum(c * c for c in d)); d = [c / l for c in d]
            s = (0, 1, 0); w = dhlib.cross(d, s)
            c = 1.0
            if 0 < i < len(path) - 1:
                e = [path[i][j] - a[j] for j in range(3)]; q = math.sqrt(sum(x * x for x in e)); c = max(0.5, sum(e[j] / q * d[j] for j in range(3)))
            R.append([tuple(p[j] + r * (math.cos(2 * math.pi * k / n) * s[j] + math.sin(2 * math.pi * k / n) * w[j] / c) for j in range(3)) for k in range(n)])
        for a, b in zip(R, R[1:]):
            for k in range(n): self.quad(m, a[k], a[(k + 1) % n], b[(k + 1) % n], b[k], col)
        for on, q in zip(caps, (R[0][::-1], R[-1])):
            if on:
                for k in range(1, n - 1): self.tri(m, q[0], q[k], q[k + 1], col)

    def count(self, *ms):
        return sum(len(t) for m, t in self.B.items() if not ms or m in ms)

    def write(self, d, head):
        """model.obj + model.mtl: одна вершина на точку (сетка маленькая, склейка по координатам)."""
        os.makedirs(d, exist_ok=True)
        V, out = {}, []
        for m, T in self.B.items():
            out += ['o ' + m, 'usemtl ' + m]
            for t in T: out.append('f ' + ' '.join(str(V.setdefault(tuple(round(c, 3) + 0.0 for c in p), len(V) + 1)) for p in t))
        with open(d + '/model.obj', 'w') as f:
            f.write('# ' + head + ' (tools/sc-frame-parts.py)\nmtllib model.mtl\n' + ''.join('v %g %g %g\n' % p for p in V) + '\n'.join(out) + '\n')
        rgb = lambda h: ' '.join('%.3f' % (int(h[i:i + 2], 16) / 255) for i in (1, 3, 5))
        open(d + '/model.mtl', 'w').write('\n'.join(f'newmtl {m}\nKd {rgb(c)}\nKa 0 0 0\nd 1\n' for m, c in self.col.items()))

    def solid(self, d, work):
        """Тело SolidCraft из тех же панелей: каждая панель — выдавливание на толщину листа, панели одной детали объединяются."""
        c = Ctx(work); dc = c.d; names = {}
        for i, q in enumerate(self.sc):
            nm = '%s_%d' % (q[1], i); names.setdefault(q[1], []).append(nm)
            if q[0] == 'sheet':
                _, m, o, u, v, out, holes, t = q; n = dhlib.cross(u, v)
                c.n += 1
                dc.cmd.sketch.create(plane={'origin': [dhlib.rd(o[j] - t * n[j]) for j in range(3)], 'x_dir': list(u), 'y_dir': list(v)}, name='sk%d' % c.n)
                poly(out).emit(dc)
                for h in holes: (poly(h) if isinstance(h[0], (tuple, list)) else circ((h[0], h[1]), 2 * h[2])).emit(dc)
                dc.cmd.sketch.finish()
                dc.cmd.solid.extrude(distance=t, operation='new', body_name=nm)
            elif q[0] == 'rib':
                _, m, o, u, v, L, w, h = q; c.n += 1
                dc.cmd.sketch.create(plane={'origin': list(o), 'x_dir': list(u), 'y_dir': list(v)}, name='sk%d' % c.n)
                dhlib.stadium_h(0, -L / 2, L / 2, w).emit(dc); dc.cmd.sketch.finish()
                dc.cmd.solid.extrude(distance=h, operation='new', body_name=nm)
            elif q[0] == 'turn':
                _, m, o, ax, prof = q; c.n += 1
                ref = (0, 0, 1) if abs(ax[2]) < 0.9 else (1, 0, 0)
                dc.cmd.sketch.create(plane={'origin': list(o), 'x_dir': dhlib.cross(ref, ax), 'y_dir': list(ax)}, name='sk%d' % c.n)
                P = [(0, prof[0][1])] + list(prof) + ([(0, prof[-1][1])] if prof[-1][0] > 0 else [])
                poly(P).emit(dc); dc.cmd.sketch.finish()
                dc.cmd.solid.revolve(axis='y', angle=360, body_name=nm, operation='new')
        for m, L in names.items():
            if len(L) > 1 and not m.startswith(('Screw', 'Snap')):
                dc.cmd.solid.combine(target=L[0], tools=L[1:], operation='join', body_name=m)
        dc.cmd.file.save_as(path=d + '/source.sc'); dc.cmd.file.export(path=d + '/source.step', format='step')
        print('   SolidCraft:', dc.changes().splitlines()[0])


X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
neg = lambda a: tuple(-c for c in a)
# Саморез LN 3,5×9 (название Knauf): головка — фото, оценка: Ø7, высота 2,4
LN = [(3.5, 0), (3.2, 1.5), (1.9, 2.4)]
LN_SC = [(1.75, -9), (1.75, 0), (3.5, 0), (3.5, 1.2), (2.6, 2.1), (1.2, 2.4)]


def screw(p, m, o, ax):
    """Головка LN в точке o поверх листа, ось ax наружу: 6 граней, без шлица (16 треугольников)."""
    p.turn(m, o, ax, [(3.6, 0), (2.4, 2.4)], 6, BLACK, sc=LN_SC)


def crab(screws=True, small_holes=False):
    """Краб ООО «Металлист», отогнутый на профилях. z = 0 — низ пластины (верх отгибов ПП).
    ЧЕРТЁЖ: 148 × 148, рукав 48 (вид сбоку), квадрат 77, R4, Ø8, Ø6 ×4 на 115, ушки 10 шир., 92 от края до края, отв. Ø4,5 на 81 (шаг 11,5), рёбра 51 под 45° (между ними 76),
    защёлки 48 → 58 → 48,5, высота 14, 8 шт. шириной 9 и 8 шт. шириной 10 с R5, щели 2,2, толщина 0,8. ПРОМЕР: полка защёлки на 6,3 от верха, круглая защёлка до 11,4, ширина ребра 4.
    УСТАНОВКА (фото): ушко отогнуто вниз по полке профиля (±30), саморез — во внешнее отверстие (на 9,4 ниже верха пластины)."""
    p = Part(); t = 0.8; b = 30 + t
    side = [(24, 38.5), (34.5, 38.5), (38.5, 34.5)]
    arm = [(74, -24), (74, 24), (62.5, 24), (62.5, b), (52.5, b), (52.5, 24), (38.5, 24)]      # рукав +X: правый край снизу вверх, затем верхняя сторона
    out = []
    for q in range(4):
        c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][q]
        A = [(52.5, -24), (52.5, -b), (62.5, -b), (62.5, -24), (74, -24), (74, 24), (62.5, 24), (62.5, b), (52.5, b), (52.5, 24), (38.5, 24), (38.5, 34.5), (34.5, 38.5), (24, 38.5)]
        out += [(x * c - y * s, x * s + y * c) for x, y in A]
    k = len(out)
    # торцы — кроме линий гиба ушек (рёбра 1 и 7 рукава)
    walls = [i for i in range(k) if i % 14 not in (1, 7)]
    holes = [(0, 0, 4, 6)] + [(x, y, 3, 6) for x, y in ((57.5, 0), (-57.5, 0), (0, 57.5), (0, -57.5))]
    sh = [(sx * 29, sy * 57.5, 2.25, 6) for sx in (-1, 1) for sy in (-1, 1)] + [(sy * 57.5, sx * 29, 2.25, 6) for sx in (-1, 1) for sy in (-1, 1)] if small_holes else []
    p.sheet('Crab', (0, 0, t), X, Y, out, holes + [ngon(*h) if abs(abs(h[0]) - 29) > 1 and abs(abs(h[1]) - 29) > 1 else ngon(h[0] * (28 / 29 if abs(h[0]) == 29 else 1), h[1] * (28 / 29 if abs(h[1]) == 29 else 1), 2.0, 6) for h in sh], t, walls, sc_holes=holes)
    for sx in (-1, 1):
        for sy in (-1, 1):
            r = math.sqrt(0.5); u = (r, -r * sx * sy, 0); p.roof('Crab', (sx * 38 * r, sy * 38 * r, t), u, dhlib.cross(Z, u), 51, 4, 1.0)
    for q in range(4):
        c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][q]
        R = lambda v: (v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2])
        for sg in (-1, 1):
            # отогнутое ушко: лист в плоскости y = ±b, конец R5 — фаской
            e = [(52.5, 0), (52.5, -11.4), (55.3, -14.6), (59.7, -14.6), (62.5, -11.4), (62.5, 0)]
            o = R((0, sg * b, t))
            u = R((sg * -1, 0, 0)); pts = [(-sg * x, z) for x, z in e]
            if dhlib.area2(pts) < 0: pts = pts[::-1]
            # нормаль u × Z наружу: u = (−sg, 0) → (−sg,0,0) × Z = (0, sg, 0)
            n = len(pts); w = [i for i in range(n) if abs(pts[i][0] - pts[(i + 1) % n][0]) < 1e-9]
            p.sheet('Crab', o, u, Z, pts, (), t, w)
            if screws: screw(p, 'Screw', R((57.5, sg * b, -9.0 + t)), R((0, sg, 0)))
            # защёлки внутри профиля: стенка на 24, полка на −5,5 до 29, скос назад к 24,25
            for x0, x1, zb, yb, cut in ((65, 74, -13.2, 24.25, 0), (40.3, 50.3, -10.6, 25.9, 2)):
                L = [R((x, sg * y, z)) for y, z in ((24, 0), (24, -5.5), (29, -5.5), (yb, zb)) for x in (x0, x1)]
                if cut:
                    L[6], L[7] = R((x0 + cut, sg * yb, zb)), R((x1 - cut, sg * yb, zb))
                    p.quad('Crab', L[0], L[1], L[3], L[2]) if False else None
                    p.quad('Crab', L[2], L[3], L[5], L[4]); p.quad('Crab', L[4], L[5], L[7], L[6])
                else:
                    for i in (0, 2, 4): p.quad('Crab', L[i], L[i + 1], L[i + 3], L[i + 2])
                # тело SolidCraft: зигзаг-сечение толщиной 0,8, выдавленный на ширину
                y = lambda a: sg * a
                sec = [(y(24), t), (y(24), -5.5), (y(29), -5.5), (y(yb), zb), (y(yb - 0.8), zb), (y(27.4), -4.7 - 1.6), (y(23.2), -4.7 - 1.6), (y(23.2), t)]
                p.sc.append(('sheet', 'Crab', R((x1, 0, 0)), R((0, 1, 0)), Z, sec if dhlib.area2(sec) > 0 else sec[::-1], [], x1 - x0))
    # средняя ступень: крест с квадратом, ушки, рёбра светотенью не нужны
    m = 'Mid'
    cr = []
    for q in range(4):
        c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][q]
        cr += [(x * c - y * s, x * s + y * c) for x, y in ((74, -24), (74, 24), (38.5, 24), (24, 38.5))]
    p.sheet(m, (0, 0, t), X, Y, cr, (), t, (), sc=False)
    for q in range(4):
        c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][q]
        R = lambda v: (v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2])
        for sg in (-1, 1):
            p.quad(m, R((52.5, sg * 24, t)), R((62.5, sg * 24, t)), R((62.5, sg * b, t)), R((52.5, sg * b, t)))
            p.quad(m, R((52.5, sg * b, t)), R((62.5, sg * b, t)), R((61, sg * b, -14)), R((54, sg * b, -14)))
    return p


ROW_A, ROW_B, PITCH, LEG = 27.75, 23.5, 9.75, 120     # промер чертежа: ряды Ø4 от линии гиба, шаг; лапка (300 − 60) / 2


def hanger(nh=4):
    """Прямой подвес, согнутый в П: z = 0 — плоскость плиты, лапки в +Z (программа обрезает их по отступу). ЧЕРТЁЖ: 300 × 30, 60 / 92, Ø6 ×4 на 46 и 78, Ø4 ×40; толщина 1 — модель Knauf №2.
    ПРОМЕР: паз 24 × 4, зубцы обеих кромок — на x нижнего ряда отверстий, глубина 4,5, раствор 4,6, Рёбра вдоль основания — фото, оценка (высота 1,2, 4 шир.)."""
    p = Part(); t = 1.0
    slot = [(-12, 0), (-10.5, -2), (10.5, -2), (12, 0), (10.5, 2), (-10.5, 2)]
    # основание: видимая сторона — к плите (z = 0); нормаль −Z
    p.sheet('Hanger', (0, 0, 0), Y, X, [(-15, -30), (15, -30), (15, 30), (-15, 30)], [[(y, x) for x, y in slot]], t, (1, 3),
            sc_holes=[(0, -23, 3), (0, 23, 3), [(y, x) for x, y in slot]])       # Ø6 на ±23 закрыты головками дюбелей: в сетке не режутся
    for s in (-1, 1):
        p.roof('Hanger', (0, s * 11, t), X, Y, 52, 4, 1.2)
        ear = [(-7, 0), (7, 0), (7, 12), (0, 14.5), (-7, 12)]
        p.sheet('Hanger', (s * 30, 0, 0), (0, s, 0) if s < 0 else (0, 1, 0), (s, 0, 0), ear, [(0, 9, 3, 6)], t, ())
        def edge(zs):
            r = []
            for z in zs: r += [(15, z - 2.3), (10.5, z), (15, z + 2.3)]
            return r
        zs = [ROW_B + PITCH * i for i in range(10)]
        R = edge(zs)
        out = [(8.5, 0), (15, 0)] + R + [(14, LEG), (-14, LEG)] + [(-y, z) for y, z in R[::-1]] + [(-15, 0), (-8.5, 0), (-8.5, 16), (8.5, 16)]
        holes = [(6.5, ROW_A + PITCH * i, 2, nh, 0) for i in range(10)] + [(-6.5, ROW_B + PITCH * i, 2, nh, 0) for i in range(10)]
        u = (0, s, 0)
        if s < 0: out = [(-y, z) for y, z in out][::-1]; holes = [(-h[0],) + h[1:] for h in holes]
        n = len(out); w = [i for i in range(n) if out[i][1] == out[(i + 1) % n][1] == LEG]
        p.sheet('Hanger', (s * 30, 0, 0), u, Z, out, holes, t, w)
        m = 'Mid'
        p.quad(m, (s * 30, -13.5, 0), (s * 30, 13.5, 0), (s * 30, 13.5, LEG), (s * 30, -13.5, LEG))
        p.quad(m, (s * 30, -7, 0), (s * 30, 7, 0), (s * 44.5, 7, 0), (s * 44.5, -7, 0))
    p.quad('Mid', (-30, -15, 0), (30, -15, 0), (30, 15, 0), (-30, 15, 0))
    return p


def clamp():
    """Подвес с зажимом (схемы таблицы ТУ). z = 0 — низ головки; ось X — вдоль профиля, ось тяги — x = 0. ТАБЛИЦА: 98 × 60, 0,9 / 0,6. ПРОМЕР двух видов (по 98 вдоль и 60 поперёк):
    пластина до z = 83, корпус 30,8 шир., прорези 4 × 60 на ±11,3, плечо на 28,5, паз под отгиб профиля z 20,6…23 до ±24, торец головки 29,4; крюк 10 × 28;
    пружина — полоса 15 шир.: прижата на z 53,4…78,8, крылья до z 98 и 34 с выносом 18; отверстия крыльев под тягу — на z 87,8 и 44 при выносе 8,5 от пластины."""
    p = Part(); t = 0.9; x0 = -9.4 + t       # видимая плоскость пластины (к тяге); тяга в 8,5 от неё
    half = [(14.7, 0), (24, 9), (29, 20.6), (24, 20.6), (24, 23), (29.3, 23), (29.3, 28.5), (19, 30), (15.4, 35), (15.4, 79.5), (12, 83)]
    out = half + [(-y, z) for y, z in half[::-1]]
    slots = [[(s * 11.3 - 2, 20), (s * 11.3 + 2, 20), (s * 11.3 + 2, 78), (s * 11.3 - 2, 78)] for s in (-1, 1)]
    n = len(out)
    p.sheet('Clamp', (x0, 0, 0), Y, Z, out, slots, t, [i for i in range(n) if i != n - 1])
    p.sheet('Clamp', (x0, 0, 0), Y, (-1, 0, 0), [(-14.7, 0), (14.7, 0), (13, 10), (-13, 10)], (), t, (1, 3))
    p.sheet('Clamp', (x0 - 10, 0, 0), Y, Z, [(-13, 0), (13, 0), (13, 28), (-13, 28)], (), t, (1, 2, 3))
    S = 'Spring'; w = 7.5; xs = x0 + 0.6
    p.sheet(S, (xs, 0, 53.4), Y, Z, [(-w, 0), (w, 0), (w, 25.4), (-w, 25.4)], [(0, 12.5, 3.35, 6)], 0.6, (1, 3), SPRING)
    for z0, sg, dz in ((78.8, 1, 19.2), (53.4, -1, 19.4)):
        L = math.hypot(18, dz); v = (18 / L, 0, sg * dz / L); u = (0, sg, 0)
        # крыло уходит от пластины; отверстие под тягу Ø4 — там, где ось тяги пересекает крыло
        zc = (0 - xs) / (18 / L)
        p.sheet(S, (xs, 0, z0), u, v, [(-w, 0), (w, 0), (w, L - 4), (3.5, L), (-3.5, L), (-w, L - 4)], [(0, zc, 2.3, 6)], 0.6, (1, 2, 3, 4, 5), SPRING)
    q = 'Mid'
    m = [(14.7, 0), (29, 19), (29, 28.5), (15.4, 32), (15.4, 83)]
    p.sheet(q, (x0, 0, 0), Y, Z, m + [(-y, z) for y, z in m[::-1]], (), t, (), sc=False)
    p.quad(q, (x0, -14, 0), (x0, 14, 0), (x0 - 10, 14, 0), (x0 - 10, -14, 0)); p.quad(q, (x0 - 10, -13, 0), (x0 - 10, 13, 0), (x0 - 10, 13, 28), (x0 - 10, -13, 28))
    for z0, z1 in ((78.8, 98), (53.4, 34)): p.quad(q, (xs, -w, z0), (xs, w, z0), (xs + 18, w * 0.7, z1), (xs + 18, -w * 0.7, z1), SPRING)
    return p


def rod(n=6, k=8):
    """Тяга Ø4 с ушком 17 × 21 (чертёж таблицы, промер): ушко + отрезок 50, ось Z, ушко сверху (z 50…71). Путь — как у тела SolidCraft rod_eye (tools/sc-profiles.py), дуга из k звеньев."""
    p = Part(); r = 2.0; Rc = 6.5; cu = 8.5; H = 21.0
    P1, E = (H, 0.0), (H - 1.4, 4.2)
    def tan(P, s):
        dx, dy = P[0] - cu, P[1]; return math.atan2(dy, dx) + s * math.acos(Rc / math.hypot(dx, dy))
    a, b = tan(P1, -1), tan(E, 1) - 2 * math.pi
    pts = [(H + 50, 0.0), P1] + [(cu + Rc * math.cos(a + (b - a) * i / k), Rc * math.sin(a + (b - a) * i / k)) for i in range(k + 1)] + [E]
    path = [(v, 0, 50 + H - u) for u, v in pts]
    p.tube('Rod', path, r, n, '#9aa1a9', (False, True))
    p.tube('Mid', [(0, 0, 0), (0, 0, 50), (-6, 0, 60), (0, 0, 69), (6, 0, 60), (0, 0, 50)], r, 3, '#9aa1a9', (False, False))
    return p


def cross2():
    """Соединитель двухуровневый ПП 60×27 (крестовина). z = 0 — плоскость стыка (верх нижнего профиля = низ верхнего), верхний профиль вдоль X, нижний вдоль Y.
    ИСТОЧНИК ЧИСЕЛ: soundguard.ru, арт. 190800 — развёртка 146 × 58, 0,9 мм, 0,048 кг. Основание обнимает верхний ПП (60 + 2 × 0,9), ноги (146 − 61,8) / 2 = 42,1 — вычислено; крюки 58 заходят под отгибы
    нижнего ПП (просвет 48), талия 42. Форма — фото Knauf Kreuzverbinder (toom.de, арт. 3153920), оценка: овал 26 × 9, рёбра, окно с язычком, талия."""
    p = Part(); t = 0.9; b = 30 + t; zt = 27 + t; zb = zt - 42.1
    top = [(-29, -b), (-14, -b), (-14, -22), (14, -22), (14, -b), (29, -b), (29, b), (14, b), (14, 22), (-14, 22), (-14, b), (-29, b)]
    oval = [(-4.5, -9), (0, -13), (4.5, -9), (4.5, 9), (0, 13), (-4.5, 9)]
    p.sheet('Cross', (0, 0, zt), X, Y, top, [oval], t, (1, 2, 3, 5, 7, 8, 9, 11))
    for x in (-21, 21): p.roof('Cross', (x, 0, zt), Y, X, 58, 5, 1.2)
    for y in (-18, 18): p.roof('Cross', (0, y, zt), X, Y, 38, 4, 1.2)
    for s in (-1, 1):
        h = [(29, 0), (29, -4), (22.5, -14), (21, -24), (21.5, -31.5), (24, -34.5), (26.5, -34), (26.8, -31.5), (29, -31.5), (29, -36), (25.5, -41), (20, -42.1)]
        o = [(x, z) for x, z in h]
        pts = [(14, 0), (14, -18), (-14, -18), (-14, 0)] + [(-x, z) for x, z in o] + o[::-1]
        if s < 0: pts = [(-x, z) for x, z in pts][::-1]
        pts = pts if dhlib.area2(pts) > 0 else pts[::-1]
        n = len(pts); W = [i for i in range(n) if not (pts[i][1] == 0 and pts[(i + 1) % n][1] == 0) and not (abs(pts[i][0]) == 14 or abs(pts[(i + 1) % n][0]) == 14)]
        p.sheet('Cross', (0, s * b, zt), (-s, 0, 0), Z, pts, (), t, W)
        # пружинный язычок в окне: от низа окна вверх, отогнут наружу
        q = lambda x, dy, z: (x, s * (b + dy), zt + z)
        p.quad('Cross', q(-7, 0, -18), q(7, 0, -18), q(8, 0.8, -6), q(-8, 0.8, -6)); p.quad('Cross', q(-8, 0.8, -6), q(8, 0.8, -6), q(8, 5, 2), q(-8, 5, 2))
        p.sc.append(('sheet', 'Cross', (0, s * b, zt), (-s, 0, 0), Z, [(-7, -18), (7, -18), (7, -2), (-7, -2)], [], t))
        m = [(-29, 0), (-21.5, -14), (-21, -30), (-29, -32), (-24, -42), (24, -42), (29, -32), (21, -30), (21.5, -14), (29, 0)]
        p.sheet('Mid', (0, s * b, zt), X, Z, m, (), t, (), sc=False)
    p.quad('Mid', (-29, -b, zt), (29, -b, zt), (29, b, zt), (-29, b, zt))
    return p


def fasteners():
    """Крепёж: головка в нуле, ось +Z — от поверхности к зрителю, стержень уходит в −Z. LN 3,5×9 (название Knauf), дюбель 6×40 (название строки спецификации); размеры головок — фото, оценка."""
    p = Part()
    p.turn('LN', (0, 0, 0), Z, [(3.6, 0), (2.4, 2.4)], 6, BLACK, sc=LN_SC)
    p.turn('Anchor', (0, 0, 0), Z, [(3, -40), (3, 0)], 6, ZINC, cap=False)
    p.turn('Anchor', (0, 0, 0), Z, [(5.5, 0), (4, 2.2)], 6, ZINC)
    p.turn('Nail', (0, 0, 0), Z, [(3, -40), (3, 0)], 6, '#d8d9d6', cap=False)
    p.turn('Nail', (0, 0, 0), Z, [(5, 0), (4, 1.5)], 6, '#d8d9d6')
    p.quad('Mid', (3.4, 0, 1.6), (0, 3.4, 1.6), (-3.4, 0, 1.6), (0, -3.4, 1.6), BLACK)
    return p


MODELS = {'crab-pp': (crab, 'Краб ПП 60×27, установлен'), 'hanger-u': (hanger, 'Подвес прямой, П'), 'clamp-hanger': (clamp, 'Подвес с зажимом'),
          'rod-eye': (rod, 'Тяга с ушком'), 'cross-2l': (cross2, 'Соединитель двухуровневый'), 'fasteners': (fasteners, 'Крепёж')}

if __name__ == '__main__':
    base = os.path.abspath(sys.argv[1])
    for ident, (fn, name) in MODELS.items():
        p = fn(); d = f'{base}/{ident}'
        p.write(d, name)
        print(name, {m: p.count(m) for m in p.B})
        if '--no-sc' not in sys.argv and p.sc: p.solid(d, base)
    for name, p in (('hanger-hex', hanger(6)), ('crab-ear-holes', crab(True, True))):      # варианты для снимков рядом, в библиотеку не ставятся
        p.write(f'{base}/variant-{name}', name); print('вариант', name, {m: p.count(m) for m in p.B})
