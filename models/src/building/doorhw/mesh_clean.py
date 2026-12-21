#!/usr/bin/env python3
"""Чистая сетка для программы из замкнутых тел SolidCraft (OBJ, тело = материал), hh6.
clean() — снять лишние вершины внутри кривых граней: остаются только вершины настоящих кромок, плоские грани — плоские, цилиндры — ровными
полосами вдоль образующих, сетка замкнута.
hidden() — номера треугольников, прижатых к соседнему телу той же половины (стержень винта в отверстии, корпус под картой): их не видно никогда."""
import collections
import numpy as np


def read(path):
    """OBJ -> {тело: (V [n, 3], F [m, 3])}; вершины сварены по 0,1 мкм."""
    V, raw, cur = [], {}, None
    for ln in open(path):
        if ln.startswith('v '):
            V.append([float(x) for x in ln.split()[1:4]])
        elif ln.startswith('usemtl '):
            cur = raw.setdefault(ln.split()[1], [])
        elif ln.startswith('f '):
            q = [int(t.split('/')[0]) - 1 for t in ln.split()[1:]]
            cur += [(q[0], q[k], q[k + 1]) for k in range(1, len(q) - 1)]
    out = {}
    for k, F in raw.items():
        ids, W, G = {}, [], []
        for t in F:
            g = []
            for i in t:
                key = tuple(round(c, 4) + 0.0 for c in V[i])
                if key not in ids:
                    ids[key] = len(W)
                    W.append(key)
                g.append(ids[key])
            if len(set(g)) == 3:
                G.append(g)
        out[k] = (np.array(W), np.array(G))
    return out


def closed(F):
    """Каждое ребро — ровно у двух треугольников, пройдено в обе стороны."""
    E = collections.Counter((a, b) for t in F for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])))
    return all(n == 1 and E.get((b, a)) == 1 for (a, b), n in E.items())


def volume(V, F):
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    return float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6)


