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


# ---------------------------------------------------------------- lck2: слоёные призмы (скругления / фаски кромок, зенковки), открытые тела вращения
def frame_of(f):
    """Плоскость эскиза: ключ PL ('+X' …) или (origin, x_dir, y_dir) — произвольная плоскость (отгиб ответной планки)."""
    if isinstance(f, str):
        xd, yd = PL[f]
        return [0.0, 0.0, 0.0], xd, yd
    return f


def frame_pt(f, u, v, w):
    o, xd, yd = frame_of(f)
    nv = cross(xd, yd)
    return [o[i] + u * xd[i] + v * yd[i] + w * nv[i] for i in range(3)]


def ring_clean(ring):
    out = []
    for p in ring:
        if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > 1e-7:
            out.append(p)
    if len(out) > 1 and math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) < 1e-7:
        out.pop()
    return out


def ring_offset(ring, d):
    """Смещение замкнутой ломаной на d влево от хода (при наружном контуре против часовой и отверстиях по часовой — внутрь материала); угол — по биссектрисе."""
    if abs(d) < 1e-12:
        return list(ring)
    n = len(ring)
    out = []
    for i in range(n):
        p0, p1, p2 = ring[i - 1], ring[i], ring[(i + 1) % n]
        e1 = (p1[0] - p0[0], p1[1] - p0[1]); l1 = math.hypot(*e1)
        e2 = (p2[0] - p1[0], p2[1] - p1[1]); l2 = math.hypot(*e2)
        n1 = (-e1[1] / l1, e1[0] / l1); n2 = (-e2[1] / l2, e2[0] / l2)
        s = max(0.05, 1 + n1[0] * n2[0] + n1[1] * n2[1])
        out.append((p1[0] + d * (n1[0] + n2[0]) / s, p1[1] + d * (n1[1] + n2[1]) / s))
    return out


def round_layers(w0, r, n, sign=1, chamfer=False):
    """Слои кромки у грани w0: [(w, d)] от грани (d = r) до начала прямой стенки (d = 0); sign — куда идёт толщина (+1: w растёт).
    Скругление — четверть окружности n отрезками; chamfer — один отрезок (фаска 45°)."""
    if chamfer:
        return [(w0, r), (w0 + sign * r, 0.0)]
    return [(w0 + sign * r * (1 - math.cos(math.pi / 2 * k / n)), r * (1 - math.sin(math.pi / 2 * k / n))) for k in range(n + 1)]


