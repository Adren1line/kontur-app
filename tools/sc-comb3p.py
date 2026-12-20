#!/usr/bin/env python3
"""Шина-гребёнка 3P типа PIN (штырь), 63 А, шаг 17,8 мм — модель в SolidCraft + сетка для Контура (cb1, 2026-12-20).

Один контур даёт два выхода (общая библиотека models/src/building/doorhw/dhlib.py, класс Ctx):
  1) SolidCraft: эскиз сечения + выдавливание -> source.sc и STEP (владельцу);
  2) сетка для библиотеки моделей Контура (призмы из тех же контуров, без прореживания) -> OBJ (тело = материал после tools/sc-obj.js).

Числа (пометка у каждого):
  «чертёж» — чертёж владельца (scratchpad/cb1/ref/drawing.jpg): длина 1000, шаг 17,8, ширина штыря 4, толщина пластины 1,4, вылет штыря 11,5;
  «EKF»    — каталог EKF PROxima, «Шины соединительные типа FORK и PIN», лист 520–521: pin-03-63 — L 1000, L1 17,8, L2 948, L3 4, B 25, B1 11,5;
             сечение 3P 63 А — ширина 15,5, высота 13,5 (габарит корпуса);
  «КЭАЗ»   — РЭ ГЖИК.641200.294РЭ «Шины соединительные PIN и FORK», табл. 9: PIN 3P 63 А — A 1,4 (пластина), B 7 (высота пластины), C 18, D 4, E 11,5;
  «промер» — промер сечения 3P на листе 521 EKF (рисунок не в масштабе: пиксели -> доли габарита 15,5 / 13,5);
  «оценка» — по фото владельца (photo.webp), чисел в документах нет.

Оси Контура: X — вдоль ряда автоматов, Y — поперёк (в +Y — к DIN-рейке, назад), Z — вверх. Шина стоит штырями вниз (в зажимы автоматов),
корпус — перед штырями (в −Y, к лицу автомата: за окном клеммы корпус автомата выше, туда корпус шины не помещается).
Начало: X = 0 — левый торец корпуса (без заглушки), Y = 0 — ось штырей, Z = 0 — открытая (нижняя) грань корпуса.
Модель — отрезок на 12 полюсов (как ABB BS9 3/12 на схеме владельца): полюс i — ось X = 8,9 + 17,8·i, фаза (i mod 3) + 1.

Запуск: python3 -B tools/sc-comb3p.py [папка модели] [папка STEP]
"""
import math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, 'models', 'src', 'building', 'doorhw'))
import dhlib as D  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'models', 'src', 'electrical', 'din', 'comb-3p-bus')
STEP_DIR = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'scratchpad', 'cb1', 'out')
WORK = '/home/claude/sc/cb1'

# ---------------------------------------------------------------- размеры, мм
PITCH = 17.8      # шаг штырей — чертёж, EKF L1
POLES = 12        # полюсов в модели — как BS9 3/12 на схеме владельца
PIN_W = 4.0       # ширина штыря (вдоль X) — чертёж, EKF L3, КЭАЗ D
T = 1.4           # толщина медной пластины и штыря — чертёж, КЭАЗ A
PIN_L = 11.5      # вылет штыря от открытой грани корпуса — чертёж, EKF B1, КЭАЗ E
W = 15.5          # ширина корпуса поперёк — EKF (сечение 3P 63 А)
H = 13.5          # высота корпуса — EKF (сечение 3P 63 А); B = 25 = 13,5 + 11,5
PLATE_H = 7.0     # высота пластины фазы — КЭАЗ B (63 А)
WALL = 1.0        # стенки и перегородки корпуса — промер
PIN_U = 2.0       # ось штыря от наружной грани корпуса со стороны штырей — промер (EKF: 2,0)
PLATE_U = (3.4, 7.8, 12.2)  # оси пластин L1, L2, L3 от той же грани — промер (EKF: 2,3 / 7,7 / 13,2), сдвинуто под лапку седла
GAP = 0.3         # полка заходит за грань пластины: в щели под лапку меди не видно — решение по фото владельца
LIP = 0.8         # полка у открытой грани: перегородки доходят до грани, пластина стоит на полке и закрыта ею — решение по фото владельца
                  # (на фото медь между белыми рёбрами не видна; на сечении EKF перегородки короче), приёмка cb1 2026-12-20
LEG_TOP = 3.0     # верх лапки седла на ближней к штырю грани пластины — оценка (фото: седло охватывает пластину)
SADDLE = 1.0      # вылет седла за дальнюю грань пластины — оценка по фото (широкая скоба поперёк корпуса)
STRAP_R = 1.0     # радиус загиба полоса -> штырь по осевой — оценка (фото: один гладкий загиб)
TIP_R = 1.0       # скругление углов конца штыря — оценка (фото, рис. 7 КЭАЗ)
CAP = 2.0         # толщина торцевой заглушки — оценка (фото; EKF: «поставляются в комплекте с заглушками», zh-3f)
L = PITCH * POLES  # 213,6

