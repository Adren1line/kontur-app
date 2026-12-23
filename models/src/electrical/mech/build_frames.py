#!/usr/bin/env python3
"""Рамки AtlasDesign (универсальная, Art, Aqua IP44, Nature, Antique, Air) для Контура: сечение + число постов.
Запуск:  MECH=<папка с build_mech.py> python3 -I build_frames.py <рабочая папка> [id …] [mesh]     (нужен пакет solidcraft)

Рамка любого числа постов собирается из трёх кусков одного сечения, разрезанного по осям постов:
  L — от левого края до оси первого поста, M — от оси поста до оси следующего (шаг 71), R — от оси последнего поста до правого края.
n постов = L + (n − 1) × M + R; торцов на стыках нет (грани на плоскостях разреза убраны). Вертикальная рамка — та же, повёрнутая на 90°.
Оси — как у механизмов: X вправо (вид спереди), Z вверх, d — глубина от плоскости отделки; начало — ось поста. Источники: [Ч], [В], [Ф], [У] — MISSING-at1.md.
"""
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_atlas as A  # noqa: E402  (пути к build_mech и build_backbox)
from build_atlas import Mesh, Solid, poly, rrect, rot, sc  # noqa: E402

T, WIN, WR = 11.8, 56.4, 1.6      # лицо рамки вровень с накладкой розетки (F 12 с допуском) [Ч, В]; окно 56,4, радиус 1,6 [В]
PITCH = 71                        # шаг постов: 83 / 154 / 225 / 296 / 367 [Ч]


def slab(B, n, size, e0, d0, e1, d1, r, nm=None):
    """Слой рамки между глубинами d0 (ближе к комнате, отступ от габарита e0) и d1 (отступ e1): уклон боковой грани."""
    W = size + (n - 1) * PITCH
    cx = (n - 1) * PITCH / 2
    a = math.degrees(math.atan2(e1 - e0, d1 - d0))
    q = rrect(cx, 0, W - 2 * e1, size - 2 * e1, max(.15, r - e1))
    return B.prism_y(q, d0, d1, nm, a if abs(a) > 1e-6 else 0)


def windows(B, t, n, w=WIN, r=WR, d0=-20, d1=5):
    for i in range(n):
        B.cut(t, B.prism_y(rrect(i * PITCH, 0, w, w, r), d0, d1))


def hollow(B, t, n, size, d0=-9.8, wall=1.8, cor=0):
    """Полость под рамкой: остаются наружная стенка и бортик 1,5 мм вокруг каждого окна, с вырезом под винты суппорта."""
    W = size + (n - 1) * PITCH
    c = B.prism_y(rrect((n - 1) * PITCH / 2, 0, W - 2 * wall - 2, size - 2 * wall - 2, .6), d0, 1)
    for i in range(n):
        q = B.prism_y(rrect(i * PITCH, 0, WIN + 3, WIN + 3, WR + 1.5), d0 - 1, -1.6)
        for k in range(4):
            B.cut(q, B.prism_y(poly([(x + i * PITCH, z) for x, z in rot([(-3.4, 26), (3.4, 26), (3.4, 36), (-3.4, 36)], k)]), -3.6, 0))
        B.cut(c, q)
    if cor:                                                   # вырезанные углы Antique остаются закрытыми
        B.cut(c, *[B.cyl(x, z, cor, -14, 2) for x, z in corners(n, size)])
    B.cut(t, c)


def hooks(B, n, nm='hook'):
    """Восемь Г-образных зацепов окна: x 7,0…17,2, вылет 3,6 и 4,8 мм [В — с. 213]; лицом под выступы накладки (d −2,7)."""
    out = []
    for i in range(n):
        for k in range(4):
            for s in (1, -1):
                P = [(17.2, 28.4), (17.2, 24.6), (10.4, 24.6), (10.4, 23.4), (7.0, 23.4), (7.0, 28.4)]
                h = B.prism_y(poly([(x + i * PITCH, z) for x, z in rot([(s * x, z) for x, z in P], k)]), -2.6, -1.6)
                out.append(h)
    return out


def body(B, n, size, r, L, nm, cut=None):
    """Тело рамки по сечению L = [(отступ, глубина)…] от комнаты к стене."""
    t = None
    for (e0, d0), (e1, d1) in zip(L, L[1:]):
        k = slab(B, n, size, e0, d0, e1, d1, r, nm if t is None else None)
        t = k if t is None else B.op('join', t, [k])
    return t


def corners(n, size):
    a, x1 = size / 2, size / 2 + (n - 1) * PITCH
    return [(-a, a), (-a, -a), (x1, a), (x1, -a)]


def f_std(B, n):
    """Универсальная: прямая плоская, лицо с притуплением 0,35, фаска 1,0 × 2,9 у стены, углы R1,5 [В — с. 213]."""
    t = body(B, n, 83, 1.5, [(.55, -T), (.2, -T + .35), (0, -2.9), (1, 0)], 'frame')
    windows(B, t, n)
    hollow(B, t, n, 83)
    B.op('join', t, hooks(B, n))
    return [(t, 'frame')]


