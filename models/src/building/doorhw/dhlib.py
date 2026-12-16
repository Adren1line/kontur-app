"""Помощники построения дверной фурнитуры (dh1; сведено из dh1 + fh1 + fl1, dhf1): один контур даёт два выхода.
  1) SolidCraft: эскиз + выдавливание / цилиндр -> source.sc и model.step (модель владельцу и для перестройки);
  2) сетка для Контура: призмы из контуров (ушная триангуляция с отверстиями), цилиндры и тела вращения — фиксированное число сегментов
     (>= 24 на окружность, по хорде <= 1/50 диаметра), без прореживания. Адаптивный export_obj SolidCraft на плоских деталях даёт тысячи
     треугольников и плавающие окружности (ловушка навыка solidcraft) — для библиотеки не годится.
Нормаль плоскости эскиза: PL[nrm] = (x_dir, y_dir); мир = u*x_dir + v*y_dir + w*нормаль."""
import math, os
import solidcraft as sc

WORK = '/home/claude/sc/dh1'
PL = {'+Z': ([1, 0, 0], [0, 1, 0]), '-Z': ([0, 1, 0], [1, 0, 0]),
      '+Y': ([0, 0, 1], [1, 0, 0]), '-Y': ([1, 0, 0], [0, 0, 1]),
      '+X': ([0, 1, 0], [0, 0, 1]), '-X': ([0, 0, 1], [0, 1, 0])}


def cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def rd(x):
    return round(float(x), 6)


def seg_for(r, chord_frac=0.02, lo=24, hi=96):
    """Число сегментов окружности радиуса r: хорда (стрела) <= 2*r*chord_frac, не меньше lo."""
    s = 2 * r * chord_frac
    n = math.ceil(math.pi / math.acos(max(-1, min(1, 1 - s / r)))) if s < r else lo
    return max(lo, min(hi, n))


class Path:
    """Набор отрезков и дуг (2D). emit() — в эскиз SolidCraft; pts() — замкнутая ломаная для сетки."""

    def __init__(self):
        self.segs = []

    def line(self, a, b):
        if math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-9:
            self.segs.append(('L', tuple(a), tuple(b)))
        return self

    def arc_c(self, c, a, b, ccw=True):
        a0 = math.atan2(a[1] - c[1], a[0] - c[0])
        a1 = math.atan2(b[1] - c[1], b[0] - c[0])
        if ccw:
            while a1 <= a0 + 1e-12:
                a1 += 2 * math.pi
        else:
            while a1 >= a0 - 1e-12:
                a1 -= 2 * math.pi
        self.segs.append(('A', tuple(c), math.hypot(a[0] - c[0], a[1] - c[1]), a0, a1))
        return self

    def arc3(self, a, b, m):
        ax, ay, bx, by, mx, my = a[0], a[1], b[0], b[1], m[0], m[1]
        dd = 2 * (ax * (by - my) + bx * (my - ay) + mx * (ay - by))
        ux = ((ax * ax + ay * ay) * (by - my) + (bx * bx + by * by) * (my - ay) + (mx * mx + my * my) * (ay - by)) / dd
        uy = ((ax * ax + ay * ay) * (mx - bx) + (bx * bx + by * by) * (ax - mx) + (mx * mx + my * my) * (bx - ax)) / dd
        ccw = (mx - ax) * (by - my) - (my - ay) * (bx - mx) > 0
        return self.arc_c((ux, uy), a, b, ccw)

    def circle(self, c, r):
        self.segs.append(('C', tuple(c), r))
        return self

    @staticmethod
    def _ends(s):
        if s[0] == 'L':
            return s[1], s[2]
        c, r, a0, a1 = s[1], s[2], s[3], s[4]
        return (c[0] + r * math.cos(a0), c[1] + r * math.sin(a0)), (c[0] + r * math.cos(a1), c[1] + r * math.sin(a1))

    def emit(self, d):
        for s in self.segs:
            if s[0] == 'L':
                d.cmd.sketch.line(points=[[rd(s[1][0]), rd(s[1][1])], [rd(s[2][0]), rd(s[2][1])]])
            elif s[0] == 'C':
                d.cmd.sketch.circle.center(center=[rd(s[1][0]), rd(s[1][1])], diameter=rd(2 * s[2]))
            else:
                a, b = self._ends(s)
                d.cmd.sketch.arc.center_point(center=[rd(s[1][0]), rd(s[1][1])], start=[rd(a[0]), rd(a[1])], end=[rd(b[0]), rd(b[1])], clockwise=s[4] < s[3])

    def pts(self, frac=0.02):
        """Замкнутая ломаная без повтора первой точки; дуги по шагу, дающему стрелу <= 2*r*frac (не менее 24 звеньев на полный круг)."""
        if self.segs and self.segs[0][0] == 'C':
            c, r = self.segs[0][1], self.segs[0][2]
            n = seg_for(r, frac)
            return [(c[0] + r * math.cos(2 * math.pi * k / n), c[1] + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        rest = list(self.segs)
        cur = rest.pop(0)
        chain = [(cur, False)]
        end = self._ends(cur)[1]
        while rest:
            for i, s in enumerate(rest):
                a, b = self._ends(s)
                if math.hypot(a[0] - end[0], a[1] - end[1]) < 1e-6:
                    chain.append((s, False)); rest.pop(i); end = b; break
                if math.hypot(b[0] - end[0], b[1] - end[1]) < 1e-6:
                    chain.append((s, True)); rest.pop(i); end = a; break
            else:
                raise ValueError('контур не замкнут: ' + str(end))
        out = []
        for s, rev in chain:
            if s[0] == 'L':
                out.append(s[2] if rev else s[1])
            else:
                c, r, a0, a1 = s[1], s[2], s[3], s[4]
                step = 2 * math.pi / seg_for(r, frac)
                k = max(1, math.ceil(abs(a1 - a0) / step - 1e-9))
                for j in range(k):
                    t = (j / k) if not rev else (1 - j / k)
                    a = a0 + (a1 - a0) * t
                    out.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a)))
        return out


# ---------------------------------------------------------------- готовые контуры
def poly(pts):
    P = Path()
    for i in range(len(pts)):
        P.line(pts[i], pts[(i + 1) % len(pts)])
    return P


def rect(x0, y0, x1, y1):
    return poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


def circ(c, dia):
    return Path().circle(c, dia / 2)


def rrect(x0, y0, x1, y1, r):
    P = Path()
    P.line((x0 + r, y0), (x1 - r, y0)).arc_c((x1 - r, y0 + r), (x1 - r, y0), (x1, y0 + r))
    P.line((x1, y0 + r), (x1, y1 - r)).arc_c((x1 - r, y1 - r), (x1, y1 - r), (x1 - r, y1))
    P.line((x1 - r, y1), (x0 + r, y1)).arc_c((x0 + r, y1 - r), (x0 + r, y1), (x0, y1 - r))
    P.line((x0, y1 - r), (x0, y0 + r)).arc_c((x0 + r, y0 + r), (x0, y0 + r), (x0 + r, y0))
    return P


