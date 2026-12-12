#!/usr/bin/env python3
"""Наконечники проводов щита (Контур): каждое тело — сечение/контур по промеру чертежа, операция по сечению.
Запуск:  python3 -I models/src/electrical/lug/build_lugs.py [ferrule|ring|fork]   (нужен пакет solidcraft; промежуточные OBJ — /home/claude/sc/lg2)
Два выхода из одних и тех же контуров (класс Path):
  1) SolidCraft: эскиз + revolve / extrude / chamfer → source.sc и model.step (модель для владельца и перестройки);
  2) сетка для Контура: тела вращения — ровно N сегментов по окружности (24 втулочные, 32 манжеты), пластина — контур с дугами
     (окружность B >= 48, отверстие A / дно прорези D >= 32 сегментов), выдавленный на S с фаской 0,15 мм; без прореживания.
     Адаптивная сетка export_obj SolidCraft даёт на плоской детали от 1700 треугольников и «плывущие» окружности — для библиотеки не годится.
Таблицы (A, B, D, L, l, d1, P, S ...) — table.json (его пишет tools/gen-lugs.js из таблицы вверху скрипта; источники — база знаний
«10 Производители/Наконечники — KYK и втулочные.md»). Что снято с чертежей и фото, помечено «промер чертежа» / «фото, оценка».

KYK кольцевой (чертёж KYK, scratchpad/lg2/review/ref-kyk-drawing-crop3x.png; промер при увеличении 4x, единица — l):
  манжета от входа провода: широкая часть Ø D 0,40 l, конусный уступ 0,11 l, узкая часть 0,49 l, Ø узкой = 0,81 D (промер чертежа);
  стенка манжеты 0,06 D (штриховая линия чертежа); барабан внутри — стенка 0,3 мм (допущение), не доходит до входа на 0,21 l (штрих чертежа);
  рот у шейки слегка косой (срез 7 градусов, фото, оценка); шейка: ширина у торца манжеты 0,40 D (промер чертежа), две вогнутые дуги,
  касательные к кольцу B (радиус дуги — из L таблицы); толщина листа 0,8 мм — допущение (в таблице нет); кромки листа — фаска 0,15 мм.
НВИ / НВИ(н) вилочный (КВТ, ТУ 3424-001-59861269-2004, scratchpad/lg2/src): D, B, L, P, d1, S — из таблицы КВТ; по чертежу КВТ:
  наружный контур листа — окружность Ø B вокруг центра дна прорези, прямые кромки шейки идут от барабана (наружный Ø d1 + 2 S) касательно
  к ней; прорезь шириной D от центра до торца, дно — полуокружность D/2; концы рогов — по окружности B, углы скруглены (радиус min(S, 0,4 (B - D)/2));
  рога не раскрыты; барабан со стенкой S; манжета НВИ — раструб «Easy Entry» (талия), НВИ(н) — цельная нейлоновая ступенчатая (доли чертежа — NVI / NYL).
Втулочный DIN 46228-4: профиль манжеты по фото 2/3 владельца — конус 40 % длины манжеты у гильзы, дальше цилиндр; полая манжета с открытым входом.
Оси Контура (мм): кольцевой/вилочный — центр кольца / дна прорези в начале, хвост и провод вдоль +Z, ширина вдоль X, лист по Y симметрично;
  втулочный — торец гильзы в начале, провод вдоль +Z. Изделия разложены вдоль X с шагом PITCH (смещения — в items.json).
"""
import json, math, os, sys
import solidcraft as sc

HERE = os.path.dirname(os.path.abspath(__file__))
SC_DIR = '/home/claude/sc/lg2'
TAB = json.load(open(os.path.join(HERE, 'table.json'), encoding='utf-8'))
FERRULES = [(f['mm2'], f['col'], f['l1'], f['l2'], f['d1'], f['d2'], f['s1']) for f in TAB['ferrules']]
HEX, METAL, PLATE = TAB['hex'], TAB['metal'], TAB['plate']
RING_T = TAB['ringT']   # допущение 0,8 мм: в таблице KYK толщины нет
EDGE = 0.15             # фаска кромок листа, мм

