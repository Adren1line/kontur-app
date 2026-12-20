/**
 * blocks/finishes/floor-cover
 *
 * Floor coverings of a floor zone (floorz.cover): materials with their standard formats, layout generator
 * (deck with offsets, English 1/2, 1/3, classic / double herringbone, French herringbone 45° / 60°, basket weave,
 * grid, checkerboard, diagonal, hexagon, 60° rhombs (tumbling blocks), octagon with insert, hopscotch), parquet on
 * plywood squares, wall expansion gaps, grout joints, transitions in door openings (the covering runs into the
 * opening up to the joint line, with a profile), counts of full and cut pieces, waste, packs, glue / grout, plan
 * drawing and 3D pieces.
 *
 * Layout frame: origin O (room centre or a corner + offsets), x along the angle `ang`. Pieces are generated in the
 * frame as convex polygons and clipped by the zone polygon (and by the door extensions) in world coordinates.
 */
import { documentState, uiHooks, view } from '../../core/document.js';
import { ctx } from '../../core/env.js';
import { P, add, dist, fmtNum, inPoly, mul, plural, polyArea, polyCentroid, triPolyXY } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { FIN_MODES, surfDesc, surfHash } from '../../core/surface.js';
import { CANV_LIGHT } from '../../ui/theme.js';
import { coverCuttersIn, cutPolys, fpJointNames, opInfo, zoneSurf } from '../building/index.js';
import { plen } from '../routing/index.js';
import { cR, esc, xRows } from '../uikit/index.js';
import { hexA, w2s } from '../view2d/index.js';
import { cutLayout } from './layout-cut.js';

/* ---------- catalogue ---------- */
export const COVER_MAT = {
  parquet: {
    n: 'Штучный паркет (массив)',
    sizes: ['70x350', '70x420', '70x490', '90x450', '90x600', '120x600'],
    def: '70x490',
    pats: ['herring', 'herring2', 'french45', 'french60', 'deck', 'half', 'basket', 'grid'],
    pat: 'herring',
    gap: 12,
    joint: 0,
    th: 15,
    col: '#b88a5a',
    wood: true,
    pack: 1.3,
    fl: 'parquet'
  },
  eng: {
    n: 'Инженерная доска',
    sizes: ['120x600', '150x900', '180x1200', '190x1900', '220x2200', '240x2400'],
    def: '190x1900',
    pats: ['deck', 'half', 'third', 'herring', 'french45', 'french60', 'grid'],
    pat: 'deck',
    gap: 10,
    joint: 0,
    th: 15,
    col: '#a8835a',
    wood: true,
    pack: 2.2,
    fl: 'eng'
  },
  lam: {
    n: 'Ламинат',
    sizes: ['193x1380', '244x1380', '192x1285', '120x600'],
    def: '193x1380',
    pats: ['deck', 'half', 'third', 'herring'],
    pat: 'deck',
    gap: 10,
    joint: 0,
    th: 8,
    col: '#c49a6c',
    wood: true,
    pack: 2.1,
    fl: 'lam'
  },
  vinyl: {
    n: 'Кварцвинил (SPC / LVT)',
    sizes: ['180x1220', '228x1524', '150x750', '300x600', '457x457'],
    def: '180x1220',
    pats: ['deck', 'half', 'third', 'herring', 'french45', 'grid', 'half'],
    pat: 'deck',
    gap: 5,
    joint: 0,
    th: 4,
    col: '#b8a58a',
    wood: true,
    pack: 2.2,
    fl: 'vinyl'
  },
  tile: {
    n: 'Плитка керамическая',
    sizes: ['100x100', '150x150', '200x200', '75x300', '100x300', '200x400', '300x300', '300x600'],
    def: '300x300',
    pats: [
      'grid',
      'checker',
      'half',
      'third',
      'diag',
      'herring',
      'french45',
      'basket',
      'hex',
      'rhomb',
      'octa',
      'hops',
      'cst'
    ],
    pat: 'grid',
    gap: 3,
    joint: 2,
    th: 9,
    col: '#e3e0d8',
    pack: 1.44,
    fl: 'tile'
  },
  stone: {
    n: 'Керамогранит',
    sizes: ['600x600', '600x1200', '800x800', '800x1600', '1200x1200', '1200x2400', '300x600', '200x1200'],
    def: '600x1200',
    pats: ['grid', 'checker', 'half', 'third', 'diag', 'herring', 'french45', 'hex', 'rhomb', 'octa', 'hops', 'cst'],
    pat: 'half',
    gap: 5,
    joint: 1.5,
    th: 9,
    col: '#d9d6cf',
    pack: 1.44,
    fl: 'tile'
  },
  carpet: {
    n: 'Ковролин',
    sizes: ['4000x30000'],
    def: '4000x30000',
    pats: ['grid'],
    pat: 'grid',
    gap: 0,
    joint: 0,
    th: 8,
    col: '#8c7d6b',
    pack: 0,
    fl: 'carpet'
  }
};
export const COVER_PAT = {
  grid: 'Прямая (сетка)',
  checker: 'Шахматка (два цвета)',
  half: 'Английская / вразбежку на 1/2',
  third: 'Со смещением на 1/3',
  deck: 'Палуба вразбежку (случайное смещение)',
  diag: 'По диагонали 45° (ромбом)',
  herring: 'Ёлка классическая (90°)',
  herring2: 'Двойная ёлка',
  french45: 'Французская ёлка 45° (шеврон)',
  french60: 'Французская ёлка 60°',
  basket: 'Плетёнка (квадраты из планок)',
  hex: 'Шестигранник (соты)',
  rhomb: 'Ромбы 60° («кубики», 3 тона)',
  octa: 'Восьмигранник со вставкой',
  hops: 'Классика: большая + малая плитка',
  cst: 'Конструктор: бордюр + поле'
};
/** Waste allowance by pattern, % (с учётом подрезки). */
const COVER_WASTE = {
  grid: 5,
  checker: 6,
  half: 7,
  third: 7,
  deck: 5,
  diag: 15,
  herring: 10,
  herring2: 10,
  french45: 12,
  french60: 12,
  basket: 8,
  hex: 12,
  rhomb: 15,
  octa: 12,
  hops: 8,
  cst: 12
};
/** Kinds of the transition profile in an opening or between two parts of a floor: key → name. */
const TRANS_K = {
  none: 'Без порога (материалы на одной высоте, шов герметиком)',
  t: 'Т-профиль (компенсационный, алюминий / латунь)',
  thr: 'Порог-накладка алюминиевый',
  cork: 'Пробковый компенсатор',
  step: 'Порог с перепадом высот',
  flex: 'Гибкий профиль (радиусный стык)'
};
const TRANS_POS = {
  none: 'не заходить в проём (по грани стены)',
  mid: 'до середины проёма',
  far: 'на всю глубину проёма'
};

/** Effective covering config of a floor zone (defaults by the finishing layer). */
export function coverCfg(z) {
  const fin = (z.layers || [])
    .slice()
    .reverse()
    .find(l => ['tile', 'lam', 'eng', 'parquet', 'vinyl', 'carpet'].includes(l.k));
  const auto = fin
    ? { tile: z.wet ? 'tile' : 'stone', lam: 'lam', eng: 'eng', parquet: 'parquet', vinyl: 'vinyl', carpet: 'carpet' }[
        fin.k
      ]
    : 'stone';
  const c = z.cover || {};
  const mat = COVER_MAT[c.mat] ? c.mat : auto;
  const M = COVER_MAT[mat];
  return {
    on: c.on !== false,
    mat,
    size: c.size || M.def,
    pat: M.pats.includes(c.pat) ? c.pat : M.pat,
    ang: c.ang ?? 'auto',
    org: c.org || 'center',
    ox: +c.ox || 0,
    oy: +c.oy || 0,
    joint: c.joint ?? M.joint,
    gap: c.gap ?? M.gap,
    base: c.base || 'none',
    plyTh: +c.plyTh || 15,
    col: c.col || M.col,
    col2: c.col2 || fcShade(M.col, 0.72),
    stag: +c.stag || 300,
    seed: +c.seed || 7,
    trans: c.trans || {},
    // manual start: the point, what lies on it (joint / tile centre / tile corner)
    px: c.px,
    py: c.py,
    anc: c.anc || 'joint',
    // cutting: factory edges only, or offcuts with finished edges (planks — the offcut starts the next row)
    reuse: c.reuse || (M.wood ? 'reuse' : 'factory'),
    kerf: c.kerf ?? (M.wood ? 0 : mat === 'stone' ? 3 : 2),
    slopeCut: c.slopeCut !== false,
    cst: cstCfg(c.cst),
    // surface in 3D: matt / semi / gloss (lacquered wood and glazed tile — semi by default), own pictures of a tile face (S.x.pics)
    fin: FIN_MODES[c.fin] ? c.fin : 'semi',
    pics: Array.isArray(c.pics) ? c.pics.filter(r => typeof r === 'string' && r).slice(0, 6) : []
  };
}
/* ---------- layout constructor: border bands round the room and a field inside ---------- */
/** Field patterns of the constructor. */
const CST_FIELD = {
  grid: 'Прямая сетка',
  checker: 'Шахматка',
  diag: 'Ромбы (сетка под 45°)',
  octa: 'Восьмигранник / ромб со вставкой',
  hops: 'Большая + малая плитка',
  hex: 'Шестигранник',
  rhomb: 'Ромбы 60° («кубики»)',
  herring: 'Ёлка',
  half: 'Вразбежку 1/2'
};
/**
 * Constructor settings (flat, so the properties form binds them directly): n bands from the wall inward, each
 * b{i}w — width, b{i}l — tile length along the wall, b{i}c — colour; corner — 'square' (a corner tile) or 'miter'
 * (45° cut), cc — colour of the corner tiles; the field: fpat, fsize, frot (turned 45°), ins — insert size.
 */
