#!/usr/bin/env python3
"""Делает встраиваемое подмножество шрифта (латиница + кириллица + знаки чертежа), вариативные оси сохраняются.
usage: python3 tools/font-subset.py <исходный.ttf> <результат.woff>
Результат кладётся в src/fonts/ и подключается через src/fonts/fonts.json (tools/build.js встраивает его в страницу)."""
import sys
from fontTools import subset
from fontTools.ttLib import TTFont

RANGES = [(0x20, 0x7E), (0xA0, 0xFF), (0x100, 0x17F), (0x400, 0x4FF), (0x2010, 0x2027), (0x2030, 0x203A),
          (0x2070, 0x2079), (0x2080, 0x2089), (0x20AC, 0x20AC), (0x2116, 0x2116), (0x2122, 0x2122), (0x2190, 0x2193),
          (0x2205, 0x2205), (0x2212, 0x2212), (0x2248, 0x2248), (0x2260, 0x2265), (0x2300, 0x2300), (0x00D8, 0x00D8)]
src, dst = sys.argv[1], sys.argv[2]
opt = subset.Options()
opt.flavor = 'woff'
opt.layout_features = ['kern', 'liga', 'locl', 'mark', 'mkmk', 'tnum', 'lnum', 'case', 'ccmp']
opt.hinting = False
opt.name_IDs = [0, 1, 2, 3, 4, 6, 13, 14]
opt.notdef_outline = True
f = TTFont(src)
s = subset.Subsetter(opt)
uni = [c for a, b in RANGES for c in range(a, b + 1)]
s.populate(unicodes=uni)
s.subset(f)
f.flavor = 'woff'
f.save(dst)
print(dst, len(open(dst, 'rb').read()))