# доли чертежа KYK (единица — l, от входа провода): широкая часть, конус, узкая; узкая Ø / D; стенка / D
KYK_WIDE, KYK_CONE, KYK_NARROW, KYK_NARROW_D, KYK_WALL = 0.40, 0.11, 0.49, 0.81, 0.06
KYK_NECK = 0.40          # ширина шейки у торца манжеты / D (промер чертежа)
BARREL_T = 0.3           # стенка барабана KYK, мм (допущение)
BARREL_STOP = 0.21       # барабан не доходит до входа, доли l (штрих чертежа)
MOUTH_TILT = 7           # срез рта у шейки, градусов (фото, оценка)
# доли чертежа КВТ НВИ (единица — P, от торца манжеты у шейки): барабан / узкая часть, талия, широкая часть; радиусы — доли наружного радиуса узкой части Rn
NVI = dict(narrow=0.465, waist=0.548, wide=0.688, r_narrow_in=0.68, r_waist=0.82, r_waist_in=0.42, r_wide=1.11, r_wide_in=0.82)
NYL = dict(narrow=0.453, cone=0.53, r_narrow_in=0.706, r_wide=1.13, r_wide_in=0.865)
FERRULE_CONE = 0.40      # конус манжеты втулочного, доля длины манжеты (фото 2/3)
SEG_FERRULE, SEG_COLLAR = 24, 24       # сегментов по окружности тел вращения
PROFILE_SEG = 4
SEG_BIG, SEG_HOLE = 48, 32             # сегментов по окружности B и по отверстию / дну прорези


def rd(x):
    return round(x, 9)


def f2(p):
    return [rd(p[0]), rd(p[1])]


