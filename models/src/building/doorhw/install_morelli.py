#!/usr/bin/env python3
"""Петля Morelli HH-1/HH-2 (hh6): SolidCraft (build_morelli.py) -> чистая сетка (mesh_clean.py) -> папка модели: model.obj / model.mtl
(tools/sc-obj.js, цвета и теги — из model.json), model.step, source.sc; замкнутые тела всех частей для теста 1320 —
tests/fixtures/morelli-hh-solids.json; числа крестовины и выборок в дереве — в model.json (morelli_kin.py, контуры тел). Остальное в
model.json не меняется. Запуск: python3 -I -B models/src/building/doorhw/install_morelli.py"""
import json, os, shutil, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import morelli_kin as K
import mesh_clean as mc

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
TMP = '/home/claude/sc/%s/morelli' % os.path.basename(ROOT)
DST = os.path.join(ROOT, 'models/src/building/doorhinge/morelli-hh')
FIX = os.path.join(ROOT, 'tests/fixtures/morelli-hh-solids.json')
CHORD = 0.018                                                    # тонкая выгрузка: дуги прореживает mesh_clean, лишнее внутри граней он убирает
STEP = lambda r: 15 if r > 3 else 20                             # шаг дуг сетки программы, °
FIXED = ['plateL', 'bodyLU', 'bodyLD', 'blockL', 'boltL1', 'boltL2', 'boltE', 'rodL', 'pin1L']
MOVING = ['plateR', 'bodyRU', 'bodyRD', 'blockD', 'blockR1', 'blockR2', 'boltR1', 'boltR2', 'boltD', 'rodR', 'pin2R']
LINKS = [{'part': 'link1', 'parts': ['link1', 'pin1R', 'pinC']}, {'part': 'link2', 'parts': ['link2', 'pin2L']}]
COL = {'plate': '#adb0af', 'bodyLU': '#9da0a0', 'bodyRU': '#9da0a0', 'bodyLD': '#939696', 'bodyRD': '#939696', 'block': '#878a8c',
       'bolt': '#5a5e62', 'link': '#a2a6a9', 'pin': '#5a5e62', 'rod': '#5a5e62'}
TAG = {'plate': 'Петля скрытая Morelli HH-1/HH-2', 'body': 'Петля скрытая Morelli HH-1/HH-2', 'block': 'Блок регулировки',
       'bolt': 'Винт регулировки', 'link': 'Звено петли', 'pin': 'Ось шарнира звена', 'rod': 'Блок регулировки'}
pick = lambda d, k: next(v for p, v in d.items() if k.startswith(p))


def touching(k):
    """Тела, прижатые к части k при любом угле двери."""
    if k == 'pinC':
        return ['link1', 'link2']
    if k.startswith('pin'):
        return ['link' + k[3]] + {'pin1L': ['blockL'], 'pin2R': ['blockR2']}.get(k, [])
    if k.startswith('link'):
        return ['pinC', 'pin%sL' % k[4], 'pin%sR' % k[4]]
    return [o for o in (FIXED if k in FIXED else MOVING) if o != k]


def write_obj(path, parts):
    n = 1
    with open(path, 'w') as f:
        for k, (V, F) in parts.items():
            f.write('o %s\nusemtl %s\n' % (k, k))
            used = sorted({int(i) for t in F for i in t})
            m = {v: i + n for i, v in enumerate(used)}
            f.writelines('v %.4f %.4f %.4f\n' % tuple(V[v]) for v in used)
            f.writelines('f %d %d %d\n' % tuple(m[int(i)] for i in t) for t in F)
            n += len(used)


