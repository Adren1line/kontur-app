#!/usr/bin/env python3
"""Подрозетник HEGEL КУ1103 и его семейство (Контур): тело по сечениям чертежа владельца (виды А-А, спереди, Б-Б).
Запуск:  python3 -I models/src/electrical/backbox/build_backbox.py <рабочая папка>     (нужен пакет solidcraft)
Для каждого изделия пишет <папка>/<id>.obj, .step, .sc; в библиотеку OBJ переносит tools/sc-obj.js (см. docs/MODELS.md, карточка «Подрозетник»).

Оси Контура, мм: x — поперёк оси сцепки, y — из стены в комнату (плоскость борта y = 0, корпус в −y), z — вдоль оси сцепки (вверх на виде спереди).
Размеры чертежа: Ø65 борт до глубины 9,8; Ø64 корпус у борта, Ø63 у дна; внутри Ø60,7 на глубине 12,3 и Ø60 у дна; глубина 40; рёбра 2,7…12,3;
винты Ø2,6 на 60 мм; вход туннеля 17; выбивной ввод 20 × 24. Остальное — «промер чертежа» (масштаб 15,8 точки/мм при увеличении 6x), список — MISSING-sb1.md.
"""
import math
import os
import re
import sys
import solidcraft as sc

OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '/tmp/sb1/sc')
# id: (прибавка к радиусам — серия Ø64, глубина корпуса)
ITEMS = {'ku1103': (0, 40), 'ku1104': (0, 60), 'ku1101': (2, 40), 'ku1102': (2, 60)}


def rd(v):
    return round(v, 6)


class Builder:
    """Тела одного изделия; каждая заготовка — эскиз на своей плоскости и операция по нему."""

    def __init__(self, d):
        self.d, self.n = d, 0

    def name(self):
        self.n += 1
        return 'b%d' % self.n

    def sketch(self, plane, segs, nm):
        c = self.d.cmd.sketch
        c.create(plane=plane, name='s' + nm)
        for s in segs:
            if s[0] == 'L':
                c.line(points=[[rd(s[1][0]), rd(s[1][1])], [rd(s[2][0]), rd(s[2][1])]])
            elif s[0] == 'C':
                c.circle.center(center=[rd(s[1][0]), rd(s[1][1])], diameter=rd(2 * s[2]))
            else:
                c.arc.center_point(center=[rd(s[1][0]), rd(s[1][1])], start=[rd(s[2][0]), rd(s[2][1])], end=[rd(s[3][0]), rd(s[3][1])], clockwise=s[4])
        c.finish()

    def prism_y(self, segs, d0, d1, nm=None):
        """Призма по глубине: контур (x, z), от глубины d0 до d1."""
        nm = nm or self.name()
        self.sketch({'origin': [0, rd(-d0), 0], 'x_dir': [1, 0, 0], 'y_dir': [0, 0, 1]}, segs, nm)
        self.d.cmd.solid.extrude(distance=rd(d1 - d0), operation='new', body_name=nm)
        return nm

    def prism_r(self, segs, a, r0, r1, nm=None):
        """Призма по радиусу под углом a (градусы от +x к +z): контур (поперёк, глубина), от радиуса r0 до r1."""
        nm = nm or self.name()
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        self.sketch({'origin': [rd(c * r0), 0, rd(s * r0)], 'x_dir': [rd(-s), 0, rd(c)], 'y_dir': [0, -1, 0]}, segs, nm)
        self.d.cmd.solid.extrude(distance=rd(r1 - r0), operation='new', body_name=nm)
        return nm

    def revolve(self, prof, nm=None):
        """Тело вращения вокруг оси коробки: сечение (радиус, глубина)."""
        nm = nm or self.name()
        self.sketch({'origin': [0, 0, 0], 'x_dir': [1, 0, 0], 'y_dir': [0, 1, 0]}, poly([(r, -h) for r, h in prof]), nm)
        self.d.cmd.solid.revolve(axis='y', angle=360, operation='new', body_name=nm)
        return nm

    def solid(self, prof, nm=None):
        """Сплошное тело вращения по наружной линии сечения [(радиус, глубина)…]."""
        return self.revolve([(0, prof[0][1])] + prof + [(0, prof[-1][1])], nm)

    def shell(self, outer, inner, nm=None):
        """Стакан: наружное тело минус внутреннее."""
        a = self.solid(outer, nm)
        return self.op('cut', a, [self.solid(inner)])

    def op(self, kind, t, tools, keep=False):
        self.d.cmd.solid.combine(target=t, tools=tools, operation=kind, keep_tools=keep, **({'touching': 'one_body'} if kind == 'join' else {}))
        return t