function cstCfg(o) {
  const d = {
    n: 1,
    b0w: 100,
    b0l: 600,
    b0c: '#4a4c50',
    b1w: 50,
    b1l: 300,
    b1c: '#b9b4aa',
    b2w: 100,
    b2l: 600,
    b2c: '#4a4c50',
    corner: 'square',
    cc: '#2f3133',
    fpat: 'octa',
    fsize: '600x600',
    frot: true,
    ins: 100
  };
  const r = { ...d, ...(o || {}) };
  r.n = Math.max(0, Math.min(3, Math.round(+r.n || 0)));
  for (let i = 0; i < 3; i++) {
    r['b' + i + 'w'] = Math.max(10, +r['b' + i + 'w'] || d['b' + i + 'w']);
    r['b' + i + 'l'] = Math.max(10, +r['b' + i + 'l'] || d['b' + i + 'l']);
  }
  if (!CST_FIELD[r.fpat]) r.fpat = d.fpat;
  r.frot = r.frot === true || r.frot === 'true' || r.frot === 1;
  r.ins = Math.max(0, +r.ins || 0);
  return r;
}
/** The polygon (CCW, [x, y]) moved inward by d: each edge shifted along its inner normal, neighbours intersected. */
function cstInset(q, d) {
  const n = q.length,
    L = [];
  for (let i = 0; i < n; i++) {
    const a = q[i],
      b = q[(i + 1) % n];
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l,
      ny = dx / l;
    L.push({ p: [a[0] + nx * d, a[1] + ny * d], u: [dx / l, dy / l] });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const A = L[(i - 1 + n) % n],
      B = L[i];
    const den = A.u[0] * B.u[1] - A.u[1] * B.u[0];
    if (Math.abs(den) < 1e-9) out.push(B.p.slice());
    else {
      const t = ((B.p[0] - A.p[0]) * B.u[1] - (B.p[1] - A.p[1]) * B.u[0]) / den;
      out.push([A.p[0] + A.u[0] * t, A.p[1] + A.u[1] * t]);
    }
  }
  return out;
}
/**
 * Pieces of the constructor in the layout frame: border tiles along every wall (clipped to their band, mitred or
 * with corner tiles), then the field pattern clipped to what the bands leave inside (and the door extensions).
 * zone — the room outline in the frame (CCW), doors — the door extensions in the frame.
 */
function cstPieces(c, zone, doors) {
  const K = c.cst,
    j = +c.joint || 0;
  const out = [];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const ad = (a, u, t) => [a[0] + u[0] * t, a[1] + u[1] * t];
  let off = 0;
  const n = zone.length;
  for (let bi = 0; bi < K.n; bi++) {
    const w = K['b' + bi + 'w'],
      Lt = K['b' + bi + 'l'],
      col = K['b' + bi + 'c'];
    const O = cstInset(zone, off),
      I = cstInset(zone, off + w);
    if (areaA(I) <= 0) break;
    const U = O.map((p, k) => {
      const q = O[(k + 1) % n],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    });
    // a left turn of a CCW outline is an outer corner of the band
    const convex = k => {
      const a = U[(k - 1 + n) % n],
        b = U[k];
      return a[0] * b[1] - a[1] * b[0] > 1e-6;
    };
    const sq = K.corner === 'square';
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n,
        u = U[k],
        nn = [-u[1], u[0]];
      const sA = sq && convex(k) ? ad(O[k], u, dot(sub(I[k], O[k]), u)) : O[k];
      const eB = sq && convex(k1) ? ad(O[k], u, dot(sub(I[k1], O[k]), u)) : O[k1];
      const quad = ccwP([sA, eB, I[k1], I[k]]);
      const ts = quad.map(p => dot(sub(p, O[k]), u));
      const t0 = Math.min(...ts),
        t1 = Math.max(...ts);
      if (t1 - t0 < 1) continue;
      const tc = (t0 + t1) / 2;
      const m0 = Math.floor((t0 - tc + Lt / 2) / (Lt + j)) - 1,
        m1 = Math.ceil((t1 - tc + Lt / 2) / (Lt + j)) + 1;
      for (let m = m0; m <= m1; m++) {
        const s0 = tc - Lt / 2 + m * (Lt + j);
        if (s0 > t1 || s0 + Lt < t0) continue;
        const a = ad(O[k], u, s0),
          b = ad(O[k], u, s0 + Lt);
        out.push({
          p: ccwP([a, b, ad(b, nn, w), ad(a, nn, w)]),
          sh: 0,
          clip: [quad],
          k: 'b' + bi,
          col,
          lab: `бордюр ${bi + 1}`
        });
      }
      if (sq && convex(k1)) {
        const u2 = U[k1];
        const P2 = ad(O[k1], u2, dot(sub(I[k1], O[k1]), u2));
        out.push({
          p: ccwP([eB, O[k1], P2, I[k1]]),
          sh: 0,
          k: 'c' + bi,
          col: K.cc,
          lab: `угловой элемент бордюра ${bi + 1}`
        });
      }
    }
    off += w + j;
  }
  // the field
  const inner = K.n ? cstInset(zone, off) : zone;
  if (areaA(inner) <= 0) return out;
  const clip = [...convexParts(inner).map(q => ccwP(q)), ...doors.map(q => ccwP(q))];
  const fc = { ...c, pat: K.fpat === 'diag' ? 'grid' : K.fpat, size: K.fsize, insz: K.ins };
  const rot = K.frot || K.fpat === 'diag' ? Math.PI / 4 : 0;
  const cr = Math.cos(rot),
    sr = Math.sin(rot);
  let x0 = 1e18,
    y0 = 1e18,
    x1 = -1e18,
    y1 = -1e18;
  for (const q of [inner, ...doors])
    for (const [x, y] of q) {
      // the box in the pattern frame (turned back by rot)
      const px = x * cr + y * sr,
        py = -x * sr + y * cr;
      x0 = Math.min(x0, px);
      x1 = Math.max(x1, px);
      y0 = Math.min(y0, py);
      y1 = Math.max(y1, py);
    }
  const shade = fcShade(c.col, 0.55);
  for (const pc of coverPieces(fc, { x0, x1, y0, y1 })) {
    const p = pc.p.map(([x, y]) => [x * cr - y * sr, x * sr + y * cr]);
    const col = pc.ins || pc.sh === 1 ? c.col2 : pc.sh === 2 ? shade : c.col;
    out.push({
      p: ccwP(p),
      sh: pc.sh,
      ins: pc.ins,
      clip,
      k: 'f' + (pc.sh || 0) + (pc.ins ? 'i' : ''),
      col,
      lab: pc.ins ? 'вставка' : 'поле'
    });
  }
  return out;
}
function fcShade(hex, k) {
  const v = parseInt(String(hex).slice(1), 16);
  const ch = s => Math.max(0, Math.min(255, Math.round(((v >> s) & 255) * k)));
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
}
export function coverSize(c) {
  const m = String(c.size).match(/(\d+(?:\.\d+)?)\s*[x×х*]\s*(\d+(?:\.\d+)?)/i);
  if (m) {
    const a = +m[1],
      b = +m[2];
    return { w: Math.min(a, b), l: Math.max(a, b) };
  }
  const s = parseFloat(c.size) || 300;
  return { w: s, l: s };
}

/* ---------- pattern generator (pattern frame → layout frame) ---------- */
const rectP = (x0, y0, x1, y1) => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1]
];
const ccwP = p => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a < 0 ? p.slice().reverse() : p;
};
/**
 * Pieces of the pattern covering the layout-frame box [x0,x1]×[y0,y1]: [{ p: [[x,y]…], sh, ins }].
 * w — plank / tile width, l — length, j — joint.
 */
