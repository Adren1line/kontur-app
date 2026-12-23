#!/usr/bin/env python3
"""Удлинённые настенные уголки TECEflex 16 × Rp ½″: 768502 (латунь) / 708614 (кремнистая бронза) — 82 мм, 768503 (латунь) — 54 мм. SolidCraft + сетка (mp2, 2026-12-23).

Источник — каталог «TECE Системы трубопроводов» 01/2026: таблицы и чертежи стр. 55–56, фото стр. 18.
  «таблица» — L1, L2, L3, Z1, Z2;
  «чертёж»  — координата линии векторного чертежа стр. 56 (масштаб по L3 = 82: 0,7748 мм на пункт; L1 и L2 сходятся с таблицей до 0,1);
  «768516»  — промер модели производителя обычного уголка (библиотека): у 768503 на стр. 55 повторён чертёж обычного уголка
              (не в масштабе 54 мм), а на фото стр. 18 — та же форма, что у модели 768516, с длинной шейкой.
Оси Контура: X вдоль стены, Y в помещение, Z вверх; начало — задняя грань фланца на оси резьбы, труба вниз.

Запуск: python3 -B tools/sc-tece-elbows.py [артикул …]   (рабочая папка SolidCraft — /tmp/mp2/sc)
"""
import importlib.util, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ARGS = sys.argv[1:]
sys.argv = sys.argv[:1]
_sp = importlib.util.spec_from_file_location('plates', os.path.join(HERE, 'sc-tece-plates.py'))
P = importlib.util.module_from_spec(_sp)
_sp.loader.exec_module(P)  # общие: контуры отверстий, запись model.json / OBJ, сверка объёма
D = P.D
WORK = '/tmp/mp2/sc'

AX = 15.0                 # ось трубы от задней грани фланца: L3 − L2 (таблица)
PITCH = 25.4 / 14         # шаг резьбы G ½″
R_MAJ, R_MIN = 10.47, 9.9  # резьба: наружный радиус (чертёж), внутренний (768516)
BORE = 4.6                # канал (768516)

# socket: наружный профиль (радиус, y) от шейки к торцу; stem: профиль трубного конца (радиус, −z); neck: радиус шейки, ушки: центр и радиус скругления
LONG = dict(L3=82.0, L1=40.0, thr=42.0, neck=8.25, tip=(19.4, 5.6), low=8.25, pad=(11.2, 18.8, -7.3, 4.15, 8.7),
            socket=[(8.25, 31.26), (8.7, 32.6), (9.75, 33.87), (12.75, 35.6), (13.25, 36.46), (13.25, 81.5), (12.75, 82.0)],          # чертёж
            stem=[(6.75, 6.0), (6.75, 18.4), (7.0, 18.75), (7.0, 21.75), (11.0, 21.75), (11.0, 24.75), (7.0, 24.75), (6.35, 25.45)])  # чертёж
MID = dict(L3=54.0, L1=41.0, thr=14.0, neck=8.0, tip=(19.95, 5.75), low=8.1, pad=(11.5, 18.5, -8.2, 3.2, 8.45),
           socket=[(8.0, 32.4), (8.6, 33.3), (12.75, 37.5), (12.75, 50.0), (13.8, 51.0), (13.8, 54.0)],                              # 768516, сдвиг 12 мм по L2
           stem=[(6.75, 6.0), (6.75, 18.6), (7.0, 19.3), (7.0, 22.6), (11.0, 22.6), (11.0, 25.8), (6.35, 25.8)])                      # 768516
ART = {'768502': (LONG, 'Уголок с настенным креплением удлинённый 16 × Rp ½″, 82 мм, латунь', 'Table p. 56 (L1 40, L2 67, L3 82, Z1 25, Z2 25), outline by the vector drawing p. 56.'),
       '708614': (LONG, 'Уголок с настенным креплением удлинённый 16 × Rp ½″, 82 мм, кремнистая бронза', 'Table p. 56 (the sizes of 768502), outline by the vector drawing p. 56.'),
       '768503': (MID, 'Уголок с настенным креплением 16 × Rp ½″, длина 54 мм, латунь', 'Table p. 55 (L1 41, L2 39, L3 54, Z1 25, Z2 25); the drawing p. 55 repeats the ordinary elbow, the outline is that of the maker model 768516 with the neck 12 mm longer (photo p. 18).')}


def flange(tip, low):
    """Контур фланца (u = Z, v = X): три ушка под 0 / 90 / 180°, низ — клин до −low."""
    c, r = tip
    a0 = math.radians(74)
    ear = [(c + r * math.cos(a), r * math.sin(a)) for a in (-a0 + 2 * a0 * k / 12 for k in range(13))]
    out = [(0.0, -low)]
    out += ear                                             # +X
    out += [(7.3, 7.3)]
    out += [(-y, x) for x, y in ear]                       # +Z
    out += [(-7.3, 7.3)]
    out += [(-x, -y) for x, y in ear]                      # −X
    return D.poly([(z, x) for x, z in out])