def stadium_v(cx, y0, y1, w):
    """Вертикальная «таблетка»: ширина w, от y0 до y1, концы — полуокружности."""
    r = w / 2
    P = Path()
    P.line((cx + r, y0 + r), (cx + r, y1 - r)).arc_c((cx, y1 - r), (cx + r, y1 - r), (cx - r, y1 - r))
    P.line((cx - r, y1 - r), (cx - r, y0 + r)).arc_c((cx, y0 + r), (cx - r, y0 + r), (cx + r, y0 + r))
    return P


def stadium_h(cy, x0, x1, w):
    r = w / 2
    P = Path()
    P.line((x0 + r, cy - r), (x1 - r, cy - r)).arc_c((x1 - r, cy), (x1 - r, cy - r), (x1 - r, cy + r))
    P.line((x1 - r, cy + r), (x0 + r, cy + r)).arc_c((x0 + r, cy), (x0 + r, cy + r), (x0 + r, cy - r))
    return P


# ---------------------------------------------------------------- триангуляция (ушная, с отверстиями)
def area2(P):
    return 0.5 * sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P)))


def _inside_tri(a, b, c, p):
    def s(p1, p2, p3):
        return (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1])
    d1, d2, d3 = s(p, a, b), s(p, b, c), s(p, c, a)
    return (d1 > 1e-9 and d2 > 1e-9 and d3 > 1e-9) or (d1 < -1e-9 and d2 < -1e-9 and d3 < -1e-9)


def _seg_hit(p1, p2, p3, p4):
    def o(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    d1, d2, d3, d4 = o(p3, p4, p1), o(p3, p4, p2), o(p1, p2, p3), o(p1, p2, p4)
    return ((d1 > 1e-12 and d2 < -1e-12) or (d1 < -1e-12 and d2 > 1e-12)) and ((d3 > 1e-12 and d4 < -1e-12) or (d3 < -1e-12 and d4 > 1e-12))


def _pip(p, poly_):
    c = False
    n = len(poly_)
    for i in range(n):
        a, b = poly_[i], poly_[(i + 1) % n]
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]:
            c = not c
    return c


def triangulate(outer, holes, spacing=3.0):
    """Контур outer с отверстиями holes -> (точки, треугольники). Delaunay (scipy) по контурам с дроблением длинных рёбер; треугольники вне материала
    отбрасываются по центроиду; все рёбра контуров обязаны остаться в сетке (иначе шаг дробления уменьшается вдвое)."""
    import numpy as np
    from scipy.spatial import Delaunay
    for attempt in range(8):
        P, E = [], set()
        for ring in [outer] + list(holes):
            base = len(P)
            m = len(ring)
            idx = []
            for i in range(m):
                a, b = ring[i], ring[(i + 1) % m]
                k = max(1, math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / spacing))
                for t in range(k):
                    idx.append(len(P)); P.append((a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k))
            for i in range(len(idx)):
                E.add(frozenset((idx[i], idx[(i + 1) % len(idx)])))
        tri = Delaunay(np.array(P))
        have = set()
        keep = []
        for sidx in tri.simplices:
            a, b, c = (int(v) for v in sidx)
            cx, cy = (P[a][0] + P[b][0] + P[c][0]) / 3, (P[a][1] + P[b][1] + P[c][1]) / 3
            if not _pip((cx, cy), outer) or any(_pip((cx, cy), h) for h in holes):
                continue
            keep.append((a, b, c))
            for e in ((a, b), (b, c), (c, a)):
                have.add(frozenset(e))
        if E <= have:
            return P, keep
        spacing /= 2
    raise ValueError('триангуляция не сошлась')


# ---------------------------------------------------------------- сетка тел
class Mesh:
    """Тела: имя -> (вершины, треугольники). Обмотка граней выбирается по ожидаемой наружной нормали."""

    def __init__(self):
        self.bodies = {}

    def body(self, name):
        return self.bodies.setdefault(name, ([], []))

    @staticmethod
    def tri(B, a, b, c, nexp):
        V, T = B
        A, Bq, C = V[a], V[b], V[c]
        u = (Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2])
        v = (C[0] - A[0], C[1] - A[1], C[2] - A[2])
        n = cross(u, v)
        if n[0] * nexp[0] + n[1] * nexp[1] + n[2] * nexp[2] < 0:
            b, c = c, b
        T.append((a, b, c))

    def write(self, path, header='# Kontur door hardware meshes (dhlib.py): fixed segments, no decimation'):
        out, voff = [header], 0
        for name, (V, T) in self.bodies.items():
            if not T:
                continue
            out.append('o ' + name)
            out += ['v %.5f %.5f %.5f' % v for v in V]
            out += ['f %d %d %d' % (a + 1 + voff, b + 1 + voff, c + 1 + voff) for a, b, c in T]
            voff += len(V)
        open(path, 'w').write('\n'.join(out) + '\n')

    def tris(self, name=None):
        return sum(len(T) for n, (V, T) in self.bodies.items() if name is None or n == name)


