#!/usr/bin/env python3
"""Сборка всех изделий dh1: построение (build_*.py) -> OBJ + MTL (tools/sc-obj.js) -> model.json -> снимки.
Запуск (из корня репозитория):  python3 -I models/src/building/doorhw/dh_make.py [punto|locks|cyl ...]; Morelli — install_morelli.py
Выходы: models/src/building/<тип>/<id>/ {model.obj, model.mtl, model.json, source.sc, model.step}; снимки — scratchpad/dh1/shots/."""
import sys, os, json, shutil, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from dh_post import *
import importlib

ROOT = ROOT
LIB = os.path.join(ROOT, 'models/src/building')
SHOTS = os.path.join(ROOT, 'scratchpad/dh1/shots')
IN = os.path.join(ROOT, 'scratchpad/dh1/in')
TMP = '/home/claude/sc/dh1/make'
USE = ['door-interior']
SRC = 'чертёж владельца 2026-12-14 (scratchpad/dh1/in/%s); модель — SolidCraft (models/src/building/doorhw/%s), сетка из тех же контуров (dhlib.py)'
os.makedirs(TMP, exist_ok=True)


def write_model(folder, J):
    os.makedirs(folder, exist_ok=True)
    json.dump(J, open(os.path.join(folder, 'model.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)


def parts_from(colors, tags):
    return [{'id': k, 'col': c, 'tag': tags.get(k) or tags['*'], 'select': {'mat': [k]}} for k, c in colors.items()]


def base(id_, type_, brand, series, art, name, src, colors, tag, meta, ports, extra=None):
    J = {'id': id_, 'section': 'building', 'type': type_, 'brand': brand, 'series': series, 'art': art, 'name': name, 'source': src,
         'units': 'mm', 'axes': ['x', 'y', 'z'], 'origin': [0, 0, 0],
         'use': USE,
         'materials': {k: {'tag': tag if isinstance(tag, str) else tag.get(k, tag['*'])} for k in colors},
         'parts': parts_from(colors, {'*': tag} if isinstance(tag, str) else tag),
         'meta': dict(meta, use=USE), 'ports': ports}
    if extra:
        J.update(extra)
    return J


def place(obj, type_, id_, J, step_sc_from, work_prefix):
    folder = os.path.join(LIB, type_, id_)
    install(obj, folder, {p['id']: p['col'] for p in J['parts']})
    write_model(folder, J)
    for ext in ('sc', 'step'):
        shutil.copy(step_sc_from + '.' + ext, os.path.join(folder, ('source.sc' if ext == 'sc' else 'model.step')))
    return folder


def contact(folder_obj, prefix, caption, drawing_crop=None, drawing=None, extra_views=None, size=700):
    """Снимки 6 сторон + изометрия -> <prefix>-<вид>.png и сводный лист <prefix>-views.png; рядом с чертежом — <prefix>-vs-drawing.png (в model-compare.py)."""
    from PIL import Image, ImageDraw, ImageFont
    d = os.path.join(SHOTS, prefix)
    F = font(16)
    shots(folder_obj, d, size=size)
    names = [('front', 'спереди (взгляд из −Y)'), ('back', 'сзади (из +Y)'), ('left', 'слева (из −X)'), ('right', 'справа (из +X)'),
             ('top', 'сверху (из +Z)'), ('bottom', 'снизу (из −Z)'), ('iso', 'изометрия')]
    W = Image.new('RGB', (4 * 520, 2 * 560 + 40), 'white')
    dr = ImageDraw.Draw(W)
    dr.text((10, 8), caption, fill=(0, 0, 0), font=font(20))
    for i, (n, t) in enumerate(names):
        im = Image.open(os.path.join(d, n + '.png')).resize((520, 520))
        x, y = (i % 4) * 520, 40 + (i // 4) * 560
        W.paste(im, (x, y + 24)); dr.text((x + 8, y + 6), t, fill=(0, 0, 0), font=F)
    W.save(os.path.join(SHOTS, prefix + '-views.png'))
    return d


def font(sz):
    from PIL import ImageFont
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'):
        if os.path.exists(p):
            return ImageFont.truetype(p, sz)
    return ImageFont.load_default()


def compare(prefix, pairs, H=600):
    """pairs: [(подпись модели, вид, подпись чертежа, файл чертежа, обрезка x0,y0,x1,y1)] — кадры в ряд парами «модель | чертёж», каждый приведён к высоте H."""
    from PIL import Image, ImageDraw, ImageChops
    d = os.path.join(SHOTS, prefix)
    rows = []
    for mcap, view, dcap, dfile, box in pairs:
        row = []
        im = Image.open(os.path.join(d, view + '.png')).convert('RGB')
        bg = Image.new('RGB', im.size, im.getpixel((0, 0)))
        bb = ImageChops.difference(im, bg).getbbox()
        if bb:
            im = im.crop((max(bb[0] - 25, 0), max(bb[1] - 25, 0), min(bb[2] + 25, im.size[0]), min(bb[3] + 25, im.size[1])))
        row.append((mcap, im))
        row.append((dcap, Image.open(os.path.join(IN, dfile)).convert('RGB').crop(tuple(box))))
        rows.append(row)
    tiles = []
    for row in rows:
        r = []
        for cap, im in row:
            h = H
            w = int(im.size[0] * h / im.size[1])
            if w > 1100:
                w = 1100; h = int(im.size[1] * w / im.size[0])
            r.append((cap, im.resize((w, h), Image.LANCZOS)))
        tiles.append(r)
    W = max(sum(t[1].size[0] for t in r) + 10 * (len(r) + 1) for r in tiles)
    Hs = sum(max(t[1].size[1] for t in r) + 40 for r in tiles) + 10
    canvas = Image.new('RGB', (W, Hs), 'white')
    dr = ImageDraw.Draw(canvas)
    y = 10
    for r in tiles:
        x = 10
        for cap, im in r:
            canvas.paste(im, (x, y + 30)); dr.text((x + 4, y + 6), cap, fill=(0, 0, 0), font=font(18))
            dr.rectangle((x, y + 30, x + im.size[0] - 1, y + 30 + im.size[1] - 1), outline=(170, 170, 170)); x += im.size[0] + 10
        y += max(t[1].size[1] for t in r) + 40
    canvas.save(os.path.join(SHOTS, prefix + '-vs-drawing.png'))


def run(which):
    for w in which:
        importlib.import_module('make_' + w).make()


if __name__ == '__main__':
    run(sys.argv[1:] or ['punto', 'locks', 'cyl'])