function coverPieces(c, B) {
  const { w, l } = coverSize(c);
  const j = +c.joint || 0;
  const out = [];
  const push = (p, sh = 0, ins = false) => out.push({ p: ccwP(p), sh, ins });
  const pat = c.pat;
  const M = COVER_MAT[c.mat] || COVER_MAT.stone;
  // planks run along x (length l, width w); square tiles keep w = l
  const L = M.wood || pat === 'half' || pat === 'third' || pat === 'deck' ? l : l;
  if (pat === 'grid' || pat === 'checker' || pat === 'diag') {
    const W_ = l,
      H_ = w;
    const px = W_ + j,
      py = H_ + j;
    for (let k = Math.floor(B.y0 / py) - 1; k <= Math.ceil(B.y1 / py) + 1; k++)
      for (let i = Math.floor(B.x0 / px) - 1; i <= Math.ceil(B.x1 / px) + 1; i++)
        push(rectP(i * px, k * py, i * px + W_, k * py + H_), pat === 'checker' ? (((i + k) % 2) + 2) % 2 : 0);
    return out;
  }
  if (pat === 'half' || pat === 'third' || pat === 'deck') {
    const px = L + j,
      py = w + j;
    let rnd = c.seed * 9301 + 49297;
    const R = () => (rnd = (rnd * 9301 + 49297) % 233280) / 233280;
    let off = 0;
    const k0 = Math.floor(B.y0 / py) - 1,
      k1 = Math.ceil(B.y1 / py) + 1;
    const offs = new Map();
    for (let k = k0; k <= k1; k++) {
      if (pat === 'half') off = ((((k % 2) + 2) % 2) * px) / 2;
      else if (pat === 'third') off = ((((k % 3) + 3) % 3) * px) / 3;
      else {
        const mn = Math.min(+c.stag || 300, px / 3);
        off = (off + mn + R() * Math.max(0, px - 2 * mn)) % px;
      }
      offs.set(k, off);
    }
    for (let k = k0; k <= k1; k++) {
      const s = offs.get(k);
      for (let i = Math.floor((B.x0 - s) / px) - 1; i <= Math.ceil((B.x1 - s) / px) + 1; i++)
        push(rectP(s + i * px, k * py, s + i * px + L, k * py + w));
    }
    return out;
  }
  if (pat === 'herring' || pat === 'herring2' || pat === 'basket') {
    const n = pat === 'herring2' ? 2 : 1;
    const ww = w * n + j * (n - 1);
    if (pat === 'basket') {
      const k = Math.max(2, Math.round((l + j) / (w + j)));
      const S = k * (w + j);
      for (let a = Math.floor(B.y0 / S) - 1; a <= Math.ceil(B.y1 / S) + 1; a++)
        for (let b = Math.floor(B.x0 / S) - 1; b <= Math.ceil(B.x1 / S) + 1; b++)
          for (let m = 0; m < k; m++) {
            const x0 = b * S,
              y0 = a * S;
            if ((a + b) % 2 === 0) push(rectP(x0, y0 + m * (w + j), x0 + S - j, y0 + m * (w + j) + w));
            else push(rectP(x0 + m * (w + j), y0, x0 + m * (w + j) + w, y0 + S - j));
          }
      return out;
    }
    // herringbone in its own frame: H_i, V_i stair along (ww, ww), strips repeat by (l, −l); rotated by −45° into the layout frame
    const s = ww + j,
      ll = l + j;
    const rot = (x, y) => [(x + y) * Math.SQRT1_2, (y - x) * Math.SQRT1_2];
    const inv = (x, y) => [(x - y) * Math.SQRT1_2, (x + y) * Math.SQRT1_2];
    const C = [inv(B.x0, B.y0), inv(B.x1, B.y0), inv(B.x1, B.y1), inv(B.x0, B.y1)];
    const ms = C.map(([x, y]) => (x + y) / (2 * s)),
      ns = C.map(([x, y]) => (x - y) / (2 * ll));
    const mg = Math.ceil(ll / s) + 2;
    for (let m = Math.floor(Math.min(...ms)) - mg; m <= Math.ceil(Math.max(...ms)) + mg; m++)
      for (let q = Math.floor(Math.min(...ns)) - 2; q <= Math.ceil(Math.max(...ns)) + 2; q++) {
        const ox = m * s + q * ll,
          oy = m * s - q * ll;
        const H = [ox, oy, ox + l, oy + ww],
          V = [ox + ll, oy - (ll - s), ox + ll + ww, oy - (ll - s) + l];
        for (let t = 0; t < n; t++) {
          const d = t * (w + j);
          push(
            rectP(H[0], H[1] + d, H[2], H[1] + d + w).map(([x, y]) => rot(x, y)),
            0
          );
          push(
            rectP(V[0] + d, V[1], V[0] + d + w, V[3]).map(([x, y]) => rot(x, y)),
            1
          );
        }
      }
    return out;
  }
  if (pat === 'french45' || pat === 'french60') {
    const th = ((pat === 'french60' ? 60 : 45) * Math.PI) / 180;
    // chevron spine along the layout x: in the chevron frame the spine is y, pieces stack along y
    const h = (w + j) / Math.cos(th),
      a = l * Math.cos(th),
      b = l * Math.sin(th);
    const toL = (x, y) => [y, -x];
    const yR = [Math.min(B.x0, B.x1), Math.max(B.x0, B.x1)],
      xR = [-B.y1, -B.y0];
    for (let col = Math.floor(xR[0] / (2 * a)) - 1; col <= Math.ceil(xR[1] / (2 * a)) + 1; col++) {
      const cx = col * 2 * a;
      for (let k = Math.floor((yR[0] - b) / h) - 2; k <= Math.ceil(yR[1] / h) + 2; k++) {
        const y0 = k * h;
        const hh = h - j / Math.cos(th);
        push(
          [
            [cx, y0],
            [cx + a, y0 + b],
            [cx + a, y0 + b + hh],
            [cx, y0 + hh]
          ].map(([x, y]) => toL(x, y)),
          0
        );
        push(
          [
            [cx, y0],
            [cx, y0 + hh],
            [cx - a, y0 + b + hh],
            [cx - a, y0 + b]
          ].map(([x, y]) => toL(x, y)),
          1
        );
      }
    }
    return out;
  }
  if (pat === 'hex' || pat === 'rhomb') {
    // pointy-top hexagons: flat-to-flat = w (hex) / rhomb side = w
    const R = pat === 'hex' ? w / Math.sqrt(3) : w;
    const dx = Math.sqrt(3) * R + j,
      dy = 1.5 * R + j * 0.866;
    for (let r = Math.floor(B.y0 / dy) - 1; r <= Math.ceil(B.y1 / dy) + 1; r++)
      for (let q = Math.floor(B.x0 / dx) - 2; q <= Math.ceil(B.x1 / dx) + 2; q++) {
        const cx = q * dx + (r % 2 ? dx / 2 : 0),
          cy = r * dy;
        const v = [...Array(6)].map((_, i) => [
          cx + R * Math.cos(((90 + 60 * i) * Math.PI) / 180),
          cy + R * Math.sin(((90 + 60 * i) * Math.PI) / 180)
        ]);
        if (pat === 'hex') push(v);
        else for (let t = 0; t < 3; t++) push([[cx, cy], v[2 * t], v[2 * t + 1], v[(2 * t + 2) % 6]], t);
      }
    return out;
  }
  if (pat === 'octa') {
    const W_ = w,
      p = W_ + j,
      cc = c.insz ? Math.min(W_ / 2.5, c.insz / Math.SQRT2 + j * 0.7) : W_ / (2 + Math.SQRT2);
    for (let r = Math.floor(B.y0 / p) - 1; r <= Math.ceil(B.y1 / p) + 1; r++)
      for (let q = Math.floor(B.x0 / p) - 1; q <= Math.ceil(B.x1 / p) + 1; q++) {
        const x0 = q * p,
          y0 = r * p;
        push([
          [x0 + cc, y0],
          [x0 + W_ - cc, y0],
          [x0 + W_, y0 + cc],
          [x0 + W_, y0 + W_ - cc],
          [x0 + W_ - cc, y0 + W_],
          [x0 + cc, y0 + W_],
          [x0, y0 + W_ - cc],
          [x0, y0 + cc]
        ]);
        const ix = x0 + W_ + j / 2,
          iy = y0 + W_ + j / 2,
          d = cc - j * 0.7;
        push(
          [
            [ix - d, iy],
            [ix, iy - d],
            [ix + d, iy],
            [ix, iy + d]
          ],
          1,
          true
        );
      }
    return out;
  }
  if (pat === 'hops') {
    const Lb = l,
      Sb = w < l ? w : l / 2;
    const L2 = Lb + j,
      S2 = Sb + j;
    const det = L2 * L2 + S2 * S2;
    const C = [
      [B.x0, B.y0],
      [B.x1, B.y0],
      [B.x1, B.y1],
      [B.x0, B.y1]
    ];
    const ms = C.map(([x, y]) => (x * L2 + y * S2) / det),
      ns = C.map(([x, y]) => (-x * S2 + y * L2) / det);
    for (let m = Math.floor(Math.min(...ms)) - 2; m <= Math.ceil(Math.max(...ms)) + 2; m++)
      for (let q = Math.floor(Math.min(...ns)) - 2; q <= Math.ceil(Math.max(...ns)) + 2; q++) {
        const ox = m * L2 - q * S2,
          oy = m * S2 + q * L2;
        push(rectP(ox, oy, ox + Lb, oy + Lb), 0);
        push(rectP(ox + L2 - S2, oy + L2, ox + L2 - S2 + Sb, oy + L2 + Sb), 1, true);
      }
    return out;
  }
  return out;
}
/** Sutherland–Hodgman: subject polygon (any) clipped by a convex CCW polygon. */
function clipConvex(subj, clip) {
  let out = subj;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i],
      b = clip[(i + 1) % clip.length];
    const inside = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= -1e-7;
    const X = (p, q) => {
      const A1 = b[1] - a[1],
        B1 = a[0] - b[0],
        C1 = A1 * a[0] + B1 * a[1];
      const A2 = q[1] - p[1],
        B2 = p[0] - q[0],
        C2 = A2 * p[0] + B2 * p[1];
      const d = A1 * B2 - A2 * B1;
      if (Math.abs(d) < 1e-12) return p;
      return [(B2 * C1 - B1 * C2) / d, (A1 * C2 - A2 * C1) / d];
    };
    const inp = out;
    out = [];
    for (let k = 0; k < inp.length; k++) {
      const p = inp[k],
        q = inp[(k + 1) % inp.length];
      const ip = inside(p),
        iq = inside(q);
      if (ip) {
        out.push(p);
        if (!iq) out.push(X(p, q));
      } else if (iq) out.push(X(p, q));
    }
  }
  // a vertex lying on a clip edge comes out twice: drop the repeats (they broke the collinear filter downstream)
  return fcDedup(out);
}
function fcDedup(q) {
  const r = [];
  for (const p of q) {
    const l = r[r.length - 1];
    if (!l || Math.abs(l[0] - p[0]) > 1e-6 || Math.abs(l[1] - p[1]) > 1e-6) r.push(p);
  }
  while (r.length > 1 && Math.abs(r[0][0] - r[r.length - 1][0]) < 1e-6 && Math.abs(r[0][1] - r[r.length - 1][1]) < 1e-6)
    r.pop();
  return r;
}
const areaA = p => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a / 2;
};