class Ctx:
    """Контекст построения: проект SolidCraft + сетка. Каждый вызов строит и тело SolidCraft, и тело сетки."""

    def __init__(self, work=WORK):
        os.makedirs(work, exist_ok=True)
        self.d = sc.headless(allow_paths=[work])
        self.M = Mesh()
        self.n = 0

    # --- призма: контур + отверстия, на плоскости нормали nrm со смещением off, толщина dist вдоль нормали (flip — против)
    def prism(self, name, nrm, off, dist, outer, holes=(), flip=False, op='new', targets=None, mesh=True, frac=0.02):
        d = self.d
        xd, yd = PL[nrm]
        nv = cross(xd, yd)
        self.n += 1
        d.cmd.sketch.create(plane={'origin': [rd(off * c) for c in nv], 'x_dir': xd, 'y_dir': yd}, name='sk%d' % self.n)
        outer.emit(d)
        for h in holes:
            h.emit(d)
        d.cmd.sketch.finish()
        a = dict(distance=rd(dist), operation=op)
        if op != 'cut':
            a['body_name'] = name
        if targets:
            a['targets'] = targets
        if flip:
            a['direction'] = 'negative'
        d.cmd.solid.extrude(**a)
        if mesh and op != 'cut':
            self.mesh_prism(name, nrm, off, dist, outer, holes, flip, frac)

    def mesh_prism(self, name, nrm, off, dist, outer, holes=(), flip=False, frac=0.02):
        xd, yd = PL[nrm]
        nv = cross(xd, yd)
        s = -1 if flip else 1
        w0, w1 = off, off + s * dist

        def W(p, w):
            return (p[0] * xd[0] + p[1] * yd[0] + w * nv[0], p[0] * xd[1] + p[1] * yd[1] + w * nv[1], p[0] * xd[2] + p[1] * yd[2] + w * nv[2])
        O = outer.pts(frac)
        if area2(O) < 0:
            O = O[::-1]
        H = []
        for h in holes:
            q = h.pts(frac)
            if area2(q) > 0:
                q = q[::-1]
            H.append(q)
        P, tris = triangulate(O, H)
        B = self.M.body(name)
        for (w, sg) in ((w0, -s), (w1, s)):              # низ (внешняя нормаль −s·n) и верх (s·n)
            base = len(B[0])
            B[0].extend(W(p, w) for p in P)
            for a, b, c in tris:
                Mesh.tri(B, base + a, base + b, base + c, tuple(sg * v for v in nv))
        for ring in [O] + H:                              # стенки; материал слева от ребра
            m = len(ring)
            base = len(B[0])
            for p in ring:
                B[0].append(W(p, w0)); B[0].append(W(p, w1))
            for i in range(m):
                j = (i + 1) % m
                dx, dy = ring[j][0] - ring[i][0], ring[j][1] - ring[i][1]
                nu = (dy, -dx)                           # вправо от хода = наружу от материала
                nexp = (nu[0] * xd[0] + nu[1] * yd[0], nu[0] * xd[1] + nu[1] * yd[1], nu[0] * xd[2] + nu[1] * yd[2])
                a0, a1, b0, b1 = base + 2 * i, base + 2 * i + 1, base + 2 * j, base + 2 * j + 1
                Mesh.tri(B, a0, b0, b1, nexp)
                Mesh.tri(B, a0, b1, a1, nexp)

    # --- тело вращения: профиль (r, s) замкнут, ось через точку c вдоль направления ax ('X' / 'Y' / 'Z')
    def lathe(self, name, ax, c, prof, segs=None, op='new', mesh=True, frac=0.02):
        d = self.d
        rmax = max(r for r, s in prof)
        N = segs or seg_for(rmax, frac)
        e = {'X': ([0, 1, 0], [1, 0, 0]), 'Y': ([0, 0, 1], [0, 1, 0]), 'Z': ([1, 0, 0], [0, 0, 1])}[ax]
        # эскиз в плоскости, содержащей ось: u — радиус (вдоль e0), v — вдоль оси
        u_dir, v_dir = {'X': ([0, 1, 0], [1, 0, 0]), 'Y': ([0, 0, 1], [0, 1, 0]), 'Z': ([1, 0, 0], [0, 0, 1])}[ax]
        self.n += 1
        d.cmd.sketch.create(plane={'origin': [rd(c[0]), rd(c[1]), rd(c[2])], 'x_dir': u_dir, 'y_dir': v_dir}, name='sk%d' % self.n)
        poly(prof).emit(d)
        d.cmd.sketch.finish()
        d.cmd.solid.revolve(axis='y', angle=360, body_name=name, operation=op)
        if mesh:
            self.mesh_lathe(name, ax, c, prof, N)

    def mesh_lathe(self, name, ax, c, prof, N):
        u_dir, v_dir = {'X': ([0, 1, 0], [1, 0, 0]), 'Y': ([0, 0, 1], [0, 1, 0]), 'Z': ([1, 0, 0], [0, 0, 1])}[ax]
        w_dir = cross(u_dir, v_dir)
        P = list(prof)
        sg = 1 if area2(P) > 0 else -1
        B = self.M.body(name)
        n = len(P)
        base = len(B[0])
        for (r, s) in P:
            for k in range(N):
                t = 2 * math.pi * k / N
                ct, st = math.cos(t), math.sin(t)
                B[0].append(tuple(c[i] + r * ct * u_dir[i] + r * st * w_dir[i] + s * v_dir[i] for i in range(3)))
        for i in range(n):
            j = (i + 1) % n
            (r0, s0), (r1, s1) = P[i], P[j]
            if abs(r0) < 1e-9 and abs(r1) < 1e-9:
                continue
            dr, ds = r1 - r0, s1 - s0
            for k in range(N):
                k2 = (k + 1) % N
                a0, a1, b0, b1 = base + i * N + k, base + i * N + k2, base + j * N + k, base + j * N + k2
                tm = 2 * math.pi * (k + 0.5) / N
                # наружу от материала: справа от хода в (r, s) при обходе против часовой
                nr, ns = sg * ds, -sg * dr
                nexp = tuple(nr * (math.cos(tm) * u_dir[q] + math.sin(tm) * w_dir[q]) + ns * v_dir[q] for q in range(3))
                if abs(r0) < 1e-9:
                    Mesh.tri(B, a0, b0, b1, nexp)
                elif abs(r1) < 1e-9:
                    Mesh.tri(B, a0, a1, b0, nexp)
                else:
                    Mesh.tri(B, a0, a1, b1, nexp); Mesh.tri(B, a0, b1, b0, nexp)

    def cyl(self, name, ax, c, dia, h0, h1, segs=None, frac=0.02):
        """Цилиндр Ø dia по оси ax от s=h0 до s=h1 (центр оси c)."""
        r = dia / 2
        self.lathe(name, ax, c, [(0, h0), (r, h0), (r, h1), (0, h1)], segs, frac=frac)

    def save(self, base, obj=True):
        self.d.cmd.file.save_as(path=base + '.sc')
        self.d.cmd.file.export(path=base + '.step', format='step')
        if obj:
            self.M.write(base + '.obj')


# ================================================================ fh1: кромки без булевых операций (слои по толщине)
# Одно кольцо контура = ломаная с материалом слева (наружный контур против часовой, отверстия по часовой). Профиль кромки кольца —
# список уровней [(w, inset)] снизу вверх: inset > 0 — смещение кольца в материал (фаска, скругление, зенковка). Стенки — полосы между
# уровнями, торцы — триангуляция колец последних уровней. «Полоса-охрана» (guard) — ещё один уровень на том же w: сглаживание программы
# (усреднение нормалей по позициям при угле < 57°) иначе размазывает тень фаски по всему торцу.
GUARD = 0.16


def arc_n(r):
    """Число сегментов на полный круг для дуги радиуса r (окружности отверстий и тел вращения — не меньше 24)."""
    if r <= 0.8:
        return 8
    if r <= 1.6:
        return 12
    if r <= 3.0:
        return 16
    if r <= 5.0:
        return 24
    return 32


