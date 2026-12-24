#!/usr/bin/env python3
"""Собранные сетки (build_bt.py) → папки библиотеки: model.obj.gz, model.mtl, model.json.
Запуск:  python3 -I pack_bt.py <папка с .obj> [id …]     (нужен node для tools/sc-obj.js)"""
import gzip
import json
import math
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
sys.path.insert(0, HERE)
from bt_data import BOX, COLS, DATA, FIN, PART, PLATES, SUP, TINT  # noqa: E402

SRC = 'модель построена в SolidCraft (../build_bt.py) по %s; что принято по фото или условно — ../MISSING-bt1.md'
CAT = 'каталогу BTicino Living Now 2025 (AD-EXLNW25C) и техническим листам изделий'
# вид издали: полоса подсветки и цифры «21»
FAR = {'bt-thermo': [[-22.3, -13, 22.3, 14, 'band8'], [-18, 9.5, -7, 11.5, '#ffffff', 1], [-8.5, 1, -6, 10, '#ffffff', 1], [-18, -1, -7, 1, '#ffffff', 1], [-18.6, -10, -16, 0, '#ffffff', 1], [-18, -11.5, -7, -9.5, '#ffffff', 1], [7, -11.5, 9.8, 11.5, '#ffffff', 1]]}
YEL, GREY, SOFT = '#d8c23c', '#4b4d51', '#dfb01a'


def parts_of(path):
    return [l[2:].strip() for l in open(path, encoding='utf-8') if l.startswith('o ')]


