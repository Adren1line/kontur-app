#!/usr/bin/env python3
"""Евроцилиндр (профильный цилиндровый механизм), чертёж владельца 2026-12-14 (scratchpad/dh1/in/6-cylinder-euro.jpg) — SolidCraft, исполнение «ключ-вертушка».
Система координат: X — вдоль оси цилиндра (x = 0 — торец стороны A с ключом, x = L — торец стороны B с вертушкой, L = A + B), ось цилиндра y = z = 0,
хвостовик профиля — вниз (−Z); ось кулачка и винта M5 — на x = A.
Размеры чертежа: Ø17 (профиль), Ø15 (у лица), высота профиля 33, хвостовик шириной 10 с R5, кулачок шириной 10, угол кулачка 29°, M5, L = A + B, вертушка эллипсом.
Промер чертежа / вычислено: торцевой поясок Ø15 длиной 1,5; вылет кулачка 16 (промер 13…19), ширина лопасти 8; эллипс вертушки 20 × 31 (промер), толщина вертушки 4 (тонкая пластина) и шейка Ø5 — вычислено; окно кулачка шириной 10 вниз до перемычки с отверстием M5 Ø5 — по чертежу (на чертеже не заданы).
Запуск: python3 -I build_cyl.py <папка-выхода>   (L = 60 / 70 / 80)"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dhlib import *

OUT = sys.argv[1] if len(sys.argv) > 1 else WORK
os.makedirs(OUT, exist_ok=True)
R, TAILW, HEIGHT = 8.5, 10.0, 33.0
CAM_W, CAM_R, CAM_B, CAM_DEG = 10.0, 16.0, 8.0, 29.0
COLLAR_D, COLLAR_L = 15.0, 1.5
KNOB_X, KNOB_Z = 20.0, 31.0          # эллипс вертушки на виде сбоку — промер чертежа владельца
# Вертушка-«барашек» (thb1, 2026-12-14; База знаний «Цилиндр — подбор по толщине двери.md», раздел «Вертушка — форма»):
#   сечение на виде с торца — как у ASSA ABLOY CY110 (шестигранник: толщина 18 в середине, ~8 у концов при высоте 35 — чертёж CY110 / промер),
#   приведено к высоте 31 чертежа владельца: толщина у ступицы 16 (= ABLOY CY338: 16), у кромки 7 (вычислено 8 × 31/35);
#   ступица Ø15 (= Ø15 лица цилиндра, чертёж; у CY110 шейка ≈ Ø15,6 — промер), зазор от торца 0,5 и её длина — вычислено;
#   скругление кромки лопасти R2, торца ступицы R1, галтель ступица — лопасть R1,2 (предел SolidCraft 1,40) — вычислено.
KNOB_TH, KNOB_TT = 8.0, 3.5           # полутолщина у оси (ступица лопасти) и у концов лопасти
KNOB_HUB_D, KNOB_GAP, KNOB_HUB_L = 15.0, 0.5, 6.5
KNOB_R_RIM, KNOB_R_HUB, KNOB_R_ROOT = 2.0, 1.0, 1.2
KNOB_SEG, KNOB_HUB_SEG = 40, 32       # сегменты контура лопасти и ступицы (хорда <= 1/50 Ø15)


def euro(cx=0.0, cz=0.0):
    w, tail = TAILW / 2, HEIGHT - R
    zt = cz - math.sqrt(R * R - w * w)
    P = Path()
    P.line((cx + w, zt), (cx + w, cz - tail + w))
    P.arc_c((cx, cz - tail + w), (cx + w, cz - tail + w), (cx - w, cz - tail + w), ccw=False)
    P.line((cx - w, cz - tail + w), (cx - w, zt))
    P.arc_c((cx, cz), (cx - w, zt), (cx + w, zt), ccw=False)
    return P


def cam_outline():
    th = math.radians(CAM_DEG)
    u = (math.sin(th), -math.cos(th))             # от оси вниз и в сторону на 29° от хвостовика
    n = (-u[1], u[0])
    hub = 6.0
    k = math.sqrt(hub * hub - (CAM_B / 2) ** 2)
    def pt(a, b):
        return (a * u[0] + b * n[0], a * u[1] + b * n[1])
    A_, B_, C_, D_ = pt(k, CAM_B / 2), pt(CAM_R, CAM_B / 2), pt(CAM_R, -CAM_B / 2), pt(k, -CAM_B / 2)
    P = Path()
    P.line(A_, B_).line(B_, C_).line(C_, D_).arc_c((0, 0), D_, A_, ccw=False)
    return P


def ellipse(cx, cz, a, b, n=64):
    return poly([(cx + a * math.cos(2 * math.pi * i / n), cz + b * math.sin(2 * math.pi * i / n)) for i in range(n)])


KEYWAY = [(-5.0, -1.6), (-3.2, -1.6), (-3.2, -2.5), (-1.6, -2.5), (-1.6, -1.6), (2.0, -1.6), (2.0, 1.6), (0.0, 1.6), (0.0, 2.4), (-1.8, 2.4), (-1.8, 1.6), (-5.0, 1.6)]
WIN_TOP = -17.7        # низ окна кулачка: ниже — перемычка хвостовика с отверстием M5 (чертёж: окно шириной 10 вниз до отверстия M5)
M5_D = 5.0


def knob_section():
    """Полутолщина лопасти S(z) и её производная: дуга ступицы радиуса KNOB_TH у оси, дальше прямые грани, касательные к ней, до KNOB_TT на z = ±b.
    Возвращает (S, dS, t1) — t1 = (y, z) точки касания."""
    b, th, tt = KNOB_Z / 2, KNOB_TH, KNOB_TT
    phi = math.atan2(b, tt) - math.acos(th / math.hypot(tt, b))
    t1 = (th * math.cos(phi), th * math.sin(phi))
    k = (tt - t1[0]) / (b - t1[1])

    def S(z):
        z = abs(z)
        return math.sqrt(max(th * th - z * z, 0.0)) if z <= t1[1] else t1[0] + (z - t1[1]) * k

    def dS(z):
        sg = 1 if z >= 0 else -1
        za = abs(z)
        return sg * (-za / math.sqrt(max(th * th - za * za, 1e-9)) if za <= t1[1] else k)
    return S, dS, t1


def knob(ctx, L):
    """Вертушка-барашек: тело SolidCraft (эллипс вида сбоку ∩ сечение-шестигранник со ступицей, скругление кромки, ступица вращением, галтель)
    и сетка своим кодом из тех же размеров (контур лопасти KNOB_SEG точек, кромка — дуги R2, грани — S(z), ступица — mesh_lathe)."""
    d = ctx.d
    a, b = KNOB_X / 2, KNOB_Z / 2
    x0 = L + 2.0
    xc = x0 + a
    S, dS, t1 = knob_section()
    # 1) вид сбоку — эллипс 20 × 31 (чертёж), выдавлен по Y с запасом
    ctx.n += 1
    d.cmd.sketch.create(plane={'origin': [0, -KNOB_TH - 2, 0], 'x_dir': [0, 0, 1], 'y_dir': [1, 0, 0]}, name='sk%d' % ctx.n)
    d.cmd.sketch.ellipse(center=[0, rd(xc)], major=[rd(b), rd(xc)], minor_radius=rd(a))
    d.cmd.sketch.finish()
    d.cmd.solid.extrude(distance=rd(2 * KNOB_TH + 4), operation='new', body_name='knob')
    # 2) вид с торца — шестигранник со ступицей (CY110), пересечение
    zc = b + 1.0
    ye = S(zc)
    ctx.n += 1
    d.cmd.sketch.create(plane={'origin': [rd(L), 0, 0], 'x_dir': [0, 1, 0], 'y_dir': [0, 0, 1]}, name='sk%d' % ctx.n)
    for sy in (1, -1):
        d.cmd.sketch.line(points=[[rd(sy * ye), rd(zc)], [rd(sy * t1[0]), rd(t1[1])]])
        d.cmd.sketch.arc.three_point(start=[rd(sy * t1[0]), rd(t1[1])], end=[rd(sy * t1[0]), rd(-t1[1])], through=[rd(sy * KNOB_TH), 0])
        d.cmd.sketch.line(points=[[rd(sy * t1[0]), rd(-t1[1])], [rd(sy * ye), rd(-zc)]])
    d.cmd.sketch.line(points=[[rd(ye), rd(-zc)], [rd(-ye), rd(-zc)]])
    d.cmd.sketch.line(points=[[rd(-ye), rd(zc)], [rd(ye), rd(zc)]])
    d.cmd.sketch.finish()
    d.cmd.solid.extrude(distance=rd(KNOB_X + 4), operation='intersect', targets=['knob'])
    d.cmd.solid.fillet(edges=[[rd(xc + a), KNOB_TH, 0], [rd(xc + a), -KNOB_TH, 0]], radius=KNOB_R_RIM, body='knob')
    # 3) ступица Ø15 вращением (скруглённый торец R1) + галтель к лопасти
    hr, h0, h1, rh = KNOB_HUB_D / 2, L + KNOB_GAP, L + KNOB_GAP + KNOB_HUB_L, KNOB_R_HUB
    ctx.n += 1
    d.cmd.sketch.create(plane={'origin': [0, 0, 0], 'x_dir': [1, 0, 0], 'y_dir': [0, 1, 0]}, name='sk%d' % ctx.n)
    d.cmd.sketch.line(points=[[rd(h0), 0], [rd(h0), rd(hr - rh)]])
    d.cmd.sketch.arc.center_point(center=[rd(h0 + rh), rd(hr - rh)], start=[rd(h0), rd(hr - rh)], end=[rd(h0 + rh), rd(hr)], clockwise=True)
    d.cmd.sketch.line(points=[[rd(h0 + rh), rd(hr)], [rd(h1), rd(hr)]])
    d.cmd.sketch.line(points=[[rd(h1), rd(hr)], [rd(h1), 0]])
    d.cmd.sketch.line(points=[[rd(h1), 0], [rd(h0), 0]])
    d.cmd.sketch.finish()
    d.cmd.solid.revolve(axis='x', angle=360, operation='join', targets=['knob'], body_name='knob')
    xz = xc - a * math.sqrt(1 - (hr / b) ** 2)
    d.cmd.solid.fillet(edges=[[rd(xz), 0, rd(hr)]], radius=KNOB_R_ROOT, body='knob')
    # ---- сетка (без прореживания)
    B_ = ctx.M.body('knob')
    V, T = B_
    N, r = KNOB_SEG, KNOB_R_RIM
    K = 3                                             # дуга кромки R2: 3 звена по 30° (стрела 0,07 <= 1/50 Ø4)
    rims, faces = [], {1: [], -1: []}
    for i in range(N):
        t = 2 * math.pi * i / N                       # i = 0 и N/2 — на оси z = 0 (гребень ступицы лопасти)
        px, pz = xc + a * math.cos(t), b * math.sin(t)
        nx, nz = math.cos(t) / a, math.sin(t) / b     # наружная нормаль эллипса
        ln = math.hypot(nx, nz); nx, nz = nx / ln, nz / ln
        cx, cz = px - r * nx, pz - r * nz             # центр шара скругления (по контуру — на r внутрь)
        g = dS(cz)
        q = math.sqrt(1 + g * g)
        ring = {}
        for sy in (1, -1):
            yc = S(cz) - r * q                        # центр на r ниже грани y = S(z)
            u0 = (nx, 0.0, nz)                         # к стенке
            u1 = (0.0, 1.0 / q, -g / q)                # к грани (наружная нормаль верхней грани)
            ang = math.acos(max(-1, min(1, u0[0] * u1[0] + u0[1] * u1[1] + u0[2] * u1[2])))
            pts = []
            for k_ in range(K + 1):
                f = k_ / K
                w0, w1 = math.sin((1 - f) * ang) / math.sin(ang), math.sin(f * ang) / math.sin(ang)
                u = [w0 * u0[j] + w1 * u1[j] for j in range(3)]
                pts.append((cx + r * u[0], sy * (yc + r * u[1]), cz + r * u[2]))
            fx, fz = pts[-1][0], pts[-1][2]
            pts[-1] = (fx, sy * S(fz), fz)
            faces[sy].append((fx, fz))
            ring[sy] = pts
        rims.append(ring[-1][::-1] + ring[1])          # снизу (у грани −y) через стенку наверх
    base = len(V)
    M = len(rims[0])
    for ring in rims:
        V.extend(ring)
    for i in range(N):
        j = (i + 1) % N
        for k_ in range(M - 1):
            a0, a1, b0, b1 = base + i * M + k_, base + i * M + k_ + 1, base + j * M + k_, base + j * M + k_ + 1
            ne = ((V[a0][0] + V[b1][0]) / 2 - xc, (V[a0][1] + V[b1][1]) / 2, (V[a0][2] + V[b1][2]) / 2)   # лопасть выпуклая: наружу от её центра
            Mesh.tri(B_, a0, b0, b1, ne); Mesh.tri(B_, a0, b1, a1, ne)
    # грани лопасти: строки по точкам контура (i и N/2 − i — одна высота z, строка через гребень z = 0 — i = 0 и N/2), в строке KNOB_COLS точек
    assert N % 4 == 0
    C = 5
    for sy in (1, -1):
        last = base + (M - 1 if sy == 1 else 0)
        rows = []
        for jr in range(N // 2 + 1):
            iR, iL = (jr - N // 4) % N, (3 * N // 4 - jr) % N
            if iR == iL:
                rows.append([last + iR * M]); continue
            pR, pL = V[last + iR * M], V[last + iL * M]
            row = [last + iL * M]
            for c_ in range(1, C - 1):
                f = c_ / (C - 1)
                x_, z_ = pL[0] + (pR[0] - pL[0]) * f, pL[2] + (pR[2] - pL[2]) * f
                row.append(len(V)); V.append((x_, sy * S(z_), z_))
            row.append(last + iR * M)
            rows.append(row)
        nexp = (0, sy, 0)
        for jr in range(len(rows) - 1):
            r0, r1 = rows[jr], rows[jr + 1]
            for c_ in range(C - 1):
                if len(r0) == 1:
                    Mesh.tri(B_, r0[0], r1[c_], r1[c_ + 1], nexp)
                elif len(r1) == 1:
                    Mesh.tri(B_, r0[c_], r0[c_ + 1], r1[0], nexp)
                else:
                    Mesh.tri(B_, r0[c_], r0[c_ + 1], r1[c_ + 1], nexp); Mesh.tri(B_, r0[c_], r1[c_ + 1], r1[c_], nexp)
    # ступица: профиль (r, x) со скруглённым торцом, KNOB_HUB_SEG сегментов
    prof = [(0, h0)] + [((hr - rh) + rh * math.sin(math.pi / 2 * k_ / 3), h0 + rh - rh * math.cos(math.pi / 2 * k_ / 3)) for k_ in range(4)] + [(hr, h1), (0, h1)]
    ctx.mesh_lathe('knob', 'X', (0, 0, 0), prof, KNOB_HUB_SEG)


def build(A, B):
    L = A + B
    ctx = Ctx(OUT)
    # '+X': эскиз (u, v) = (y, z)
    ctx.prism('collarA', '+X', 0, COLLAR_L, circ((0, 0), COLLAR_D), [poly(KEYWAY)])     # торец ключа: ключевой канал глубиной 6 (промер профиля чертежа)
    ctx.prism('body', '+X', COLLAR_L, 4.5, euro(), [poly(KEYWAY)])                           # продолжение ключевого канала (глубина 6 от торца)
    ctx.prism('body', '+X', COLLAR_L + 4.5, A - 5.0 - (COLLAR_L + 4.5), euro(), op='join')    # сторона A до окна кулачка
    ctx.prism('body', '+X', A + 5.0, L - COLLAR_L - (A + 5.0), euro(), op='join')              # сторона B после окна
    # перемычка хвостовика под окном (x = A ± 5): слои по полукруглому концу R5, вертикальное отверстие M5 вдоль Z
    zc = -(HEIGHT - R) + TAILW / 2                                                               # центр R5 конца хвостовика
    ctx.prism('bridge', '+Z', zc, WIN_TOP - zc, rect(A - 5, -5, A + 5, 5), [circ((A, 0), M5_D)])
    for k in range(10):
        hw = math.sqrt(25 - (0.5 * k + 0.25) ** 2)
        if hw <= M5_D / 2 + 0.3:
            break
        ctx.prism('bridge', '+Z', zc - 0.5 * (k + 1), 0.5, rect(A - 5, -hw, A + 5, hw), [circ((A, 0), M5_D)], op='join')
    ctx.prism('collarB', '+X', L - COLLAR_L, COLLAR_L, circ((0, 0), COLLAR_D))
    ctx.prism('cam', '+X', A - CAM_W / 2, CAM_W, cam_outline())
    knob(ctx, L)
    ctx.cyl('neck', 'X', (0, 0, 0), 5.0, L, L + 3.0)
    return ctx


if __name__ == '__main__':
    for A in (30, 35, 40):
        ctx = build(A, A)
        n = 'cyl%d' % (2 * A)
        ctx.save(os.path.join(OUT, n))
        print(n, 'tris', ctx.M.tris(), {k: len(T) for k, (V, T) in ctx.M.bodies.items()})
