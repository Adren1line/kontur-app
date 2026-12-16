#!/usr/bin/env python3
"""Звенья скрытой петли Morelli HH (mz5, 2026-12-15): оси четырёхзвенника и контуры звеньев в плоскости XZ модели (поза чертежа).
Правило владельца 2026-12-15: оси звеньев — в глубине корпусов, звенья видны в двери с 10° открывания.
Оси (вычислено, scratchpad/mz5/work: search.py -> climb3.py -> report.py): подбор по условиям — оси в существующем кармане звеньев (дно −9,5 не меняется,
ушко R2,7 не ближе 0,3 к стенкам и блокам E / D), четырёхзвенник решается при 0…110° с углом между звеньями не меньше 22°, полотно не входит в коробку,
сдвиг полотна при 10° наименьший. Контуры — внутри допустимой области (точка звена при всех углах 10…110° и в позе чертежа вне металла и дерева:
scratchpad/mz5/work/freexz.py, check_links.py), верх горба 9,7 (вид сбоку чертежа) сохранён.
Контур — список элементов против часовой стрелки в (x, z): ('E', центр, R, угол0°, угол1°) — дуга ушка; ('V', (x, z), r) — вершина со скруглением r."""
import math

PIN_D, EYE_R = 3.5, 2.7
HUMP = 9.7                           # верх горба над лицевой плоскостью (вид сбоку чертежа: 9,6–10,4)
AX = {'a1': (-10.6, -4.5), 'b1': (17.3, -3.0), 'a2': (-17.0, -3.0), 'b2': (10.6, -5.4)}     # a — в коробке (левая половина), b — в полотне (правая)
UND = 3.7                            # низ площадки горба (толщина под площадкой 6,0 — как раньше)
OUT = {
    'link1': [('E', AX['a1'], EYE_R, 75, 358), ('V', (-4.2, -4.6), 1.5), ('V', (0.5, UND), 3.0), ('V', (9.5, UND), 3.0),
              ('E', AX['b1'], EYE_R, 200, 420), ('V', (11.5, HUMP), 2.5), ('V', (-3.2, HUMP), 2.5), ('V', (-5.0, -1.2), 1.0)],
    'link2': [('E', AX['a2'], EYE_R, 120, 340), ('V', (-9.5, UND), 3.0), ('V', (-0.5, UND), 3.0), ('V', (3.3, -3.2), 1.5),
              ('E', AX['b2'], EYE_R, 170, 440), ('V', (5.0, -0.7), 1.0), ('V', (5.0, HUMP), 2.5), ('V', (-12.0, HUMP), 2.5)],
}


def link_len(k):
    a, b = AX['a%d' % k], AX['b%d' % k]
    return math.hypot(a[0] - b[0], a[1] - b[1])


def outline(name):
    """Элементы контура -> список ('L', p, q) | ('A', центр, r, угол0, угол1 (рад), против часовой) в порядке обхода."""
    items = OUT[name]
    n = len(items)
    pt = lambda c, r, a: (c[0] + r * math.cos(math.radians(a)), c[1] + r * math.sin(math.radians(a)))
    anc = []                                                    # (вход, выход) каждого элемента до скругления
    for it in items:
        anc.append((pt(it[1], it[2], it[3]), pt(it[1], it[2], it[4])) if it[0] == 'E' else (it[1], it[1]))
    segs, ends = [], []
    for i, it in enumerate(items):
        if it[0] == 'E':
            ends.append((anc[i][0], anc[i][1], ('A', it[1], it[2], math.radians(it[3]), math.radians(it[4]), True)))
            continue
        a, b, c, r = anc[i - 1][1], it[1], anc[(i + 1) % n][0], it[2]
        u = (a[0] - b[0], a[1] - b[1]); v = (c[0] - b[0], c[1] - b[1])
        lu, lv = math.hypot(*u), math.hypot(*v)
        u = (u[0] / lu, u[1] / lu); v = (v[0] / lv, v[1] / lv)
        th = math.acos(max(-1, min(1, u[0] * v[0] + u[1] * v[1])))
        t = r / math.tan(th / 2)
        assert t < min(lu, lv), 'радиус %.2f не помещается в вершину %s %d' % (r, name, i)
        p1 = (b[0] + u[0] * t, b[1] + u[1] * t); p2 = (b[0] + v[0] * t, b[1] + v[1] * t)
        bx, by = u[0] + v[0], u[1] + v[1]
        lb = math.hypot(bx, by)
        cc = (b[0] + bx / lb * r / math.sin(th / 2), b[1] + by / lb * r / math.sin(th / 2))
        ccw = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0
        a0 = math.atan2(p1[1] - cc[1], p1[0] - cc[0]); a1 = math.atan2(p2[1] - cc[1], p2[0] - cc[0])
        if ccw:
            while a1 <= a0: a1 += 2 * math.pi
        else:
            while a1 >= a0: a1 -= 2 * math.pi
        ends.append((p1, p2, ('A', cc, r, a0, a1, ccw)))
    for i in range(n):
        segs.append(ends[i][2])
        p, q = ends[i][1], ends[(i + 1) % n][0]
        if math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9:
            segs.append(('L', p, q))
    return segs


def points(name, step=0.1):
    """Замкнутая ломаная контура (дуги — шагом step по длине)."""
    out = []
    for s in outline(name):
        if s[0] == 'L':
            out.append(s[1])
        else:
            _, c, r, a0, a1, ccw = s
            k = max(2, int(abs(a1 - a0) * r / step))
            out += [(c[0] + r * math.cos(a0 + (a1 - a0) * j / k), c[1] + r * math.sin(a0 + (a1 - a0) * j / k)) for j in range(k)]
    return out
