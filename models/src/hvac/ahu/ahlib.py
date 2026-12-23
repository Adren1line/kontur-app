"""Построение вентустановок (hv1): каждая деталь задаётся один раз и строится дважды — тело SolidCraft (STEP, source.sc) и сетка для Контура
из того же контура (models/src/building/doorhw/dhlib.py: без прореживания, плоские грани не дробятся). Часть (part) может состоять из нескольких
тел: в SolidCraft они объединяются в одно тело с именем части (solid.combine), в сетке пишутся под одним именем."""
import math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'building', 'doorhw'))
import dhlib as D  # noqa: E402

D.triangulate = lambda outer, holes, spacing=0: D.triangulate_lazy(outer, holes)
rect, rrect, poly, circ, rd = D.rect, D.rrect, D.poly, D.circ, D.rd


def inner(prof, w):
    """Внутренний профиль стенки толщиной w: каждое звено [(r, s)] смещено внутрь (к оси) на w, соседние пересечены; концы — на тех же s."""
    L = []
    for (r0, s0), (r1, s1) in zip(prof, prof[1:]):
        l = math.hypot(r1 - r0, s1 - s0)
        nr, ns = -(s1 - s0) / l, (r1 - r0) / l
        L.append(((r0 + nr * w, s0 + ns * w), (r1 + nr * w, s1 + ns * w)))
    out = []
    for i in range(len(L) + 1):
        if i == 0 or i == len(L):
            (a, b) = L[0] if i == 0 else L[-1]
            s = prof[0][1] if i == 0 else prof[-1][1]
            t = 0 if abs(b[1] - a[1]) < 1e-9 else (s - a[1]) / (b[1] - a[1])
            out.append((a[0] + (b[0] - a[0]) * t, s))
            continue
        (a, b), (c, d) = L[i - 1], L[i]
        q = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
        if abs(q) < 1e-9:
            out.append(b)
            continue
        t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / q
        out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