/**
 * A simple polygon ([x, y]…) as convex parts (triangulation, then neighbouring triangles merged while the result
 * stays convex — Hertel–Mehlhorn). Sutherland–Hodgman is exact only against convex polygons: clipped by a room with
 * an inner corner, a board kept zero-width «bridges» along the room edges, and its 3D fan crossed into the
 * neighbouring zone.
 */
function convexParts(poly) {
  const P_ = areaA(poly) < 0 ? poly.slice().reverse() : poly.slice();
  if (P_.length <= 3) return [P_];
  const convex = q => {
    for (let i = 0; i < q.length; i++) {
      const a = P_[q[i]],
        b = P_[q[(i + 1) % q.length]],
        c = P_[q[(i + 2) % q.length]];
      if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -1e-6) return false;
    }
    return true;
  };
  if (convex(P_.map((_, i) => i))) return [P_];
  let parts = triPolyXY(P_).map(t => (areaA(t.map(i => P_[i])) < 0 ? t.slice().reverse() : t.slice()));
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < parts.length && !merged; i++)
      for (let j = i + 1; j < parts.length && !merged; j++) {
        const A = parts[i],
          B = parts[j];
        // a shared edge: A has u→v, B has v→u
        for (let a = 0; a < A.length && !merged; a++) {
          const u = A[a],
            v = A[(a + 1) % A.length];
          const b = B.findIndex((x, k) => x === v && B[(k + 1) % B.length] === u);
          if (b < 0) continue;
          const q = [];
          for (let k = 0; k < A.length; k++) {
            q.push(A[(a + 1 + k) % A.length]);
            if (k === A.length - 1) break;
          }
          // q runs v … u around A; continue around B from u (skipping u, v)
          for (let k = 2; k < B.length; k++) q.push(B[(b + k) % B.length]);
          if (convex(q)) {
            parts[i] = q;
            parts.splice(j, 1);
            merged = true;
          }
        }
      }
  }
  return parts.map(q => q.map(i => P_[i]));
}
/** Fragments of one piece (convex, CCW) that share an edge are joined back into one outline. */
function mergeFrags(frags) {
  const eq = (p, q) => Math.abs(p[0] - q[0]) < 0.05 && Math.abs(p[1] - q[1]) < 0.05;
  let F = frags.map(f => f.slice());
  let again = true;
  while (again && F.length > 1) {
    again = false;
    for (let i = 0; i < F.length && !again; i++)
      for (let j = i + 1; j < F.length && !again; j++) {
        const A = F[i],
          B = F[j];
        for (let a = 0; a < A.length && !again; a++) {
          const u = A[a],
            v = A[(a + 1) % A.length];
          const b = B.findIndex((x, k) => eq(x, v) && eq(B[(k + 1) % B.length], u));
          if (b < 0) continue;
          const q = [];
          for (let k = 0; k < A.length; k++) q.push(A[(a + 1 + k) % A.length]);
          for (let k = 2; k < B.length; k++) q.push(B[(b + k) % B.length]);
          // drop repeated and collinear points left on the old seam
          q.splice(0, q.length, ...fcDedup(q));
          const r = q.filter((p, k) => {
            const o = q[(k - 1 + q.length) % q.length],
              n = q[(k + 1) % q.length];
            return Math.abs((p[0] - o[0]) * (n[1] - p[1]) - (p[1] - o[1]) * (n[0] - p[0])) > 1e-3;
          });
          F[i] = r.length >= 3 ? r : q;
          F.splice(j, 1);
          again = true;
        }
      }
  }
  return F;
}

/* ---------- door transitions: the covering runs into the opening ---------- */
/** Openings next to the zone: [{ o (door / opening), rect (world, CCW), side, depth, pos, kind, len }]. */
function coverTrans(z, c = coverCfg(z)) {
  const out = [];
  for (const o of query(['door', 'opening'])) {
    const I = opInfo(o);
    if (!I) continue;
    const n = I.wi.n,
      h = I.h;
    let side = 0;
    for (const s of [1, -1]) {
      const m = add(I.c, mul(n, s * (h + 25)));
      if (inPoly(m, z.pts)) side = s;
    }
    if (!side) continue;
    const t = c.trans[o.id] || {};
    const pos = TRANS_POS[t.pos] ? t.pos : 'mid',
      kind = TRANS_K[t.kind] ? t.kind : 'none';
    const d = pos === 'none' ? 0 : pos === 'mid' ? h : 2 * h;
    const f0 = mul(n, side * h),
      f1 = mul(n, side * (h - d));
    const rect = [add(I.s0, f0), add(I.s1, f0), add(I.s1, f1), add(I.s0, f1)];
    if (areaA(rect.map(p => [p.x, p.y])) < 0) rect.reverse();
    out.push({ o, rect, side, depth: d, pos, kind, len: o.w, line: [add(I.s0, f1), add(I.s1, f1)] });
  }
  return out;
}