# ---------------------------------------------------------------- контур: эскиз SolidCraft + дискретизация для сетки
class Path:
    """Набор отрезков и дуг (2D). emit() — в эскиз SolidCraft; pts(n) — замкнутая ломаная для сетки (n сегментов на полную окружность)."""

    def __init__(self):
        self.segs = []   # ('L', a, b) | ('A', c, r, a0, a1)   a1 > a0 — против часовой

    def line(self, a, b):
        if math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-9:
            self.segs.append(('L', tuple(a), tuple(b)))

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

    def arc3(self, a, b, m):
        """Дуга через три точки (скругления профиля)."""
        ax, ay, bx, by, mx, my = a[0], a[1], b[0], b[1], m[0], m[1]
        d = 2 * (ax * (by - my) + bx * (my - ay) + mx * (ay - by))
        ux = ((ax * ax + ay * ay) * (by - my) + (bx * bx + by * by) * (my - ay) + (mx * mx + my * my) * (ay - by)) / d
        uy = ((ax * ax + ay * ay) * (mx - bx) + (bx * bx + by * by) * (ax - mx) + (mx * mx + my * my) * (bx - ax)) / d
        ccw = (mx - ax) * (by - my) - (my - ay) * (bx - mx) > 0
        self.arc_c((ux, uy), a, b, ccw)

    def circle(self, c, r):
        self.segs.append(('C', tuple(c), r))

    @staticmethod
    def _ends(s):
        if s[0] == 'L':
            return s[1], s[2]
        c, r, a0, a1 = s[1], s[2], s[3], s[4]
        return (c[0] + r * math.cos(a0), c[1] + r * math.sin(a0)), (c[0] + r * math.cos(a1), c[1] + r * math.sin(a1))

    def emit(self, d):
        for s in self.segs:
            if s[0] == 'L':
                d.cmd.sketch.line(points=[f2(s[1]), f2(s[2])])
            elif s[0] == 'C':
                d.cmd.sketch.circle.center(center=f2(s[1]), diameter=rd(2 * s[2]))
            else:
                a, b = self._ends(s)
                d.cmd.sketch.arc.center_point(center=f2(s[1]), start=f2(a), end=f2(b), clockwise=s[4] < s[3])

    def pts(self, n, open=False):
        """Замкнутая ломаная (без повтора первой точки); дуга — по шагу 2 pi / n, не менее одного звена."""
        if self.segs and self.segs[0][0] == 'C':
            c, r = self.segs[0][1], self.segs[0][2]
            return [(c[0] + r * math.cos(2 * math.pi * k / n), c[1] + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        rest = list(self.segs)
        cur = rest.pop(0)
        chain = [(cur, False)]
        end = self._ends(cur)[1]
        while rest:
            for i, s in enumerate(rest):
                a, b = self._ends(s)
                if math.hypot(a[0] - end[0], a[1] - end[1]) < 1e-6:
                    chain.append((s, False)), rest.pop(i)
                    end = b
                    break
                if math.hypot(b[0] - end[0], b[1] - end[1]) < 1e-6:
                    chain.append((s, True)), rest.pop(i)
                    end = a
                    break
            else:
                raise ValueError('контур не замкнут: ' + str(end))
        out = []
        for s, rev in chain:
            if s[0] == 'L':
                out.append(s[2] if rev else s[1])
            else:
                c, r, a0, a1 = s[1], s[2], s[3], s[4]
                k = max(1, math.ceil(abs(a1 - a0) / (2 * math.pi / n) - 1e-9))
                for j in range(k):
                    t = (j / k) if not rev else (1 - j / k)
                    a = a0 + (a1 - a0) * t
                    out.append((c[0] + r * math.cos(a), c[1] + r * math.sin(a)))
        if open:
            out.append(end)
        return out


def round_path(pts, close=True):
    """Ломаная с закруглёнными углами: pts — [(x, y, rho)]; rho = 0 — острый угол. Возвращает Path (отрезки и точные дуги)."""
    n = len(pts)
    P = Path()
    cut = []
    for i, (x, y, rho) in enumerate(pts):
        if rho <= 1e-9 or (not close and i in (0, n - 1)):
            cut.append(None)
            continue
        ux, uy = pts[i - 1][0] - x, pts[i - 1][1] - y
        wx, wy = pts[(i + 1) % n][0] - x, pts[(i + 1) % n][1] - y
        lu, lw = math.hypot(ux, uy), math.hypot(wx, wy)
        ux, uy, wx, wy = ux / lu, uy / lu, wx / lw, wy / lw
        psi = math.acos(max(-1, min(1, ux * wx + uy * wy)))   # внутренний угол
        if psi > math.pi - 1e-6:
            cut.append(None)
            continue
        t = rho / math.tan(psi / 2)
        tmax = 0.45 * min(lu, lw)
        if t > tmax:
            rho, t = rho * tmax / t, tmax
        bx, by = ux + wx, uy + wy
        bl = math.hypot(bx, by)
        bx, by = bx / bl, by / bl
        dc = rho / math.sin(psi / 2)
        cx, cy = x + bx * dc, y + by * dc
        cut.append(((x + ux * t, y + uy * t), (x + wx * t, y + wy * t), (cx - bx * rho, cy - by * rho)))
    for i in range(n if close else n - 1):
        j = (i + 1) % n
        a = cut[i][1] if cut[i] else (pts[i][0], pts[i][1])
        b = cut[j][0] if cut[j] else (pts[j][0], pts[j][1])
        P.line(a, b)
        if cut[j]:
            P.arc3(cut[j][0], cut[j][1], cut[j][2])
    return P


# ---------------------------------------------------------------- тела SolidCraft
def sc_revolve(d, path, name, off):
    """Тело вращения вокруг оси Z через (off, 0): path — сечение (r, z)."""
    d.cmd.sketch.create(plane={'origin': [off, 0, 0], 'x_dir': [1, 0, 0], 'y_dir': [0, 0, 1]}, name=name)
    path.emit(d)
    d.cmd.sketch.finish()
    d.cmd.solid.revolve(axis='y', angle=360, body_name=name)


def sc_plate(d, path, name, off, T, edge_pt):
    """Лист: эскиз контура в осях (x -> Z, y -> X), выдавливание симметрично на T, фаска EDGE по цепочке кромки через точку edge_pt = (sx, sy) контура."""
    d.cmd.sketch.create(plane={'origin': [off, 0, 0], 'x_dir': [0, 0, 1], 'y_dir': [1, 0, 0]}, name=name + 's')
    path.emit(d)
    d.cmd.sketch.finish()
    d.cmd.solid.extrude(distance=T, direction='symmetric', body_name=name)
    edges = []
    for sx, sy in edge_pt:
        for y in (T / 2, -T / 2):
            edges.append([rd(off + sy), rd(y), rd(sx)])
    d.cmd.solid.chamfer(edges=edges, distance=EDGE)


# ---------------------------------------------------------------- сетки
def area2(P):
    return 0.5 * sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P)))


class Mesh:
    """Тела: имя -> (вершины, треугольники). Нормаль грани задаётся ожидаемым направлением наружу (обмотка выбирается по нему)."""

    def __init__(self):
        self.bodies = {}

    def add(self, name):
        self.bodies[name] = ([], [])
        return self.bodies[name]

    @staticmethod
    def tri(B, a, b, c, nexp):
        V, T = B
        A, Bq, C = V[a], V[b], V[c]
        u = (Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2])
        v = (C[0] - A[0], C[1] - A[1], C[2] - A[2])
        n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
        if n[0] * nexp[0] + n[1] * nexp[1] + n[2] * nexp[2] < 0:
            b, c = c, b
        T.append((a, b, c))

    def write(self, path):
        out, voff = ['# Kontur lug meshes (build_lugs.py): fixed segments, no decimation'], 0
        for name, (V, T) in self.bodies.items():
            out.append('o ' + name)
            out += ['v %.5f %.5f %.5f' % v for v in V]
            out += ['f %d %d %d' % (a + 1 + voff, b + 1 + voff, c + 1 + voff) for a, b, c in T]
            voff += len(V)
        open(path, 'w').write('\n'.join(out) + '\n')


