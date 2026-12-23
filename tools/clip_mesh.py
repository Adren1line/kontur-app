"""Слоистый сеточник для литых деталей «сечение, вытянутое вдоль трубы» (cl1): один список операций даёт и тело SolidCraft, и сетку.

Операции (по порядку, как в CAD): ('add' | 'cut', контур Path в плоскости X–Z, y0, y1) — выдавливание вдоль Y;
('vslot', cx, L, R, z0, z1, top, y0c) — вертикальный паз / отверстие (центр x = cx, y = y0c; прямая часть L, радиус R) от z0 до z1; top(x) — верх материала
(пол кармана или дуга ложемента); ('plate', контур Path в плоскости X–Y, отверстия, z0, z1) — плита, выдавленная по Z.
Сетка: все контуры сводятся в одну плоскую сеть отрезков (разбиение в пересечениях), триангуляция с закреплёнными рёбрами, каждый
треугольник получает признак «материал» в каждом слое по Y; торцы — разность соседних слоёв, стенки — границы. Лишних точек нет: каждая грань
триангулируется заново по своему контуру. Прореживание не применяется — грани ровные."""
import math, os, sys
import numpy as np
from scipy.spatial import Delaunay

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'models', 'src', 'building', 'doorhw'))
import dhlib as D  # noqa: E402

EPS = 1e-6


