"""Помощники построения дверной фурнитуры (dh1): один контур даёт два выхода.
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