def mesh_revolve(M, name, path, off, N, mouth=None, open_pts=None):
    """Тело вращения: сечение path (r, z) ровно на N сегментов по окружности. mouth = (zs, m, Rn): вершины на z = zs сдвигаются на косой срез z = zs + m (y + Rn)."""
    if open_pts:   # открытая ломаная (видимая сторона): нормаль вправо по ходу
        P, sgn = open_pts, 1
    else:
        P = path.pts(PROFILE_SEG)   # скругления профиля — звенья по 90 градусов
        sgn = 1 if area2(P) > 0 else -1
    B = M.add(name)
    V = B[0]
    for (r, z) in P:
        for k in range(N):
            t = 2 * math.pi * k / N
            x, y = off + r * math.cos(t), r * math.sin(t)
            zz = z + (mouth[1] * (y + mouth[2]) if mouth and abs(z - mouth[0]) < 1e-9 else 0)
            V.append((x, y, zz))
    n = len(P)
    for i in range(n - 1 if open_pts else n):
        j = (i + 1) % n
        dr, dz = P[j][0] - P[i][0], P[j][1] - P[i][1]
        nr, nz = (dz * sgn, -dr * sgn)
        for k in range(N):
            k2 = (k + 1) % N
            tm = 2 * math.pi * (k + 0.5) / N
            nexp = (nr * math.cos(tm), nr * math.sin(tm), nz)
            a, b, c, d = i * N + k, j * N + k, j * N + k2, i * N + k2
            Mesh.tri(B, a, b, c, nexp)
            Mesh.tri(B, a, c, d, nexp)


def offset_loop(L, c):
    """Смещение замкнутой ломаной влево по ходу на c (материал слева): угловые вершины — по биссектрисе."""
    n = len(L)
    out = []
    for i in range(n):
        p0, p1, p2 = L[i - 1], L[i], L[(i + 1) % n]
        e1 = (p1[0] - p0[0], p1[1] - p0[1])
        e2 = (p2[0] - p1[0], p2[1] - p1[1])
        l1, l2 = math.hypot(*e1), math.hypot(*e2)
        n1 = (-e1[1] / l1, e1[0] / l1)
        n2 = (-e2[1] / l2, e2[0] / l2)
        k = 1 + n1[0] * n2[0] + n1[1] * n2[1]
        out.append((p1[0] + c * (n1[0] + n2[0]) / k, p1[1] + c * (n1[1] + n2[1]) / k))
    return out


def in_tri(p, a, b, c):
    def cr(o, u, v):
        return (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0])
    d1, d2, d3 = cr(a, b, p), cr(b, c, p), cr(c, a, p)
    return d1 > 1e-9 and d2 > 1e-9 and d3 > 1e-9


def seg_cross(a, b, c, d):
    def cr(o, u, v):
        return (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0])
    d1, d2, d3, d4 = cr(a, b, c), cr(a, b, d), cr(c, d, a), cr(c, d, b)
    return d1 * d2 < -1e-12 and d3 * d4 < -1e-12


def triangulate(outer, holes):
    """Ушная триангуляция многоугольника с отверстиями (внешний — против часовой, отверстия — по часовой). Возвращает (точки, треугольники по индексам точек)."""
    pts = list(outer)
    ring = list(range(len(outer)))
    loops = [list(range(len(pts) + sum(len(h) for h in holes[:i]), len(pts) + sum(len(h) for h in holes[:i + 1]))) for i, h in enumerate(holes)]
    for h in holes:
        pts += list(h)
    for hl in sorted(loops, key=lambda l: -max(pts[i][0] for i in l)):
        hv = max(hl, key=lambda i: pts[i][0])
        allr = [ring] + [x for x in loops if x is not hl]

        def visible(o):
            for R in allr + [hl]:
                for i in range(len(R)):
                    a, b = R[i], R[(i + 1) % len(R)]
                    if o in (a, b) or hv in (a, b):
                        continue
                    if seg_cross(pts[hv], pts[o], pts[a], pts[b]):
                        return False
            return True
        cand = sorted(ring, key=lambda o: math.hypot(pts[o][0] - pts[hv][0], pts[o][1] - pts[hv][1]))
        o = next(o for o in cand if visible(o))
        pos = ring.index(o)
        s = hl.index(hv)
        hseq = hl[s:] + hl[:s]
        ring = ring[:pos + 1] + hseq + [hv, o] + ring[pos + 1:]
    tris = []
    R = ring[:]
    guard = 0
    while len(R) > 3 and guard < 100000:
        guard += 1
        n = len(R)
        ear = None
        for i in range(n):
            a, b, c = R[i - 1], R[i], R[(i + 1) % n]
            A, Bp, C = pts[a], pts[b], pts[c]
            if (Bp[0] - A[0]) * (C[1] - A[1]) - (Bp[1] - A[1]) * (C[0] - A[0]) <= 1e-12:
                continue
            if any(q not in (a, b, c) and in_tri(pts[q], A, Bp, C) for q in R):
                continue
            ear = i
            break
        if ear is None:
            ear = 0
        a, b, c = R[ear - 1], R[ear], R[(ear + 1) % n]
        tris.append((a, b, c))
        R.pop(ear)
    if len(R) == 3:
        tris.append(tuple(R))
    return pts, tris