class A:
    def __init__(self, work):
        self.c = D.Ctx(work)
        self.d = self.c.d
        self.M = self.c.M
        self.parts = {}
        self.k = 0

    def _new(self, part):
        self.k += 1
        n = 'b%d' % self.k
        self.parts.setdefault(part, []).append(n)
        return n

    def _mv(self, n, part):
        """Перенос только что построенной сетки тела n в часть part."""
        V, T = self.M.bodies.pop(n)
        B = self.M.body(part)
        b = len(B[0])
        B[0].extend(V)
        B[1].extend((i + b, j + b, k + b) for i, j, k in T)

    def box(self, part, x0, y0, z0, x1, y1, z1):
        x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); z0, z1 = sorted((z0, z1))
        n = self._new(part)
        self.d.cmd.solid.box(length=rd(x1 - x0), width=rd(y1 - y0), height=rd(z1 - z0), corner=[rd(x0), rd(y0), rd(z0)], body_name=n)
        self.c.mesh_prism(n, '+Z', z0, z1 - z0, rect(x0, y0, x1, y1))
        self._mv(n, part)

    def prism(self, part, nrm, off, th, outer, holes=(), frac=0.02, coarse=0):
        """Призма; coarse — звеньев на полуокружность мелких отверстий в сетке (в SolidCraft — точные дуги)."""
        n = self._new(part)
        self.c.prism(n, nrm, off, th, outer, holes, frac=frac, mesh=not coarse)
        if coarse:
            def low(h):
                out = []
                for q in h.segs:
                    if q[0] == 'L':
                        out.append(q[1])
                    else:
                        c, r = q[1], q[2]
                        a0, a1, k = (q[3], q[4], coarse) if q[0] != 'C' else (0, 2 * math.pi, 4 * coarse)
                        out += [(c[0] + r * math.cos(a0 + (a1 - a0) * i / k), c[1] + r * math.sin(a0 + (a1 - a0) * i / k)) for i in range(k)]
                return poly([p for i, p in enumerate(out) if math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 1e-6])
            self.c.mesh_prism(n, nrm, off, th, outer, [low(h) for h in holes])
        self._mv(n, part)

    def turn(self, part, ax, c, prof, N):
        n = self._new(part)
        self.c.lathe(n, ax, c, prof, N)
        self._mv(n, part)

    def cyl(self, part, ax, c, dia, h0, h1, N=12):
        self.turn(part, ax, c, [(0, h0), (dia / 2, h0), (dia / 2, h1), (0, h1)], N)

    def screw(self, ax, c, sg, dia=5.0, h=1.5, part='Samorezy'):
        """Головка самореза: ось ax, точка c на поверхности, наружу — знак sg."""
        prof = [(0, 0), (dia / 2, 0), (dia / 2, sg * h), (0, sg * h)]
        n = self._new(part)
        self.c.lathe(n, ax, c, prof if sg > 0 else prof[::-1], 8, mesh=False)
        # сетка без нижней (скрытой) грани
        u, v = {'X': ([0, 1, 0], [0, 0, 1]), 'Y': ([0, 0, 1], [1, 0, 0]), 'Z': ([1, 0, 0], [0, 1, 0])}[ax]
        w = D.cross(u, v)
        B = self.M.body(part); b = len(B[0]); N = 8
        P = lambda r, t, s: tuple(c[i] + r * math.cos(t) * u[i] + r * math.sin(t) * v[i] + s * w[i] for i in range(3))
        for s in (0, sg * h):
            B[0].extend(P(dia / 2, 2 * math.pi * k / N, s) for k in range(N))
        B[0].append(P(0, 0, sg * h))
        for k in range(N):
            j = (k + 1) % N
            tm = 2 * math.pi * (k + .5) / N
            nx = tuple(math.cos(tm) * u[i] + math.sin(tm) * v[i] for i in range(3))
            D.Mesh.tri(B, b + k, b + j, b + N + j, nx); D.Mesh.tri(B, b + k, b + N + j, b + N + k, nx)
            D.Mesh.tri(B, b + N + k, b + N + j, b + 2 * N, tuple(sg * q for q in w))

    def tube(self, part, sg, xf, y, z, prof, wall, N=48, hole=None):
        """Патрубок вдоль X: торец корпуса x = xf, наружу sg; prof — наружный профиль [(r, s)], s — от торца корпуса; стенка wall. hole — темное дно."""
        inn = inner(prof, wall)
        P = list(prof) + inn[::-1]
        self.turn(part, 'X', (xf, y, z), [(r, sg * s) for r, s in P], N)
        r0 = min(r for r, s in prof) - wall
        # дно: тёмный диск у торца корпуса
        self.cyl('Polost', 'X', (xf, y, z), 2 * (inn[0][0] - .5), min(0, sg * .4), max(0, sg * .4), 32)
        return r0

    def loft(self, part, sg, xf, y, z, w, h, rad, r1, s0, s1, wall, N=48):
        """Конус «скруглённый прямоугольник w×h → круг r1» от s0 до s1 (воронка патрубка Gree)."""
        def rr(t, w, h, rad):
            """Точка скруглённого прямоугольника по лучу t."""
            ct, st = math.cos(t), math.sin(t)
            a, b = w / 2, h / 2
            k = min(a / abs(ct) if abs(ct) > 1e-9 else 1e9, b / abs(st) if abs(st) > 1e-9 else 1e9)
            p = [k * ct, k * st]
            cx, cy = a - rad, b - rad
            if abs(p[0]) > cx and abs(p[1]) > cy:
                sx, sy = math.copysign(cx, ct), math.copysign(cy, st)
                bq = ct * sx + st * sy
                k = bq + math.sqrt(max(0, bq * bq - (cx * cx + cy * cy - rad * rad)))
                p = [k * ct, k * st]
            return p
        n = self._new(part)
        ids = []
        for s, path in ((s0, None), (s1, None)):
            self.c.n += 1
            nm = 'sk%d' % self.c.n
            self.d.cmd.sketch.create(plane={'origin': [rd(xf + sg * s), rd(y), rd(z)], 'x_dir': [0, 1, 0], 'y_dir': [0, 0, 1]}, name=nm)
            if s == s0:
                rrect(-w / 2, -h / 2, w / 2, h / 2, rad).emit(self.d)
            else:
                circ((0, 0), 2 * r1).emit(self.d)
            self.d.cmd.sketch.finish()
            ids.append(nm)
        self.d.cmd.solid.loft(sections=[{'sketch': i} for i in ids], body_name=n, operation='new')
        B = self.M.body(part)
        for side, dw in ((1, 0), (-1, wall)):
            b = len(B[0])
            for k in range(N):
                t = 2 * math.pi * k / N
                p = rr(t, w - 2 * dw, h - 2 * dw, max(1, rad - dw))
                B[0].append((xf + sg * s0, y + p[0], z + p[1]))
                B[0].append((xf + sg * s1, y + (r1 - dw) * math.cos(t), z + (r1 - dw) * math.sin(t)))
            if side < 0:
                continue
            for k in range(N):
                j = (k + 1) % N
                t = 2 * math.pi * (k + .5) / N
                nx = (sg * .4, side * math.cos(t), side * math.sin(t))
                D.Mesh.tri(B, b + 2 * k, b + 2 * j, b + 2 * j + 1, nx)
                D.Mesh.tri(B, b + 2 * k, b + 2 * j + 1, b + 2 * k + 1, nx)

    def finish(self, base):
        for part, ns in self.parts.items():
            t = ns[0]
            if len(ns) > 1:
                self.d.cmd.solid.combine(target=t, tools=ns[1:], operation='join')
            self.d.cmd.body.rename(body=t, name=part)
        self.d.cmd.file.save_as(path=base + '.sc')
        self.d.cmd.file.export(path=base + '.step', format='step')
        self.M.write(base + '.obj', '# Kontur air handling units (models/src/hvac/ahu/build_ahu.py)')
        r = self.d.cmd.inspect.measure()
        bl = r.get('bodies', r) if isinstance(r, dict) else r
        return [(b.get('name') or b.get('body')) for b in bl]
