#!/usr/bin/env python3
"""Аппараты щита на DIN-рейку и корпуса щитов — без марки, по чертежам (задание em1; правило владельца «Щит — без марки производителя»).

Из одних и тех же данных получаются лёгкая сетка программы (ступени near / mid / far) и тело SolidCraft (source.sc, source.step).
Оси: x — вдоль рейки (левый край 0; у корпуса — середина), y = 0 — плоскость полок рейки (у корпуса — плоскость стены), лицо в −y, z = 0 — ось рейки
(у корпуса — середина короба). В данных d — расстояние от плоскости рейки к лицу (y = −d). Числа — с DXF и чертежей образца (`src` записи).
usage: python3 -B tools/sc-din.py [--sc [--step папка]] [--only id,id] [--out папка]     → models/src/electrical/{din,panelbox}/<id>/{model.obj, model.mtl, model.json, source.sc}
"""
import json, math, os, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
WHITE, GREY, DARK, STEEL, SLOT, YEL, PIT = '#f1f1ec', '#dcddd8', '#2f3338', '#8f959b', '#3a3e44', '#f0be1c', '#5d6166'
LEV, BEAK, SWL = '#23272b', '#3a3f46', '#666a70'      # ручка и клюв автомата — почти чёрные (владелец, 2026-12-24); рычаг рубильника и переключателей — тёмно-серый
STEP = os.path.abspath(sys.argv[sys.argv.index('--step') + 1]) if '--step' in sys.argv else None      # папка для STEP владельцу
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
D = (0, -1, 0)      # ось d
add = lambda a, b, k=1.0: tuple(a[i] + b[i] * k for i in range(3))
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def area(P): return sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P))) / 2


DET = False      # подробный проход: те же построители дают ступень near (em4), без него — лёгкую lite


def ngon(cx, cy, r, n, a0=None):
    """Многоугольник той же площади, что круг."""
    if DET and n <= 12: n = {5: 10, 6: 12, 8: 16, 12: 28}.get(n, n)
    k = math.sqrt(math.pi / (n / 2 * math.sin(2 * math.pi / n))); a0 = math.pi / n if a0 is None else a0
    return [(cx + r * k * math.cos(a0 + 2 * math.pi * i / n), cy + r * k * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)]


def rect(x0, y0, x1, y1): return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def earcut(out, holes):
    """Триангуляция без новых точек: контур против часовой, отверстия — мостиками, потом уши (n + 2h − 2 треугольника)."""
    P = [tuple(p) for p in out]; ring = list(range(len(P)))
    if area(out) < 0: ring = ring[::-1]
    left = []
    for h in holes:
        b = len(P); P += [tuple(p) for p in h]; idx = list(range(b, b + len(h))); left.append(idx if area(h) < 0 else idx[::-1])
    cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    def hit(a, b, c, d): return cr(a, b, c) * cr(a, b, d) < -1e-9 and cr(c, d, a) * cr(c, d, b) < -1e-9
    while left:
        best = None; E = [(ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring))] + [(h[i], h[(i + 1) % len(h)]) for h in left for i in range(len(h))]
        for hi, h in enumerate(left):
            for j, a in enumerate(h):
                for i, b in enumerate(ring):
                    d = math.dist(P[a], P[b])
                    if best and d >= best[0]: continue
                    if any(hit(P[a], P[b], P[c], P[e]) for c, e in E if a not in (c, e) and b not in (c, e)): continue
                    best = (d, hi, j, i)
        _, hi, j, i = best; h = left.pop(hi); ring = ring[:i + 1] + h[j:] + h[:j + 1] + ring[i:]
    T = []
    while len(ring) > 3:
        cand = None
        for k in range(len(ring)):
            a, b, c = ring[k - 1], ring[k], ring[(k + 1) % len(ring)]; s = cr(P[a], P[b], P[c])
            if s <= 1e-9: continue
            if any(P[q] not in (P[a], P[b], P[c]) and cr(P[a], P[b], P[q]) >= -1e-9 and cr(P[b], P[c], P[q]) >= -1e-9 and cr(P[c], P[a], P[q]) >= -1e-9 for q in ring): continue
            l = max(math.dist(P[a], P[b]), math.dist(P[b], P[c]), math.dist(P[c], P[a])); sc = s / l / l
            if cand is None or sc > cand[0]: cand = (sc, k, (a, b, c))
        if cand is None:      # вырожденный остаток: точка на прямой
            k = min(range(len(ring)), key=lambda k: abs(cr(P[ring[k - 1]], P[ring[k]], P[ring[(k + 1) % len(ring)]]))); ring.pop(k); continue
        T.append(cand[2]); ring.pop(cand[1])
    T.append(tuple(ring)); return P, T


class Model:
    """Сетка по ступеням и материалам: тело OBJ «<ступень>_<цвет>» + очередь команд SolidCraft (sc)."""

    def __init__(self): self.B, self.sc = {}, []

    def tri(self, st, col, a, b, c): self.B.setdefault((st, col), []).append((a, b, c))

    def quad(self, st, col, a, b, c, d): self.tri(st, col, a, b, c); self.tri(st, col, a, c, d)

    def panel(self, st, col, o, u, v, out, holes=()):
        """Плоская грань с ямками: holes — [(контур, глубина, цвет стенок, цвет дна | None)]; нормаль u × v наружу."""
        n = cross(u, v); W = lambda p, w=0.0: tuple(o[i] + p[0] * u[i] + p[1] * v[i] - w * n[i] for i in range(3))
        P, T = earcut(out, [h[0] for h in holes])
        for t in T: self.tri(st, col, *[W(P[i]) for i in t])
        for h, dep, wc, bc in holes:
            h = h if area(h) > 0 else h[::-1]
            for i in range(len(h)):
                a, b = h[i], h[(i + 1) % len(h)]
                if wc: self.quad(st, wc, W(a), W(b), W(b, dep), W(a, dep))
            if bc:
                P2, T2 = earcut(h, [])
                for t in T2: self.tri(st, bc, *[W(P2[i], dep) for i in t])

    def ext(self, st, col, prof, x0, x1, caps=(1, 1), skip=(), holes=(), sc=None):
        """Боковой профиль [(d, z)] против часовой, выдавленный по x. skip — рёбра без грани; holes — ямки [(вид 'f' | 't' | 'b', контур, глубина, стенки, дно)]:
        'f' — на лице (x, z), 't' / 'b' — сверху / снизу (x, d); ложатся на то ребро, которое их накрывает."""
        if area(prof) < 0: prof = prof[::-1]
        n = len(prof); q = lambda x, p: (x, -p[0], p[1]); used = {}
        for h in holes:
            cx = sum(p[1] for p in h[1]) / len(h[1]); best = None
            for i in range(n):
                a, b = prof[i], prof[(i + 1) % n]
                if h[0] == 'f' and abs(a[0] - b[0]) < 0.8 and a[1] < cx < b[1]: best = i if best is None or a[0] > prof[best][0] else best
                if h[0] == 't' and abs(a[1] - b[1]) < 0.8 and b[0] < cx < a[0]: best = i if best is None or a[1] > prof[best][1] else best
                if h[0] == 'b' and abs(a[1] - b[1]) < 0.8 and a[0] < cx < b[0]: best = i if best is None or a[1] < prof[best][1] else best
            if best is None: raise ValueError('ямка вне граней: %r' % (h,))
            used.setdefault(best, []).append(h)
        for i in range(n):
            if i in skip: continue
            a, b = prof[i], prof[(i + 1) % n]
            if i in used:
                k = used[i][0][0]; H = [h[1:] for h in used[i]]
                if k == 'f': self.panel(st, col, (0, -a[0], 0), X, Z, rect(x0, a[1], x1, b[1]), H)
                elif k == 't': self.panel(st, col, (0, 0, a[1]), X, Y, rect(x0, -a[0], x1, -b[0]), [([(x, -d) for x, d in h[0]],) + h[1:] for h in H])
                else: self.panel(st, col, (0, 0, a[1]), X, D, rect(x0, a[0], x1, b[0]), H)
            else: self.quad(st, col, q(x0, a), q(x1, a), q(x1, b), q(x0, b))
        P, T = earcut(prof, [])
        for t in T:
            if caps[0]: self.tri(st, col, *[q(x0, P[i]) for i in t])
            if caps[1]: self.tri(st, col, *[q(x1, P[i]) for i in t[::-1]])
        if st in ('near', 'door', 'ins', 'bar', 'pin', 'cap') and sc is not False: self.sc.append(('ext', prof, x0, x1, [h for h in holes]))

    def box(self, st, col, x0, x1, d0, d1, z0, z1, back=False):
        if DET and st == 'near' and not back and min(x1 - x0, d1 - d0, z1 - z0) > 1.4: return slab(self, col, rect(d0, z0, d1, z1), x0, x1, 0.35, skip=(3,))
        self.ext(st, col, rect(d0, z0, d1, z1), x0, x1, skip=() if back else (3,))

    def flat(self, st, col, x0, x1, d, z0, z1):
        """Накладной прямоугольник на лице (окошко, шов)."""
        self.quad(st, col, (x0, -d, z0), (x1, -d, z0), (x1, -d, z1), (x0, -d, z1))

    def count(self, st): return sum(len(t) for (s, _), t in self.B.items() if s == st)

    def write(self, d, rec):
        os.makedirs(d, exist_ok=True); L = ['# tools/sc-din.py', 'mtllib model.mtl']; idx = {}; V = []; F = []
        M = []; parts = {}
        for (st, col), T in self.B.items():
            nm = st + '_' + col[1:]; M.append((nm, col)); parts.setdefault(st, []).append((nm, col)); F += ['o ' + nm, 'usemtl ' + nm]
            for t in T:
                r = []
                for p in t:
                    k = tuple(round(c, 3) + 0.0 for c in p)
                    if k not in idx: idx[k] = len(V) + 1; V.append(k)
                    r.append(idx[k])
                if len(set(r)) == 3: F.append('f %d %d %d' % tuple(r))
        open(d + '/model.obj', 'w').write('\n'.join(L + ['v %g %g %g' % v for v in V] + F) + '\n')
        open(d + '/model.mtl', 'w').write(''.join('newmtl %s\nKd %.4f %.4f %.4f\nd %g\n' % ((nm,) + tuple(int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)) + (rec.get('glass', {}).get(c, 1),)) for nm, c in M))
        tag = rec['name']
        J = {'id': rec['id'], 'section': 'electrical', 'type': rec['type'], 'brand': 'уточнить', 'series': '', 'art': 'уточнить', 'name': tag, 'source': 'SolidCraft (tools/sc-din.py). ' + rec['src'],
             'units': 'mm', 'axes': ['x', 'y', 'z'], 'origin': [0, 0, 0], 'materials': {nm: {'tag': tag} for nm, _ in M},
             'parts': [{'id': st, 'tag': rec.get('tags', {}).get(st, tag), 'select': {'mat': [nm for nm, _ in L_]}} for st, L_ in parts.items()], 'meta': rec['meta'], 'ports': rec.get('ports', [])}
        open(d + '/model.json', 'w').write(json.dumps(J, ensure_ascii=False, indent=2) + '\n')

    def solid(self, d):
        """Тело SolidCraft из тех же профилей: каждый профиль — выдавливание, ямки — вычитание."""
        import solidcraft as sc
        dc = sc.headless(allow_paths=[d] + ([STEP] if STEP else [])); n = 0; bodies = []
        def prism(o, u, v, P, dist, nm):
            nonlocal n; n += 1
            dc.cmd.sketch.create(plane={'origin': [round(c, 4) for c in o], 'x_dir': list(u), 'y_dir': list(v)}, name='sk%d' % n)
            P = P if area(P) > 0 else P[::-1]
            P = [q for i, q in enumerate(P) if math.dist(q, P[i - 1]) > 1e-3]
            for i in range(len(P)): dc.cmd.sketch.line(points=[[round(c, 4) for c in P[i]], [round(c, 4) for c in P[(i + 1) % len(P)]]])
            dc.cmd.sketch.finish(); dc.cmd.solid.extrude(distance=dist, operation='new', body_name=nm)
        for i, (_, prof, x0, x1, holes) in enumerate(self.sc):
            nm = 'B%d' % i; cut = []
            if _ == 'pl': prism((0, 0, x0), X, D, prof, 2 * x0, nm); bodies.append(nm); continue      # профиль изолятора вдоль шины
            if _ == 'fr': prism((0, -x0, 0), X, Z, prof, x1 - x0, nm); bodies.append(nm); continue      # призма от лица наружу (винт шины)
            prism((x1, 0, 0), D, Z, prof, x1 - x0, nm)
            for j, (k, h, dep, _, _) in enumerate(holes):
                c = 'C%d_%d' % (i, j); cx = sum(p[1] for p in h) / len(h); cut.append(c)
                if k == 'f': lv = max(a[0] for a, b in zip(prof, prof[1:] + prof[:1]) if abs(a[0] - b[0]) < 0.8 and min(a[1], b[1]) < cx < max(a[1], b[1])); prism((0, -(lv - dep), 0), X, Z, h, dep, c)
                else:
                    zs = [a[1] for a, b in zip(prof, prof[1:] + prof[:1]) if abs(a[1] - b[1]) < 0.8 and min(a[0], b[0]) < cx < max(a[0], b[0])]
                    lv = max(zs) - dep if k == 't' else min(zs)
                    prism((0, 0, lv), X, Y, [(x, -q) for x, q in h], dep, c)
            if cut: dc.cmd.solid.combine(target=nm, tools=cut, operation='cut', body_name=nm)
            bodies.append(nm)
        dc.cmd.file.save_as(path=d + '/source.sc')
        if STEP: os.makedirs(STEP, exist_ok=True); dc.cmd.file.export(path=STEP + '/' + os.path.basename(d) + '.step', format='step')
        s = dc.changes(); print('   SolidCraft:', len(bodies), 'тел;', s.splitlines()[0][:110] if s else ''); dc.close() if hasattr(dc, 'close') else None


# ------------------------------------------------------------------ детали аппаратов
def screw(x, z, r=3.55): return ('f', ngon(x, z, r, 8 if r > 2.8 else 6), 1.4, PIT, STEEL), (x, z, r)
def wire(k, x, d, sx=7.4, sy=8.4): return (k, [(x - sx / 2, d - sy / 2), (x + sx / 2, d - sy / 2), (x + sx / 2, d + sy / 4), (x + sx / 4, d + sy / 2), (x - sx / 4, d + sy / 2), (x - sx / 2, d + sy / 4)], 8.0, PIT, DARK)
def hole4(k, x0, x1, y0, y1, dep=8.0, w=PIT, b=DARK): return (k, rect(x0, y0, x1, y1), dep, w, b)


def level(prof, z):
    n = len(prof); return max(prof[i][0] for i in range(n) if abs(prof[i][0] - prof[(i + 1) % n][0]) < 0.8 and min(prof[i][1], prof[(i + 1) % n][1]) < z < max(prof[i][1], prof[(i + 1) % n][1]))


def body(m, prof, w, screws=(), holes=(), seams=(), mid=None, lever=None, col=WHITE, latch=True, foot=-45.6):
    """Корпус: профиль на всю ширину, винты с крестом, окна проводов, швы полюсов, защёлка; средняя ступень (≤ 40 треугольников) и брусок."""
    zs = sorted(p[1] for p in prof); dmax = max(p[0] for p in prof); fr = [p for p in prof if p[0] > dmax - 2.6]; n0, n1 = min(p[1] for p in fr), max(p[1] for p in fr); sh = level(prof, n1 + 2); sl = level(prof, n0 - 2)
    # места печати на плечах: полоса у шейки, свободная от винтов и колодок
    up = min([z - r for _, z, r in map(lambda s: (tuple(s) + (3.55,))[:3], screws) if z > n1] + [p[1] for p in prof if p[1] > n1 + 1 and p[0] < sh - 1 and p[0] > 1] + [zs[-1]])
    dn = max([z + r for _, z, r in map(lambda s: (tuple(s) + (3.55,))[:3], screws) if z < n0] + [p[1] for p in prof if p[1] < n0 - 1 and p[0] < sl - 1 and p[0] > 1] + [zs[0]])
    m.info = {'w': w, 'neck': dmax, 'n': (n0, n1), 'z': (zs[0], zs[-1]), 't': (n1 + 0.5, min(up - 0.3, n1 + 6), sh), 'b': (max(dn + 0.3, n0 - 6), n0 - 0.5, sl)}
    m.info['col'] = col
    if DET: return body_d(m, prof, w, screws, holes, seams, lever, col, latch, foot)
    S = [screw(*s) for s in screws]
    m.ext('near', col, prof, 0, w, holes=[s[0] for s in S if s[1][2] > 2.5] + list(holes))
    for _, (x, z, r) in S:
        d = level(prof, z) - (1.4 if r > 2.5 else 0) + 0.12
        if r <= 2.5: m.panel('near', STEEL, (0, -d + 0.06, 0), X, Z, ngon(x, z, r, 6))      # мелкий винт — накладной кружок
        a = r * 0.72; b = r * 0.17
        m.flat('near', SLOT, x - a, x + a, d, z - b, z + b); m.flat('near', SLOT, x - b, x + b, d, z - a, z + a)
    zs = sorted(p[1] for p in prof)
    dmax = max(p[0] for p in prof); fr = [p for p in prof if p[0] > dmax - 2.6]; n0, n1 = min(p[1] for p in fr), max(p[1] for p in fr); sh = level(prof, n1 + 6); sl = level(prof, n0 - 6)
    for x in seams:
        for z0, z1, d in ((n1, zs[-1], sh), (n0 + 1.6, n1 - 1.6, dmax), (zs[0], n0, sl)): m.flat('near', '#8f938f', x - 0.12, x + 0.12, d + 0.06, z0, z1)
    if latch:      # жёлтая защёлка снизу
        for x in ([w / 2] if w < 46 else [w / 6, w * 5 / 6]): m.box('near', YEL, x - 5.6, x + 5.6, -5.5, 0, foot, zs[0])
    P = [(-5.5, zs[0]), (sl, zs[0]), (sl, n0), (dmax, n0), (dmax, n1), (sh, n1), (sh, zs[-1]), (-5.5, zs[-1])]
    m.ext('mid', col, P, 0, w, skip=(7,), sc=False)
    if lever: m.box('mid', lever[5] if len(lever) > 5 else LEV, lever[0], lever[1], lever[2], lever[3], *lever[4])
    m.box('far', col, 0, w, 0, dmax, zs[0], zs[-1])


