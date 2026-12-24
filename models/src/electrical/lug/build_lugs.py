#!/usr/bin/env python3
"""Наконечники проводов щита (Контур): каждое тело — сечение/контур по промеру чертежа, операция по сечению.
Запуск:  python3 -I models/src/electrical/lug/build_lugs.py [--mesh] [ferrule|ring|fork]   (нужен пакет solidcraft; промежуточные OBJ — /home/claude/sc/lg2)
Два выхода из одних и тех же контуров (класс Path):
  1) SolidCraft: эскиз + revolve / extrude / chamfer → source.sc и model.step (модель для владельца и перестройки);
  2) лёгкая сетка для Контура (функция light, ключ --mesh — только она): гильза и манжета — призмы на 8 граней, лист — контур без лишних точек,
     только лицо и кромка (тыльная сторона лежит на шине): втулочный ≤ 60 треугольников, кольцевой и вилочный ≤ 120 (em4, решение владельца).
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
from importlib.util import module_from_spec, spec_from_file_location

HERE = os.path.dirname(os.path.abspath(__file__))
SC_DIR = os.environ.get('LUG_OBJ', '/home/claude/sc/lg2')      # промежуточные OBJ
_s = spec_from_file_location('sc_din', os.path.join(HERE, '..', '..', '..', '..', 'tools', 'sc-din.py')); _m = module_from_spec(_s); _s.loader.exec_module(_m)
earcut = _m.earcut      # триангуляция контура — общая с аппаратами щита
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
# лёгкая сетка программы (em4, решение владельца): втулочный ≤ 60 треугольников, кольцевой и вилочный ≤ 120
SIDES = 8               # граней гильзы и манжеты
RING_SEG, HOLE_SEG = 10, 10            # звеньев наружной дуги кольца B и отверстия A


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

    def revolve(self, name, P, off, n=SIDES, a0=0.0):
        """Призма вращения: P — ломаная (r, z) вдоль провода; r = 0 — торец, закрытый гранями."""
        B = self.add(name); V = B[0]; R = []
        for r, z in P:
            R.append(list(range(len(V), len(V) + n))); V.extend((off + r * math.cos(a0 + 2 * math.pi * k / n), r * math.sin(a0 + 2 * math.pi * k / n), z) for k in range(n))
        for i in range(len(P) - 1):
            (r0, z0), (r1, z1) = P[i], P[i + 1]
            for k in range(n):
                k2 = (k + 1) % n; t = a0 + 2 * math.pi * (k + 0.5) / n; ne = ((z1 - z0) * math.cos(t), (z1 - z0) * math.sin(t), r0 - r1)
                self.tri(B, R[i][k], R[i + 1][k], R[i + 1][k2], ne); self.tri(B, R[i][k], R[i + 1][k2], R[i][k2], ne)
        return B, R

    def cap(self, B, ring, dz):
        for k in range(1, len(ring) - 1): self.tri(B, ring[0], ring[k], ring[k + 1], (0, 0, dz))

    def plate(self, name, P, hole, S, off, skip=(), slot=0):
        """Лист: лицо (−y) и кромка; тыльная сторона лежит на шине и не строится. P — контур (x, z), skip — кромки без грани (внутри манжеты), slot — радиус дна прорези (его стенку закрывает винт)."""
        B = self.add(name); V = B[0]; P = P if area2(P) > 0 else P[::-1]; Q, T = earcut(P, [hole] if hole else [])
        b = len(V); V.extend((off + x, -S / 2, z) for x, z in Q)
        for t in T: self.tri(B, b + t[0], b + t[1], b + t[2], (0, -1, 0))
        for i, (p, q) in enumerate(zip(P, P[1:] + P[:1])):
            if any(p[1] > z - 1e-6 and q[1] > z - 1e-6 for z in skip) or slot and max(abs(math.hypot(*e) - slot) for e in (p, q)) < 1e-6: continue
            b = len(V); V.extend([(off + p[0], -S / 2, p[1]), (off + q[0], -S / 2, q[1]), (off + q[0], S / 2, q[1]), (off + p[0], S / 2, p[1])]); ne = (q[1] - p[1], 0, p[0] - q[0])
            self.tri(B, b, b + 1, b + 2, ne); self.tri(B, b, b + 2, b + 3, ne)

    def write(self, path):
        out, voff = ['# Kontur lug meshes (build_lugs.py): fixed segments, no decimation'], 0
        for name, (V, T) in self.bodies.items():
            out.append('o ' + name)
            out += ['v %.5f %.5f %.5f' % v for v in V]
            out += ['f %d %d %d' % (a + 1 + voff, b + 1 + voff, c + 1 + voff) for a, b, c in T]
            voff += len(V)
        open(path, 'w').write('\n'.join(out) + '\n')


def mesh_ferrule(M, f, off):
    mm2, col, l1, l2, d1, d2, s1 = f; pre = 'd' + str(mm2).replace('.', '_'); ro, rc = d1 / 2 + s1, d2 / 2
    B, R = M.revolve(pre + '_sleeve', [(ro, 0), (ro, l2)], off); M.cap(B, R[0], -1)
    B, R = M.revolve(pre + '_collar', [(ro, l2), (rc, l2 + FERRULE_CONE * (l1 - l2)), (rc, l1)], off); M.cap(B, R[2], 1)


def mesh_sleeve(M, pre, P, ro, off):
    """Манжета винтового наконечника: призмы по ломаной P, торцы закрыты; рот барабана — металлическая грань впереди торца."""
    B, R = M.revolve(pre + '_collar', P, off); M.cap(B, R[0], -1); M.cap(B, R[-1], 1)
    B = M.add(pre + '_tube'); z = P[0][1] - 0.03
    B[0].extend((off + ro * math.cos(math.pi * k / 3), ro * math.sin(math.pi * k / 3), z) for k in range(6)); M.cap(B, list(range(6)), -1)


def mesh_ring(M, r, off):
    g = kyk_geom(r); pre = 'r' + r['code']; Rn, Rw, zs, ze, l = g['Rn'], g['Rw'], g['zs'], g['ze'], g['l']; za = zs + KYK_NARROW * l
    mesh_sleeve(M, pre, [(Rn, zs), (Rn, za), (Rw, za + KYK_CONE * l), (Rw, ze)], Rn - g['w'] - 0.02, off)
    a = math.radians(180 - g['ang']); n = RING_SEG      # дуга кольца от одной шейки до другой, через 90 и 180 градусов (B — точно)
    A = [math.pi + (i - n / 2) * 2 * a / n for i in range(n + 1)]
    for q in (math.pi / 2, 3 * math.pi / 2): k = min(range(n + 1), key=lambda i: abs(A[i] - q)); A[k] = q
    P = [(g['R'] * math.sin(t), g['R'] * math.cos(t)) for t in A]
    c1, hw = g['c1'], g['hw']; m = ((g['tp'][0] + zs) / 2, 0); my = c1[1] - math.sqrt(max(0, g['rc'] ** 2 - (m[0] - c1[0]) ** 2))      # середина вогнутой дуги шейки
    P = P + [(-my, m[0]), (-hw, zs + 0.3), (hw, zs + 0.3), (my, m[0])] if P[-1][0] < 0 else P + [(my, m[0]), (hw, zs + 0.3), (-hw, zs + 0.3), (-my, m[0])]
    M.plate(pre + '_plate', P, [(r['A'] / 2 * math.sin(2 * math.pi * k / HOLE_SEG), r['A'] / 2 * math.cos(2 * math.pi * k / HOLE_SEG)) for k in range(HOLE_SEG)], RING_T, off, (zs + 0.2,))


def mesh_fork(M, r, off):
    g = fork_geom(r); pre = 'f' + r['key'].replace('.', '_'); P, ne, ro, R, h = g['P'], g['ne'], g['ro'], g['R'], g['h']
    if r.get('nylon'): k = NYL; Rn = ro / k['r_narrow_in']; zs = ne + k['narrow'] * P; L = [(Rn, ne), (Rn, zs), (k['r_wide'] * Rn, zs), (k['r_wide'] * Rn, ne + P)]
    else: k = NVI; Rn = ro / k['r_narrow_in']; L = [(Rn, ne), (Rn, ne + k['narrow'] * P), (k['r_waist'] * Rn, ne + k['waist'] * P), (k['r_wide'] * Rn, ne + k['wide'] * P), (k['r_wide'] * Rn, ne + P)]
    mesh_sleeve(M, pre, L, ro - 0.02, off)
    th = math.atan2(ro, ne) + math.acos(R / math.hypot(ne, ro)); q1 = math.atan2(h + g['rho'], g['cx']); A = ([th] if th < math.pi / 2 - 0.6 else []) + [max(th, math.pi / 2)]; A += [(A[-1] + q1) / 2, q1]      # точка касания рядом с шириной B — одна
    # рог: наружная дуга, скошенный угол, край прорези
    T = -g['T']; up = [(R * math.sin(t), R * math.cos(t)) for t in A] + [(h + 0.35 * g['rho'], T), (h, g['cx'])]
    bot = [(h * math.cos(t), h * math.sin(t)) for t in [math.pi * i / 4 for i in range(5)]]
    C = [(ro, ne + 0.3)] + up + bot + [(-x, z) for x, z in up[::-1]] + [(-ro, ne + 0.3)]
    M.plate(pre + '_plate', C, None, g['S'], off, (ne + 0.2,), h)


def light(kind):
    """Лёгкая сетка программы: OBJ в SC_DIR (дальше — node tools/gen-lugs.js --from-sc). Размеры — те же контуры, что у тел SolidCraft."""
    M = Mesh(); name = {'ferrule': 'din46228-ferrule', 'ring': 'kyk-ring', 'fork': 'kyk-fork'}[kind]
    for i, r in enumerate(FERRULES if kind == 'ferrule' else TAB[kind + 's']):
        {'ferrule': mesh_ferrule, 'ring': mesh_ring, 'fork': mesh_fork}[kind](M, r, i * {'ferrule': 25, 'ring': 30, 'fork': 40}[kind])
    os.makedirs(SC_DIR, exist_ok=True); M.write(os.path.join(SC_DIR, name + '.obj')); by = {}
    for b, (V, T) in M.bodies.items(): by[b.rsplit('_', 1)[0]] = by.get(b.rsplit('_', 1)[0], 0) + len(T)
    print(kind, 'треугольников на наконечник:', min(by.values()), '…', max(by.values())); assert max(by.values()) <= (60 if kind == 'ferrule' else 120)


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


def ring_item(d, r, off):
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
    zb0 = zs + max(0.6, 2 * Rn * m + 0.2)         # барабан начинается за срезом рта
    ro = Rn - w - 0.02
    zb1 = ze - BARREL_STOP * l
    tube = round_path([(ro - BARREL_T, zb0, 0), (ro, zb0, 0), (ro, zb1, 0), (ro - BARREL_T, zb1, 0)])
    sc_revolve(d, tube, pre + '_tube', off)
    outer, hole = ring_paths(g, zb0 + 0.1)
    d.cmd.sketch.create(plane={'origin': [off, 0, 0], 'x_dir': [0, 0, 1], 'y_dir': [1, 0, 0]}, name=pre + 's')
    outer.emit(d)
    hole.emit(d)
    d.cmd.sketch.finish()
    d.cmd.solid.extrude(distance=RING_T, direction='symmetric', body_name=pre + '_plate')
    d.cmd.solid.chamfer(edges=[[rd(off), rd(y), rd(-g['R'])] for y in (RING_T / 2, -RING_T / 2)] +
                        [[rd(off), rd(y), rd(-g['A'] / 2)] for y in (RING_T / 2, -RING_T / 2)], distance=EDGE)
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


def fork_item(d, r, off):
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
    else:
        k = NYL
        zs = ne + k['narrow'] * P
        col = round_path([(k['r_narrow_in'] * Rn, ne, 0), (Rn, ne, 0), (Rn, zs, 0), (k['r_wide'] * Rn, zs, 0),
                          (k['r_wide'] * Rn, ne + P, 0.3 * S), (k['r_wide_in'] * Rn, ne + P, 0.3 * S),
                          (k['r_wide_in'] * Rn, ne + k['cone'] * P, 0), (k['r_narrow_in'] * Rn, zs, 0)])
        zb0 = zs
    sc_revolve(d, col, pre + '_collar', off)
    tube = round_path([(d1 / 2, ne, 0), (ro - 0.02, ne, 0), (ro - 0.02, zb0, 0), (d1 / 2, zb0, 0)])
    sc_revolve(d, tube, pre + '_tube', off)
    path = fork_path(g)
    d.cmd.sketch.create(plane={'origin': [off, 0, 0], 'x_dir': [0, 0, 1], 'y_dir': [1, 0, 0]}, name=pre + 's')
    path.emit(d)
    d.cmd.sketch.finish()
    d.cmd.solid.extrude(distance=S, direction='symmetric', body_name=pre + '_plate')
    d.cmd.solid.chamfer(edges=[[rd(off + g['R']), rd(y), 0] for y in (S / 2, -S / 2)], distance=EDGE)
    return pre, g


# ---------------------------------------------------------------- втулочный
def ferrule_item(d, f, off):
    mm2, col, l1, l2, d1, d2, s1 = f
    ri, ro, rc = d1 / 2, d1 / 2 + s1, d2 / 2
    lcol = l1 - l2
    lc = FERRULE_CONE * lcol
    w = max(0.15, 0.07 * d2)
    pre = 'd' + str(mm2).replace('.', '_')
    sl = round_path([(ri, 0, 0), (ro, 0, 0), (ro, l2, 0), (ri, l2, 0)])
    # манжета: полая, открытый вход; конус у гильзы 40 % длины манжеты, дальше цилиндр (фото 2/3)
    cl = round_path([(ro, l2, 0), (rc, l2 + lc, 0), (rc, l1, 0), (rc - w, l1, 0), (rc - w, l2 + lc, 0)])
    sc_revolve(d, sl, pre + '_sleeve', off)
    sc_revolve(d, cl, pre + '_collar', off)
    return pre, dict(ro=ro, rc=rc)


def build(kind):
    import solidcraft as sc
    d = sc.headless(allow_paths=['/home/claude/sc'])
    items, colors = [], {}
    if kind == 'ferrule':
        for i, f in enumerate(FERRULES):
            off = i * 25
            pre, g = ferrule_item(d, f, off)
            items.append(dict(id=pre, mm2=f[0], o=[off, 0, 0], col=f[1]))
            colors[pre + '_sleeve'], colors[pre + '_collar'] = METAL, HEX[f[1]]
    elif kind == 'ring':
        for i, r in enumerate(TAB['rings']):
            off = i * 30
            pre, g = ring_item(d, r, off)
            items.append(dict(id=pre, code=r['code'], type=r['type'], o=[off, 0, 0], col=r['col'], neck_angle=round(g['ang'], 1)))
            colors[pre + '_plate'], colors[pre + '_tube'], colors[pre + '_collar'] = PLATE, METAL, HEX[r['col']]
    else:
        for i, r in enumerate(TAB['forks']):
            off = i * 40
            pre, g = fork_item(d, r, off)
            items.append(dict(id=pre, key=r['key'], type=r['type'], o=[off, 0, 0], col=r['col'], reach=round(g['reach'], 3), T=round(g['T'], 3)))
            colors[pre + '_plate'], colors[pre + '_tube'], colors[pre + '_collar'] = PLATE, METAL, HEX[r['col']]
    name = {'ferrule': 'din46228-ferrule', 'ring': 'kyk-ring', 'fork': 'kyk-fork'}[kind]
    os.makedirs(SC_DIR, exist_ok=True)
    out = os.path.join(HERE, name)
    os.makedirs(out, exist_ok=True)
    d.cmd.file.save_as(path=os.path.join(out, 'source.sc'))
    d.cmd.file.export(path=os.path.join(out, 'model.step'), format='step')
    json.dump(dict(items=items, colors=colors), open(os.path.join(out, 'items.json'), 'w'), ensure_ascii=False, indent=1)
    print(kind, len(items), d.changes().split('\n')[-1])


if __name__ == '__main__':
    A = sys.argv[1:]
    for k in ([a for a in A if a != '--mesh'] or ['ferrule', 'ring', 'fork']):
        if '--mesh' not in A: build(k)
        light(k)
