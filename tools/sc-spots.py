#!/usr/bin/env python3
"""Споты «Контура»: три условные модели «по типоразмеру» в SolidCraft + лёгкая сетка для библиотеки (sp1, 2026-12-25).

  spot-recessed-85  — точечный встраиваемый Ø85 × 94 с двумя пружинными лапками (lspot);
  spot-surface-80   — накладной цилиндр Ø80 × 84 (lspotS);
  spot-hidden-105   — корпус скрытого монтажа для натяжного потолка 105,4 × 108,5 × 62 с двумя кронштейнами к перекрытию (lspotH).

Гипсовый светильник (lspotG) здесь не строится и не меняется — запрет владельца.

Один набор размеров даёт два выхода: тела SolidCraft (эскиз сечения + revolve / extrude; source.sc и STEP владельцу) и сетку своим кодом
из тех же контуров (фиксированные сегменты, скрытые грани не строятся, три ступени детализации: части `…`, `m_…`, `f_…`).

Источник каждого числа — пометка в строке:
  «таблица»  — таблица размеров производителя (База знаний «10 Производители/Споты — размеры и лапки.md»);
  «промер»   — промер чертежа производителя (пиксели → доли табличного размера);
  «оценка»   — по фото / схеме инструкции, чисел в документах нет;
  «решение»  — выбрано при моделировании (сетка, зазор).

Оси Контура: Z вверх, начало — ось светильника на плоскости потолка (лицо листа / полотна); лапки стоят по оси X (±X).
Запуск: python3 -B tools/sc-spots.py [--mesh] [папка STEP]     (--mesh — только сетка, без SolidCraft)
"""
import json
import math
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, 'models', 'src', 'building', 'doorhw'))
import dhlib as D  # noqa: E402

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
MESH_ONLY = '--mesh' in sys.argv
OUT = os.path.join(ROOT, 'models', 'src', 'electrical', 'spot')
STEP_DIR = ARGS[0] if ARGS else os.path.join(ROOT, 'shots')
WORK = '/home/claude/sc/sp1'
rd = D.rd
PI = math.pi

# ================================================================ размеры, мм
# ---- встраиваемый (lspot)
RA = 85.0 / 2      # наружный радиус рамки — таблица A = 85
RH = 94.0          # полная высота — таблица B = 94 (от низа рамки до верха рёбер)
RD = 69.0 / 2      # световое отверстие рамки — таблица D = 69 (на чертеже выноски D идут к внутренней кромке рамки)
RC = 73.0 / 2      # корпус над рамкой у потолка — таблица C = 73 (привязка в тексте не названа: «уточнить»; вырез 75–78 — проходит)
R_CUT = 75.0       # вырез — таблица «Cutout Ø75–78»
RIM_T = 2.5        # толщина рамки — оценка по фото («тонкая рамка»)
RIM_F = 1.2        # скругление наружной кромки рамки — оценка
LIP_F = 1.0        # скругление кромки светового отверстия — оценка
HB_R1 = 32.0       # корпус рамки у радиатора, радиус — промер (Ø63,6)
HB_H = 34.0        # высота корпуса рамки над потолком — промер (34,5)
RING_R = 32.5      # пояс радиатора — оценка (на 0,5 шире корпуса)
RING_H = 4.0       # высота пояса — оценка
FIN_N = 24         # рёбер — промер (12 на видимой половине)
FIN_T = 1.6        # толщина ребра — оценка
FIN_R0 = 32.0      # рёбра у пояса, радиус — промер (Ø65)
FIN_R1 = 30.0      # рёбра у верха, радиус — промер (Ø60)
CORE_R = 12.0      # сердечник радиатора — оценка
RZ = RH - RIM_T    # верх рёбер над плоскостью потолка (91,5)
LENS_Z = 33.0      # линза в глубине: у основания радиатора — оценка по фото
LENS_RO = 16.0     # верх антибликового конуса — оценка по фото
LENS_R = 14.5      # линза — оценка по фото
GROOVE = 0.7       # теневой шов между рамкой и антибликовым конусом — оценка по фото
# лапка: кронштейн на поясе радиатора, ось, пружина кручения, плоская лапка с загибом — форма по чертежу и фото, числа — промер / оценка
PIV_R = 35.5       # ось лапки от оси спота — промер (по осям 75,3 → с ушком Ø75, проходит в вырез 75–78)
PIV_Z = 37.5       # ось лапки над плоскостью потолка — промер (40 от низа рамки)
EAR_R = 2.0        # радиус ушка кронштейна — решение (наружу 37,5 = вырез / 2)
PIN_R = 1.0        # ось Ø2 — оценка
BR_T = 0.8         # лист кронштейна — оценка
BR_W = 11.2        # ширина кронштейна между ушками по наружным граням — оценка
ARM_T = 0.6        # лист лапки — оценка
ARM_W = 9.0        # ширина лапки — оценка по фото
ARM_L = 44.0       # от оси до центра загиба — промер (45 до конца лапки)
ARM_E = 1.3        # радиус петли лапки вокруг оси (по средней линии) — решение (ось 1,0 + пол-листа)
ARM_B = 2.5        # радиус загиба конца по средней линии — оценка
ARM_BA = 65.0      # угол загиба, град — оценка
ARM_TAIL = 5.0     # хвост после загиба — оценка
ARM_WIN = 3.4      # окно под пружину от оси вдоль лапки — решение
COIL_R = 2.2       # наружный радиус витков пружины: ось Ø2 + зазор + проволока 1,0 — оценка
COIL_N = 4         # витков — оценка
COIL_P = 1.25      # шаг витков (проволока 1,0) — оценка
WIRE_R = 0.6       # ус пружины в сетке (проволока 1,0 показана толще, чтобы читалась) — решение
POSE_TH = 12.5     # лист, под который лапка стоит в STEP (в программе угол считается по листу потолка)
FREE_A = 68.0      # угол свободной лапки (без потолка), град от горизонта вниз — решение
CAB_R = 2.6        # кабель Ø5,2 — оценка
DRV = (62.0, 36.0, 22.0)  # драйвер: длина, ширина, высота — оценка (в документах производителя размеров нет)
DRV_Y = 118.0      # центр драйвера от оси спота (+Y) — решение: за концом лапки, лежит на листе

# ---- накладной (lspotS)
SA = 80.0 / 2      # корпус — источник: Ø80
SH = 84.0          # высота — источник: 84
S_PL_R = 36.0      # монтажная пластина — оценка
S_PL_T = 3.0       # толщина пластины (чашки) — оценка
S_GAP = 2.0        # теневой шов — оценка
S_NECK_R = 34.0    # шейка в теневом шве — оценка
S_WALL = 2.0       # стенка корпуса — оценка
S_F = 1.5          # скругление нижней кромки — оценка
S_LENS_R = 25.0    # лампа GU10 Ø50 — источник «под GU10»
S_DEPTH = 28.0     # утопление лампы от низа корпуса — оценка
S_SCREW_Z = 9.0    # стопорные винты от потолка — оценка
S_ZSPLIT = -40.0   # выше этой отметки корпус не растягивается (высота — свойство элемента)

