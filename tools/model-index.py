#!/usr/bin/env python3
"""Index of a pack of OBJ models: every OBJ is split into the models that stand apart in the scene (a «catalogue» file holds
dozens of products), each one gets a thumbnail, its size and its triangle count. Output: <out>/index.json and <out>/thumbs/*.jpg.

  python3 -I model_index.py <pack dir> <out dir> [--cell 40] [--only substr] [--up z|y]
"""
import sys, os, json, math, re, hashlib
import numpy as np
from scipy import ndimage
from PIL import Image


def parse_obj(path):
    vs, faces, fmat, fobj, mats, cur, ob = [], [], [], [], {}, 0, 0
    mtl = None
    with open(path, 'r', errors='replace') as f:
        for line in f:
            c = line[:2]
            if c == 'v ':
                p = line.split()
                vs.append((float(p[1]), float(p[2]), float(p[3])))
            elif c == 'f ':
                p = line.split()[1:]
                idx = [int(t.split('/')[0]) for t in p]
                for k in range(1, len(idx) - 1):
                    faces.append((idx[0], idx[k], idx[k + 1]))
                    fmat.append(cur)
                    fobj.append(ob)
            elif c == 'o ' or c == 'g ':
                ob += 1
            elif line.startswith('usemtl'):
                n = line[6:].strip()
                cur = mats.setdefault(n, len(mats))
            elif line.startswith('mtllib'):
                mtl = line[6:].strip()
    V = np.array(vs, dtype=np.float64)
    F = np.array(faces, dtype=np.int64)
    if len(F):
        F = np.where(F < 0, F + len(V) + 1, F) - 1
    return V, F, np.array(fmat, dtype=np.int32), np.array(fobj, dtype=np.int64), mats, mtl


def parse_mtl(path):
    col, cur = {}, None
    if not os.path.isfile(path):
        return col
    with open(path, 'r', errors='replace') as f:
        for line in f:
            t = line.split()
            if not t:
                continue
            if t[0] == 'newmtl':
                cur = line[6:].strip()
                col[cur] = [0.72, 0.72, 0.72, 0]
            elif t[0] == 'Kd' and cur and len(t) >= 4:
                try:
                    col[cur][:3] = [float(t[1]), float(t[2]), float(t[3])]
                except ValueError:
                    pass
            elif t[0] == 'map_Kd' and cur:
                col[cur][3] = 1
    return col


def unit_scale(V):
    """Guess of the units by the size of the whole scene: mm as it is; metres ×1000; a note for the reader."""
    ext = V.max(0) - V.min(0)
    m = float(ext.max())
    if m < 30:
        return 1000.0, 'м?'
    return 1.0, 'мм'


def clusters(C, cell):
    """Labels of the face centroids: the models that stand apart (a gap of about two cells and more)."""
    lo = C.min(0)
    ext = C.max(0) - lo
    cell = max(cell, float(ext.max()) / 700.0)
    ijk = np.floor((C - lo) / cell).astype(np.int64) + 1
    dims = ijk.max(0) + 2
    grid = np.zeros(dims, dtype=bool)
    grid[ijk[:, 0], ijk[:, 1], ijk[:, 2]] = True
    grid = ndimage.binary_dilation(grid, structure=np.ones((3, 3, 3), bool))
    lab, n = ndimage.label(grid, structure=np.ones((3, 3, 3), bool))
    return lab[ijk[:, 0], ijk[:, 1], ijk[:, 2]], n, cell