def mesh_plate(M, name, outer, holes, S, off):
    """Лист: outer / holes — контуры в осях эскиза (x -> Z, y -> X); толщина S симметрично по Y. Грани — ушная триангуляция полного контура,
    боковая стенка — одна полоса. Фаска 0,15 мм есть в теле SolidCraft (STEP), в сетке библиотеки её нет: на треугольники не тратимся."""
    W = lambda P: [(off + p[1], p[0]) for p in P]   # (X, Z)
    O = W(outer)
    if area2(O) < 0:
        O.reverse()
    H = []
    for h in holes:
        L = W(h)
        if area2(L) > 0:
            L.reverse()
        H.append(L)
    B = M.add(name)
    V = B[0]
    y1 = S / 2
    for sign in (1, -1):
        pts, tris = triangulate(O, H)
        base = len(V)
        V.extend((p[0], sign * y1, p[1]) for p in pts)
        for a, b, cc in tris:
            Mesh.tri(B, base + a, base + b, base + cc, (0, sign, 0))
    for L in [O] + H:
        n = len(L)
        base = len(V)
        V.extend((p[0], y1, p[1]) for p in L)
        V.extend((p[0], -y1, p[1]) for p in L)
        for i in range(n):
            j = (i + 1) % n
            dx, dz = L[j][0] - L[i][0], L[j][1] - L[i][1]
            ne = (dz, 0, -dx)       # вправо по ходу — наружу от материала
            Mesh.tri(B, base + i, base + j, base + n + j, ne)
            Mesh.tri(B, base + i, base + n + j, base + n + i, ne)
    return B


# ---------------------------------------------------------------- KYK кольцевой
def kyk_geom(r):
    """Размеры KYK-изделия (мм): от таблицы (A, B, D, L, l) и долей чертежа."""
    A, B, D, L, l = r['A'], r['B'], r['D'], r['L'], r['l']
    R = B / 2
    ze = L - R                 # вход провода (конец широкой части), от центра кольца
    zs = ze - l                # рот у шейки (торец узкой части)
    Rw, Rn = D / 2, KYK_NARROW_D * D / 2
    w = KYK_WALL * D
    hw = KYK_NECK * D / 2      # полуширина шейки у торца манжеты
    ne = zs                    # вогнутая дуга шейки: горизонтальна у торца (zs, hw), касается кольца R снаружи
    rc = (ne * ne + hw * hw - R * R) / (2 * (R - hw))
    c1 = (ne, hw + rc)
    tp = (R * c1[0] / (R + rc), R * c1[1] / (R + rc))
    return dict(A=A, B=B, D=D, L=L, l=l, R=R, ze=ze, zs=zs, Rw=Rw, Rn=Rn, w=w, hw=hw, rc=rc, c1=c1, tp=tp,
                ang=math.degrees(math.atan2(tp[1], tp[0])))


def ring_paths(g, xe):
    """Контуры листа KYK: внешний (кольцо B, две вогнутые дуги шейки, торец) и отверстие A."""
    R, c1, tp, hw, zs = g['R'], g['c1'], g['tp'], g['hw'], g['zs']
    m = lambda p: (p[0], -p[1])
    P = Path()
    P.arc_c(c1, tp, (zs, hw))
    P.line((zs, hw), (xe, hw))
    P.line((xe, hw), (xe, -hw))
    P.line((xe, -hw), (zs, -hw))
    P.arc_c(m(c1), (zs, -hw), m(tp))
    P.arc_c((0, 0), tp, m(tp))
    Hh = Path()
    Hh.circle((0, 0), g['A'] / 2)
    return P, Hh


