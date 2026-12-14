#!/usr/bin/env python3
"""Дверные замки по чертежам владельца 2026-12-14 (scratchpad/lck2/in/3-lock-magnetic.jpg, 4-lock-cylinder-85.jpg) — SolidCraft, переделка lck2 (форма изделия).
Система координат замка: X — вглубь двери (наружная плоскость лицевой планки x = 0, планка x 0..3, корпус от x = 3), Y — поперёк полотна (середина корпуса y = 0),
Z — вверх (ось ригеля / язычка z = 0). Язычок выступает в −X; ответная планка — в плоскости x −2..0 (грань к замку x = 0).
Каждый элемент строится дважды из одного контура: тело SolidCraft (эскиз → выдавливание / вращение → скругления и фаски рёбер по точкам) для source.sc и STEP,
и сетка Контура (dhlib.mesh_lprism: слои по толщине дают скругления кромок и зенковки без прореживания; заклёпки — mesh_lathe_open, 24 сегмента).
Числа: «чертёж» — размерная линия; «промер» — промер чертежа в пикселях; «фото» — форма по фото изделий (оценка); «вычислено» — выведено из соседних размеров.
Запуск: python3 -I build_locks.py <папка-выхода>   (строит cyl85, mag35, mag50, mag60)"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dhlib import *

OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/sc/lck2'
os.makedirs(OUT, exist_ok=True)
FP_T, FP_W, FP_H = 3.0, 18.0, 196.0           # лицевая планка: толщина, ширина, длина (чертёж)
CH = 132.0                                    # высота корпуса (чертёж)
CT_CYL = 16.0                                 # толщина корпуса замка 4 поперёк полотна: не задана и не найдена у производителей — уточнить (больше стержня 15 по чертежу)
CT_MAG = 14.0                                 # толщина корпуса магнитного: AGB WC Polaris магнитный (132 / 75,5 / 96 / 196×18) — «Ширина 14 мм», 21vek.by
FP_CS = 10.0                                  # зенковка отверстий Ø5,5 лицевой планки — промер кольца на виде планки (≈ Ø10), 90°
RIV = [(0, 1.0), (1.7, 0.78), (2.5, 0.0)]    # заклёпка Ø5, головка 1,0 — фото изделий (оценка)
SEG = 24                                      # сегментов окружности у мелких тел вращения (правило: не меньше 24)


def eprof(w0, w1, a=None, b=None):
    """Профиль смещения кромки по толщине [(w, d)]: a — у грани w0, b — у грани w1; ('r', R, n) — скругление, ('c', c) — фаска 45°."""
    out = []
    if a:
        out += round_layers(w0, a[1], a[2] if a[0] == 'r' else 1, 1, a[0] == 'c')
    else:
        out.append((w0, 0.0))
    if b:
        out += list(reversed(round_layers(w1, b[1], b[2] if b[0] == 'r' else 1, -1, b[0] == 'c')))
    else:
        out.append((w1, 0.0))
    return out


def _at(prof, w):
    for (wa, da), (wb, db) in zip(prof, prof[1:]):
        if wa - 1e-9 <= w <= wb + 1e-9:
            return da if abs(wb - wa) < 1e-12 else da + (db - da) * (w - wa) / (wb - wa)
    return prof[0][1] if w < prof[0][0] else prof[-1][1]


def layers_of(op, hps):
    ws = sorted(set(round(w, 9) for p in [op] + hps for w, _ in p))
    return [(w, _at(op, w), [_at(p, w) for p in hps]) for w in ws]


class Lock:
    """Контекст замка: проект SolidCraft (каждый элемент — своё тело) + сетка (элементы складываются в тела-части Контура)."""

    def __init__(self, work):
        self.ctx = Ctx(work)
        self.d = self.ctx.d
        self.M = self.ctx.M
        self.k = 0
        self.log = []

    def el(self, part, frame, w0, w1, outer, holes=(), a=None, b=None, ha=None, hb=None, caps=(True, True), frac=0.02, spacing=8.0, groove=None):
        """Элемент-призма: контур outer с отверстиями holes на плоскости frame, толщина w0..w1; a / b — кромка наружного контура у граней w0 / w1,
        ha / hb — кромки отверстий (одна на все или список по отверстиям, None — без)."""
        d = self.d
        self.k += 1
        nm = '%s_%d' % (part, self.k)
        o, xd, yd = frame_of(frame)
        nv = cross(xd, yd)
        d.cmd.sketch.create(plane={'origin': [rd(o[i] + w0 * nv[i]) for i in range(3)], 'x_dir': xd, 'y_dir': yd}, name='sk_' + nm)
        outer.emit(d)
        for h in holes:
            h.emit(d)
        d.cmd.sketch.finish()
        d.cmd.solid.extrude(distance=rd(w1 - w0), operation='new', body_name=nm)
        hl = lambda v, i: (v[i] if isinstance(v, list) else v)
        if a:
            sc_edges(d, nm, path_edge_pts(outer, frame, w0), a[1], a[0] == 'c', self.log)
        if b:
            sc_edges(d, nm, path_edge_pts(outer, frame, w1), b[1], b[0] == 'c', self.log)
        for i, h in enumerate(holes):
            for spec, w in ((hl(ha, i) if ha else None, w0), (hl(hb, i) if hb else None, w1)):
                if spec:
                    sc_edges(d, nm, path_edge_pts(h, frame, w), spec[1], spec[0] == 'c', self.log)
        op = eprof(w0, w1, a, b)
        if groove:                                   # V-канавка (w, глубина, полуширина) по наружному контуру — только сетка
            gw, gd, gh = groove
            op = sorted([p for p in op if abs(p[0] - gw) > gh + 1e-9] + [(gw - gh, 0.0), (gw, gd), (gw + gh, 0.0)])
        hps = [eprof(w0, w1, hl(ha, i) if ha else None, hl(hb, i) if hb else None) for i in range(len(holes))]
        return mesh_lprism(self.M, part, frame, layers_of(op, hps), outer, holes, frac, caps, spacing)

    def rivet(self, part, p, axis, prof=RIV, N=SEG):
        """Заклёпка (головка-купол) на грани: p — центр основания, axis — наружу от грани."""
        d = self.d
        self.k += 1
        ref = [1, 0, 0] if abs(axis[0]) < 0.9 else [0, 0, 1]
        d.cmd.sketch.create(plane={'origin': [rd(c) for c in p], 'x_dir': ref, 'y_dir': list(axis)}, name='skr%d' % self.k)
        pr = [(r, s) for r, s in prof] + ([(0.0, prof[-1][1])] if prof[-1][0] > 0 else [])
        poly(pr).emit(d)
        d.cmd.sketch.finish()
        try:
            d.cmd.solid.revolve(axis='y', angle=360, operation='new', body_name='%s_r%d' % (part, self.k))
        except Exception as e:
            self.log.append('rivet %s: %s' % (self.k, str(e)[:100]))
        mesh_lathe_open(self.M, part, p, list(axis), ref, prof, N)

    def save(self, base):
        self.ctx.save(base)
        if self.log:
            print('SolidCraft отказы:', *self.log, sep='\n  ')


def euro(cx, cz, g=0.0):
    """Профиль под евроцилиндр в плоскости (x, z): круг Ø17 и хвост шириной 10 вниз с R5 на конце, общая высота 33 (чертёж цилиндра); g — раздача наружу."""
    r, w, tail = 8.5 + g, 5.0 + g, 24.5
    zt = cz - math.sqrt(r * r - w * w)
    P = Path()
    P.line((cx + w, zt), (cx + w, cz - tail + 5.0))
    P.arc_c((cx, cz - tail + 5.0), (cx + w, cz - tail + 5.0), (cx - w, cz - tail + 5.0), ccw=False)
    P.line((cx - w, cz - tail + 5.0), (cx - w, zt))
    P.arc_c((cx, cz), (cx - w, zt), (cx + w, zt), ccw=False)
    return P


def slot(c, L, w, ang):
    """Паз-«таблетка» длиной L (по осям концов + w), шириной w, под углом ang° к оси u."""
    a = math.radians(ang)
    e, n = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
    h, r = (L - w) / 2, w / 2
    p1, p2 = (c[0] - e[0] * h, c[1] - e[1] * h), (c[0] + e[0] * h, c[1] + e[1] * h)
    P = Path()
    P.line((p1[0] - n[0] * r, p1[1] - n[1] * r), (p2[0] - n[0] * r, p2[1] - n[1] * r))
    P.arc_c(p2, (p2[0] - n[0] * r, p2[1] - n[1] * r), (p2[0] + n[0] * r, p2[1] + n[1] * r))
    P.line((p2[0] + n[0] * r, p2[1] + n[1] * r), (p1[0] + n[0] * r, p1[1] + n[1] * r))
    P.arc_c(p1, (p1[0] + n[0] * r, p1[1] + n[1] * r), (p1[0] - n[0] * r, p1[1] - n[1] * r))
    return P


def case_outline(depth, ch):
    """Корпус в плоскости (x, z): x от FP_T до depth, z ±66, срезы задних углов ch (промер)."""
    h = CH / 2
    return poly([(FP_T, -h), (depth - ch, -h), (depth, -h + ch), (depth, h - ch), (depth - ch, h), (FP_T, h)])


def faceplate(L, holes_cs, holes_plain):
    """Лицевая планка 196×18×3 со скруглёнными концами; наружная кромка — скругление R0,8, отверстия Ø5,5 с зенковкой Ø10 (90°), окна без фаски."""
    cs = ('c', (FP_CS - 5.5) / 2)
    hs = [circ((0, z), 5.5) for z in holes_cs] + list(holes_plain)
    return L.el('faceplate', '+X', 0.0, FP_T, stadium_v(0, -FP_H / 2, FP_H / 2, FP_W), hs, a=('r', 0.8, 2), b=('c', 0.3),
                ha=[cs] * len(holes_cs) + [None] * len(holes_plain), spacing=12.0)


def case_body(L, depth, ch, ct, holes, hole_edges):
    """Корпус — коробка из листа: кромки со стороны дна скруглены R0,8 (гиб; больше нельзя — хвост цилиндра в 1,5 мм от низа), со стороны крышки — фаска 0,5 (шов); плоскость '-Y': w = −y."""
    # шов крышки: V-канавка 0,3 по периметру в 1,2 мм от грани крышки (только сетка: в SolidCraft крышка и коробка — одно тело)
    return L.el('case', '-Y', -ct / 2, ct / 2, case_outline(depth, ch), holes, a=('c', 0.5), b=('r', 0.8, 2), ha=hole_edges, hb=hole_edges, spacing=12.0,
                groove=(-ct / 2 + 1.2, 0.3, 0.3))


def hub(L, part, c, dia, sq, ct, out=0.6):
    """Поводок ручки: втулка Ø (dia − 1,5) с квадратным отверстием sq сидит в отверстии корпуса того же диаметра; на обеих гранях — фланцы Ø dia толщиной out
    (видимое кольцо вокруг квадрата на чертеже), кромка фланца скруглена R0,3, квадрат — фаска 0,3."""
    s = sq / 2
    sqp = lambda: rect(c[0] - s, c[1] - s, c[0] + s, c[1] + s)
    L.el(part, '-Y', -ct / 2, ct / 2, circ(c, dia - 1.5), [sqp()], caps=(False, False))
    L.el(part, '-Y', -ct / 2 - out, -ct / 2, circ(c, dia), [sqp()], a=('r', 0.3, 2), ha=('c', 0.3), caps=(True, False))
    L.el(part, '-Y', ct / 2, ct / 2 + out, circ(c, dia), [sqp()], b=('r', 0.3, 2), hb=('c', 0.3), caps=(False, True))


def strike_outline():
    """Ответная планка 82×22 с концами R11 и площадкой отгиба 42 до y = 19 (22 + 8 = 30 от края; чертёж: 82, 22, 42, 30)."""
    P = Path()
    P.line((-11, -30), (-11, 30)).arc_c((0, 30), (-11, 30), (11, 30), ccw=False).line((11, 30), (11, 21)).line((11, 21), (19, 21))
    P.line((19, 21), (19, -21)).line((19, -21), (11, -21)).line((11, -21), (11, -30)).arc_c((0, -30), (11, -30), (-11, -30), ccw=False)
    return P


def lock_cyl85():
    L = Lock(OUT)
    ct = CT_CYL
    # лицевая планка: отверстия ±87 (шаг 174 — чертёж), −59 под винт цилиндра (промер), окно 12,3 × 26,5 (промер)
    faceplate(L, (87, -87, -59), [rect(-6.15, -13.25, 6.15, 13.25)])
    # корпус: евроцилиндр (ось x 50, z −40, чертёж), фланец поводка Ø16,5 (промер), втулка Ø15 в отверстии корпуса, стяжные Ø4 на x 31 / 69 (38 — чертёж),
    # пазы 5,5 × 8,2 (промер) с центром на 8 ниже оси цилиндра (размер «8» чертежа)
    holes = [euro(50, -40), circ((50, 45), 15.0), circ((31, 45), 4.0), circ((69, 45), 4.0), stadium_v(31, -52.1, -43.9, 5.5), stadium_v(69, -52.1, -43.9, 5.5)]
    case_body(L, 77.0, 8.0, ct, holes, [None, None, ('c', 0.4), ('c', 0.4), ('c', 0.3), ('c', 0.3)])
    # отбортовка отверстия цилиндра: валик шириной 0,6 и высотой 0,4 по профилю на обеих гранях (до низа корпуса всего 1,5 мм — шире нельзя)
    for s in (-1, 1):
        w0, w1 = (-ct / 2 - 0.4, -ct / 2) if s < 0 else (ct / 2, ct / 2 + 0.4)
        L.el('case', '-Y', w0, w1, euro(50, -40, 0.6), [euro(50, -40)], a=('r', 0.3, 2) if s < 0 else None, b=('r', 0.3, 2) if s > 0 else None, caps=(s < 0, s > 0))
    hub(L, 'case', (50, 45), 16.5, 8.0, ct)
    for (x, z) in ((11, 57), (11, -57), (70, 0)):              # заклёпки крышки — фото изделий (на чертеже не показаны), оценка
        L.rivet('case', (x, -ct / 2, z), (0, -1, 0))
        L.rivet('case', (x, ct / 2, z), (0, 1, 0))
    # защёлка: сечение по виду снизу (промер): толщина 11, выход 12, вершина в 3,2 от грани +Y; скос 8 / 12 и 3,2 / 12; кромки сверху и снизу — фаска 0,5
    sec = Path()
    sec.line((FP_T, -5.5), (0, -5.5)).line((0, -5.5), (-12, 1.9)).line((-12, 1.9), (-12, 2.6)).line((-12, 2.6), (0, 5.5)).line((0, 5.5), (FP_T, 5.5)).line((FP_T, 5.5), (FP_T, -5.5))
    L.el('latch', '+Z', -12.75, 12.75, sec, a=('c', 0.5), b=('c', 0.5))
    # внутренний блок защёлки 12 × 31 × 15 (вид сбоку и вид снизу) — внутри корпуса, простая призма
    L.el('latchBase', '+X', FP_T, 15.0, rect(-7.5, -15.5, 7.5, 15.5))
    # ответная планка: x −2..0, зенковки Ø5 → Ø8,6 на грани x = 0 (кольцо ≈ Ø9 по чертежу, ограничено толщиной 2), окно 12,4 × 34,4 (промер)
    cs = ('c', 1.8)
    L.el('strike', '+X', -2.0, 0.0, strike_outline(), [circ((0, 30), 5.0), circ((0, -30), 5.0), rect(-6.2, -17.2, 6.2, 17.2)],
         b=('c', 0.4), hb=[cs, cs, ('c', 0.3)], spacing=10.0)
    # отгиб (язычок захода защёлки): гиб у y = 19 к −X (к наличнику) на 57°, длина по оси 10, кромка — дуга по хорде 42 (вид ответной и вид сбоку, промер)
    th = math.radians(57)
    fr = ([-2.0, 19.0, 0.0], [-math.sin(th), math.cos(th), 0.0], [0.0, 0.0, 1.0])
    lip = Path()
    lip.line((0, 21), (0, -21)).arc3((0, -21), (0, 21), (10, 0))
    L.el('strikeLip', fr, 0.0, 2.0, lip, a=('c', 0.3), b=('c', 0.3), frac=0.002)
    bend = Path()
    bend.line((-2, 19), (0, 19)).arc_c((-2, 19), (0, 19), (-2 + 2 * math.cos(th), 19 + 2 * math.sin(th))).line((-2 + 2 * math.cos(th), 19 + 2 * math.sin(th)), (-2, 19))
    L.el('strikeLip', '+Z', -21.0, 21.0, bend, frac=0.005)
    return L


def lock_mag(E):
    L = Lock(OUT)
    ct = CT_MAG
    # лицевая планка: отверстия ±87, окно 11,7 × 27 (промер 11,7 × 26,3 + зазор по высоте к язычку 26,3), овальное окно 11 × 3,5 на z 61 (промер вида планки)
    faceplate(L, (87, -87), [rect(-5.85, -13.5, 5.85, 13.5), stadium_h(61.0, -5.5, 5.5, 3.5)])
    depth = E + 25.5
    holes = [circ((E, 45), 11.5), circ((E, -51), 9.0), circ((E - 19, 45), 4.0), circ((E + 19, 45), 4.0), circ((E - 19, -51), 4.0), circ((E + 19, -51), 4.0),
             stadium_h(0, E - 7.2, E + 8.2, 4.0), slot((E - 11.6, 57.5), 10.0, 3.6, 45)]
    cs = ('c', 0.4)
    case_body(L, depth, 7.5, ct, holes, [None, None, cs, cs, cs, cs, ('c', 0.3), ('c', 0.3)])
    hub(L, 'case', (E, 45), 13.0, 8.0, ct)
    # пластиковая накладка фиксатора (промер: x E−9,4…E+13,6, z −64,1…−36,7), выступ 0,5 над гранями, отверстие Ø9
    for s in (-1, 1):
        w0, w1 = (-ct / 2 - 0.5, -ct / 2) if s < 0 else (ct / 2, ct / 2 + 0.5)
        L.el('case', '-Y', w0, w1, rrect(E - 9.4, -64.1, E + 13.6, -36.7, 2.5), [circ((E, -51), 9.0)],
             a=('c', 0.25) if s < 0 else None, b=('c', 0.25) if s > 0 else None, caps=(s < 0, s > 0))
    rv = [(17.6, 57.7), (E + 14.7, 30.3), (E + 14.7, -25.7), (11.0, -50.9)]     # заклёпки — промер чертежа (E = 50 на чертеже, задние — от оси ручки)
    for (x, z) in rv:
        L.rivet('case', (x, -ct / 2, z), (0, -1, 0))
        L.rivet('case', (x, ct / 2, z), (0, 1, 0))
    for s in (-1, 1):                                                          # винт на оси язычка (x 22, z 0, Ø5,5 — промер)
        L.rivet('case', (22.0, s * ct / 2, 0.0), (0, s, 0), [(0, 1.2), (1.9, 0.95), (2.75, 0.0)])
    # магнитный язычок: сечение (x, y) — толщина 11, выход 10,8, нос — цилиндрическая поверхность (дуга со стрелой 3, ось по Z; фото изделий), кромки — фаска 0,5
    sec = Path()
    sec.line((FP_T, -5.5), (-7.8, -5.5)).arc3((-7.8, -5.5), (-7.8, 5.5), (-10.8, 0)).line((-7.8, 5.5), (FP_T, 5.5)).line((FP_T, 5.5), (FP_T, -5.5))
    L.el('tongue', '+Z', -13.15, 13.15, sec, a=('c', 0.5), b=('c', 0.5), frac=0.005)
    # ответная планка (на чертеже 3 нет — по аналогии с замком 4: 82×22, R11, Ø5 шаг 60, вычислено) с коробкой и стальной вставкой под магнит
    P = stadium_v(0, -41, 41, 22)
    cs = ('c', 1.8)
    L.el('strike', '+X', -2.0, 0.0, P, [circ((0, 30), 5.0), circ((0, -30), 5.0), rect(-6.2, -17.2, 6.2, 17.2)], b=('c', 0.4), hb=[cs, cs, ('c', 0.3)], spacing=10.0)
    L.el('strike', '+X', -13.8, -2.0, rect(-7.2, -18.2, 7.2, 18.2), [rect(-6.2, -17.2, 6.2, 17.2)], caps=(False, False))
    L.el('strike', '+X', -14.6, -13.8, rect(-7.2, -18.2, 7.2, 18.2), caps=(False, True))
    L.el('strikeInsert', '+X', -13.8, -12.3, rect(-5.7, -16.5, 5.7, 16.5), a=None, b=('c', 0.3), caps=(False, True))
    return L


if __name__ == '__main__':
    which = sys.argv[2:] or ['cyl85', 'mag35', 'mag50', 'mag60']
    fns = {'cyl85': lock_cyl85, 'mag35': lambda: lock_mag(35.0), 'mag50': lambda: lock_mag(50.0), 'mag60': lambda: lock_mag(60.0)}
    for nm in which:
        L = fns[nm]()
        L.save(os.path.join(OUT, nm))
        print(nm, 'tris', L.M.tris(), {n: len(T) for n, (V, T) in L.M.bodies.items()})