def render(V, F, col, up, size=300):
    """A shaded isometric thumbnail: the triangles are sampled by points into a z-buffer."""
    used = np.unique(F)
    remap = np.zeros(len(V), dtype=np.int64)
    remap[used] = np.arange(len(used))
    V, F = V[used], remap[F]
    P = V.copy()
    if up == 'y':
        P = P[:, [0, 2, 1]] * np.array([1, -1, 1])
    c = (P.max(0) + P.min(0)) / 2
    P = P - c
    az, el = math.radians(-35), math.radians(24)
    # the camera: looks from the front-right and above
    Rz = np.array([[math.cos(az), -math.sin(az), 0], [math.sin(az), math.cos(az), 0], [0, 0, 1]])
    Rx = np.array([[1, 0, 0], [0, math.cos(el), -math.sin(el)], [0, math.sin(el), math.cos(el)]])
    Q = P @ Rz.T
    Q = Q @ Rx.T  # x right, y depth (away), z up
    T = Q[F]
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    area = np.linalg.norm(n, axis=1)
    keep = area > 1e-12
    T, n, area, col = T[keep], n[keep], area[keep], col[keep]
    if not len(T):
        return Image.new('RGB', (size, size), (245, 245, 243))
    n = n / area[:, None]
    L = np.array([-0.35, -0.75, 0.56])
    L = L / np.linalg.norm(L)
    sh = 0.38 + 0.62 * np.abs(n @ L)
    ext = max(float(np.ptp(Q[:, 0])), float(np.ptp(Q[:, 2])), 1e-9)
    s = (size - 24) / ext
    # samples per triangle by its area on the screen
    apx = area * 0.5 * s * s
    k = np.clip(np.ceil(apx * 4.0).astype(np.int64), 1, 200000)
    tot = int(k.sum())
    if tot > 9_000_000:
        k = np.maximum(1, (k * (9_000_000 / tot)).astype(np.int64))
    ti = np.repeat(np.arange(len(T)), k)
    rng = np.random.default_rng(1)
    r1 = np.sqrt(rng.random(len(ti)))
    r2 = rng.random(len(ti))
    a, b, c2 = 1 - r1, r1 * (1 - r2), r1 * r2
    S = T[ti, 0] * a[:, None] + T[ti, 1] * b[:, None] + T[ti, 2] * c2[:, None]
    px = np.clip((S[:, 0] * s + size / 2).astype(np.int64), 0, size - 1)
    py = np.clip((size / 2 - S[:, 2] * s).astype(np.int64), 0, size - 1)
    pid = py * size + px
    order = np.lexsort((S[:, 1], pid))  # the nearest (smallest depth y) first inside a pixel
    pid_s = pid[order]
    first = np.ones(len(pid_s), bool)
    first[1:] = pid_s[1:] != pid_s[:-1]
    sel = order[first]
    img = np.full((size * size, 3), 245, dtype=np.float64)
    img[:, 2] = 243
    img[pid[sel]] = np.clip(col[ti[sel]] * sh[ti[sel], None], 0, 1) * 255
    im = Image.fromarray(img.reshape(size, size, 3).astype(np.uint8), 'RGB')
    return im