def collar_kyk(g):
    D, l, w = g['D'], g['l'], g['w']
    zs, ze, Rw, Rn = g['zs'], g['ze'], g['Rw'], g['Rn']
    za = zs + KYK_NARROW * l
    zb = za + KYK_CONE * l
    cone = zb - za
    return round_path([
        (Rn - w, zs, 0), (Rn, zs, 0), (Rn, za, 2.0 * cone), (Rw, zb, 2.0 * cone), (Rw, ze, 0.5 * w),
        (Rw - w, ze, 0.5 * w), (Rw - w, zb, 0.6 * cone), (Rn - w, za, 0.6 * cone)])


def ring_item(d, M, r, off):
    g = kyk_geom(r)
    pre = 'r' + r['code']
    l, w = g['l'], g['w']
    zs, ze, Rn, Rw = g['zs'], g['ze'], g['Rn'], g['Rw']
    col = collar_kyk(g)
    sc_revolve(d, col, pre + '_collar', off)
    # косой рот у шейки: срез под MOUTH_TILT, нижняя кромка остаётся на zs (длина l по таблице)
    m = math.tan(math.radians(MOUTH_TILT))
    d.cmd.sketch.create(plane={'origin': [off, 0, 0], 'x_dir': [0, 1, 0], 'y_dir': [0, 0, 1]}, name=pre + 'w')
    d.cmd.sketch.line(points=[[-Rw - 1, rd(zs - 1)], [Rw + 1, rd(zs - 1)], [Rw + 1, rd(zs + m * (Rw + 1 + Rn))],
                              [-Rw - 1, rd(zs + m * (-Rw - 1 + Rn))], [-Rw - 1, rd(zs - 1)]])
    d.cmd.sketch.finish()
    d.cmd.solid.extrude(distance=2 * Rw + 4, direction='symmetric', operation='cut', body_name=pre + '_collar')
    za = zs + KYK_NARROW * l
    cone = KYK_CONE * l
    cm = round_path([(Rn - w, min(zs + 2.0, za), 0), (Rn - w, zs, 0), (Rn, zs, 0), (Rn, za, 2.0 * cone), (Rw, za + cone, 2.0 * cone),
                     (Rw, ze, 0.5 * w), (Rw - w, ze, 0.5 * w), (Rw - w, ze - 2.0, 0)], close=False)
    mesh_revolve(M, pre + '_collar', col, off, SEG_COLLAR, mouth=(zs, m, Rn), open_pts=cm.pts(PROFILE_SEG, open=True))
    zb0 = zs + max(0.6, 2 * Rn * m + 0.2)         # барабан начинается за срезом рта
    ro = Rn - w - 0.02
    zb1 = ze - BARREL_STOP * l
    tube = round_path([(ro - BARREL_T, zb0, 0), (ro, zb0, 0), (ro, zb1, 0), (ro - BARREL_T, zb1, 0)])
    sc_revolve(d, tube, pre + '_tube', off)
    mesh_revolve(M, pre + '_tube', tube, off, SEG_COLLAR, open_pts=[(ro, zb1), (ro - BARREL_T, zb1), (ro - BARREL_T, zb0), (ro, zb0)])
    outer, hole = ring_paths(g, zb0 + 0.1)
    d.cmd.sketch.create(plane={'origin': [off, 0, 0], 'x_dir': [0, 0, 1], 'y_dir': [1, 0, 0]}, name=pre + 's')
    outer.emit(d)
    hole.emit(d)
    d.cmd.sketch.finish()
    d.cmd.solid.extrude(distance=RING_T, direction='symmetric', body_name=pre + '_plate')
    d.cmd.solid.chamfer(edges=[[rd(off), rd(y), rd(-g['R'])] for y in (RING_T / 2, -RING_T / 2)] +
                        [[rd(off), rd(y), rd(-g['A'] / 2)] for y in (RING_T / 2, -RING_T / 2)], distance=EDGE)
    mesh_plate(M, pre + '_plate', outer.pts(SEG_BIG), [hole.pts(SEG_HOLE)], RING_T, off)
    return pre, g


# ---------------------------------------------------------------- вилочный НВИ
def fork_geom(r):
    D, B, L, P, d1, S = r['D'], r['B'], r['L'], r['P'], r['d1'], r['S']
    R, h = B / 2, D / 2
    rho = min(S, 0.4 * (R - h))                    # скругление концов рогов (≈ S, не больше 0,4 ширины рога)
    cx = -math.sqrt((R - rho) ** 2 - (h + rho) ** 2)   # центр скругления по x (отрицательный)
    T = -cx + rho                                  # конец рогов от центра прорези
    ne = L - P - T                                 # от центра прорези до торца манжеты у шейки
    ro = d1 / 2 + S                                # наружный радиус барабана
    return dict(D=D, B=B, L=L, P=P, d1=d1, S=S, R=R, h=h, rho=rho, cx=cx, T=T, ne=ne, ro=ro, reach=ne + P)