def thin_arcs(V, F, step, deg=26.0):
    """Проредить дуги острых кромок до шага не больше step(r)°: на каждой дуге остаются равноотстоящие исходные вершины (верх и низ — одни и те же)."""
    V = np.asarray(V, float)
    tri = {i: tuple(map(int, t)) for i, t in enumerate(F)}
    nr0 = lambda t: np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])
    unit = lambda n: n / max(np.linalg.norm(n), 1e-12)
    edge = {(t[k], t[(k + 1) % 3]): i for i, t in tri.items() for k in range(3)}
    N = {i: unit(nr0(t)) for i, t in tri.items()}
    cs = np.cos(np.radians(deg))
    nb = collections.defaultdict(set)
    for (a, b), i in edge.items():
        if N[i] @ N[edge[(b, a)]] <= cs:
            nb[a].add(b)
            nb[b].add(a)

    def circ(v):
        """Окружность через вершину и её соседей по кромке: (r, центр) или None (угол, прямая)."""
        if len(nb[v]) != 2:
            return None
        a, b = (V[w] - V[v] for w in nb[v])
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        if a @ b > -0.88 * la * lb:
            return None
        x = np.cross(a, b)
        q = x @ x
        if q < 1e-10 * (la * lb) ** 2 or q < 1e-16:
            return None
        c = np.cross(x, a) * (b @ b) + np.cross(b, x) * (a @ a)
        c = c / (2 * q)
        return float(np.linalg.norm(c)), V[v] + c
    C = {v: circ(v) for v in nb}
    same = lambda a, b: C.get(a) and C.get(b) and abs(C[a][0] - C[b][0]) < 0.04 * C[a][0] and np.linalg.norm(C[a][1] - C[b][1]) < 0.06 * C[a][0]
    seen, kill = set(), []
    for v0 in sorted(nb):
        if v0 in seen or not C[v0] or C[v0][0] > 60:
            continue
        run, loop = [v0], False
        seen.add(v0)
        for side in (0, 1):
            while True:
                end = run[-1]
                nx = [w for w in nb[end] if w not in run and same(end, w)]
                if side == 0 and len(run) > 2 and run[0] in nb[end] and not nx:
                    loop = True
                if not nx or loop:
                    break
                run.append(nx[0])
                seen.add(nx[0])
            if loop:
                break
            run.reverse()
        r = C[v0][0]
        if loop:
            c = np.mean([V[v] for v in run], axis=0)
            k0 = max(range(len(run)), key=lambda k: tuple(np.round(V[run[k]] - c, 3) @ np.array([[1, 0.01, 0], [0.013, 1e-4, 0], [0.017, 1e-4, 0]])))
            run = run[k0:] + run[:k0]
            n = len(run)
            m = max(3, int(np.ceil(360 / step(r) - 0.01)))
            keep = {run[int(round(i * n / m)) % n] for i in range(m)} if m < n else set(run)
            kill.append([v for v in run if v not in keep])
        else:
            n = len(run) + 1
            ends = [next((w for w in nb[run[0]] if w not in run), None), next((w for w in nb[run[-1]] if w not in run), None)]
            pts = [ends[0]] + run + [ends[1]]
            ang = sum(2 * np.arcsin(min(1, np.linalg.norm(V[pts[i]] - V[pts[i + 1]]) / 2 / r)) for i in range(n))
            m = max(1, int(np.ceil(np.degrees(ang) / step(r) - 0.01)))
            if m < n:
                keep = {pts[int(round(i * n / m))] for i in range(m + 1)}
                kill.append([v for v in run if v not in keep])
    inc = collections.defaultdict(set)
    for i, t in tri.items():
        for v in t:
            inc[v].add(i)
    ring = lambda v: {w for i in inc[v] for w in tri[i]} - {v}
    left = [v for k in kill for v in k]
    for _ in range(12):
        rest = []
        for v in left:
            ok = False
            for u in sorted(nb[v], key=lambda u: np.linalg.norm(V[u] - V[v])):
                both = inc[v] & inc[u]
                if len(both) != 2 or len(ring(v) & ring(u)) != 2:
                    continue
                new = {i: tuple(u if w == v else w for w in tri[i]) for i in inc[v] - both}
                bad = False
                for i, t in new.items():
                    n = nr0(t)
                    l = np.linalg.norm(n)
                    if l < 1e-4 or (n / l) @ N[i] < 0.75:
                        bad = True
                        break
                if bad:
                    continue
                for i in both:
                    for w in tri[i]:
                        inc[w].discard(i)
                    del tri[i]
                for i, t in new.items():
                    tri[i] = t
                    inc[u].add(i)
                inc[v] = set()
                o = [w for w in nb[v] if w != u]
                for w in o:
                    nb[w].discard(v)
                    nb[w].add(u)
                    nb[u].add(w)
                nb[u].discard(v)
                ok = True
                break
            if not ok:
                rest.append(v)
        if not rest or len(rest) == len(left):
            left = rest
            break
        left = rest
    G = list(tri.values())
    used = sorted({v for t in G for v in t})
    m = {v: k for k, v in enumerate(used)}
    return V[used], np.array([[m[v] for v in t] for t in G]), len(left)