def body_d(m, prof, w, screws, holes, seams, lever, col, latch, foot):
    """Корпус подробной ступени: скруглённая шейка, фаски по торцам, винты в колодцах, пластины в окнах зажимов, защёлка с вырезом."""
    A = neck(prof); H = []; zs = sorted(p[1] for p in prof)
    for s in screws:
        x, z, r = (tuple(s) + (3.55,))[:3]; d = level(prof, z); lo, hi = [(min(a[1], b[1]), max(a[1], b[1])) for a, b in zip(prof, prof[1:] + prof[:1]) if abs(a[0] - b[0]) < 0.8 and abs(max(a[0], b[0]) - d) < 0.9 and min(a[1], b[1]) < z < max(a[1], b[1])][0]
        if z - r < lo + 0.1 or z + r > hi - 0.1 or x - r < 0.5 or x + r > w - 0.5: r = min(z - lo, hi - z, x - 0.4, w - 0.4 - x) - 0.15
        if r > 1.1: H.append(dscrew(m, x, z, d, r, 16 if r > 2.8 else 12, 2.6 if r > 2.8 else 1.9))
    for h in holes:
        H.append(h); k, P, dep = h[:3]
        if k in 'tb' and dep >= 7 and len(P) == 4:
            x0, x1, d0, d1 = min(p[0] for p in P), max(p[0] for p in P), min(p[1] for p in P), max(p[1] for p in P); zf = max(zs) if k == 't' else min(zs); sg = -1 if k == 't' else 1
            top = [b[1] for a, b in zip(prof, prof[1:] + prof[:1]) if abs(a[1] - b[1]) < 0.8 and min(a[0], b[0]) < (d0 + d1) / 2 < max(a[0], b[0])]; zf = max(top) if k == 't' else min(top)
            if x1 - x0 > 3 and d1 - d0 > 4: m.ext('near', '#a9adb1', rect(d1 - 1.5, *sorted((zf + sg * 3.5, zf + sg * 7.9)), ) if False else [(d1 - 1.5, min(zf + sg * 3.5, zf + sg * 7.9)), (d1 - 0.4, min(zf + sg * 3.5, zf + sg * 7.9)), (d1 - 0.4, max(zf + sg * 3.5, zf + sg * 7.9)), (d1 - 1.5, max(zf + sg * 3.5, zf + sg * 7.9))], x0 + 0.4, x1 - 0.4, sc=False)
    slab(m, col, A, 0, w, 0.35, holes=H); i = m.info
    for x in seams:
        for z0, z1, d in ((i['n'][1], zs[-1], i['t'][2]), (i['n'][0] + 2, i['n'][1] - 2, i['neck']), (zs[0], i['n'][0], i['b'][2])): m.flat('near', '#8f938f', x - 0.16, x + 0.16, d + 0.05, z0, z1)
    if latch and foot < zs[0] - 2:
        for x in ([w / 2] if w < 46 else [w / 6, w * 5 / 6]): foot_(m, x, foot, zs[0], min(5.7, w / 2 - 0.6))


def port(i, x, d, zt, zb, s=(7.4, 8.4), xb=None, db=None):
    """Две клеммы полюса: окно сверху и снизу (координаты окна — с вида сверху)."""
    R = []
    for k, z, dz, x_, d_, nm in (('t', zt, -1, x, d, 'верхняя'), ('b', zb, 1, x if xb is None else xb, d if db is None else db, 'нижняя')):
        if z is None: continue
        R.append({'id': k + str(i), 's': 'terminal', 'd': 0, 'p': [x_, -d_, z], 'dir': [0, 0, dz], 'align': False, 'mirrorX': False, 'n': 'клемма %s %d: окно %g×%g мм' % (nm, i + 1, s[0], s[1]), 'size': list(s), 'depth': 8, 'pole': i})
    return R


# Профиль АВ (DXF R9F12116, вид справа): шейка 60 × 45, плечо 44, высота 81, паз под рейку 35
AV = [(-4, 40.4), (-5.5, 31), (-5.5, 25.4), (-3.7, 15), (-2.5, 15), (0, 17.6), (0, -18.5), (-1.6, -18.5), (-5.5, -21), (-5.5, -40.3), (44, -40.3), (44, -22.5), (58.6, -22.5), (60, -21), (60, 21), (58.6, 22.5), (44, 22.5), (44, 40.4)]
P_ = 17.7


def lever_av(m, x0, x1, n):
    """Клювы полюсов и общая ручка: сечения с вида сбоку (1P — ромб, несколько полюсов — шестигранник)."""
    for i in range(n):
        x = P_ * i + x0
        m.ext('near', BEAK, [(60, -14.8), (62.2, -12.6), (63, -8.4), (62.2, -4.4), (60, -2.3)], x + 3.8, x + 13.8, skip=(4,))
    h = [(66, -15.2), (62.8, -12.2), (60, -15.2), (63.1, -18)] if n == 1 else [(68.6, -18.2), (66.8, -12.6), (62.6, -12.6), (60.2, -16), (62, -19.8), (66.2, -20.7)]
    m.ext('near', LEV, h, x0 + 0.9, x1 - 0.9)


def breaker(n, holes_d=17.0):
    """Автомат n полюсов по 17,7 мм (DXF R9F12116, R9F12316)."""
    m = Model(); w = round(P_ * n, 2); xs = [P_ * i + 8.85 for i in range(n)]
    body(m, AV, w, [(x, z) for x in xs for z in (34, -33.8)], [wire(k, x, holes_d) for x in xs for k in 'tb'], [P_ * i for i in range(1, n)], lever=(2, w - 2, 60, 66, (-18.5, -12.5)))
    lever_av(m, 0, w, n)
    return m, w, {'label': [1.6, 60, 1.5, P_ - 1.6, 20.5]}, [p for i, x in enumerate(xs) for p in port(i, x, holes_d, 40.4, -40.3)]