def mesh_lprism(M, name, frame, layers, outer, holes=(), frac=0.02, caps=(True, True), spacing=8.0):
    """Слоёная призма: контур outer с отверстиями holes; layers = [(w, d_наружн, d_отв)] по толщине (d_отв — число или список по отверстиям), d > 0 — внутрь материала.
    Скругление кромки = несколько слоёв с убывающим d, зенковка = d отверстия, линейно падающий до 0. Средние слои кольца, где d меняется линейно, пропускаются.
    caps — строить ли грани первого / последнего слоя (невидимые не строить). Возвращает число треугольников тела."""
    o, xd, yd = frame_of(frame)
    nv = cross(xd, yd)

    def W(p, w):
        return tuple(o[i] + p[0] * xd[i] + p[1] * yd[i] + w * nv[i] for i in range(3))
    O = ring_clean(outer.pts(frac))
    if area2(O) < 0:
        O = O[::-1]
    rings = [O]
    for h in holes:
        q = ring_clean(h.pts(frac))
        if area2(q) > 0:
            q = q[::-1]
        rings.append(q)

    def dof(L, k):
        if k == 0:
            return L[1]
        dh = L[2] if len(L) > 2 else 0.0
        return dh[k - 1] if isinstance(dh, (list, tuple)) else dh
    B = M.body(name)
    n0 = len(B[1])
    nL = len(layers)
    asc = layers[-1][0] > layers[0][0]
    for ci, (li, sg) in enumerate(((0, -1 if asc else 1), (nL - 1, 1 if asc else -1))):
        if not caps[ci]:
            continue
        L = layers[li]
        rs = [ring_offset(r, dof(L, k)) for k, r in enumerate(rings)]
        P, tris = triangulate(rs[0], rs[1:], spacing)
        base = len(B[0])
        B[0].extend(W(p, L[0]) for p in P)
        for a, b, c in tris:
            Mesh.tri(B, base + a, base + b, base + c, tuple(sg * v for v in nv))
    for k, ring in enumerate(rings):
        keep = [0]
        for i in range(1, nL - 1):
            wa, wb, wc = layers[keep[-1]][0], layers[i][0], layers[i + 1][0]
            da, db, dc = dof(layers[keep[-1]], k), dof(layers[i], k), dof(layers[i + 1], k)
            if abs((db - da) * (wc - wb) - (dc - db) * (wb - wa)) > 1e-9:
                keep.append(i)
        keep.append(nL - 1)
        m = len(ring)
        for a_, b_ in zip(keep, keep[1:]):
            La, Lb = layers[a_], layers[b_]
            if abs(Lb[0] - La[0]) < 1e-12:
                continue
            ra, rb = ring_offset(ring, dof(La, k)), ring_offset(ring, dof(Lb, k))
            slope = (dof(Lb, k) - dof(La, k)) / (Lb[0] - La[0])
            base = len(B[0])
            for i in range(m):
                B[0].append(W(ra[i], La[0])); B[0].append(W(rb[i], Lb[0]))
            for i in range(m):
                j = (i + 1) % m
                dx, dy = ring[j][0] - ring[i][0], ring[j][1] - ring[i][1]
                ll = math.hypot(dx, dy) or 1.0
                ru = (dy / ll, -dx / ll)
                nexp = tuple(ru[0] * xd[q] + ru[1] * yd[q] + slope * nv[q] for q in range(3))
                a0, a1, b0, b1 = base + 2 * i, base + 2 * i + 1, base + 2 * j, base + 2 * j + 1
                Mesh.tri(B, a0, b0, b1, nexp)
                Mesh.tri(B, a0, b1, a1, nexp)
    return len(B[1]) - n0


def mesh_lathe_open(M, name, axis_pt, axis_dir, ref_dir, prof, N):
    """Тело вращения по открытому профилю [(r, s)] (основание, лежащее на детали, не строится): ось через axis_pt вдоль axis_dir, ref_dir ⟂ оси.
    Наружная сторона — как у профиля, замкнутого отрезком к оси на последнем s."""
    a = axis_dir
    u = ref_dir
    w = cross(a, u)
    P = list(prof)
    closed = P + [(0.0, P[-1][1])] if abs(P[-1][0]) > 1e-9 else P
    sg = 1 if area2(closed) > 0 else -1
    B = M.body(name)
    base = len(B[0])
    for (r, s) in P:
        for k in range(N):
            t = 2 * math.pi * k / N
            B[0].append(tuple(axis_pt[i] + r * (math.cos(t) * u[i] + math.sin(t) * w[i]) + s * a[i] for i in range(3)))
    for i in range(len(P) - 1):
        (r0, s0), (r1, s1) = P[i], P[i + 1]
        dr, ds = r1 - r0, s1 - s0
        for k in range(N):
            k2 = (k + 1) % N
            a0, a1, b0, b1 = base + i * N + k, base + i * N + k2, base + (i + 1) * N + k, base + (i + 1) * N + k2
            tm = 2 * math.pi * (k + 0.5) / N
            nr, ns = sg * ds, -sg * dr
            nexp = tuple(nr * (math.cos(tm) * u[q] + math.sin(tm) * w[q]) + ns * a[q] for q in range(3))
            if abs(r0) < 1e-9:
                Mesh.tri(B, a0, b0, b1, nexp)
            elif abs(r1) < 1e-9:
                Mesh.tri(B, a0, a1, b0, nexp)
            else:
                Mesh.tri(B, a0, a1, b1, nexp); Mesh.tri(B, a0, b1, b0, nexp)