/* ---------- layout ---------- */
const COVC = new Map();
let COVV = -1;
/** Layout of the covering: pieces in world coordinates with counts. */
export function coverLayout(z) {
  // the layout depends only on the zone, its covering, the doors next to it and the cutters in it: an edit
  // elsewhere (moving a sofa, drawing a wall far away) keeps it — it used to be rebuilt on every change
  let key = null;
  if (COVV !== documentState.docVer) {
    COVV = documentState.docVer;
    for (const [id, v] of COVC) v.fresh = false;
  }
  const hit = COVC.get(z.id);
  if (hit && hit.fresh) return hit.R;
  try {
    const cc = coverCfg(z);
    key = JSON.stringify([
      z.pts,
      z.slope,
      (() => {
        try {
          const St = zoneSurf(z);
          return [St.mode, (St.drains || []).map(d => [d.kind, d.c, d.a, d.b])];
        } catch (err) {
          return 0;
        }
      })(),
      cc,
      cc.on && cc.mat !== 'carpet' ? coverTrans(z, cc).map(t => [t.o.id, t.rect, t.depth]) : 0,
      coverCuttersIn(z.pts, z.__lv).map(k => k.q)
    ]);
  } catch (err) {
    key = null;
  }
  if (hit && key && hit.key === key) {
    hit.fresh = true;
    return hit.R;
  }
  const R0 = coverLayout0(z);
  COVC.set(z.id, { R: R0, key, fresh: true });
  return R0;
}
function coverLayout0(z) {
  const c = coverCfg(z);
  const R = { c, pieces: [], full: 0, cut: 0, area: 0, used: 0, trans: [], ang: 0, O: null };
  if (!c.on || c.mat === 'carpet' || !z.pts || z.pts.length < 3) {
    return R;
  }
  const poly = z.pts;
  // angle: along the longest edge (auto) or given; the diagonal pattern adds 45°
  let ang = 0;
  if (c.ang === 'auto' || c.ang === '' || c.ang == null) {
    let best = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      if (dist(a, b) > best) {
        best = dist(a, b);
        ang = Math.atan2(b.y - a.y, b.x - a.x);
      }
    }
    // keep within (−90°, 90°]
    if (ang <= -Math.PI / 2) ang += Math.PI;
    if (ang > Math.PI / 2) ang -= Math.PI;
  } else ang = ((+c.ang || 0) * Math.PI) / 180;
  if (c.pat === 'diag') ang += Math.PI / 4;
  const ca = Math.cos(ang),
    sa = Math.sin(ang);
  // origin: zone centre (bbox) or the corner nearest to the lower-left of the frame, plus offsets
  const toF = (p, O) => [(p.x - O.x) * ca + (p.y - O.y) * sa, -(p.x - O.x) * sa + (p.y - O.y) * ca];
  let O = polyCentroid(poly);
  if (c.org === 'corner') {
    O = poly.reduce((b, p) => {
      const q = toF(p, P(0, 0)),
        r = toF(b, P(0, 0));
      return q[0] + q[1] < r[0] + r[1] ? p : b;
    }, poly[0]);
  }
  if (c.org === 'pt' && isFinite(+c.px) && isFinite(+c.py)) {
    O = P(+c.px, +c.py);
    // grid-like patterns start the tile at the frame origin: put the joint / centre / corner on the point
    if (['grid', 'checker', 'diag', 'half', 'third', 'deck'].includes(c.pat)) {
      const sz = coverSize(c),
        j = +c.joint || 0;
      const W_ = sz.l,
        H_ = sz.w;
      const d = c.anc === 'center' ? [-W_ / 2, -H_ / 2] : c.anc === 'corner' ? [0, 0] : [j / 2, j / 2];
      O = P(O.x - (d[0] * ca - d[1] * sa), O.y - (d[0] * sa + d[1] * ca));
    }
  }
  O = P(O.x + c.ox * ca - c.oy * sa, O.y + c.ox * sa + c.oy * ca);
  const T = (R.trans = coverTrans(z, c));
  // a door extension the zone already covers (the zone was drawn into the opening) would lay its tiles twice
  const ext = T.filter(t => t.depth > 0 && t.rect.filter(p => inPoly(p, poly)).length < 3);
  const regions = [poly, ...ext.map(t => t.rect)].map(q => q.map(p => toF(p, O)));
  // the expansion gap at the walls: the covering stops short of them (in the openings it runs on)
  if (+c.gap > 0) {
    const q = ccwP(regions[0]);
    const g = cstInset(q, +c.gap);
    if (areaA(g) > 0 && areaA(g) > areaA(q) * 0.5) regions[0] = g;
  }
  let x0 = 1e18,
    y0 = 1e18,
    x1 = -1e18,
    y1 = -1e18;
  for (const q of regions)
    for (const [x, y] of q) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  const { w, l } = coverSize(c);
  if (((x1 - x0) * (y1 - y0)) / (w * l) > 60000) {
    R.tooMany = true;
    return R;
  }
  const PC =
    c.pat === 'cst'
      ? cstPieces(
          c,
          ccwP(regions[0]),
          regions.slice(1).map(q => ccwP(q))
        )
      : coverPieces(c, { x0, x1, y0, y1 });
  // convex parts of the zone and of the door extensions, each with its box
  const parts = regions.flatMap(rg =>
    convexParts(rg).map(q => {
      let a = 1e18,
        b = 1e18,
        cx = -1e18,
        d = -1e18;
      for (const [x, y] of q) {
        a = Math.min(a, x);
        b = Math.min(b, y);
        cx = Math.max(cx, x);
        d = Math.max(d, y);
      }
      return { q, x0: a, y0: b, x1: cx, y1: d };
    })
  );
  const insideP = (q, p) => {
    for (let i = 0; i < q.length; i++) {
      const a = q[i],
        b = q[(i + 1) % q.length];
      if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) < -1e-7) return false;
    }
    return true;
  };
  const toW = ([x, y]) => P(O.x + x * ca - y * sa, O.y + x * sa + y * ca);
  let porig = 0;
  for (const pc of PC) {
    porig++;
    const A0 = areaA(pc.p);
    if (A0 <= 0) continue;
    // the frame of the tile itself: x along its longest edge, from its lowest corner
    let le = 0,
      th = 0;
    for (let k = 0; k < pc.p.length; k++) {
      const a = pc.p[k],
        b = pc.p[(k + 1) % pc.p.length],
        d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d > le + 1e-6) {
        le = d;
        th = Math.atan2(b[1] - a[1], b[0] - a[0]);
      }
    }
    const tw = th + ang,
      tc = Math.cos(tw),
      ts = Math.sin(tw);
    const p0w = toW(pc.p[0]);
    const lr = pc.p.map(v => {
      const q = toW(v),
        dx = q.x - p0w.x,
        dy = q.y - p0w.y;
      return [dx * tc + dy * ts, -dx * ts + dy * tc];
    });
    const mx = Math.min(...lr.map(v => v[0])),
      my = Math.min(...lr.map(v => v[1]));
    const tf = { x: p0w.x, y: p0w.y, c: tc, s: ts, mx, my };
    const src = lr.map(([x, y]) => [x - mx, y - my]);
    const sb = src.reduce((b, [x, y]) => [Math.max(b[0], x), Math.max(b[1], y)], [0, 0]);
    const rect = src.length === 4 && Math.abs(areaA(src) - sb[0] * sb[1]) < 1;
    // one tile kind = one shape (a mirror image is another kind) and one colour of a two-colour pattern
    const skey =
      (rect
        ? 'r:' + Math.round(sb[0]) + 'x' + Math.round(sb[1])
        : 'p:' + src.map(v => Math.round(v[0]) + ',' + Math.round(v[1])).join(';')) +
      (pc.ins ? 'i' : '') +
      (c.pat === 'checker' || c.pat === 'rhomb' ? 's' + (pc.sh || 0) : '') +
      (pc.k ? 'k' + pc.k : '');
    let bx0 = 1e18,
      bx1 = -1e18,
      by0 = 1e18,
      by1 = -1e18;
    for (const [x, y] of pc.p) {
      bx0 = Math.min(bx0, x);
      bx1 = Math.max(bx1, x);
      by0 = Math.min(by0, y);
      by1 = Math.max(by1, y);
    }
    if (bx1 < x0 || bx0 > x1 || by1 < y0 || by0 > y1) continue;
    // fast path: the whole piece lies in one convex part
    let whole = false;
    for (const pt of parts)
      if (bx0 >= pt.x0 && bx1 <= pt.x1 && by0 >= pt.y0 && by1 <= pt.y1 && pc.p.every(v => insideP(pt.q, v))) {
        whole = true;
        break;
      }
    let frags;
    if (whole) frags = [pc.p];
    else {
      frags = [];
      for (const pt of parts) {
        if (bx1 < pt.x0 || bx0 > pt.x1 || by1 < pt.y0 || by0 > pt.y1) continue;
        const q = clipConvex(pt.q, pc.p);
        if (q.length >= 3 && Math.abs(areaA(q)) >= 1) frags.push(areaA(q) < 0 ? q.reverse() : q);
      }
      if (frags.length > 1) frags = mergeFrags(frags);
    }
    // a constructor piece keeps to its own region too: a border tile to its band, a field tile inside the border
    if (pc.clip && !(whole && pc.clip.some(q => pc.p.every(v => insideP(q, v))))) {
      const f2 = [];
      for (const f of frags)
        for (const q of pc.clip) {
          const g = clipConvex(f, q);
          if (g.length >= 3 && Math.abs(areaA(g)) >= 1) f2.push(areaA(g) < 0 ? g.reverse() : g);
        }
      frags = f2.length > 1 ? mergeFrags(f2) : f2;
    }
    let used = false;
    for (const q of frags) {
      const A = Math.abs(areaA(q));
      if (A < 50) continue;
      const full = A > A0 * 0.995;
      const pts = q.map(toW);
      R.pieces.push({
        pts,
        full,
        sh: pc.sh,
        ins: pc.ins,
        col: pc.col,
        lab: pc.lab,
        A,
        A0,
        tf,
        src,
        sw: sb[0],
        shh: sb[1],
        rect,
        skey,
        orig: porig
      });
      R.area += A;
      if (!used) {
        used = true;
        R.used += A0;
        if (full) R.full++;
        else R.cut++;
      }
    }
  }
  // pieces around convectors, columns, floor boxes, drain grates: cut out, counted as cut pieces
  const cuts = coverCuttersIn(z.pts, z.__lv);
  if (cuts.length) {
    const np = [];
    for (const pc of R.pieces) {
      const q = pc.pts.map(p => [p.x, p.y]);
      const parts = cutPolys([q], cuts);
      if (parts.length === 1 && (parts[0] === q || Math.abs(areaA(parts[0])) > pc.A * 0.999)) {
        np.push(pc);
        continue;
      }
      R.area -= pc.A;
      for (const pt of parts) {
        const A = Math.abs(areaA(pt));
        if (A < 50) continue;
        np.push({ ...pc, pts: pt.map(([x, y]) => P(x, y)), full: false, A });
        R.area += A;
      }
      if (pc.full) {
        R.full--;
        R.cut++;
      }
    }
    R.pieces = np;
  }
  // the floor falls to the drains: the tiles are cut on the valley lines of the envelope (конверт) or on the crease
  R.slope = [];
  if (c.slopeCut) {
    const regs = slopeRegions(z);
    if (regs) {
      R.slope = regs.lines;
      const np = [];
      for (const pc of R.pieces) {
        const q = pc.pts.map(p => [p.x, p.y]);
        const hit = regs.polys
          .map(rg => clipConvex(areaA(q) < 0 ? q.slice().reverse() : q, rg))
          .filter(g => g.length >= 3 && Math.abs(areaA(g)) >= 50);
        if (hit.length <= 1) {
          np.push(pc);
          continue;
        }
        for (const g of hit)
          np.push({ ...pc, pts: g.map(([x, y]) => P(x, y)), full: false, A: Math.abs(areaA(g)), slope: true });
        if (pc.full) {
          R.full--;
          R.cut++;
        }
      }
      R.pieces = np;
    }
  }
  for (const pc of R.pieces) {
    const t = pc.tf;
    pc.loc = pc.pts.map(p => {
      const dx = p.x - t.x,
        dy = p.y - t.y;
      return [dx * t.c + dy * t.s - t.mx, -dx * t.s + dy * t.c - t.my];
    });
  }
  // numbering: rows along the layout, from the top left
  const key = p => {
    const cx = p.pts.reduce((a, q) => a + q.x, 0) / p.pts.length,
      cy = p.pts.reduce((a, q) => a + q.y, 0) / p.pts.length;
    return [-(-(cx - O.x) * sa + (cy - O.y) * ca), (cx - O.x) * ca + (cy - O.y) * sa];
  };
  R.pieces.sort((a, b) => {
    const A_ = key(a),
      B_ = key(b);
    return Math.round(A_[0] / 50) - Math.round(B_[0] / 50) || A_[1] - B_[1];
  });
  R.cutting = coverCutting(R, c);
  R.ang = ang;
  R.O = O;
  return R;
}
/** Cutting of the floor pieces by tile kinds (a pattern may have two: tile and insert). */
function coverCutting(R, c) {
  const groups = new Map();
  for (const pc of R.pieces) {
    if (!groups.has(pc.skey)) groups.set(pc.skey, []);
    groups.get(pc.skey).push(pc);
  }
  const out = [];
  for (const [k, ps] of groups) {
    const f = ps[0];
    const Rc = cutLayout(ps, {
      W: f.sw,
      H: f.shh,
      kerf: +c.kerf || 0,
      mode: c.reuse,
      shaped: !f.rect,
      siblings: true,
      tileA: Math.abs(areaA(f.src))
    });
    out.push({ k, src: f.src, W: f.sw, H: f.shh, ins: !!f.ins, lab: f.lab, col: f.col, ...Rc });
  }
  return out;
}
/** Convex regions of the zone between the slope lines (one point drain — triangles to the corners; a drain line — two sides). */
function slopeRegions(z) {
  let St;
  try {
    St = zoneSurf(z);
  } catch (err) {
    return null;
  }
  const poly = z.pts.map(p => [p.x, p.y]);
  if (areaA(poly) < 0) poly.reverse();
  if (St.mode === 'env' && St.envs && St.envs.length === 1) {
    const c = St.envs[0].c;
    const polys = [],
      lines = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      const t = [[c.x, c.y], a, b];
      if (areaA(t) <= 0) return null; // not star-shaped from the drain: no envelope cuts
      polys.push(t);
      // a vertex on a straight edge is not a valley of the envelope
      const pr = poly[(i - 1 + poly.length) % poly.length];
      const cr = (a[0] - pr[0]) * (b[1] - a[1]) - (a[1] - pr[1]) * (b[0] - a[0]);
      if (Math.abs(cr) > 1e-3 * Math.hypot(a[0] - pr[0], a[1] - pr[1]) * Math.hypot(b[0] - a[0], b[1] - a[1]))
        lines.push([P(c.x, c.y), P(a[0], a[1])]);
    }
    return { polys, lines, kind: 'env' };
  }
  if (St.mode === 'line' && St.line) {
    const L = St.line,
      dx = L.b.x - L.a.x,
      dy = L.b.y - L.a.y,
      l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l,
      ny = dx / l;
    const sd = p => (p[0] - L.a.x) * nx + (p[1] - L.a.y) * ny;
    const ds = poly.map(sd);
    if (Math.min(...ds) > -20 || Math.max(...ds) < 20) return null; // the drain at a wall: one plane, no crease
    const far = 1e6;
    const half = sg => {
      const o = [L.a.x - (dx / l) * far, L.a.y - (dy / l) * far],
        e = [L.a.x + (dx / l) * far, L.a.y + (dy / l) * far];
      const q = [o, e, [e[0] + nx * far * sg, e[1] + ny * far * sg], [o[0] + nx * far * sg, o[1] + ny * far * sg]];
      return areaA(q) < 0 ? q.reverse() : q;
    };
    // the crease runs across the whole zone: its length is the line clipped by the outline
    const ux = dx / l,
      uy = dy / l;
    let t0 = Infinity,
      t1 = -Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      const sa = sd(a),
        sb2 = sd(b);
      if (sa > 0 === sb2 > 0 && sa !== 0) continue;
      const k = Math.abs(sa - sb2) < 1e-9 ? 0 : sa / (sa - sb2);
      const X = a[0] + (b[0] - a[0]) * k,
        Y = a[1] + (b[1] - a[1]) * k;
      const tt = (X - L.a.x) * ux + (Y - L.a.y) * uy;
      t0 = Math.min(t0, tt);
      t1 = Math.max(t1, tt);
    }
    const seg =
      isFinite(t0) && t1 > t0 ? [P(L.a.x + ux * t0, L.a.y + uy * t0), P(L.a.x + ux * t1, L.a.y + uy * t1)] : [L.a, L.b];
    return { polys: [half(1), half(-1)], lines: [seg], kind: 'line' };
  }
  return null;
}
/** Summary: areas, waste, packs, glue / grout, plywood. */
export function coverStats(z) {
  const R = coverLayout(z),
    c = R.c,
    M = COVER_MAT[c.mat] || COVER_MAT.stone;
  const A = Math.abs(polyArea(z.pts)) / 1e6;
  const net = R.area / 1e6 || A;
  const wasteP = COVER_WASTE[c.pat] || 7;
  // tiles really needed (cutting of every piece) and what goes to waste
  const CU = R.cutting || [];
  const usedA = CU.reduce((a, g) => a + g.usedA, 0) / 1e6 || R.used / 1e6;
  const wasteA = CU.reduce((a, g) => a + g.wasteA, 0) / 1e6;
  const tiles = CU.reduce((a, g) => a + g.total, 0);
  let buy = Math.max(usedA, net * (1 + wasteP / 100));
  const { w, l } = coverSize(c);
  // carpet comes in a roll: whole strips of the roll width over the room, the cheaper of the two directions, plus
  // 100 mm to trim at each end — not the room area plus a percentage
  let roll = null;
  if (c.mat === 'carpet' && z.pts && z.pts.length > 2) {
    const xs = z.pts.map(p => p.x),
      ys = z.pts.map(p => p.y);
    const bx = Math.max(...xs) - Math.min(...xs),
      by = Math.max(...ys) - Math.min(...ys);
    const W = Math.min(w, l);
    const opt = [
      [Math.ceil(by / W), bx + 200],
      [Math.ceil(bx / W), by + 200]
    ].map(([n, L]) => ({ n, L, A: (n * W * L) / 1e6 }));
    roll = opt[0].A <= opt[1].A ? opt[0] : opt[1];
    roll.W = W;
    buy = roll.A;
  }
  const out = {
    A,
    net,
    buy,
    wasteP,
    full: R.full,
    cut: R.cut,
    // cut details as numbered on the scheme: a tile cut by a drain, a column or the slope lines gives several
    cutPieces: R.pieces.filter(p => !p.full).length,
    packs: M.pack ? Math.ceil(buy / M.pack) : 0,
    w,
    l,
    M,
    tiles,
    usedA,
    wasteA,
    wastePct: usedA > 0 ? wasteA / usedA : 0,
    slopeLen: (R.slope || []).reduce((a, L) => a + dist(L[0], L[1]), 0),
    roll,
    // the real margin over the net area: the cutting may need more than the nominal percent of the pattern
    realP: net > 0 ? Math.round((buy / net - 1) * 100) : wasteP
  };
  if (c.mat === 'carpet') {
    out.packs = 0;
    // carpet is laid loose with a tape on the perimeter or on its own glue — never on tile adhesive
    out.cglue = Math.round(net * 0.35 * 10) / 10;
    return out;
  }
  if (!M.wood && c.joint > 0) out.grout = Math.round(net * ((w + l) / (w * l)) * c.joint * M.th * 1.6 * 10) / 10;
  if (!M.wood) out.glue = Math.round(net * (Math.max(w, l) >= 600 ? 6.5 : 4.5) * 10) / 10;
  if (c.mat === 'parquet' || c.mat === 'eng') out.pglue = Math.round(net * 1.2 * 10) / 10;
  if (c.base === 'ply') {
    out.plySheets = Math.ceil((A * 1.08) / (1.525 * 1.525));
    out.plyQuarters = out.plySheets * 4;
    out.plyDowels = out.plyQuarters * 9;
    out.plyGlue = Math.round(A * 1.0 * 10) / 10;
  }
  return out;
}

