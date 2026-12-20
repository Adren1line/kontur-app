#!/usr/bin/env python3
"""Склейка кадров для приёмки модели «рядом с чертежом/фото владельца» (solidcraft SKILL, раздел 0).
usage: python3 -I tools/model-compare.py <out.png> <подпись=файл[@x0,y0,x1,y1]> ...   — кадры идут в ряд (до 3 в ряду), каждый приводится к высоте 600;
@x0,y0,x1,y1 — обрезка исходной картинки; пустые поля (белые/прозрачные) модели срезаются автоматически."""
import sys
from PIL import Image, ImageDraw, ImageChops
out = sys.argv[1]
H = 600
tiles = []
for a in sys.argv[2:]:
    cap, f = a.split('=', 1)
    box = None
    if '@' in f:
        f, b = f.rsplit('@', 1); box = tuple(int(x) for x in b.split(','))
    im = Image.open(f).convert('RGB')
    if box: im = im.crop(box)
    else:
        bg = Image.new('RGB', im.size, im.getpixel((0, 0)))
        bb = ImageChops.difference(im, bg).getbbox()
        if bb:
            pad = 25; im = im.crop((max(bb[0] - pad, 0), max(bb[1] - pad, 0), min(bb[2] + pad, im.size[0]), min(bb[3] + pad, im.size[1])))
    w = int(im.size[0] * H / im.size[1]); im = im.resize((w, H), Image.LANCZOS)
    tiles.append((cap, im))
rows = [tiles[i:i + 3] for i in range(0, len(tiles), 3)]
W = max(sum(t[1].size[0] for t in r) + 10 * (len(r) + 1) for r in rows)
canvas = Image.new('RGB', (W, len(rows) * (H + 40) + 10), 'white')
dr = ImageDraw.Draw(canvas)
try:  # кириллица в подписях — только TTF (шрифт PIL по умолчанию рисует квадраты)
    from PIL import ImageFont
    FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 18)
except OSError:
    FONT = None
y = 10
for r in rows:
    x = 10
    for cap, im in r:
        canvas.paste(im, (x, y + 30)); dr.text((x + 4, y + 6), cap, fill=(0, 0, 0), font=FONT); dr.rectangle((x, y + 30, x + im.size[0] - 1, y + 30 + H - 1), outline=(170, 170, 170)); x += im.size[0] + 10
    y += H + 40
canvas.save(out)
