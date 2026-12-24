#!/usr/bin/env python3
"""Собранные сетки (build_atlas.py, build_frames.py) → папки библиотеки: model.obj.gz, model.mtl, model.json.
Запуск:  python3 -I pack_atlas.py <папка с .obj> [id …]     (из корня репозитория не зависит; нужен node для tools/sc-obj.js)"""
import gzip
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
sys.path.insert(0, HERE)
from atlas_data import DATA, FAR, PART  # noqa: E402
from frames_data import FDATA, FPART, SW  # noqa: E402
from gal_data import GCOL, GDATA, GFAR, GFRAMES, GPART  # noqa: E402

PART.update(GPART)
FAR.update(GFAR)

GSRC = 'модель построена в SolidCraft (../build_gal.py) по каталогу static.systeme.ru/catalog/docs/4842955.pdf (с. 42–53, 212), паспортам GAL00.. и каталогу серии 4862360.pdf; что принято по фото или условно — ../MISSING-ag1.md'
SRC = 'модель построена в SolidCraft (../%s) по каталогу static.systeme.ru/catalog/docs/4842955.pdf%s; что принято по фото или условно — ../MISSING-at1.md'
PAGES = {'atlas-switch1': ' и паспорту 988513.pdf', 'atlas-switch2': ' и паспорту 988513.pdf', 'atlas-switch3': ' и паспорту 988513.pdf'}


def parts_of(path):
    return [l[2:].strip() for l in open(path, encoding='utf-8') if l.startswith('o ')]


def write(i, src, J, color):
    out = os.path.join(HERE, i)
    os.makedirs(out, exist_ok=True)
    args = [a for k, c in color.items() for a in ('--color', '%s=%s' % (k, c))]
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'sc-obj.js'), src, out] + args, check=True, stdout=subprocess.DEVNULL)
    p = os.path.join(out, 'model.obj')
    with open(p, 'rb') as f, open(p + '.gz', 'wb') as g:
        with gzip.GzipFile(filename='', fileobj=g, mode='wb', compresslevel=9, mtime=0) as z:
            z.write(f.read())
    os.remove(p)
    with open(os.path.join(out, 'model.json'), 'w', encoding='utf-8') as f:
        json.dump(J, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(i, os.path.getsize(p + '.gz') // 1024, 'КБ')


def head(i, D, typ, name, art):
    gal = i.startswith('gal-')
    return {'id': i, 'section': 'electrical', 'type': typ, 'brand': 'Schneider Electric', 'series': D.get('series', 'ArtGallery' if gal else 'AtlasDesign'), 'art': art, 'name': name,
            'source': GSRC if gal else SRC % ('build_frames.py' if typ == 'mech-frame' else 'build_atlas.py', PAGES.get(i, '')), 'units': 'mm', 'axes': ['x', 'y', 'z'], 'origin': [0, 0, 0], 'materials': {}}


if __name__ == '__main__':
    src, want = os.path.abspath(sys.argv[1]), sys.argv[2:]
    for i, D in {**DATA, **GDATA}.items():
        if want and i not in want:
            continue
        P = parts_of(os.path.join(src, i + '.obj'))
        arts = [{k: v for k, v in a.items() if k != 'step'} for a in D.get('arts', [])]
        gal = i.startswith('gal-')
        ser = 'ArtGallery' if gal else 'AtlasDesign'
        J = head(i, D, D.get('type', 'mech'), D['name'] + ('' if 'AtlasDesign' in D['name'] else ' ' + ser), arts[0]['art'] if arts else D.get('art', ''))
        J['parts'] = [{'id': p, 'tag': PART[p][0], 'select': {'mat': p}} for p in P]
        g = {}
        for p in P:
            g.setdefault(PART[p][2], []).append(p)
        m = {**({'ser': 'gal'} if gal else {}), 'mods': D.get('mods') or sorted({a['mod'] for a in arts}), 'plate': 71, 'pitch': 71, 'cover': D.get('coverW', 70.2 if gal else 55.5), 'coverR': 1 if gal else 1.2, 'front': D['front'], 'back': D['back'], 'screws': 60, 'wireGap': 7, 'groups': g}
        for k in ('total', 'dia', 'box', 'hole', 'use', 'opt', 'move', 'mono', 'surf', 'skin', 'shade'):
            if D.get(k):
                m[k] = D[k]
        if i in FAR:
            m['far'] = FAR[i]
        if arts:
            m['arts'] = arts
            m['cols'] = GCOL if gal else {n: c for c, (n, _) in SW.items()}
        J['meta'], J['ports'] = m, []
        write(i, os.path.join(src, i + '.obj'), J, {p: PART[p][1] for p in P})
    for i, D in {**FDATA, **GFRAMES}.items():
        if want and i not in want:
            continue
        P = parts_of(os.path.join(src, i + '.obj'))
        J = head(i, D, 'mech-frame', D['name'], D['cols'][0][1])
        J['parts'] = [{'id': p, 'tag': FPART[p[:-1]] + {'L': ': левый край', 'M': ': средний кусок', 'R': ': правый край'}[p[-1]], 'select': {'mat': p}} for p in P]
        gal = i.startswith('gal-')
        m = {**({'ser': 'gal'} if gal else {}), 'key': D['key'], 'pitch': 71, 'front': D.get('front', 11.8), 'win': 71.4 if gal else 56.4, 'winR': 1 if gal else 1.6, 'h': D['size'][1], 'posts': D['posts'], 'size': D['size'], 'seg': {s: [p for p in P if p[-1] == s] for s in 'LMR'},
             'cols': [{'n': c[0], 'art': c[1], **{q: h for q, h in zip(D['parts'], c[2:])}} for c in D['cols']]}
        for k in ('sizeTable', 'ip', 'insert', 'mech44'):
            if k in D:
                m[k] = D[k]
        J['meta'], J['ports'] = m, []
        write(i, os.path.join(src, i + '.obj'), J, {p: D['cols'][0][2 + D['parts'].index(p[:-1])] for p in P})