class MeshBuilder(Builder):
    """Те же операции для сетки библиотеки: окружности и дуги — ломаные, тела вращения — столб усечённых N-гранных пирамид.
    Все грани плоские и идут ровно вдоль оси; триангуляция — по границам граней (flat_faces = compact), «мятых» граней нет."""
    N = 48                                                   # граней по окружности корпуса

    def sketch(self, plane, segs, nm):
        c = self.d.cmd.sketch
        c.create(plane=plane, name='s' + nm)
        L = []
        for s in segs:
            if s[0] == 'L':
                L.append((s[1], s[2]))
                continue
            if s[0] == 'C':
                cx, cy, r, a0, sw, n = s[1][0], s[1][1], s[2], 0.0, 2 * math.pi, (24 if s[2] > 5 else 12)
            else:
                (cx, cy), a, b = s[1], s[2], s[3]
                r = math.hypot(a[0] - cx, a[1] - cy)
                a0 = math.atan2(a[1] - cy, a[0] - cx)
                sw = math.atan2(b[1] - cy, b[0] - cx) - a0
                if s[4]:
                    sw = sw - 2 * math.pi if sw > 1e-9 else sw
                else:
                    sw = sw + 2 * math.pi if sw < -1e-9 else sw
                n = max(2, round(abs(sw) / (2 * math.pi) * (32 if r > 5 else 20)))
            Q = [(cx + r * math.cos(a0 + sw * k / n), cy + r * math.sin(a0 + sw * k / n)) for k in range(n + 1)]
            if s[0] == 'C':
                Q[-1] = Q[0]
            else:
                Q[0], Q[-1] = s[2], s[3]
            L += list(zip(Q, Q[1:]))
        for a, b in L:
            c.line(points=[[rd(a[0]), rd(a[1])], [rd(b[0]), rd(b[1])]])
        c.finish()

    def solid(self, prof, nm=None):
        ap = math.cos(math.pi / self.N)
        out = None
        for (r0, h0), (r1, h1) in zip(prof, prof[1:]):
            if h1 - h0 < 1e-9:
                continue
            b = self.name() if out or not nm else nm
            ring = [(r0 * math.cos(2 * math.pi * k / self.N), r0 * math.sin(2 * math.pi * k / self.N)) for k in range(self.N)]
            self.sketch({'origin': [0, rd(-h0), 0], 'x_dir': [1, 0, 0], 'y_dir': [0, 0, 1]}, poly(ring), b)
            t = math.degrees(math.atan2((r1 - r0) * ap, h1 - h0))
            self.d.cmd.solid.extrude(distance=rd(h1 - h0), operation='new', body_name=b, **({'taper': rd(t)} if abs(t) > 1e-9 else {}))
            out = b if out is None else self.op('join', out, [b])
        return out


def poly(P):
    return [('L', P[i], P[(i + 1) % len(P)]) for i in range(len(P))]


def rrect(cx, cy, w, h, r):
    a, b = w / 2, h / 2
    x0, x1, y0, y1 = cx - a, cx + a, cy - b, cy + b
    return [
        ('L', (x0 + r, y0), (x1 - r, y0)), ('A', (x1 - r, y0 + r), (x1 - r, y0), (x1, y0 + r), False),
        ('L', (x1, y0 + r), (x1, y1 - r)), ('A', (x1 - r, y1 - r), (x1, y1 - r), (x1 - r, y1), False),
        ('L', (x1 - r, y1), (x0 + r, y1)), ('A', (x0 + r, y1 - r), (x0 + r, y1), (x0, y1 - r), False),
        ('L', (x0, y1 - r), (x0, y0 + r)), ('A', (x0 + r, y0 + r), (x0, y0 + r), (x0 + r, y0), False)]


def arch(hw, top, bot):
    """Сечение туннеля: дуга радиуса hw к борту (глубина top), прямые стенки до глубины bot."""
    c = top + hw
    return [('A', (0, c), (-hw, c), (hw, c), False), ('L', (hw, c), (hw, bot)), ('L', (hw, bot), (-hw, bot)), ('L', (-hw, bot), (-hw, c))]


def rect(x0, x1, y0, y1):
    return poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])


GROOVE, BRIDGE = 1.4, 1.0        # ширина прорези и перемычки выбивного ввода (промер)