def sc_edges(d, body, pts, r, chamfer=False, log=None):
    """Скругление (или фаска) рёбер тела SolidCraft по точкам на рёбрах; цепочка касательных берётся целиком. Отказ ядра — в log, без остановки."""
    try:
        if chamfer:
            d.cmd.solid.chamfer(edges=[[rd(c) for c in p] for p in pts], distance=rd(r), body=body)
        else:
            d.cmd.solid.fillet(edges=[[rd(c) for c in p] for p in pts], radius=rd(r), body=body)
        return True
    except Exception as e:
        if log is not None:
            log.append('%s %s r=%s: %s' % (body, 'chamfer' if chamfer else 'fillet', r, str(e)[:120]))
        return False


def path_edge_pts(path, frame, w):
    """Точки посередине каждого отрезка / дуги контура на плоскости w (для выбора рёбер в sc_edges)."""
    out = []
    for s in path.segs:
        if s[0] == 'L':
            u, v = (s[1][0] + s[2][0]) / 2, (s[1][1] + s[2][1]) / 2
        elif s[0] == 'C':
            u, v = s[1][0] + s[2], s[1][1]
        else:
            am = (s[3] + s[4]) / 2
            u, v = s[1][0] + s[2] * math.cos(am), s[1][1] + s[2] * math.sin(am)
        out.append(frame_pt(frame, u, v, w))
    return out
# ================================================================ hng2: тела с фасками / скруглениями по контуру (добавлено, прежние функции не менялись)
def bevel(kind, size, n=3):
    """Профиль кромки: список (h, inset) от грани (h = 0, inset = size) до стенки (h = size, inset = 0).
    kind 'c' — фаска 45°, 'r' — скругление дугой из n отрезков, None — острая кромка."""
    if not kind or size <= 0:
        return [(0.0, 0.0)]
    if kind == 'c':
        return [(0.0, size), (size, 0.0)]
    return [(size * (1 - math.cos(math.pi / 2 * k / n)), size * (1 - math.sin(math.pi / 2 * k / n))) for k in range(n + 1)]


def edge_prof(dist, bot=None, top=None, n=3):
    """Профиль стенки призмы толщиной dist: bot / top = (вид, размер) или None. Возвращает [(h, inset)] по возрастанию h."""
    b = bevel(*(bot or (None, 0)), n=n)
    t = [(dist - h, i) for h, i in bevel(*(top or (None, 0)), n=n)][::-1]
    if b[-1][0] >= t[0][0] - 1e-6:
        raise ValueError('фаски больше толщины')
    return b + t


def prof_at(prof, h):
    """inset профиля [(h, inset)] на высоте h (линейно; вне диапазона — крайние значения)."""
    if h <= prof[0][0]:
        return prof[0][1]
    for (h0, i0), (h1, i1) in zip(prof, prof[1:]):
        if h0 - 1e-9 <= h <= h1 + 1e-9:
            return i0 if h1 - h0 < 1e-12 else i0 + (i1 - i0) * (h - h0) / (h1 - h0)
    return prof[-1][1]


def subdiv_ring(ring, s):
    out = []
    m = len(ring)
    for i in range(m):
        a, b = ring[i], ring[(i + 1) % m]
        k = max(1, math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / s))
        for t in range(k):
            out.append((a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k))
    return out


def offset_ring(ring, d):
    """Смещение ломаной (материал слева от хода) на d к материалу: биссектриса углов (miter, ограничение 3d)."""
    m = len(ring)
    if abs(d) < 1e-12:
        return list(ring)
    out = []
    for i in range(m):
        p0, p1, p2 = ring[i - 1], ring[i], ring[(i + 1) % m]
        e1 = (p1[0] - p0[0], p1[1] - p0[1]); l1 = math.hypot(*e1) or 1
        e2 = (p2[0] - p1[0], p2[1] - p1[1]); l2 = math.hypot(*e2) or 1
        n1 = (-e1[1] / l1, e1[0] / l1); n2 = (-e2[1] / l2, e2[0] / l2)
        bx, by = n1[0] + n2[0], n1[1] + n2[1]
        bl = math.hypot(bx, by)
        if bl < 1e-9:
            bx, by, bl = n1[0], n1[1], 1.0
        bx, by = bx / bl, by / bl
        c = max(bx * n1[0] + by * n1[1], 1 / 3)
        out.append((p1[0] + bx * d / c, p1[1] + by * d / c))
    return out