def cuts():
    """Выборки в дереве: карта — по её контуру, корпус — по схеме врезки производителя (24 × 78 от лица карты до дна корпуса)."""
    def slot(x, half, r=12, n=12):
        import math
        a = [(x + r * math.cos(math.pi * i / n), half - r + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
        return [[round(p, 3) + 0.0, round(q, 3) + 0.0] for p, q in a + [(2 * x - p, -q) for p, q in a]]
    out = []
    for host, s, x, half, t, d in (('leaf', 'R', 18.5, 52.5, 6.9, 25.5), ('frame', 'L', -18.5, 55, 4.9, 26)):
        out.append({'id': 'card' + s, 'host': host, 'poly': slot(x, half), 'a': 'z', 't': [-t, 0], 'open': '+z',
                    'n': 'выборка карты 24 × %d × %s (plate%s)' % (half * 2, str(t).replace('.', ','), s)})
        out.append({'id': 'body' + s, 'host': host, 'poly': slot(x, 39), 'a': 'z', 't': [-d, -t],
                    'n': 'гнездо корпуса 24 × 78 до глубины %s (body%sU, body%sD)' % (str(d).replace('.', ','), s, s)})
    return out


def main():
    os.makedirs(TMP, exist_ok=True)
    if '--mesh' not in sys.argv:
        subprocess.run(['python3', '-I', '-B', os.path.join(HERE, 'build_morelli.py'), TMP, str(CHORD)], check=True)
    C = {}
    for k, (V, F) in mc.read(os.path.join(TMP, 'mesh.obj')).items():
        assert mc.closed(F), k
        V1, F1, _ = mc.thin_arcs(V, F, STEP)
        C[k] = mc.clean(V1, F1)
        a, b = mc.volume(V, F), mc.volume(*C[k])
        assert mc.closed(C[k][1]) and abs(a - b) < 0.04 * a, (k, a, b)
    assert set(C) == set(FIXED + MOVING + [p for l in LINKS for p in l['parts']]), sorted(C)
    vis = {**mc.seen({k: C[k] for k in FIXED}), **mc.seen({k: C[k] for k in MOVING})}
    out, n = {}, 0
    for k, (V, F) in C.items():
        h = mc.hidden(V, F, [C[o] for o in touching(k)])
        if k in vis:
            h |= ~vis[k]
        out[k] = (V, F[~h])
        n += int((~h).sum())
    order = ['plateL', 'plateR', 'bodyLU', 'bodyLD', 'bodyRU', 'bodyRD', 'blockL', 'blockR1', 'blockR2', 'blockD', 'boltL1', 'boltL2', 'boltR1', 'boltR2',
             'boltE', 'boltD', 'link1', 'link2', 'pinC', 'pin1L', 'pin1R', 'pin2L', 'pin2R', 'rodL', 'rodR']
    write_obj(os.path.join(TMP, 'program.obj'), {k: out[k] for k in order})
    P = os.path.join(DST, 'model.json')
    J = json.load(open(P, encoding='utf-8'))
    J['materials'] = {k: {'tag': pick(TAG, k)} for k in order}
    J['parts'] = [{'id': k, 'col': pick(COL, k), 'tag': pick(TAG, k), 'select': {'mat': [k]}} for k in order]
    M = J['meta']
    M['kin'].update(type='scissor', gap=K.G, p=[K.PX, K.PZ], s=[K.SX, K.SZ], c=[0, K.CZ], arms=[round(K.A, 3), round(K.B, 3)], fixed=FIXED, moving=MOVING, links=LINKS)
    M['cut'] = cuts()
    json.dump(J, open(P, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    open(P, 'a').write('\n')
    subprocess.run(['node', os.path.join(ROOT, 'tools/sc-obj.js'), os.path.join(TMP, 'program.obj'), DST] +
                   sum([['--color', '%s=%s' % (k, pick(COL, k))] for k in order], []), check=True, cwd=ROOT)
    shutil.copy(os.path.join(TMP, 'model.step'), DST)
    shutil.copy(os.path.join(TMP, 'source.sc'), DST)
    json.dump({'note': 'замкнутые тела петли Morelli HH (все грани) для проверки пересечений, тест 1320; пишет models/src/building/doorhw/install_morelli.py',
               'parts': {k: {'v': [round(float(x), 3) for x in V.ravel()], 't': [int(i) for i in F.ravel()]} for k, (V, F) in C.items()}},
              open(FIX, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('установлено:', DST, '| треугольников', n, 'из', sum(len(f) for _, f in C.values()), '| тела для теста', os.path.getsize(FIX) // 1024, 'КБ')


if __name__ == '__main__':
    main()