def orient(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def on_seg(p, a, b, tol=1e-5):
    """Точка p внутри отрезка a–b (не конец) в пределах tol."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    l2 = dx * dx + dy * dy
    t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2
    l = math.sqrt(l2)
    return tol / l < t < 1 - tol / l and abs(orient(a, b, p)) / l < tol


class Net:
    """Точки с объединением совпавших и отрезки, разбитые в пересечениях."""

    def __init__(self):
        self.P, self.K, self.E = [], {}, set()

    def pt(self, p):
        kx, ky = round(p[0] * 1e4), round(p[1] * 1e4)
        for i in (0, -1, 1):
            for j in (0, -1, 1):
                q = self.K.get((kx + i, ky + j))
                if q is not None and math.hypot(self.P[q][0] - p[0], self.P[q][1] - p[1]) < 1e-4:
                    return q
        self.P.append((float(p[0]), float(p[1])))
        self.K[(kx, ky)] = len(self.P) - 1
        return len(self.P) - 1

    def ring(self, R):
        ids = [self.pt(p) for p in R]
        for a, b in zip(ids, ids[1:] + ids[:1]):
            if a != b:
                self.E.add((min(a, b), max(a, b)))

    def split(self):
        segs = list(self.E)
        cut = {s: set() for s in segs}
        for i, (a, b) in enumerate(segs):
            A, B = self.P[a], self.P[b]
            for c, d in segs[i + 1:]:
                C, F = self.P[c], self.P[d]
                if max(A[0], B[0]) < min(C[0], F[0]) - 1e-4 or max(C[0], F[0]) < min(A[0], B[0]) - 1e-4:
                    continue
                if max(A[1], B[1]) < min(C[1], F[1]) - 1e-4 or max(C[1], F[1]) < min(A[1], B[1]) - 1e-4:
                    continue
                den = (B[0] - A[0]) * (F[1] - C[1]) - (B[1] - A[1]) * (F[0] - C[0])
                if abs(den) < 1e-9 or len({a, b, c, d}) < 4:
                    continue
                t = ((C[0] - A[0]) * (F[1] - C[1]) - (C[1] - A[1]) * (F[0] - C[0])) / den
                u = ((C[0] - A[0]) * (B[1] - A[1]) - (C[1] - A[1]) * (B[0] - A[0])) / den
                if -1e-6 <= t <= 1 + 1e-6 and -1e-6 <= u <= 1 + 1e-6:
                    q = self.pt((A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t))
                    cut[(a, b)].add(q)
                    cut[(c, d)].add(q)
        out = set()
        for (a, b) in segs:
            A, B = self.P[a], self.P[b]
            ins = set(cut[(a, b)])
            for q, p in enumerate(self.P):
                if q not in (a, b) and on_seg(p, A, B, 1e-4):
                    ins.add(q)
            ins -= {a, b}
            ch = [a] + sorted(ins, key=lambda q: (self.P[q][0] - A[0]) ** 2 + (self.P[q][1] - A[1]) ** 2) + [b]
            for x, y in zip(ch, ch[1:]):
                if x != y:
                    out.add((min(x, y), max(x, y)))
        self.E = out


def cdt(P, E):
    """Триангуляция Делоне точек P с закреплением рёбер E перебросом диагоналей -> треугольники (против часовой)."""
    A = np.array(P)
    T = [list(t) for t in Delaunay(A, qhull_options='Qbb Qc Qz Qt').simplices]
    T = [t if orient(P[t[0]], P[t[1]], P[t[2]]) > 0 else [t[0], t[2], t[1]] for t in T]
    T = [t for t in T if orient(P[t[0]], P[t[1]], P[t[2]]) > 1e-10]
    em = {}

    def reg(i):
        t = T[i]
        for k in range(3):
            em[(t[k], t[(k + 1) % 3])] = i

    for i in range(len(T)):
        reg(i)
    for (a, b) in E:
        for guard in range(4000):
            if (a, b) in em or (b, a) in em:
                break
            done = False
            for (p, q), i in list(em.items()):
                if p > q or len({p, q, a, b}) < 4 or (q, p) not in em:
                    continue
                if orient(P[a], P[b], P[p]) * orient(P[a], P[b], P[q]) >= 0 or orient(P[p], P[q], P[a]) * orient(P[p], P[q], P[b]) >= 0:
                    continue
                j = em[(q, p)]
                r = next(x for x in T[i] if x not in (p, q))
                s = next(x for x in T[j] if x not in (p, q))
                # переброс p–q -> r–s в выпуклом четырёхугольнике
                if orient(P[r], P[s], P[p]) * orient(P[r], P[s], P[q]) >= -1e-14 or min(abs(orient(P[r], P[s], P[p])), abs(orient(P[r], P[s], P[q]))) < 1e-10:
                    continue
                if guard > 200 and (guard * 7919 + i) % 3 == 0:
                    continue
                for t in (T[i], T[j]):
                    for k in range(3):
                        em.pop((t[k], t[(k + 1) % 3]), None)
                T[i] = [r, p, s] if orient(P[r], P[p], P[s]) > 0 else [r, s, p]
                T[j] = [r, q, s] if orient(P[r], P[q], P[s]) > 0 else [r, s, q]
                reg(i)
                reg(j)
                done = True
                if guard > 200:
                    break
                break
            if not done:
                raise ValueError('ребро не закрепилось %s %s' % (P[a], P[b]))
    return T


def simplify(P, dirs):
    """Направленные граничные рёбра -> без промежуточных точек на прямых (точка степени 2, обе стороны на одной прямой)."""
    nxt, prv = {}, {}
    for a, b in dirs:
        nxt.setdefault(a, []).append(b)
        prv.setdefault(b, []).append(a)
    S = set(dirs)
    for v in list(nxt):
        if len(nxt[v]) == 1 and len(prv.get(v, [])) == 1:
            a, b = prv[v][0], nxt[v][0]
            la = math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1])
            if a != b and la > 1e-9 and abs(orient(P[a], P[b], P[v])) / la < 2e-5 and (P[v][0] - P[a][0]) * (P[b][0] - P[v][0]) + (P[v][1] - P[a][1]) * (P[b][1] - P[v][1]) > 0:
                S.discard((a, v))
                S.discard((v, b))
                S.add((a, b))
                nxt[a] = [b if x == v else x for x in nxt[a]]
                prv[b] = [a if x == v else x for x in prv[b]]
                nxt[v], prv[v] = [], []
    return S


def fill(P, dirs):
    """Область, ограниченная направленными рёбрами (материал слева), -> треугольники по минимуму точек."""
    S = simplify(P, dirs)
    ids = sorted({v for e in S for v in e})
    loc = {v: i for i, v in enumerate(ids)}
    Q = [P[v] for v in ids]
    T = cdt(Q, {(min(loc[a], loc[b]), max(loc[a], loc[b])) for a, b in S})
    out = []
    for t in T:
        c = (sum(Q[v][0] for v in t) / 3, sum(Q[v][1] for v in t) / 3)
        w = 0
        for a, b in S:
            A, B = P[a], P[b]
            if (A[1] > c[1]) != (B[1] > c[1]) and c[0] < (B[0] - A[0]) * (c[1] - A[1]) / (B[1] - A[1]) + A[0]:
                w += 1 if B[1] > A[1] else -1
        if w:
            out.append(tuple(ids[v] for v in t))
    return out


def tri(B, a, b, c, n):
    """Треугольник по координатам с нормалью в сторону n."""
    k = len(B[0])
    B[0].extend((a, b, c))
    D.Mesh.tri(B, k, k + 1, k + 2, n)


def mesh(M, name, ops, seg=None, skip=None):
    """Сетка тела name по списку операций. skip(нормаль, точки) -> True — грань не выводить (скрыта); объём считается до пропуска. -> объём."""
    B = M.body(name)
    full = [[], []]
    pr = [o for o in ops if o[0] in ('add', 'cut')]
    slots = [o for o in ops if o[0] == 'vslot']
    seq = []
    for o in ops:
        if o[0] in ('add', 'cut'):
            seq.append((o[0], o[1].pts2 if hasattr(o[1], 'pts2') else D.ring_pts(o[1], seg), o[2], o[3]))
        elif o[0] == 'vslot':
            _, cx, L, R, z0, z1, top, yc = o
            seq.append(('cut', [(cx - L / 2 - R, z0), (cx + L / 2 + R, z0), (cx + L / 2 + R, z1), (cx - L / 2 - R, z1)], yc - R, yc + R))
    if seq:
        net = Net()
        for _, R, _, _ in seq:
            net.ring(R)
        for _, cx, L, R, z0, z1, top, yc in slots:  # границы прямой части паза — чтобы стенка под угловыми вставками не строилась
            if L > 1e-9:
                net.ring([(cx - L / 2, z0), (cx + L / 2, z0), (cx + L / 2, z1), (cx - L / 2, z1)])
        net.split()
        P = net.P
        T = cdt(P, net.E)
        ys = sorted({round(v, 5) for s in seq for v in s[2:4]})
        # признак материала каждого треугольника в каждом слое
        inside = []
        for t in T:
            c = (sum(P[v][0] for v in t) / 3, sum(P[v][1] for v in t) / 3)
            hit = [D._pip(c, s[1]) for s in seq]
            row = []
            for y0, y1 in zip(ys, ys[1:]):
                ym = (y0 + y1) / 2
                f = False
                for h, s in zip(hit, seq):
                    if h and s[2] < ym < s[3]:
                        f = s[0] == 'add'
                row.append(f)
            inside.append(row)

        def bound(sel):
            em = {}
            for i in sel:
                t = T[i]
                for k in range(3):
                    e = (t[k], t[(k + 1) % 3])
                    if (e[1], e[0]) in em:
                        del em[(e[1], e[0])]
                    else:
                        em[e] = 1
            return list(em)
        n = len(ys) - 1
        W = lambda v, y: (P[v][0], y, P[v][1])  # noqa: E731
        cen = [(sum(P[v][0] for v in t) / 3, sum(P[v][1] for v in t) / 3) for t in T]

        def under(i, y):
            """Стенка рамки паза, закрытая угловой вставкой (на y = yc ± R вне прямой части)."""
            c = cen[i]
            return any(abs(abs(y - yc) - R) < 1e-4 and z0 < c[1] < z1 and L / 2 < abs(c[0] - cx) < L / 2 + R for _, cx, L, R, z0, z1, top, yc in slots)

        def side(a, b, y):
            """То же для стенок рамки x = cx ± (L / 2 + R)."""
            A, B_ = P[a], P[b]
            return any(abs(abs(A[0] - cx) - L / 2 - R) < 1e-4 and abs(abs(B_[0] - cx) - L / 2 - R) < 1e-4 and abs(A[0] - B_[0]) < 1e-4 and abs(y - yc) < R
                       and z0 - 1e-6 < min(A[1], B_[1]) and max(A[1], B_[1]) < z1 + 1e-6 for _, cx, L, R, z0, z1, top, yc in slots)
        for k in range(n + 1):  # торцы на y = ys[k]
            lo = {i for i in range(len(T)) if k > 0 and inside[i][k - 1]}
            hi = {i for i in range(len(T)) if k < n and inside[i][k]}
            for sel, ny in ((lo - hi, 1), (hi - lo, -1)):
                sel = {i for i in sel if not under(i, ys[k])}
                if sel:
                    for t in fill(P, bound(sel)):
                        tri(full, *(W(v, ys[k]) for v in t), (0, ny, 0))
        run = {}
        for k in range(n + 1):  # стенки: одинаковые рёбра соседних слоёв — одной полосой
            S = simplify(P, bound([i for i in range(len(T)) if inside[i][k]])) if k < n else set()
            S = {e for e in S if not side(e[0], e[1], (ys[k] + ys[k + 1]) / 2)} if S else S
            for e in list(run):
                if e not in S:
                    a, b = e
                    nx, nz = P[b][1] - P[a][1], -(P[b][0] - P[a][0])
                    q = (W(a, run[e]), W(b, run[e]), W(b, ys[k]), W(a, ys[k]))
                    tri(full, q[0], q[1], q[2], (nx, 0, nz))
                    tri(full, q[0], q[2], q[3], (nx, 0, nz))
                    del run[e]
            for e in S:
                run.setdefault(e, ys[k])
    for _, cx, L, R, z0, z1, top, yc in slots:  # углы между рамкой и таблеткой паза
        m = 6 if R > 1.4 else 4
        for sx in (-1, 1):
            for sy in (-1, 1):
                C = (cx + sx * L / 2, yc)
                arc = [(C[0] + sx * R * math.cos(j * math.pi / 2 / m), yc + sy * R * math.sin(j * math.pi / 2 / m)) for j in range(m + 1)]
                K = (C[0] + sx * R, yc + sy * R)
                for j in range(m):
                    a, b = arc[j], arc[j + 1]
                    za, zb = top(a[0]), top(b[0])
                    # верх — полосами поперёк X: на дуге ложемента он лежит точно на поверхности
                    tri(full, (a[0], a[1], za), (b[0], b[1], zb), (a[0], K[1], za), (0, 0, 1))
                    if j < m - 1:
                        tri(full, (b[0], b[1], zb), (b[0], K[1], zb), (a[0], K[1], za), (0, 0, 1))
                    tri(full, (a[0], a[1], z0), (b[0], b[1], z0), (K[0], K[1], z0), (0, 0, -1))
                    nr = (C[0] - (a[0] + b[0]) / 2, C[1] - (a[1] + b[1]) / 2, 0)
                    tri(full, (a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], zb), nr)
                    tri(full, (a[0], a[1], z0), (b[0], b[1], zb), (a[0], a[1], za), nr)
    for o in ops:
        if o[0] == 'plate':
            _, O, H, z0, z1 = o
            ro = D.ring_pts(O, seg)
            if D.area2(ro) < 0:
                ro = ro[::-1]
            rh = [D.ring_pts(h, 24) for h in H]
            rh = [q[::-1] if D.area2(q) > 0 else q for q in rh]
            nt = Net()
            for R_ in [ro] + rh:
                nt.ring(R_)
            de = []
            for R_ in [ro] + rh:
                ids = [nt.pt(p) for p in R_]
                de += list(zip(ids, ids[1:] + ids[:1]))
            for t in fill(nt.P, de):
                for z, nz in ((z0, -1), (z1, 1)):
                    tri(full, *((nt.P[v][0], nt.P[v][1], z) for v in t), (0, 0, nz))
            for a, b in de:
                A, C = nt.P[a], nt.P[b]
                nv = (C[1] - A[1], -(C[0] - A[0]), 0)
                tri(full, (*A, z0), (*C, z0), (*C, z1), nv)
                tri(full, (*A, z0), (*C, z1), (*A, z1), nv)
    vol = D.mesh_volume(*full)
    V, F = full
    for t in F:
        p = [V[i] for i in t]
        u, v = [p[1][i] - p[0][i] for i in range(3)], [p[2][i] - p[0][i] for i in range(3)]
        nn = D.cross(u, v)
        ln = math.sqrt(sum(x * x for x in nn))
        if ln < 1e-9 or (skip and skip([x / ln for x in nn], p)):
            continue
        base = len(B[0])
        B[0].extend(p)
        B[1].append((base, base + 1, base + 2))
    weld(B)
    return vol


def weld(B):
    """Объединяет совпавшие вершины тела сетки."""
    K, V, m = {}, [], []
    for p in B[0]:
        k = tuple(round(x * 1e4) for x in p)
        if k not in K:
            K[k] = len(V)
            V.append(p)
        m.append(K[k])
    B[0][:] = V
    B[1][:] = [tuple(m[i] for i in t) for t in B[1] if len({m[i] for i in t}) == 3]


def solid(ctx, name, ops):
    """То же тело в SolidCraft: выдавливания с настоящими дугами, паз — вырез по Z."""
    first = True
    for o in ops:
        if o[0] in ('add', 'cut'):
            _, path, y0, y1 = o
            kw = dict(op='new' if first else ('join' if o[0] == 'add' else 'cut'), mesh=False)
            if not first:
                kw['targets'] = [name]
            ctx.prism(name, '-Y', -y1, y1 - y0, path, **kw)
        elif o[0] == 'plate':
            kw = dict(op='new' if first else 'join', mesh=False)
            if not first:
                kw['targets'] = [name]
            ctx.prism(name, '+Z', o[3], o[4] - o[3], o[1], o[2], **kw)
        else:
            _, cx, L, R, z0, z1, top, yc = o
            c = D.Path().circle((cx, yc), R) if L < 1e-9 else D.stadium_h(yc, cx - L / 2 - R, cx + L / 2 + R, 2 * R)
            ctx.prism(name, '+Z', z0, z1 - z0, c, op='cut', targets=[name], mesh=False)
        first = False