def clean(V, F, deg=26.0):
    """Снять вершины, которые SolidCraft ставит внутри кривых граней (вдоль образующих): сетка — только из вершин настоящих кромок.
    Гладкий лоскут — треугольники, соединённые рёбрами с изломом меньше deg°; ось лоскута — направление, вдоль которого нормали не меняются.
    Внутренняя вершина стягивается по образующей в соседнюю, затем диагонали переворачиваются вдоль образующих."""
    V = np.asarray(V, float)
    F = [tuple(map(int, t)) for t in F]
    N = np.cross(V[[t[1] for t in F]] - V[[t[0] for t in F]], V[[t[2] for t in F]] - V[[t[0] for t in F]])
    A = np.linalg.norm(N, axis=1)
    N = N / np.maximum(A, 1e-12)[:, None]
    edge = {}
    for i, t in enumerate(F):
        for k in range(3):
            edge[(t[k], t[(k + 1) % 3])] = i
    cs = np.cos(np.radians(deg))
    smooth = lambda a, b: N[edge[(a, b)]] @ N[edge[(b, a)]] > cs
    # лоскуты
    lab = [-1] * len(F)
    axes = []
    for i0 in range(len(F)):
        if lab[i0] >= 0:
            continue
        L, q = len(axes), [i0]
        lab[i0] = L
        mem = []
        while q:
            i = q.pop()
            mem.append(i)
            t = F[i]
            for k in range(3):
                a, b = t[k], t[(k + 1) % 3]
                j = edge[(b, a)]
                if lab[j] < 0 and smooth(a, b):
                    lab[j] = L
                    q.append(j)
        w = np.sqrt(A[mem])[:, None]
        M = (N[mem] - (N[mem] * w * w).sum(0) / (w * w).sum()) * w
        axes.append(np.linalg.svd(M)[2][2] if len(mem) > 2 else np.array([0, 0, 1.0]))
    tri = {i: t for i, t in enumerate(F)}
    inc = collections.defaultdict(set)
    for i, t in tri.items():
        for v in t:
            inc[v].add(i)
    sharp = {v for (a, b) in edge if not smooth(a, b) for v in (a, b)}
    ring = lambda v: {w for i in inc[v] for w in tri[i]} - {v}

    def nr(t):
        n = np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])
        l = np.linalg.norm(n)
        L = max(np.linalg.norm(V[t[k]] - V[t[k - 1]]) for k in range(3))
        return (n / l) if l > 1e-3 * L else None

    def perp(a, b, ax):
        d = V[a] - V[b]
        return float(np.linalg.norm(d - (d @ ax) * ax))
    todo = {v for v in inc if v not in sharp}
    limits = [0.02, 0.05, 0.1, 0.2, 0.3, 0.45, 0.7, 1, 1.5, 3, 99]     # сначала — сдвиги вдоль образующей
    while todo and limits:
        moved = False
        for v in sorted(todo):
            ax = axes[lab[next(iter(inc[v]))]]
            for u in sorted(ring(v), key=lambda u: perp(u, v, ax)):
                if perp(u, v, ax) > limits[0]:
                    break
                both = inc[v] & inc[u]
                if len(both) != 2 or len(ring(v) & ring(u)) != 2:
                    continue
                new = {i: tuple(u if w == v else w for w in tri[i]) for i in inc[v] - both}
                nn = {i: nr(t) for i, t in new.items()}
                if any(n is None or n @ N[i] < 0.8 for i, n in nn.items()):
                    continue
                for i in both:
                    for w in tri[i]:
                        if w != v:
                            inc[w].discard(i)
                    del tri[i]
                for i, t in new.items():
                    tri[i] = t
                    inc[u].add(i)
                inc[v] = set()
                todo.discard(v)
                moved = True
                break
        if not moved:
            limits.pop(0)
    # диагонали — вдоль образующих
    for _ in range(200):
        n = 0
        E = {}
        for i, t in tri.items():
            for k in range(3):
                E[(t[k], t[(k + 1) % 3])] = i
        done = set()
        for (a, b), i in list(E.items()):
            j = E[(b, a)]
            if a > b or lab[i] != lab[j] or i in done or j in done:
                continue
            c = next(w for w in tri[i] if w not in (a, b))
            d = next(w for w in tri[j] if w not in (a, b))
            if c == d or (c, d) in E or (d, c) in E:
                continue
            ax = axes[lab[i]]
            flat = nr(tri[i]) is not None and nr(tri[j]) is not None and nr(tri[i]) @ nr(tri[j]) > 1 - 1e-9
            if flat or perp(c, d, ax) > perp(a, b, ax) - 1e-4:
                continue
            t1, t2 = (a, d, c), (d, b, c)
            n1, n2 = nr(t1), nr(t2)
            o = nr(tri[i]) if nr(tri[i]) is not None else N[i], nr(tri[j]) if nr(tri[j]) is not None else N[j]
            if n1 is None or n2 is None or n1 @ n2 < 0.3 or min(n1 @ (o[0] + o[1]), n2 @ (o[0] + o[1])) < 0.4:
                continue
            tri[i], tri[j] = t1, t2
            done |= {i, j}
            n += 1
        if not n:
            break
    G = list(tri.values())
    used = sorted({v for t in G for v in t})
    m = {v: k for k, v in enumerate(used)}
    return V[used], np.array([[m[v] for v in t] for t in G])


def inside(V, F, Q):
    """Точки Q внутри замкнутого тела (чётность луча почти вдоль X)."""
    D = np.array([1, 1.23e-4, 3.71e-4])
    a = V[F[:, 0]]
    e1, e2 = V[F[:, 1]] - a, V[F[:, 2]] - a
    h = np.cross(D, e2)
    det = np.einsum('ij,ij->i', e1, h)
    ok = np.abs(det) > 1e-12
    a, e1, e2, h, det = a[ok], e1[ok], e2[ok], h[ok], det[ok]
    lo, hi = V.min(0), V.max(0)
    out = np.zeros(len(Q), bool)
    cand = np.where(((Q > lo) & (Q < hi)).all(1))[0]
    for s in range(0, len(cand), 400):
        idx = cand[s:s + 400]
        w = Q[idx][:, None, :] - a[None]
        u = np.einsum('ijk,jk->ij', w, h) / det
        q = np.cross(w, e1[None])
        v = np.einsum('ijk,k->ij', q, D) / det
        t = np.einsum('ijk,jk->ij', q, e2) / det
        out[idx] = ((u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0)).sum(1) % 2 == 1
    return out


