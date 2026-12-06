#!/usr/bin/env python3
"""Собирает встраиваемый шрифт из FontForge-исходника (.sfd) OpenGOST: подмножество, наклон 75° для курсива (сдвиг tg15°), имя без зарезервированного "OpenGOST".
usage: python3 tools/font-sfd.py <исходник.sfd> <результат.ttf> <семейство> <начертание> <наклон 0|1> [масштаб]
Масштаб приводит высоту прописной к 1400 единицам на 2200 (тип А рисован с h = 14 единиц, тип Б с h = 10: масштаб типа Б 1.4), чтобы при одном размере шрифта прописные А и Б совпадали.
Затем tools/font-subset.py не нужен: подмножество задаётся здесь. Источник и лицензия: src/fonts/OFL-OpenGOST.txt."""
import sys, re
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.t2CharStringPen import T2CharStringPen

def parse(path):
    glyphs = []  # dict(name, uni, width, contours, refs)
    cur = None; mode = None
    for line in open(path, encoding='utf-8', errors='replace'):
        line = line.rstrip('\n')
        if line.startswith('StartChar:'):
            cur = dict(name=line.split(':',1)[1].strip(), uni=-1, width=0, cont=[], refs=[], layer=None)
            mode = None
        elif cur is None: continue
        elif line.startswith('Encoding:'):
            p = line.split()[1:]; cur['uni'] = int(p[0])
        elif line.startswith('Width:'): cur['width'] = int(line.split()[1])
        elif line == 'Fore': cur['layer'] = 'Fore'
        elif line == 'Back': cur['layer'] = 'Back'
        elif line == 'SplineSet': mode = 'ss'; c=[]
        elif line == 'EndSplineSet':
            mode = None
        elif line.startswith('Refer:') and cur['layer'] == 'Fore':
            p = line.split()
            cur['refs'].append((int(p[1]), [float(x) for x in p[4:10]]))
        elif line == 'EndChar':
            glyphs.append(cur); cur = None
        elif mode == 'ss' and cur['layer'] == 'Fore':
            t = line.split()
            if not t: continue
            if t[-1] == 'Close' or (len(t) > 1 and t[-2] == 'Close'): pass
            op = None
            for i, tok in enumerate(t):
                if tok in ('m','l','c') and i >= 2: op = (i, tok); break
            if not op: continue
            i, tok = op
            nums = [float(x) for x in t[:i]]
            if tok == 'm':
                cur['cont'].append([('m', nums[:2])])
            elif tok == 'l':
                cur['cont'][-1].append(('l', nums[:2]))
            else:
                cur['cont'][-1].append(('c', nums[:6]))
    return glyphs

def draw(g, glyphs, pen, tr=(1,0,0,1,0,0), depth=0):
    tp = TransformPen(pen, tr)
    for c in g['cont']:
        start = c[0][1]
        tp.moveTo(tuple(start)); cur = start
        for op, n in c[1:]:
            if op == 'l': tp.lineTo((n[0], n[1]))
            else: tp.curveTo((n[0],n[1]),(n[2],n[3]),(n[4],n[5]))
        tp.closePath()
    if depth < 4:
        for idx, m in g['refs']:
            sub = glyphs[idx]
            # compose transform: ref matrix then outer
            a,b,c_,d,e,f = m
            from fontTools.misc.transform import Transform
            T = Transform(*tr).transform((a,b,c_,d,e,f))
            draw(sub, glyphs, pen, tuple(T), depth+1)

def build(sfd, out, family, style, skew, keep, scale=1.0):
    gl = parse(sfd)
    order = ['.notdef']; cmap = {}; hmtx = {}; glyf = {}
    from fontTools.misc.transform import Transform
    upm = 2200
    sk = Transform(scale,0,0.2679491924311227*scale if skew else 0,scale,0,0)
    for i, g in enumerate(gl):
        u = g['uni']
        if u not in keep and g['name'] != '.notdef': continue
        name = 'uni%04X' % u if u >= 0 else g['name']
        if g['name']=='.notdef': name='.notdef'
        pen = TTGlyphPen(None)
        q = Cu2QuPen(pen, 1.0, reverse_direction=True)  # FontForge: cubic CW? TrueType needs CW outer
        tr = tuple(sk)
        draw(g, gl, q, tr)
        try: glyf[name] = pen.glyph()
        except Exception as ex: print('skip', name, ex); continue
        hmtx[name] = (round(g['width'] * scale), 0)
        if name != '.notdef':
            order.append(name); cmap[u] = name
    if '.notdef' not in glyf:
        glyf['.notdef'] = TTGlyphPen(None).glyph(); hmtx['.notdef'] = (900,0)
    order = ['.notdef'] + [n for n in order if n != '.notdef']
    fb = FontBuilder(upm, isTTF=True)
    fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap)
    fb.setupGlyf({n: glyf[n] for n in order})
    fb.setupHorizontalMetrics({n: hmtx[n] for n in order})
    fb.setupHorizontalHeader(ascent=1800, descent=-400)
    fb.setupNameTable({'familyName': family, 'styleName': style, 'psName': family.replace(' ','')+'-'+style.replace(' ','')})
    fb.setupOS2(sTypoAscender=1800, sTypoDescender=-400, usWinAscent=1800, usWinDescent=400, fsType=0, sCapHeight=1400, sxHeight=1000)
    fb.setupPost()
    fb.save(out)

def keepset():
    k = set()
    for a,b in [(0x20,0x7E),(0xA0,0xFF),(0x400,0x45F),(0x490,0x491),(0x2010,0x2015),(0x2018,0x201E),(0x2022,0x2022),(0x2026,0x2026),(0x2032,0x2033),(0x2070,0x2079),(0x2080,0x2089),(0x2116,0x2116),(0x2205,0x2205),(0x2212,0x2212),(0x2248,0x2248),(0x2260,0x2265),(0x2300,0x2300),(0x2190,0x2193),(0x20AC,0x20AC),(0x3A9,0x3A9),(0x3C0,0x3C0),(0x394,0x394),(0x3B1,0x3B1),(0x3B2,0x3B2),(0x3BB,0x3BB),(0x3BC,0x3BC)]:
        k.update(range(a,b+1))
    return k
if __name__ == '__main__':
    sfd,out,fam,sty,sk = sys.argv[1:6]
    build(sfd,out,fam,sty,sk=='1',keepset(),float(sys.argv[6]) if len(sys.argv)>6 else 1.0)