def tri_exact(O, H):
    """Триангуляция контура O с отверстиями H без новых точек: индексы в O + H подряд; None — если рёбра контуров не сохранились."""
    try:
        P, T = triangulate(O, H, spacing=1e9)
    except ValueError:
        return None
    if len(P) != len(O) + sum(len(h) for h in H):
        return None
    return T


def tri_missing(rings):
    """Delaunay по точкам колец (без новых точек) с отбором по центроиду: (треугольники, список пропавших рёбер (кольцо, i))."""
    import numpy as np
    from scipy.spatial import Delaunay
    P, E, idx0 = [], {}, []
    for ri, ring in enumerate(rings):
        b = len(P)
        idx0.append(b)
        P.extend(ring)
        m = len(ring)
        for i in range(m):
            E[frozenset((b + i, b + (i + 1) % m))] = (ri, i)
    tri = Delaunay(np.array(P))
    have, keep = set(), []
    O, H = rings[0], rings[1:]
    for sidx in tri.simplices:
        a, b_, c = (int(v) for v in sidx)
        cx, cy = (P[a][0] + P[b_][0] + P[c][0]) / 3, (P[a][1] + P[b_][1] + P[c][1]) / 3
        if not _pip((cx, cy), O) or any(_pip((cx, cy), h) for h in H):
            continue
        keep.append((a, b_, c))
        for e in ((a, b_), (b_, c), (c, a)):
            have.add(frozenset(e))
    return keep, [v for k, v in E.items() if k not in have]


def _seg_pts(path, w, xd, yd, nv):
    """Точки на рёбрах контура (середины отрезков и дуг) в мире на высоте w — для выбора рёбер solid.chamfer / solid.fillet."""
    out = []
    for s in path.segs:
        if s[0] == 'L':
            p = ((s[1][0] + s[2][0]) / 2, (s[1][1] + s[2][1]) / 2)
        elif s[0] == 'C':
            p = (s[1][0] + s[2], s[1][1])
        else:
            a = (s[3] + s[4]) / 2
            p = (s[1][0] + s[2] * math.cos(a), s[1][1] + s[2] * math.sin(a))
        out.append([rd(p[0] * xd[k] + p[1] * yd[k] + w * nv[k]) for k in range(3)])
    return out


