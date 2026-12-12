#!/usr/bin/env python3
"""Наконечники проводов щита в SolidCraft: параметрически по таблицам базы знаний (Контур).
Запуск:  python3 -I models/src/electrical/lug/build_lugs.py   (нужен пакет solidcraft; папка записи — рядом со скриптом)
Источник чисел — «База знаний Контур/10 Производители/Наконечники — KYK и втулочные.md»: кольцевые KYK — таблица владельца (A, B, D, L, l, цвет), втулочные DIN 46228-4 (Phoenix Contact, Helukabel M91912).
Таблицы лежат в table.json (пишет tools/gen-lugs.js из таблицы вверху скрипта и сверяет с базой знаний).
ДОПУЩЕНИЯ (как в программе, src/blocks/electrical/wire-lugs.js; в таблицах владельца их нет — только для картинки):
  RING_T      толщина листа кольца 0,8 мм;
  шейка       кубическая кривая от касательной окружности B (угол 55 градусов) к гильзе; гильза rb = D/2 - 0,7, полуширина шейки 0,85 rb;
  манжета KYK конус на первых 15 % длины l, дальше цилиндр D;
  манжета DIN конус на первых 55 % длины l1 - l2, дальше цилиндр d2 (допущение программы);
  вилочный    размеры A, B, D, L, l как у кольцевого того же сечения (слово владельца 2026-12-06); длина рогов в таблице не дана:
              рога обрезаны на x = -0,25 B (допущение программы, MISSING-lug.md).
Оси Контура (мм): кольцевой/вилочный — центр кольца в начале, хвост и провод вдоль +Z, ширина вдоль X, лист по Y (толщина симметрично);
  втулочный — торец гильзы в начале, провод вдоль +Z. Изделия разложены вдоль X с шагом PITCH (смещения — в items.json).
"""
import json, math, os, sys
import solidcraft as sc

HERE = os.path.dirname(os.path.abspath(__file__))
SC_DIR = '/home/claude/sc/lg1'
RING_T = 0.8  # допущение: толщины листа в таблице нет (как RING_T в wire-lugs.js)
# таблицы — models/src/electrical/lug/table.json (его пишет tools/gen-lugs.js из таблицы вверху скрипта; источник — база знаний)
TAB = json.load(open(os.path.join(HERE, 'table.json'), encoding='utf-8'))
FERRULES = [(f['mm2'], f['col'], f['l1'], f['l2'], f['d1'], f['d2'], f['s1']) for f in TAB['ferrules']]
HEX, METAL, PLATE = TAB['hex'], TAB['metal'], TAB['plate']


def rings_from_kb():
    """Таблица KYK: [{code,type,s,A,B,D,L,l,col}]."""
    return TAB['rings']


def rd(x):
    return round(x, 9)


def revolve(d, pts, name, off):
    """Тело вращения вокруг оси Z через (off, 0): pts — [r, z] замкнутого контура."""
    d.cmd.sketch.create(plane={'origin': [off, 0, 0], 'x_dir': [1, 0, 0], 'y_dir': [0, 0, 1]}, name=name)
    d.cmd.sketch.line(points=[[rd(r), rd(z)] for r, z in pts] + [[rd(pts[0][0]), rd(pts[0][1])]])
    d.cmd.sketch.finish()
    d.cmd.solid.revolve(axis='y', angle=360, body_name=name)


def contour(d, B, A, hw, xn, xe, R, fork):
    """Плоская часть: эскиз в осях (x -> Z, y -> X), как ringContour / forkContour программы."""
    g = A / 2
    phi = math.radians(55)
    p0 = (R * math.cos(phi), R * math.sin(phi))
    t0 = (math.sin(phi), -math.cos(phi))
    p1 = (max(xn, p0[0] + 0.6), hw)
    k = max(0.4, (p1[0] - p0[0]) * 0.45)
    c1 = (p0[0] + t0[0] * k, p0[1] + t0[1] * k)
    c2 = (p1[0] - k, p1[1])
    f = lambda p: [rd(p[0]), rd(p[1])]
    m = lambda p: (p[0], -p[1])
    d.cmd.sketch.spline.control_point(points=[f(p1), f(c2), f(c1), f(p0)], degree=3)
    if not fork:
        d.cmd.sketch.arc.center_point(center=[0, 0], start=f(p0), end=f(m(p0)))
    else:
        xt = -R * 0.5
        yo = math.sqrt(R * R - xt * xt)
        rt = (yo - g) / 2
        yc = (yo + g) / 2
        th = math.atan2(yo, xt)
        a = lambda ang: (R * math.cos(ang), R * math.sin(ang))
        d.cmd.sketch.arc.center_point(center=[0, 0], start=f(p0), end=f(a(th)))                  # кольцо до верхнего рога
        d.cmd.sketch.arc.center_point(center=[rd(xt), rd(yc)], start=f((xt, yo)), end=f((xt, g)))  # конец верхнего рога (через -x)
        d.cmd.sketch.line(points=[f((xt, g)), [0, rd(g)]])
        d.cmd.sketch.arc.center_point(center=[0, 0], start=[0, rd(g)], end=[0, rd(-g)], clockwise=True)  # дно зева через +x
        d.cmd.sketch.line(points=[[0, rd(-g)], f((xt, -g))])
        d.cmd.sketch.arc.center_point(center=[rd(xt), rd(-yc)], start=f((xt, -g)), end=f((xt, -yo)))
        d.cmd.sketch.arc.center_point(center=[0, 0], start=f((xt, -yo)), end=f(m(p0)))
    d.cmd.sketch.spline.control_point(points=[f(m(p0)), f(m(c1)), f(m(c2)), f(m(p1))], degree=3)
    d.cmd.sketch.line(points=[f(m(p1)), [rd(xe), rd(-hw)], [rd(xe), rd(hw)], f(p1)])