def hidden(V, F, others, off=0.03, step=0.7):
    """True у треугольников, все пробные точки которых (сеткой step мм) в 0,03 мм снаружи лежат внутри соседнего тела."""
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    n = np.cross(b - a, c - a)
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    L = np.max([np.linalg.norm(b - a, axis=1), np.linalg.norm(c - b, axis=1), np.linalg.norm(a - c, axis=1)], axis=0)
    hid = np.ones(len(F), bool)
    lev = np.clip(np.ceil(L / step), 2, 40).astype(int)
    for k in (2, 5, 40):                                        # грубо, потом подробно — только ещё не увиденные
        idx = np.where(hid)[0]
        Q, own = [], []
        for i in idx:
            m = min(k, lev[i])
            for p in range(m + 1):
                for q in range(m + 1 - p):
                    w = np.array([p, q, m - p - q]) / m * 0.97 + 0.01
                    Q.append(w[0] * a[i] + w[1] * b[i] + w[2] * c[i] + n[i] * off)
                    own.append(i)
        if not Q:
            break
        Q = np.array(Q)
        r = np.zeros(len(Q), bool)
        for o in others:
            left = np.where(~r)[0]
            r[left] = inside(o[0], o[1], Q[left])
        hid[np.unique(np.array(own)[~r])] = False
    return hid


def seen(parts, dirs=90, px=0.15):
    """{тело: True у треугольников, видимых хотя бы с одного направления}: буфер глубины с шагом px мм; направления — по сфере и
    сгущённые вокруг лица карт (+Z, конус 35°). parts — {тело: (V, F)} одной половины петли (замкнутые тела)."""
    g = np.pi * (3 - np.sqrt(5))
    k = np.arange(dirs)
    ring = lambda z: np.stack([np.sqrt(1 - z * z) * np.cos(g * k), np.sqrt(1 - z * z) * np.sin(g * k), z], 1)
    D = np.vstack([[0, 0, 1.0], ring(1 - (k + 0.5) / dirs * (1 - np.cos(np.radians(35)))), ring(1 - 2 * (k + 0.5) / dirs)])
    T = np.vstack([V[F] for V, F in parts.values()])
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    vis = np.zeros(len(T), bool)
    for d in D:
        r = np.cross(d, [0.0, 1, 0] if abs(d[1]) < 0.9 else [1.0, 0, 0])
        r /= np.linalg.norm(r)
        P = T @ np.stack([r, np.cross(d, r), d]).T
        lo = P[:, :, :2].min((0, 1)) - px
        W, H = np.ceil((P[:, :, :2].max((0, 1)) + px - lo) / px).astype(int) + 1
        zb, ib = np.full((H, W), -1e9), np.full((H, W), -1)
        Q = (P[:, :, :2] - lo) / px
        for i in np.where(n @ d > 0.02)[0]:
            (x0, y0), (x1, y1), (x2, y2) = Q[i]
            a0, a1 = int(min(x0, x1, x2)), int(max(x0, x1, x2)) + 1
            b0, b1 = int(min(y0, y1, y2)), int(max(y0, y1, y2)) + 1
            det = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
            if abs(det) < 1e-9:
                continue
            X, Y = np.arange(a0, a1 + 1)[None], np.arange(b0, b1 + 1)[:, None]
            u = ((y1 - y2) * (X - x2) + (x2 - x1) * (Y - y2)) / det
            v = ((y2 - y0) * (X - x2) + (x0 - x2) * (Y - y2)) / det
            z = u * P[i, 0, 2] + v * P[i, 1, 2] + (1 - u - v) * P[i, 2, 2]
            s = zb[b0:b1 + 1, a0:a1 + 1]
            ok = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (z > s)
            s[ok] = z[ok]
            ib[b0:b1 + 1, a0:a1 + 1][ok] = i
        vis[np.unique(ib[ib >= 0])] = True
    out, m = {}, 0
    for name, (_, F) in parts.items():
        out[name] = vis[m:m + len(F)]
        m += len(F)
    return out
