# dm1: the outlines of the mortises of the door hardware (meta.cut of model.json) taken from the geometry of the models themselves —
# the outline of the mortise = the outline of the item (no clearance is given), the same rounded ends and the same segments as the model
# (an arc of fewer than 24 segments a circle is resampled to 24 on the same circle). Convex parts: the convex hull of the vertices of the
# part projected along the axis of the cut; a part with a recess in its outline (the PUNTO cards with the notches of the knuckles, the strike
# with its tab): the outer loop of its flat face. Run: python3 -I models/src/building/doorhw/dm_cuts.py (rewrites the outlines in meta.cut).
import collections, json, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.dirname(HERE)


def readobj(f):
    V, T, cur = [], collections.defaultdict(list), None
    for l in open(f):
        if l.startswith('v '):
            V.append(tuple(map(float, l.split()[1:4])))
        elif l.startswith('usemtl'):
            cur = l.split()[1]
        elif l.startswith('f '):
            ix = [int(t.split('/')[0]) - 1 for t in l.split()[1:]]
            for k in range(1, len(ix) - 1):
                T[cur].append((ix[0], ix[k], ix[k + 1]))
    return V, T


def area(L):
    return 0.5 * sum(L[i][0] * L[(i + 1) % len(L)][1] - L[(i + 1) % len(L)][0] * L[i][1] for i in range(len(L)))


def hull(P):
    P = sorted(set(P))
    cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in P:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 1e-9:
            lo.pop()
        lo.append(p)
    for p in reversed(P):
        while len(up) >= 2 and cr(up[-2], up[-1], p) <= 1e-9:
            up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]


def plane_axes(a):
    """(u, v) of the outline of a prism along the axis a — the same order as core/mesh.js cutSolid: (a + 1) % 3, (a + 2) % 3."""
    return (a + 1) % 3, (a + 2) % 3


def part_hull(V, T, parts, a):
    iu, iv = plane_axes(a)
    return hull([(round(V[i][iu], 4), round(V[i][iv], 4)) for p in parts for t in T[p] for i in t])


def face_loop(V, T, part, a, side):
    """The outer loop of the flat face of a part at its extreme plane along a (side ±1)."""
    iu, iv = plane_axes(a)
    tr = T[part]
    ext = max(V[i][a] * side for t in tr for i in t) * side
    E = collections.Counter()
    key = lambda i: (round(V[i][iu], 4), round(V[i][iv], 4))
    for t in tr:
        if all(abs(V[i][a] - ext) < 1e-3 for i in t):
            ks = [key(i) for i in t]
            for x, y in ((0, 1), (1, 2), (2, 0)):
                E[tuple(sorted((ks[x], ks[y])))] += 1
    adj = collections.defaultdict(list)
    for (p, q), c in E.items():
        if c == 1:
            adj[p].append(q)
            adj[q].append(p)
    loops, seen = [], set()
    for s in adj:
        if s in seen:
            continue
        L, prev, cur = [s], None, s
        seen.add(s)
        while True:
            nx = [n for n in adj[cur] if n != prev and n not in seen]
            if not nx:
                break
            prev, cur = cur, nx[0]
            L.append(cur)
            seen.add(cur)
        loops.append(L)
    loops.sort(key=lambda L: abs(area(L)), reverse=True)
    L = loops[0]
    # drop the vertices in the middle of a straight run
    out = []
    n = len(L)
    for i in range(n):
        a_, b, c = L[i - 1], L[i], L[(i + 1) % n]
        if abs((b[0] - a_[0]) * (c[1] - a_[1]) - (b[1] - a_[1]) * (c[0] - a_[0])) > 1e-6:
            out.append(b)
    return out


def circ(p, q, r):
    ax, ay = p
    bx, by = q
    cx, cy = r
    d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by))
    if abs(d) < 1e-9:
        return None
    ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d
    uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d
    return ux, uy, math.hypot(ax - ux, ay - uy)


