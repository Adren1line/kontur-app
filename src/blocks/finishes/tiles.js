/**
 * blocks/finishes/tiles
 *
 * Tile/porcelain layout generator: formats, joints, patterns, cuts, grout and glue.
 */
import { S } from '../../core/document.js';
import { fmt, fmtNum } from '../../core/geom.js';
import { FIN_MODES, surfDesc, surfHash } from '../../core/surface.js';
import { areaXZ, boxXZ, clipBox, opOutline, prismXZ, rectSub, topAtXZ, wallInfo } from '../building/index.js';
import { hex2rgb } from '../catalog/index.js';
import { rgbHex } from '../routing/index.js';
import { esc, hexOk } from '../uikit/index.js';
import { zoneArchPolys, zoneCuts, zoneOpsRects, zoneRects } from './finishing.js';
import { cutLayout } from './layout-cut.js';

/* tile / porcelain generator: formats, joints, patterns, alignment,
   cutting with kerf, factory-edge-only vs offcut reuse, consumption */
export const TILEF = [
  [100, 100],
  [150, 150],
  [200, 200],
  [100, 300],
  [75, 300],
  [200, 400],
  [250, 400],
  [300, 300],
  [250, 750],
  [300, 600],
  [400, 800],
  [600, 600],
  [600, 1200],
  [800, 1600],
  [1200, 1200],
  [1200, 2400],
  [1200, 2780]
];
export const isTileK = k => k === 'tile' || k === 'stone';
export function tileCfg(z) {
  const st = z.k === 'stone';
  const d = {
    w: st ? 600 : 300,
    h: st ? 1200 : 600,
    t: st ? 6 : 9,
    glue: st ? 6 : 4,
    j: st ? 1.5 : 2,
    jcol: '#cfd0cc',
    pat: 'grid',
    ori: 'v',
    ax: 'auto',
    ay: 'bottom',
    kerf: st ? 3 : 2,
    reuse: 'factory',
    waste: st ? 10 : 5,
    minCut: st ? 150 : 60,
    // surface of the tile in 3D: matt / semi / gloss; pics — own pictures of the face (references of S.x.pics), one is picked per tile
    fin: 'semi',
    pics: []
  };
  return Object.assign(d, z.tile || {});
}
function tileDims(c) {
  const a = Math.min(+c.w, +c.h),
    b = Math.max(+c.w, +c.h);
  return c.ori === 'h' ? { W: b, H: a } : { W: a, H: b };
}
function tileLayoutAt(w, z, c, ox, oz) {
  const { W, H } = tileDims(c),
    j = +c.j || 0,
    px = W + j,
    pz = H + j;
  const sh = c.pat === 'half' ? px / 2 : c.pat === 'third' ? px / 3 : 0;
  const all = z._cuts || zoneCuts(w, z.side),
    ops = all.filter(o => !o.arch),
    arcs = all.filter(o => o.arch);
  const out = [];
  // a tile over an arch stays one piece: its outline goes along the curve
  const overArch = (q, tx, tz) => {
    let part = [{ q, poly: null }];
    for (const a of arcs)
      part = part.flatMap(p => {
        if (p.poly || p.q.x1 <= a.x0 || p.q.x0 >= a.x1 || p.q.z1 <= a.arch.zs || p.q.z0 >= a.z1)
          return p.poly ? [p] : rectSub(p.q, [a]).map(r => ({ q: r, poly: null }));
        const low = p.q.z0 < a.z0 ? rectSub({ ...p.q, z1: a.z0 }, []).map(r => ({ q: r, poly: null })) : [];
        return [
          ...low,
          ...cutByArch({ ...p.q, z0: Math.max(p.q.z0, a.z0) }, a).map(poly => ({ q: { ...p.q, ...boxXZ(poly) }, poly }))
        ];
      });
    for (const { q: r, poly } of part) put(r, tx, tz, poly);
  };
  const put = (q, tx, tz, poly) => {
    const pw = q.x1 - q.x0,
      ph = q.z1 - q.z0;
    out.push({
      ...q,
      w: pw,
      h: ph,
      full: !poly && pw >= W - 0.5 && ph >= H - 0.5,
      cx: pw < W - 0.5,
      cz: ph < H - 0.5,
      tx,
      tz,
      orig: Math.round(tx) + ':' + Math.round(tz),
      // the piece in the frame of its tile
      loc: poly
        ? poly.map(([x, y]) => [x - tx, y - tz])
        : [
            [q.x0 - tx, q.z0 - tz],
            [q.x1 - tx, q.z0 - tz],
            [q.x1 - tx, q.z1 - tz],
            [q.x0 - tx, q.z1 - tz]
          ],
      A: poly ? areaXZ(poly) : pw * ph,
      ...(poly ? { poly } : {})
    });
  };
  const r0 = Math.floor((z.z0 - oz) / pz) - 1,
    r1 = Math.ceil((z.z1 - oz) / pz) + 1;
  for (let r = r0; r <= r1; r++) {
    const tz = oz + r * pz;
    if (tz >= z.z1 || tz + H <= z.z0) continue;
    const s = (((r * sh) % px) + px) % px;
    const c0 = Math.floor((z.x0 - ox - s) / px) - 1,
      c1 = Math.ceil((z.x1 - ox - s) / px) + 1;
    for (let k = c0; k <= c1; k++) {
      const tx = ox + s + k * px;
      if (tx >= z.x1 || tx + W <= z.x0) continue;
      const p = {
        x0: Math.max(tx, z.x0),
        x1: Math.min(tx + W, z.x1),
        z0: Math.max(tz, z.z0),
        z1: Math.min(tz + H, z.z1)
      };
      if (p.x1 - p.x0 < 0.5 || p.z1 - p.z0 < 0.5) continue;
      for (const q of rectSub(p, ops))
        if (arcs.length) overArch(q, tx, tz);
        else put(q, tx, tz);
    }
  }
  return out;
}
/**
 * A rectangle without an arched opening: what is left over the curve and beside the jambs (above the sill of the opening).
 * @param {{x0:number,x1:number,z0:number,z1:number}} q rectangle not lower than the sill
 * @param {object} a hole of zoneOpsRects with `arch`
 * @returns {number[][][]} polygons [[x, z], …] — one, or two when the arch cuts the rectangle through
 */