def fork_path(g):
    """Контур листа НВИ: окружность B, касательные кромки шейки от барабана, прорезь D с дном D/2, концы рогов по окружности со скруглением rho."""
    R, h, rho, cx, ne, ro = g['R'], g['h'], g['rho'], g['cx'], g['ne'], g['ro']
    dd = math.hypot(ne, ro)
    th = math.atan2(ro, ne) + math.acos(R / dd)       # угол точки касания (верхняя кромка)
    Tu = (R * math.cos(th), R * math.sin(th))
    C = (cx, h + rho)
    q1 = (C[0] * R / (R - rho), C[1] * R / (R - rho))
    q2 = (cx, h)
    m = lambda p: (p[0], -p[1])
    P = Path()
    P.line((ne, ro), Tu)
    P.arc_c((0, 0), Tu, q1)
    P.arc_c(C, q1, q2)
    P.line(q2, (0, h))
    P.arc_c((0, 0), (0, h), (0, -h), ccw=False)
    P.line((0, -h), m(q2))
    P.arc_c(m(C), m(q2), m(q1))
    P.arc_c((0, 0), m(q1), m(Tu))
    P.line(m(Tu), (ne, -ro))
    P.line((ne, -ro), (ne, ro))
    return P


def fork_item(d, M, r, off):
    g = fork_geom(r)
    pre = 'f' + r['key'].replace('.', '_')
    P, ne, ro, d1, S = g['P'], g['ne'], g['ro'], g['d1'], g['S']
    nylon = r.get('nylon')
    Rn = ro / (NYL if nylon else NVI)['r_narrow_in']
    g['Rn'] = Rn
    if not nylon:
        k = NVI
        col = round_path([(k['r_narrow_in'] * Rn, ne, 0), (Rn, ne, 0), (Rn, ne + k['narrow'] * P, 0.10 * P),
                          (k['r_waist'] * Rn, ne + k['waist'] * P, 0.12 * P), (k['r_wide'] * Rn, ne + k['wide'] * P, 0.10 * P),
                          (k['r_wide'] * Rn, ne + P, 0.3 * S), (k['r_wide_in'] * Rn, ne + P, 0.3 * S),
                          (k['r_wide_in'] * Rn, ne + k['wide'] * P, 0.05 * P), (k['r_waist_in'] * Rn, ne + k['waist'] * P, 0.05 * P),
                          (k['r_narrow_in'] * Rn, ne + k['narrow'] * P, 0.05 * P)])
        zb0 = ne + k['narrow'] * P
        cm = round_path([(Rn, ne, 0), (Rn, ne + k['narrow'] * P, 0.10 * P), (k['r_waist'] * Rn, ne + k['waist'] * P, 0.12 * P),
                         (k['r_wide'] * Rn, ne + k['wide'] * P, 0.10 * P), (k['r_wide'] * Rn, ne + P, 0.3 * S),
                         (k['r_wide_in'] * Rn, ne + P, 0.3 * S), (k['r_wide_in'] * Rn, ne + k['wide'] * P, 0)], close=False)
    else:
        k = NYL
        zs = ne + k['narrow'] * P
        col = round_path([(k['r_narrow_in'] * Rn, ne, 0), (Rn, ne, 0), (Rn, zs, 0), (k['r_wide'] * Rn, zs, 0),
                          (k['r_wide'] * Rn, ne + P, 0.3 * S), (k['r_wide_in'] * Rn, ne + P, 0.3 * S),
                          (k['r_wide_in'] * Rn, ne + k['cone'] * P, 0), (k['r_narrow_in'] * Rn, zs, 0)])
        zb0 = zs
        cm = round_path([(Rn, ne, 0), (Rn, zs, 0), (k['r_wide'] * Rn, zs, 0), (k['r_wide'] * Rn, ne + P, 0.3 * S),
                         (k['r_wide_in'] * Rn, ne + P, 0.3 * S), (k['r_wide_in'] * Rn, ne + k['cone'] * P, 0)], close=False)
    sc_revolve(d, col, pre + '_collar', off)
    mesh_revolve(M, pre + '_collar', col, off, SEG_COLLAR, open_pts=cm.pts(PROFILE_SEG, open=True))
    tube = round_path([(d1 / 2, ne, 0), (ro - 0.02, ne, 0), (ro - 0.02, zb0, 0), (d1 / 2, zb0, 0)])
    sc_revolve(d, tube, pre + '_tube', off)
    mesh_revolve(M, pre + '_tube', tube, off, SEG_COLLAR, open_pts=[(ro - 0.02, zb0), (d1 / 2, zb0), (d1 / 2, zb0 - 2.0)])
    path = fork_path(g)
    d.cmd.sketch.create(plane={'origin': [off, 0, 0], 'x_dir': [0, 0, 1], 'y_dir': [1, 0, 0]}, name=pre + 's')
    path.emit(d)
    d.cmd.sketch.finish()
    d.cmd.solid.extrude(distance=S, direction='symmetric', body_name=pre + '_plate')
    d.cmd.solid.chamfer(edges=[[rd(off + g['R']), rd(y), 0] for y in (S / 2, -S / 2)], distance=EDGE)
    mesh_plate(M, pre + '_plate', path.pts(SEG_BIG), [], S, off)
    return pre, g