def ring_pts(path, n=None, full=24):
    """Path -> замкнутая ломаная. n — сегментов на полный круг для всех дуг (иначе arc_n по радиусу); полная окружность — не меньше full."""
    if path.segs and path.segs[0][0] == 'C':
        c, r = path.segs[0][1], path.segs[0][2]
        k = max(full, n or arc_n(r))
        return [(c[0] + r * math.cos(2 * math.pi * i / k), c[1] + r * math.sin(2 * math.pi * i / k)) for i in range(k)]
    rest = list(path.segs)
    cur = rest.pop(0)
    chain = [(cur, False)]
    end = Path._ends(cur)[1]
    while rest:
        for i, s in enumerate(rest):
            a, b = Path._ends(s)
            if math.hypot(a[0] - end[0], a[1] - end[1]) < 1e-6:
                chain.append((s, False)); rest.pop(i); end = b; break
            if math.hypot(b[0] - end[0], b[1] - end[1]) < 1e-6:
                chain.append((s, True)); rest.pop(i); end = a; break
        else:
            raise ValueError('контур не замкнут: ' + str(end))
    out = []
    for s, rev in chain:
        if s[0] == 'L':
            out.append(s[2] if rev else s[1])
        else:
            c, r, a0, a1 = s[1], s[2], s[3], s[4]
            step = 2 * math.pi / (n or arc_n(r))
            k = max(1, math.ceil(abs(a1 - a0) / step - 1e-6))
            for j in range(k):
                t = (j / k) if not rev else (1 - j / k)
                a = a0 + (a1 - a0) * t
                out.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a)))
    res = []
    for p in out:
        if not res or math.hypot(res[-1][0] - p[0], res[-1][1] - p[1]) > 1e-7:
            res.append(p)
    if len(res) > 1 and math.hypot(res[0][0] - res[-1][0], res[0][1] - res[-1][1]) < 1e-7:
        res.pop()
    return res


def ring_offset(P, d):
    """Смещение замкнутой ломаной в сторону материала (влево от хода) на d: вершина — по биссектрисе (стык «на ус»)."""
    if abs(d) < 1e-12:
        return list(P)
    n = len(P)
    out = []
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]
        u = (b[0] - a[0], b[1] - a[1]); v = (c[0] - b[0], c[1] - b[1])
        lu, lv = math.hypot(*u), math.hypot(*v)
        na = (-u[1] / lu, u[0] / lu); nb = (-v[1] / lv, v[0] / lv)
        k = 1 + na[0] * nb[0] + na[1] * nb[1]
        k = max(k, 0.25)
        out.append((b[0] + d * (na[0] + nb[0]) / k, b[1] + d * (na[1] + nb[1]) / k))
    return out


def rpoly(pts, rad=0.0):
    """Многоугольник со скруглёнными углами: rad — один радиус или список по вершинам (0 — острый угол). Возвращает Path (отрезки + дуги)."""
    n = len(pts)
    R = rad if isinstance(rad, (list, tuple)) else [rad] * n
    ends = []
    for i in range(n):
        a, b, c = pts[i - 1], pts[i], pts[(i + 1) % n]
        r = R[i]
        if r <= 1e-9:
            ends.append((b, b, None)); continue
        u = (a[0] - b[0], a[1] - b[1]); v = (c[0] - b[0], c[1] - b[1])
        lu, lv = math.hypot(*u), math.hypot(*v)
        u = (u[0] / lu, u[1] / lu); v = (v[0] / lv, v[1] / lv)
        th = math.acos(max(-1, min(1, u[0] * v[0] + u[1] * v[1])))
        t = r / math.tan(th / 2)
        if t > min(lu, lv) + 1e-9:
            raise ValueError('радиус %.2f не помещается в угол %d' % (r, i))
        p1 = (b[0] + u[0] * t, b[1] + u[1] * t); p2 = (b[0] + v[0] * t, b[1] + v[1] * t)
        bx, by = u[0] + v[0], u[1] + v[1]
        lb = math.hypot(bx, by)
        cc = (b[0] + bx / lb * r / math.sin(th / 2), b[1] + by / lb * r / math.sin(th / 2))
        ccw = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0
        ends.append((p1, p2, (cc, ccw)))
    P = Path()
    for i in range(n):
        p1, p2, arc = ends[i]
        if arc:
            P.arc_c(arc[0], p1, p2, arc[1])
        P.line(p2, ends[(i + 1) % n][0])
    return P


def bar_path(line, h, bend):
    """Контур гнутой полосы: ось — ломаная line, полуширина h, радиус гиба оси bend; концы — полуокружности радиуса h (проушины)."""
    n = len(line)
    L, R = [], []
    for i in range(n):
        p = line[i]
        if i == 0 or i == n - 1:
            a, b = (line[0], line[1]) if i == 0 else (line[-2], line[-1])
            d = (b[0] - a[0], b[1] - a[1]); l = math.hypot(*d); d = (d[0] / l, d[1] / l)
            e = (p[0] - d[0] * h, p[1] - d[1] * h) if i == 0 else (p[0] + d[0] * h, p[1] + d[1] * h)
            L.append(((e[0] - d[1] * h, e[1] + d[0] * h), h)); R.append(((e[0] + d[1] * h, e[1] - d[0] * h), h))
        else:
            a, c = line[i - 1], line[i + 1]
            u = (p[0] - a[0], p[1] - a[1]); v = (c[0] - p[0], c[1] - p[1])
            lu, lv = math.hypot(*u), math.hypot(*v)
            na = (-u[1] / lu, u[0] / lu); nb = (-v[1] / lv, v[0] / lv)
            k = 1 + na[0] * nb[0] + na[1] * nb[1]
            m = ((na[0] + nb[0]) / k, (na[1] + nb[1]) / k)
            left_turn = u[0] * v[1] - u[1] * v[0] > 0
            L.append(((p[0] + m[0] * h, p[1] + m[1] * h), bend - h if left_turn else bend + h))
            R.append(((p[0] - m[0] * h, p[1] - m[1] * h), bend + h if left_turn else bend - h))
    seq = R + L[::-1]
    return rpoly([q for q, r in seq], [r for q, r in seq])


def slot_v(cx, cy, w, h):
    """Вертикальный овал (паз) w × h с центром (cx, cy)."""
    return stadium_v(cx, cy - h / 2, cy + h / 2, w)


def slot_h(cx, cy, w, h):
    """Горизонтальный овал: длина w по X, высота h."""
    return stadium_h(cy, cx - w / 2, cx + w / 2, h)


def edge_prof(w0, w1, bot=None, top=None, guard=GUARD):
    """Профиль кромки кольца между w0 и w1. bot / top: None — острая кромка; ('c', a) — фаска a × a; ('c', a, b) — фаска: a по радиусу, b по толщине
    (зенковка); ('f', r, k) — скругление радиуса r в k шагов. guard — ширина полосы-охраны на торце (0 — без неё)."""
    def half(spec):
        if not spec:
            return [(0.0, 0.0)]
        if spec[0] == 'c':
            a = spec[1]; b = spec[2] if len(spec) > 2 else a
            lv = [(b, 0.0), (0.0, a)]
        else:
            r, k = spec[1], (spec[2] if len(spec) > 2 else 3)
            lv = [(r - r * math.sin(math.pi / 2 * j / k), r - r * math.cos(math.pi / 2 * j / k)) for j in range(k + 1)]
        if guard:
            lv.append((0.0, lv[-1][1] + guard))
        return lv                                   # (расстояние от торца, inset), от стенки к торцу
    B, T = half(bot), half(top)
    return [(w0 + d, i) for d, i in reversed(B)] + [(w1 - d, i) for d, i in T]