def f_art(B, n):
    """Art: рамка с окном под шаблон 77,2 (окна 56,8, R1,8) [Ч — с. 73] и прозрачной крышкой; глубина ступени — фото."""
    t = body(B, n, 83, 1.5, [(.9, -T), (.6, -T + .3), (.6, -8.8), (0, -8.8 + .001), (0, -2.9), (1, 0)][:3], 'frame')
    B.op('join', t, [body(B, n, 83, 1.5, [(0, -8.8), (0, -2.9), (1, 0)], B.name())])
    B.cut(t, B.prism_y(rrect((n - 1) * PITCH / 2, 0, 77.3 + (n - 1) * PITCH + .1, 77.3, .2), -13, -T + .25))
    windows(B, t, n)
    hollow(B, t, n, 83)
    B.op('join', t, hooks(B, n))
    q = B.prism_y(rrect((n - 1) * PITCH / 2, 0, 77.2 + (n - 1) * 71.2, 77.2, .2), -T + .1, -T + .3, 'insert')
    windows(B, q, n, 56.8, 1.8)
    return [(t, 'frame'), (q, 'insert')]


def f_aqua(B, n):
    """Aqua IP44: наружная форма универсальной; внутри окна — уплотнительная вставка с восьмигранным проёмом [Ф]."""
    t = body(B, n, 83, 1.2, [(.5, -T), (.15, -T + .35), (0, -2.9), (1, 0)], 'frame')
    windows(B, t, n)
    hollow(B, t, n, 83)
    P = []
    for i in range(n):
        x = i * PITCH
        q = B.prism_y(rrect(x, 0, WIN + .6, WIN + .6, WR), -5.2, -2.2)
        B.cut(q, B.prism_y(rrect(x, 0, 53.4, 53.4, 1), -6, -4.4), B.prism_y(rrect(x, 0, 50.6, 50.6, 1), -6, -1))
        c = B.prism_y(rrect(x, 0, 52.4, 52.4, 1), -4, -.2)
        B.cut(c, B.prism_y(poly([(x + a, z) for a, z in A.HEX(24.4, 24.4, 7, 7)]), -5, 1))
        B.op('join', q, [c])
        for k in range(4):                                    # штифты вставки [Ф]
            B.op('join', q, [B.cyl(x + a, z, .8, -5.0, -4) for a, z in rot([(-9.5, 27.4), (9.5, 27.4)], k)])
        P.append((q, 'seal'))
    return [(t, 'frame')] + P


def f_nature(B, n):
    """Nature 85,4: плоская плита натурального материала 3 мм на пластиковом основании [Ч — размеры; толщина и основание У, цвет основания Ф]."""
    p = body(B, n, 85.4, .8, [(.35, -T), (0, -T + .35), (0, -T + 3)], 'plate')
    windows(B, p, n)
    t = body(B, n, 85.4, 1.5, [(1.4, -T + 3), (1.4, -2.9), (2.4, 0)], 'fbase')
    windows(B, t, n)
    hollow(B, t, n, 83, -T + 3.8)
    B.op('join', t, hooks(B, n))
    return [(p, 'plate'), (t, 'base')]


def f_antique(B, n):
    """Antique 83: вогнутый профиль, ступень у края, углы вырезаны по R7,3 и R9,4 [Ф — промер фото с. 78]."""
    t = body(B, n, 83, .3, [(2.7, -5.2), (.4, -4.9), (0, -4.5), (0, -1.2), (.6, 0)], 'frame')
    B.op('cut', t, [B.cyl(x, z, 7.3, -13, 2) for x, z in corners(n, 83)])
    u = body(B, n, 83, .3, [(11.2, -T), (10.6, -11.0), (9.2, -9.4), (7.4, -8.0), (5.4, -7.0), (3.4, -6.4), (2.7, -6.1), (2.7, -4.8)], B.name())
    B.op('cut', u, [B.cyl(x, z, 9.4, -13, 2) for x, z in corners(n, 83)])
    B.op('join', t, [u])
    windows(B, t, n)
    hollow(B, t, n, 83, -5.0, 3.6, 10.2)
    B.op('join', t, hooks(B, n))
    return [(t, 'frame')]