# ---- скрытый для натяжного (lspotH); z = 0 — плоскость полотна (наружное дно стакана), фланец вверху у перекрытия
HW = 105.4         # восьмиугольный фланец по граням — таблица W = 105,4
HL = 108.5         # с пазовым выступом — таблица L = 108,5
HH = 62.0          # высота — таблица H = 62
H_FL = 18.1        # высота фланца — промер (94 px из 322)
H_R0 = 45.2        # стакан у дна, радиус — промер (Ø90,4)
H_R1 = 48.35       # стакан у фланца, радиус — промер (Ø96,7)
H_F = 4.5          # скругление дна — промер
H_WALL = 2.0       # стенка — оценка
H_BOT = 6.0        # толщина дна с посадкой суппорта — оценка
H_S1 = 64.8 / 2    # посадка суппорта — промер (кольцо Ø64,8)
H_S2 = 54.5 / 2    # ступень — промер (Ø54,5)
H_S3 = 45.2 / 2    # сквозное отверстие — промер (Ø45,2)
H_KEY_W = 22.0     # ширина пазового выступа — промер
H_KEY = HL - HW    # вылет выступа (3,1) — таблица (108,5 − 105,4)
H_MOD_R = 25.0     # модуль Ø50 — источник «под LED-модули D50»
H_MOD_H = 40.0     # высота модуля — источник (схема дополнительных материалов: 40 / 42)
H_SUP_R = 32.0     # фланец суппорта — по посадке Ø64,8 с зазором 0,4
H_SUP_I = 26.0     # отверстие суппорта — оценка (модуль Ø50 + кромка)
H_LENS_Z = 6.0     # линза модуля над плоскостью полотна — оценка
H_BR_W = 16.0      # ширина кронштейна — оценка по схеме
H_BR_T = 1.0       # лист кронштейна — оценка
H_BR_FOOT = 22.0   # полка кронштейна на перекрытии — оценка
H_BR_Z0 = 46.0     # низ стойки кронштейна — оценка
H_BR_TOP = 66.0    # верх полки (перекрытие) в модели: зазор полотно — перекрытие 66; в программе стойка тянется до перекрытия
H_BR_SPLIT = 60.0  # выше этой отметки кронштейн сдвигается вместе с перекрытием


# ================================================================ сетка
class Mesh(D.Mesh):
    """Сетка частей: обмотка по ожидаемой нормали (D.Mesh.tri). Скрытые грани не строятся — материалы программы двусторонние."""

    def fr(self, o=(0, 0, 0), e1=(1, 0, 0), e2=(0, 1, 0), e3=(0, 0, 1)):
        return (lambda a, b, c: tuple(o[i] + a * e1[i] + b * e2[i] + c * e3[i] for i in range(3)),
                lambda a, b, c: tuple(a * e1[i] + b * e2[i] + c * e3[i] for i in range(3)))

    def lathe(self, name, prof, N, F=None, a0=0.0):
        """Поверхность вращения открытого профиля [(радиус, вдоль оси)]: видимая сторона — справа по ходу профиля."""
        P, Nv = F or self.fr()
        B = self.body(name)
        V = B[0]
        rings = []
        for (r, z) in prof:
            if r < 1e-6:
                rings.append([len(V)])
                V.append(P(0, 0, z))
            else:
                rings.append(list(range(len(V), len(V) + N)))
                for k in range(N):
                    t = a0 + 2 * PI * k / N
                    V.append(P(r * math.cos(t), r * math.sin(t), z))
        for i in range(len(prof) - 1):
            dr, dz = prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]
            A, Q = rings[i], rings[i + 1]
            if len(A) == 1 and len(Q) == 1:
                continue
            for k in range(N):
                k2 = (k + 1) % N
                tm = a0 + 2 * PI * (k + 0.5) / N
                n = Nv(dz * math.cos(tm), dz * math.sin(tm), -dr)
                if len(A) == 1:
                    D.Mesh.tri(B, A[0], Q[k], Q[k2], n)
                elif len(Q) == 1:
                    D.Mesh.tri(B, A[k], A[k2], Q[0], n)
                else:
                    D.Mesh.tri(B, A[k], A[k2], Q[k2], n)
                    D.Mesh.tri(B, A[k], Q[k2], Q[k], n)

    def fan(self, name, pts, n):
        """Выпуклый многоугольник (точки 3D) веером."""
        B = self.body(name)
        b = len(B[0])
        B[0].extend(pts)
        for i in range(1, len(pts) - 1):
            D.Mesh.tri(B, b, b + i, b + i + 1, n)

    def quad(self, name, a, b, c, d, n):
        self.fan(name, [a, b, c, d], n)

    def box(self, name, lo, hi, skip=()):
        """Коробка lo…hi; skip — грани, которые не строятся ('z-' — низ)."""
        (x0, y0, z0), (x1, y1, z1) = lo, hi
        F = {'x-': ([(x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)], (-1, 0, 0)), 'x+': ([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0)),
             'y-': ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)), 'y+': ([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0)),
             'z-': ([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1)), 'z+': ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1))}
        for k, (p, n) in F.items():
            if k not in skip:
                self.fan(name, p, n)

    def rbox(self, name, lo, hi, r, ch):
        """Коробка вдоль Y со скруглёнными продольными рёбрами (радиус r) и фасками ch на торцах; замкнутая."""
        (x0, y0, z0), (x1, y1, z1) = lo, hi
        def ring(d):
            out = []
            for cx, cz, a0 in ((x1 - r, z1 - r, 0), (x0 + r, z1 - r, 90), (x0 + r, z0 + r, 180), (x1 - r, z0 + r, 270)):
                for k in range(4):
                    a = math.radians(a0 + 30 * k)
                    out.append((cx + (r - d) * math.cos(a), cz + (r - d) * math.sin(a)))
            return out
        R0, R1 = ring(0), ring(ch)
        secs = [(y0, R1), (y0 + ch, R0), (y1 - ch, R0), (y1, R1)]
        n = len(R0)
        cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        for (ya, A), (yb, Bq) in zip(secs[:-1], secs[1:]):
            for k in range(n):
                k2 = (k + 1) % n
                nrm = ((A[k][0] + A[k2][0]) / 2 - cx, (ya - yb) * 0.0, (A[k][1] + A[k2][1]) / 2 - cz)
                self.quad(name, (A[k][0], ya, A[k][1]), (A[k2][0], ya, A[k2][1]), (Bq[k2][0], yb, Bq[k2][1]), (Bq[k][0], yb, Bq[k][1]), nrm)
        self.fan(name, [(u, y0, w) for u, w in R1], (0, -1, 0))
        self.fan(name, [(u, y1, w) for u, w in R1], (0, 1, 0))

    def band(self, name, path, v0, v1, F, side=1):
        """Лист одной поверхностью: ломаная path в (u, w) протянута вдоль v от v0 до v1; F — рамка (u, v, w) -> мир."""
        P, Nv = F
        for i in range(len(path) - 1):
            (u0, w0), (u1, w1) = path[i], path[i + 1]
            n = Nv(side * (w1 - w0), 0, -side * (u1 - u0))
            self.quad(name, P(u0, v0, w0), P(u1, v0, w1), P(u1, v1, w1), P(u0, v1, w0), n)

    def tube(self, name, pts, r, n=6, caps=(False, False)):
        """Трубка радиуса r по ломаной pts (3D), n граней."""
        B = self.body(name)
        V = B[0]
        m = len(pts)
        tang = []
        for i in range(m):
            a, b = pts[max(0, i - 1)], pts[min(m - 1, i + 1)]
            t = [b[k] - a[k] for k in range(3)]
            L = math.sqrt(sum(x * x for x in t))
            tang.append([x / L for x in t])
        ref = [0, 0, 1] if abs(tang[0][2]) < 0.9 else [1, 0, 0]
        rings = []
        for i in range(m):
            t = tang[i]
            e1 = D.cross(t, ref)
            L = math.sqrt(sum(x * x for x in e1))
            e1 = [x / L for x in e1]
            e2 = D.cross(t, e1)
            ref = D.cross(e1, t)
            rings.append(list(range(len(V), len(V) + n)))
            for k in range(n):
                a = 2 * PI * k / n
                V.append(tuple(pts[i][q] + r * (math.cos(a) * e1[q] + math.sin(a) * e2[q]) for q in range(3)))
        for i in range(m - 1):
            for k in range(n):
                k2 = (k + 1) % n
                e = [V[rings[i][k]][q] + V[rings[i][k2]][q] - 2 * pts[i][q] for q in range(3)]
                D.Mesh.tri(B, rings[i][k], rings[i][k2], rings[i + 1][k2], e)
                D.Mesh.tri(B, rings[i][k], rings[i + 1][k2], rings[i + 1][k], e)
        for end, on in ((0, caps[0]), (m - 1, caps[1])):
            if on:
                nrm = [-x for x in tang[0]] if end == 0 else tang[-1]
                for k in range(1, n - 1):
                    D.Mesh.tri(B, rings[end][0], rings[end][k], rings[end][k + 1], nrm)