def mesh_volume(V, T):
    """Объём замкнутой сетки (мм³) — для сверки с телом SolidCraft."""
    s = 0.0
    for a, b, c in T:
        A, B, C = V[a], V[b], V[c]
        s += A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])
    return s / 6.0



# ================================================================ fl1: плиты с кромками (фаска / скругление / зенковка) без прореживания
def ring_offset_miter(ring, d):
    """Вариант fl1 (митра не длиннее 2·d; ring_offset — вариант fh1 с другим ограничением острых углов). Смещение замкнутой ломаной на d влево от хода (у наружного контура против часовой и у отверстия по часовой это — внутрь материала).
    Вершины сдвигаются по биссектрисе соседних звеньев (митра, не длиннее 2·d)."""
    if abs(d) < 1e-12:
        return list(ring)
    n = len(ring)
    out = []
    for i in range(n):
        p0, p1, p2 = ring[i - 1], ring[i], ring[(i + 1) % n]
        e1 = (p1[0] - p0[0], p1[1] - p0[1]); e2 = (p2[0] - p1[0], p2[1] - p1[1])
        l1 = math.hypot(*e1) or 1.0; l2 = math.hypot(*e2) or 1.0
        n1 = (-e1[1] / l1, e1[0] / l1); n2 = (-e2[1] / l2, e2[0] / l2)
        bx, by = n1[0] + n2[0], n1[1] + n2[1]
        bl = math.hypot(bx, by)
        if bl < 1e-9:
            bx, by, bl = n1[0], n1[1], 1.0
        bx, by = bx / bl, by / bl
        k = 1.0 / max(0.5, bx * n1[0] + by * n1[1])
        out.append((p1[0] + bx * d * k, p1[1] + by * d * k))
    return out


def edge_profile(w0, w1, bot=None, top=None, nf=3):
    """Профиль кромки по толщине: список (w, inset). bot / top — None | ('c', d) фаска | ('f', r) скругление (nf звеньев) у грани w0 / w1."""
    def part(tr):
        if not tr:
            return [(0.0, 0.0)]
        if tr[0] == 'c':
            return [(0.0, tr[1]), (tr[1], 0.0)]
        r = tr[1]
        return [(r * (1 - math.cos(math.pi / 2 * k / nf)), r * (1 - math.sin(math.pi / 2 * k / nf))) for k in range(nf + 1)]
    lo = [(w0 + a, i) for a, i in part(bot)]
    hi = [(w1 - a, i) for a, i in part(top)][::-1]
    if hi[0][0] - lo[-1][0] < 1e-9:          # кромки сошлись (полное скругление) — общий уровень один
        hi = hi[1:]
    return lo + hi


def seg_mid(s):
    """Точка на звене контура (середина отрезка / дуги, точка окружности) — для выбора кромки в SolidCraft."""
    if s[0] == 'L':
        return ((s[1][0] + s[2][0]) / 2, (s[1][1] + s[2][1]) / 2)
    if s[0] == 'C':
        return (s[1][0] + s[2], s[1][1])
    a = (s[3] + s[4]) / 2
    return (s[1][0] + s[2] * math.cos(a), s[1][1] + s[2] * math.sin(a))


def triangulate_lazy(outer, holes):
    """Как triangulate, но сначала без дробления рёбер (нет T-стыков со стенками), затем с шагом 40 … 1,25."""
    last = None
    for sp in (1e9, 40.0, 20.0, 10.0, 5.0, 2.5, 1.25):
        try:
            import numpy as np
            from scipy.spatial import Delaunay
            P, E = [], set()
            for ring in [outer] + list(holes):
                m = len(ring); idx = []
                for i in range(m):
                    a, b = ring[i], ring[(i + 1) % m]
                    k = max(1, math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / sp))
                    for t in range(k):
                        idx.append(len(P)); P.append((a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k))
                for i in range(len(idx)):
                    E.add(frozenset((idx[i], idx[(i + 1) % len(idx)])))
            tri = Delaunay(np.array(P))
            have, keep = set(), []
            for sidx in tri.simplices:
                a, b, c = (int(v) for v in sidx)
                cx, cy = (P[a][0] + P[b][0] + P[c][0]) / 3, (P[a][1] + P[b][1] + P[c][1]) / 3
                if not _pip((cx, cy), outer) or any(_pip((cx, cy), h) for h in holes):
                    continue
                if abs((P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0])) < 1e-9:
                    continue
                keep.append((a, b, c))
                for e in ((a, b), (b, c), (c, a)):
                    have.add(frozenset(e))
            if E <= have:
                return P, keep
        except Exception as e:      # вырожденный набор точек — пробуем мельче
            last = e
    raise ValueError('триангуляция не сошлась: %s' % last)


def plane_frame(key, xd, yd):
    """Завести произвольную плоскость эскиза (ключ для prism / slab): мир = u·xd + v·yd + w·(xd × yd)."""
    PL[key] = (list(xd), list(yd))
    return key