# ---------------------------------------------------------------- втулочный
def ferrule_item(d, M, f, off):
    mm2, col, l1, l2, d1, d2, s1 = f
    ri, ro, rc = d1 / 2, d1 / 2 + s1, d2 / 2
    lcol = l1 - l2
    lc = FERRULE_CONE * lcol
    w = max(0.15, 0.07 * d2)
    pre = 'd' + str(mm2).replace('.', '_')
    sl = round_path([(ri, 0, 0), (ro, 0, 0), (ro, l2, 0), (ri, l2, 0)])
    slm = [(ri, 0), (ro, 0), (ro, l2)]
    # манжета: полая, открытый вход; конус у гильзы 40 % длины манжеты, дальше цилиндр (фото 2/3)
    cl = round_path([(ro, l2, 0), (rc, l2 + lc, 0), (rc, l1, 0), (rc - w, l1, 0), (rc - w, l2 + lc, 0)])
    clm = [(ro, l2), (rc, l2 + lc), (rc, l1), (rc - w, l1), (rc - w, l1 - min(1.5, 0.5 * (l1 - l2 - lc)))]
    sc_revolve(d, sl, pre + '_sleeve', off)
    sc_revolve(d, cl, pre + '_collar', off)
    mesh_revolve(M, pre + '_sleeve', sl, off, SEG_FERRULE, open_pts=slm)
    mesh_revolve(M, pre + '_collar', cl, off, SEG_FERRULE, open_pts=clm)
    return pre, dict(ro=ro, rc=rc)


def build(kind):
    d = sc.headless(allow_paths=['/home/claude/sc'])
    M = Mesh()
    items, colors = [], {}
    if kind == 'ferrule':
        for i, f in enumerate(FERRULES):
            off = i * 25
            pre, g = ferrule_item(d, M, f, off)
            items.append(dict(id=pre, mm2=f[0], o=[off, 0, 0], col=f[1]))
            colors[pre + '_sleeve'], colors[pre + '_collar'] = METAL, HEX[f[1]]
    elif kind == 'ring':
        for i, r in enumerate(TAB['rings']):
            off = i * 30
            pre, g = ring_item(d, M, r, off)
            items.append(dict(id=pre, code=r['code'], type=r['type'], o=[off, 0, 0], col=r['col'], neck_angle=round(g['ang'], 1)))
            colors[pre + '_plate'], colors[pre + '_tube'], colors[pre + '_collar'] = PLATE, METAL, HEX[r['col']]
    else:
        for i, r in enumerate(TAB['forks']):
            off = i * 40
            pre, g = fork_item(d, M, r, off)
            items.append(dict(id=pre, key=r['key'], type=r['type'], o=[off, 0, 0], col=r['col'], reach=round(g['reach'], 3), T=round(g['T'], 3)))
            colors[pre + '_plate'], colors[pre + '_tube'], colors[pre + '_collar'] = PLATE, METAL, HEX[r['col']]
    name = {'ferrule': 'din46228-ferrule', 'ring': 'kyk-ring', 'fork': 'kyk-fork'}[kind]
    os.makedirs(SC_DIR, exist_ok=True)
    out = os.path.join(HERE, name)
    os.makedirs(out, exist_ok=True)
    d.cmd.file.save_as(path=os.path.join(out, 'source.sc'))
    d.cmd.file.export(path=os.path.join(out, 'model.step'), format='step')
    M.write(os.path.join(SC_DIR, name + '.obj'))
    json.dump(dict(items=items, colors=colors), open(os.path.join(out, 'items.json'), 'w'), ensure_ascii=False, indent=1)
    tris = sum(len(T) for V, T in M.bodies.values())
    print(kind, len(items), 'tris', tris, d.changes().split('\n')[-1])


if __name__ == '__main__':
    for k in (sys.argv[1:] or ['ferrule', 'ring', 'fork']):
        build(k)
