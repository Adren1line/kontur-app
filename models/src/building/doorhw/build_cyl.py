#!/usr/bin/env python3
"""Евроцилиндр (профильный цилиндровый механизм), чертёж владельца 2026-12-14 (scratchpad/dh1/in/6-cylinder-euro.jpg) — SolidCraft, исполнение «ключ-вертушка».
Система координат: X — вдоль оси цилиндра (x = 0 — торец стороны A с ключом, x = L — торец стороны B с вертушкой, L = A + B), ось цилиндра y = z = 0,
хвостовик профиля — вниз (−Z); ось кулачка и винта M5 — на x = A.
Размеры чертежа: Ø17 (профиль), Ø15 (у лица), высота профиля 33, хвостовик шириной 10 с R5, кулачок шириной 10, угол кулачка 29°, M5, L = A + B, вертушка эллипсом.
Промер чертежа / вычислено: торцевой поясок Ø15 длиной 1,5; вылет кулачка 16 (промер 13…19), ширина лопасти 8; окно кулачка шириной 10 вниз до перемычки с отверстием M5 Ø5 — по чертежу (на чертеже не заданы).
Вертушка (fl1, 2026-12-14) — барашек-«линза»: эллипсоид 20 × 31 (силуэт — эллипс чертежа владельца, промер) толщиной 9 у оси с утонением к кромке,
на хвостовике Ø8, сопряжённом с лопастью галтелью R2,5; у торца B — выступающий сердечник Ø13 × 1,5 с фаской 0,4 (часть neck).
Источники формы: Giesse «European profile cylinder with knob» (knob type 3 — овальная линза на шейке; чертёж: высота вертушки 29, вылет от торца 20),
ASSA ABLOY CY110 (чертёж: вертушка 18 × 35 / 42, блок 14,5 вдоль оси). Толщина 9, хвостовик Ø8, галтель R2,5 — оценка по фото Giesse (размерных линий нет).
Тело SolidCraft: сфера → масштаб (эллипсоид) + цилиндр + solid.fillet; сетка — те же поверхности, снятые лучами от оси с точной выгрузки SolidCraft
(хорда 0,02) на регулярную сетку строк (40 точек в строке, строки по углу эллипса) — без прореживания.
Запуск: python3 -I build_cyl.py <папка-выхода>   (L = 60 / 70 / 80)"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dhlib import *

OUT = sys.argv[1] if len(sys.argv) > 1 else WORK
os.makedirs(OUT, exist_ok=True)
R, TAILW, HEIGHT = 8.5, 10.0, 33.0
CAM_W, CAM_R, CAM_B, CAM_DEG = 10.0, 16.0, 8.0, 29.0
COLLAR_D, COLLAR_L = 15.0, 1.5
KNOB_X, KNOB_Z, KNOB_T = 20.0, 31.0, 9.0       # эллипс 20 × 31 — промер чертежа владельца; толщина 9 — оценка по фото Giesse (knob type 3)
KNOB_GAP = 2.0                                 # от торца B до начала эллипса (промер чертежа владельца)
SHANK_D, KNOB_FILLET = 8.0, 2.5                # хвостовик вертушки и галтель к лопасти — оценка по фото
PLUG_D, PLUG_L, PLUG_CH = 13.0, 1.5, 0.4       # выступающий сердечник: Ø13 — промер чертежа Giesse; вылет 1,5 и фаска 0,4 — оценка
KNOB_N, KNOB_ROWS = 40, 17                     # сетка вертушки: точек в строке и строк по лопасти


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


def knob(ctx, L):
    """Вертушка-барашек: тело SolidCraft (эллипсоид + хвостовик + галтель) и сетка по строкам, снятая с его точной выгрузки."""
    import numpy as np
    d = ctx.d
    a, b, c = KNOB_X / 2, KNOB_Z / 2, KNOB_T / 2
    xc = L + KNOB_GAP + a
    x0 = L + PLUG_L - 0.05                                  # сетка — от сердечника (хвостовик в SolidCraft идёт от торца B сквозь сердечник: иначе галтель R2,5 не помещается)
    d.cmd.solid.sphere(radius=1, center=[0, 0, 0], body_name='knob')
    d.cmd.solid.scale(bodies=['knob'], factors=[a, c, b], origin=[0, 0, 0])
    d.cmd.solid.move(bodies=['knob'], translate=[xc, 0, 0])
    d.cmd.solid.cylinder(diameter=SHANK_D, height=a, base=[L, 0, 0], axis='X', operation='new', body_name='knobShank')
    d.cmd.solid.combine(target='knob', tools=['knobShank'], operation='join')
    rs = SHANK_D / 2
    xe = xc - a * math.sqrt(1 - (rs / b) ** 2)              # где хвостовик входит в лопасть в плоскости y = 0
    d.cmd.solid.fillet(edges=[[rd(xe), 0, rs]], radius=KNOB_FILLET, body='knob')
    fine = os.path.join(OUT, '_knob_fine.obj')
    d.cmd.file.export_obj(path=fine, bodies=['knob'], chord=0.02)
    V, T = read_obj(fine)
    os.remove(fine)
    rows = []
    xs = [x0, x0 + 0.5 * (L + KNOB_GAP - x0) + 0.2]
    f0 = math.acos(min(1.0, (xc - (L + KNOB_GAP + 0.18)) / a))
    xs += [xc - a * math.cos(f0 + (math.pi - f0) * k / KNOB_ROWS) for k in range(KNOB_ROWS)]
    for x in xs:
        t_ = min(1.0, max(0.0, (x - x0) / 6.5))
        t_ = t_ * t_ * (3 - 2 * t_)
        k_ = 1.0 + (c / b - 1.0) * t_                        # у хвостовика строка равномерна по углу, на лопасти — по параметру эллипса сечения
        R = []
        for j in range(KNOB_N):
            t = 2 * math.pi * j / KNOB_N
            th = math.atan2(k_ * math.sin(t), math.cos(t))
            r = ray_radius(V, T, x, math.sin(th), math.cos(th))
            R.append((x, r * math.sin(th), r * math.cos(th)))
        rows.append(R)
    rows.append([(xc + a, 0.0, 0.0)])                       # полюс лопасти
    ctx.grid('knob', rows)


def build(A, B):
    L = A + B
    ctx = Ctx2(OUT)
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
    # сердечник у торца B (часть neck): тело вращения с фаской
    ctx.lathe('neck', 'X', (0, 0, 0), [(0, L), (PLUG_D / 2, L), (PLUG_D / 2, L + PLUG_L - PLUG_CH), (PLUG_D / 2 - PLUG_CH, L + PLUG_L), (0, L + PLUG_L)], segs=40)
    knob(ctx, L)
    return ctx


if __name__ == '__main__':
    for A in (30, 35, 40):
        ctx = build(A, A)
        n = 'cyl%d' % (2 * A)
        ctx.save(os.path.join(OUT, n))
        print(n, 'tris', ctx.M.tris(), {k: len(T) for k, (V, T) in ctx.M.bodies.items()})