# ------------------------------------------------------------------ подробная ступень (em4): до 1500 треугольников на модуль; прежняя лёгкая форма — ступень lite
def arcz(cd, cz, r, a0, a1, n): return [(cd + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def inset(P, c):
    """Профиль, сдвинутый внутрь на c (угол не дальше двух c)."""
    P = P if area(P) > 0 else P[::-1]; n = len(P); R = []
    for i in range(n):
        a, b, q = P[i - 1], P[i], P[(i + 1) % n]; u = [(b[0] - a[0]), (b[1] - a[1])]; v = [(q[0] - b[0]), (q[1] - b[1])]
        lu, lv = math.hypot(*u) or 1, math.hypot(*v) or 1; n1, n2 = (-u[1] / lu, u[0] / lu), (-v[1] / lv, v[0] / lv); m = (n1[0] + n2[0], n1[1] + n2[1]); k = c / max(0.5, (m[0] ** 2 + m[1] ** 2) / 2)
        R.append((b[0] + m[0] * k, b[1] + m[1] * k))
    return R


def slab(m, col, prof, x0, x1, c=0.35, caps=(1, 1), skip=(), holes=(), ends=(1, 1)):
    """Призма с фаской c по торцам: выдавливание, скос до сдвинутого профиля и торцы (ends — у каких торцов фаска)."""
    prof = prof if area(prof) > 0 else prof[::-1]; Q = inset(prof, c); a, b = x0 + c * ends[0], x1 - c * ends[1]
    m.ext('near', col, prof, a, b, caps=(0, 0), skip=skip, holes=holes, sc=False); m.sc.append(('ext', prof, x0, x1, list(holes)))
    n = len(prof); W = lambda x, p: (x, -p[0], p[1])
    for i in range(n):
        j = (i + 1) % n
        if i in skip: continue
        if ends[0]: m.quad('near', col, W(x0, Q[i]), W(a, prof[i]), W(a, prof[j]), W(x0, Q[j]))
        if ends[1]: m.quad('near', col, W(b, prof[i]), W(x1, Q[i]), W(x1, Q[j]), W(b, prof[j]))
    for k, x in enumerate((x0, x1)):
        if not caps[k]: continue
        P, T = earcut(Q if ends[k] else prof, [])
        for t in T: m.tri('near', col, *[W(x, P[i]) for i in (t if k == 0 else t[::-1])])


def cross_(x, z, a, b, w=None): v = w or b; return [(x - a, z - b), (x - v, z - b), (x - v, z - a), (x + v, z - a), (x + v, z - b), (x + a, z - b), (x + a, z + b), (x + v, z + b), (x + v, z + a), (x - v, z + a), (x - v, z + b), (x - a, z + b)]


def dscrew(m, x, z, d, r=3.55, n=16, dep=2.6):
    """Винт в круглом колодце: головка с крестовым шлицем ниже лица на 1 мм; возвращает колодец для корпуса."""
    if r < 2.75:      # мелкий винт: колодец на десять граней, дно — головка с прямым шлицем
        m.flat('near', SLOT, x - r * 0.72, x + r * 0.72, d - 1.05, z - 0.3, z + 0.3); return ('f', [(x + r * math.cos(2 * math.pi * i / 10), z + r * math.sin(2 * math.pi * i / 10)) for i in range(10)], 1.1, PIT, STEEL)
    h = r - 0.35; W = lambda P, dd: [(a, -dd, b) for a, b in P]; A = ngon(x, z, h, n)
    m.panel('near', STEEL, (0, -(d - 1.0), 0), X, Z, A, [(cross_(x, z, h * 0.72, 0.62), 0.9, SLOT, SLOT)])
    loft(m, 'near', STEEL, W(A, d - dep), W(A, d - 1.0))
    return ('f', ngon(x, z, r, n), dep, PIT, PIT)


def dwire(m, k, x, zf, d0, d1, w, col='#a9adb1'):
    """Окно зажима: арка (DXF вида сверху) глубиной 8 мм, в глубине — прижимная пластина и рамка лифта. d0 … d1 — от стороны рейки к лицу, zf — плоскость окна."""
    r = w / 2; s = 1 if k == 't' else -1
    C = [(x + r * math.cos(math.radians(a)), d0 + r - r * math.sin(math.radians(a))) for a in range(0, 181, 30)] + [(x - r, d1 - 1.9), (x - r * 0.69, d1 - 0.8), (x - r * 0.69, d1), (x + r * 0.69, d1), (x + r * 0.69, d1 - 0.8), (x + r, d1 - 1.9)]
    z = lambda t: tuple(sorted((zf - s * t, zf - s * 7.9)))
    m.box('near', col, x - r + 0.5, x + r - 0.5, d0 + 0.6, d0 + 1.9, *z(2.6)); m.box('near', col, x - r + 0.5, x + r - 0.5, d1 - 1.6, d1 - 0.5, *z(4.2))
    return (k, C, 8.0, PIT, DARK)


def foot_(m, x, z0, z1, hw=5.7):
    """Защёлка DIN-рейки: пластина с вырезом под отвёртку и скруглёнными углами (DXF вида спереди)."""
    r = 2.6; P = [(x - hw + r - r * math.sin(math.radians(a)), z0 + r - r * math.cos(math.radians(a))) for a in (90, 45, 0)] + [(x + hw - r + r * math.sin(math.radians(a)), z0 + r - r * math.cos(math.radians(a))) for a in (0, 45, 90)] + [(x + hw, z1), (x - hw, z1)]
    H = [(x - 3.6, z1 - 0.5), (x - 3.6, z1 - 1.9), (x - 1.5, z1 - 1.9), (x - 0.9, z0 + 1.5), (x + 0.9, z0 + 1.5), (x + 1.5, z1 - 1.9), (x + 3.6, z1 - 1.9), (x + 3.6, z1 - 0.5)]
    W = lambda Q, y: [(a, y, b) for a, b in Q]
    m.panel('near', YEL, (0, -0.0, 0), X, Z, P, [(H, 5.5, '#b98f0d', None)]); loft(m, 'near', YEL, W(P, 5.5), W(P, 0.0))


def neck(P, r=2.0, n=3):
    """Скругляет углы шейки (фаска 1,4 мм лёгкой формы → дуга r)."""
    dm = max(p[0] for p in P); R = []; i = 0; P = P if area(P) > 0 else P[::-1]; N = len(P)
    while i < N:
        a, b = P[i], P[(i + 1) % N]
        if abs(b[0] - dm) < 1e-6 and 0.5 < dm - a[0] < 2.2 and abs(a[1] - b[1]) < 3: R += arcz(dm - r, a[1] + r, r, -90, 0, n); i += 2; continue
        if abs(a[0] - dm) < 1e-6 and 0.5 < dm - b[0] < 2.2 and abs(a[1] - b[1]) < 3: R += arcz(dm - r, b[1] - r, r, 0, 90, n); i += 2; continue
        R.append(a); i += 1
    return R


def lite(m, old):
    """Ступени lite / mid / far — из лёгкой модели прежней формы; её подробную заменяет m."""
    for (st, col), T in old.B.items(): m.B[('lite' if st == 'near' else st, col)] = T
    return m


HOOD = [(0, -2.4), (1.5, -3.7), (2.5, -5.5), (3.1, -7.6), (3.1, -9.6), (2.5, -11.8), (1.5, -13.4), (0, -14.6)]      # щека рычага (DXF вида справа): вылет над шейкой, высота
DRUM = [(0, -3.0), (0.9, -4.1), (1.7, -5.8), (2.3, -7.7), (2.3, -9.5), (1.7, -11.5), (0.9, -12.9), (0, -13.9)]      # барабан между щёк, на 0,8 ниже


def hood(m, d, ears, drums, dz=0.0):
    H = [(d + a, z + dz) for a, z in HOOD]; B = [(d + a, z + dz) for a, z in DRUM]
    for a, b in ears: slab(m, WHITE, H, a, b, 0.3, skip=(len(H) - 1,))
    for a, b, c in drums: m.ext('near', c, B, a, b, caps=(0, 0), skip=(len(B) - 1,), sc=False)


def grip(m, x0, x1, d, dz=0.0, lip=None):
    """Ручка: четырёхгранник вида справа со скруглёнными рёбрами, язычок к барабану, у многополюсных — нижний выступ посередине."""
    P = [(6.0, -15.1), (5.6, -14.4), (3.6, -12.3), (2.8, -12.1), (0.5, -14.3), (0.1, -15.0), (0.5, -15.7), (2.4, -17.8), (3.2, -18.0), (3.9, -17.7), (5.7, -15.9)]
    slab(m, LEV, [(d + a, z + dz) for a, z in P][::-1], x0, x1, 0.45)
    m.ext('near', LEV, [(d + a, z + dz) for a, z in ((2.2, -13.3), (3.9, -13.3), (3.5, -11.3), (2.2, -11.0))], x0 + 3.4, x1 - 3.4)
    if lip: slab(m, LEV, [(d + a, z + dz) for a, z in ((5.7, -14.8), (2.2, -17.0), (2.8, -19.4), (3.7, -20.3), (5.0, -20.0), (6.4, -16.0))][::-1], lip[0], lip[1], 0.6)


def pole(m, prof, x0, x1, xs, zs, d_sh, dw, zt, zb, caps, col=WHITE, r=3.55, ww=7.2, marks=True):
    """Полюс автомата: свой корпус с фаской (щель между полюсами), винты в колодцах, окна зажимов, гнёзда под принадлежности."""
    H = [dscrew(m, x, z, d_sh, r) for x in xs for z in zs]
    H += [dwire(m, k, x, z, dw[0], dw[1], ww) for x in xs for k, z in (('t', zt), ('b', zb)) if z is not None]
    if marks: H += [(k, rect(a, 37, b, 41), 1.9, '#cfd0cb', '#dcddd8') for k in 'tb' for a, b in ((x0 + 0.5, x0 + 4.4), (x1 - 4.4, x1 - 0.5))]
    slab(m, col, prof, x0, x1, 0.35, caps, holes=H)


def breaker_d(n):
    """Автомат n полюсов, подробно (DXF R9F12116: виды спереди, справа, сверху; фото каталога с. 10)."""
    old, w, meta, ports = breaker(n); m = Model(); A = neck(AV)
    for i in range(n):
        x = P_ * i; pole(m, A, x, x + P_, [x + 8.85], (34, -33.8), 44, (12.7, 21.3), 40.4, -40.3, (i == 0, i == n - 1))
        hood(m, 60, ((x + 0.35, x + 3.8), (x + 13.9, x + P_ - 0.35)), ((x + 3.8, x + 13.9, BEAK),))
    grip(m, 0.9, w - 0.9, 60, 0, (w / 2 - w / 4, w / 2 + w / 4) if n > 1 else None)
    for x in ([w / 2] if n < 3 else [w / 6, w * 5 / 6]): foot_(m, x, -45.6, -40.3)
    q = lambda x: [[x + 1, 23.6, 44, x + 5, 29.4, 44], [x + 0.5, -1.9, 60, x + 17.2, 20.2, 60], [x + 4, -7.7, 62.3, x + 13.7, -5.8, 61.7, 'off'], [x + 4, -11.5, 61.7, x + 13.7, -9.5, 62.3, 'on'], [x + 0.5, -20.4, 60, x + 17.2, -15.4, 60], [x + 1, -29.4, 44, x + 5, -23.6, 44]]
    meta = {'print': {'z': [-42, 40], 'q': [v for i in range(n) for v in q(round(P_ * i, 2))]}}
    return lite(m, old), w, meta, ports


# Профиль УЗО (DXF R9R61440): шейка 60, плечо 43,7, высота 81 + 0,9
UZ = [(-4, 40.5), (-5.5, 31), (-5.5, 25), (-3.4, 15.4), (0, 17.6), (0, -18.6), (-5.5, -20.9), (-5.5, -40.4), (43.7, -40.4), (43.7, -22.5), (58.4, -22.5), (59.8, -21), (59.8, 21), (58.4, 22.5), (43.7, 22.5), (43.7, 40.5)]


def rcd(n):
    """УЗО 2P / 4P: колодка рычага с кнопкой «Т» слева, жёлтая шторка нижних клемм."""
    m = Model(); w = 18.0 * n; xs = [18 * i + 9 for i in range(n)]
    body(m, UZ, w, [(x, 32.7, 3.4) for x in xs], [hole4(k, x - 4.55, x + 4.55, 12.5, 22) for x in xs for k in 'tb'], lever=(4.5, 17.5, 59.8, 66, (-20, -13)))
    m.ext('near', GREY, [(59.8, -16.6), (62.4, -14.6), (64.8, -7.5), (64.8, 20.5), (62.8, 22.5), (59.8, 22.5)], 2, 20, skip=(5,), holes=[('f', rect(4.5, -6.8, 17.5, 7.4), 2.5, '#c9cac5', WHITE)])
    m.box('near', '#e9e9e4', 4.5, 17.5, 64.8, 68, 10.2, 20)
    m.flat('near', PIT, 10.4, 11.6, 68.08, 11.8, 18); m.flat('near', PIT, 8.4, 13.6, 68.08, 16.9, 18)
    m.ext('near', LEV, [(60, -13.7), (60, -17.7), (65, -20.7), (67.3, -19.4), (64, -13.7)], 4.7, 17.3)
    m.box('near', YEL, 2, w - 2, 43.7, 44.6, -40.2, -28.3)
    return m, w, {'label': [21.6, 59.8, 1.5, 34.4, 20.5]}, [p for i, x in enumerate(xs) for p in port(i, x, 17.2, 40.5, -40.4, (9.1, 9.5))]


def rcd_d(n):
    """УЗО 2P / 4P, подробно (DXF R9R61440; 2P — тот же вид, каталог с. 16; фото с. 15)."""
    old, w, meta, ports = rcd(n); m = Model(); A = neck(UZ); H = []; xs = [18 * i + 9 for i in range(n)]
    for x in xs:      # карман вокруг винта: круг Ø11,2 с проёмом кверху, глубина 0,5
        C = [(x + 5.6 * math.sin(math.radians(a)), 32.7 - 5.6 * math.cos(math.radians(a))) for a in range(-140, 141, 35)]; C = [(x - 3.6, 40.0)] + C + [(x + 3.6, 40.0)]
        m.panel('near', '#e8e8e3', (0, -43.2, 0), X, Z, C, [dscrew(m, x, 32.7, 43.2, 3.5)[1:]]); H.append(('f', C, 0.5, '#c4c6c2', None))
        H += [dwire(m, k, x, z, 12.6, 21.6, 9.0) for k, z in (('t', 40.5), ('b', -40.4))]
    slab(m, WHITE, A, 0, w, 0.35, holes=H)
    # колодка рычага: две щеки на всю высоту, верх с кнопкой, окно рычага
    B = arcz(62.9, 20.5, 2.0, 90, 0, 3) + [(64.9, -7.7), (64.4, -11), (63.3, -13.4), (61.8, -15.2), (59.8, -16.7)] + [(59.8, 22.5)]
    for a, b in ((2, 4.5), (17.6, 20)): slab(m, WHITE, B, a, b, 0.3, skip=())
    m.ext('near', WHITE, arcz(62.9, 20.5, 2.0, 90, 0, 3) + [(64.9, 7.5), (59.8, 7.5), (59.8, 22.5)], 4.5, 17.6, caps=(0, 0), sc=False)
    m.ext('near', '#d6d7d2', [(62.2, 7.5), (62.2, -3.4), (59.8, -3.4)], 4.5, 17.6, caps=(0, 0), skip=(1, 2), sc=False)
    m.ext('near', BEAK, [(59.8, -3.4), (61.6, -3.4), (62.8, -5.6), (63.2, -8.4), (62.8, -11.2), (61.6, -13.6), (59.8, -15.6)], 4.5, 17.6, caps=(0, 0), skip=(6,), sc=False)
    for a, b in ((0.4, 2), (20, 21.6)): m.ext('near', '#e4e5e0', [(59.8, -3.4), (61.2, -4.9), (62.1, -6.8), (62.4, -8.6), (62.1, -10.6), (61.2, -12.4), (59.8, -13.7)], a, b, skip=(6,), sc=False)
    slab(m, LEV, [(59.9, -17.9), (63, -13.9), (64.3, -13.9), (66.5, -16.4), (67.1, -18.7), (67.0, -20.2), (66.5, -20.8), (63.5, -20.7), (61.5, -19.7)], 4.8, 17.2, 0.5)
    m.ext('near', LEV, [(66.4, -15.6), (67.6, -18.7), (67.2, -20.6), (66, -20.6), (66, -15.6)], 10.4, 11.6)
    T = [(4.5, 10), (17.4, 10), (17.4, 20), (4.5, 20)]; U = [(5, 10.5), (16.9, 10.5), (16.9, 19.5), (5, 19.5)]; W = lambda Q, d: [(a, -d, b) for a, b in Q]
    loft(m, 'near', '#e9e9e4', W(T, 64.8), W(T, 67.5)); loft(m, 'near', '#e9e9e4', W(T, 67.5), W(U, 68)); m.quad('near', '#e9e9e4', *W(U, 68)); m.sc.append(('ext', rect(64, 10, 68, 20), 4.5, 17.4, []))
    # жёлтая крышка нижних зажимов на петле, с квадратным окном
    slab(m, YEL, [(42.6, -23), (44.0, -23), (44.6, -23.8), (44.6, -40.9), (43.7, -41.4), (42.6, -41.4)], 0.3, w - 0.3, 0.3, holes=[('f', rect(w / 2 - 1.5, -38.5, w / 2 + 1.5, -35.5), 0.8, '#b98f0d', DARK)])
    m.flat('near', '#8c6c0a', 2, w - 2, 44.68, -28.45, -28.15)
    foot_(m, w / 2, -45.7, -40.4)
    q = [[5.2, 10.8, 68, 16.7, 19.2, 68], [4.6, 7.7, 64.9, 17.5, 9.8, 64.9], [4.8, -5.6, 62.8, 17.3, -3.4, 61.6, 'off'], [4.8, -13.6, 61.6, 17.3, -11.2, 62.8, 'on'], [20.4, -16.4, 59.8, w - 0.5, 20.2, 59.8], [2.2, -36.6, 44.6, w / 2 - 1.8, -28.6, 44.6, 'y'], [w / 2 + 1.8, -36.6, 44.6, w - 2.2, -28.6, 44.6, 'y']]
    for i, x in enumerate(xs): q.append([x - 8.4, 23.4, 43.7, x - 5.8, 27.6, 43.7])
    return lite(m, old), w, {'print': {'z': [-42, 40], 'q': q}}, ports


def rcbo_d():
    """Дифавтомат 1P+N, 2 модуля, подробно (чертёж каталога с. 19 — промер; фото с. 18)."""
    old, w, meta, ports = rcbo(); m = Model(); top = 40.6; A = neck(simple(top, -top, 60.4, 44.4)); H = []
    for x, z in ((4.6, 34.4), (13.1, 34.4), (22.7, -33.8), (31.2, -33.8)): H.append(dscrew(m, x, z, 44.4, 3.7))
    H += [dwire(m, 't', x, top, 12.7, 21.6, 6.8) for x in (4.6, 13.1)] + [dwire(m, 'b', x, -top, 12.7, 21.6, 6.8) for x in (22.7, 31.2)]
    H += [('f', rect(22, -28.7, 32.3, -24.4), 0.6, '#c4c6c2', '#e2e3de')]      # гнездо под маркировку
    slab(m, WHITE, A, 0, w, 0.35, holes=H)
    for a, b, d, x in ((23, top - 0.4, 44.4, 26.2), (20.3, 22.4, 60.4 - 1.95, 26.2), (-top + 0.4, -23, 44.4, 17.7)): m.flat('near', '#a9aca8', x - 0.13, x + 0.13, d + 0.05, a, b)      # стык автомата и дифференциального блока
    hood(m, 60.4, ((0.35, 3.9), (13.9, 20.8), (29.2, 35.65)), ((3.9, 13.9, BEAK), (20.8, 29.2, BEAK)), 0.6)
    # флажок срабатывания в правом окне и кнопка «Т» (овал)
    m.quad('near-off', '#3f9a50', (21.6, -62.76, -7.1), (28.4, -62.76, -7.1), (28.4, -62.16, -5.2), (21.6, -62.16, -5.2)); m.quad('near-on', '#d23c2e', (21.6, -62.16, -10.9), (28.4, -62.16, -10.9), (28.4, -62.76, -8.9), (21.6, -62.76, -8.9))
    slab(m, LEV, [(66.4, -14.5), (66.0, -13.8), (64, -11.7), (63.2, -11.5), (60.9, -13.7), (60.5, -14.4), (60.9, -15.1), (62.8, -16.9), (63.6, -17.1), (64.3, -16.9), (66.1, -15.3)][::-1], 0.8, 16.9, 0.45)
    slab(m, LEV, [(65.4, -14.0), (64.9, -12.9), (63.2, -11.9), (61.6, -13.2), (62.2, -15.6), (63.6, -16.6), (64.9, -16.0)][::-1], 16.9, 28.9, 0.45, caps=(0, 1), ends=(0, 1))
    E = [(26.6 + 4.6 * math.cos(math.radians(a)), 18.0 + 2.2 * math.sin(math.radians(a))) for a in range(0, 360, 20)]; F = [(26.6 + (x - 26.6) * 0.9, 18.0 + (z - 18.0) * 0.86) for x, z in E]; W = lambda Q, d: [(a, -d, b) for a, b in Q]
    loft(m, 'near', WHITE, W(E, 60.4), W(E, 64.4)); loft(m, 'near', WHITE, W(E, 64.4), W(F, 65)); m.panel('near', WHITE, (0, -65, 0), X, Z, F); m.sc.append(('ext', rect(60, 15.8, 65, 20.2), 22.3, 30.9, []))
    foot_(m, 8.8, -45.6, -top)
    q = [[0.5, 23.4, 44.4, 17, 29.6, 44.4], [0.5, -1.7, 60.4, w - 0.5, 15.6, 60.4], [0.5, 15.6, 60.4, 21.6, 20.4, 60.4], [25.2, 16.7, 65, 28, 19.3, 65], [4.1, -7.1, 62.7, 13.7, -5.2, 62.1, 'off'], [4.1, -10.9, 62.1, 13.7, -8.9, 62.7, 'on'], [0.5, -20.6, 60.4, w - 0.5, -15.4, 60.4], [18, -24.2, 44.4, w - 0.5, -21.9 - 1.2, 44.4]]
    return lite(m, old), w, {'crossed': 1, 'print': {'z': [-42, 40], 'q': q}}, ports


def switch(m, x0, x1, z0, z1, d, dep=4.0):
    """Окно ручного переключателя контактора с ползунком (ямку режет профиль: hole)."""
    m.box('near', SLOT, x0 + 0.7, x1 - 0.7, d - dep, d + 2.2, (z0 + z1) / 2 - 1.2, (z0 + z1) / 2 + 1.6)


def cont1():
    """Контактор 1 модуль, 2 НО (DXF R9C20220)."""
    m = Model(); w = 17.8
    prof = [(-4, 40.2), (-5.5, 26), (-5.5, 17), (0, 15.6), (0, -18), (-5.5, -19), (-5.5, -40.6), (23.7, -40.6), (23.7, -32), (43.8, -32), (44.2, -22.5), (59, -22.5), (60.5, -21), (60.5, 21), (59, 22.5), (44.2, 22.5), (44.2, 34), (39.2, 34), (35.7, 34.4), (35.7, 40.7)]
    sw = hole4('f', 4, 9.7, -10.6, 0.6, 4.0, DARK, DARK)
    body(m, prof, w, [(4.6, 27.8, 2.7), (13.1, 27.8, 2.7), (6.4, -26.6, 2.7), (13.7, -26.6, 2.7), (4, -36.3, 2.4), (11.3, -36.3, 2.4)],
         [sw, hole4('t', 1.1, 8.3, 9.5, 25), hole4('t', 9.4, 16.6, 9.5, 25), hole4('b', 1.4, 7.6, 7, 17), hole4('b', 8.8, 15, 7, 17)], lever=(4, 9.7, 60.5, 61.5, (-10.6, 0.6), DARK))
    switch(m, 4, 9.7, -10.6, 0.6, 60.5); m.flat('near', DARK, 10.9, 16, 60.58, 14.9, 17.9)
    return m, w, {'label': [1.4, 60.5, 2, 10.4, 14.4]}, port(0, 4.7, 16, 40.7, -40.6, (7.2, 8), 4.5, 12)


CT = [(-4, 40.3), (-5.5, 31), (-5.5, 25), (-3.4, 15), (0, 17.6), (0, -18.3), (-5.5, -18.3), (-5.5, -40.4), (43.8, -40.4), (43.8, -22.3), (58.6, -22.3), (60, -20.8), (60, 20.7), (58.6, 22.2), (43.8, 22.2), (43.8, 40.3)]


def cont2():
    """Контактор 2 модуля, 2 НО 40 / 63 А (DXF R9C20263)."""
    m = Model(); w = 35.8; xs = (14.1, 25.5)
    body(m, CT, w, [(x, z, 3.2) for x in xs for z in (31.2, -31.3)] + [(4.2, z, 2.5) for z in (26.5, -26.5)],
         [hole4(k, x - 4.7, x + 4.7, 8.3, 18) for x in xs for k in 'tb'] + [hole4('f', 3.9, 10.4, -5, 9.6, 4.0, DARK, DARK), hole4('f', 29.2, 34.4, 6.7, 9.8, 1, DARK, DARK)], lever=(3.9, 10.4, 60, 61, (-5, 9.6), DARK))
    switch(m, 3.9, 10.4, -5, 9.6, 60)
    return m, w, {'label': [12, 60, 0, 28, 20.5]}, [p for i, x in enumerate(xs) for p in port(i, x, 13.2, 40.3, -40.4, (9.4, 9.7))]


def cont4():
    """Контактор 4P, 3 модуля (DXF A9C20844)."""
    m = Model(); w = 54.0; xs = (13.4, 24.8, 36.1, 47.6)
    prof = [(-4, 41.3), (-5.5, 33), (-5.5, 26), (-3.6, 15.2), (0, 17.6), (0, -18.3), (-5.5, -18.3), (-5.5, -43.4), (42.4, -43.4), (43.2, -22.4), (59.4, -22.4), (60.9, -10), (60.9, 10), (60.2, 22.4), (43.2, 22.4), (42.4, 41.3)]
    prof[8], prof[15] = (43.2, -43.4), (43.2, 41.3)
    body(m, prof, w, [(x, z, 3.1) for x in xs for z in (31.1, -31.3)] + [(4.2, z, 2.5) for z in (26.6, -26.6)],
         [hole4(k, x - 4.6, x + 4.6, 7.7, 17.2) for x in xs for k in 'tb'], foot=-48.4)
    m.flat('near', DARK, 49.4, 52, 61.0, 3, 6)
    return m, w, {'label': [2, 61.0, -9.5, 26, 9.5]}, [p for i, x in enumerate(xs) for p in port(i, x, 12.5, 41.3, -43.4, (9.2, 9.5))]


def simple(top, bot, neck, sh, n0=-22.5, n1=22.5, up=None, dn=None):
    """Профиль аппарата по числам вида сбоку: верх, низ, вылет шейки и плеча от рейки; up / dn — (вылет, высота) ступени заднего корпуса у верхних и нижних клемм."""
    P = [(-4, top), (-5.5, 31), (-5.5, 25), (-3.5, 15.4), (0, 17.6), (0, -18.4), (-5.5, -20.9), (-5.5, bot)]
    if dn: P += [(dn[0], bot), (dn[0], dn[1])] + [(sh, dn[1])]
    else: P += [(sh, bot)]
    P += [(sh, n0), (neck - 1.5, n0), (neck, n0 + 1.5), (neck, n1 - 1.5), (neck - 1.5, n1), (sh, n1)]
    if up: P += [(sh, up[1]), (up[0], up[1]), (up[0], top)]
    else: P += [(sh, top)]
    return P


def rocker(m, x0, x1, d=60.0, z0=-14.8, z1=-2.3, col=BEAK):
    if DET:
        if col == BEAK: m.info.setdefault('drums', []).append((x0, x1, d, z0, z1))
        # барабан рычага: дуга из восьми звеньев и белые щёки по бокам, если есть место
        c, h = (z0 + z1) / 2, (z1 - z0) / 2; R = (h * h + 9.0) / 6; a = math.degrees(math.asin(h / R)); P = arcz(d + 3 - R, c, R, -a, a, 8); m.ext('near', col, P, x0, x1, skip=(8,), sc=False); m.sc.append(('ext', P, x0, x1, []))
        E = arcz(d + 3.7 - R - 0.2, c, R + 0.2, -a - 1, a + 1, 8)
        for p, q in ((x0 - 1.5, x0 - 0.1), (x1 + 0.1, x1 + 1.5)):
            if p > 0.3 and q < m.info['w'] - 0.3: slab(m, WHITE, E, p, q, 0.25, skip=(8,))
        return
    m.ext('near', col, [(d, z0), (d + 2.6, z0 + 3), (d + 3, (z0 + z1) / 2), (d + 2.6, z1 - 2), (d, z1)], x0, x1, skip=(4,))


def handle(m, x0, x1, d=60.0, z=-15.2, r=3.2, out=66.0, col=LEV):
    if DET:
        # ручка: скруглённая головка на короткой стойке
        cd = out - r; P = [(d, z - 1.6), (cd - r * 0.6, z - r * 0.8)] + arcz(cd, z, r, -90, 90, 6) + [(cd - r * 0.6, z + r * 0.8), (d, z + 0.6)]; return slab(m, col, P, x0, x1, 0.45, skip=(len(P) - 1,))
    m.ext('near', col, [(out, z), (out - r, z + r), (d, z + 0.6), (d, z - 1.6), (out - r, z - r)], x0, x1, skip=(2,))


def disconn(n):
    """Выключатель нагрузки (рубильник) 1P–4P."""
    m = Model(); w = 18.0 * n; xs = [18 * i + 9 for i in range(n)]
    body(m, simple(40.5, -40.5, 60, 43.5), w, [(x, z) for x in xs for z in (31.4, -31.6)], [wire(k, x, 17) for x in xs for k in 'tb'], [18 * i for i in range(1, n)], lever=(3, w - 3, 60, 68, (-16.5, -3), SWL))
    m.ext('near', SWL, [(60, -6), (60, -11), (68.5, -15.5), (70.5, -12.5), (66, -6)], 3, w - 3, skip=(0,))
    m.box('near', '#c9cac5', 2.4, w - 2.4, 60, 61, -16.5, -2.8)
    return m, w, {'label': [1.6, 60, 2, 16.4, 20.5]}, [p for i, x in enumerate(xs) for p in port(i, x, 17, 40.5, -40.5)]


def av1n():
    """Автомат 1P+N в одном модуле (Acti9 iC40N, CA901051E с. 6): шейка 64, плечо 44, высота 85."""
    m = Model(); w = 17.8; xs = (4.6, 13.2)
    body(m, simple(41.9, -43.0, 64, 44), w, [(x, z, 3.3) for x in xs for z in (34.5, -35.5)], [hole4(k, x - 3.4, x + 3.4, 12.5, 22) for x in xs for k in 'tb'], lever=(2, 15.8, 64, 70, (-19, -13)))
    rocker(m, 3.6, 14.2, 64, -17, 0); handle(m, 0.9, w - 0.9, 64, -17, 2.6, 71.5)
    return m, w, {'label': [1.6, 64, 4, 16, 20.5]}, [p for i, x in enumerate(xs) for p in port(i, x, 17.2, 41.9, -43.0, (6.8, 9.5))]


def rcbo(arc=False):
    """Дифавтомат 1P+N, 2 модуля (каталог Resi9 с. 19); arc — УЗДП с функцией автомата (там же, с. 33: снизу четыре винта)."""
    m = Model(); w = 36.0; top = 40.5 if arc else 40.6; xt = (4.5, 13); xb = (4.4, 13, 22, 31.4) if arc else (22.6, 31.2)
    body(m, simple(top, -top, 60.4, 44.4), w, [(x, 34.4, 3.3) for x in xt] + [(x, -33.8, 3.3) for x in xb], [hole4('t', x - 3.4, x + 3.4, 12.5, 22) for x in xt] + [hole4('b', x - 3.4, x + 3.4, 12.5, 22) for x in xb[-2:]], (18,), lever=(1, 29, 60.4, 66, (-20 if arc else -17, -12)))
    rocker(m, 4, 14, 60.4, -14, -2); rocker(m, 21.4, 29.2, 60.4, -14, -2); handle(m, 0.6, 29, 60.4, -16, 3, 66.5)
    m.ext('near', '#4a90c2' if arc else '#e9e9e4', [(60.4, 15), (65, 15), (65, 20), (60.4, 20)], 22, 31.4, skip=(3,)); m.flat('near', PIT, 26.3, 27.1, 65.08, 15.8, 19.2)
    return m, w, {'label': [1.6, 60.4, 2, 17, 20.5], 'crossed': 1}, port(0, xt[0], 17.2, top, -top, (6.8, 9.5), xb=xb[-2]) + port(1, xt[1], 17.2, top, -top, (6.8, 9.5), xb=xb[-1])


def rcbo1():
    """Дифавтомат 1P+N в одном модуле (каталог Resi9 с. 21): высота 93, шейка 64, плечо 44."""
    m = Model(); w = 17.8; xs = (4.6, 13.2)
    body(m, simple(41.5, -51.3, 64, 44), w, [(x, z, 3.3) for x in xs for z in (34.2, -44.6)], [hole4(k, x - 3.4, x + 3.4, 12.5, 22) for x in xs for k in 'tb'], lever=(2, 15.8, 64, 69, (-19, -13)), foot=-54.8)
    rocker(m, 3.6, 14.2, 64, -16, 0); handle(m, 0.9, w - 0.9, 64, -16.5, 2.4, 69.5)
    m.box('near', '#4a90c2', 11, 15.6, 64, 65.4, 15.5, 19.5)
    return m, w, {'label': [1.4, 64, 3.4, 16.4, 14.8]}, [p for i, x in enumerate(xs) for p in port(i, x, 17.2, 41.5, -51.3, (6.8, 9.5))]


def vrelay():
    """Реле напряжения 2 модуля (DXF R9A12663)."""
    m = Model(); w = 35.6; xs = (8.9, 26.7)
    body(m, simple(41.2, -43.5, 61, 44.0), w, [(x, z, 4) for x in xs for z in (34.1, -35.9)], [hole4(k, x - 4.6, x + 4.6, 12.5, 22) for x in xs for k in 'tb'], foot=-47.5)
    m.flat('near', DARK, 1.7, 5.1, 61.08, 1.6, 4.6)
    for z, c in ((-2.6, '#d8483a'), (-6.6, '#3fae5a'), (-10.6, '#d8a13a')): m.flat('near', c, 2.4, 4.4, 61.08, z - 1, z + 1)
    return m, w, {'label': [7, 61.0, -12, 34, 20]}, [p for i, x in enumerate(xs) for p in port(i, x, 17.2, 41.2, -43.5, (9.2, 9.5))]


def surge(n):
    """УЗИП: 1P+N — 2 модуля (DXF A9L16617), 3P+N — 5 модулей (DXF A9L16618). Съёмный разъём земли под корпусом и накидная гребёнка образца не показаны: они выходят за место аппарата."""
    m = Model()
    if n == 2: w, xs, rk, lv, red, bot = 35.3, (22.3, 30.8), ((21.5, 31.5),), (18.5, 34.4), (8.8, 14.5), -45.1
    else: w, xs, rk, lv, red, bot = 90.0, (40, 48.5, 66, 83.5), ((39, 49), (57, 67), (74, 84)), (36, 88), (26.5, 32), -45.5
    body(m, simple(40.5, bot, 60, 43.8), w, [(x, 33.9, 3.1) for x in xs] + [(5.2, -34, 3.1)], [hole4('t', x - 3.8, x + 3.8, 12.5, 22) for x in xs] + [('f', rect(red[0], -12, red[1], -5), 1, DARK, '#d23c2e'), hole4('b', 1.6, 9.6, 12.5, 22)], (17.8,) if n == 2 else (35.3,), lever=(lv[0], lv[1], 60, 67, (-18, -11), DARK), foot=bot - 4)
    for a, b in rk: rocker(m, a, b, 60, -11, -1, DARK)
    handle(m, lv[0], lv[1], 60, -14.6, 3.4, 67.6, DARK); m.box('near', '#3f9a50', 0.8, 19.5, 20, 44.6, bot + 0.3, bot + 3.6)
    P = []
    for i, x in enumerate(xs): P += port(i, x, 17.2, 40.5, None, (7.6, 9.5))
    P.append({**port(0, 5.6, 17.2, None, bot, (8, 9.5))[0]})
    return m, w, {'label': [2, 60, 2, 34, 20.5]}, P


def pulse():
    """Импульсное реле 1 модуль (Acti9 iTL, каталог с. 224): ступени 23,5 / 43,6 / 61,5, круг с двумя клавишами."""
    m = Model(); w = 17.8; xs = (4.6, 13.4)
    body(m, simple(40.7, -40.7, 61.5, 43.6, up=(23.5, 34), dn=(23.5, -34.2)), w, [(x, z, 2.5) for x in xs for z in (37.3, 26, -25.8, -37.4)], [hole4('t', x - 3.2, x + 3.2, 8, 17) for x in xs] + [hole4('b', x - 3.2, x + 3.2, 8, 17) for x in xs], lever=(2.7, 15.5, 61.5, 64, (-14.5, -3.6), DARK))
    m.panel('near', '#e4e5e0', (0, -61.6, 0), X, Z, ngon(8.9, -9, 8.6, 8))
    m.box('near', DARK, 2.8, 6.6, 61.6, 65.6, -14.5, -3.6); m.box('near', '#e8b32a', 11, 15, 61.6, 63.6, -14.5, -3.6)
    return m, w, {'label': [1.4, 61.5, 3, 16.4, 20.5]}, port(0, 4.6, 12.5, 40.7, -40.7, (6.4, 9))


def irelay():
    """Промежуточное реле 1 модуль (DXF A9E15535)."""
    m = Model(); w = 17.8; xs = (4.6, 13.2)
    body(m, simple(40.5, -40.5, 59.8, 44, up=(22.4, 34.2), dn=(22.4, -34.2)), w, [(x, z, 2.5) for x in xs for z in (37.2, 25.4, -25.5, -37.2)], [hole4('t', x - 3.2, x + 3.2, 8, 17) for x in xs] + [hole4('b', x - 3.2, x + 3.2, 8, 17) for x in xs])
    m.box('near', '#7a8088', 2.2, 7.5, 59.8, 64.3, -10.8, -2.5); m.flat('near', '#e8b32a', 12.7, 16.5, 59.88, -10.2, -2.5)
    for z in (-20, -18.4, -16.8): m.flat('near', PIT, 0.6, 17.2, 59.88, z - 0.35, z + 0.35)
    return m, w, {'label': [1.4, 59.8, 1.5, 16.4, 20.5]}, port(0, 4.6, 12.5, 40.5, -40.5, (6.4, 9))


def socket():
    """Розетка на рейку, 2,5 модуля (DXF A9A15310): стакан Ø38,6, глубина 15 — промер вида сбоку."""
    m = Model(); w = 44.7; c = (22.3, 0)
    prof = [p for p in simple(40.3, -40.3, 59.5, 39.8)]
    body(m, prof, w, [(26, 31, 2.6), (16.7, -30.8, 2.6), (35.7, -30.8, 2.6)], [('f', ngon(*c, 19.3, 12), 15, '#dcddd8', '#e6e7e2'), ('f', rect(31.6, 27, 42.8, 35), 6, PIT, DARK), ('f', rect(1.5, -38.6, 10.3, -25.5), 6, PIT, DARK)])
    A, B = ngon(*c, 21.4, 12), ngon(*c, 19.3, 12); W = lambda P, d: [(x, -d, z) for x, z in P]
    loft(m, 'near', WHITE, W(A, 59.5), W(A, 62)); loft(m, 'near', WHITE, W(A, 62), W(B, 62)); loft(m, 'near', GREY, W(B, 62), W(B, 59.5))
    for x in (-9.5, 9.5): m.panel('near', DARK, (0, -44.6, 0), X, Z, ngon(c[0] + x, 0, 2.7, 6))
    for z in (-1, 1): m.box('near', STEEL, c[0] - 1.6, c[0] + 1.6, 44.5, 57, min(z * 14.6, z * 18.4), max(z * 14.6, z * 18.4))
    m.flat('mid', '#cfd0cb', 8, 36, 59.6, -14, 14)
    return m, w, {}, port(0, 7, 14, 40.3, -40.3) + port(1, 22.3, 14, 40.3, -40.3) + port(2, 37, 14, 40.3, -40.3)


def button(m, x, z, r, d, col=DARK, h=1.4):
    if DET:
        A, B = ngon(x, z, r, 6), ngon(x, z, r * 0.82, 6); W = lambda P, q: [(a, -q, b) for a, b in P]
        m.panel('near', '#c4c6c2' if col != DARK else PIT, (0, -d - 0.12, 0), X, Z, ngon(x, z, r + 0.5, 6)); loft(m, 'near', col, W(A, d), W(A, d + h - 0.35)); loft(m, 'near', col, W(A, d + h - 0.35), W(B, d + h)); return m.panel('near', col, (0, -d - h, 0), X, Z, B)
    P = ngon(x, z, r, 6); loft(m, 'near', col, [(a, -d, b) for a, b in P], [(a, -d - h, b) for a, b in P]); m.panel('near', col, (0, -d - h, 0), X, Z, P)


def timer():
    """Таймер / астрореле, 2,5 модуля: вид спереди — DXF CCT15551; глубина 66,7 — страница товара, ступени — фото, оценка."""
    m = Model(); w = 45.0; xs = (15.5, 23.3, 30.6, 38)
    prof = simple(45.5, -45.2, 47, 43, -34.9, 34.9)
    body(m, prof, w, [(x, 40, 1.9) for x in xs[:1] + xs[2:]] + [(x, -39.7, 1.9) for x in xs[:3]], [hole4('t', x - 2.6, x + 2.6, 10, 18) for x in xs[2:]] + [hole4('b', x - 2.6, x + 2.6, 10, 18) for x in xs[:2]], foot=-49)
    m.ext('near', '#e9eae6', [(47, -22.8), (60, -22.8), (61.2, -21.4), (61.2, 21.4), (60, 22.8), (47, 22.8)], 0.3, w - 0.3, skip=(5,), holes=[('f', rect(1.4, -21.2, 8.8, 14.4), 3, DARK, DARK), ('f', rect(13, -6.7, 40.4, 14.7), 0.8, DARK, '#8fa08a')])
    m.box('mid', '#cfd0cb', 1, w - 1, 47, 61.2, -22.8, 22.8); m.flat('mid', '#8fa08a', 13, 40.4, 61.3, -6.7, 14.7)
    for x in (14.3, 22.6, 31, 39.5): button(m, x, -14.2, 2.2, 61.2)
    return m, w, {'lcd': [14.5, 60.45, -5, 39, 13.2]}, port(0, 30.6, 14, 45.5, -45.2, (5.2, 8), 15.5) + port(1, 38, 14, 45.5, -45.2, (5.2, 8), 23.3)


def lamp():
    """Индикатор фазы 1 модуль (Acti9 iIL, каталог с. 286): две линзы, нижние клеммы ступенью."""
    m = Model(); w = 17.8; xs = (4.4, 12)
    body(m, simple(40.6, -40.7, 60.5, 44.5, dn=(23, -32)), w, [(6.8, -27.2, 2.4), (13.9, -27.2, 2.4), (4.4, -36.4, 2.4), (11.6, -36.4, 2.4)], [hole4('b', x - 3, x + 3, 7, 16) for x in xs])
    for z0, s, c in ((-9.4, 1, '#d8483a'), (-11.4, -1, '#3fae5a')):
        A = [(4.2, z0), (13.6, z0), (12.6, z0 + s * 4.4), (8.9, z0 + s * 8.4), (5.2, z0 + s * 4.4)]
        A = A if area(A) > 0 else A[::-1]; B = [(8.9 + (x - 8.9) * 0.6, z0 + s * 3 + (z - z0 - s * 3) * 0.6) for x, z in A]
        loft(m, 'near', c, [(x, -60.5, z) for x, z in A], [(x, -62.5, z) for x, z in B]); m.panel('near', c, (0, -62.5, 0), X, Z, B)
        m.flat('mid', c, 5, 13, 60.6, min(z0, z0 + s * 7), max(z0, z0 + s * 7))
    return m, w, {'label': [1.4, 60.5, 2, 16.4, 20.5]}, port(0, 4.4, 11.5, 40.6, -40.7, (6, 9))



def meter1():
    """Счётчик 1 фаза, 2 модуля (DXF A9MEM2455): клеммы под крышками."""
    m = Model(); w = 35.8; xs = (9, 26.8)
    body(m, simple(46.3, -46.2, 59, 44), w, (), [hole4(k, x - 4.4, x + 4.4, 14, 24) for x in xs for k in 'tb'] + [('f', rect(8, 0, 30.5, 14.5), 1, DARK, '#4d565c')], foot=-49.5)
    for z in (39.4, -39.4):
        for x0, x1 in ((0.6, 7), (28.8, 35.2)): m.tri('near', '#c9cac5', (x0 if x0 < 9 else x1, -44.1, z - 2.6), (x1 if x0 < 9 else x0, -44.1, z), (x0 if x0 < 9 else x1, -44.1, z + 2.6)) if x0 < 9 else m.tri('near', '#c9cac5', (x1, -44.1, z + 2.6), (x0, -44.1, z), (x1, -44.1, z - 2.6))
    for x in (21, 28.4): m.box('near', '#3f9a50', x - 2.6, x + 2.6, 59, 60, -18, -7)
    m.flat('mid', '#4d565c', 8, 30.5, 59.1, 0, 14.5)
    return m, w, {'lcd': [9, 58.05, 1, 29.5, 13.5]}, [p for i, x in enumerate(xs) for p in port(i, x, 19, 46.3, -46.2, (8.8, 10))]


def meter3():
    """Счётчик 3 фазы, 5 модулей (Acti9 iEM3100, каталог 2016 с. 276, промер): экран, три кнопки, ряд из восьми винтов."""
    m = Model(); w = 90.0; xs = [15.5 + 9.07 * i for i in range(8)]
    body(m, simple(43.5, -43.5, 58, 43.3), w, [(x, -33, 3.1) for x in xs], [hole4('b', xs[i] - 3.6, xs[i] + 3.6, 12, 22) for i in (1, 3, 5, 7)] + [hole4('t', xs[i] - 3.6, xs[i] + 3.6, 12, 22) for i in (0, 2, 4, 6)] + [('f', rect(47, -3.8, 84, 15.8), 1.2, DARK, '#a3ab7a')], foot=-47.5)
    m.box('near', '#e4e5e0', 3, w - 3, 43.3, 46, 25, 42)
    for a, b in ((37.5, 49), (51.6, 64), (70.3, 84.5)): m.box('near', '#7a8088', a, b, 58, 59.6, -14, -8.2)
    m.flat('mid', '#a3ab7a', 47, 84, 58.1, -3.8, 15.8)
    P = []
    for i in range(4): P += port(i, xs[2 * i], 17, 43.5, -43.5, (7.2, 10), xs[2 * i + 1])
    return m, w, {'lcd': [48.5, 56.85, -2.5, 82.5, 14.5], 'label': [3, 58, 2, 44, 20]}, P





def blank():
    """Заглушка свободного места: пластина в окне лицевой панели."""
    m = Model(); w = 17.5
    m.ext('near', '#e6e7e3', [(46, -22.4), (59, -22.4), (60, -21.4), (60, 21.4), (59, 22.4), (46, 22.4)], 0, w, skip=(5,))
    m.box('mid', '#e6e7e3', 0, w, 46, 60, -22.4, 22.4); m.box('far', '#e6e7e3', 0, w, 46, 60, -22.4, 22.4)
    return m, w, {}, []


def terms():
    """Три проходные клеммы 6,2 × 47,5 × 47,6 (NSYTRV42, CAD), третья — земля."""
    m = Model(); s = 5.8
    P = [(0, -23.8), (7, -23.8), (20, -21), (37.5, -23), (47, -14), (47, -9), (40, -4), (40, 4), (47, 9), (47, 14), (37.5, 23), (20, 21), (7, 23.8), (0, 23.8)]
    for i, c in enumerate(('#8f979e', '#8f979e', '#a8b52c')):
        x = 0.1 + s * i; m.ext('near', c, P, x, x + s - 0.4, skip=(13,), holes=[('f', rect(x + 1.2, z - 1.8, x + 4.4, z + 1.8), 1.4, PIT, STEEL) for z in (-11.5, 11.5)])
        m.box('mid', c, x, x + s - 0.4, 0, 47, -21, 21)
    m.box('far', '#8f979e', 0, 17.5, 0, 47, -21, 21)
    return m, 17.5, {}, port(0, 3, 30, 22, -22, (4, 6))

GREEN, ANTH, FACE = '#2f8a4a', '#3b4048', '#e9eae6'


def dots(m, xs, z, d, r=1.7):
    """Ряд мелких винтов накладными кружками с одним шлицем (6 треугольников на винт)."""
    if DET:
        # колодец винта: тёмное кольцо, головка глубже кромки, шлиц
        for x in xs: m.panel('near', PIT, (0, -d - 0.05, 0), X, Z, ngon(x, z, r, 6)); m.panel('near', STEEL, (0, -d - 0.1, 0), X, Z, ngon(x, z, r * 0.8, 6)); m.flat('near', SLOT, x - r * 0.66, x + r * 0.66, d + 0.14, z - r * 0.16, z + r * 0.16)
        for a, b in zip(xs, xs[1:]):
            if 1.5 < b - a < 9: m.flat('near', PIT, (a + b) / 2 - 0.12, (a + b) / 2 + 0.12, d + 0.06, z - 5.6, z + 5.6)
        return
    for x in xs:
        m.panel('near', STEEL, (0, -d - 0.06, 0), X, Z, ngon(x, z, r, 6)); m.flat('near', SLOT, x - r * 0.75, x + r * 0.75, d + 0.12, z - r * 0.18, z + r * 0.18)


def spread(n, a, b): return [a + (b - a) * (i + 0.5) / n for i in range(n)]


def lay(m, w, face, deco):
    """Лицо аппарата: leds [(x, z, цвет)], keys [(x, z, r)], dials [(x, z, r)], scr [x0, z0, x1, z1, цвет], plate — накладка."""
    f = face
    if DET:
        if deco.get('plate'):
            x0, z0, x1, z1 = deco['plate']; A = [(x0 + 1.2, z0), (x1 - 1.2, z0), (x1, z0 + 1.2), (x1, z1 - 1.2), (x1 - 1.2, z1), (x0 + 1.2, z1), (x0, z1 - 1.2), (x0, z0 + 1.2)]; W = lambda P, q: [(a, -q, b) for a, b in P]
            loft(m, 'near', '#d6d7d2', W(A, f), W(A, f + 0.4)); f += 0.4; m.panel('near', FACE, (0, -f, 0), X, Z, A)
        m.info['plate'] = f; m.info['deco'] = deco
        for x0, z0, x1, z1, c in deco.get('scr', []):
            # рамка экрана: борт 1 мм, стекло ниже борта
            O, I = rect(x0 - 1, z0 - 1, x1 + 1, z1 + 1), rect(x0, z0, x1, z1); W = lambda P, q: [(a, -q, b) for a, b in P]; b = '#3a3f46' if c != ANTH else '#55595f'
            loft(m, 'near', b, W(O, f), W(O, f + 0.7)); loft(m, 'near', b, W(O, f + 0.7), W(I, f + 0.7)); loft(m, 'near', b, W(I, f + 0.7), W(I, f + 0.15)); m.flat('near', c, x0, x1, f + 0.15, z0, z1)
        for x, z, c in deco.get('leds', []): m.panel('near', PIT, (0, -f - 0.12, 0), X, Z, ngon(x, z, 1.25, 6)); A, B = ngon(x, z, 0.95, 6), ngon(x, z, 0.5, 6); W = lambda P, q: [(a, -q, b) for a, b in P]; loft(m, 'near', c, W(A, f + 0.13), W(B, f + 0.45)); m.panel('near', c, (0, -f - 0.45, 0), X, Z, B)
        for q in deco.get('keys', []): button(m, q[0], q[1], q[2], f, q[3] if len(q) > 3 else '#7a8088', 1.2)
        for x, z, r in deco.get('dials', []): button(m, x, z, r, f, ANTH, 1.6); m.flat('near', WHITE, x - 0.3, x + 0.3, f + 1.66, z, z + r * 0.75)
        return
    if deco.get('plate'): a = deco['plate']; m.panel('near', FACE, (0, -f - 0.07, 0), X, Z, rect(*a)); f += 0.07
    for x0, z0, x1, z1, c in deco.get('scr', []): m.flat('near', c, x0, x1, f + 0.08, z0, z1); m.flat('mid', c, x0, x1, face + 0.3, z0, z1) if len(deco['scr']) < 2 else None
    for x, z, c in deco.get('leds', []): m.flat('near', c, x - 0.9, x + 0.9, f + 0.08, z - 0.9, z + 0.9)
    for q in deco.get('keys', []): button(m, q[0], q[1], q[2], f, q[3] if len(q) > 3 else '#7a8088', 1.2)
    for x, z, r in deco.get('dials', []): button(m, x, z, r, f, ANTH, 1.6); m.flat('near', WHITE, x - 0.35, x + 0.35, f + 1.7, z, z + r * 0.8)


def step3(n, nt, nb, deco=None, np=2, col=WHITE, blk=GREEN, W=None, prof=None):
    """Модуль умного дома: корпус 36 / 53 / 106 × 90 × 58 (ступени 26 / 49 / 58 от задней грани, ±31, ±22,5), сверху и снизу съёмные колодки с nt / nb винтами."""
    m = Model(); w = W or {1: 17.8, 2: 36.0, 3: 53.0, 4: 72.0, 6: 106.0}[n]; d0 = 23.0
    pr = prof or simple(45, -45, 55, 46, up=(d0, 31), dn=(d0, -31))
    xt, xb = spread(nt, 2.4, w - 2.4), spread(nb, 2.4, w - 2.4); xw = [xt[0], xt[min(1, nt - 1)]]; xv = [xb[0], xb[min(1, nb - 1)]]
    if np == 4: xw += xt[-2:]; xv += xb[-2:]
    body(m, pr, w, (), [hole4('t', x - 1.8, x + 1.8, 7, 14) for x in dict.fromkeys(xw)] + [hole4('b', x - 1.8, x + 1.8, 7, 14) for x in dict.fromkeys(xv)], foot=-48.5)
    for z0, z1, xs in ((32, 44.4, xt), (-44.4, -32, xb)):
        m.box('near', blk, 1.6, w - 1.6, d0, d0 + 10, z0, z1); dots(m, xs, (z0 + z1) / 2, d0 + 10); m.flat('mid', blk, 1.6, w - 1.6, d0 + 0.2, z0, z1)
    lay(m, w, max(q[0] for q in pr), {'plate': (2.6, -19, w - 2.6, 19), **(deco or {})})
    P = []
    for i in range(np): P += port(i, xw[i], 10.5, 45, -45, (3.6, 7), xv[i])
    return m, w, {'label': [4, max(q[0] for q in pr), -4, w - 4, 17]}, P


def slim(wide=1, screen=False, col=ANTH):
    """Реле Wi-Fi: 19 × 94 × 69 (1 канал) или 53 × 96 × 59 (4 канала); ступени — фото, оценка."""
    m = Model()
    if wide == 1:
        w = 19.0; pr = simple(47, -47, 64, 45, up=(30, 33), dn=(30, -33)); xs = (5.4, 13.6)
        body(m, pr, w, [(x, z, 2.2) for x in xs for z in (40, -40)], [hole4(k, x - 2.6, x + 2.6, 10, 18) for x in xs for k in 'tb'], col=col, foot=-50.5)
        lay(m, w, 64, {'keys': [(9.5, -14, 4.2, '#55595f')], 'leds': [(4.4, z, c) for z, c in ((16, '#3fae5a'), (11, '#3a6fd0'), (6, '#d8a13a'), (1, '#d8483a'))]})
        return m, w, {'label': [7, 64, -4, 17.6, 19]}, port(0, xs[0], 14, 47, -47, (5.2, 8)) + port(1, xs[1], 14, 47, -47, (5.2, 8))
    w = 53.0; xs = spread(8, 4, w - 4); pr = simple(48, -48, 54, 40, up=(28, 34), dn=(28, -34))
    body(m, pr, w, [(x, 41, 1.9) for x in xs] + [(x, -41, 1.9) for x in xs[3:]], [hole4('t', x - 2, x + 2, 10, 18) for x in xs[:2]] + [hole4('b', x - 2, x + 2, 10, 18) for x in xs[3:5]], col=col, foot=-51.5)
    lay(m, w, 54, {'scr': [(12, -6, 45, 16, '#8fa3ad')], 'keys': [(x, -14, 2.4, '#55595f') for x in (20, 28, 36)]})
    return m, w, {'lcd': [13, 54.1, -5, 44, 15]}, port(0, xs[0], 14, 48, -48, (4, 8), xs[3]) + port(1, xs[1], 14, 48, -48, (4, 8), xs[4])


def psu(n):
    """Блок питания: 17,5·n × 90 × 54,5 (HDR-15…150, лист размеров): уступы 63,65 и 45,15; выход сверху, сеть снизу; вылеты ступеней 30 / 44 — промер."""
    m = Model(); w = 17.5 * n; nt = {1: 2, 2: 2}.get(n, 4); s = 6.6
    xt = [w / 2 + (i - (nt - 1) / 2) * s for i in range(nt)] if n < 6 else [18 + s * i for i in range(4)]
    xb = [w / 2 - 3.3, w / 2 + 3.3] if n == 1 else [10, w - 8] if n == 3 else [w * 0.62, w * 0.82] if n > 3 else [w - 14, w - 7]
    body(m, simple(45, -45, 54.5, 44, -22.6, 22.6, up=(30, 31.8), dn=(30, -31.8)), w, [(x, 38.4, 2.2) for x in xt] + [(x, -38.4, 2.2) for x in xb], [hole4('t', x - 2.4, x + 2.4, 14, 23) for x in xt[:2]] + [hole4('b', x - 2.4, x + 2.4, 14, 23) for x in xb], col='#e6e6e2', foot=-48.9)
    lay(m, w, 54.5, {'leds': [(min(8, w * 0.3), 15, '#3fae5a')]})
    return m, w, {'label': [2.4, 54.5, -14, w - 2.4, 11]}, port(0, xt[0], 18.5, 45, -45, (4.8, 9), xb[0]) + port(1, xt[1], 18.5, 45, -45, (4.8, 9), xb[1])


def generic(w, top, bot, neck, sh, up=None, dn=None, st=(), sb=(), r=2.4, deco=None, col=WHITE, n0=-22.5, n1=22.5, wt=None, wb=None, poles=1, wd=(8, 17), label=None, lcd=None, extra=None, ztop=None, zbot=None):
    """Аппарат по виду сбоку: st / sb — x винтов верхнего и нижнего ряда (или [(x, z)]), wt / wb — x окон провода (по полюсам), deco — лицо."""
    m = Model(); zt = ztop if ztop is not None else (up[1] + top) / 2 if up else (n1 + top) / 2; zb = zbot if zbot is not None else (dn[1] + bot) / 2 if dn else (n0 + bot) / 2
    S = [(x, zt, r) if not isinstance(x, tuple) else x + (r,) for x in st] + [(x, zb, r) if not isinstance(x, tuple) else x + (r,) for x in sb]
    f = lambda L: [q[0] if isinstance(q, tuple) else q for q in L]
    wt = wt if wt is not None else f(st)[:poles]; wb = wb if wb is not None else f(sb)[:poles]; h = min(3.6, r + 0.5)
    body(m, simple(top, bot, neck, sh, n0, n1, up, dn), w, S, [hole4('t', x - h, x + h, *wd) for x in wt] + [hole4('b', x - h, x + h, *wd) for x in wb], col=col, foot=bot - 4)
    lay(m, w, neck, deco or {})
    if extra: extra(m, w)
    P = []
    for i in range(poles):
        P += port(i, wt[min(i, len(wt) - 1)] if wt else w / 2, sum(wd) / 2, top if i < len(wt) else None, bot if i < len(wb) else None, (2 * h, wd[1] - wd[0]), wb[min(i, len(wb) - 1)] if wb else None)
    M = {}
    if label: M['label'] = [label[0], neck + (0.07 if (deco or {}).get('plate') else 0), label[1], label[2], label[3]]
    if lcd: M['lcd'] = [lcd[0], neck + 0.1, lcd[1], lcd[2], lcd[3]]
    return m, w, M, P


RED, GRN, YLW, LCD = '#d8483a', '#3fae5a', '#e0a92c', '#a3ab8a'


def ringnose(m):
    """Нос реле тока: петля до 92 от рейки с отверстием Ø10 под провод (ось провода — вдоль ряда)."""
    o = [(58, -14), (80, -14), (88, -9.9), (92, 2), (88, 13.9), (80, 18), (58, 18)]; h = ngon(76, 2, 5, 6)
    P, T = earcut(o, [h])
    for t in T: m.tri('near', ANTH, *[(1.5, -P[i][0], P[i][1]) for i in t]); m.tri('near', ANTH, *[(16, -P[i][0], P[i][1]) for i in t[::-1]])
    for q, c in ((o[:], ANTH), (h[::-1] if area(h) > 0 else h, DARK)):
        for i in range(len(q)): a, b = q[i], q[(i + 1) % len(q)]; m.quad('near', c, (1.5, -a[0], a[1]), (16, -a[0], a[1]), (16, -b[0], b[1]), (1.5, -b[0], b[1]))
    m.box('mid', ANTH, 1.5, 16, 58, 90, -13, 17)


def meter1_6():
    """Счётчик 1 фаза, 6 модулей: 105 × 105 × 64 (паспорт, лист размеров); крышка клемм ниже оси рейки до −64 — промер."""
    def ex(m, w):
        m.box('near', FACE, 1.5, w - 1.5, 41.5, 46, -62, -24); m.panel('near', '#c9cac5', (0, -46.1, 0), X, Z, ngon(40, -52, 5, 6)); m.flat('near', PIT, 62, 64, 46.1, -62, -46)
    return generic(105.0, 40.8, -64.2, 54, 41.5, st=(), sb=(), wt=[20, 45], wb=[20, 45], wd=(10, 20), poles=2, deco={'scr': [(6, -9, 66, 9, '#a3ab8a')], 'leds': [(74, 6, RED)]}, n0=-20, n1=19.6, lcd=(10, -7, 62, 7), label=(70, -14, 101, 2), extra=ex, r=3)


def changeover(n):
    """Переключатель вводов I–0–II (18·n × 83 × 76): рычаг в середине шейки."""
    def ex(m, w):
        for i in range(n): m.flat('near', '#c9cac5', 18 * i + 2, 18 * i + 16, 60.08, -9, 9)
        m.ext('near', SWL, [(60, 3), (60, -3), (70.5, -1.6), (70.5, 1.6)], 2.4, w - 2.4, skip=(0,)); m.box('mid', SWL, 3, w - 3, 60, 70, -3, 3)
    xs = [18 * i + 9 for i in range(n)]; a = [x + q for x in xs for q in (-4.4, 4.4)]
    return generic(18.0 * n, 41.5, -41.5, 60, 44, st=a, sb=a, wt=xs, wb=xs, wd=(12, 21), poles=n, label=(1.6, 11, 16.4, 21), extra=ex, r=2.9 if n < 3 else 2.4)


def toggle(n):
    """Переключатель управления I–0–II (18·n × 82 × 66, рычаг 75; клеммы внизу ступенью)."""
    def ex(m, w):
        for i in range(n): m.box('near', SWL, 18 * i + 4.6, 18 * i + 13.4, 60.5, 63, -20, -3)
        m.ext('near', SWL, [(60.5, -14), (69, -19), (69.5, -15.5), (62, -11)], 4.6, w - 4.6, skip=(3,)); m.box('mid', SWL, 4.6, w - 4.6, 60.5, 68, -19, -11)
    a = [18 * i + q for i in range(n) for q in (4.6, 13.2)]
    return generic(18.0 * n, 40.6, -41.4, 60.5, 44.5, dn=(23, -32.4), st=(), sb=[(x, z) for x in a for z in (-27.4, -36.9)], wt=(), wb=[a[0]], wd=(7, 16), label=(1.6, 2, 16.4, 21), extra=ex)


def addon(w):
    """Приставка к автомату: расцепитель 17,7 или контакт 9 (× 86,3 × 73,1): шейка 60, рычаг с хвостом к автомату."""
    def ex(m, W):
        rocker(m, W * 0.22, W * 0.78, 60, -13, -1); handle(m, 0.8, W + 0.1, 60, -16.5, 2.8, 66)
    a = (4.6, 13.1) if w > 10 else (4.4,)
    return generic(w, 43.2, -43, 60, 44.5, st=(), sb=a, wt=(), wb=[a[0]], wd=(9, 17), label=(0.8, 2, w - 0.8, 20), extra=ex, zbot=-29)


def ct3():
    """Трансформатор тока, три кольца: 70 × 28 × 42, отверстия Ø9,5 с шагом 17,5, ножки 12."""
    m = Model(); m.box('near', GREEN, 0, 70, 12, 15, -14, 14, True)
    for x, z0, z1 in ((21.6, -13.5, 0), (39.1, -0.5, 13), (56.6, -13.5, 0)):
        o = [(x - 12, -15), (x + 12, -15), (x + 12, -31)] + [(x + 12 * math.cos(math.radians(a)), -31 - 11 * math.sin(math.radians(a))) for a in (45, 90, 135)] + [(x - 12, -31)]
        h = ngon(x, -28, 4.75, 6); o = o if area(o) > 0 else o[::-1]
        for z, u in ((z1, (1, 0, 0)), (z0, None)):
            P, T = earcut(o, [h])
            for t in T: a = [(P[i][0], P[i][1], z) for i in t]; m.tri('near', ANTH, *(a if u else a[::-1]))
        for q, inn in ((o, 0), (h[::-1] if area(h) > 0 else h, 1)):
            for i in range(len(q)): a, b = q[i], q[(i + 1) % len(q)]; m.quad('near', DARK if inn else ANTH, (a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1))
    m.box('near', GREEN, 0.5, 9, 15, 34, -13, 13); dots(m, [4.7], 9, 34); dots(m, [4.7], 3, 34); dots(m, [4.7], -3, 34); dots(m, [4.7], -9, 34)
    for x in (14, 54): m.box('near', '#9aa0a6', x, x + 8, -1, 12, -19, 19)
    m.box('mid', ANTH, 9, 69, 15, 41, -13, 13); m.box('mid', GREEN, 0, 70, 12, 15, -14, 14); m.box('far', ANTH, 0, 70, 0, 41, -14, 14)
    return m, 70.0, {}, []


def netbox(kind):
    """Коммутатор 30 × 100 × 76,5 (габарит, фото) и роутер 83 × 25 × 74 с клипсой 16,7 (лист размеров; стоит портами вниз)."""
    m = Model()
    if kind == 'sw':
        w = 30.0; P = [(0, -50), (76.5, -50), (76.5, 50), (0, 50)]
        m.ext('near', ANTH, P, 0, w, holes=[('f', rect(8, -40 + 17 * i, 22, -27 + 17 * i), 6, DARK, '#8f959b') for i in range(5)] + [hole4('t', 6, 11, 20, 27), hole4('t', 14, 19, 20, 27)]); m.box('mid', ANTH, 0, w, 0, 76.5, -50, 50); m.box('far', ANTH, 0, w, 0, 76.5, -50, 50)
        for i in range(5): m.flat('near', GRN, 24, 25.6, 76.6, -34.5 + 17 * i, -32.9 + 17 * i)
        return m, w, {}, port(0, 8.5, 23.5, 50, None, (5, 7)) + port(1, 16.5, 23.5, 50, None, (5, 7))
    w = 83.0
    m.ext('near', '#b7bcc1', [(16.7, -37), (41.7, -37), (41.7, 37), (16.7, 37)], 0, w, holes=[hole4('b', 6, 14, 28, 37), hole4('b', 42, 58, 24, 38), hole4('b', 60, 76, 24, 38)]); m.box('near', ANTH, 30, 50, 0, 16.7, -18, 18)
    for x in (14, 40, 66): m.box('near', '#c8a24a', x, x + 6, 26, 32, 37, 43)
    for i in range(5): m.flat('near', GRN, 20 + 3 * i, 21.5 + 3 * i, 41.8, -30, -28.5)
    m.box('mid', '#b7bcc1', 0, w, 0, 41.7, -37, 37); m.box('far', '#b7bcc1', 0, w, 0, 41.7, -37, 37)
    return m, w, {'label': [10, 41.7, -10, 73, 20]}, port(0, 10, 32, None, -37, (8, 9)) + port(1, 50, 31, None, -37, (16, 14))


def terminal(kind):
    """Одна клемма: 6,2 × 47,5 × 47,6 (NSYTRV42PE, CAD) или двухъярусная 6,2 × 65 × 69,9 (габарит, фото)."""
    m = Model(); w = 6.2; c = '#a8b52c' if kind == 'pe' else '#8f979e'
    P = [(0, -23.8), (7, -23.8), (20, -21), (37.5, -23), (47, -14), (47, -9), (40, -4), (40, 4), (47, 9), (47, 14), (37.5, 23), (20, 21), (7, 23.8), (0, 23.8)] if kind == 'pe' else [(0, -32.5), (28, -32.5), (43, -29), (48, -22), (46, -14), (64, -14), (69.9, -9), (69.9, -4), (62, 0), (69.9, 4), (69.9, 9), (64, 14), (46, 14), (48, 22), (43, 29), (28, 32.5), (0, 32.5)]
    top = max(p[0] for p in P); z = 11.5 if kind == 'pe' else 6.5
    m.ext('near', c, P, 0, w, holes=[('f', rect(1.2, s * z - 1.8, 5, s * z + 1.8), 1.4, PIT, STEEL) for s in (-1, 1)]); h = P[0][1]
    m.box('mid', c, 0, w, 0, top, h * 0.6, -h * 0.6); m.box('mid', c, 0, w, 0, 25, h, -h); m.box('far', c, 0, w, 0, top, h * 0.8, -h * 0.8)
    return m, w, {}, port(0, 3.1, 30 if kind == 'pe' else 36, 22, -22, (4, 6))


LID, BRASS = '#9fb3bf', '#b8963e'      # крышка кросс-модуля прозрачная (LID_OP), без цвета марки


def crossbar(w, c, side, core, lid, rows, lips, wires=(), top=(), ear=None):
    """Кросс-модуль: боковины по виду сбоку, между ними ступенчатая колодка с шинами и винтами, крышка — один прозрачный лист.
    Точки — вид сбоку образца: (от верха, от задней плоскости); c — ось рейки от верха; rows — [(от верха, вылет ступени, [x винтов], r)];
    wires — окна снизу [(x, вылет, r, номер полюса | None)], top — сверху."""
    m = Model(); q = lambda p: (p[1] - 4.7, c - p[0]); t = 1.6
    for a, b in ((0, t), (w - t, w)): m.ext('near', WHITE, [q(p) for p in side], a, b)
    H = [('b', ngon(x, h - 4.7, r, 6), 8.0, PIT, DARK) for x, h, r, _ in wires] + [('t', ngon(x, h - 4.7, r, 6), 8.0, PIT, DARK) for x, h, r, _ in top]
    m.ext('near', WHITE, [q(p) for p in core], t, w - t, caps=(0, 0), holes=H)
    for a, b, h0, h1 in lips: m.box('near', WHITE, t, w - t, h0 - 4.7, h1 - 4.7, c - b, c - a)
    for i in range(len(lid) - 1):
        (d0, z0), (d1, z1) = q(lid[i + 1]), q(lid[i]); m.quad('near', LID, (t, -d0, z0), (w - t, -d0, z0), (w - t, -d1, z1), (t, -d1, z1))
    for s_, h, xs, r in rows:
        z = c - s_; d = h - 4.7; m.ext('near', BRASS, rect(d, z - 4.5, d + 2.5, z + 4.5), t, w - t, caps=(0, 0), skip=(3,), sc=False)
        for x in xs: m.panel('near', STEEL, (0, -d - 2.7, 0), X, Z, ngon(x, z, r, 6)); m.flat('near', SLOT, x - r * 0.75, x + r * 0.75, d + 2.8, z - 0.6, z + 0.6)
    if ear: m.box('near', WHITE, 0, w, -4.7, ear[1] - 4.7, c - ear[0], c)
    out = [q(p) for p in lid]; zt, zb = c - side[0][0], c - max(p[0] for p in side)
    P = [(-4.7, zt), (-4.7, zb), (out[-1][0], zb), (out[0][0], zt)]; m.ext('mid', WHITE, P, 0, w, skip=(0,), sc=False)
    (d0, z0), (d1, z1) = out[-1], out[0]; at = lambda z: d0 + (d1 - d0) * (z - z0) / (z1 - z0) + 0.6
    for s_, *_ in rows: z = c - s_; m.quad('mid', BRASS, (2, -at(z - 4), z - 4), (w - 2, -at(z - 4), z - 4), (w - 2, -at(z + 4), z + 4), (2, -at(z + 4), z + 4))
    m.box('far', WHITE, 0, w, 0, max(p[1] for p in side) - 4.7, zb, zt)
    ports = [port(i, x, h - 4.7, None, c - BOT, (2 * r, 2 * r))[0] for BOT in [max(p[0] for p in core)] for x, h, r, i in wires if i is not None]
    ports += [port(i, x, h - 4.7, c - min(p[0] for p in core), None, (2 * r, 2 * r))[0] for x, h, r, i in top if i is not None]
    return m, w, {}, sorted(ports, key=lambda p: (p['pole'], p['id'][0] != 't'))


def cross1():
    """Кросс-модуль 1 полюс 125 А: 27 × 85 × 50,2 (LGY112510, DXF и фото): ввод двумя винтами, ступени 2 + 3 + 3."""
    rail = [(22.1, 0), (22.1, 5.7), (56.8, 5.7), (56.8, 0)]
    side = [(7, 2), (7, 0)] + rail + [(76.5, 0), (76.5, 6.7), (78, 38), (77.3, 45), (74.4, 50.2), (45, 47), (10.5, 35.2), (7, 22)]
    core = [(8, 0)] + rail + [(76.5, 0), (76.5, 40), (62, 40), (62, 37), (46, 37), (46, 33), (30, 33), (30, 28), (13, 28), (13, 24), (8, 24)]
    return crossbar(27.0, 39.45, side, core, [(10.5, 35), (45, 46.8), (74.4, 50)], [(21, 28, (7.7, 19.3), 4.2), (38, 33, (7.7, 19.3), 3.4), (54, 37, (5, 13.5, 22), 3.2), (69, 40, (5, 13.5, 22), 3.2)],
                    [(74, 77, 41, 49.5), (8, 10.5, 24, 34)], [(5, 34.5, 3.3, None), (13.5, 34.5, 3.3, 0), (22, 34.5, 3.3, None)], [(7.7, 14, 4.4, 0), (19.3, 14, 4.4, None)], ear=(7, 2))


def cross4():
    """Кросс-модуль 4 полюса 100 А: 71 × 100 × 49,4 (LGY410028, DXF и фото): четыре шины ступенями, на каждой 7 зажимов."""
    rail = [(28.05, 0), (28.05, 4.7), (63.05, 4.7), (63.05, 0)]; xs = (8.4, 17.6, 26.9, 35.5, 44.7, 53.9, 62.6)
    side = [(0, 0)] + rail + [(93.8, 0), (93.8, 8), (88.2, 8), (88.2, 15), (93.8, 24.4), (97.6, 36.4), (97.6, 43), (93.8, 49.4), (47, 45.9), (1.5, 37), (0, 28.5)]
    core = [(0, 0)] + rail + [(88.2, 0), (88.2, 15), (93.8, 24.4), (93.8, 38.5), (75, 38.5), (75, 36), (49, 36), (49, 32.5), (22, 32.5), (22, 26.5), (0, 26.5)]
    pole = {0: 0, 2: 1, 4: 2, 6: 3}
    return crossbar(71.0, 45.55, side, core, [(1.5, 36.8), (47, 45.7), (93.8, 49.2)], [(s_, h, xs, 3.1) for s_, h in ((11, 26.5), (35, 32.5), (62, 36), (85, 38.5))],
                    [(93.8, 97.6, 39, 48.8), (0, 1.5, 26.5, 36.5)], [(x, 31.6, 3.5 if i in (1, 4) else 2.9, pole.get(i)) for i, x in enumerate(xs)], [(x, 18, 3.5, i) for i, x in enumerate((8.4, 26.9, 44.7, 62.6))])


# ------------------------------------------------------------------ винты и призмы (общие с tools/sc-pe.py)
def prism_y(m, st, col, P, d0, d1, cap=True):
    """Призма, ось — к лицу (−y): стенки и передний торец."""
    for i in range(len(P)):
        a, b = P[i], P[(i + 1) % len(P)]; m.quad(st, col, (a[0], -d0, a[1]), (b[0], -d0, b[1]), (b[0], -d1, b[1]), (a[0], -d1, a[1]))
    if cap: m.panel(st, col, (0, -d1, 0), X, Z, P)
    m.sc.append(('fr', P, d0, d1, []))


def screws(xs, d, z=0): return [{'id': 's%d' % i, 's': 'screw', 'd': 5.5, 'p': [x, -d, z], 'dir': [0, -1, 0], 'align': False, 'mirrorX': False, 'n': 'винт %d шины; кольцо наконечника — на лице полосы' % (i + 1)} for i, x in enumerate(xs)]


def comb1():
    """Гребёнка PIN 1P 63 А (em4): сечение и вид спереди — каталог EKF л. 521 (ширина 14,5, пластина 7 × 1,4, B 14,5, B1 10,5, штырь 4), вылет 12 от пластины — КЭАЗ табл. 7
    (10,5 от корпуса + 1,5 внутри него — одно и то же). Части: bar — корпус на 17,5 мм (программа тянет его на длину), pin — штырь одного полюса, cap — торцевая заглушка.
    Начало: x — полюс (у bar — левый край), y — середина штыря, z — низ корпуса; корпус уходит от штыря к рейке."""
    m = Model(); C = '#c98a4a'
    sec = [(-12.1, 0.5), (-1.5, 0.9), (-1.5, 2.4), (1.4, 2.4), (1.4, 0.8), (2.4, 0.8), (2.4, 2.4), (1.1, 3.5), (-11.5, 4.26), (-12.1, 3.7)]
    m.ext('bar', '#f2f2ef', sec, 0, 17.5, caps=(0, 0))
    P = [(-3.2, 2.4), (-2, 0.9), (-2, -10.5), (2, -10.5), (2, 0.9), (3.2, 2.4)]
    for d in (0.7, -0.7):
        Q, T = earcut(P, [])
        for t in T: m.tri('pin', C, *[(Q[k][0], -d, Q[k][1]) for k in (t if d > 0 else t[::-1])])
    for k in (0, 1, 2, 3, 4): a, b = P[k], P[k + 1]; m.quad('pin', C, (a[0], -0.7, a[1]), (a[0], 0.7, a[1]), (b[0], 0.7, b[1]), (b[0], -0.7, b[1]))
    m.sc.append(('fr', P, -0.7, 0.7, []))
    m.ext('cap', '#e4e4e0', [(-12.6, 0.2), (2.9, 0.2), (2.9, 2.7), (1.3, 4.0), (-11.7, 4.76), (-12.6, 4.0)], 0, 1.2)
    return m, 17.5, {'kinds': ['comb'], 'comb': {'poles': 54, 'pitch': 17.8, 'pin': 4, 'down': 10.5, 'back': 12.1, 'front': 2.4, 'h': 4.26}}, []


OFF_Z = {'em-rs': (55.5, -7, 82), 'em-dk': (55.5, -7, 82), 'em-vn': (55.5, -9.6, 70), 'em-pv': (54, 0, 40), 'em-pu': (54, -9.5, 60)}      # ось рычага и поворот из положения чертежа (выкл) во «вкл»: рубильник, переключатели — оценка
AV_LEV, RCD_LEV = (55.55, -8.5, 82), (55.6, -8.55, 83)      # автомат: ось и угол — по дуге щеки и дуге хода на чертеже; УЗО — по щёкам колодки


def ident_scr(i, meta):
    """Цвет накладки, на которой стоит поле печати (плашка во всё лицо)."""
    if not meta.get('label'): return None
    x0, _, z0, x1, z1 = meta['label']
    for a in i.get('deco', {}).get('scr', []):
        if a[0] <= x0 + 0.5 and a[2] >= x1 - 0.5 and a[1] <= z0 + 0.5 and a[3] >= z1 - 2.1: return a[4]


def print_places(m, meta):
    """Места печати прочих аппаратов: лицо (без экранов, кнопок и огней), полосы у зажимов на плечах; числа — модель (em4, din-print.js)."""
    i = m.info; w = i['w']; f = i.get('plate', i['neck']) + 0.02; q = []; P = {'z': [i['z'][0] - 1, i['z'][1] + 1]}
    if meta.get('label'): x0, _, z0, x1, z1 = meta['label']; P['f'] = [x0, z0, x1, z1]; q.append([x0, z0, f, x1, z1, f, 'f'])
    for k in 'tb':
        z0, z1, d = i[k]
        if z1 - z0 >= 1.8: P[k] = [round(z0, 2), round(min(z1, z0 + 3), 2)] if k == 't' else [round(max(z0, z1 - 3), 2), round(z1, 2)]; q.append([0.5, P[k][0], d, w - 0.5, P[k][1], d, 's'])
    P['q'] = [[round(v, 2) if isinstance(v, (int, float)) else v for v in a] for a in q]; P['col'] = {'f': FACE if i.get('deco', {}).get('plate') else i['col'], 's': i['col']}
    if ident_scr(i, meta): P['col']['f'] = ident_scr(i, meta)
    for x0, x1, d, z0, z1 in i.get('drums', []):      # положения на барабане: O·OFF над опущенным рычагом, I·ON под поднятым — звенья дуги 5…6 и 2…3 из восьми
        c, h = (z0 + z1) / 2, (z1 - z0) / 2; R = (h * h + 9.0) / 6; a = math.degrees(math.asin(h / R)); A = arcz(d + 3 - R, c, R, -a, a, 8)
        for p, t in ((A[5:7], 'off'), (A[2:4], 'on')): P['q'].append([round(v, 2) for v in (x0 + 0.15, p[0][1], p[0][0], x1 - 0.15, p[1][1], p[1][0])] + [t])
    if 'deco' in i: k = i['deco']; P['face'] = {n: [[round(v, 2) if isinstance(v, (int, float)) else v for v in a] for a in (k[n] if n != 'plate' else [k[n]])] for n in ('plate', 'scr', 'keys', 'leds', 'dials') if k.get(n)}
    return P


def levers(m, lev):
    """Рычаг — отдельные части ступеней (near-lev, lite-lev, mid-lev): программа поворачивает их вокруг оси."""
    for st in ('near', 'lite', 'mid'):
        for c in (LEV, SWL):
            if (st, c) in m.B: m.B[(st + '-lev', c)] = m.B.pop((st, c))
    return {'lever': {'d': lev[0], 'z': lev[1], 'a': lev[2]}}


def detailed(ident, fn):
    """Модель аппарата: подробная ступень near, прежняя лёгкая — lite, mid и far — как были."""
    global DET
    DET = False; r = fn()
    if any(k[0] == 'lite' for k in r[0].B): m, w, meta, ports = r
    else:
        DET = True
        try: m, w, meta, ports = fn()
        finally: DET = False
        lite(m, r[0]); meta = {**meta}
        if ident not in NO_PRINT: meta['print'] = print_places(m, meta)
    lev = RCD_LEV if ident.startswith('em-uzo') else (55.55 + (0.4 if 'avdt-2' in ident else 0), -7.9, 82) if ident == 'em-avdt-2' else AV_LEV if ident in ('em-av-1p', 'em-av-2p', 'em-av-3p', 'em-av-4p') else (59.5, -9.5, 82) if ident == 'em-av-1pn' else (59.5, -9, 82) if ident == 'em-avdt-1' else (55.9, -8, 82) if ident == 'em-uzdp' else OFF_Z.get(ident[:5])
    if lev:
        meta.update(levers(m, lev)); xs = [p[0] for (st, _), T in m.B.items() if st == 'near-lev' for t in T for p in t]
        if 'print' in meta and xs: meta['print']['lev'] = [round(min(xs), 2), round(max(xs), 2)]
    return m, w, meta, ports


NO_PRINT = {'em-zag', 'em-kl', 'em-kl-pe', 'em-kl-2', 'em-tt-3', 'em-kr-1p', 'em-kr-4p', 'em-kt-5', 'em-ro'}
DIN = {}      # id → (название, модулей, полюсов, построитель, источник)
def din(id, name, mod, poles, fn, src): DIN[id] = (name, mod, poles, fn, src)
S9 = 'Размеры — каталог Resi9 MKP-CAT-RESI9 и DXF '
for _n in (1, 2, 3, 4): din('em-av-%dp' % _n, 'Автомат %dP' % _n, _n, _n, (lambda n=_n: breaker_d(n)), S9 + 'R9F12116 / R9F12316: 18·n × 81 × 72, шейка 45')
for _n in (2, 4): din('em-uzo-%dp' % _n, 'УЗО %dP' % _n, _n, _n, (lambda n=_n: rcd_d(n)), S9 + 'R9R61440: %d × 82 × 73,5; 2P — тот же вид (каталог, с. 16)' % (18 * _n))
din('em-km-1', 'Контактор, 1 модуль', 1, 1, cont1, S9 + 'R9C20220: 18 × 81 × 60')
din('em-km-2', 'Контактор, 2 модуля', 2, 2, cont2, S9 + 'R9C20263: 36 × 81 × 60')
din('em-km-4p', 'Контактор 4P, 3 модуля', 3, 4, cont4, 'Размеры — каталог Acti9 MKP-CAT-ACTI9-21_RU, с. 209 и DXF A9C20844: 54 × 85; глубина шейки по DXF 61')

for _n in (1, 2, 3, 4): din('em-vn-%dp' % _n, 'Выключатель нагрузки %dP' % _n, _n, _n, (lambda n=_n: disconn(n)), 'Каталог Resi9 MKP-CAT-RESI9 с. 40 (R9PS…): 18·n × 81 × 70,5; промер')
CR = 'Каталог Resi9 MKP-CAT-RESI9 '
din('em-av-1pn', 'Автомат 1P+N, 1 модуль', 1, 2, av1n, 'Каталог CA901051E с. 6–7 (A9P54616): 18 × 85 × 73; промер')
din('em-avdt-2', 'Дифавтомат 1P+N, 2 модуля', 2, 2, rcbo_d, CR + 'с. 18–19 (R9D25616): 36 × 82 × 71; промер')
din('em-avdt-1', 'Дифавтомат 1P+N, 1 модуль', 1, 2, rcbo1, CR + 'с. 20–21 (R9D87616): 18 × 93 × 64; промер')
din('em-uzdp', 'УЗДП с автоматом 1P+N', 2, 2, (lambda: rcbo(True)), CR + 'с. 32–33 (A9FDB616): 36 × 81 × 72; промер')
din('em-rn', 'Реле напряжения, 2 модуля', 2, 2, vrelay, CR + 'с. 24–25 и DXF R9A12663: 36 × 85 × 68')
din('em-uzip-1pn', 'УЗИП 1P+N', 2, 2, (lambda: surge(2)), CR + 'с. 29–30 и DXF A9L16617')
din('em-uzip-3pn', 'УЗИП 3P+N', 5, 4, (lambda: surge(4)), CR + 'с. 29–30 и DXF A9L16618')
din('em-ri', 'Импульсное реле', 1, 1, pulse, 'Каталог Acti9 MKP-CAT-ACTI9-21_RU с. 215, 224 (A9C30811): 18 × 81 × 67; промер')
din('em-rp', 'Промежуточное реле', 1, 1, irelay, 'Каталог CA909006E с. 83, 85 и DXF A9E15535: 18 × 83 × 65,5')
din('em-roz', 'Розетка на DIN-рейку', 2.5, 3, socket, CR + 'с. 41–42 и DXF A9A15310: 45 × 81 × 63')
din('em-rv', 'Таймер / астрореле', 2.5, 2, timer, 'DXF CCT15551_CAD, габарит 45 × 92,6 × 66,7 — страница товара')
din('em-ind', 'Индикатор наличия фазы', 1, 1, lamp, 'Каталог Acti9 MKP-CAT-ACTI9-21_RU с. 286 (A9E18321): 18 × 82 × 68; промер')
din('em-sch-1', 'Счётчик, 1 фаза', 2, 2, meter1, 'Инструкция JYT8368500 с. 2 и DXF A9MEM2455: 35,8 × 96,7 × 63; клеммы под крышками — условно (вход сверху, выход снизу)')
din('em-sch-3', 'Счётчик, 3 фазы', 5, 4, meter3, 'Каталог Acti9 2016 с. 276 (A9MEM3100): 90 × 95 × 69; промер; вводы условно сверху, у образца вход и выход снизу')
din('em-zag', 'Заглушка', 1, 1, blank, 'Окно лицевой панели 45 мм; толщина — оценка')
din('em-kl', 'Клеммы на DIN-рейку, 3 шт.', 1, 1, terms, 'DXF NSYTRV42: 6,2 × 47,5 × 47,6')

WB = 'Корпус по чертежу изготовителя образца (вики Wiren Board, %s): %s × 90 × 58; число клемм и лицо — фото'
def wbd(id, name, n, nt, nb, art, deco=None): din(id, name, n, 2, (lambda: step3(n, nt, nb, deco)), WB % (art, {2: 36, 3: 53, 6: 106}[n]))
R_ = lambda n, w, z=-14, c=GRN: [(x, z, c) for x in spread(n, 6, w - 6)]
wbd('em-shl', 'Шлюз умного дома', 2, 3, 6, 'WB-MGE v.3', {'leds': R_(3, 36)})
wbd('em-rgb', 'Контроллер ленты RGBW', 2, 6, 7, 'WB-LED', {'leds': [(8, -14, RED), (15, -14, GRN), (22, -14, '#3a6fd0'), (29, -14, '#c9cac5')]})
wbd('em-dim', 'Диммер, 3 канала', 3, 5, 11, 'WB-MDM3', {'leds': R_(3, 53)})
din('em-ur', 'Умное реле Wi-Fi, 1 канал', 1, 2, slim, 'Документация Shelly Pro 1PM: 19 × 94 × 69; ступени корпуса — фото, оценка')
for _n in (1, 2, 3, 4, 6): din('em-bp-%d' % _n, 'Блок питания, %d мод.' % _n, _n, 2, (lambda n=_n: psu(n)), 'Листы размеров HDR-15 / 30 / 60 / 100 / 150: %g × 90 × 54,5; вылеты ступеней — промер' % (17.5 * _n))
din('em-sch-1-6', 'Счётчик, 1 фаза, 6 модулей', 6, 2, meter1_6, 'Паспорт АВЛГ.411152.023: 105 × 105 × 64; промер рисунка')
# --- умный дом
din('em-ur-zb', 'Реле 1 канал Zigbee', 1, 2, (lambda: generic(17.8, 41, -41, 62, 44, st=(4.8, 13), sb=(4.8, 13), poles=2, r=2.9, wd=(12, 21), deco={'scr': [(1.2, -21, 16.6, 20, ANTH)], 'keys': [(8.9, -8, 4.4, '#2f8f96')], 'leds': [(8.9, 1, GRN)]}, label=(2, 4, 16, 18))), 'Размеры изготовитель не дал: по фото, высота и глубина автомата — оценка')
wbd('em-ur-2', 'Реле 2 канала с измерением', 3, 6, 6, 'WB-MRWM2', {'leds': R_(2, 53)})
din('em-ur-4', 'Реле 4 канала Wi-Fi', 3, 2, (lambda: slim(4)), 'Документация Shelly Pro 4PM: 53 × 96 × 59; ступени корпуса — фото, оценка')
wbd('em-ur-6', 'Реле 6 каналов', 3, 9, 11, 'WB-MR6C v.3', {'leds': R_(7, 53)})
din('em-ur-8', 'Реле 8 каналов, шина KNX', 4, 2, (lambda: generic(72.0, 45, -45, 58, 44, st=spread(8, 3, 69), sb=spread(8, 3, 69), poles=2, r=2.2, wd=(12, 20), deco={'keys': [(x, z, 3.4, '#3f9a50') for x in (32, 42, 52, 62) for z in (-3, -13)], 'leds': [(32, 14, RED), (62, 14, GRN)]}, label=(3, -8, 26, 18))), 'Ширина 72 — руководство MTN67_MTN68; высота 90 и ступени — фото, оценка')
wbd('em-ur-11', 'Реле 11 каналов', 6, 18, 20, 'WB-MR11', {'leds': R_(3, 106)})
wbd('em-ur-16', 'Реле 16 каналов', 3, 9, 9, 'WBIO-DO-R1G-16')
wbd('em-sht-4', 'Реле штор, 4 канала', 3, 8, 8, 'WBIO-DO-R10R-4')
din('em-dm-1', 'Диммер 1 канал Wi-Fi', 1, 2, slim, 'Документация Shelly Pro Dimmer 1PM: 19 × 94 × 69; ступени корпуса — фото, оценка')
wbd('em-dali-3', 'Шлюз DALI, 3 линии', 3, 8, 11, 'WB-DALI3', {'keys': [(6.5, z, 2) for z in (4, -4, -12)]})
din('em-kn-6', 'Контроллер умного дома', 6, 4, (lambda: step3(6, 20, 20, {'leds': R_(4, 40)}, np=4)), WB % ('Wiren Board 7', 106))
wbd('em-vd-8', 'Модуль дискретных входов', 2, 7, 7, 'WB-MCM8', {'leds': [(31, z, GRN) for z in (12, 8, 4, 0, -4, -8, -12)]})
wbd('em-va-6', 'Модуль аналоговых входов', 3, 12, 11, 'WB-MAI6')
wbd('em-zp-2', 'Защита от протечек', 3, 11, 11, 'WB-MWAC v.2', {'keys': [(15, -9, 2.6), (38, -9, 2.6)], 'leds': R_(8, 53, 4)})
din('em-bp-knx', 'Блок питания шины KNX', 2.5, 2, (lambda: generic(45.0, 45.5, -46.5, 61.5, 45, st=(5, 10.5, 16, 34.5, 40), sb=(), wt=(5, 10.5), wb=(30, 38), wd=(12, 20), poles=2, r=2.3, deco={'leds': [(17, 2, GRN), (20, 2, GRN), (23, 2, GRN), (31, 2, GRN)], 'keys': [(27, 2, 1.5, DARK)]}, label=(3, 7, 42, 20), extra=lambda m, w: m.box('near', DARK, 26, 44.4, 0, 45.4, -46, -33))), 'Страница MTN6513-1202: 45 × 92 × 67; ступени — фото, оценка')
wbd('em-vy-4', 'Модуль аналоговых выходов', 2, 7, 7, 'WB-MAO4')
# --- автоматика и учёт
wbd('em-an-3f', 'Анализатор сети трёхфазный', 3, 5, 10, 'WB-MAP3E', {'leds': [(7, 6, GRN), (7, 1, RED)]})
din('em-tt-3', 'Трансформатор тока, 3 кольца', 4, 1, ct3, 'Чертёж WB-CT309 v.2: 70 × 28 × 42, Ø9,5, шаг 17,5')
din('em-rpn', 'Реле приоритетной нагрузки', 2, 2, (lambda: generic(36.0, 43.5, -43.5, 60, 40, up=(40, 32), dn=(40, -32), st=(6.5, 14.2, 21.9, 29.6), sb=(6.5, 14.2, 21.9, 29.6), poles=2, r=2.5, wd=(12, 20), deco={'scr': [(4, -6, 32, 16, LCD)], 'keys': [(x, -13.5, 2) for x in (6, 13, 23, 30)]}, lcd=(5, -5, 31, 15))), 'Каталог Acti9 2021 с. 289–293 (DSE1): 36 × 87 × 60; промер')
din('em-rt', 'Реле тока', 1, 1, (lambda: generic(17.5, 45, -45, 58, 48, up=(22, 34), dn=(22, -34), st=(3.6, 8.75, 13.9), sb=(3.6, 8.75, 13.9), r=2.1, col=ANTH, wd=(8, 16), n0=-22.5, n1=22.5, deco={'dials': [(8.75, -17, 3)]}, extra=lambda m, w: ringnose(m))), 'Чертёж RM17JC00MW: 17,5 × 90 × 97, Ø10')
din('em-rf', 'Реле контроля фаз', 2, 2, (lambda: generic(36.0, 43.7, -43.7, 60, 45, st=(7, 14.4, 21.8, 29.2), sb=(7, 14.4, 21.8, 29.2), poles=2, r=2.4, wd=(12, 20), deco={'leds': [(8, 4, GRN), (8, -8, RED)], 'dials': [(27, 0, 4)]}, label=(4, 8, 22, 20))), 'Каталог CA909006E с. 84–85 (iRCP): 36 × 87,5 × 65')
din('em-rn-3f', 'Реле напряжения трёхфазное', 7, 4, (lambda: generic(122.5, 45, -45, 60, 41, st=(8.5, 43.7, 78.8, 114), sb=(8.5, 43.7, 78.8, 114), poles=4, r=4, wd=(12, 21), deco={'scr': [(6, -5, 28, 8, '#b3261e'), (41, -5, 63, 8, '#b3261e'), (76, -5, 98, 8, '#b3261e')], 'keys': [(114, z, 2.6) for z in (14, 5, -4, -13)], 'leds': [(24, -10, GRN), (59, -10, GRN), (94, -10, GRN)]}, label=(4, 10, 66, 21))), 'Инструкция VP-3F63A с. 2: 122,5 × 90 × 64; промер')
din('em-avr-k', 'Контроллер ввода резерва', 4.5, 2, (lambda: generic(75.0, 45, -45, 60, 43, up=(23, 32.5), dn=(23, -32.5), st=spread(8, 7, 68), sb=spread(7, 4, 58), poles=2, r=2.2, wd=(9, 17), deco={'plate': (2, -20, 73, 20), 'dials': [(x, -10, 3.2) for x in (14, 28, 42, 56)], 'leds': [(66, 8, GRN), (66, 0, RED)]}, label=(5, -3, 60, 18))), 'Паспорт AVR-2 с. 8–9: 75 × 90 × 60; промер, регуляторы — описание')
for _n in (1, 2, 3, 4): din('em-pv-%dp' % _n, 'Переключатель вводов I–0–II, %dP' % _n, _n, _n, (lambda n=_n: changeover(n)), 'Каталог, ТПС-63, с. 342: %d × 83 × 76; промер' % (18 * _n))
for _n in (1, 2): din('em-pu-%d' % _n, 'Переключатель управления I–0–II, %d мод.' % _n, _n, 1, (lambda n=_n: toggle(n)), 'Каталог Acti9 2021 с. 228 (iSSW): %d × 82 × 66, рычаг 75; промер' % (18 * _n))
din('em-rs', 'Независимый расцепитель', 1, 1, (lambda: addon(17.7)), 'DXF A9A26476: 17,7 × 86,3 × 73,1')
din('em-dk', 'Дополнительный контакт', 0.5, 1, (lambda: addon(9.0)), 'DXF A9A26924: 9 × 86,3 × 73,1')
din('em-tl', 'Лестничный таймер', 1, 1, (lambda: generic(17.8, 42.5, -42.5, 60, 44, up=(24, 36), dn=(24, -36), st=(), sb=[(x, z) for x in (4.8, 13) for z in (-29, -39.2)], wt=(), wb=(4.8,), wd=(8, 16), deco={'keys': [(6, 6, 2.6, ANTH)], 'dials': [(9, -11, 4.4)]}, label=(1.4, 11, 16.4, 21))), 'Каталог Acti9 2021 с. 270–272 (MINs): 18 × 85 × 60; промер')
din('em-fr', 'Сумеречное реле', 1, 1, (lambda: generic(17.8, 41.5, -41.5, 60, 38, dn=(20, -31.5), st=(4.6, 13.2), sb=[(x, z) for x in (4.6, 13.2) for z in (-27, -36.5)], wd=(7, 15), deco={'leds': [(8.9, 9, RED), (8.9, 0, GRN)], 'dials': [(8.9, -12, 4.4)]}, label=(1.4, 12, 16.4, 21))), 'Каталог Acti9 2021 с. 249 (IC100): 18 × 83 × 63; промер')
din('em-tst', 'Термостат на рейку', 2.5, 2, (lambda: generic(45.0, 40.5, -44.5, 60, 44, dn=(25, -33.5), st=(17.8, 25.5, 33.2, 40.5), sb=[(x, -39) for x in (13.5, 21.5, 30, 38)], poles=2, wd=(8, 16), deco={'dials': [(21, 9, 4), (21, -8, 4)], 'leds': [(39, 12, RED), (39, 6, YLW), (39, 0, GRN)], 'scr': [(1.6, -20, 9.6, 14, PIT)]})), 'Каталог Acti9 2021 с. 280–283 (TH4): 45 × 85 × 60; промер')
din('em-ru', 'Реле уровня', 1.5, 1, (lambda: generic(22.5, 45, -45, 74, 44, up=(24, 34), dn=(24, -34), st=[(x, z) for x in (4.6, 11.2, 17.9) for z in (39.5, 28.2)], sb=(4.6, 11.2, 17.9), r=2.4, col=ANTH, wd=(8, 16), deco={'dials': [(11.2, 12, 2.6), (11.2, 2, 3.4), (11.2, -8, 2.6)], 'keys': [(17.6, -17, 2, '#3f9a50')]}, zbot=-28)), 'Чертёж RM22LG11MR: 22,5 × 90 × 79,5')
din('em-zv', 'Звонок на рейку', 1, 1, (lambda: generic(17.8, 40.5, -40.5, 66, 44, st=(), sb=(13.2,), wt=(), wb=(13.2,), wd=(10, 18), extra=lambda m, w: [m.quad('near', PIT, (2 + 3 * i, -66.08, -19), (3.2 + 3 * i, -66.08, -19), (min(8.2 + 3 * i, 16), -66.08, -19 + 5 / 6 * 30 * min(1, (13.8 - 3 * i) / 6)), (min(7 + 3 * i, 15), -66.08, -19 + 5 / 6 * 30 * min(1, (13.8 - 3 * i) / 6))) for i in range(4)] and None)), 'Каталог Acti9 2016 с. 251 (SO): 18 × 81 × 66')
for _n, _w in ((2, 36.0), (3, 54.0), (5, 90.0)): din('em-tz-%d' % _n, 'Трансформатор звонка, %d мод.' % _n, _n, 2, (lambda n=_n, w=_w: generic(w, 44.5, -44.5, 55, 39, st=(7, w - 7) if n == 2 else (8, 15, w - 15, w - 8), sb=(7, w - 7) if n == 2 else (8, 15, w - 15, w - 8), poles=2, r=2.5, wd=(12, 20), label=(3, -4, 30, 18))), 'Каталог Acti9 2021 с. 287–288 (iTR): %d × 89 × 57; промер' % _w)
# --- питание и связь, клеммы
wbd('em-ibp', 'Источник бесперебойного питания', 2, 4, 4, 'WB-UPS v.3', {'leds': [(30, z, c) for z, c in ((12, GRN), (7, GRN), (2, YLW), (-3, RED))]})
din('em-kt-5', 'Коммутатор, 5 портов', 2, 2, (lambda: netbox('sw')), 'Страница DIS-100E-05: 30 × 100 × 76,5; лицо — фото')
din('em-ro', 'Роутер на рейку', 5, 2, (lambda: netbox('ro')), 'Лист размеров RUT241: 83 × 25 × 74, клипса 16,7')
din('em-kl-pe', 'Клемма заземления', 0.5, 1, (lambda: terminal('pe')), 'DXF NSYTRV42PE: 6,2 × 47,5 × 47,6')
din('em-kl-2', 'Клемма двухъярусная', 0.5, 1, (lambda: terminal('2')), 'Каталог Linergy TR с. 26–27: 6,2 × 65 × 69,9; контур — фото, оценка')
din('em-kr-1p', 'Кросс-модуль 1 полюс', 1.5, 1, cross1, 'CAD LGY112510: 27 × 85 × 50,2; глубина ступеней — фото')
din('em-kr-4p', 'Кросс-модуль 4 полюса', 4, 4, cross4, 'CAD LGY410028: 71 × 100 × 49,4; глубина ступеней и верхние вводы — фото, оценка')


# ------------------------------------------------------------------ корпуса
def rrect(w, h, r, k=3):
    """Прямоугольник с серединой в нуле и скруглёнными углами: по k отрезков на угол."""
    P = []
    for cx, cy, a in ((w / 2 - r, -h / 2 + r, -90), (w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180)):
        P += [(cx + r * math.cos(math.radians(a + 90 * i / k)), cy + r * math.sin(math.radians(a + 90 * i / k))) for i in range(k + 1)]
    return P


def loft(m, st, col, A, B):
    """Пояс между двумя замкнутыми контурами 3D с равным числом точек (наружу — по правой руке обхода A против часовой со стороны лица)."""
    for i in range(len(A)):
        j = (i + 1) % len(A); m.quad(st, col, A[i], A[j], B[j], B[i])


def ring(m, st, col, A, ya, B, yb):
    """Кольцо рамки: наружный контур A на y = ya, внутренний прямоугольник B (4 угла, с правого нижнего) на y = yb; углы веером."""
    k = len(A) // 4; W = lambda p, y: (p[0], y, p[1])
    for c in range(4):
        for i in range(k - 1): m.tri(st, col, W(A[c * k + i], ya), W(A[c * k + i + 1], ya), W(B[c], yb))
        a, b = A[c * k + k - 1], A[(c + 1) % 4 * k]; m.quad(st, col, W(a, ya), W(b, ya), W(B[(c + 1) % 4], yb), W(B[c], yb))


def shell(m, W, H, d0, d1, wall, windows=(), cov=None, frame=None):
    """Тела SolidCraft корпуса: короб с толщиной стенки wall, лицевая панель с окнами (cov — вылет и толщина), рамка с проёмом."""
    R = lambda a, b: rect(-a / 2, -b / 2, a / 2, b / 2)
    m.sc.append(('ext', rect(d0, -H / 2, d1, H / 2), -W / 2, W / 2, [('f', R(W - 2 * wall, H - 2 * wall), d1 - d0 - wall, 0, 0)]))
    if cov: m.sc.append(('ext', rect(cov[0] - cov[1], -cov[3] / 2, cov[0], cov[3] / 2), -cov[2] / 2, cov[2] / 2, [('f', w, cov[1], 0, 0) for w in windows]))
    if frame: m.sc.append(('ext', rect(0, -frame[1] / 2, frame[2], frame[1] / 2), -frame[0] / 2, frame[0] / 2, [('f', R(*frame[3]), frame[2], 0, 0)]))


def cover(m, w, h, y, zs, cap, col='#eff0ec', win=46.0, dep=8.0):
    """Лицевая панель с окнами рядов; у окна — отбортовка внутрь."""
    a = cap * 17.5 / 2 + 0.8
    m.panel('cover', col, (0, y, 0), X, Z, rect(-w / 2, -h / 2, w / 2, h / 2), [(rect(-a, z - win / 2, a, z + win / 2), dep, '#d9dad5', None) for z in zs])


def flush(rows, H, col='#f3f3ef'):
    """Встраиваемый щит (образец Resi9 KV): рамка 344 × H, короб 306 × (H − 59) × 86,8, дверь металлическая, рейки по 14 мест.
    DXF R9H10936: рамка R20, скос к проёму 289,8 (y −7,5 → −11), дверь 283 × (H − 81), короб сужается у дна; каталог с. 53: сверху до окна 130 / 155, снизу 105, шаг 125."""
    m = Model(); Wb, Hb, Db = 306.0, H - 59.0, 86.8; top = 5 + (130 if rows < 3 else 155) + 22.5
    zs = [Hb / 2 - top - 125 * i for i in range(rows)]
    if rows >= 3: zs = [z + (Hb - top - 125 * (rows - 1) - 132.5) * 0 for z in zs]
    T = '#e6e7e3'; R = rect(-Wb / 2, -Hb / 2, Wb / 2, Hb / 2); I = lambda k, y: [(x + (k if x < 0 else -k), y, z + (k if z < 0 else -k)) for x, z in R]
    rev = lambda L: L[::-1]
    A, B, C = I(0, 0), I(0, 44.5), I(14, 60)
    E = I(14, Db)
    for p, q in ((A, B), (B, C), (C, E)): loft(m, 'box', T, q, p)
    m.panel('box', T, (0, Db, 0), X, Z, rect(-Wb / 2 + 14, -Hb / 2 + 14, Wb / 2 - 14, Hb / 2 - 14))
    O = rrect(344, H, 20); W = lambda L, y: [(x, y, z) for x, z in L]; f0, f1 = (289.8 / 2, (H - 74) / 2), -11.0
    loft(m, 'frame', col, W(O, 0), W(O, -7.5)); inn = [(f0[0], -f0[1]), (f0[0], f0[1]), (-f0[0], f0[1]), (-f0[0], -f0[1])]
    ring(m, 'frame', col, O, -7.5, inn, f1); loft(m, 'frame', '#dfe0dc', W(inn, f1), W(inn, 13.2))
    dw, dh = 283.4 / 2, (H - 81) / 2
    m.ext('door', col, rect(9.6, -dh, 11, dh), -dw, dw)
    kn = [(-16, -10), (-12, -15), (12, -15), (16, -10), (16, 10), (12, 15), (-12, 15), (-16, 10)]; kx = dw - 20
    kk = [(x + kx, z) for x, z in kn]; loft(m, 'door', '#c9ccce', W(kk, -11), W(kk, -12.6)); m.panel('door', '#d7d9da', (0, -12.6, 0), X, Z, kk, [(rect(kx - 9, -7, kx + 5, 7), 1.2, '#9a9ea2', '#6b6f74')])
    yr = 72.0; cover(m, Wb - 6, Hb - 6, yr - 58.8, zs, 14)
    a = 14 * 17.5 / 2 + 0.8; shell(m, Wb, Hb, -Db, 0, 1.5, [rect(-a, z - 23, a, z + 23) for z in zs], (58.8 - yr, 1.2, Wb - 6, Hb - 6), (344, H, 11, (289.8, H - 74)))
    meta = {'mount': 'flush', 'mod': 12 * rows, 'rows': rows, 'per': 12, 'cap': 14, 'pitch': 125, 'W': Wb, 'H': Hb, 'D': Db + 11, 'back': Db, 'rail': yr, 'z': zs, 'frame': [344, H, 11],
            'niche': {'brick': [330, H - 39, 91], 'gkl': [310, {349: 285, 474: 420, 624: 570, 749: 695}[H], 91]}, 'door': {'w': dw * 2, 'h': dh * 2, 'x': -dw, 'y': -9.6}}
    return m, meta


def media(rows, H):
    """Щит слаботочный (образец Resi9 KV мультимедийный): тот же короб и рамка, в двери прорези и радиопрозрачное окно, внутри один ряд 12 + 2 и перфорированные платы 246 × 124 (каталог с. 55)."""
    m, meta = flush(1, H); m.sc = m.sc[:2] + m.sc[3:]; m.B.pop(('cover', '#eff0ec'), None); m.B.pop(('cover', '#d9dad5'), None)
    Hb = H - 59.0; z0 = -Hb / 2 + 80; y = 72.0; dh = (H - 81) / 2
    n = 2 if rows == 3 else 3
    for i in range(n):
        z = Hb / 2 - 75 - 62 - 128 * i
        m.panel('box', '#dfe2e4', (0, 78, 0), X, Z, rect(-123, z - 62, 123, z + 62)); 
        for k in range(5): m.flat('box', '#8f959b', -112, 112, -77.9, z - 50 + 25 * k - 3, z - 50 + 25 * k + 3)
    for s in (-1, 1):
        for k in range(9): m.flat('door', '#8f959b', -88 + 22 * k - 1.6, -88 + 22 * k + 1.6, 11.06, s * (dh - 30) - 14, s * (dh - 30) + 14)
    m.flat('door', '#e2e3df', -50, 50, 11.06, -dh * 0.55, dh * 0.55)
    meta.update({'mount': 'media', 'mod': 12 * rows, 'rows': 1, 'z': [z0], 'plates': n})
    return m, meta


def surface(W, H, Dp, rows, per, pitch, low, rail, split=90, kind='surface', door=True):
    """Накладной пластиковый щит (образец Resi9 MP / PrismaSeT XS): основание с наклонёнными к лицу краями, крышка с окнами рядов, дверь на верхней части, глухой низ высотой split.
    low — ось нижней рейки от низа, rail — вылет рейки от стены."""
    m = Model(); r = 10.0; zs = [-H / 2 + low + pitch * i for i in range(rows)][::-1]; T = '#e8e9e5'; col = '#f3f3ef'
    ip = kind == 'ip65'; f = Dp - (12 if ip else 6 if door else 0)      # плоскость двери: корпус глубже на толщину двери
    O = rrect(W, H, r, 2); I = rrect(W - 8, H - 8, r - 3, 2); W3 = lambda L, y: [(x, y, z) for x, z in L]
    loft(m, 'box', T, W3(O, 0), W3(O, -(f - 14))); loft(m, 'box', col, W3(O, -(f - 14)), W3(I, -f))
    m.panel('box', T, (0, -1.5, 0), X, Z, rect(-W / 2 + 2, -H / 2 + 2, W / 2 - 2, H / 2 - 2))
    # лицевая панель: плоскость двери, окна рядов; в неё утоплены аппараты (шейка на 60 от рейки)
    a = per * 17.5 / 2 + 0.8; g = min(4, W / 2 - 4.6 - a); yc = rail + 59.0
    m.panel('cover', col, (0, -f, 0), X, Z, I, [(rect(-a - g, z - 27, a + g, z + 27), max(0.5, f - yc), '#dfe0dc', None) for z in zs])
    for z in zs: m.panel('cover', '#eff0ec', (0, -min(yc, f - 0.5), 0), X, Z, rect(-a - g, z - 27, a + g, z + 27), [(rect(-a, z - 23, a, z + 23), 8, '#d9dad5', None)])
    # дверь (белая глухая; у IP65 — дымчатая)
    zt, zb = H / 2 - 5, -H / 2 + split; x = W / 2 - 5; dc = '#7d8a94' if ip else col
    th = 11.5 if ip else 5.5
    if zb > -H / 2 + 6 and not ip and door: m.flat('cover', '#c9cac5', -x, x, f + 0.06, zb - 1.4, zb - 0.4)
    if not door:
        meta = {'mount': kind, 'mod': rows * per, 'rows': rows, 'per': per, 'cap': per, 'pitch': pitch, 'W': W, 'H': H, 'D': Dp, 'back': 0, 'rail': -rail, 'z': zs}
        shell(m, W, H, 0, f - 2, 2, [rect(-a, z - 23, a, z + 23) for z in zs], (f, 2, W, H)); return m, meta
    m.ext('door', dc, [(f + 0.4, zb), (f + th - 2, zb), (f + th, zb + 3), (f + th, zt - 3), (f + th - 2, zt), (f + 0.4, zt)], -x, x)
    zg = (zt + zb) / 2
    if ip: m.box('door', '#c9ccce', x - 20, x - 6, f + th, f + th + 4, zg - 20, zg + 20)
    else:
        for k in (-1, 0, 1): m.flat('door', PIT, x - 34, x - 8, f + th + 0.06, zg + 3.4 * k - 0.8, zg + 3.4 * k + 0.8)
    shell(m, W, H, 0, f - 2, 2, [rect(-a, z - 23, a, z + 23) for z in zs], (f, 2, W, H))
    meta = {'mount': kind, 'mod': rows * per, 'rows': rows, 'per': per, 'cap': per, 'pitch': pitch, 'W': W, 'H': H, 'D': Dp, 'back': 0, 'rail': -rail, 'z': zs, 'door': {'w': 2 * x, 'h': zt - zb, 'x': -x, 'y': -(f + 0.4)}}
    return m, meta


def media_mp(rows, H, Hb):
    """Слаботочный щит, пластик (образец Resi9 MP мультимедийный): рамка 294 × H, короб 270 × Hb × 80, внутри перфорированная плата 217 × (255 | 350), одна рейка у трёхрядного."""
    m, meta = flush_mp(294, H, 270, Hb, 80, 1, 12, 125, H - 101.5 if rows == 3 else 101.5); z0 = meta['z'][0]
    for k in [k for k in m.B if k[0] == 'cover']: m.B.pop(k)
    m.flat('frame', '#c9cac5', -142, 142, 12.06, -H / 2 + 93.6, -H / 2 + 94.6)
    O = rrect(288, H - 6, 6, 2); hp = 250 if rows == 2 else 246; zt = Hb / 2 - 14 if rows == 2 else z0 - 45; zb = -Hb / 2 + 82
    ring(m, 'frame', '#f3f3ef', O, -12, [(120, zb - 12), (120, Hb / 2 - 6), (-120, Hb / 2 - 6), (-120, zb - 12)], -12); m.sc = m.sc[:1]
    m.panel('box', '#dfe2e4', (0, 60, 0), X, Z, rect(-108.5, zb, 108.5, zt))
    for k in range(8): z = zb + 14 + (zt - zb - 28) * k / 7; m.flat('box', '#8f959b', -100, 100, -59.9, z - 3, z + 3)
    meta.update({'mount': 'mediap', 'mod': 12 * rows, 'rows': 1, 'plates': 1}); return m, meta


def flush_mp(W, H, Wb, Hb, Db, rows, per, pitch, low, niche=None, dk=18.0):
    """Встраиваемый пластиковый щит (образец Resi9 MP встр. / PrismaSeT XS): рамка W × H, короб Wb × Hb × Db в стене, дверь на рамке."""
    m = Model(); zs = [-H / 2 + low + pitch * i for i in range(rows)][::-1]; T, col = '#e6e7e3', '#f3f3ef'; rail = Db - 14.0; f = dk - 6
    W3 = lambda L, y: [(x, y, z) for x, z in L]; A = rect(-Wb / 2, -Hb / 2, Wb / 2, Hb / 2); B = rect(-Wb / 2 + 8, -Hb / 2 + 8, Wb / 2 - 8, Hb / 2 - 8)
    loft(m, 'box', T, W3(B, Db), W3(A, 0)); m.panel('box', T, (0, Db, 0), X, Z, B)
    O = rrect(W, H, 8, 2); I = rrect(W - 6, H - 6, 6, 2)
    loft(m, 'frame', col, W3(O, 0), W3(O, -f + 4)); loft(m, 'frame', col, W3(O, -f + 4), W3(I, -f))
    a = per * 17.5 / 2 + 0.8; yc = rail - 59.0
    m.panel('cover', col, (0, -f, 0), X, Z, I, [(rect(-a - 4, z - 27, a + 4, z + 27), f + yc, '#dfe0dc', None) for z in zs])
    for z in zs: m.panel('cover', '#eff0ec', (0, yc, 0), X, Z, rect(-a - 4, z - 27, a + 4, z + 27), [(rect(-a, z - 23, a, z + 23), 6, '#d9dad5', None)])
    x, zt, zb = W / 2 - 5, H / 2 - 5, -H / 2 + 95; m.flat('cover', '#c9cac5', -x, x, f + 0.06, zb - 1.4, zb - 0.4)
    m.ext('door', col, [(f + 0.4, zb), (dk - 2, zb), (dk, zb + 3), (dk, zt - 3), (dk - 2, zt), (f + 0.4, zt)], -x, x); zg = (zt + zb) / 2
    for k in (-1, 0, 1): m.flat('door', PIT, x - 34, x - 8, dk + 0.06, zg + 3.4 * k - 0.8, zg + 3.4 * k + 0.8)
    shell(m, Wb, Hb, -Db, 0, 2, [rect(-a, z - 23, a, z + 23) for z in zs], (f, 2, W - 6, H - 6))
    n = niche or [Wb + 6, Hb + 6]
    return m, {'mount': 'flush', 'mod': rows * per, 'rows': rows, 'per': per, 'cap': per, 'pitch': pitch, 'W': Wb, 'H': Hb, 'D': Db + dk, 'back': Db, 'rail': rail, 'z': zs, 'frame': [W, H, dk],
               'niche': {'brick': n + [round(Db + 1)], 'gkl': n + [round(Db + 1)], **({} if niche else {'est': 1})}, 'door': {'w': 2 * x, 'h': zt - zb, 'x': -x, 'y': -(f + 0.4)}}


def mods(n): return '%d модул%s' % (n, 'ь' if n % 10 == 1 and n % 100 != 11 else 'я' if n % 10 in (2, 3, 4) and n % 100 not in (12, 13, 14) else 'ей')


# Вводы кабелей сверху и снизу (стороны одинаковы), em5. Координаты: x от середины, y от плоскости стены (к лицу −, как в корпусе). t: 'ko' — выбивка (d — проём, dc — наибольший кабель по
# сальнику, multi — в проём входит несколько кабелей), 'slot' — прорезь с мембраной (место любое, шаг pitch), 'free' — пластина под сверление (dMax). est — допущение.
# Кабель по сальнику: каталог Kaedra / Pragma 2013, «Выбивные отверстия»: M16 4–8, M20 6–12, M25 12–18, M32 18–25, M50 30–38.
GLAND = {16: 8, 20: 12, 25: 18, 32: 25, 50: 38}
def ko_ip(L):
    P = sorted((x * s, y, d) for d, x, y in L for s in ((-1, 1) if x else (1,)))
    return [{'id': 'm%d_%d_%d' % (d, x, y), 't': 'ko', 'x': x, 'y': -y, 'd': d, 'dc': GLAND[d]} for x, y, d in P]
ENT12 = ko_ip([(16, 119, 72), (16, 37, 44), (16, 37, 72), (20, 17, 27), (20, 64, 60), (20, 92, 72), (25, 64, 27), (32, 106, 32), (32, 0, 60)])      # DB123192
ENT18 = ko_ip([(20, 81, 27), (20, 47, 70), (20, 81, 70), (20, 118, 70), (20, 169, 70), (25, 47, 27), (25, 118, 27), (32, 160, 32), (50, 0, 45)])      # DB123196 (M50: y — промер)
def ent_mp(n, back):
    """U-образные выломы, открытые к задней стенке: шаг 44, проём 40 (дно 43 от задней плоскости) и 32 (35) через один; 5 в коробе 270, 7 в коробе 378."""
    big = lambda i: (i % 2 == 0) == (n == 5)
    return [{'id': 'u%d' % (i + 1), 't': 'ko', 'x': 44 * i - 22 * (n - 1), 'y': back - (23 if big(i) else 19), 'd': 40 if big(i) else 32, 'dc': 38 if big(i) else 30, 'multi': 1} for i in range(n)]
def ent_box(ident, m):
    """Вводы корпуса и выбивки задней стенки (только вид)."""
    W, k = m['W'], ident.split('-')[1]
    if k == 'ip65': return {'ent': ENT12 if W == 340 else ENT18}
    if ident in ('es-v-12', 'es-v-24', 'es-v-36', 'es-v-48') or k == 's':      # DXF R9H10936: прорезь 224 × 28,4 с 22 зубьями; сзади по 6 Ø28,5 в 62 мм от края
        z = m['H'] / 2 - 62
        return {'ent': [{'id': 's', 't': 'slot', 'x': [-112, 112], 'y': [45.4, 73.8], 'pitch': 10}], 'entBack': [[x, s * z, 28.5] for s in (1, -1) for x in (-88.5, -58, -27.5, 27.5, 58, 88.5)]}
    if k == 'sp' or ident in ('es-v-18', 'es-v-54'): return {'ent': ent_mp(5 if W == 270 else 7, m['back'])}
    if k == 'm': return {'ent': [{'id': 'p', 't': 'free', 'x': [-W / 2 + 9, W / 2 - 9], 'y': [-m['D'] + 22, -10], 'dMax': 20, 'est': 1}]}
    if ident == 'es-v-72': return {'ent': [{'id': 'p', 't': 'free', 'x': [-W / 2 + 30, W / 2 - 30], 'y': [30, 75], 'dMax': 32, 'est': 1}]}
    big = m['D'] > 120      # es-n-48…72: сверлится, труба до Ø60 (NNZ9275201); es-n-4…36: съёмная пластина, ввод в любом месте; границы поля — оценка
    return {'ent': [{'id': 'p', 't': 'free', 'x': [-W / 2 + 14, W / 2 - 14], 'y': [-m['D'] + 35, -10], 'dMax': 60 if big else 32, **({'est': 1} if big else {})}]}


BOX = {}
for _r, _h in ((1, 349), (2, 474), (3, 624), (4, 749)):
    BOX['es-v-%d' % (12 * _r)] = ('Щит встраиваемый, ' + mods(12 * _r), (lambda r=_r, h=_h: flush(r, h)), 'Образец Resi9 KV: каталог MKP-CAT-RESI9 с. 52–55, ниши — NVE4246901 с. 8, форма — DXF R9H10936')
    if _r > 2: BOX['es-s-%d' % (12 * _r)] = ('Щит слаботочный, %d ряда' % _r, (lambda r=_r, h=_h: media(r, h)), 'Образец Resi9 KV мультимедийный (R9H10977 / R9H10978): каталог MKP-CAT-RESI9 с. 52–55; прорези и окно двери — промер рисунка')
MP = 'Образец Resi9 MP: чертёж DB438901 / DB438902, каталог SE1115DK с. 26–28; скругления и ручка — фото, оценка'
for _n, _w in ((4, 124), (6, 160)): BOX['es-n-%d' % _n] = ('Щит накладной, ' + mods(_n), (lambda n=_n, w=_w: surface(w, 198, 95, 1, n, 125, 101.5, 17, 62)), MP)
for _n, _w in ((8, 196), (12, 268), (18, 376)): BOX['es-n-%d' % _n] = ('Щит накладной, ' + mods(_n), (lambda n=_n, w=_w: surface(w, 228, 101.5, 1, n, 125, 126.5, 23)), MP)
BOX['es-n-24'] = ('Щит накладной, 24 модуля', lambda: surface(268, 353, 102, 2, 12, 125, 126.5, 23), MP)
BOX['es-n-36'] = ('Щит накладной, 36 модулей', lambda: surface(267, 478, 102, 3, 12, 125, 126.5, 23), MP)
XS = 'Образец PrismaSeT XS: инструкции JYT1159101, NNZ9275201 (размеры, шаг реек 150); вылет рейки и скругления — оценка'
for _n, _r, _p, _w, _h in ((48, 4, 13, 336, 750), (54, 3, 18, 426, 600), (72, 4, 18, 426, 750)):
    def _f(r=_r, p=_p, w=_w, h=_h, n=_n):
        m, t = surface(w, h, 139, r, p, 150, (h - 150 * (r - 1)) / 2, 58, 6); t['mod'] = n; t['per'] = n // r; return m, t
    BOX['es-n-%d' % _n] = ('Щит накладной, ' + mods(_n), _f, XS)
BOX['es-v-18'] = ('Щит встраиваемый, 18 модулей', lambda: flush_mp(402, 252, 378, 228, 80, 1, 18, 125, 138.5), MP + '; нишу изготовитель не дал — короб + 6 мм (оценка)')
BOX['es-v-54'] = ('Щит встраиваемый, 54 модуля', lambda: flush_mp(402, 563.5, 378, 540, 86, 3, 18, 150, 131.75), MP + '; нишу изготовитель не дал — короб + 6 мм (оценка)')
BOX['es-v-72'] = ('Щит встраиваемый, 72 модуля', lambda: flush_mp(486, 810, 456, 780, 86.5, 4, 18, 150, 180, [481, 785], 49), XS)
for _n, _r, _p, _w, _h, _q in ((12, 1, 12, 340, 280, 150), (18, 1, 18, 448, 280, 150), (24, 2, 12, 340, 460, 150), (36, 2, 18, 448, 460, 150), (54, 3, 18, 448, 610, 150), (72, 4, 18, 448, 842, 180)):
    BOX['es-ip65-%d' % _n] = ('Щит влагозащищённый IP65, ' + mods(_n), (lambda r=_r, p=_p, w=_w, h=_h, q=_q: surface(w, h, 160, r, p, q, (h - q * (r - 1)) / 2, 78, 14, 'ip65')), 'Образец Kaedra: каталог MKP-CAT-RESI9 с. 72, SE1115DK с. 73 (Ш × В × Г); шаг реек и вылет — оценка')
for _r, _h, _hb in ((2, 377, 353), (3, 502, 478)): BOX['es-sp-%d' % (12 * _r)] = ('Щит слаботочный, пластик, %d ряда' % _r, (lambda r=_r, h=_h, b=_hb: media_mp(r, h, b)), 'Каталог SE1115DK с. 29 (MIP212FU / 312FU): рамка 294, короб 270 × 80, плата 217; нишу изготовитель не дал — короб + 6 мм (оценка)')
for _n, _w, _h, _d, _q in ((2, 51, 130, 60, 7.5), (4, 88, 130, 60, 7.5), (6, 140, 165, 72, 12), (8, 198, 200, 72, 12)):
    BOX['es-m-%d' % _n] = ('Щит малый накладной, ' + mods(_n), (lambda n=_n, w=_w, h=_h, d=_d, q=_q: surface(w, h, d, 1, n, 125, h / 2, q, 8, 'micro', False)), 'Каталог пластиковых щитов 2013 с. 4 (10205–10208): Ш × В × Г; вылет рейки — оценка')


if __name__ == '__main__':
    A = sys.argv[1:]; opt = lambda k: A[A.index(k) + 1] if k in A else None
    base = opt('--out') or ROOT + '/models/src/electrical'; only = (opt('--only') or '').split(',') if opt('--only') else None; bad = 0
    for ident, (name, mod, poles, fn, src) in DIN.items():
        if only and ident not in only: continue
        m, w, meta, ports = detailed(ident, fn); d = '%s/din/%s' % (base, ident)
        m.write(d, {'id': ident, 'type': 'din', 'name': name, 'src': src, 'glass': {LID: 0.35}, 'ports': ports, 'meta': {'mod': mod, 'poles': poles, 'w': w, 'z': [min(q[2] for t in m.B.values() for a in t for q in a if q[1] < -8), max(q[2] for t in m.B.values() for a in t for q in a if q[1] < -8)], 'rail': {'z': 0, 'y': 0, 'w': 35, 'h': 5.5}, **({'fixed': True} if w < mod * 17.5 - 2 else {}), **meta}})      # fixed — уже своего места, не растягивается
        c = {s: m.count(s) + m.count(s + '-lev') + m.count(s + '-on') for s in ('near', 'lite', 'mid', 'far')}; ok = c['near'] <= min(6000, 1500 * max(1, mod)) and c['lite'] <= 350 * max(1, mod) and c['mid'] <= 40; bad += not ok
        print('%-12s %-26s %5d (%3d на модуль)  lite %d  mid %d  far %d %s' % (ident, name, c['near'], c['near'] / mod, c['lite'], c['mid'], c['far'], '' if ok else '  !!! предел'))
        if '--sc' in A: m.solid(d)
    if not only or 'em-gr-1p' in only:
        m, w, meta, ports = comb1(); d = base + '/din/em-gr-1p'
        m.write(d, {'id': 'em-gr-1p', 'type': 'din', 'name': 'Шина-гребёнка 1P, штырь', 'src': 'Каталоги изготовителей: сечение и размеры PIN 1P 63 А (база знаний, «Шина-гребёнка 1P»)', 'ports': ports, 'meta': {'w': w, **meta}})
        print('em-gr-1p', {k: m.count(k) for k in ('bar', 'pin', 'cap')})
        if '--sc' in A: m.solid(d)
    for ident, (name, fn, src) in BOX.items():
        if only and ident not in only: continue
        m, meta = fn(); meta.update(ent_box(ident, meta)); d = '%s/panelbox/%s' % (base, ident); c = {s: m.count(s) for s, _ in m.B}; t = sum(c.values()); bad += t > 1500
        m.write(d, {'id': ident, 'type': 'panelbox', 'name': name, 'src': src, 'meta': meta, 'glass': {'#7d8a94': 0.45}, 'tags': {'box': 'Корпус щита', 'frame': 'Рамка щита', 'door': 'Дверца щита', 'cover': 'Лицевая панель (фальшпанель)'}})
        print('%-12s %-34s %5d %s' % (ident, name, t, c))
        if '--sc' in A and m.sc: m.solid(d)
    sys.exit(1 if bad else 0)