def f_air(B, n):
    """Air 83: лицо скатом от окна к краю, углы R5,5, ниже — дымчатая подложка с уклоном внутрь («парящая» рамка) [Ф — с. 81]."""
    x1 = (n - 1) * PITCH
    t = body(B, n, 83, 5.5, [(0, -T), (0, -5.6)], 'frame')
    g = lambda s: [(28.6, -T), (28.6, -13.5), (43, -13.5), (43, -7.7), (41.1, -7.9)] if s else 0
    for sg in (1, -1):                                        # четыре ската; ребро — на стыке
        B.cut(t, B.prism_x([(sg * z, d) for z, d in g(1)], -50, x1 + 50))
        B.cut(t, B.prism_z([((x1 if sg > 0 else 0) + sg * x, d) for x, d in g(1)], -50, 50))
    windows(B, t, n)
    B.cut(t, B.prism_y(rrect(x1 / 2, 0, 83 - 4 + x1, 79, 3.6), -6.9, 0))
    b = body(B, n, 83, 5.5, [(.5, -5.6), (.5, -5.0), (2.6, 0)], 'fbase')
    B.op('join', b, [B.prism_y(rrect(x1 / 2, 0, 78.8 + x1, 78.8, 3.5), -6.9, -5.4)])
    windows(B, b, n)
    hollow(B, b, n, 83, -6.0, 3.0)
    B.op('join', b, hooks(B, n))
    return [(t, 'frame'), (b, 'base')]


FRAMES = {'atlas-frame': f_std, 'atlas-frame-art': f_art, 'atlas-frame-aqua': f_aqua, 'atlas-frame-nature': f_nature, 'atlas-frame-antique': f_antique, 'atlas-frame-air': f_air}


def cut_obj(path, names):
    """Режет сетку двухпостовой рамки на куски L / M / R по осям постов (плоскости x = 0 и x = 71), торцов не оставляет."""
    V, K, cur = [], {}, None
    for l in open(path, encoding='utf-8'):
        if l[:2] in ('o ', 'g '):
            n = l[2:].strip()
            cur = names.get(n) or names.get(re.sub(r' \(\d+\)$', '', n)) or n
        elif l.startswith('v '):
            V.append(tuple(float(t) for t in l.split()[1:4]))
        elif l.startswith('f '):
            K.setdefault(cur, []).append([V[int(t.split('/')[0]) - 1] for t in l.split()[1:]])

    def clip(P, c, s):                                        # часть многоугольника, где s·(X − c) ≥ 0; X = −x
        out = []
        for a, b in zip(P, P[1:] + P[:1]):
            da, db = s * (-a[0] - c), s * (-b[0] - c)
            if da >= -1e-7:
                out.append(a)
            if (da > 1e-7 and db < -1e-7) or (da < -1e-7 and db > 1e-7):
                t = da / (da - db)
                out.append(tuple(a[i] + (b[i] - a[i]) * t for i in range(3)))
        return out if len(out) > 2 else []
    P = {}
    for k, L in K.items():
        for t in L:
            for seg, q in (('L', clip(t, 0, -1)), ('M', clip(clip(t, 0, 1), PITCH, -1) if clip(t, 0, 1) else []), ('R', clip(t, PITCH, 1))):
                if len(q) < 3 or max(abs(p[0] - q[0][0]) for p in q) < 1e-6 and min(abs(-q[0][0] - c) for c in (0, PITCH)) < 1e-6:
                    continue
                if seg == 'R':
                    q = [(p[0] + PITCH, p[1], p[2]) for p in q]
                P.setdefault(k + seg, []).extend([q[0], q[i], q[i + 1]] for i in range(1, len(q) - 1))
    idx, lines, F = {}, [], []
    for k in sorted(P):
        F.append('o ' + k)
        for t in P[k]:
            w = []
            for p in t:
                p = tuple(round(c, 5) + 0.0 for c in p)
                if p not in idx:
                    idx[p] = len(idx) + 1
                    lines.append('v %g %g %g' % p)
                w.append(idx[p])
            if len(set(w)) == 3:
                F.append('f %d %d %d' % tuple(w))
    open(path, 'w', encoding='utf-8').write('\n'.join(lines + F) + '\n')
    return {k: len(P[k]) for k in sorted(P)}


if __name__ == '__main__':
    from frames_data import FDATA
    out = os.path.abspath(sys.argv[1])
    os.makedirs(out, exist_ok=True)
    for i in [a for a in sys.argv[2:] if a in FRAMES] or list(FRAMES):
        with sc.headless(allow_paths=[out]) as d:
            P = FRAMES[i](Mesh(d), 2)
            d.cmd.file.export_obj(path=os.path.join(out, i + '.obj'), chord=0.05, curved_faces='chord', flat_faces='compact')
        n = cut_obj(os.path.join(out, i + '.obj'), dict(P))
        print(i, sum(n.values()), n, flush=True)
        if 'mesh' in sys.argv:
            continue
        for k in FDATA[i]['posts']:
            with sc.headless(allow_paths=[out]) as d:
                FRAMES[i](Solid(d), k)
                p = os.path.join(out, 'Рамка %s %d.step' % (FDATA[i]['series'], k))
                d.cmd.file.export(path=p, format='step')
            print('   ', os.path.basename(p), os.path.getsize(p) // 1024, 'КБ', flush=True)
