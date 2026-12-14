#!/usr/bin/env python3
"""После построения (dh1): поза (поворот тел вокруг оси), установка в папку модели (tools/sc-obj.js), снимки 6 сторон + изометрия рядом с чертежом.
Функции: pose(obj_in, obj_out, bodies, axis, point, deg); install(obj, folder, colors); shots(folder_obj, out_dir, prefix, drawing, crop)."""
import math, os, subprocess, shutil, sys

ROOT = '/home/claude/kontur-src/.claude/worktrees/dh1'


def pose(obj_in, obj_out, bodies, axis, point, deg):
    """Повернуть вершины указанных тел (по `o <имя>`) на deg градусов вокруг оси axis ('X'|'Y'|'Z') через точку point (против часовой при взгляде с конца оси)."""
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    ax = 'XYZ'.index(axis)
    i, j = [k for k in range(3) if k != ax]
    out, cur = [], None
    for line in open(obj_in, encoding='utf-8').read().split('\n'):
        if line.startswith('o '):
            cur = line[2:].strip()
        if line.startswith('v ') and cur in bodies:
            p = [float(x) for x in line.split()[1:4]]
            u, v = p[i] - point[i], p[j] - point[j]
            p[i] = point[i] + u * c - v * s
            p[j] = point[j] + u * s + v * c
            line = 'v %.5f %.5f %.5f' % tuple(p)
        out.append(line)
    open(obj_out, 'w', encoding='utf-8').write('\n'.join(out))


def install(obj, folder, colors):
    os.makedirs(folder, exist_ok=True)
    cmd = ['node', os.path.join(ROOT, 'tools/sc-obj.js'), obj, folder] + sum([['--color', '%s=%s' % kv] for kv in colors.items()], [])
    subprocess.run(cmd, check=True, cwd=ROOT)


VIEWS = {   # имя: направление взгляда (откуда смотрим) и «вверх» кадра — в осях Контура/файла
    'front': (0, -1, 0, 0, 0, 1), 'back': (0, 1, 0, 0, 0, 1), 'left': (-1, 0, 0, 0, 0, 1), 'right': (1, 0, 0, 0, 0, 1),
    'top': (0, 0, 1, 0, 1, 0), 'bottom': (0, 0, -1, 0, 1, 0), 'iso': (1, -1, 0.9, 0, 0, 1)}


def shots(obj, out_dir, views=None, size=800):
    os.makedirs(out_dir, exist_ok=True)
    views = views or VIEWS
    args = ['%s=%s' % (n, ','.join(str(x) for x in v)) for n, v in views.items()]
    subprocess.run(['node', os.path.join(ROOT, 'tools/model-compare.js'), obj, out_dir] + args + ['--size=%d' % size], check=True, cwd=ROOT)
