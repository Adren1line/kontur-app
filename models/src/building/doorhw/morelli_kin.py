#!/usr/bin/env python3
"""Кинематика скрытой петли Morelli HH-1/HH-2 (hh6): крестовина («ножницы»), плоскость XZ модели, поза чертежа — раскрыта на 180°.
Два звена скреплены общей осью c. Звено 1: неподвижная ось в левой половине (−px, pz), ползун в пазу правой (x = sx, вдоль Z);
звено 2 — зеркально. Половины зеркальны относительно биссектрисы, которая проходит через c: одна степень свободы.
Из условия «плечо a = ось–c и плечо b = c–ползун постоянны, угол между ними у звена жёсткий» положение точное при 0…180°.
Числа: px, sx, cz — промер разреза закрытой двери; pz — 4,9 от середины зазора (промер) при зазоре G; sz — из замыкания.
Запуск: python3 -I -B morelli_kin.py — таблица хода."""
import math

PX, PZ, SX, CZ, G = 10.5, -3.4, 16.5, 6.2, 3.0
FACE = 4.0                      # от пласти полотна со стороны открывания до карты [чертёж, «4»]


def _closed(sz):
    a, b, h = math.hypot(PX, CZ - PZ), math.hypot(SX, CZ - sz), G / 2
    cx = -PX - math.sqrt(a * a - (h - PZ) ** 2)
    zs = h - math.sqrt(b * b - (cx + SX) ** 2)
    ang = lambda u, v: math.acos((u[0] * v[0] + u[1] * v[1]) / math.hypot(*u) / math.hypot(*v))
    return ang((PX, PZ - CZ), (-SX, sz - CZ)) - ang((-PX - cx, G - PZ - h), (-SX - cx, zs - h))


def _bis(f, lo, hi):
    s = f(lo) > 0
    for _ in range(80):
        m = (lo + hi) / 2
        if (f(m) > 0) == s:
            lo = m
        else:
            hi = m
    return (lo + hi) / 2


SZ = round(_bis(_closed, -12, -9), 3)
A, B = math.hypot(PX, CZ - PZ), math.hypot(SX, CZ - SZ)
PH0 = math.atan2(CZ - PZ, PX)


def pose(ph):
    """ph — угол плеча «ось звена 1 – c»: {c, s2 — ползун в левом пазу, t1, t2 — повороты звеньев, tr — поворот правой половины, T — её сдвиг, open}."""
    c = (-PX + A * math.cos(ph), PZ + A * math.sin(ph))
    s2 = (-SX, c[1] - math.sqrt(B * B - (c[0] + SX) ** 2))
    t1 = ph - PH0
    t2 = math.atan2(s2[1] - c[1], s2[0] - c[0]) - math.atan2(SZ - CZ, -SX)
    t2 = (t2 + math.pi) % (2 * math.pi) - math.pi
    r = lambda t, x, z: (x * math.cos(t) - z * math.sin(t), x * math.sin(t) + z * math.cos(t))
    q = r(t2, PX, PZ - CZ)
    pr = (c[0] + q[0], c[1] + q[1])
    tr = t1 + t2
    q = r(tr, PX, PZ)
    return dict(c=c, s2=s2, t1=t1, t2=t2, tr=tr, T=(pr[0] - q[0], pr[1] - q[1]), open=180 - math.degrees(tr))


def at(deg):
    """Поза при угле открывания deg° (0 — закрыто, 180 — чертёж)."""
    return pose(PH0) if deg >= 180 else pose(_bis(lambda p: pose(p)['open'] - deg, PH0, PH0 + 2.6))


def right(k, x, z):
    """Точка правой половины (координаты чертежа) в осях левой."""
    c, s = math.cos(k['tr']), math.sin(k['tr'])
    return x * c - z * s + k['T'][0], x * s + z * c + k['T'][1]


def corner(k, gap=1.0):
    """Просвет между углами коробки и полотна у пласти открывания, мм (меньше 0 — заход) при зазоре gap между коробкой и полотном."""
    h = k['tr'] / 2
    return 2 * ((k['c'][0] - (FACE - 6.5)) * math.cos(h) + (k['c'][1] - (G - gap) / 2) * math.sin(h))


if __name__ == '__main__':
    print('sz %.3f, плечи %.3f / %.3f' % (SZ, A, B))
    for d in range(0, 181, 15):
        k = at(d)
        q = right(k, 18.5, 0)
        # ползун звена 1 в правом пазу — независимая проверка замыкания
        u = (SX - 0, SZ - CZ)
        s1 = (k['c'][0] + u[0] * math.cos(k['t1']) - u[1] * math.sin(k['t1']), k['c'][1] + u[0] * math.sin(k['t1']) + u[1] * math.cos(k['t1']))
        e = min(math.dist(s1, right(k, SX, z / 1000)) for z in range(-23000, -9000))
        print('%3d° c (%.2f; %.2f) ползун %.2f звенья %.1f° / %.1f° карта R (%.2f; %.2f) невязка %.4f; просвет углов при зазоре 1: %.2f, 1,6: %.2f, 3: %.2f' % (
            d, *k['c'], k['s2'][1], math.degrees(k['t1']), math.degrees(k['t2']), *q, e, corner(k), corner(k, 1.6), corner(k, 3)))
    for g in (1, 1.6, 3):
        m = min((corner(at(d), g), d) for d in range(0, 181))
        m2 = min((corner(at(d), g), d) for d in range(0, 111))
        print('зазор %.1f: наименьший просвет углов %.2f при %d° (0…110°: %.2f)' % (g, *m, m2[0]))