function cutByArch(q, a) {
  const { o, s0, s1 } = a.arch.op,
    xc = (s0 + s1) / 2;
  const arc = opOutline(o)
    .slice(2)
    .map(([x, z]) => [x + xc, z])
    .reverse(); // left → right
  // the lower edge of the rest: the bottom of the rectangle outside the jambs, the curve between them
  const lo = [];
  const at = x => topAtXZ([...arc, [a.x1, a.z0], [a.x0, a.z0]].reverse(), x);
  if (q.x0 < a.x0) lo.push([q.x0, q.z0], [a.x0, q.z0]);
  const xa = Math.max(q.x0, a.x0),
    xb = Math.min(q.x1, a.x1);
  lo.push([xa, at(xa)], ...arc.filter(p => p[0] > xa + 0.01 && p[0] < xb - 0.01), [xb, at(xb)]);
  if (q.x1 > a.x1) lo.push([a.x1, q.z0], [q.x1, q.z0]);
  const runs = [];
  let cur = null;
  const add = p => {
    if (!cur) runs.push((cur = []));
    const l = cur[cur.length - 1];
    if (!l || Math.abs(l[0] - p[0]) > 0.01 || Math.abs(l[1] - p[1]) > 0.01) cur.push(p);
  };
  for (let i = 0; i < lo.length; i++) {
    const p = [lo[i][0], Math.max(q.z0, lo[i][1])],
      n = lo[i + 1];
    if (p[1] < q.z1) add(p);
    if (!n) break;
    const m = [n[0], Math.max(q.z0, n[1])];
    // the curve crosses the top of the rectangle: the rest is torn there
    if (p[1] < q.z1 !== m[1] < q.z1) {
      const k = (q.z1 - p[1]) / (m[1] - p[1]);
      add([p[0] + (m[0] - p[0]) * k, q.z1]);
      if (m[1] >= q.z1) cur = null;
    }
  }
  return runs
    .filter(r => r.length > 1)
    .map(r => {
      const e = r[r.length - 1],
        poly = r.slice();
      if (e[1] < q.z1 - 0.01) poly.push([e[0], q.z1]);
      if (r[0][1] < q.z1 - 0.01) poly.push([r[0][0], q.z1]);
      return poly;
    })
    .filter(p => p.length > 2 && areaXZ(p) > 100);
}
/** Tile start for a manual point: the joint, the tile centre or the tile corner lies at v. */
function tileAnchor(v, size, j, anc) {
  return anc === 'center' ? v - size / 2 : anc === 'corner' ? v : v + j / 2;
}
function tileOrigins(lo, hi, size, j, mode, pv, anc) {
  if (mode === 'pt' && isFinite(+pv)) return [tileAnchor(+pv, size, j, anc)];
  const c = (lo + hi) / 2;
  const m = {
    center: [c - size / 2],
    joint: [c + j / 2],
    left: [lo],
    bottom: [lo],
    right: [hi - size],
    top: [hi - size]
  };
  if (mode === 'auto') return [c - size / 2, c + j / 2, lo, hi - size];
  return m[mode] || [lo];
}
function minCutOf(ps) {
  let m = Infinity;
  for (const p of ps) {
    if (p.cx) m = Math.min(m, p.w);
    if (p.cz) m = Math.min(m, p.h);
  }
  return m;
}
export function tileLayout(w, z) {
  const c = tileCfg(z);
  const { W, H } = tileDims(c),
    j = +c.j || 0;
  const mit = z._mit || tileMiterLines(w, z, c);
  const cuts = z._cuts || zoneCuts(w, z.side);
  const key = JSON.stringify([
    c,
    z.x0,
    z.x1,
    z.z0,
    z.z1,
    cuts.map(r => [r.x0, r.x1, r.z0, r.z1, ...(r.arch ? [r.arch.op.o.shape, r.arch.zs] : [])]),
    mit
  ]);
  if (z._tl && z._tlk === key) return z._tl;
  let best = null;
  for (const ox of tileOrigins(z.x0, z.x1, W, j, c.ax, c.px, c.anc))
    for (const oz of tileOrigins(z.z0, z.z1, H, j, c.ay === 'auto' ? 'auto' : c.ay, c.pz, c.anc)) {
      const ps = tileLayoutAt(w, z, c, ox, oz);
      const m = minCutOf(ps);
      if (!best || m > best.m + 0.5) best = { ps, m, ox, oz };
    }
  // numbering top-down, left to right (as the master reads the wall)
  best.ps.sort((a, b) => b.z0 - a.z0 || a.x0 - b.x0);
  // 45° mitre on the outer corners and the reveals: which piece edges get it
  let mitLen = 0;
  const mt = j + 1;
  for (const p of best.ps) {
    p.mit = [];
    for (const m of mit) {
      if (m.v && Math.abs(p.x0 - m.x) < mt && p.z1 > m.a && p.z0 < m.b) p.mit.push('l');
      if (m.v && Math.abs(p.x1 - m.x) < mt && p.z1 > m.a && p.z0 < m.b) p.mit.push('r');
      if (!m.v && Math.abs(p.z1 - m.z) < mt && p.x1 > m.a && p.x0 < m.b) p.mit.push('t');
      if (!m.v && Math.abs(p.z0 - m.z) < mt && p.x1 > m.a && p.x0 < m.b) p.mit.push('b');
    }
    for (const s_ of p.mit) mitLen += s_ === 'l' || s_ === 'r' ? p.h : p.w;
  }
  const st = tilePack(best.ps, c, W, H);
  const L = { c, W, H, j, pieces: best.ps, ox: best.ox, oz: best.oz, minCut: best.m, mit, mitLen, ...st };
  Object.defineProperty(z, '_tl', { value: L, writable: true, configurable: true, enumerable: false });
  Object.defineProperty(z, '_tlk', { value: key, writable: true, configurable: true, enumerable: false });
  return L;
}
// how many tiles the cut pieces really need: the cutting of every piece (blocks/finishes/layout-cut)
function tilePack(ps, c, W, H) {
  const k = +c.kerf || 0;
  const cuts = ps.filter(p => !p.full);
  let nCuts = 0;
  for (const p of cuts) nCuts += (p.cx ? 1 : 0) + (p.cz ? 1 : 0);
  const R = cutLayout(ps, { W, H, kerf: k, mode: c.reuse === 'reuse' ? 'reuse' : 'factory', siblings: true });
  const total = R.total,
    net = R.net / 1e6,
    order = Math.ceil(total * (1 + (+c.waste || 0) / 100));
  const used = (total * W * H) / 1e6;
  const mc = +c.minCut || 0;
  return {
    full: R.full,
    cutN: cuts.length,
    tilesCut: R.cutTiles,
    total,
    order,
    net,
    used,
    waste: used > 0 ? 1 - net / used : 0,
    wasteA: R.wasteA / 1e6,
    sheets: R.sheets,
    nCuts,
    slivers: cuts.filter(p => (p.cx && p.w < mc) || (p.cz && p.h < mc)).length,
    kerfLoss: nCuts * k
  };
}
/**
 * Lines of the zone that get a 45° mitre (запил): the outer corners of the wall on this side, a free wall end,
 * and the reveals of windows and doors inside the zone. c.miter: 'auto' (corners + reveals) / 'corners' / 'off'.
 * Wall frame: x along the wall, z — height. [{ v: true, x, a, b } | { v: false, z, a, b }]
 */