class Ctx2(Ctx):
    """Ctx с телами-«плитами» (slab): контур + отверстия, у каждого кольца свой профиль кромки (фаски, скругления, зенковки).
    SolidCraft: выдавливание контура, затем solid.fillet / solid.chamfer по рёбрам и solid.cone (cut) под зенковки — неудачи пишутся в self.sc_log, сетка от них не зависит.
    Сетка: кольца контура смещаются к материалу на inset(h) по уровням h (общие для всех колец), торцы — триангуляция без новых точек,
    у торца с кромкой — «полоса-охрана» шириной guard в плоскости торца: сглаживание нормалей в программе не размазывает тень по большим треугольникам."""

    def __init__(self, work=WORK):
        Ctx.__init__(self, work)
        self.sc_log = []

    def sc_try(self, what, fn, **kw):
        try:
            fn(**kw)
            return True
        except Exception as e:                       # noqa: BLE001 — уточнение формы в STEP, сетка строится независимо
            self.sc_log.append('%s: %s' % (what, str(e)[:160]))
            return False

    def slab(self, name, nrm, off, dist, outer, holes=(), prof=None, hprof=None, flip=False, op='new', guard=0.2, frac=0.02,
             sc_edges=None, mesh=True, step=2.5, caps='both'):
        """Плита: outer / holes — Path; prof — профиль наружного кольца [(h, inset)], h от начальной грани (off) по ходу выдавливания;
        hprof — один профиль для всех отверстий или список по отверстиям. sc_edges: [(вид 'fillet'|'chamfer', размер, 'top'|'bot', индекс кольца)]."""
        self.prism(name, nrm, off, dist, outer, holes, flip=flip, op=op, mesh=False)
        xd, yd = PL[nrm]
        nv = cross(xd, yd)
        sg = -1 if flip else 1
        for kind, size, side, ri in (sc_edges or []):
            w = off + sg * (dist if side == 'top' else 0)
            path = outer if ri == 0 else holes[ri - 1]
            pts = _seg_pts(path, w, xd, yd, nv)
            if kind == 'fillet':
                self.sc_try('fillet ' + name, self.d.cmd.solid.fillet, edges=pts, radius=rd(size))
            else:
                self.sc_try('chamfer ' + name, self.d.cmd.solid.chamfer, edges=pts, distance=rd(size))
        if mesh:
            self.mesh_slab(name, nrm, off, dist, outer, holes, prof, hprof, flip, guard, frac, step, caps)

    def mesh_slab(self, name, nrm, off, dist, outer, holes=(), prof=None, hprof=None, flip=False, guard=0.2, frac=0.02, step=2.5, caps='both'):
        """caps: 'both' | 'top' (только торец h = dist) | 'bot' (только h = 0) | 'none' — скрытые торцы (стык слоёв одного тела, грань у стены) не строятся."""
        xd, yd = PL[nrm]
        nv = cross(xd, yd)
        s = -1 if flip else 1
        prof = prof or [(0.0, 0.0), (dist, 0.0)]
        if hprof is None or (hprof and isinstance(hprof[0], tuple)):
            hp = [hprof or [(0.0, 0.0), (dist, 0.0)]] * len(holes)
        else:
            hp = list(hprof)
        O0 = outer.pts(frac)
        if area2(O0) < 0:
            O0 = O0[::-1]
        H0 = []
        for h in holes:
            q = h.pts(frac)
            if area2(q) > 0:
                q = q[::-1]
            H0.append(q)
        profs = [prof] + hp
        hs = sorted(set(round(h, 6) for p in profs for h, i in p))
        hs = [h for h in hs if -1e-9 <= h <= dist + 1e-9]
        if hs[0] > 1e-9:
            hs = [0.0] + hs
        if hs[-1] < dist - 1e-9:
            hs.append(dist)

        def W(p, w):
            return tuple(p[0] * xd[k] + p[1] * yd[k] + w * nv[k] for k in range(3))
        base_rings = [subdiv_ring(r, step) for r in [O0] + H0]
        for attempt in range(40):
            capl, bad = [], []
            for lev, sgn in ((0, -1), (len(hs) - 1, 1)):
                if caps == 'none' or (caps == 'top' and lev == 0) or (caps == 'bot' and lev != 0):
                    continue
                h = hs[lev]
                rings = []
                for r, p in zip(base_rings, profs):
                    ins = prof_at(p, h)
                    g = guard if abs(ins) > 1e-9 or abs(prof_at(p, hs[1 if lev == 0 else -2]) - ins) > 1e-9 else 0.0
                    rings.append((offset_ring(r, ins), offset_ring(r, ins + g) if g else None))
                inner = [b if b is not None else a for a, b in rings]
                T, miss = tri_missing(inner)
                bad += miss
                capl.append((h, sgn, rings, inner, T))
            if not bad:
                break
            # дробим только пропавшие рёбра (середина), остальные кольца не трогаем
            cut = {}
            for ri, i in bad:
                cut.setdefault(ri, set()).add(i)
            for ri, ids in cut.items():
                r = base_rings[ri]
                out = []
                for i in range(len(r)):
                    out.append(r[i])
                    if i in ids:
                        j = (i + 1) % len(r)
                        out.append(((r[i][0] + r[j][0]) / 2, (r[i][1] + r[j][1]) / 2))
                base_rings[ri] = out
        else:
            raise ValueError('mesh_slab: торец не триангулируется ' + name)
        B = self.M.body(name)
        for h, sgn, rings, inner, T in capl:                 # торцы
            w = off + s * h
            nexp = tuple(sgn * s * v for v in nv)
            flat = [p for r in inner for p in r]
            base = len(B[0])
            B[0].extend(W(p, w) for p in flat)
            for a, b, c in T:
                Mesh.tri(B, base + a, base + b, base + c, nexp)
            for (a_r, g_r) in rings:                         # полоса-охрана в плоскости торца
                if g_r is None:
                    continue
                m = len(a_r)
                b0 = len(B[0])
                for i in range(m):
                    B[0].append(W(a_r[i], w)); B[0].append(W(g_r[i], w))
                for i in range(m):
                    j = (i + 1) % m
                    Mesh.tri(B, b0 + 2 * i, b0 + 2 * j, b0 + 2 * j + 1, nexp)
                    Mesh.tri(B, b0 + 2 * i, b0 + 2 * j + 1, b0 + 2 * i + 1, nexp)
        for r, p in zip(base_rings, profs):                  # стенки по уровням своего профиля кольца
            m = len(r)
            hs = sorted(set([0.0, dist] + [round(h, 6) for h, i in p if 1e-9 < h < dist - 1e-9]))
            lv = [offset_ring(r, prof_at(p, h)) for h in hs]
            for li in range(len(hs) - 1):
                w0, w1 = off + s * hs[li], off + s * hs[li + 1]
                base = len(B[0])
                for i in range(m):
                    B[0].append(W(lv[li][i], w0)); B[0].append(W(lv[li + 1][i], w1))
                for i in range(m):
                    j = (i + 1) % m
                    dx, dy = r[j][0] - r[i][0], r[j][1] - r[i][1]
                    nu = (dy, -dx)                           # от материала (вправо от хода)
                    di = prof_at(p, hs[li + 1]) - prof_at(p, hs[li])
                    dh = hs[li + 1] - hs[li]
                    L = math.hypot(*nu) or 1
                    nn = (nu[0] / L * dh, nu[1] / L * dh, s * di)   # наклон стенки: inset растёт по ходу — нормаль к торцу
                    nexp = tuple(nn[0] * xd[k] + nn[1] * yd[k] + nn[2] * nv[k] for k in range(3))
                    a0, a1, b0, b1 = base + 2 * i, base + 2 * i + 1, base + 2 * j, base + 2 * j + 1
                    if math.dist(B[0][a0], B[0][a1]) < 1e-9 and math.dist(B[0][b0], B[0][b1]) < 1e-9:
                        continue
                    Mesh.tri(B, a0, b0, b1, nexp)
                    Mesh.tri(B, a0, b1, a1, nexp)


    def lathe_vis(self, name, ax, c, prof, vis, segs=None, op='new', frac=0.02):
        """Тело вращения: SolidCraft — по замкнутому профилю prof [(r, s)]; сетка — только видимая поверхность по ломаной vis [(r, s)]
        (наружу — вправо от хода в плоскости (r, s)): скрытые торцы колен у подшипников, внутренние стенки колец не строятся."""
        self.lathe(name, ax, c, prof, segs, op=op, mesh=False, frac=frac)
        N = segs or seg_for(max(r for r, s in vis), frac)
        u_dir, v_dir = {'X': ([0, 1, 0], [1, 0, 0]), 'Y': ([0, 0, 1], [0, 1, 0]), 'Z': ([1, 0, 0], [0, 0, 1])}[ax]
        w_dir = cross(u_dir, v_dir)
        B = self.M.body(name)
        base = len(B[0])
        for (r, s) in vis:
            for k in range(N):
                t = 2 * math.pi * k / N
                B[0].append(tuple(c[i] + r * math.cos(t) * u_dir[i] + r * math.sin(t) * w_dir[i] + s * v_dir[i] for i in range(3)))
        for i in range(len(vis) - 1):
            (r0, s0), (r1, s1) = vis[i], vis[i + 1]
            nr, ns = s1 - s0, -(r1 - r0)
            for k in range(N):
                k2 = (k + 1) % N
                a0, a1, b0, b1 = base + i * N + k, base + i * N + k2, base + (i + 1) * N + k, base + (i + 1) * N + k2
                tm = 2 * math.pi * (k + 0.5) / N
                nexp = tuple(nr * (math.cos(tm) * u_dir[q] + math.sin(tm) * w_dir[q]) + ns * v_dir[q] for q in range(3))
                if abs(r0) < 1e-9:
                    Mesh.tri(B, a0, b0, b1, nexp)
                elif abs(r1) < 1e-9:
                    Mesh.tri(B, a0, a1, b0, nexp)
                else:
                    Mesh.tri(B, a0, a1, b1, nexp); Mesh.tri(B, a0, b1, b0, nexp)