class Ctx2(Ctx):
    """Контекст плит и тел вращения — единый для fh1 и fl1 (после слияния веток).
    slab — два вида вызова, различаются по аргументам:
      fl1:  slab(name, nrm, w0, w1, outer, holes=(), bot=, top=, hbot=, htop=, caps=, op=, guard=, frac=, nf=, solid=, walls=)  — кромки ('c', d) / ('f', r);
            в SolidCraft кромки делают solid.chamfer / solid.fillet, в сетке — слои (edge_profile); замечания — self.warn;
      fh1:  slab(name, nrm, outer, holes=(), profs=, w=(w0, w1), caps=, op=, sc=, edges=, n=, spacing=, mesh=, under=)  — профили кромок edge_prof;
            замечания — self.log, вторая замкнутая сетка Q и сверка объёмов check().
    Признак fl1 — третий позиционный аргумент число или ключ w0=; иначе fh1. Остальное: turn (тело вращения по контуру с дугами), grid, check, save."""

    def __init__(self, work=WORK):
        super().__init__(work)
        self.warn = []                  # fl1: кромки, не построенные в SolidCraft
        self.Q = Mesh()                 # fh1: вторая, замкнутая сетка для сверки объёмов
        self.log = []                   # fh1: журнал SolidCraft

    def slab(self, name, nrm, *args, **kw):
        """Плита: вид вызова fl1 (w0, w1, outer …) или fh1 (outer, holes, profs= …) — см. docstring класса."""
        if 'w0' in kw or (args and isinstance(args[0], (int, float))):
            return self._slab_fl(name, nrm, *args, **kw)
        return self._slab_fh(name, nrm, *args, **kw)

    def _w(self, nrm):
        xd, yd = PL[nrm]
        nv = cross(xd, yd)
        return xd, yd, nv, (lambda p, w: (p[0] * xd[0] + p[1] * yd[0] + w * nv[0], p[0] * xd[1] + p[1] * yd[1] + w * nv[1], p[0] * xd[2] + p[1] * yd[2] + w * nv[2]))

    # ------------------------------------------------------------ плита
    def _slab_fh(self, name, nrm, outer, holes=(), profs=None, w=None, caps=(True, True), op='new', sc=True, edges=None, n=None, spacing=40.0, mesh=True, under=None):
        """Плита: контур outer и отверстия holes (Path) в плоскости с нормалью nrm; profs — профили кромок по кольцам (edge_prof), один на все
        или список [наружный, отверстие 1, …]; w = (w0, w1) — если профилей нет. caps — строить ли нижний / верхний торец в сетке Контура
        (скрытые торцы не строятся). edges — обработка кромок в SolidCraft: список (кольцо, 'top' | 'bot', ('c', a[, b]) | ('f', r)).
        n — сегментов на круг для дуг контура (иначе по радиусу)."""
        paths = [outer] + list(holes)
        if profs is None:
            profs = [[(w[0], 0.0), (w[1], 0.0)]] * len(paths)
        elif profs and isinstance(profs[0], tuple):
            profs = [profs] * len(paths)
        w0, w1 = profs[0][0][0], profs[0][-1][0]
        for p in profs:
            assert abs(p[0][0] - w0) < 1e-9 and abs(p[-1][0] - w1) < 1e-9, 'уровни торцов колец не совпали'
        rings = []
        for i, p in enumerate(paths):
            q = ring_pts(p, n[i] if isinstance(n, (list, tuple)) else n)
            a = area2(q)
            if (i == 0 and a < 0) or (i > 0 and a > 0):
                q = q[::-1]
            rings.append(q)
        if sc:
            self._sc_slab(name, nrm, paths, rings, w0, w1, op, edges or [])
        if mesh:                                             # mesh=False — тело только в SolidCraft (скрытая часть)
            pm, cm = profs, caps
            if under:                                        # under — в сетке Контура вместо нижнего торца полоса шириной under под свесом плиты
                pm = [[(w0, profs[0][0][1] + under)] + list(profs[0])] + list(profs[1:])
                cm = (False, caps[1])
            self._mesh_slab(self.M, name, nrm, rings, pm, cm, spacing)
            self._mesh_slab(self.Q, name, nrm, rings, profs, (True, True), spacing)

    def _sc_slab(self, name, nrm, paths, rings, w0, w1, op, edges):
        d = self.d
        xd, yd, nv, W = self._w(nrm)
        self.n += 1
        d.cmd.sketch.create(plane={'origin': [rd(w0 * c) for c in nv], 'x_dir': xd, 'y_dir': yd}, name='sk%d' % self.n)
        for p in paths:
            p.emit(d)
        d.cmd.sketch.finish()
        a = dict(distance=rd(w1 - w0), operation=op)
        if op != 'cut':
            a['body_name'] = name
        if op == 'join':
            a['targets'] = [name]                           # без targets выдавливание сливается с любым телом, которого касается
        d.cmd.solid.extrude(**a)
        for ri, side, spec in edges:
            ww = w1 if side == 'top' else w0
            pts = []
            for s in paths[ri].segs:                         # точка на каждой кромке кольца (середина отрезка / дуги)
                if s[0] == 'L':
                    m = ((s[1][0] + s[2][0]) / 2, (s[1][1] + s[2][1]) / 2)
                elif s[0] == 'C':
                    m = (s[1][0] + s[2], s[1][1])
                else:
                    am = (s[3] + s[4]) / 2
                    m = (s[1][0] + s[2] * math.cos(am), s[1][1] + s[2] * math.sin(am))
                pts.append([rd(v) for v in W(m, ww)])
            try:
                if spec[0] == 'f':
                    d.cmd.solid.fillet(edges=pts, radius=rd(spec[1]), tangent_chain=False)
                elif len(spec) > 2 and abs(spec[1] - spec[2]) > 1e-9:
                    self._cs(name, pts, spec[1], spec[2])
                else:
                    d.cmd.solid.chamfer(edges=pts, distance=rd(spec[1]), tangent_chain=False)
            except Exception as e:                            # кромка не обработана в SolidCraft — в журнал (STEP без неё), сетка Контура не зависит
                self.log.append('%s: кромка кольца %d (%s %s) в SolidCraft не построена: %s' % (name, ri, side, spec, str(e)[:160]))

    def _cs(self, name, pts, a, b):
        """Несимметричная фаска (зенковка): a — по торцу (радиус), b — по стенке; какая грань первая, SolidCraft решает сам — сверяем объём."""
        d = self.d
        v0 = self.sc_volume(name)
        d.cmd.solid.chamfer(edges=pts, distance=rd(a), distance2=rd(b), tangent_chain=False)
        self._cs_last = (name, pts, a, b, v0)

    def sc_volume(self, name=None):
        r = self.d.cmd.inspect.measure(bodies=[name]) if name else self.d.cmd.inspect.measure()
        bl = r.get('bodies', r) if isinstance(r, dict) else r
        out = {}
        for b in bl:
            out[b.get('name') or b.get('body')] = b.get('volume_mm3')
        return out[name] if name else out

    def _mesh_slab(self, M, name, nrm, rings, profs, caps, spacing):
        xd, yd, nv, W = self._w(nrm)
        B = M.body(name)
        lv_rings = []
        for q, prof in zip(rings, profs):
            L = [ring_offset(q, ins) for (w_, ins) in prof]
            lv_rings.append(L)
            m = len(q)
            base = len(B[0])
            for (w_, ins), R in zip(prof, L):
                B[0].extend(W(p, w_) for p in R)
            for k in range(len(prof) - 1):
                dw = prof[k + 1][0] - prof[k][0]
                di = prof[k + 1][1] - prof[k][1]
                if abs(dw) < 1e-9 and abs(di) < 1e-9:
                    continue
                for i in range(m):
                    j = (i + 1) % m
                    dx, dy = q[j][0] - q[i][0], q[j][1] - q[i][1]
                    l = math.hypot(dx, dy) or 1
                    nu = (dy / l * dw, -dx / l * dw)
                    nexp = tuple(nu[0] * xd[c] + nu[1] * yd[c] + di * nv[c] for c in range(3))
                    a0, a1 = base + k * m + i, base + (k + 1) * m + i
                    b0, b1 = base + k * m + j, base + (k + 1) * m + j
                    Mesh.tri(B, a0, b0, b1, nexp)
                    Mesh.tri(B, a0, b1, a1, nexp)
        for side, on in ((0, caps[0]), (-1, caps[1])):
            if not on:
                continue
            O = lv_rings[0][side]
            H = [L[side] for L in lv_rings[1:]]
            P, tris = triangulate(O, H, spacing)
            ww = profs[0][side][0]
            base = len(B[0])
            B[0].extend(W(p, ww) for p in P)
            sg = -1 if side == 0 else 1
            for a, b, c in tris:
                Mesh.tri(B, base + a, base + b, base + c, tuple(sg * v for v in nv))

    # ------------------------------------------------------------ тело вращения по контуру с дугами
    def turn(self, name, ax, c, path, segs=None, op='new', sc=True, da=None, skip=(), mesh_prof=None):
        """Тело вращения: path — замкнутый контур (Path) в координатах (r, s), ось ax через точку c. В SolidCraft — эскиз с дугами + revolve;
        в сетке — ломаная (дуги по arc_n или da сегментов на круг), segs сегментов по окружности (по умолчанию ≥ 24, для r > 5 — 32).
        skip — номера звеньев ломаной сетки, которые не строятся (скрытые торцы); mesh_prof — своя ломаная сетки (с полосами-охраной)."""
        d = self.d
        u_dir, v_dir = {'X': ([0, 1, 0], [1, 0, 0]), 'Y': ([0, 0, 1], [0, 1, 0]), 'Z': ([1, 0, 0], [0, 0, 1])}[ax]
        if sc:
            self.n += 1
            d.cmd.sketch.create(plane={'origin': [rd(c[0]), rd(c[1]), rd(c[2])], 'x_dir': u_dir, 'y_dir': v_dir}, name='sk%d' % self.n)
            path.emit(d)
            d.cmd.sketch.finish()
            d.cmd.solid.revolve(axis='y', angle=360, body_name=name, operation=op)
        P = mesh_prof or ring_pts(path, da)
        rmax = max(r for r, s in P)
        N = segs or max(24, arc_n(rmax))
        self._mesh_turn(self.M, name, ax, c, P, N, set(skip))
        self._mesh_turn(self.Q, name, ax, c, ring_pts(path, da), N, set())
        return P

    def _mesh_turn(self, M, name, ax, c, P, N, skip):
        u_dir, v_dir = {'X': ([0, 1, 0], [1, 0, 0]), 'Y': ([0, 0, 1], [0, 1, 0]), 'Z': ([1, 0, 0], [0, 0, 1])}[ax]
        w_dir = cross(u_dir, v_dir)
        sg = 1 if area2(P) > 0 else -1
        B = M.body(name)
        n = len(P)
        base = len(B[0])
        for (r, s) in P:
            for k in range(N):
                t = 2 * math.pi * k / N
                ct, st = math.cos(t), math.sin(t)
                B[0].append(tuple(c[i] + r * ct * u_dir[i] + r * st * w_dir[i] + s * v_dir[i] for i in range(3)))
        for i in range(n):
            if i in skip:
                continue
            j = (i + 1) % n
            (r0, s0), (r1, s1) = P[i], P[j]
            if abs(r0) < 1e-9 and abs(r1) < 1e-9:
                continue
            dr, ds = r1 - r0, s1 - s0
            for k in range(N):
                k2 = (k + 1) % N
                a0, a1, b0, b1 = base + i * N + k, base + i * N + k2, base + j * N + k, base + j * N + k2
                tm = 2 * math.pi * (k + 0.5) / N
                nr, ns = sg * ds, -sg * dr
                nexp = tuple(nr * (math.cos(tm) * u_dir[q] + math.sin(tm) * w_dir[q]) + ns * v_dir[q] for q in range(3))
                if abs(r0) < 1e-9:
                    Mesh.tri(B, a0, b0, b1, nexp)
                elif abs(r1) < 1e-9:
                    Mesh.tri(B, a0, a1, b0, nexp)
                else:
                    Mesh.tri(B, a0, a1, b1, nexp); Mesh.tri(B, a0, b1, b0, nexp)

    def check(self, tol=0.02, only=None):
        """Сверка объёмов: тело SolidCraft против замкнутой сетки Q (составные тела с наложением частей в сетке дают завышение — помечаются)."""
        sv = self.sc_volume()
        rows = []
        for name, (V, T) in self.Q.bodies.items():
            if only and name not in only:
                continue
            mv = mesh_volume(V, T)
            s = sv.get(name)
            rows.append((name, s, mv, None if not s else (mv - s) / s))
        for name, s, mv, e in rows:
            print('  объём %-9s SolidCraft %10.2f  сетка %10.2f  %s' % (name, s or -1, mv, '—' if e is None else ('%+.2f %%' % (100 * e)) + ('' if abs(e) <= tol else '  <-- проверить')))
        return rows

    def save(self, base, obj=True):
        super().save(base, obj)
        if self.log:
            print('ЖУРНАЛ SolidCraft:\n  ' + '\n  '.join(self.log))

    def _slab_fl(self, name, nrm, w0, w1, outer, holes=(), bot=None, top=None, hbot=None, htop=None, caps=(True, True), op='new',
             guard=0.18, frac=0.02, nf=3, solid=True, walls=True):
        """Плита между уровнями w0 < w1 вдоль нормали плоскости nrm. bot / top — кромка наружного контура у грани w0 / w1: None | ('c', d) | ('f', r);
        hbot / htop — то же для отверстий: одно значение на все или словарь {номер отверстия: кромка} (фаска у отверстия = зенковка).
        caps — строить ли грани w0 / w1 (скрытые не строятся); guard — «полоса-охрана» плоской грани у обработанной кромки (сглаживание в программе)."""
        holes = list(holes)
        hb = [hbot.get(i) if isinstance(hbot, dict) else hbot for i in range(len(holes))]
        ht = [htop.get(i) if isinstance(htop, dict) else htop for i in range(len(holes))]
        if solid:
            self.prism(name, nrm, w0, w1 - w0, outer, holes, op=op, mesh=False, targets=[name] if op == 'join' else None)
            xd, yd = PL[nrm]
            nv = cross(xd, yd)

            def Wp(p, w):
                return [rd(p[0] * xd[i] + p[1] * yd[i] + w * nv[i]) for i in range(3)]
            jobs = [(outer, bot, w0), (outer, top, w1)] + [(h, hb[i], w0) for i, h in enumerate(holes)] + [(h, ht[i], w1) for i, h in enumerate(holes)]
            for P, tr, w in jobs:
                if not tr:
                    continue
                pts = [Wp(seg_mid(s), w) for s in P.segs]
                try:
                    if tr[0] == 'c':
                        self.d.cmd.solid.chamfer(edges=pts, distance=rd(tr[1]), tangent_chain=False, body=name)
                    else:
                        self.d.cmd.solid.fillet(edges=pts, radius=rd(tr[1]), tangent_chain=False, body=name)
                except sc.SolidCraftError as e:
                    try:                                  # цепочкой касательных от первой кромки
                        (self.d.cmd.solid.chamfer(edges=pts[:1], distance=rd(tr[1]), body=name) if tr[0] == 'c'
                         else self.d.cmd.solid.fillet(edges=pts[:1], radius=rd(tr[1]), body=name))
                    except sc.SolidCraftError as e2:
                        self.warn.append('%s: кромка %s %s у w=%s в SolidCraft не построена: %s' % (name, tr[0], tr[1], w, str(e2)[:160]))
        self.mesh_slab(name, nrm, w0, w1, outer, holes, bot, top, hb, ht, caps, guard, frac, nf, walls)

    def mesh_slab(self, name, nrm, w0, w1, outer, holes, bot, top, hb, ht, caps=(True, True), guard=0.18, frac=0.02, nf=3, walls=True):
        xd, yd = PL[nrm]
        nv = cross(xd, yd)

        def W(p, w):
            return (p[0] * xd[0] + p[1] * yd[0] + w * nv[0], p[0] * xd[1] + p[1] * yd[1] + w * nv[1], p[0] * xd[2] + p[1] * yd[2] + w * nv[2])
        O = outer.pts(frac)
        if area2(O) < 0:
            O = O[::-1]
        rings = [(O, edge_profile(w0, w1, bot, top, nf))]
        for i, h in enumerate(holes):
            q = h.pts(frac)
            if area2(q) > 0:
                q = q[::-1]
            rings.append((q, edge_profile(w0, w1, hb[i], ht[i], nf)))
        B = self.M.body(name)
        capr = ([], [])                                   # кольца граней w0 и w1
        for ring, prof in rings:
            m = len(ring)
            lv = []                                       # уровни: (кольцо точек 2D, w)
            g0 = guard if prof[0][1] > 1e-9 else 0.0
            g1 = guard if prof[-1][1] > 1e-9 else 0.0
            if g0:
                lv.append((ring_offset_miter(ring, prof[0][1] + g0), prof[0][0]))
            lv += [(ring_offset_miter(ring, ins), w) for w, ins in prof]
            if g1:
                lv.append((ring_offset_miter(ring, prof[-1][1] + g1), prof[-1][0]))
            capr[0].append(lv[0][0]); capr[1].append(lv[-1][0])
            if not walls:
                continue
            base = len(B[0])
            for R2, w in lv:
                B[0].extend(W(p, w) for p in R2)
            for k in range(len(lv) - 1):
                (Ra, wa), (Rb, wb) = lv[k], lv[k + 1]
                for i in range(m):
                    j = (i + 1) % m
                    dx, dy = ring[j][0] - ring[i][0], ring[j][1] - ring[i][1]
                    ou = (dy, -dx)                        # наружу от материала в плоскости
                    ol = math.hypot(*ou) or 1.0
                    di = math.hypot(Rb[i][0] - Ra[i][0], Rb[i][1] - Ra[i][1])
                    # знак изменения смещения: внутрь материала (+) — грань смотрит вверх по w
                    sgn = 1.0 if ((Rb[i][0] - Ra[i][0]) * ou[0] + (Rb[i][1] - Ra[i][1]) * ou[1]) < 0 else -1.0
                    dw = wb - wa
                    a_, b_ = ou[0] / ol * dw, ou[1] / ol * dw
                    nexp = tuple(a_ * xd[q] + b_ * yd[q] + sgn * di * nv[q] for q in range(3))
                    a0, b0, a1, b1 = base + k * m + i, base + k * m + j, base + (k + 1) * m + i, base + (k + 1) * m + j
                    Mesh.tri(B, a0, b0, b1, nexp)
                    Mesh.tri(B, a0, b1, a1, nexp)
        for side, (w, sg) in enumerate(((w0, -1), (w1, 1))):
            if not caps[side]:
                continue
            P, tris = triangulate_lazy(capr[side][0], capr[side][1:])
            base = len(B[0])
            B[0].extend(W(p, w) for p in P)
            for a, b, c in tris:
                Mesh.tri(B, base + a, base + b, base + c, tuple(sg * v for v in nv))

    def grid(self, name, rows, closed=True, cap_first=False, cap_last=False):
        """Сетка по строкам точек (каждая строка — замкнутое кольцо из одинакового числа точек 3D, либо одна точка — полюс): общие вершины между
        строками (гладкое затенение), обмотка — по направлению от центра строки наружу."""
        B = self.M.body(name)
        idx = []
        for R in rows:
            idx.append(list(range(len(B[0]), len(B[0]) + len(R))))
            B[0].extend(tuple(p) for p in R)
        cen = [tuple(sum(p[q] for p in R) / len(R) for q in range(3)) for R in rows]
        for k in range(len(rows) - 1):
            A, C = idx[k], idx[k + 1]
            m = max(len(A), len(C))
            for i in range(m):
                j = (i + 1) % m
                a0, a1 = A[i % len(A)], A[j % len(A)]
                c0, c1 = C[i % len(C)], C[j % len(C)]
                mid = [(B[0][a0][q] + B[0][a1][q] + B[0][c0][q] + B[0][c1][q]) / 4 for q in range(3)]
                cc = [(cen[k][q] + cen[k + 1][q]) / 2 for q in range(3)]
                nexp = tuple(mid[q] - cc[q] for q in range(3))
                if len(A) > 1 and len(C) > 1:
                    Mesh.tri(B, a0, a1, c1, nexp); Mesh.tri(B, a0, c1, c0, nexp)
                elif len(A) == 1:
                    Mesh.tri(B, a0, c0, c1, nexp)
                else:
                    Mesh.tri(B, a0, a1, c0, nexp)
        for flag, R, I, other in ((cap_first, rows[0], idx[0], cen[1]), (cap_last, rows[-1], idx[-1], cen[-2])):
            if flag and len(R) > 2:
                c = tuple(sum(p[q] for p in R) / len(R) for q in range(3))
                ci = len(B[0]); B[0].append(c)
                nexp = tuple(c[q] - other[q] for q in range(3))
                for i in range(len(R)):
                    Mesh.tri(B, ci, I[i], I[(i + 1) % len(R)], nexp)


