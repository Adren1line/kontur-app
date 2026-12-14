#!/usr/bin/env python3
"""Пути сборки дверной фурнитуры — по месту этого файла, а не по папке dh1 (fh1).
dh_post.ROOT и dh_make.LIB / SHOTS / IN / TMP записаны под рабочую папку dh1; make_*.py первой строкой делает `import dh_here` — и сборка идёт
в той рабочей папке, где лежит скрипт: снимки и входы — scratchpad/<имя>/ (имя — переменная DH_NAME, по умолчанию имя рабочей папки), временное —
/home/claude/sc/<имя>/make. Снимки — dh_shot.js (затенение как в программе: сглаживание нормалей по позициям с порогом 57°)."""
import os, sys, subprocess
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
NAME = os.environ.get('DH_NAME') or os.path.basename(ROOT)
_mk = os.makedirs
os.makedirs = lambda *a, **k: None          # dh_make при импорте создаёт временную папку dh1 — не трогаем чужую папку
try:
    import dh_post, dh_make
finally:
    os.makedirs = _mk
dh_post.ROOT = dh_make.ROOT = ROOT
dh_make.LIB = os.path.join(ROOT, 'models/src/building')
dh_make.SHOTS = os.path.join(ROOT, 'scratchpad', NAME, 'shots')
dh_make.IN = os.path.join(ROOT, 'scratchpad', NAME, 'in')
dh_make.TMP = '/home/claude/sc/%s/make' % NAME
dh_make.SRC = 'чертёж владельца 2026-12-14 (%s); модель — SolidCraft (models/src/building/doorhw/%s), сетка из тех же контуров (dhlib.py)'
os.makedirs(dh_make.TMP, exist_ok=True)
os.makedirs(dh_make.SHOTS, exist_ok=True)


def shots(obj, out_dir, views=None, size=800, flat=None):
    """Снимки dh_shot.js: views — {имя: (dx, dy, dz, ux, uy, uz[, zoom])}."""
    os.makedirs(out_dir, exist_ok=True)
    views = views or dh_post.VIEWS
    args = ['%s=%s' % (n, ','.join(str(x) for x in v)) for n, v in views.items()]
    cmd = ['node', os.path.join(HERE, 'dh_shot.js'), obj, out_dir] + args + ['--size=%d' % size]
    if flat:
        cmd.append('--flat=' + ','.join(flat))
    subprocess.run(cmd, check=True, cwd=ROOT)


dh_post.shots = dh_make.shots = shots


def side_by_side(out, tiles, H=None, caption=None):
    """Склейка кадров в ряд: tiles — [(подпись, путь | Image)], высота H (по умолчанию — наибольшая)."""
    from PIL import Image, ImageDraw
    ims = [(c, (Image.open(p) if isinstance(p, str) else p).convert('RGB')) for c, p in tiles]
    H = H or max(im.size[1] for c, im in ims)
    ims = [(c, im.resize((max(1, int(im.size[0] * H / im.size[1])), H), Image.LANCZOS)) for c, im in ims]
    top = 44 if caption else 0
    W = sum(im.size[0] for c, im in ims) + 12 * (len(ims) + 1)
    cv = Image.new('RGB', (W, H + 46 + top), 'white')
    dr = ImageDraw.Draw(cv)
    if caption:
        dr.text((12, 10), caption, fill=(0, 0, 0), font=dh_make.font(24))
    x = 12
    for c, im in ims:
        dr.text((x + 4, top + 8), c, fill=(0, 0, 0), font=dh_make.font(20))
        cv.paste(im, (x, top + 40)); dr.rectangle((x, top + 40, x + im.size[0] - 1, top + 40 + H - 1), outline=(170, 170, 170))
        x += im.size[0] + 12
    cv.save(out)