def arc(c, r, a0, a1, n):
    """n звеньев дуги (град) — точки (u, w)."""
    return [(c[0] + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), c[1] + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def rot2(p, a):
    """Поворот точки (s, t) лапки вокруг оси на угол a (град) вниз."""
    c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
    return (p[0] * c + p[1] * s, -p[0] * s + p[1] * c)


# ================================================================ SolidCraft
class SC:
    """Тела SolidCraft (или ничего при --mesh)."""

    def __init__(self):
        self.d = None
        self.n = 0
        if not MESH_ONLY:
            import solidcraft as sc
            os.makedirs(WORK, exist_ok=True)
            self.d = sc.headless(allow_paths=[WORK])

    def sketch(self, origin, xd, yd, paths):
        self.n += 1
        nm = 'sk%d' % self.n
        self.d.cmd.sketch.create(plane={'origin': [rd(v) for v in origin], 'x_dir': list(xd), 'y_dir': list(yd)}, name=nm)
        for p in paths:
            p.emit(self.d)
        self.d.cmd.sketch.finish()
        return nm

    def turn(self, name, path):
        """Тело вращения вокруг Z: контур (r, z) с дугами."""
        if not self.d:
            return
        self.sketch((0, 0, 0), (1, 0, 0), (0, 0, 1), [path])
        self.d.cmd.solid.revolve(axis='y', angle=360, operation='new', body_name=name)

    def prism(self, name, origin, xd, yd, paths, dist):
        """Выдавливание контуров эскиза на плоскости (origin, xd, yd) на dist по нормали xd × yd."""
        if not self.d:
            return
        self.sketch(origin, xd, yd, paths)
        self.d.cmd.solid.extrude(distance=rd(dist), operation='new', body_name=name)

    def cyl(self, name, base, axis, dia, h):
        if self.d:
            self.d.cmd.solid.cylinder(diameter=rd(dia), height=rd(h), base=[rd(v) for v in base], axis=list(axis), operation='new', body_name=name)

    def join(self, target, tools):
        if self.d and tools:
            self.d.cmd.solid.combine(target=target, tools=list(tools), operation='join', touching='one_body')

    def volumes(self):
        r = self.d.cmd.inspect.measure()
        bl = r.get('bodies', r) if isinstance(r, dict) else r
        return {(b.get('name') or b.get('body')): b.get('volume_mm3') for b in bl}

    def save(self, base):
        self.d.cmd.file.save_as(path=base + '.sc')
        self.d.cmd.file.export(path=base + '.step', format='step')


def strip_path(center, t):
    """Замкнутый контур листа толщиной t по средней линии center [(u, w)]."""
    left, right = [], []
    n = len(center)
    for i in range(n):
        a, b = center[max(0, i - 1)], center[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy)
        nx, ny = -dy / L * t / 2, dx / L * t / 2
        left.append((center[i][0] + nx, center[i][1] + ny))
        right.append((center[i][0] - nx, center[i][1] - ny))
    return D.poly(left + right[::-1])


# ================================================================ 1. встраиваемый
def arm_center(fine=False):
    """Средняя линия лапки в осях лапки (s — от оси наружу, t — вверх), исходное положение — горизонтально."""
    k = 3 if fine else 2
    eye = arc((0, 0), ARM_E + 0.02, 150, 270, 3 * k)
    cb = (ARM_L, -ARM_E + ARM_B)
    bend = arc(cb, ARM_B, -90, -90 + ARM_BA, 3 * k)
    a = math.radians(ARM_BA)
    tail = (bend[-1][0] + ARM_TAIL * math.cos(a), bend[-1][1] + ARM_TAIL * math.sin(a))
    return eye, bend, tail


def arm_angle(th):
    """Угол лапки (град вниз от горизонта), при котором загиб лежит на листе толщиной th."""
    cz, rc = -ARM_E + ARM_B, ARM_B + ARM_T / 2
    k = PIV_Z - th - rc
    R = math.hypot(ARM_L, cz)
    return math.degrees(math.atan2(cz, ARM_L) + math.asin(max(-1, min(1, k / R))))


def recessed(sc, M):
    Z = (0, 0, 0)
    cone_top = (LENS_RO, LENS_Z)
    z0 = HB_H + RING_H
    fin_side = [(CORE_R, z0), (FIN_R0, z0), (FIN_R1, RZ - 4), (FIN_R1 - 4, RZ), (CORE_R, RZ)]
    if sc.d:
        outer = [(RA, 0), (RC, 0), (RC, 6), (HB_R1, 28), (HB_R1, HB_H), (LENS_RO, HB_H), cone_top,
                 (RD, -RIM_T), (RA, -RIM_T)]
        sc.turn('Ramka', D.rpoly(outer, [0, 0, 8, 10, 0, 0, 0, LIP_F, RIM_F]))
        sc.turn('Linza', D.poly([(0, LENS_Z), (LENS_R, LENS_Z), (LENS_R, HB_H), (0, HB_H)]))
        sc.turn('KolcoLinzy', D.poly([(LENS_R, LENS_Z), (LENS_RO, LENS_Z), (LENS_RO, HB_H), (LENS_R, HB_H)]))
        sc.turn('Radiator', D.poly([(0, HB_H), (RING_R, HB_H), (RING_R, z0), (CORE_R, z0), (CORE_R, RZ), (0, RZ)]))
        fins = []
        for i in range(FIN_N):
            a = 2 * PI * i / FIN_N
            er, et = (math.cos(a), math.sin(a), 0), (-math.sin(a), math.cos(a), 0)
            prof = D.poly([(CORE_R - 0.5, z0 - 0.5), (FIN_R0, z0 - 0.5)] + fin_side[1:4] + [(CORE_R - 0.5, RZ)])
            sc.prism('Rebro%02d' % i, tuple(et[k] * FIN_T / 2 for k in range(3)), er, (0, 0, 1), [prof], FIN_T)  # нормаль er × z = −et
            fins.append('Rebro%02d' % i)
        sc.join('Radiator', fins)
    # ---------- сетка: рамка (видна снизу), конус, линза, корпус над потолком, радиатор
    lip = (RD + 0.3, -RIM_T + 0.7)
    rim = [lip] + arc((RD + LIP_F, -RIM_T + LIP_F), LIP_F, -135, -90, 2)[1:] + [(RA - RIM_F, -RIM_T)] + arc((RA - RIM_F, -RIM_T + RIM_F), RIM_F, -90, 0, 3)[1:] + [(RA, 0)]
    M.lathe('rim', rim, 48)
    # теневой шов: тёмная канавка между кромкой рамки и конусом
    gr = (RD - GROOVE + 0.3, -RIM_T + 0.7 + GROOVE * 1.6)
    M.lathe('groove', [gr, (RD + 0.3, -RIM_T + 0.7 + GROOVE * 1.6), lip], 48)
    M.lathe('refl', [cone_top, ((cone_top[0] + gr[0]) / 2 - 0.6, (cone_top[1] + gr[1]) / 2), gr], 48)
    M.lathe('ring', [(LENS_R, LENS_Z), (LENS_RO, LENS_Z)], 32)
    M.lathe('lens', [(0, LENS_Z), (LENS_R, LENS_Z)], 32)
    M.lathe('body', [(RC, 0), (RC, 5), (35.4, 12), (33.4, 21), (HB_R1, 28), (HB_R1, HB_H)], 32)
    M.lathe('sink', [(RING_R, HB_H), (RING_R, z0), (CORE_R, z0)], 32)
    M.lathe('sink', [(CORE_R, z0), (CORE_R, RZ), (0, RZ)], 24)
    for i in range(FIN_N):
        a = 2 * PI * i / FIN_N
        P, Nv = M.fr(Z, (math.cos(a), math.sin(a), 0), (-math.sin(a), math.cos(a), 0), (0, 0, 1))
        h = FIN_T / 2
        for sg in (-1, 1):
            M.fan('fins', [P(u, sg * h, w) for u, w in fin_side], Nv(0, sg, 0))
        for (u0, w0), (u1, w1) in zip(fin_side[1:4], fin_side[2:5]):
            M.quad('fins', P(u0, -h, w0), P(u1, -h, w1), P(u1, h, w1), P(u0, h, w0), Nv(w1 - w0 + 0.01, 0, u0 - u1))
    # ---------- лапки: i = 1 (+X), 2 (−X)
    eye, bend, tail = arm_center()
    A0 = arm_angle(POSE_TH)
    y0 = -COIL_N * COIL_P / 2
    for i, sx in ((1, 1), (2, -1)):
        P, Nv = M.fr(Z, (sx, 0, 0), (0, sx, 0), (0, 0, 1))
        nm = 'brk%d' % i
        ub = RING_R + BR_T   # наружная грань спинки: спинка касается пояса
        hw = BR_W / 2
        M.quad(nm, P(ub, -hw, RING_H + HB_H - 9), P(ub, hw, RING_H + HB_H - 9), P(ub, hw, PIV_Z + EAR_R), P(ub, -hw, PIV_Z + EAR_R), Nv(1, 0, 0))
        ear = [(ub, PIV_Z - EAR_R)] + arc((PIV_R, PIV_Z), EAR_R, -90, 90, 4) + [(ub, PIV_Z + EAR_R)]
        for sg in (-1, 1):
            M.fan(nm, [P(u, sg * (hw - BR_T / 2), w) for u, w in ear], Nv(0, sg, 0))
        M.tube('pin%d' % i, [P(PIV_R, -hw - 0.6, PIV_Z), P(PIV_R, hw + 0.6, PIV_Z)], PIN_R, 10, (True, True))
        prof = []
        for q in range(COIL_N):
            prof += [(COIL_R - 0.7, y0 + q * COIL_P), (COIL_R, y0 + (q + 0.5) * COIL_P)]
        prof.append((COIL_R - 0.7, y0 + COIL_N * COIL_P))
        M.lathe('coil%d' % i, prof, 10, M.fr(P(PIV_R, 0, PIV_Z), Nv(0, 0, 1), Nv(1, 0, 0), Nv(0, 1, 0)))
        M.tube('coil%d' % i, [P(PIV_R - 0.4, y0 + 0.5, PIV_Z - COIL_R + 0.5), P(ub + WIRE_R, y0 + 0.5, PIV_Z - 4.5), P(ub + WIRE_R, y0 + 0.5, PIV_Z - 8)], WIRE_R, 6, (False, True))
        am = 'arm%d' % i
        FA = ((lambda s, v, t, P=P: P(PIV_R + s, v, PIV_Z + t)), Nv)
        hw2 = ARM_W / 2
        gap = COIL_N * COIL_P / 2 + 0.4
        for v0, v1 in ((-hw2, -gap), (gap, hw2)):
            M.band(am, eye + [(ARM_WIN, -ARM_E)], v0, v1, FA, -1)
        M.band(am, [(ARM_WIN, -ARM_E), (ARM_L, -ARM_E)] + bend[1:] + [tail], -hw2, hw2, FA, -1)
        zt = -ARM_E + ARM_T / 2 + WIRE_R
        yw = -y0 - 0.5
        M.tube(am, [FA[0](0.3, yw, COIL_R - 0.5), FA[0](ARM_WIN + 1.5, yw, zt), FA[0](ARM_WIN + 13, yw, zt), FA[0](ARM_WIN + 14.5, yw, zt - 1.2)], WIRE_R, 6, (False, True))
        M.band('m_arm%d' % i, [(0, 0), (ARM_L, -ARM_E), tail], -hw2, hw2, FA, -1)
        if sc.d:
            ex, ey, ez = (sx, 0, 0), (0, sx, 0), (0, 0, 1)

            def pl(v, ey=ey):   # плоскость (радиус, z): нормаль ex × ez = −ey, начало на грани +v
                return tuple(ey[k] * v for k in range(3))
            earp = D.Path()
            earp.line((ub - BR_T, PIV_Z - EAR_R), (PIV_R, PIV_Z - EAR_R)).arc_c((PIV_R, PIV_Z), (PIV_R, PIV_Z - EAR_R), (PIV_R, PIV_Z + EAR_R), True)
            earp.line((PIV_R, PIV_Z + EAR_R), (ub - BR_T, PIV_Z + EAR_R)).line((ub - BR_T, PIV_Z + EAR_R), (ub - BR_T, PIV_Z - EAR_R))
            kn = 'Kronshtein%d' % i
            sc.prism(kn, pl(hw), ex, ez, [D.rect(ub - BR_T, RING_H + HB_H - 9, ub, PIV_Z + EAR_R)], BR_W)
            hole = D.circ((PIV_R, PIV_Z), 2 * PIN_R)
            sc.prism(kn + 'a', pl(hw), ex, ez, [earp, hole], BR_T)
            sc.prism(kn + 'b', pl(-hw + BR_T), ex, ez, [earp, hole], BR_T)
            sc.join(kn, [kn + 'a', kn + 'b'])
            sc.cyl('Os%d' % i, (sx * PIV_R, -sx * (hw + 0.6), PIV_Z), ey, 2 * PIN_R, BR_W + 1.2)
            try:
                sc.d.cmd.solid.coil(diameter=rd(2 * COIL_R - 1.0), revolutions=COIL_N - 1, pitch=COIL_P, section_size=1.0, section='circular', section_position='center',
                                    base=[rd(sx * PIV_R), rd(sx * (y0 + 0.5)), rd(PIV_Z)], axis=list(ey), operation='new', body_name='Pruzhina%d' % i)
            except Exception as e:  # noqa: BLE001
                print('  пружина: solid.coil не построена (%s) — втулка' % str(e)[:160])
                sc.cyl('Pruzhina%d' % i, (sx * PIV_R, sx * y0, PIV_Z), ey, 2 * COIL_R, COIL_N * COIL_P)
            eyf, bf, tf = arm_center(True)
            def at(c):
                return strip_path([(PIV_R + q[0], PIV_Z + q[1]) for q in (rot2(p, A0) for p in c)], ARM_T)
            ln = 'Lapka%d' % i
            sc.prism(ln, pl(hw2), ex, ez, [at([(ARM_WIN - 0.3, -ARM_E), (ARM_L, -ARM_E)] + bf[1:] + [tf])], ARM_W)
            sc.prism(ln + 'a', pl(hw2), ex, ez, [at(eyf + [(ARM_WIN, -ARM_E)])], hw2 - gap)
            sc.prism(ln + 'b', pl(-gap), ex, ez, [at(eyf + [(ARM_WIN, -ARM_E)])], hw2 - gap)
            sc.join(ln, [ln + 'a', ln + 'b'])
    # ---------- вывод провода (+Y) и драйвер на листе: провод из радиатора дугой вниз в торец драйвера
    dl, dw, dh = DRV
    zc = POSE_TH + dh / 2
    cab = [(0, 31.5, 62), (0, 40, 62)] + [(0, 40 + 16 * math.sin(math.radians(a)), 46 + 16 * math.cos(math.radians(a))) for a in (22, 45, 68)] + [(0, 60, 40)] + \
        [(0, 76 - 12 * math.sin(math.radians(a)), zc + 12 - 12 * math.cos(math.radians(a))) for a in (60, 30, 0)] + [(0, DRV_Y - dl / 2, zc)]
    M.tube('wire', cab + [(0, DRV_Y - dl / 2 + 3, POSE_TH + dh / 2)], CAB_R, 10)
    M.rbox('driver', (-dw / 2, DRV_Y - dl / 2, POSE_TH), (dw / 2, DRV_Y + dl / 2, POSE_TH + dh), 3.0, 1.5)
    # ввод кабеля: втулка на торце драйвера; сетевой кабель из другого торца
    M.lathe('wire', [(CAB_R + 1.2, 0), (CAB_R + 1.2, 4), (CAB_R, 4)], 10, M.fr((0, DRV_Y - dl / 2, POSE_TH + dh / 2), (1, 0, 0), (0, 0, 1), (0, -1, 0)))
    M.tube('wire', [(0, DRV_Y + dl / 2 - 3, POSE_TH + dh / 2), (0, DRV_Y + dl / 2 + 30, POSE_TH + dh / 2)], CAB_R, 10, (False, True))
    if sc.d:
        sc.prism('Driver', (0, DRV_Y - dl / 2, 0), (1, 0, 0), (0, 0, 1), [D.rrect(-dw / 2, POSE_TH, dw / 2, POSE_TH + dh, 3)], -dl)
        try:
            sc.d.cmd.sketch.create(plane={'origin': [0, 0, 0], 'x_dir': [0, 1, 0], 'y_dir': [0, 0, 1]}, name='kab')
            cur = []
            for a, b in zip(cab[:-1], cab[1:]):
                r = sc.d.cmd.sketch.line(points=[[rd(a[1]), rd(a[2])], [rd(b[1]), rd(b[2])]])
                cur += (r.get('curves') or []) if isinstance(r, dict) else []
            sc.d.cmd.sketch.finish()
            sc.d.cmd.solid.pipe(path_sketch='kab', path=cur, diameter=rd(2 * CAB_R), operation='new', body_name='Kabel')
        except Exception as e:  # noqa: BLE001
            print('  кабель: solid.pipe не построен (%s)' % str(e)[:200])
    # ---------- средняя и дальняя ступени
    M.lathe('m_rim', [(RD, -RIM_T), (RA - 0.8, -RIM_T), (RA, -RIM_T + 0.8), (RA, 0)], 16)
    M.lathe('m_refl', [cone_top, (RD, -RIM_T)], 16)
    M.lathe('m_lens', [(0, LENS_Z), (LENS_RO, LENS_Z)], 12)
    M.lathe('m_body', [(RC, 0), (HB_R1, 28), (HB_R1, HB_H)], 12)
    M.lathe('m_sink', [(RING_R, HB_H), (FIN_R0, z0), (FIN_R1, RZ), (0, RZ)], 12)
    M.box('m_driver', (-dw / 2, DRV_Y - dl / 2, POSE_TH), (dw / 2, DRV_Y + dl / 2, POSE_TH + dh))
    M.lathe('f_rim', [(RD, -RIM_T), (RA, -RIM_T)], 12)
    M.lathe('f_lens', [(0, -RIM_T + 0.3), (RD, -RIM_T + 0.3)], 12)
    M.lathe('f_body', [(RC, 0), (FIN_R1, RZ), (0, RZ)], 8)
    st, al = '#b3b9c0', '#a9b0b8'   # оцинкованная сталь
    return {
        'kind': 'recessed', 'dia': 2 * RA, 'cut': R_CUT, 'cutMax': 78, 'h': RH, 'above': RZ, 'rimT': RIM_T,
        'zone': {'r0': LENS_RO + 1, 'rim': (RC + RA) / 2},
        'clamp': {'r': PIV_R, 'z': PIV_Z, 'L': ARM_L, 'cz': -ARM_E + ARM_B, 'rc': ARM_B + ARM_T / 2, 'w': ARM_W, 'tip': round(tail[0] + ARM_T, 2), 'free': FREE_A,
                  'dirs': [[1, 0], [-1, 0]]},
        'driver': {'y': DRV_Y, 'size': list(DRV), 'th': POSE_TH, 'drop': 72, 'box': [-dw / 2, 28, dw / 2, DRV_Y + dl / 2 + 30]},
        'pose': {'th': POSE_TH, 'a': round(A0, 2)},
        'note': 'A, B, C, D и вырез — таблица производителя; привязка C = 73 в тексте не названа — уточнить; рамка 2,5, конус, линза, рёбра, лапки — промер чертежа и оценка по фото; драйвер — оценка'
    }, {
        'rim': ('Рамка спота', '#f4f8f4', ['rim']), 'groove': ('Теневой шов рамки', '#15171a', ['groove']), 'refl': ('Отражатель (антиблик)', '#1d1f22', ['refl']), 'ring': ('Кольцо линзы', '#1d1f22', ['ring']),
        'lens': ('Линза LED', '#fff6d8', ['lens']), 'body': ('Корпус спота', '#f4f8f4', ['body']), 'sink': ('Корпус-радиатор', '#2e3136', ['sink']),
        'fins': ('Корпус-радиатор', '#34373c', ['fins']),
        'brk1': ('Кронштейн лапки', st, ['brk1', 'pin1', 'coil1']), 'brk2': ('Кронштейн лапки', st, ['brk2', 'pin2', 'coil2']),
        'arm1': ('Пружинная лапка', al, ['arm1']), 'arm2': ('Пружинная лапка', al, ['arm2']),
        'wire': ('Вывод провода', '#2b2f35', ['wire']), 'driver': ('Драйвер', '#e4e6e9', ['driver']),
        'm_rim': ('Рамка спота', '#f4f8f4', ['m_rim']), 'm_refl': ('Отражатель (антиблик)', '#1d1f22', ['m_refl']), 'm_lens': ('Линза LED', '#fff6d8', ['m_lens']),
        'm_body': ('Корпус спота', '#f4f8f4', ['m_body']), 'm_sink': ('Корпус-радиатор', '#2e3136', ['m_sink']),
        'm_arm1': ('Пружинная лапка', al, ['m_arm1']), 'm_arm2': ('Пружинная лапка', al, ['m_arm2']), 'm_driver': ('Драйвер', '#e4e6e9', ['m_driver']),
        'f_rim': ('Рамка спота', '#f4f8f4', ['f_rim']), 'f_lens': ('Линза LED', '#fff6d8', ['f_lens']), 'f_body': ('Корпус-радиатор', '#2e3136', ['f_body'])
    }


# ================================================================ 2. накладной
def surface(sc, M):
    zb = -SH
    zt = -(S_PL_T + S_GAP)
    lens_z = zb + S_DEPTH
    if sc.d:
        sc.turn('Plastina', D.poly([(0, 0), (S_PL_R, 0), (S_PL_R, -S_PL_T), (S_NECK_R, -S_PL_T), (S_NECK_R, zt), (0, zt)]))
        body = [(SA, zt), (SA, zb), (SA - 3, zb), (S_LENS_R + 1.5, lens_z), (S_LENS_R + 1.5, lens_z + 2), (SA - S_WALL, lens_z + 2), (SA - S_WALL, zt - S_WALL), (0, zt - S_WALL), (0, zt)]
        sc.turn('Korpus', D.rpoly(body, [0, S_F, 0.6, 0, 0, 0, 0, 0, 0]))
        sc.turn('Linza', D.poly([(0, lens_z), (S_LENS_R, lens_z), (S_LENS_R, lens_z + 2), (0, lens_z + 2)]))
        sc.turn('KolcoLinzy', D.poly([(S_LENS_R, lens_z), (S_LENS_R + 1.5, lens_z), (S_LENS_R + 1.5, lens_z + 2), (S_LENS_R, lens_z + 2)]))
        for i, sx in ((1, 1), (2, -1)):
            sc.cyl('Vint%d' % i, (sx * SA, 0, -S_SCREW_Z), (sx, 0, 0), 4.0, 0.8)
    M.lathe('plate', [(S_PL_R, -S_PL_T), (S_PL_R, 0)], 40)
    M.lathe('plate', [(S_NECK_R, -S_PL_T), (S_PL_R, -S_PL_T)], 40)
    M.lathe('gap', [(S_NECK_R, zt), (S_NECK_R, -S_PL_T)], 40)
    case = [(SA - 3.4, zb + 0.9), (SA - 3, zb), (SA - S_F, zb)] + arc((SA - S_F, zb + S_F), S_F, -90, 0, 3)[1:] + [(SA, zt), (S_NECK_R, zt)]
    M.lathe('case', case, 48)
    M.lathe('refl', [(S_LENS_R + 1.5, lens_z), (SA - 3.4, zb + 0.9)], 48)
    M.lathe('ring', [(S_LENS_R, lens_z), (S_LENS_R + 1.5, lens_z)], 32)
    M.lathe('lens', [(0, lens_z), (S_LENS_R, lens_z)], 32)
    for sx in (1, -1):
        M.lathe('screws', [(2.0, 0), (2.0, 0.8), (0, 0.8)], 6, M.fr((sx * SA, 0, -S_SCREW_Z), (0, sx, 0), (0, 0, 1), (sx, 0, 0)))
    M.lathe('m_case', [(SA - 3, zb), (SA, zb + 1), (SA, zt), (S_NECK_R, zt), (S_NECK_R, 0)], 16)
    M.lathe('m_refl', [(S_LENS_R, lens_z), (SA - 3, zb)], 16)
    M.lathe('m_lens', [(0, lens_z), (S_LENS_R, lens_z)], 12)
    M.lathe('f_case', [(SA, zb), (SA, 0)], 8)
    M.lathe('f_lens', [(0, zb + 0.3), (SA, zb + 0.3)], 8)
    return {
        'kind': 'surface', 'dia': 2 * SA, 'h': SH, 'zone': {'r0': S_LENS_R + 2, 'z': S_ZSPLIT},
        'note': 'Ø80 × 84 под GU10 — источник; пластина, теневой шов, утопление лампы, стопорные винты — оценка (чертёж источника не открывался)'
    }, {
        'plate': ('Монтажная пластина', '#e9ecee', ['plate']), 'gap': ('Теневой шов', '#3a3d41', ['gap']), 'case': ('Корпус накладного спота', '#f4f8f4', ['case']),
        'refl': ('Антибликовая труба', '#1d1f22', ['refl']), 'ring': ('Кольцо линзы', '#1d1f22', ['ring']), 'lens': ('Линза LED', '#fff6d8', ['lens']),
        'screws': ('Стопорные винты', '#8d949c', ['screws']),
        'm_case': ('Корпус накладного спота', '#f4f8f4', ['m_case']), 'm_refl': ('Антибликовая труба', '#1d1f22', ['m_refl']), 'm_lens': ('Линза LED', '#fff6d8', ['m_lens']),
        'f_case': ('Корпус накладного спота', '#f4f8f4', ['f_case']), 'f_lens': ('Линза LED', '#fff6d8', ['f_lens'])
    }


# ================================================================ 3. скрытый для натяжного
def octagon(af, key=0.0, kw=0.0):
    """Правильный восьмиугольник по граням af; key — пазовый выступ на −X и такой же паз на +X шириной kw (корпуса стыкуются в ряд)."""
    h = af / 2
    s = h * math.tan(PI / 8)
    if key <= 0:
        return [(h, -s), (h, s), (s, h), (-s, h), (-h, s), (-h, -s), (-s, -h), (s, -h)]
    k2 = kw / 2
    return [(h, -s), (h, -k2), (h - key, -k2 + 1.5), (h - key, k2 - 1.5), (h, k2), (h, s), (s, h), (-s, h), (-h, s),
            (-h, k2), (-h - key, k2 - 1.5), (-h - key, -k2 + 1.5), (-h, -k2), (-h, -s), (-s, -h), (s, -h)]


def hidden(sc, M):
    zf = HH - H_FL          # низ фланца (43,9)
    ri1 = H_R1 - H_WALL
    octp = octagon(HW, H_KEY, H_KEY_W)
    if sc.d:
        pot = [(H_S3, H_BOT), (H_S3, 4), (H_S2, 4), (H_S2, 2), (H_S1, 2), (H_S1, 0), (H_R0 - H_F, 0), (H_R0, H_F), (H_R1, zf), (H_R1, HH), (ri1, HH), (H_R0 - H_WALL, H_BOT)]
        P = D.Path()
        for a, b in zip(pot[:6], pot[1:7]):
            P.line(a, b)
        P.arc_c((H_R0 - H_F, H_F), (H_R0 - H_F, 0), (H_R0, H_F), True)
        for a, b in zip(pot[7:], pot[8:] + [pot[0]]):
            P.line(a, b)
        sc.turn('Korpus', P)
        sc.prism('Flanec', (0, 0, zf), (1, 0, 0), (0, 1, 0), [D.poly(octp), D.circ((0, 0), 2 * ri1)], H_FL)
        sc.join('Korpus', ['Flanec'])
        sc.turn('Support', D.poly([(H_SUP_I, 0), (H_SUP_R, 0), (H_SUP_R, 2), (H_S2 - 0.3, 2), (H_S2 - 0.3, 4), (H_SUP_I, 4)]))
        sc.turn('Modul', D.poly([(0, H_LENS_Z), (H_MOD_R, H_LENS_Z), (H_MOD_R, H_LENS_Z + H_MOD_H), (0, H_LENS_Z + H_MOD_H)]))
    M.lathe('pot', [(H_S1, 0), (H_R0 - H_F, 0)] + arc((H_R0 - H_F, H_F), H_F, -90, 0, 3)[1:] + [(H_R1, zf)], 48)
    M.lathe('pot', [(ri1, HH), (H_R0 - H_WALL, H_BOT), (H_MOD_R, H_BOT)], 16)
    n8 = len(octp)
    for i in range(n8):
        a, b = octp[i], octp[(i + 1) % n8]
        M.quad('flange', (a[0], a[1], zf), (b[0], b[1], zf), (b[0], b[1], HH), (a[0], a[1], HH), (b[1] - a[1], a[0] - b[0], 0))
    for z, r, up in ((HH, ri1, 1), (zf, H_R1, -1)):
        for i in range(n8):
            a, b = octp[i], octp[(i + 1) % n8]
            ta, tb = math.atan2(a[1], a[0]), math.atan2(b[1], b[0])
            M.quad('flange', (a[0], a[1], z), (b[0], b[1], z), (r * math.cos(tb), r * math.sin(tb), z), (r * math.cos(ta), r * math.sin(ta), z), (0, 0, up))
    M.lathe('support', [(H_MOD_R - 1, H_LENS_Z), (H_SUP_I, 0.6), (H_SUP_I + 0.6, 0), (H_SUP_R, 0)], 48)
    M.lathe('lens', [(0, H_LENS_Z), (H_MOD_R - 1, H_LENS_Z)], 32)
    M.lathe('module', [(H_MOD_R, H_BOT), (H_MOD_R, H_LENS_Z + H_MOD_H), (0, H_LENS_Z + H_MOD_H)], 16)
    # кронштейны к перекрытию: i = 1 (+Y грань), 2 (−Y грань) — на ±X пазовые выступы
    for i, sy in ((1, 1), (2, -1)):
        P, Nv = M.fr((0, 0, 0), (0, sy, 0), (-sy, 0, 0), (0, 0, 1))  # u — наружу от оси, v — вдоль грани
        u0 = HW / 2 + H_BR_T / 2
        hw = H_BR_W / 2
        M.band('brk%d' % i, [(u0, H_BR_Z0), (u0, H_BR_TOP - 1.5), (u0 + 1.5, H_BR_TOP), (u0 + H_BR_FOOT, H_BR_TOP)], -hw, hw, (P, Nv), 1)
        for v in (-4.0, 4.0):
            M.lathe('scr%d' % i, [(2.2, 0), (2.2, 1.0), (0, 1.0)], 6, M.fr(P(u0 + H_BR_T / 2, v, 53), Nv(0, 1, 0), Nv(0, 0, 1), Nv(1, 0, 0)))
        M.lathe('scr%da' % i, [(0, -1.6), (3.5, -1.6), (3.5, 0)], 6, M.fr(P(u0 + 13, 0, H_BR_TOP - H_BR_T / 2), Nv(1, 0, 0), Nv(0, 1, 0), Nv(0, 0, 1)))
        if sc.d:
            eu = (0, sy, 0)
            lp = D.rpoly([(HW / 2, H_BR_Z0), (HW / 2 + H_BR_T, H_BR_Z0), (HW / 2 + H_BR_T, H_BR_TOP - H_BR_T), (HW / 2 + H_BR_FOOT, H_BR_TOP - H_BR_T),
                          (HW / 2 + H_BR_FOOT, H_BR_TOP), (HW / 2, H_BR_TOP)], [0, 0, 1.0, 0, 0, 2.0])
            n = D.cross(eu, (0, 0, 1))
            sc.prism('Kronshtein%d' % i, tuple(-n[k] * hw for k in range(3)), eu, (0, 0, 1), [lp], H_BR_W)
    M.lathe('m_pot', [(H_S1, 0), (H_R0 - 2, 0), (H_R0, 3), (H_R1, zf)], 16)
    M.lathe('m_flange', [(HW / 2 + 1.5, zf), (HW / 2 + 1.5, HH), (0, HH)], 8, None, PI / 8)
    M.lathe('m_support', [(H_MOD_R - 1, H_LENS_Z), (H_SUP_I, 0), (H_SUP_R, 0)], 16)
    M.lathe('m_lens', [(0, H_LENS_Z), (H_MOD_R - 1, H_LENS_Z)], 12)
    M.lathe('f_support', [(H_MOD_R, 0.3), (H_SUP_R, 0.3)], 12)
    M.lathe('f_lens', [(0, 0.3), (H_MOD_R, 0.3)], 12)
    M.lathe('f_pot', [(H_R0, 0.5), (H_R1, HH)], 8)
    st = '#c3c9d0'
    return {
        'kind': 'hidden', 'dia': 70, 'size': [HL, HW, HH], 'h': HH, 'hole': H_S1, 'module': 2 * H_MOD_R,
        'bracket': {'r': HW / 2, 'top': H_BR_TOP, 'split': H_BR_SPLIT, 'reach': HW / 2 + H_BR_FOOT + H_BR_T / 2, 'w': H_BR_W, 'dirs': [[0, 1], [0, -1]]},
        'note': '105,4 × 108,5 × 62, под модуль Ø50 — таблица; фланец 18,1, стакан Ø90,4 → Ø96,7, кольца Ø64,8 / 54,5 / 45,2 — промер чертежа (масштаб по осям разный); '
                'кронштейны, суппорт, стенки — оценка по схеме инструкции. Диаметр 70 в свойствах — условный размер светового кольца (посадка суппорта Ø64,8)'
    }, {
        'pot': ('Корпус скрытого монтажа', '#eeeeea', ['pot']), 'flange': ('Корпус скрытого монтажа', '#eeeeea', ['flange']), 'support': ('Суппорт (кольцо модуля)', '#f4f4f2', ['support']),
        'lens': ('Линза LED', '#fff6d8', ['lens']), 'module': ('Модуль LED', '#b9bec4', ['module']),
        'brk1': ('Кронштейн к перекрытию', st, ['brk1', 'scr1', 'scr1a']), 'brk2': ('Кронштейн к перекрытию', st, ['brk2', 'scr2', 'scr2a']),
        'm_pot': ('Корпус скрытого монтажа', '#eeeeea', ['m_pot', 'm_flange']), 'm_support': ('Суппорт (кольцо модуля)', '#f4f4f2', ['m_support']),
        'm_lens': ('Линза LED', '#fff6d8', ['m_lens']),
        'f_support': ('Суппорт (кольцо модуля)', '#f4f4f2', ['f_support']), 'f_lens': ('Линза LED', '#fff6d8', ['f_lens']), 'f_pot': ('Корпус скрытого монтажа', '#eeeeea', ['f_pot'])
    }


MODELS = [
    ('spot-recessed-85', 'Спот встраиваемый Ø85 × 94, вырез Ø75', recessed, 'Спот встраиваемый D85 H94'),
    ('spot-surface-80', 'Спот накладной цилиндр Ø80 × 84', surface, 'Спот накладной цилиндр D80 H84'),
    ('spot-hidden-105', 'Корпус скрытого монтажа спота для натяжного потолка 105 × 108 × 62', hidden, 'Спот скрытый для натяжного потолка 105x108x62'),
]
SRC = ('SolidCraft (tools/sc-spots.py), условная модель «по типоразмеру», без марки. Размеры и их источники — База знаний '
       '«10 Производители/Споты — размеры и лапки.md»; у каждого числа в скрипте пометка «таблица / промер / оценка». '
       'Части без приставки — вблизи, `m_…` — средняя ступень, `f_…` — дальняя.')


def stage_tris(M, parts):
    out = {'n': 0, 'm': 0, 'f': 0}
    for pid, (_, _, bodies) in parts.items():
        st = 'm' if pid.startswith('m_') else 'f' if pid.startswith('f_') else 'n'
        out[st] += sum(M.tris(b) for b in bodies)
    return out


def main():
    os.makedirs(STEP_DIR, exist_ok=True)
    os.makedirs(WORK, exist_ok=True)
    for mid, name, build, step_name in MODELS:
        sc = SC()
        M = Mesh()
        meta, parts = build(sc, M)
        out = os.path.join(OUT, mid)
        os.makedirs(out, exist_ok=True)
        tmp = os.path.join(WORK, mid + '.obj')
        M.write(tmp, '# Kontur spots (tools/sc-spots.py): fixed segments, hidden faces are not built')
        colors = []
        for pid, (tag, col, bodies) in parts.items():
            for b in bodies:
                colors += ['--color', '%s=%s' % (b, col)]
        subprocess.run(['node', os.path.join(HERE, 'sc-obj.js'), tmp, out] + colors, check=True, stdout=subprocess.DEVNULL)
        st = stage_tris(M, parts)
        meta['tris'] = st
        J = {
            'id': mid, 'section': 'electrical', 'type': 'spot', 'brand': '—', 'series': name, 'art': 'уточнить', 'name': name, 'source': SRC,
            'units': 'mm', 'axes': ['x', 'y', 'z'], 'origin': [0, 0, 0],
            'parts': [{'id': pid, 'col': col, 'tag': tag, 'select': {'mat': bodies}} for pid, (tag, col, bodies) in parts.items()],
            'meta': meta, 'ports': []
        }
        with open(os.path.join(out, 'model.json'), 'w') as f:
            json.dump(J, f, ensure_ascii=False, indent=2)
            f.write('\n')
        print(mid, 'треугольников: вблизи', st['n'], 'средняя', st['m'], 'дальняя', st['f'])
        if sc.d:
            base = os.path.join(WORK, mid)
            sc.save(base)
            shutil.copy(base + '.sc', os.path.join(out, 'source.sc'))
            shutil.copy(base + '.step', os.path.join(STEP_DIR, step_name + '.step'))
            print('  тела SolidCraft:', {k: round(v or 0, 1) for k, v in sorted(sc.volumes().items())})
            try:
                r = sc.d.cmd.inspect.interference()
                bad = [(x.get('a'), x.get('b'), round(x.get('volume_mm3') or 0, 2)) for x in (r.get('interferences') or [])]
                print('  пересечения тел:', bad or 'нет')
                sc.d.screenshot(path=base + '.png')
            except Exception as e:  # noqa: BLE001
                print('  проверка пересечений / снимок:', str(e)[:200])
            sc.d.close()


if __name__ == '__main__':
    main()