def write(i, src, J, color):
    out = os.path.join(HERE, i)
    os.makedirs(out, exist_ok=True)
    args = [a for k, c in color.items() for a in ('--color', '%s=%s' % (k, c))]
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'sc-obj.js'), os.path.join(src, i + '.obj'), out] + args, check=True, stdout=subprocess.DEVNULL)
    p = os.path.join(out, 'model.obj')
    with open(p, 'rb') as f, open(p + '.gz', 'wb') as g:
        with gzip.GzipFile(filename='', fileobj=g, mode='wb', compresslevel=9, mtime=0) as z:
            z.write(f.read())
    os.remove(p)
    with open(os.path.join(out, 'model.json'), 'w', encoding='utf-8') as f:
        json.dump(J, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(i, os.path.getsize(p + '.gz') // 1024, 'КБ')


def head(i, typ, name, art, by, P, tag, meta):
    return {'id': i, 'section': 'electrical', 'type': typ, 'brand': 'BTicino', 'series': 'Living Now', 'art': art, 'name': name, 'source': SRC % by, 'units': 'mm', 'axes': ['x', 'y', 'z'], 'origin': [0, 0, 0], 'materials': {},
            'parts': [{'id': p, 'tag': tag(p), 'select': {'mat': p}} for p in P], 'meta': meta, 'ports': []}


r1 = lambda v: round(v + 0.0, 2) + 0.0


def box_meta(i, D):
    """Вводы: точка на оси, направление, Ø; X построения = −x модели."""
    ko = []
    if D['wall'] == 'solid':
        bA, bL = D.get('body', (68, 68))
        for side in ('kx', 'kz'):
            for k, s, c, w, d0, d1 in D[side]:
                dep = d1 - w / 2 if D.get('body') else (d0 + d1) / 2
                p, u = ([-s * bA / 2, -dep, c], [-s, 0, 0]) if side == 'kx' else ([-c, -dep, s * bL / 2], [0, 0, s])
                ko.append({'id': k, 'p': [r1(v) for v in p], 'dir': u, 'd': w})
        ko += [{'id': k, 'p': [0, -D['E'], z], 'dir': [0, -1, 0], 'd': 25} for k, z in D.get('kb', [])] + [{'id': k, 'p': [-x, -D['E'], z], 'dir': [0, -1, 0], 'd': 20} for k, x, z in D.get('kbase', [])]
    else:
        for k, x, z, a, w in D['soft']:
            q = math.radians(a)
            ko.append({'id': k, 'p': [r1(-x), -34, r1(z)], 'dir': [r1(-math.cos(q)) if a % 90 else -int(round(math.cos(q))), 0, r1(math.sin(q)) if a % 90 else 0], 'd': w})
    m = {'mark': D['art'].lower(), 'label': 'BTicino %s — %s' % (D['art'], D['text'].replace(' мм', '')), 'col': YEL if D['wall'] == 'solid' else GREY, 'wall': D['wall'], 'mods': D.get('m', D['n']), 'use': 'std',
         'w': D['B'], 'h': D.get('A', 71), 'dep': D['dep'], 'nicheDep': math.ceil(D['E'] + 1.3), 'pitch': 0, 'niche': max(D['B'], D.get('A', 71)), 'screws': [list(s) for s in D.get('screws', [(30, 0), (-30, 0), (0, 30), (0, -30)])], 'ko': ko}
    if D['wall'] == 'hollow':
        m['drill'] = {'d': 68, 'n': D['n'], 'step': D['step']}
    return m


if __name__ == '__main__':
    src, want = os.path.abspath(sys.argv[1]), sys.argv[2:]
    ok = lambda i: not want or i in want
    for i, D in DATA.items():
        if not ok(i):
            continue
        P = parts_of(os.path.join(src, i + '.obj'))
        g = {}
        for p in P:
            g.setdefault(PART[p][2], []).append(p)
        m = {'mods': sorted({a['mod'] for a in D['arts']}), 'front': D['front'], 'back': D['back'], 'wireGap': 7, 'groups': g, 'opt': [p for p in P if p in ('cover1', 'cover2', 'cover3', 'half') and i != 'bt-card'], 'tint': [p for p in P if p in TINT], 'arts': D['arts'],
             'cols': {n: c for n, (c, _) in COLS.items()}, 'hex': {n: h for n, (_, h) in COLS.items()}}
        if 'skin' in D:                                       # лицо — стекло со светящимися знаками, без отдельной клавиши
            m.update(surf={'glass': [p for p in P if p == 'glass' or p[:4] == 'band'], 'lit': ['lit']}, skin=D['skin'], far=FAR[i])
        write(i, src, head(i, 'mech-bt', D['name'], D['arts'][0]['art'], CAT, P, lambda p: PART[p][0], m), {p: PART[p][1] for p in P})
    if ok('bt-plate'):
        T = {'side': 'Рамка: полоса', 'mid': 'Рамка: средняя полоса', 'bar': 'Рамка: планка клавиш'}
        P = parts_of(os.path.join(src, 'bt-plate.obj'))
        m = {'module': 22.5, 'side': 28.75, 'mid': 26, 'h': 86, 'pitch': 71, 'front': 9.7, 'plates': PLATES, 'fin': [{'code': c, 'n': n, 'col': h, 'mat': t} for c, n, h, t in FIN]}
        write('bt-plate', src, head('bt-plate', 'mech-bt-frame', 'Рамка Living Now', 'KA48••', CAT, P, lambda p: T[p], m), {'side': '#f2f2ef', 'mid': '#f2f2ef', 'bar': '#2b2d30'})
    for i, D in SUP.items():
        if ok(i):
            P = parts_of(os.path.join(src, i + '.obj'))
            T = {'support': 'Суппорт ' + D['art'], 'metal': 'Суппорт: металлические ушки', 'screw': 'Винты крепления'}
            m = {'mods': D['n'], 'size': D['size'], 'front': D['front'], 'back': D['back']}
            write(i, src, head(i, 'mech-bt-sup', 'Суппорт Living Now на %d модул%s %s' % (D['n'], 'ей' if D['n'] > 4 else 'я', D['art']), D['art'], 'листу F02847EN и каталогу', P, lambda p: T[p], m), {'support': '#33363a', 'metal': '#c3c7cb', 'screw': '#c3c7cb'})
    for i, D in BOX.items():
        if ok(i):
            P = parts_of(os.path.join(src, i + '.obj'))
            hol = D['wall'] == 'hollow'
            n = D.get('m', D['n'])
            nm = 'Подрозетник BTicino %s на %d модул%s, %s (%s)' % (D['art'], n, 'ей' if n > 4 else 'я', 'для гипсокартона' if hol else 'для кирпича и бетона', D['text'])
            col = {p: SOFT if hol and p[:2] == 'ko' else '#c3c7cb' if p == 'clip' else GREY if hol else YEL for p in P}
            write(i, src, head(i, 'backbox-bt', nm, D['art'], 'листу ' + ('IDP001658 / IDP002016' if hol else 'BT00261-A-UK'), P, lambda p: 'Подрозетник: ' + {'body': 'корпус', 'clip': 'крепёж'}.get(p, 'выбивной ввод'), box_meta(i, D)), col)