function tileMiterLines(w, z, c = tileCfg(z)) {
  const mode = c.miter || 'auto';
  if (mode === 'off') return [];
  const wi = wallInfo(w),
    out = [];
  const s = z.side > 0 ? 1 : -1;
  for (const [end, x] of [
    [0, 0],
    [1, wi.L]
  ]) {
    // a zone drawn by points up to the corner reaches it (within 30 mm)
    if (Math.abs((end ? z.x1 : z.x0) - x) > 30) continue;
    if (wallEndOuter(w, wi, end, s)) out.push({ v: true, x: end ? z.x1 : z.x0, a: z.z0, b: z.z1, corner: true });
  }
  if (mode === 'auto')
    for (const r of zoneOpsRects(w)) {
      const a = Math.max(r.z0, z.z0),
        b = Math.min(r.arch ? r.arch.zs : r.z1, z.z1);
      if (b > a) {
        if (r.x0 > z.x0 + 1 && r.x0 < z.x1) out.push({ v: true, x: r.x0, a, b, rev: true });
        if (r.x1 < z.x1 - 1 && r.x1 > z.x0) out.push({ v: true, x: r.x1, a, b, rev: true });
      }
      const xa = Math.max(r.x0, z.x0),
        xb = Math.min(r.x1, z.x1);
      if (xb > xa) {
        if (!r.arch && r.z1 > z.z0 && r.z1 < z.z1 - 1) out.push({ v: false, z: r.z1, a: xa, b: xb, rev: true });
        if (r.z0 > z.z0 + 1 && r.z0 < z.z1) out.push({ v: false, z: r.z0, a: xa, b: xb, rev: true });
      }
    }
  return out;
}
/** True when the face of side s turns round an outer corner at the wall end (or the wall ends freely there). */
function wallEndOuter(w, wi, end, s) {
  const P0 = end ? w.b : w.a;
  const tol = Math.max(w.th, 50);
  // every wall at this end decides together: a continuation or a wall on the face side make the corner inner
  for (const o of S.ents) {
    if (o === w || o.type !== 'wall' || !o.a || !o.b) continue;
    let met = false;
    for (const [q, r] of [
      [o.a, o.b],
      [o.b, o.a]
    ]) {
      if (Math.hypot(q.x - P0.x, q.y - P0.y) > tol) continue;
      met = true;
      const dx = r.x - q.x,
        dy = r.y - q.y,
        l = Math.hypot(dx, dy) || 1;
      if (Math.abs((dx * wi.u.x + dy * wi.u.y) / l) > 0.95) return false;
      if (((dx * wi.n.x + dy * wi.n.y) / l) * s > 0) return false;
    }
    if (met) continue;
    // a wall abutting the end with its side (a T-joint seen from the end)
    const ex = o.b.x - o.a.x,
      ey = o.b.y - o.a.y,
      L2 = ex * ex + ey * ey;
    if (L2 > 1) {
      const t = ((P0.x - o.a.x) * ex + (P0.y - o.a.y) * ey) / L2;
      if (t > 0.02 && t < 0.98) {
        const d = Math.abs((P0.x - o.a.x) * ey - (P0.y - o.a.y) * ex) / Math.sqrt(L2);
        if (d < o.th / 2 + w.th / 2 + 5) return false;
      }
    }
  }
  // a wall going away from the face (outer corner), or no wall at all (a free end — its edge is visible)
  return true;
}
export function tileGrout(L) {
  const c = L.c;
  return L.net * ((L.W + L.H) / (L.W * L.H)) * +c.t * +c.j * 1.6;
}
export function tileGlue(L) {
  return L.net * 1.4 * (+L.c.glue || 0);
}
/** 3D of a tiled zone: the glue, the grout and the tiles with the surface (finish, own picture) of the configuration. */
export function tileMeshes(mb, w, z, face, s, col) {
  const L = tileLayout(w, z),
    c = L.c,
    g = +c.glue || 0,
    t = +c.t || 8;
  const Y = (a, b) => [face + s * a, face + s * b].sort((p, q) => p - q);
  const rs = zoneRects(w, z),
    over = zoneArchPolys(w, z);
  mb.tag('Клеевой слой');
  {
    const [y0, y1] = Y(0, g);
    for (const r of rs) mb.box(r.x0, y0, r.z0, r.x1, y1, r.z1, '#9aa0a6');
    for (const q of over) prismXZ(mb, q, y0, y1, '#9aa0a6', '#9aa0a6', '#9aa0a6');
  }
  mb.tag('Затирка швов');
  {
    const [y0, y1] = Y(g, g + t - 1);
    const jc = hexOk(c.jcol) ? c.jcol : '#cfd0cc';
    for (const r of rs) mb.box(r.x0, y0, r.z0, r.x1, y1, r.z1, jc);
    for (const q of over) prismXZ(mb, q, y0, y1, jc, jc, jc);
  }
  mb.tag(z.k === 'stone' ? 'Керамогранит' : 'Плитка');
  const [y0, y1] = Y(g, g + t);
  const mc = +c.minCut || 0;
  const { W: tW, H: tH } = tileDims(c);
  const pics = tilePics(c);
  for (const p of L.pieces) {
    const bad = (p.cx && p.w < mc) || (p.cz && p.h < mc);
    // the face of the tile: texture in the sizes of the tile (own picture — the whole face from the corner of its tile)
    const pic = pics.length ? pics[surfHash(p.orig) % pics.length] : '';
    // seen from side A the wall's x runs to the left: an own picture is turned back and starts at the far edge of its tile
    mb.surf(surfDesc('tile', { fin: c.fin, pic, sz: pic ? [tW, tH] : null, flip: !!pic && s > 0 }));
    mb.surfAt(p.tx + (pic && s > 0 ? tW : 0), 0, p.tz);
    const tc = bad ? rgbHex(hex2rgb(col).map((v, i) => (i === 0 ? Math.min(1, v * 1.15) : v * 0.85))) : col;
    if (p.poly) prismXZ(mb, p.poly, y0, y1, tc, tc, tc);
    else mb.box(p.x0, y0, p.z0, p.x1, y1, p.z1, tc);
  }
  mb.surf(null);
}
/** Own pictures of the tile face (references of the store of the project) of a tile configuration: [ref]. */
function tilePics(c) {
  return Array.isArray(c.pics) ? c.pics.filter(r => typeof r === 'string' && r).slice(0, 6) : [];
}
/** The outline of an arched hole of zoneOpsRects in the frame of the wall. */
export const holeOutline = o => opOutline(o.arch.op.o).map(([x, z]) => [x + (o.arch.op.s0 + o.arch.op.s1) / 2, z]);
function tileSVG(w, z) {
  const L = tileLayout(w, z),
    Wd = 290,
    sc = Wd / Math.max(1, z.x1 - z.x0),
    Hd = Math.min(320, (z.z1 - z.z0) * sc);
  const k = Hd / (z.z1 - z.z0 || 1),
    kx = sc;
  const X = x => (x - z.x0) * kx,
    Yv = v => Hd - (v - z.z0) * k;
  const mc = +L.c.minCut || 0;
  const col = hexOk(z.col) ? z.col : '#e8e4dc';
  let h = `<svg viewBox="0 0 ${Wd} ${Hd}" width="100%" class="tilesvg" style="background:${hexOk(L.c.jcol) ? L.c.jcol : '#cfd0cc'}">`;
  for (const p of L.pieces) {
    const bad = (p.cx && p.w < mc) || (p.cz && p.h < mc);
    if (p.poly)
      h += `<polygon points="${p.poly.map(([x, v]) => X(x).toFixed(1) + ',' + Yv(v).toFixed(1)).join(' ')}" fill="${esc(bad ? '#e5655c' : col)}" stroke="${bad ? '#a32' : '#e0902f'}" stroke-width="1"/>`;
    else
      h += `<rect x="${X(p.x0).toFixed(1)}" y="${Yv(p.z1).toFixed(1)}" width="${Math.max(0.5, (p.x1 - p.x0) * kx).toFixed(1)}" height="${Math.max(0.5, (p.z1 - p.z0) * k).toFixed(1)}" fill="${bad ? '#e5655c' : p.full ? col : col}" ${p.full ? '' : `stroke="${bad ? '#a32' : '#e0902f'}" stroke-width="1"`}/>`;
  }
  for (const o of z._cuts || zoneCuts(w, z.side)) {
    const a = Math.max(o.x0, z.x0),
      b = Math.min(o.x1, z.x1),
      c0 = Math.max(o.z0, z.z0),
      c1 = Math.min(o.z1, z.z1);
    if (o.arch) {
      const q = clipBox(holeOutline(o), { x0: z.x0, x1: z.x1, z0: z.z0, z1: z.z1 });
      h += `<polygon points="${q.map(([x, v]) => X(x).toFixed(1) + ',' + Yv(v).toFixed(1)).join(' ')}" fill="#1b1e22"/>`;
    } else if (b > a && c1 > c0)
      h += `<rect x="${X(a)}" y="${Yv(c1)}" width="${(b - a) * kx}" height="${(c1 - c0) * k}" fill="#1b1e22"/>`;
  }
  return h + '</svg>';
}
export function tilePanel(w, z, i) {
  const L = tileLayout(w, z),
    c = L.c;
  const sel = (k, opts, v) =>
    `<select data-zn="${i}:tile.${k}">${opts.map(([a, b]) => `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
  const sel_ = sel;
  const num = (k, l, st) =>
    `<label>${l}<input type="number" step="${st || 'any'}" data-zn="${i}:tile.${k}" value="${fmt(+c[k] || 0)}"></label>`;
  const fmtCur = `${Math.min(c.w, c.h)}×${Math.max(c.w, c.h)}`;
  const fopts = [...TILEF.map(([a, b]) => [`${a}×${b}`, `${a}×${b}`]), ['custom', 'свой размер']];
  const isStd = TILEF.some(([a, b]) => `${a}×${b}` === fmtCur);
  return `<div class="zg">${sel('fmt', fopts, isStd ? fmtCur : 'custom')}${sel(
    'ori',
    [
      ['v', 'длинной стороной вертикально'],
      ['h', 'длинной стороной горизонтально']
    ],
    c.ori
  )}
    ${isStd ? '' : num('w', 'ширина') + num('h', 'высота')}${num('t', 'толщина')}${num('glue', 'клей')}${sel(
      'j',
      [1, 1.5, 2, 3, 4, 5].map(v => [v, 'шов ' + v + ' мм']),
      c.j
    )}<input type="color" data-zn="${i}:tile.jcol" value="${hexOk(c.jcol) ? c.jcol : '#cfd0cc'}" title="Цвет затирки">
    ${sel_(
      'fin',
      Object.entries(FIN_MODES).map(([k, v]) => [k, 'поверхность: ' + v.n.toLowerCase()]),
      c.fin
    )}
    <button class="btn" data-lay="pic:wall:${Number(w.id)}:${Number(i)}" title="Картинка лица плитки (PNG, JPEG, WebP): размер плитки — выше; несколько картинок дают разброс рисунка">Своя текстура…</button>${tilePics(c).length ? `<button class="btn" data-lay="pic:wall:${Number(w.id)}:${Number(i)}c" title="Вернуть процедурную текстуру">× ${tilePics(c).length} карт.</button>` : ''}
    ${sel(
      'pat',
      [
        ['grid', 'прямая укладка'],
        ['half', 'со смещением 1/2'],
        ['third', 'со смещением 1/3']
      ],
      c.pat
    )}${sel(
      'ax',
      [
        ['auto', 'по горизонтали: авто'],
        ['center', 'по центру плитки'],
        ['joint', 'по центру шва'],
        ['left', 'от левого края'],
        ['right', 'от правого края'],
        ['pt', 'от точки' + (c.ax === 'pt' ? ' x=' + Math.round(+c.px || 0) : '')]
      ],
      c.ax
    )}
    ${sel(
      'ay',
      [
        ['bottom', 'по вертикали: от низа'],
        ['top', 'от верха'],
        ['center', 'по центру'],
        ['auto', 'авто'],
        ['pt', 'от точки' + (c.ay === 'pt' ? ' z=' + Math.round(+c.pz || 0) : '')]
      ],
      c.ay
    )}${
      c.ax === 'pt' || c.ay === 'pt'
        ? sel(
            'anc',
            [
              ['joint', 'в точке — шов'],
              ['center', 'в точке — центр плитки'],
              ['corner', 'в точке — угол плитки']
            ],
            c.anc || 'joint'
          )
        : ''
    }${sel(
      'reuse',
      [
        ['factory', 'Только заводские кромки'],
        ['reuse', 'Обрезки с обработкой торцов']
      ],
      c.reuse
    )}${sel(
      'miter',
      [
        ['auto', 'Запил 45°: углы и откосы'],
        ['corners', 'Запил 45°: только углы'],
        ['off', 'Без запила']
      ],
      c.miter || 'auto'
    )}
    ${num('kerf', 'пропил, мм', 0.5)}${num('waste', 'запас, %', 1)}${num('minCut', 'мин. подрезка', 5)}</div>${tileSVG(w, z)}
    <div class="btnrow"><button class="btn" data-lay="view:wall:${esc(w.id)}:${i}" title="Контур, схема с размерами и раскрой каждой плитки: откуда взята деталь и что уходит в выброс">Раскладка детально</button><button class="btn" data-lay="org:wall:${esc(w.id)}:${i}" title="Указать точку начала раскладки на плане (с привязками)">Начало…</button></div>
    <div class="zc">Плитка ${L.W}×${L.H}: целых ${L.full}, подрезок ${L.cutN} → на подрезки ${L.tilesCut} шт · итого ${L.total}, с запасом ${esc(c.waste)} % — <b>${L.order} шт</b> (${fmtNum((L.order * L.W * L.H) / 1e6, 2)} м²) · площадь ${fmtNum(L.net, 2)} м² · в выброс ${fmtNum(L.wasteA, 2)} м² (${fmtNum(L.waste * 100, 1)} %)${L.mitLen ? ` · запил 45° ${fmtNum(L.mitLen / 1000, 2)} м` : ''} · резов ${L.nCuts}, пропил ${L.kerfLoss.toFixed(0)} мм${L.slivers ? ` · <b class="bad">узких подрезок (< ${esc(c.minCut)} мм): ${L.slivers}</b>` : ''} · мин. подрезка ${isFinite(L.minCut) ? Math.round(L.minCut) : '—'} мм · затирка ≈${fmtNum(tileGrout(L), 1)} кг · клей ≈${tileGlue(L).toFixed(0)} кг</div>`;
}