def ray_radius(V, T, x, dy, dz):
    """Радиус тела вокруг оси X: дальнее пересечение луча из (x, 0, 0) в направлении (0, dy, dz) с сеткой (V — массив N×3, T — массив M×3). None — нет."""
    import numpy as np
    o = np.array([x, 0.0, 0.0]); d = np.array([0.0, dy, dz])
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    e1, e2 = b - a, c - a
    p = np.cross(d, e2)
    det = (e1 * p).sum(1)
    ok = np.abs(det) > 1e-12
    inv = np.where(ok, 1.0 / np.where(ok, det, 1.0), 0.0)
    s = o - a
    u = (s * p).sum(1) * inv
    q = np.cross(s, e1)
    v = (q * d).sum(1) * inv
    t = (e2 * q).sum(1) * inv
    hit = ok & (u >= -1e-9) & (v >= -1e-9) & (u + v <= 1 + 1e-9) & (t > 1e-9)
    return float(t[hit].max()) if hit.any() else None


def read_obj(path, body=None):
    """Вершины и треугольники тела OBJ (все тела, если body не задан) — массивы numpy."""
    import numpy as np
    V, T, cur = [], [], None
    for line in open(path):
        if line.startswith('o '):
            cur = line[2:].strip()
        elif line.startswith('v '):
            V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('f ') and (body is None or cur == body):
            ids = [int(x.split('/')[0]) - 1 for x in line.split()[1:]]
            for k in range(1, len(ids) - 1):
                T.append((ids[0], ids[k], ids[k + 1]))
    return np.array(V), np.array(T)