yv = lambda u: PIN_U - u  # noqa: E731  (u — от наружной грани со стороны штырей -> Y модели; корпус в −Y)
Y0 = yv(W)          # Y дальней от штырей грани корпуса (−13,5); грань со стороны штырей — yv(0) = +2


def housing_section():
    """Сечение корпуса (Y, Z): перевёрнутое «П»; три паза пластин открыты к грани только щелью под лапку седла (u от uc − 2,1 до uc − 0,7),
    остальное у грани закрыто полкой LIP; перегородки между пазами доходят до открытой грани (фото владельца)."""
    zt = H - WALL
    slot = [(uc - T / 2 - GAP - T, uc - T / 2 - GAP) for uc in PLATE_U]  # щель под лапку седла (u)
    bounds = []  # (a, щель до, b) по u
    for k, (a, o) in enumerate(slot):
        b = W - WALL if k == 2 else slot[k + 1][0] - 1.2  # перегородка 1,2 перед щелью соседнего паза
        bounds.append((max(WALL, a), o, b))
    pts = [(0.0, 0.0)]
    for a, o, b in bounds:
        pts += [(a, 0.0), (a, zt), (b, zt), (b, LIP), (o, LIP), (o, 0.0)]
    pts += [(W, 0.0), (W, H), (0.0, H)]
    return D.poly([(yv(u), z) for u, z in pts])


def strip(points, radii, t=T):
    """Контур гнутой полосы толщиной t по осевой ломаной points (Y, Z) со скруглениями radii (радиус осевой у каждого внутреннего угла)."""
    n = len(points)
    dirs = []
    for i in range(n - 1):
        dx, dy = points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]
        l = math.hypot(dx, dy)
        dirs.append((dx / l, dy / l))
    # осевая: отрезки и дуги
    segs = []  # ('L', a, b) | ('A', c, r, ccw, a, b)
    cur = points[0]
    for i in range(1, n - 1):
        din, dout, r = dirs[i - 1], dirs[i], radii[i - 1]
        cr = din[0] * dout[1] - din[1] * dout[0]
        th = math.acos(max(-1, min(1, din[0] * dout[0] + din[1] * dout[1])))
        tl = r * math.tan(th / 2)
        P = points[i]
        t1 = (P[0] - din[0] * tl, P[1] - din[1] * tl)
        t2 = (P[0] + dout[0] * tl, P[1] + dout[1] * tl)
        nl = (-din[1], din[0]) if cr > 0 else (din[1], -din[0])
        c = (t1[0] + nl[0] * r, t1[1] + nl[1] * r)
        if math.hypot(t1[0] - cur[0], t1[1] - cur[1]) > 1e-9:
            segs.append(('L', cur, t1))
        segs.append(('A', c, r, cr > 0, t1, t2))
        cur = t2
    segs.append(('L', cur, points[-1]))
    h = t / 2

    def off(s, side):  # side +1 — слева по ходу
        if s[0] == 'L':
            a, b = s[1], s[2]
            dx, dy = b[0] - a[0], b[1] - a[1]
            l = math.hypot(dx, dy)
            nx, ny = -dy / l * h * side, dx / l * h * side
            return ('L', (a[0] + nx, a[1] + ny), (b[0] + nx, b[1] + ny))
        c, r, ccw, a, b = s[1], s[2], s[3], s[4], s[5]
        rr = r - h * side if ccw else r + h * side
        k = rr / r
        return ('A', c, rr, ccw, (c[0] + (a[0] - c[0]) * k, c[1] + (a[1] - c[1]) * k), (c[0] + (b[0] - c[0]) * k, c[1] + (b[1] - c[1]) * k))
    left = [off(s, +1) for s in segs]
    right = [off(s, -1) for s in segs]
    P = D.Path()

    def put(s, rev=False):
        if s[0] == 'L':
            a, b = (s[2], s[1]) if rev else (s[1], s[2])
            P.line(a, b)
        else:
            c, ccw, a, b = s[1], s[3], s[4], s[5]
            if rev:
                P.arc_c(c, b, a, not ccw)
            else:
                P.arc_c(c, a, b, ccw)
    for s in left:
        put(s)
    P.line(left[-1][2] if left[-1][0] == 'L' else left[-1][5], right[-1][2] if right[-1][0] == 'L' else right[-1][5])
    for s in reversed(right):
        put(s, True)
    P.line(right[0][1] if right[0][0] == 'L' else right[0][4], left[0][1] if left[0][0] == 'L' else left[0][4])
    return P