def profile(E):
    """Профиль вращения вокруг Y (радиус, y): шейка с галтелью R4 у фланца, раструб, торец, резьба кольцами, сверление."""
    n = E['neck']
    pr = [(0.0, 0.5), (n + 4.0, 0.5), (n + 4.0, 4.0)]
    pr += [(n + 4.0 - 4.0 * math.sin(a), 8.0 - 4.0 * math.cos(a)) for a in (math.radians(22.5 * k) for k in range(1, 5))]
    pr += E['socket']
    L = E['L3']
    pr += [(R_MAJ + 0.5, L), (R_MAJ, L - 0.5)]
    y, end = L - 0.5, L - E['thr']
    while y - PITCH > end + 0.2:
        pr += [(R_MIN, y - PITCH / 2), (R_MAJ, y - PITCH)]
        y -= PITCH
    pr += [(R_MIN, end), (BORE, end - 3.0), (BORE, 11.0), (0.0, 11.0)]
    return pr


def stem(E):
    """Профиль трубного конца вокруг Z (радиус, z): упор втулки и пять зубцов (чертёж), канал насквозь."""
    L = E['L1']
    pr = [(BORE, -6.0)] + [(r, -z) for r, z in E['stem']]
    z = E['stem'][-1][1]
    for a, b in ((26.75, 27.75), (28.75, 29.75)):          # два кольца
        pr += [(6.35, -a), (6.75, -a), (6.75, -b), (6.35, -b)]
    for k in range(4):                                     # пилообразные зубцы, шаг 2,3
        z = 30.55 + 2.3 * k
        pr += [(6.35, -z), (6.75, -z - 0.27), (6.35, -z - 1.3)]
    pr += [(6.35, -L + 0.3), (6.05, -L), (BORE, -L)]
    return pr


def build(art):
    E, name, note = ART[art]
    P.NAMES[art] = (name, 'walle2')
    P.COL['Body'] = '#b8814a' if art == '708614' else P.BRASS
    ctx = D.Ctx(WORK)
    H = [P.cpath(20 * math.cos(a), 20 * math.sin(a), 5.4, 20) for a in (0, math.pi / 2, math.pi)]
    out = flange(E['tip'], E['low'])
    ctx.prism('Body', '+Y', 0, 4.0, out, [h[0] for h in H], mesh=False)
    ctx.mesh_prism('Body', '+Y', 0, 4.0, out, [h[1] for h in H])
    ctx.lathe('Body', 'Y', (0, 0, 0), profile(E), 28, op='join')
    # галтель у фланца — только сверху и по бокам: снизу фланец срезан (чертёж)
    ctx.prism('c', '+Y', -1.0, 9.0, D.rect(-14.0, -14.0, -E['low'], 14.0), op='cut', targets=['Body'], mesh=False)
    V = ctx.M.bodies['Body'][0]
    V[:] = [(v[0], v[1], max(v[2], -E['low'])) if v[1] < 8.01 else v for v in V]
    ctx.lathe('Body', 'Z', (0, AX, 0), stem(E), 24, op='join')
    y0, y1, z0, z1, x = E['pad']                           # площадка под марку по бокам шейки
    for s in (-1, 1):
        ctx.prism('Body', '+Y', y0, y1 - y0, D.rect(z0, min(s * 6.5, s * x), z1, max(s * 6.5, s * x)), op='join', targets=['Body'])
    base = os.path.join(WORK, 'tece-' + art)
    ctx.save(base, obj=False)
    ports = [{'id': 'a', 's': '', 'd': 16, 'p': [0, AX, -E['L1']], 'dir': [0, 0, -1], 'n': 'труба Ø16'},
             {'id': 'b', 's': '', 'd': 15, 'p': [0, E['L3'], 0], 'dir': [0, 1, 0], 'n': 'резьба Rp ½″', 'thr': '1/2'}]
    meta = {'d': [16], 'c': [0, AX, 0], 'len': E['L3'], 'thrd': E['thr'], 'pipe': [{'id': 'a', 'd': 16, 'stop': 25.0}]}
    P.SRC = 'SolidCraft model (mp2, 2026-12-23, tools/sc-tece-elbows.py): TECE pipe systems catalogue 01/2026. '
    P.write(art, ctx, base, ['Body'], meta, ports, note)
    P.check(ctx, ['Body'])


if __name__ == '__main__':
    for a in ART:
        if not ARGS or a in ARGS:
            build(a)
