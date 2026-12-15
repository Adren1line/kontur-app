#!/usr/bin/env python3
"""mz4: пересборка петли Morelli HH-1/HH-2 без потери данных model.json (meta.door, meta.cut, meta.kin.links добавлены после make_morelli.py —
тот перезаписал бы их): build_morelli.py -> model.obj / model.mtl (tools/sc-obj.js, цвета частей — из model.json), model.step, source.sc
и замкнутые тела для теста 1320 (tests/fixtures/morelli-hh-solids.json: вершины и треугольники по частям, все торцы; звенья — как в модели).
Пути — по месту файла (рабочая папка), временное — /home/claude/sc/<имя папки>/morelli. Запуск: python3 -I -B install_morelli.py"""
import sys, os, json, shutil, subprocess
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
TMP = '/home/claude/sc/%s/morelli' % os.path.basename(ROOT)
DST = os.path.join(ROOT, 'models/src/building/doorhinge/morelli-hh')
FIX = os.path.join(ROOT, 'tests/fixtures/morelli-hh-solids.json')


def closed_parts(path):
    """closed.obj (o <часть>, общие номера вершин) -> {часть: {v: [x, y, z, …], t: [i, j, k, …]}} с округлением до 0,001 мм."""
    V, parts, cur = [], {}, None
    for ln in open(path):
        if ln.startswith('v '):
            V.append([float(x) for x in ln.split()[1:4]])
        elif ln.startswith('o '):
            cur = parts.setdefault(ln.split()[1], {'v': [], 't': [], 'm': {}})
        elif ln.startswith('f '):
            ix = [int(t.split('/')[0]) - 1 for t in ln.split()[1:]]
            for k in range(1, len(ix) - 1):
                for i in (ix[0], ix[k], ix[k + 1]):
                    key = tuple(round(c, 3) for c in V[i])
                    if key not in cur['m']:
                        cur['m'][key] = len(cur['m'])
                        cur['v'] += key
                    cur['t'].append(cur['m'][key])
    return {k: {'v': p['v'], 't': p['t']} for k, p in parts.items() if p['t']}


def main():
    os.makedirs(TMP, exist_ok=True)
    subprocess.run(['python3', '-I', '-B', os.path.join(HERE, 'build_morelli.py'), TMP], check=True)
    J = json.load(open(os.path.join(DST, 'model.json'), encoding='utf-8'))
    colors = {p['id']: p['col'] for p in J['parts']}
    subprocess.run(['node', os.path.join(ROOT, 'tools/sc-obj.js'), os.path.join(TMP, 'morelli.obj'), DST] + sum([['--color', '%s=%s' % kv] for kv in colors.items()], []), check=True, cwd=ROOT)
    shutil.copy(os.path.join(TMP, 'morelli.step'), os.path.join(DST, 'model.step'))
    shutil.copy(os.path.join(TMP, 'morelli.sc'), os.path.join(DST, 'source.sc'))
    P = closed_parts(os.path.join(TMP, 'closed.obj'))
    assert set(P) == set(colors), 'части замкнутых тел не совпали с model.json'
    json.dump({'note': 'замкнутые тела петли Morelli HH (все торцы) для проверки пересечений, тест 1320; пишет models/src/building/doorhw/install_morelli.py', 'parts': P},
              open(FIX, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('установлено:', DST, '| тела для теста:', FIX, os.path.getsize(FIX) // 1024, 'КБ')


if __name__ == '__main__':
    main()