def tooth_profile(k):
    """Зуб фазы k (0 — L1, пластина у штырей), по фото владельца и сечению EKF: плоская полоса по открытой грани корпуса (седло поперёк паза
    своей пластины, под соседними пазами) и один гладкий загиб радиусом STRAP_R в штырь. Лапка седла в пазу — отдельный контур (tooth_leg)."""
    uc = PLATE_U[k]
    zs = -T / 2  # полоса лежит на открытой грани снаружи (Z −1,4…0)
    pts = [(uc + T / 2 + SADDLE, zs), (PIN_U, zs), (PIN_U, -2.0)]
    return strip([(yv(p[0]), p[1]) for p in pts], [STRAP_R])


def tooth_leg(k):
    """Лапка седла: входит в щель паза и над полкой прижимает ближнюю к штырю грань пластины (от полосы до LEG_TOP)."""
    uc = PLATE_U[k]
    o = uc - T / 2 - GAP
    pts = [(o - T, -T / 2), (o, -T / 2), (o, LIP), (o + GAP, LIP), (o + GAP, LEG_TOP), (o - T, LEG_TOP)]
    return D.poly([(yv(u), z) for u, z in pts])


def pin_contour(xc):
    """Штырь в плоскости X–Z: ширина PIN_W, от Z = 0 вниз на PIN_L, углы конца скруглены TIP_R."""
    x0, x1, zb = xc - PIN_W / 2, xc + PIN_W / 2, -PIN_L
    r = TIP_R
    P = D.Path()
    P.line((x0, 0.0), (x0, zb + r)).arc_c((x0 + r, zb + r), (x0, zb + r), (x0 + r, zb), True)
    P.line((x0 + r, zb), (x1 - r, zb)).arc_c((x1 - r, zb + r), (x1 - r, zb), (x1, zb + r), True)
    P.line((x1, zb + r), (x1, 0.0)).line((x1, 0.0), (x0, 0.0))
    return P


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(STEP_DIR, exist_ok=True)
    ctx = D.Ctx(WORK)
    # корпус: сечение, выдавленное вдоль X на длину L
    ctx.prism('Korpus', '+X', 0.0, L, housing_section())
    # торцевые заглушки — по наружному габариту сечения
    cap = D.rect(Y0, 0.0, Y0 + W, H)
    ctx.prism('ZaglL', '+X', -CAP, CAP, cap)
    ctx.prism('ZaglR', '+X', L, CAP, cap)
    # пластины фаз L1..L3: 1,4 × 7, стоят на полке у открытой грани
    for k, u in enumerate(PLATE_U):
        y = yv(u)
        ctx.prism('Plast%d' % (k + 1), '+X', 0.0, L, D.rect(y - T / 2, LIP, y + T / 2, LIP + PLATE_H))
    # зубы: полоса (сечение Y–Z, ширина PIN_W вдоль X) + штырь (контур X–Z, толщина T вдоль Y)
    for i in range(POLES):
        k = i % 3
        xc = PITCH * (i + 0.5)
        name = 'Zub%02d' % i
        ctx.prism(name, '+X', xc - PIN_W / 2, PIN_W, tooth_profile(k))
        ctx.prism(name, '+X', xc - PIN_W / 2, PIN_W, tooth_leg(k), op='join', targets=[name])
        ctx.prism(name, '-Y', -(T / 2), T, pin_contour(xc), op='join', targets=[name])
    ctx.save(os.path.join(WORK, 'comb3p'))
    import shutil
    shutil.copy(os.path.join(WORK, 'comb3p.sc'), os.path.join(OUT, 'source.sc'))
    shutil.copy(os.path.join(WORK, 'comb3p.step'), os.path.join(STEP_DIR, 'Шина-гребёнка 3P PIN 63А шаг 17,8 (12 полюсов).step'))
    print('tris', ctx.M.tris(), {n: len(T_) for n, (V, T_) in ctx.M.bodies.items()})
    r = ctx.d.cmd.inspect.measure()
    bl = r.get('bodies', r) if isinstance(r, dict) else r
    vol = {(b.get('name') or b.get('body')): b.get('volume_mm3') for b in bl}
    print('тела SolidCraft:', sorted(vol))
    for n in ('Korpus', 'Plast1', 'ZaglL', 'Zub00', 'Zub01'):
        V_, T_ = ctx.M.bodies[n]
        print(n, 'SolidCraft', round(vol.get(n, 0), 1), 'сетка', round(D.mesh_volume(V_, T_), 1))


if __name__ == '__main__':
    main()