def main():
    a = sys.argv[1:]
    pack, out = a[0], a[1]
    cell = float(a[a.index('--cell') + 1]) if '--cell' in a else 15.0
    only = a[a.index('--only') + 1] if '--only' in a else None
    upf = a[a.index('--up') + 1] if '--up' in a else None
    os.makedirs(os.path.join(out, 'thumbs'), exist_ok=True)
    idx_path = os.path.join(out, 'index.json')
    index = json.load(open(idx_path)) if os.path.isfile(idx_path) else {}
    objs = []
    for root, _, files in os.walk(pack):
        for fn in files:
            if fn.lower().endswith('.obj'):
                objs.append(os.path.join(root, fn))
    objs.sort(key=os.path.getsize)
    for path in objs:
        rel = os.path.relpath(path, pack)
        folder = os.path.dirname(rel) or os.path.splitext(rel)[0]
        if only and only not in rel:
            continue
        key = hashlib.md5(rel.encode()).hexdigest()[:8]
        V, F, fm, fo, mats, mtl = parse_obj(path)
        if not len(F):
            print('пусто', rel)
            continue
        sc, unit = unit_scale(V)
        V = V * sc
        mc = parse_mtl(os.path.join(os.path.dirname(path), mtl)) if mtl else {}
        names = [None] * len(mats)
        for n, i in mats.items():
            names[i] = n
        cols = np.array([(mc.get(n, [0.72, 0.72, 0.72, 0])[:3]) for n in names] or [[0.72, 0.72, 0.72]])
        tex = sum(1 for n in names if mc.get(n, [0, 0, 0, 0])[3])
        fcol = cols[fm] if len(cols) else np.full((len(F), 3), 0.72)
        ext = V.max(0) - V.min(0)
        up = upf or 'z'
        Vall, Fall, fcall = V, F, fcol
        # the plates of the scene (a floor, a wall, a board the products lie on) tie everything into one lump: an object that is a thin
        # flat slab at least 800 mm in two directions is left out of the split (it stays on the picture of the whole file)
        plates = 0
        if len(F) > 2000:
            C0 = V[F]
            flo, fhi = C0.min(1), C0.max(1)
            no = int(fo.max()) + 1
            olo = np.full((no, 3), np.inf); ohi = np.full((no, 3), -np.inf)
            np.minimum.at(olo, fo, flo); np.maximum.at(ohi, fo, fhi)
            d = np.sort(ohi - olo, axis=1)
            cnt_o = np.bincount(fo, minlength=no)
            isplate = (d[:, 0] < 30) & (d[:, 1] >= 800) & (cnt_o <= 60)
            plates = int(isplate.sum())
            if plates:
                keepf = ~isplate[fo]
                F, fm, fo, fcol = F[keepf], fm[keepf], fo[keepf], fcol[keepf]
        C = V[F].mean(1)
        lab, n, cell_used = clusters(C, cell)
        ids, cnt = np.unique(lab, return_counts=True)
        items = []
        for l, c in zip(ids, cnt):
            m = lab == l
            vv = np.unique(F[m])
            lo, hi = V[vv].min(0), V[vv].max(0)
            items.append({'l': int(l), 'tri': int(c), 'lo': lo, 'hi': hi})
        # the parts of one product stand inside one another's box (a casing, a panel, a pipe behind): boxes closer than the gap are one model
        gap = cell_used * 1.5
        par = list(range(len(items)))
        def find(i):
            while par[i] != i:
                par[i] = par[par[i]]
                i = par[i]
            return i
        if len(items) < 6000:
            LO = np.array([it['lo'] for it in items]); HI = np.array([it['hi'] for it in items])
            for i in range(len(items)):
                near = np.all((LO <= HI[i] + gap) & (HI >= LO[i] - gap), axis=1)
                for j in np.nonzero(near)[0]:
                    ri, rj = find(i), find(int(j))
                    if ri != rj:
                        par[rj] = ri
            grp = {}
            for i, it in enumerate(items):
                grp.setdefault(find(i), []).append(it)
            merged = []
            relab = np.zeros(int(lab.max()) + 1, dtype=np.int64)
            for r, g in grp.items():
                relab[[it['l'] for it in g]] = g[0]['l']
                merged.append({'l': g[0]['l'], 'tri': sum(it['tri'] for it in g),
                               'lo': np.min([it['lo'] for it in g], axis=0), 'hi': np.max([it['hi'] for it in g], axis=0)})
            lab = relab[lab]
            items = merged
        # dust: a few triangles or smaller than 12 mm — counted, not shown
        big = [it for it in items if it['tri'] >= 24 and float((it['hi'] - it['lo']).max()) >= 12]
        dust = len(items) - len(big)
        # reading order: rows along the longer horizontal axis
        big.sort(key=lambda it: (round(float(it['lo'][1]) / 400.0), float(it['lo'][0])))
        rec = {
            'file': rel, 'folder': folder, 'mb': round(os.path.getsize(path) / 1048576, 1), 'unit': unit,
            'size': [round(float(x)) for x in ext], 'tri': int(len(Fall)), 'mats': len(mats), 'tex': tex,
            'cell': round(cell_used, 1), 'dust': dust, 'plates': plates, 'items': []
        }
        # the whole scene
        render(Vall, Fall, fcall, up, 420).save(os.path.join(out, 'thumbs', key + '-all.jpg'), quality=82)
        rec['thumb'] = key + '-all.jpg'
        if len(big) > 1:
            for j, it in enumerate(big):
                m = lab == it['l']
                tn = '%s-%03d.jpg' % (key, j + 1)
                render(V, F[m], fcol[m], up, 260).save(os.path.join(out, 'thumbs', tn), quality=80)
                rec['items'].append({
                    'n': j + 1, 'thumb': tn, 'tri': it['tri'],
                    'size': [round(float(x)) for x in (it['hi'] - it['lo'])],
                    'at': [round(float(x)) for x in ((it['hi'] + it['lo']) / 2)]
                })
        index[rel] = rec
        json.dump(index, open(idx_path, 'w'), ensure_ascii=False, indent=1)
        print('%-70s %7.1f МБ  %8d тр.  %s  моделей %d  пыль %d' % (rel[-70:], rec['mb'], rec['tri'], 'x'.join(map(str, rec['size'])), max(1, len(big)), dust), flush=True)


main()