def build(B, key):
    d = B.d
    off, H = ITEMS[key]
    Ro, Rb, Rl = 32 + off, 31.5 + off, 32.5 + off          # Ø64 у борта, Ø63 у дна, Ø65 борт
    Ri, Rc = 30 + off, 30.35 + off                          # внутри Ø60 у дна, Ø60,7 на глубине 12,3
    ribs = []
    for k in range(6):                                       # рёбра 2,7…12,3: шесть канавок шагом 1,6 (промер), глубина 0,35 — условно
        z = 2.7 + k * 1.6
        ribs += [(Rc, z), (Rc + 0.35, z + 0.8)]
    outer = [(Rl, 0), (Rl, 9.8), (Ro, 9.8), (Rb, H)]
    body = B.shell(outer, [(Rc, -1)] + ribs + [(Rc, 12.3), (Ri, H - 1.5)], 'body')
    OUTER = B.solid(outer, 'outer')                          # наружное тело корпуса — инструмент, в выгрузку не идёт
    # винтовые стойки Ø5,4 с отверстием Ø2,6 по двум осям, 60 мм между винтами; у туннелей — до глубины 17
    for a, h in ((0, H - 1), (180, H - 1), (90, 17), (270, 17)):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        P = lambda u, v: (u * c - v * s, u * s + v * c)
        # контур стойки: дуга Ø5,4 внутрь, наружная сторона — в толще стенки; у серии Ø64 винты на тех же 60 мм — стойка на ребре (условно)
        e = 31.2 + off
        v0 = 2.42
        u0 = 30 + math.sqrt(2.7 ** 2 - v0 ** 2)
        p = B.prism_y([('A', P(30, 0), P(u0, v0), P(u0, -v0), False), ('L', P(u0, -v0), P(e, -v0)), ('L', P(e, -v0), P(e, v0)), ('L', P(e, v0), P(u0, v0))]
                      if e > u0 + 1e-6 else [('A', P(30, 0), P(u0, v0), P(u0, -v0), False), ('L', P(u0, -v0), P(u0, v0))], 0, h)
        B.op('join', body, [p])
        B.op('cut', body, [B.prism_y([('C', P(30, 0), 1.3)], -1, 9.9)])
    # гнёзда туннелей сцепки: вырез в корпусе, стенки до наружного диаметра, плоская перегородка с круглым вводом
    T = {'F': (90, 12.2, 15.9, 40, 1.5, 39.05), 'M': (270, 10.55, 17.2, 38.3, 1.2, 42.6)}
    m0, m1 = 26.5 + off, 27.7 + off
    parts = ['body']
    for k, (a, hw, top, bot, w, end) in T.items():
        B.op('cut', body, [B.prism_r(arch(hw, top, bot), a, m0, 45)])
        stub = B.prism_r(arch(hw, top, bot), a, m0, 45)
        B.op('cut', stub, [B.prism_r(arch(hw - w, top + w, bot - w), a, m0 - 1, 46)])
        far = B.op('cut', B.prism_r(arch(hw, top, bot), a, m0, end), [B.prism_r(arch(hw - w, top + w, bot - w), a, m0 - 1, 46)])
        B.op('intersect', stub, [OUTER], keep=True)
        mem = B.prism_r(arch(hw, top, bot), a, m0, m1)
        B.op('cut', mem, [B.prism_r([('C', (0, 27.9), 8.8)], a, m0 - 1, m1 + 1)])
        B.op('join', body, [stub, mem])
        plug = B.prism_r([('C', (0, 27.9), 8.8 - GROOVE)], a, m0, m1, 'ko' + k)
        cr = [B.prism_r(rect(-9, 9, 27.9 - BRIDGE / 2, 27.9 + BRIDGE / 2), a, m0, m1), B.prism_r(rect(-BRIDGE / 2, BRIDGE / 2, 18.9, 36.9), a, m0, m1)]
        B.op('join', plug, cr)
        B.op('intersect', plug, [B.prism_r([('C', (0, 27.9), 8.8)], a, m0 - 1, m1 + 1)])
        # сам туннель — за наружным диаметром корпуса (у крайней коробки срезается)
        B.op('cut', far, [OUTER], keep=True)
        d.cmd.body.rename(body=far, name='tun' + k) if hasattr(d.cmd, 'body') else None
        parts += ['ko' + k, (far, 'tun' + k)]
    # четыре выбивных ввода 20 x 24 на стенке под 45 градусов
    for i, a in enumerate((45, 135, 225, 315)):
        full = lambda: rrect(0, 25.1, 20.4, 23.8, 8)
        B.op('cut', body, [B.prism_r(full(), a, 22, 40)])
        pl = B.prism_r(rrect(0, 25.1, 20.4 - 2 * GROOVE, 23.8 - 2 * GROOVE, 8 - GROOVE), a, 22, 40, 'koS%d' % (i + 1))
        B.op('join', pl, [B.prism_r(rect(-10.2, 10.2, 25.1 - BRIDGE / 2, 25.1 + BRIDGE / 2), a, 22, 40), B.prism_r(rect(-BRIDGE / 2, BRIDGE / 2, 13.2, 37), a, 22, 40)])
        B.op('intersect', pl, [B.shell(outer, [(Rc, -1), (Rc, 12.3), (Ri, H - 1.5)])])
        parts.append('koS%d' % (i + 1))
    # ввод на дне: 14 мм от центра поперёк оси сцепки (на виде спереди — справа; если смотреть из комнаты, правая сторона — −x)
    B.op('cut', body, [B.prism_y(rrect(-14, 0, 20.2, 24.2, 8.2), H - 2, H + 1)])
    B.prism_y(rrect(-14, 0, 20.2 - 2 * GROOVE, 24.2 - 2 * GROOVE, 8.2 - GROOVE), H - 1.5, H, 'koB')
    B.op('join', 'koB', [B.prism_y(rect(-24.1, -3.9, -BRIDGE / 2, BRIDGE / 2), H - 1.5, H), B.prism_y(rect(-14 - BRIDGE / 2, -14 + BRIDGE / 2, -12.1, 12.1), H - 1.5, H)])
    parts.append('koB')
    # замки у борта, толщина 3,1: сверху шип («папа»), снизу гнездо («мама»)
    r0 = 31 + off
    yb = 35.8 - math.sqrt(1.5 ** 2 - 1.1 ** 2)
    sh = 33.5 if not off else 34.7
    lm = [('L', (-4.5, r0), (-3.2, sh)), ('L', (-3.2, sh), (-1.1, sh)), ('L', (-1.1, sh), (-1.1, yb)), ('A', (0, 35.8), (-1.1, yb), (1.1, yb), True),
          ('L', (1.1, yb), (1.1, sh)), ('L', (1.1, sh), (3.2, sh)), ('L', (3.2, sh), (4.5, r0)), ('L', (4.5, r0), (-4.5, r0))]
    B.op('cut', B.prism_y(lm, 0, 3.1, 'lockM'), [OUTER], keep=True)
    yn = 34.8 + math.sqrt(1.7 ** 2 - 1.1 ** 2)
    tip = 37.3 if not off else 36.5
    # серия Ø64 (off): борт ближе к соседу, гнездо короче — условно, чертежа нет
    lf = [('L', (4.5, -r0), (3.3, -tip)), ('L', (3.3, -tip), (1.1, -tip)), ('L', (1.1, -tip), (1.1, -yn)), ('A', (0, -34.8), (1.1, -yn), (-1.1, -yn), False),
          ('L', (-1.1, -yn), (-1.1, -tip)), ('L', (-1.1, -tip), (-3.3, -tip)), ('L', (-3.3, -tip), (-4.5, -r0)), ('L', (-4.5, -r0), (4.5, -r0))]
    B.op('cut', B.prism_y(lf, 0, 3.1, 'lockF'), [OUTER], keep=True)
    return parts + ['lockM', 'lockF']


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for key in (sys.argv[2:] or list(ITEMS)):
        base = os.path.join(OUT, key)
        for cls in (Builder, MeshBuilder):
            with sc.headless(allow_paths=[OUT]) as d:
                parts = build(cls(d), key)
                names = {p[0]: p[1] for p in parts if isinstance(p, tuple)}
                if cls is Builder:                           # модель для владельца и перестройки
                    d.cmd.file.save_as(path=base + '.sc')
                    d.cmd.file.export(path=base + '.step', format='step')
                    continue
                d.cmd.file.export_obj(path=base + '.obj', chord=0.05, curved_faces='chord', flat_faces='compact')
        T, skip = [], False
        for l in open(base + '.obj', encoding='utf-8').read().split('\n'):
            if l[:2] in ('o ', 'g '):
                b = l[2:].strip()
                b = names.get(b, re.sub(r' \(\d+\)$', '', b))
                skip = b == 'outer'
                l = l[:2] + b
            if skip and not l.startswith('v'):
                continue
            T.append(l)
        open(base + '.obj', 'w', encoding='utf-8').write('\n'.join(T))
        print(key, sum(1 for l in T if l.startswith('f ')), 'граней;', [l[2:] for l in T if l[:2] in ('o ', 'g ')])