/* ---------- plan and 3D ---------- */
const colVar = (hex, i, k = 0.07) => fcShade(hex, 1 + (((i * 2654435761) % 1000) / 1000 - 0.5) * 2 * k);
export function drawCover(z, ghost) {
  if (ghost) return;
  const R = coverLayout(z);
  if (!R.pieces.length) return;
  const c = R.c,
    M = COVER_MAT[c.mat] || COVER_MAT.stone;
  const { w } = coverSize(c);
  const px = w * view.k;
  ctx.save();
  // the zone and the door extensions
  ctx.beginPath();
  for (const q of [z.pts, ...R.trans.filter(t => t.depth > 0).map(t => t.rect)]) {
    q.forEach((p, i) => {
      const s = w2s(p);
      i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y);
    });
    ctx.closePath();
  }
  ctx.fillStyle = hexA(c.col, 0.16);
  ctx.fill();
  if (px > 2.5 && typeof Path2D !== 'undefined' && ctx.transform) {
    // all pieces as world-space paths built once per layout: one stroke and a few fills per frame instead of a path
    // per board (a herringbone room is thousands of boards)
    if (!R.p2d) {
      const all = new Path2D(),
        fills = new Map();
      const add2 = (path, pts) => {
        pts.forEach((p, k) => (k ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
        path.closePath();
      };
      let i = 0;
      for (const pc of R.pieces) {
        i++;
        add2(all, pc.pts);
        let fs = null;
        if (pc.col) fs = 'c' + pc.col;
        else if (pc.sh || c.pat === 'checker') fs = 'sh' + (pc.sh === 2 ? 2 : 1);
        else if (M.wood) fs = 'w' + (i % 8);
        if (fs) {
          if (!fills.has(fs)) fills.set(fs, new Path2D());
          add2(fills.get(fs), pc.pts);
        }
      }
      R.p2d = { all, fills };
    }
    const o = w2s(P(0, 0));
    ctx.save();
    ctx.transform(view.k, 0, 0, -view.k, o.x, o.y);
    for (const [k, path] of R.p2d.fills) {
      if (k[0] === 'w' && px <= 6) continue;
      ctx.fillStyle =
        k[0] === 'c'
          ? hexA(k.slice(1), 0.42)
          : k === 'sh2'
            ? hexA(fcShade(c.col, 0.55), 0.28)
            : k === 'sh1'
              ? hexA(c.col2, 0.28)
              : hexA(colVar(c.col, +k.slice(1) + 1, 0.12), 0.12);
      ctx.fill(path);
    }
    ctx.lineWidth = 0.6 / view.k;
    ctx.strokeStyle = hexA(M.wood ? '#6b4f33' : '#8b8f94', (px > 8 ? 0.55 : 0.32) * (CANV_LIGHT ? 0.55 : 1));
    ctx.stroke(R.p2d.all);
    ctx.restore();
  } else if (px > 2.5) {
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = hexA(M.wood ? '#6b4f33' : '#8b8f94', (px > 8 ? 0.55 : 0.32) * (CANV_LIGHT ? 0.55 : 1));
    let i = 0;
    for (const pc of R.pieces) {
      i++;
      ctx.beginPath();
      pc.pts.forEach((p, k) => {
        const s = w2s(p);
        k ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y);
      });
      ctx.closePath();
      if (pc.col) {
        ctx.fillStyle = hexA(pc.col, 0.42);
        ctx.fill();
      } else if (pc.sh || c.pat === 'checker') {
        ctx.fillStyle = hexA(pc.sh === 2 ? fcShade(c.col, 0.55) : c.col2, 0.28);
        ctx.fill();
      } else if (M.wood && px > 6) {
        ctx.fillStyle = hexA(colVar(c.col, i, 0.12), 0.12);
        ctx.fill();
      }
      ctx.stroke();
    }
  }
  // transitions: joint line with the profile name
  ctx.lineWidth = 2;
  for (const t of R.trans) {
    if (t.kind === 'none' && t.pos === 'none') continue;
    const a = w2s(t.line[0]),
      b = w2s(t.line[1]);
    ctx.strokeStyle = t.kind === 'none' ? 'rgba(160,160,160,.6)' : '#d9a441';
    ctx.setLineDash(t.kind === 'none' ? [3, 3] : []);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}
/** 3D pieces of the covering on the surface function f(x,y) (top of the finishing layer). */
export function coverMesh(z, mb, f) {
  const R = coverLayout(z);
  if (!R.pieces.length) return '';
  const c = R.c,
    M = COVER_MAT[c.mat] || COVER_MAT.stone;
  const jt = Math.max(M.wood ? 0.6 : +c.joint / 2, 0.4);
  const jcol = M.wood ? fcShade(c.col, 0.55) : '#bcbab4';
  // the grout / seams are the colour of the closed covering layer under the pieces (see floorBuild)
  mb.tag('Покрытие: ' + M.n);
  let i = 0;
  for (const pc of R.pieces) {
    i++;
    const n = pc.pts.length;
    const cx = pc.pts.reduce((s, p) => s + p.x, 0) / n,
      cy = pc.pts.reduce((s, p) => s + p.y, 0) / n;
    const q = pc.pts.map(p => {
      const dx = cx - p.x,
        dy = cy - p.y,
        d = Math.hypot(dx, dy) || 1;
      const k = Math.min(jt, d * 0.3) / d;
      return [p.x + dx * k, p.y + dy * k];
    });
    const col = pc.col
      ? colVar(pc.col, i % 6, 0.025)
      : pc.sh === 2
        ? fcShade(c.col, 0.55)
        : pc.sh === 1 && (c.pat === 'checker' || c.pat === 'rhomb' || pc.ins)
          ? c.col2
          : M.wood
            ? colVar(c.col, i % 12, 0.09)
            : colVar(c.col, i % 6, 0.025);
    const z0 = (x, y) => f(x, y);
    // the texture of the piece: planks — grain along the plank, a tile — its face; the frame of the tile gives the turn and the origin
    const tf = pc.tf || { x: 0, y: 0, c: 1, s: 0, mx: 0, my: 0 },
      tw = Math.atan2(tf.s, tf.c);
    const pic = !M.wood && c.pics.length ? c.pics[surfHash(pc.orig || String(i)) % c.pics.length] : '';
    mb.surf(
      surfDesc(M.wood ? 'wood' : 'tile', {
        fin: c.fin,
        rot: (tw * 180) / Math.PI,
        pic,
        sz: pic ? [pc.sw, pc.shh] : null
      })
    );
    const sh = M.wood ? (surfHash(pc.orig || String(i)) % 1000) * 1.7 : 0;
    mb.surfAt(tf.x + tf.mx * tf.c - tf.my * tf.s + sh * tf.c, tf.y + tf.mx * tf.s + tf.my * tf.c + sh * tf.s, 0);
    // a cut piece can be non-convex (an inner corner of the room): real triangulation, not a fan
    const tris =
      q.length === 3
        ? [[0, 1, 2]]
        : q.length === 4 && pc.full
          ? [
              [0, 1, 2],
              [0, 2, 3]
            ]
          : triPolyXY(q);
    for (const [ia, ib, id] of tris) {
      const a = q[ia],
        b = q[ib],
        d = q[id];
      mb.tri3(col, [a[0], a[1], z0(a[0], a[1])], [b[0], b[1], z0(b[0], b[1])], [d[0], d[1], z0(d[0], d[1])]);
    }
  }
  mb.surf(null);
  return jcol;
}

/* ---------- panel, spec, checks ---------- */
/** Rows of the constructor in the covering panel: the bands one by one, the corners, the field. */
function cstRows(K) {
  const r = [
    [
      'Бордюр: поясов',
      'cover.cst.n',
      's',
      [
        [0, 'без бордюра'],
        [1, '1'],
        [2, '2'],
        [3, '3']
      ]
    ]
  ];
  for (let i = 0; i < K.n; i++)
    r.push(
      [`Пояс ${i + 1}: ширина, мм`, `cover.cst.b${i}w`, 'n'],
      [`Пояс ${i + 1}: длина плитки, мм`, `cover.cst.b${i}l`, 'n'],
      [`Пояс ${i + 1}: цвет`, `cover.cst.b${i}c`, 'c']
    );
  if (K.n)
    r.push([
      'Углы бордюра',
      'cover.cst.corner',
      's',
      [
        ['square', 'угловой квадрат'],
        ['miter', 'запил 45°']
      ]
    ]);
  if (K.n && K.corner === 'square') r.push(['Цвет углов', 'cover.cst.cc', 'c']);
  r.push(['Поле: рисунок', 'cover.cst.fpat', 's', Object.entries(CST_FIELD)]);
  r.push(['Поле: формат, мм (ш×д)', 'cover.cst.fsize', 't']);
  if (K.fpat !== 'diag') r.push(['Поле под 45°', 'cover.cst.frot', 'b']);
  if (K.fpat === 'octa') r.push(['Вставка, мм', 'cover.cst.ins', 'n']);
  return r;
}
export function coverPanel(z) {
  const c = coverCfg(z);
  z.cover = { ...c, ...(z.cover || {}) };
  if (!COVER_MAT[z.cover.mat]) z.cover.mat = c.mat;
  const M = COVER_MAT[c.mat];
  const st = coverStats(z);
  const R = coverLayout(z);
  const rows = [
    ['Покрытие и раскладка', 'cover.on', 'b'],
    ['Материал', 'cover.mat', 's', Object.entries(COVER_MAT).map(([k, v]) => [k, v.n])],
    ['Формат, мм (ш×д)', 'cover.size', 's', [...new Set([...M.sizes, c.size])].map(s => [s, s.replace('x', '×')])],
    ['Свой формат', 'cover.size', 't'],
    ['Раскладка', 'cover.pat', 's', M.pats.filter((p, i, a) => a.indexOf(p) === i).map(p => [p, COVER_PAT[p]])],
    ...(c.pat === 'cst' ? cstRows(c.cst) : []),
    ['Направление, ° (auto — вдоль длинной стены)', 'cover.ang', 't'],
    [
      'Начало раскладки',
      'cover.org',
      's',
      [
        ['center', 'от центра помещения'],
        ['corner', 'от угла'],
        ['pt', 'от точки (указать на плане)']
      ]
    ],
    ...(c.org === 'pt'
      ? [
          [
            'В точке',
            'cover.anc',
            's',
            [
              ['joint', 'шов'],
              ['center', 'центр плитки'],
              ['corner', 'угол плитки']
            ]
          ]
        ]
      : []),
    [
      'Раскрой',
      'cover.reuse',
      's',
      [
        ['factory', 'только заводские кромки'],
        ['reuse', 'обрезки с обработкой торцов']
      ]
    ],
    ['Пропил, мм', 'cover.kerf', 'n', '0.5'],
    ['Подрезка под уклон к трапу', 'cover.slopeCut', 'b'],
    ['Сдвиг вдоль, мм', 'cover.ox', 'n'],
    ['Сдвиг поперёк, мм', 'cover.oy', 'n'],
    [M.wood ? 'Шов между планками, мм' : 'Межплиточный шов, мм', 'cover.joint', 'n', '0.5'],
    ['Компенсационный зазор у стен, мм', 'cover.gap', 'n'],
    ...(c.pat === 'deck'
      ? [
          ['Мин. смещение торцов, мм', 'cover.stag', 'n'],
          ['Вариант раскладки', 'cover.seed', 'n', '1']
        ]
      : []),
    ['Цвет', 'cover.col', 'c'],
    ['Поверхность', 'cover.fin', 's', Object.entries(FIN_MODES).map(([k, v]) => [k, v.n])],
    ...(['checker', 'rhomb', 'octa', 'hops', 'cst'].includes(c.pat)
      ? [['Второй цвет / вставка', 'cover.col2', 'c']]
      : []),
    ...(c.mat === 'parquet' || c.mat === 'eng'
      ? [
          [
            'Основание',
            'cover.base',
            's',
            [
              ['none', 'на стяжку (клей)'],
              ['ply', 'на фанеру ФСФ (квадраты 750×750)']
            ]
          ],
          ...(c.base === 'ply'
            ? [
                [
                  'Фанера, мм',
                  'cover.plyTh',
                  's',
                  [
                    [12, '12'],
                    [15, '15'],
                    [18, '18']
                  ]
                ]
              ]
            : [])
        ]
      : [])
  ];
  const info = `<dt></dt><dd class="hint">${R.tooMany ? 'Слишком мелкий формат для такой площади — раскладка не строится' : `Целых ${st.full}, подрезанных ${st.cut}${st.cutPieces !== st.cut ? ` (деталей на схеме ${st.cutPieces})` : ''}; укладка ${fmtNum(st.net, 2)} м², плиток по раскрою ${st.tiles} шт, в выброс ${fmtNum(st.wasteA, 2)} м² (${fmtNum(st.wastePct * 100, 1)} %)${st.slopeLen ? `, подрезка под уклон ${fmtNum(st.slopeLen / 1000, 2)} м` : ''}; закупка ≈ ${fmtNum(st.buy, 2)} м² (запас ${st.wasteP} %)${st.packs ? `, ≈ ${st.packs} уп.` : ''}${st.grout ? `; затирка ≈ ${st.grout} кг` : ''}${st.glue ? `; клей ≈ ${st.glue} кг` : ''}${st.pglue ? `; клей для паркета ≈ ${st.pglue} кг` : ''}${st.plySheets ? `; фанера ${st.plySheets} л. 1525×1525 (${st.plyQuarters} ${plural(st.plyQuarters, 'квадрат', 'квадрата', 'квадратов')}), дюбели ≈ ${st.plyDowels}` : ''}`}</dd>`;
  const T = R.trans;
  const tr = T.length
    ? T.map(
        t =>
          `<dt>${t.o.type === 'door' ? 'Дверь' : 'Проём'} №${t.o.id} · ${Math.round(t.o.w)}</dt><dd><select data-x="cover.trans.${t.o.id}.pos">${Object.entries(
            TRANS_POS
          )
            .map(([k, v]) => `<option value="${k}" ${k === t.pos ? 'selected' : ''}>${esc(v)}</option>`)
            .join('')}</select><select data-x="cover.trans.${t.o.id}.kind">${Object.entries(TRANS_K)
            .map(([k, v]) => `<option value="${k}" ${k === t.kind ? 'selected' : ''}>${esc(v)}</option>`)
            .join('')}</select></dd>`
      ).join('')
    : cR('Проёмы рядом', 'нет');
  const btns = `<dt></dt><dd><div class="btnrow"><button class="btn" data-lay="view:floor:${esc(z.id)}" title="Контур, схема с размерами и раскрой каждой плитки: откуда взята деталь и что уходит в выброс">Раскладка детально</button><button class="btn" data-lay="org:floor:${esc(z.id)}" title="Указать точку начала раскладки на плане (с привязками)">Начало…</button>${M.wood ? '' : `<button class="btn" data-lay="pic:floor:${esc(z.id)}:0" title="Картинка лица плитки (PNG, JPEG, WebP); размер плитки — формат выше; несколько картинок дают разброс рисунка">Своя текстура…</button>${c.pics.length ? `<button class="btn" data-lay="pic:floor:${esc(z.id)}:0c" title="Вернуть процедурную текстуру">× ${c.pics.length} карт.</button>` : ''}`}</div></dd>`;
  return [
    [
      'Покрытие и раскладка',
      c.on ? `${COVER_PAT[c.pat]} · ${c.size.replace('x', '×')}` : 'выкл',
      xRows(z, rows) + info + btns
    ],
    ['Стыки в проёмах', `${T.length}`, tr]
  ];
}
export function coverSpec(z, put) {
  const c = coverCfg(z);
  if (!c.on) return;
  const st = coverStats(z),
    M = st.M,
    S_ = 'Полы: покрытия и раскладка';
  const P_ = (k, name, q, u) => {
    if (!q) return;
    put(S_, k, { name, u }, r => {
      r.q = Math.round((r.q + q) * 100) / 100;
      r.ids.push(z.id);
    });
  };
  if (st.wasteA > 0.005)
    P_(
      'cvw' + c.mat + c.size,
      `${M.n} ${c.size.replace('x', '×')}: в т. ч. уходит в выброс при раскрое (уже в закупке)`,
      st.wasteA,
      'м²'
    );
  if (st.slopeLen > 0) P_('cvsl', 'Подрезка плитки под уклон к трапу (конверт), м', st.slopeLen / 1000, 'м');
  // the constructor: every kind of tile is its own row — border tiles, corner tiles, field, inserts — in pieces
  if (c.pat === 'cst') {
    const R = coverLayout(z);
    for (const g of R.cutting || []) {
      const W = Math.round(g.W),
        H = Math.round(g.H);
      put(
        S_,
        'cst' + c.mat + W + 'x' + H + (g.col || ''),
        {
          name: `${M.n} ${Math.max(W, H)}×${Math.min(W, H)} мм — ${g.lab || 'плитка'}, цвет ${g.col || c.col}`,
          u: 'шт'
        },
        r => {
          r.q += g.total;
          r.ids.push(z.id);
        }
      );
    }
    P_('cvcst' + c.mat, `${M.n}: конструктор, всего с раскроем (бордюр + поле)`, st.usedA, 'м²');
  } else
    P_(
      'cv' + c.mat + c.size + c.pat,
      st.roll
        ? `${M.n}, рулон ${Math.round(st.roll.W)} мм: ${st.roll.n} ${plural(st.roll.n, 'полоса', 'полосы', 'полос')} по ${Math.round(st.roll.L)} мм`
        : `${M.n} ${c.size.replace('x', '×')} мм, ${COVER_PAT[c.pat].toLowerCase()} (с запасом ${st.realP} %)`,
      st.buy,
      'м²'
    );
  // packs are counted over the whole purchase of the material, not rounded up room by room
  if (st.packs && M.pack)
    put(
      S_,
      'cvp' + c.mat + c.size,
      { name: `${M.n} ${c.size.replace('x', '×')}: упаковок по ≈ ${M.pack} м²`, u: 'уп' },
      r => {
        r.buy = (r.buy || 0) + st.buy;
        r.q = Math.ceil(r.buy / M.pack - 1e-9);
        r.ids.push(z.id);
      }
    );
  if (st.cglue) P_('cvcg', 'Клей / скотч для ковролина', st.cglue, 'кг');
  if (st.grout) P_('cvg', 'Затирка цементная / эпоксидная', st.grout, 'кг');
  if (st.glue) P_('cvgl', 'Клей плиточный (С2)', st.glue, 'кг');
  if (st.pglue) P_('cvpg', 'Клей паркетный (двухкомпонентный / МС-полимер)', st.pglue, 'кг');
  if (st.plySheets) {
    P_(
      'ply' + c.plyTh,
      `Фанера ФСФ ${c.plyTh} мм 1525×1525 (режется на 4 квадрата, шов 3–5 мм, от стен 10–15 мм)`,
      st.plySheets,
      'л'
    );
    P_('plyd', 'Дюбель-гвоздь 6×40 для фанеры (9 шт на квадрат)', st.plyDowels, 'шт');
    P_('plyg', 'Клей для фанеры (полиуретановый)', st.plyGlue, 'кг');
  }
  const per = plen([...z.pts, z.pts[0]]) / 1000;
  if (c.gap > 0)
    P_('cvwedge', 'Клинья / прокладки для компенсационного зазора (по периметру, шаг 500)', Math.ceil(per * 2), 'шт');
  for (const t of coverLayout(z).trans)
    if (t.kind !== 'none') P_('tr' + t.kind, `${TRANS_K[t.kind]}, м`, t.len / 1000, 'м');
}
export function coverChecks(z) {
  const c = coverCfg(z);
  if (!c.on) return [];
  const out = [];
  const M = COVER_MAT[c.mat] || {};
  const R = coverLayout(z);
  if (R.tooMany) out.push(['warn', 'Покрытие: формат слишком мелкий для площади — раскладка не построена.']);
  if (c.slopeCut) {
    try {
      const St = zoneSurf(z);
      if (St.mode === 'env' && St.envs && St.envs.length > 1)
        out.push([
          'warn',
          'Покрытие: несколько точечных трапов — подрезка плитки под уклон не считается, разметьте линии вручную.'
        ]);
      else if (St.mode === 'env' && !(R.slope || []).length)
        out.push([
          'warn',
          'Покрытие: форма помещения не позволяет построить конверт от трапа — подрезка под уклон не посчитана.'
        ]);
    } catch (err) {}
  }
  if (M.wood && c.gap < 8 && c.mat !== 'vinyl')
    out.push(['warn', `Покрытие: компенсационный зазор ${c.gap} мм — для дерева и ламината нужно 8–15 мм.`]);
  const edgeMax = p => Math.max(...p.pts.map((q, i) => dist(q, p.pts[(i + 1) % p.pts.length])));
  const minCut = ['grid', 'checker', 'half', 'third'].includes(c.pat)
    ? Math.min(...R.pieces.filter(p => !p.full && !p.ins).map(p => p.A / Math.max(1, edgeMax(p))), Infinity)
    : Infinity;
  if (isFinite(minCut) && minCut < (M.wood ? 40 : 60))
    out.push([
      'info',
      `Покрытие: у стены остаются узкие подрезки ≈ ${Math.round(minCut)} мм — сдвиньте раскладку (сдвиг поперёк).`
    ]);
  const { w, l } = coverSize(c);
  if ((c.pat === 'herring' || c.pat === 'herring2') && Math.abs(l / w - Math.round(l / w)) > 0.02)
    out.push(['info', 'Ёлка: длина планки не кратна ширине — торцы будут смещены, обычно берут длину = n × ширина.']);
  const span = Math.max(...z.pts.flatMap(a => z.pts.map(b => dist(a, b))));
  if ((c.mat === 'lam' || c.mat === 'vinyl') && span > 10000 && c.mat !== 'vinyl')
    out.push(['warn', 'Плавающий пол длиннее 10 м — нужен компенсационный шов (Т-профиль).']);
  for (const t of R.trans)
    if (t.pos !== 'none' && t.kind === 'none' && (M.wood || c.mat === 'lam'))
      out.push(['info', `Проём №${t.o.id}: стык дерева с другим покрытием без профиля — нужна пробка или Т-профиль.`]);
  return out;
}

// the joints between the parts of a floor zone (the floor constructor) take the names of the profiles from TRANS_K and read the layout of the covering from here
fpJointNames(TRANS_K);
uiHooks.floorCover = { COVER_PAT, coverLayout };
