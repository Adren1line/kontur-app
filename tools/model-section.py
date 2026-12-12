#!/usr/bin/env python3
"""Сечение модели-профиля (торец x = min) чёрной заливкой на белом — для сравнения с чертежом-сечением владельца (solidcraft SKILL, раздел 0).
usage: python3 -I tools/model-section.py <model.obj> <out.png> [пикселей на мм = 14]"""
import sys
from PIL import Image, ImageDraw
src, out = sys.argv[1], sys.argv[2]
k = float(sys.argv[3]) if len(sys.argv) > 3 else 14.0
V, F = [], []
for l in open(src):
    if l.startswith('v '): V.append(tuple(float(x) for x in l.split()[1:4]))
    elif l.startswith('f '): F.append([int(x.split('/')[0]) - 1 for x in l.split()[1:]])
x0 = min(v[0] for v in V)
cap = [f for f in F if all(abs(V[i][0] - x0) < 1e-6 for i in f)]
ys = [V[i][1] for f in cap for i in f]; zs = [V[i][2] for f in cap for i in f]
S = 4; pad = 3
W = int((max(ys) - min(ys) + 2 * pad) * k * S); H = int((max(zs) - min(zs) + 2 * pad) * k * S)
im = Image.new('L', (W, H), 255); d = ImageDraw.Draw(im)
for f in cap:
    d.polygon([((V[i][1] - min(ys) + pad) * k * S, (max(zs) - V[i][2] + pad) * k * S) for i in f], fill=0)
im.resize((W // S, H // S), Image.LANCZOS).convert('RGB').save(out)