def densify(L, per=24):
    """Arcs (runs of equal short chords on one circle) with fewer than `per` segments a circle: every chord is split into equal parts on
    the circle — the vertices of the model stay, the new ones lie on its circle (outside the chord: the mortise holds the part)."""
    n = len(L)
    seg = lambda k: math.hypot(L[(k + 1) % n][0] - L[k % n][0], L[(k + 1) % n][1] - L[k % n][1])
    # start at a corner (the chords before and after it differ), so that no arc runs over the end of the list
    k0 = next((k for k in range(n) if abs(seg(k - 1) - seg(k)) > 0.1 * max(seg(k), 1e-9)), 0)
    L = L[k0:] + L[:k0]
    out = []
    i = 0
    while i < n:
        s0 = seg(i)
        c = circ(L[i], L[(i + 1) % n], L[(i + 2) % n]) if i + 2 < n and abs(seg(i + 1) - s0) < 0.1 * s0 else None
        if not (c and c[2] < 200 and s0 < c[2]):
            out.append(L[i])
            i += 1
            continue
        j = i + 2
        while j + 1 <= n and abs(seg(j) - s0) < 0.1 * s0 and abs(math.hypot(L[(j + 1) % n][0] - c[0], L[(j + 1) % n][1] - c[1]) - c[2]) < 0.01:
            j += 1
        step = 2 * math.asin(min(1, s0 / 2 / c[2]))
        m = max(1, math.ceil(step / (2 * math.pi / per) - 1e-3))
        for k in range(i, j):
            a0 = math.atan2(L[k][1] - c[1], L[k][0] - c[0])
            a1 = math.atan2(L[(k + 1) % n][1] - c[1], L[(k + 1) % n][0] - c[0])
            d = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
            out.append(L[k])
            for q in range(1, m):
                t = a0 + d * q / m
                out.append((c[0] + c[2] * math.cos(t), c[1] + c[2] * math.sin(t)))
        i = j
    return out


R = lambda L: [[round(p[0], 3), round(p[1], 3)] for p in L]


def load(rel):
    p = os.path.join(SRC, rel, 'model.json')
    return p, json.load(open(p), object_pairs_hook=collections.OrderedDict)


def save(p, d):
    open(p, 'w').write(json.dumps(d, ensure_ascii=False, indent=2) + '\n')


def setcut(d, cid, **kw):
    for c in d['meta']['cut']:
        if c['id'] == cid:
            for k in ('box', 'poly', 'a', 't', 'open'):
                c.pop(k, None)
            n = c.pop('n')
            c.update(kw)
            c['n'] = n
            return
    raise KeyError(cid)


AX = {'x': 0, 'y': 1, 'z': 2}

# PUNTO: the cards in the gap — the outer loop of the face of contact (y = −4.5), with the notches at the knuckles of the other card
p, d = load('doorhinge/punto-100x70x25')
V, T = readobj(os.path.join(os.path.dirname(p), 'model.obj'))
for cid, part in (('cardB', 'plateB'), ('cardA', 'plateA')):
    setcut(d, cid, poly=R(densify(face_loop(V, T, part, 1, -1))), a='y', t=[-4.5, 0], open='+y')
save(p, d)

# Morelli: the cards are ovals R12, the bodies rounded — convex hulls of the parts along Z
p, d = load('doorhinge/morelli-hh')
V, T = readobj(os.path.join(os.path.dirname(p), 'model.obj'))
for cid, part, t, op in (
    ('cardR', 'plateR', [-3.7, 0], '+z'),
    ('bodyRU', 'bodyRU', [-14, -3.7], None),
    ('bodyRD', 'bodyRD', [-25.5, -14], None),
    ('cardL', 'plateL', [-3.7, 0], '+z'),
    ('bodyLU', 'bodyLU', [-14, -3.7], None),
    ('bodyLD', 'bodyLD', [-26, -14], None),
):
    kw = dict(poly=R(densify(part_hull(V, T, [part], 2))), a='z', t=t)
    if op:
        kw['open'] = op
    setcut(d, cid, **kw)
save(p, d)

# the locks: the faceplate R9 ends (hull along X), the strike by its back face (the tab of the strike under a cylinder), the cup of the
# magnetic strike (hull of the box and its insert)
for rel in ('doorlock/lockmag-196-e35', 'doorlock/lockmag-196-e50', 'doorlock/lockmag-196-e60', 'doorlock/lockcyl-85-196'):
    p, d = load(rel)
    V, T = readobj(os.path.join(os.path.dirname(p), 'model.obj'))
    setcut(d, 'face', poly=R(densify(part_hull(V, T, ["faceplate"], 0))), a='x', t=[0, 3], open='-x')
    th = -min(V[i][0] for t in T['strike'] for i in t)
    setcut(d, 'strike', poly=R(densify(face_loop(V, T, 'strike', 0, -1))), a='x', t=[-round(th, 3), 0], open='+x')
    if 'strikeBox' in T:
        setcut(d, 'strikeBox', poly=R(densify(part_hull(V, T, ["strikeBox", "strikeInsert"], 0))), a='x', t=[-15.5, 0], open='+x')
    save(p, d)
print('meta.cut outlines written')