def ring_item(d, r, off, fork):
    A, B, D, L, l = r['A'], r['B'], r['D'], r['L'], r['l']
    R, c0 = B / 2, B / 2
    rb = D / 2 - 0.7
    hw = rb * 0.85
    xc = L - l
    xn = xc - c0 + 0.2
    xe = xn + 1.2
    pre = ('f' if fork else 'r') + r['code']
    d.cmd.sketch.create(plane={'origin': [off, 0, 0], 'x_dir': [0, 0, 1], 'y_dir': [1, 0, 0]}, name=pre + 's')
    contour(d, B, A, hw, xn, xe, R, fork)
    if not fork:
        d.cmd.sketch.circle.center(center=[0, 0], diameter=A)
    d.cmd.sketch.finish()
    d.cmd.solid.extrude(distance=RING_T, direction='symmetric', body_name=pre + '_plate')
    z0 = xn - 0.4
    z1 = L - c0
    revolve(d, [(0, z0), (rb, z0), (rb, z1 - 0.5), (0, z1 - 0.5)], pre + '_tube', off)
    s0 = xc - c0
    revolve(d, [(rb, s0), (rb + 0.1, s0), (D / 2, s0 + 0.15 * (z1 - s0)), (D / 2, z1), (rb, z1)], pre + '_collar', off)
    return pre


def ferrule_item(d, f, off):
    mm2, col, l1, l2, d1, d2, s1 = f
    ri = d1 / 2
    ro = ri + s1
    rc = d2 / 2
    lc = (l1 - l2) * 0.55
    pre = 'd' + str(mm2).replace('.', '_')
    revolve(d, [(ri, 0), (ro, 0), (ro, l2), (ri, l2 - 0.6)], pre + '_sleeve', off)
    revolve(d, [(ro, l2), (rc, l2 + lc), (rc, l1), (ro, l1)], pre + '_collar', off)
    return pre


CHORD_FLAT = 0.1   # плоская часть (кольцо, шейка, зев): хорда 0,1 мм — дуга R до 9,5 мм без ступенек
CHORD_ROUND = 1.0  # тела вращения (гильза, манжета): сетка 24 грани по окружности — минимум, нужный для гладкой окружности


def export_merged(d, path, bodies):
    """OBJ двумя выгрузками (разная хорда для плоской части и тел вращения), склеенными в один файл."""
    parts = []
    for tag, chord in (('plate', CHORD_FLAT), ('round', CHORD_ROUND)):
        names = [b for b in bodies if b.endswith('_plate') == (tag == 'plate')]
        if not names:
            continue
        tmp = path + '.' + tag + '.tmp'
        d.cmd.file.export_obj(path=tmp, bodies=names, chord=chord)
        parts.append(tmp)
    out, voff = ['# SolidCraft OBJ export (mm), merged from two chords'], 0
    for tmp in parts:
        nv = 0
        for ln in open(tmp):
            if ln.startswith('v '):
                nv += 1
                out.append(ln.rstrip('\n'))
            elif ln.startswith('o '):
                out.append(ln.rstrip('\n'))
            elif ln.startswith('f '):
                out.append('f ' + ' '.join(str(int(t.split('/')[0]) + voff) + '//1' for t in ln.split()[1:]))
        voff += nv
        os.remove(tmp)
    open(path, 'w').write('\n'.join(out) + '\n')


def build(kind):
    d = sc.headless(allow_paths=['/home/claude/sc'])
    items = []
    colors = {}
    if kind == 'ferrule':
        for i, f in enumerate(FERRULES):
            off = i * 25
            pre = ferrule_item(d, f, off)
            items.append(dict(id=pre, mm2=f[0], o=[off, 0, 0], col=f[1]))
            colors[pre + '_sleeve'] = METAL
            colors[pre + '_collar'] = HEX[f[1]]
    else:
        for i, r in enumerate(rings_from_kb()):
            off = i * 30
            pre = ring_item(d, r, off, kind == 'fork')
            items.append(dict(id=pre, code=r['code'], type=r['type'], o=[off, 0, 0], col=r['col']))
            colors[pre + '_plate'] = PLATE
            colors[pre + '_tube'] = METAL
            colors[pre + '_collar'] = HEX[r['col']]
    name = {'ferrule': 'din46228-ferrule', 'ring': 'kyk-ring', 'fork': 'kyk-fork'}[kind]
    os.makedirs(SC_DIR, exist_ok=True)
    out = os.path.join(HERE, name)
    os.makedirs(out, exist_ok=True)
    d.cmd.file.save_as(path=os.path.join(out, 'source.sc'))
    d.cmd.file.export(path=os.path.join(out, 'model.step'), format='step')
    export_merged(d, os.path.join(SC_DIR, name + '.obj'), list(colors))
    json.dump(dict(items=items, colors=colors), open(os.path.join(out, 'items.json'), 'w'), ensure_ascii=False, indent=1)
    print(kind, len(items), d.changes())


if __name__ == '__main__':
    for k in (sys.argv[1:] or ['ferrule', 'ring', 'fork']):
        build(k)
