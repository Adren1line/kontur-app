#!/usr/bin/env python3
"""Пути сборки дверной фурнитуры для своей рабочей папки (fl1): dh_post.ROOT и dh_make.LIB / SHOTS / IN / TMP записаны под папку dh1 — здесь они
переназначаются на корень репозитория, в котором лежит этот файл, и на scratchpad/<имя>; снимки — dh_render.js (затенение как в программе: сглаживание с порогом 57°).
Использование в make_*.py:  import fl_paths; fl_paths.use('fl1')  — до обращения к dh_make.TMP / SHOTS / IN."""
import os, subprocess
import dh_post, dh_make

HERE = os.path.dirname(os.path.abspath(__file__))


def shots(obj, out_dir, views=None, size=800):
    """Снимки модели с заданных сторон (dh_render.js): имя вида -> (dx, dy, dz, ux, uy, uz)."""
    os.makedirs(out_dir, exist_ok=True)
    views = views or dh_post.VIEWS
    args = ['%s=%s' % (n, ','.join(str(x) for x in v)) for n, v in views.items()]
    subprocess.run(['node', os.path.join(HERE, 'dh_render.js'), obj, out_dir] + args + ['--size=%d' % size], check=True)


def use(name):
    """Направить сборку на корень этого репозитория и scratchpad/<name>; временные файлы SolidCraft — /home/claude/sc/<name>/make."""
    root = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
    dh_post.ROOT = dh_make.ROOT = root
    dh_make.LIB = os.path.join(root, 'models/src/building')
    dh_make.SHOTS = os.path.join(root, 'scratchpad', name, 'shots')
    dh_make.IN = os.path.join(root, 'scratchpad', name, 'in')
    dh_make.TMP = '/home/claude/sc/%s/make' % name
    dh_make.SRC = 'чертёж владельца 2026-12-14 (%s); модель — SolidCraft (models/src/building/doorhw/%s), сетка из тех же контуров (dhlib.py)'
    dh_make.shots = dh_post.shots = shots
    os.makedirs(dh_make.TMP, exist_ok=True)
    os.makedirs(dh_make.SHOTS, exist_ok=True)
    return root
