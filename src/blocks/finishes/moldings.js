/**
 * blocks/finishes/moldings
 *
 * Wall moldings: a profile is swept along a geometry drawn on the face of a wall. The geometry is a layout —
 * frames (with sharp, rounded, inset or arched corners), a horizontal rail, or the classic scheme «frames below,
 * a rail, frames above» — over a part of the wall; frames that would cross a window or a door are left out.
 * The section is any profile of the «trim» kind (the catalogue below or one drawn in «Сечения (DXF)»).
 * Specification: metres by profile with waste, bars, mitre cuts, frames, glue.
 */
import { migrate } from '../../app/migrate.js';
import { S, documentState, ensureLayer, view } from '../../core/document.js';
import { TFONT, ctx } from '../../core/env.js';
import { P, add, ang, dot, fmt, fmtNum, mul, plural, sub } from '../../core/geom.js';
import { addEnt } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { prism3 } from '../../core/solids.js';
import { XT } from '../../core/xt.js';
import { byId, defaultProfiles, getProf, profOpts, wallInfo } from '../building/index.js';
import { defineTools } from '../commands/index.js';
import { nearestWallFace } from '../electrical/index.js';
import { esc, log, xGroups } from '../uikit/index.js';
import { captionBoxRot, pathPoly, w2s } from '../view2d/index.js';
import { meshGroup, sweepProfile } from '../view3d/index.js';
import { evrFind, evrThumb } from './evroplast.js';
import { facePath, faceSamples, finAt } from './finish-path.js';
import { openMoldingEditor } from './molding-editor.js';

/** Molding sections added to the project's profiles when missing (X — off the wall, Y — across). */
const ML_PROFILES = [
  {
    id: 'ml_20',
    kind: 'trim',
    name: 'Молдинг полиуретановый 20×10',
    color: '#f2f0ea',
    pts: [
      [0, 0],
      [4, 0],
      [7, 3],
      [10, 8],
      [10, 12],
      [7, 17],
      [4, 20],
      [0, 20]
    ],
    an: { W: [0, 0] }
  },
  {
    id: 'ml_40',
    kind: 'trim',
    name: 'Молдинг классический 40×16',
    color: '#f2f0ea',
    pts: [
      [0, 0],
      [6, 0],
      [8, 4],
      [14, 8],
      [16, 14],
      [14, 22],
      [10, 26],
      [10, 30],
      [7, 36],
      [3, 40],
      [0, 40]
    ],
    an: { W: [0, 0] }
  },
  {
    id: 'ml_60',
    kind: 'trim',
    name: 'Молдинг широкий 60×22',
    color: '#f2f0ea',
    pts: [
      [0, 0],
      [5, 0],
      [9, 6],
      [16, 10],
      [22, 18],
      [22, 30],
      [18, 38],
      [14, 44],
      [14, 50],
      [8, 56],
      [4, 60],
      [0, 60]
    ],
    an: { W: [0, 0] }
  },
  {
    id: 'ml_rail',
    kind: 'trim',
    name: 'Стеновой бордюр (поясок) 70×25',
    color: '#f2f0ea',
    pts: [
      [0, 0],
      [8, 0],
      [14, 6],
      [25, 14],
      [25, 30],
      [18, 40],
      [18, 52],
      [12, 62],
      [6, 70],
      [0, 70]
    ],
    an: { W: [0, 0] }
  }
];
function mlEnsureProfiles() {
  if (!S.profiles) return;
  for (const p of ML_PROFILES) if (!S.profiles.some(q => q.id === p.id)) S.profiles.push(JSON.parse(JSON.stringify(p)));
}
/** The gallery of the Evroplast molding sections in the panel: a search field by article and a miniature button for each section (picked one is marked). */
function mlGallery(e) {
  const L = evrFind('').filter(p => p.zone === 'wall');
  if (!L.length) return '';
  return (
    `<input type="search" data-mlfind class="sfind" placeholder="Молдинги Европласт: поиск по артикулу…" aria-label="Молдинги Европласт: поиск по артикулу">` +
    `<div data-mlgal class="mlgal">` +
    L.map(
      p =>
        `<button type="button" class="btn mlpick${p.id === e.prof ? ' on' : ''}" data-mlpick="${esc(p.id)}" data-q="${esc((p.art + ' ' + p.name).toLowerCase())}" title="${esc(p.name + ' · ' + p.h + ' × ' + p.d + ' мм')}">` +
        evrThumb(p, 68, 44) +
        `<span class="mlart">${esc(p.art.replace(/^1\.51\./, ''))}</span></button>`
    ).join('') +
    `</div>`
  );
}
export const mlProf = id => {
  mlEnsureProfiles();
  return getProf(id, 'trim') || ML_PROFILES[1];
};

var ML_MODE = {
  frames: 'Рамки',
  rail: 'Горизонтальный молдинг (поясок)',
  two: 'Рамки снизу, поясок, рамки сверху',
  custom: 'Своя раскладка (редактор)'
};
export var ML_CORNER = {
  miter: 'Прямые углы (запил 45°)',
  round: 'Скруглённые углы',
  inset: 'Фигурные (вогнутые) углы',
  arch: 'Арочный верх',
  elem: 'Угловые элементы (без запила)'
};
/** Corner elements of a frame (the moulding stops at them, no mitre cut). */
export var ML_CE = { square: 'квадрат с розеткой', rosette: 'розетка', leaf: 'уголок с листом' };
/** Stucco decor on the wall face. */
export var ML_DECOR = {
  rosette: 'Розетка круглая',
  oval: 'Медальон овальный',
  ring: 'Кольцо (венок)',
  shield: 'Картуш',
  leaf: 'Лист аканта',
  console: 'Консоль (кронштейн)',
  corner: 'Угловой элемент'
};
/** Default sizes of a decor element (w × h, mm). */
export const ML_DECOR_SZ = {
  rosette: [200, 200],
  oval: [300, 200],
  ring: [260, 260],
  shield: [240, 320],
  leaf: [160, 300],
  console: [120, 220],
  corner: [120, 120]
};
/** Points of an arc through a, m, b (face or wall coordinates); a straight line when they are in line. */
export function mlArc3(a, m, b, n = 24) {
  const ax = a[0],
    ay = a[1],
    bx = m[0],
    by = m[1],
    cx = b[0],
    cy = b[1];
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-6) return [a.slice(), b.slice()];
  const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
  const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
  const r = Math.hypot(ax - ux, ay - uy);
  const t0 = Math.atan2(ay - uy, ax - ux),
    tm = Math.atan2(by - uy, bx - ux),
    t1 = Math.atan2(cy - uy, cx - ux);
  const norm = t => ((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  // go from t0 to t1 through tm
  let sw = norm(t1 - t0);
  if (norm(tm - t0) > sw) sw -= 2 * Math.PI;
  const k = Math.max(4, Math.min(64, Math.ceil((Math.abs(sw) * r) / 40)));
  return Array.from({ length: k + 1 }, (_, i) => {
    const t = t0 + (sw * i) / k;
    return [ux + Math.cos(t) * r, uy + Math.sin(t) * r];
  });
}
/** A smooth curve through the points (Catmull–Rom), sampled. */
export function mlSpline(pts, k = 10) {
  if (pts.length < 3) return pts.map(p => p.slice());
  const out = [pts[0].slice()];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 1)],
      p1 = pts[i],
      p2 = pts[i + 1],
      p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 1; j <= k; j++) {
      const t = j / k,
        t2 = t * t,
        t3 = t2 * t;
      const f = (a, b, c, d) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}
const mlPathLen = path => {
  let L = 0;
  for (let k = 1; k < path.length; k++) L += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]);
  return L;
};
/** A frame with corner elements: four straight pieces between the corners and the corner elements themselves. */
function mlFrameElems(out, s0, z0, s1, z1, ce, cs, pw) {
  const g = cs / 2 + 2;
  const sides = [
    [
      [s0 + g, z0],
      [s1 - g, z0]
    ],
    [
      [s1, z0 + g],
      [s1, z1 - g]
    ],
    [
      [s1 - g, z1],
      [s0 + g, z1]
    ],
    [
      [s0, z1 - g],
      [s0, z0 + g]
    ]
  ];
  for (const p of sides)
    if (mlPathLen(p) > 20)
      out.push({ path: p, closed: false, len: mlPathLen(p), corners: 0, frame: true, piece: true });
  for (const [x, z] of [
    [s0, z0],
    [s1, z0],
    [s1, z1],
    [s0, z1]
  ])
    out.push({ decor: true, t: 'ce_' + (ce || 'square'), s: x, z, w: cs, h: cs, len: 0, path: [[x, z]] });
  // the frame as a whole (for the editor; not drawn)
  out.push({ hidden: true, box: [s0, z0, s1, z1], ce, cs, len: 0, path: [] });
}
/** Number of frames of a layout (a frame with corner elements is four pieces). */
export const mlFrames = L => L.filter(x => x.frame && !x.piece).length + L.filter(x => x.hidden && x.box).length;

/** Wall, its frame and the face side of a molding. */
function mlWall(e) {
  const w = byId(e.host);
  if (!w || w.type !== 'wall') return null;
  const wi = wallInfo(w);
  const n = mul(wi.n, e.side || 1);
  const o = add(w.a, mul(wi.n, ((e.side || 1) * w.th) / 2));
  return { w, wi, n, o, side: e.side || 1 };
}
/** The face of the wall side the moldings are on (curved walls, roundings at the ends), kept per document version. */
const MLF = new WeakMap();
function mlFace(M) {
  const k = documentState.docVer + '|' + M.side;
  const m = MLF.get(M.w);
  if (m && m.k === k) return m.F;
  const F = facePath(M.w, M.side, { ends: true });
  MLF.set(M.w, { k, F });
  return F;
}
/** World point of (s along the face, d off the finished face, z): moldings sit on the finish (panels, tiles). */
function mlAt(M, s, d, z) {
  const F = mlFace(M);
  return F.at(s, d + finAt(M.w, M.side, s, z));
}
/** A path (s, z) split so that it follows the bends of the face (curved wall, roundings). */
function mlDens(M, path) {
  const F = mlFace(M);
  const out = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const [s0, z0] = path[i - 1],
      [s1, z1] = path[i];
    const lo = Math.min(s0, s1),
      hi = Math.max(s0, s1);
    if (hi - lo < 1 || !F.bentAt(lo, hi)) {
      out.push(path[i]);
      continue;
    }
    let ss = faceSamples(F, lo, hi);
    if (s1 < s0) ss = ss.reverse();
    for (let k = 1; k < ss.length; k++) {
      const t = (ss[k] - s0) / (s1 - s0);
      out.push([ss[k], z0 + (z1 - z0) * t]);
    }
  }
  return out;
}
/** An arc of points (s, z) around (cs, cz) from a0 to a1 (radians). */
function mlArc(cs, cz, r, a0, a1, k = 10) {
  const out = [];
  for (let i = 0; i <= k; i++) {
    const t = a0 + ((a1 - a0) * i) / k;
    out.push([cs + Math.cos(t) * r, cz + Math.sin(t) * r]);
  }
  return out;
}
/** A closed frame path (s, z), starting in the middle of the bottom edge (the seam on a straight piece). */
export function mlFramePath(s0, z0, s1, z1, corner, R) {
  const r = Math.max(0, Math.min(R || 0, (s1 - s0) / 2 - 1, (z1 - z0) / 2 - 1));
  const H = Math.PI / 2;
  const sm = (s0 + s1) / 2;
  const P_ = [[sm, z0]];
  if (corner === 'arch') {
    const ra = (s1 - s0) / 2;
    const zt = Math.max(z0 + 50, z1 - ra);
    P_.push([s1, z0], [s1, zt], ...mlArc(sm, zt, ra, 0, Math.PI, 16).slice(1, -1), [s0, zt], [s0, z0]);
  } else if (corner === 'round' && r > 2) {
    P_.push(
      ...mlArc(s1 - r, z0 + r, r, -H, 0),
      ...mlArc(s1 - r, z1 - r, r, 0, H),
      ...mlArc(s0 + r, z1 - r, r, H, 2 * H),
      ...mlArc(s0 + r, z0 + r, r, 2 * H, 3 * H)
    );
  } else if (corner === 'inset' && r > 2) {
    // concave quarter circles centred in the corners
    P_.push(
      [s1 - r, z0],
      ...mlArc(s1, z0, r, Math.PI, H, 8).slice(1, -1),
      [s1, z0 + r],
      [s1, z1 - r],
      ...mlArc(s1, z1, r, -H, -Math.PI, 8).slice(1, -1),
      [s1 - r, z1],
      [s0 + r, z1],
      ...mlArc(s0, z1, r, 0, -H, 8).slice(1, -1),
      [s0, z1 - r],
      [s0, z0 + r],
      ...mlArc(s0, z0, r, H, 0, 8).slice(1, -1),
      [s0 + r, z0]
    );
  } else P_.push([s1, z0], [s1, z1], [s0, z1], [s0, z0]);
  P_.push([sm, z0]);
  return P_;
}
/** The layout: [{path:[[s,z]…], closed, len, corners}], skipping frames over openings. */
export function mlLayout(e) {
  const M = mlWall(e);
  if (!M) return [];
  const pr = mlProf(e.prof);
  const pw = Math.max(...pr.pts.map(p => p[1])); // profile width across the path
  const s0 = Math.max(0, +e.s0 || 0),
    s1 = Math.min(M.wi.L, +e.s1 || M.wi.L);
  const out = [];
  const ops = M.wi.ops.map(o => ({
    s0: o.s0 - 40,
    s1: o.s1 + 40,
    z0: (o.o.type === 'door' ? 0 : o.o.sill || 0) - 40,
    z1: (o.o.type === 'door' ? 0 : o.o.sill || 0) + (o.o.h || 2100) + 40
  }));
  const hitsOp = (a0, b0, a1, b1) => ops.some(o => a0 < o.s1 && a1 > o.s0 && b0 < o.z1 && b1 > o.z0);
  const frames = (zA, zB) => {
    const n = Math.max(1, e.n | 0 || Math.round((s1 - s0) / 800));
    const m = +e.margin || 100,
      g = +e.gapF || 100;
    const W = (s1 - s0 - 2 * m - (n - 1) * g) / n;
    if (W < 80 || zB - zA < 80) return;
    for (let i = 0; i < n; i++) {
      const a = s0 + m + i * (W + g);
      if (hitsOp(a, zA, a + W, zB)) continue;
      if (e.corner === 'elem') {
        mlFrameElems(out, a, zA, a + W, zB, e.ce, +e.cs || 80, pw);
        continue;
      }
      const path = mlFramePath(a, zA, a + W, zB, e.corner, +e.R || 60);
      let len = 0;
      for (let k = 1; k < path.length; k++) len += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]);
      out.push({
        path,
        closed: true,
        len,
        corners: e.corner === 'miter' ? 4 : e.corner === 'arch' ? 2 : 0,
        frame: true
      });
    }
  };
  const rail = z => {
    // a rail is cut at the openings
    let segs = [[s0, s1]];
    for (const o of ops)
      if (z > o.z0 && z < o.z1)
        segs = segs.flatMap(([a, b]) =>
          o.s1 <= a || o.s0 >= b
            ? [[a, b]]
            : [
                [a, o.s0],
                [o.s1, b]
              ].filter(([x, y]) => y - x > 60)
        );
    for (const [a, b] of segs)
      out.push({
        path: [
          [a, z],
          [b, z]
        ],
        closed: false,
        len: b - a,
        corners: 0,
        rail: true
      });
  };
  if (e.mode === 'custom') {
    for (const it of e.items || []) {
      if (it.k === 'f' && it.c === 'elem') {
        if (!(it.s1 - it.s0 > 20 && it.z1 - it.z0 > 20)) continue;
        mlFrameElems(out, it.s0, it.z0, it.s1, it.z1, it.ce, +it.cs || 80, pw);
        continue;
      }
      if (it.k === 'a' || it.k === 's') {
        const path = it.k === 'a' ? mlArc3(it.a, it.m, it.b) : mlSpline(it.pts || []);
        const len = mlPathLen(path);
        if (len > 10) out.push({ path, closed: false, len, corners: 0, rail: true, curve: true });
        continue;
      }
      if (it.k === 'o') {
        out.push({
          decor: true,
          t: it.t || 'rosette',
          s: it.s,
          z: it.z,
          w: +it.w || 200,
          h: +it.h || 200,
          len: 0,
          path: [[it.s, it.z]]
        });
        continue;
      }
      if (it.k === 'd') continue;
      if (it.k === 'f') {
        if (!(it.s1 - it.s0 > 20 && it.z1 - it.z0 > 20)) continue;
        const path = mlFramePath(it.s0, it.z0, it.s1, it.z1, it.c || 'miter', it.R ?? 60);
        let len = 0;
        for (let k = 1; k < path.length; k++)
          len += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]);
        out.push({ path, closed: true, len, corners: it.c === 'miter' ? 4 : it.c === 'arch' ? 2 : 0, frame: true });
      } else if (it.k === 'l') {
        const len = Math.hypot(it.b[0] - it.a[0], it.b[1] - it.a[1]);
        if (len > 10) out.push({ path: [it.a.slice(), it.b.slice()], closed: false, len, corners: 0, rail: true });
      }
    }
    return out;
  }
  const z0 = +e.z0 || 150,
    z1 = +e.z1 || S.ceil - 150,
    zr = +e.railZ || 900;
  const vg = +e.gapV || 100;
  if (e.mode === 'rail') rail(zr);
  else if (e.mode === 'two') {
    frames(z0, zr - pw / 2 - vg);
    rail(zr);
    frames(zr + pw / 2 + vg, z1);
  } else frames(z0, z1);
  // a rail (belt) reaching a wall end goes on around the rounding / to the true end of the face at the corner
  if (e.wrap !== false) {
    const F = mlFace(M);
    for (const it of out) {
      if (!it.rail || it.curve || it.path.length !== 2) continue;
      const [p0, p1] = it.path;
      if (Math.min(p0[0], p1[0]) <= 1 && s0 <= 1) (p0[0] <= p1[0] ? p0 : p1)[0] = F.s0;
      if (Math.max(p0[0], p1[0]) >= M.wi.L - 1 && s1 >= M.wi.L - 1) (p0[0] >= p1[0] ? p0 : p1)[0] = F.s1;
      it.len = Math.abs(p1[0] - p0[0]);
    }
  }
  return out;
}

/** A stucco element as a low relief: discs, ellipses, plates (mb in the face frame: x along, y up, z off). */
function mlDecorMesh(mb, it, col, dk) {
  const { s, z, w, h } = it;
  const t = it.t.replace(/^ce_/, 'ce');
  const ell = (rx, ry, z0, z1, n = 28) => {
    const q = Array.from({ length: n }, (_, i) => [
      s + Math.cos((i / n) * 2 * Math.PI) * rx,
      z + Math.sin((i / n) * 2 * Math.PI) * ry,
      z0
    ]);
    prism3(mb, q, [0, 0, z1 - z0], col);
  };
  const box = (x0, y0, x1, y1, z0, z1) => mb.box(x0, y0, z0, x1, y1, z1, col);
  mb.tag(t.startsWith('ce') ? 'Угловой элемент рамки' : 'Лепной декор: ' + (ML_DECOR[it.t] || ''));
  mb.smooth(true);
  if (t === 'rosette' || t === 'cerosette') {
    const r = w / 2;
    ell(r, r, 0, dk * 0.5);
    ell(r * 0.78, r * 0.78, dk * 0.5, dk * 0.9);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI;
      const q = Array.from({ length: 12 }, (_, j) => [
        s + Math.cos(a) * r * 0.55 + Math.cos((j / 12) * 2 * Math.PI) * r * 0.16,
        z + Math.sin(a) * r * 0.55 + Math.sin((j / 12) * 2 * Math.PI) * r * 0.16,
        dk * 0.9
      ]);
      prism3(mb, q, [0, 0, dk * 0.35], col);
    }
    ell(r * 0.25, r * 0.25, dk * 0.9, dk * 1.5);
  } else if (t === 'oval' || t === 'shield') {
    ell(w / 2, h / 2, 0, dk * 0.5);
    ell(w * 0.42, h * 0.42, dk * 0.5, dk * 0.8);
    ell(w * 0.3, h * 0.3, dk * 0.8, dk * 1.1);
    if (t === 'shield') {
      box(s - w * 0.5, z + h * 0.36, s + w * 0.5, z + h * 0.5, 0, dk);
      box(s - w * 0.5, z - h * 0.5, s + w * 0.5, z - h * 0.38, 0, dk);
    }
  } else if (t === 'ring') {
    const n = 24,
      r0 = w / 2,
      r1 = w * 0.36;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * 2 * Math.PI,
        a1 = ((i + 1) / n) * 2 * Math.PI;
      prism3(
        mb,
        [
          [s + Math.cos(a0) * r1, z + Math.sin(a0) * r1, 0],
          [s + Math.cos(a0) * r0, z + Math.sin(a0) * r0, 0],
          [s + Math.cos(a1) * r0, z + Math.sin(a1) * r0, 0],
          [s + Math.cos(a1) * r1, z + Math.sin(a1) * r1, 0]
        ],
        [0, 0, dk * (i % 2 ? 0.8 : 1.1)],
        col
      );
    }
  } else if (t === 'leaf') {
    prism3(
      mb,
      [
        [s, z - h / 2, 0],
        [s + w / 2, z - h * 0.1, 0],
        [s + w * 0.2, z + h / 2, 0],
        [s - w * 0.2, z + h / 2, 0],
        [s - w / 2, z - h * 0.1, 0]
      ],
      [0, 0, dk * 0.7],
      col
    );
    box(s - 6, z - h / 2, s + 6, z + h * 0.45, dk * 0.7, dk * 1.1);
  } else if (t === 'console') {
    box(s - w / 2, z + h / 2 - 30, s + w / 2, z + h / 2, 0, w * 0.9);
    box(s - w * 0.4, z - h / 2, s + w * 0.4, z + h / 2 - 30, 0, w * 0.45);
    ell(w * 0.32, w * 0.32, w * 0.45, w * 0.6);
  } else {
    // corner elements: a square plate (with a boss), or a leaf corner
    box(s - w / 2, z - h / 2, s + w / 2, z + h / 2, 0, dk);
    if (t === 'celeaf')
      prism3(
        mb,
        [
          [s - w * 0.3, z - h * 0.3, dk],
          [s + w * 0.35, z - h * 0.1, dk],
          [s - w * 0.1, z + h * 0.35, dk]
        ],
        [0, 0, dk * 0.5],
        col
      );
    else ell(w * 0.3, h * 0.3, dk, dk * 1.45, 20);
  }
  mb.smooth(false);
}
/**
 * The caption of a moulding on the plan (text, screen point, angle, font), or null when it is too short on the screen: the draw and
 * the hook labelBox take it from here.
 * @param {object} e molding
 * @param {object} M the wall frame (mlWall)
 * @param {{name:string}} pr the profile
 * @param {number} dep depth of the profile
 * @param {number} s0 start along the wall
 * @param {number} s1 end along the wall
 * @returns {{t:string,s:{x:number,y:number},an:number,font:string}|null}
 */
function mlCaption(e, M, pr, dep, s0, s1) {
  if (!(view.k * (s1 - s0) > 100)) return null;
  let an = -ang(M.wi.u);
  if (an > Math.PI / 2) an -= Math.PI;
  if (an < -Math.PI / 2) an += Math.PI;
  const L = mlLayout(e);
  return {
    t: `Молдинги: ${mlFrames(L)} ${plural(mlFrames(L), 'рамка', 'рамки', 'рамок')}${L.some(x => x.rail) ? (e.mode === 'custom' ? ` + ${L.filter(x => x.rail).length} лин.` : ' + поясок') : ''} · ${pr.name}`,
    s: w2s(mlAt(M, (s0 + s1) / 2, Math.max(40, dep + 40), 1000)),
    an,
    font: `10px ${TFONT}`
  };
}
XT.molding = {
  layer: 'Отделка',
  prims: e => {
    const M = mlWall(e);
    if (!M) return [];
    const at = s => add(M.o, mul(M.wi.u, s));
    return [{ t: 's', a: at(+e.s0 || 0), b: at(+e.s1 || M.wi.L) }];
  },
  dist: (e, p) => {
    const M = mlWall(e);
    if (!M) return null;
    const s = dot(sub(p, M.o), M.wi.u),
      d = Math.abs(dot(sub(p, M.o), M.n));
    return s >= (+e.s0 || 0) - 20 && s <= (+e.s1 || M.wi.L) + 20 && d < 60 ? d : null;
  },
  keys: e => [],
  sample: e => {
    const M = mlWall(e);
    if (!M) return [];
    return [add(M.o, mul(M.wi.u, +e.s0 || 0)), add(M.o, mul(M.wi.u, +e.s1 || M.wi.L))];
  },
  map: () => {},
  /** the screen box of the caption of the moulding */
  labelBox: e => {
    const M = mlWall(e);
    if (!M) return null;
    const pr = mlProf(e.prof);
    const T = mlCaption(e, M, pr, Math.max(...pr.pts.map(p => p[0])), +e.s0 || 0, +e.s1 || M.wi.L);
    return T ? captionBoxRot(T.t, T.s, T.font, T.an) : null;
  },
  draw(e, color, o, ghost, col) {
    const M = mlWall(e);
    if (!M) return;
    const pr = mlProf(e.prof);
    const dep = Math.max(...pr.pts.map(p => p[0]));
    const A = M.wi.arc;
    void A;
    const at = (s, d) => mlAt(M, s, d, 1000);
    const s0 = +e.s0 || 0,
      s1 = +e.s1 || M.wi.L;
    ctx.save();
    ctx.strokeStyle = ghost ? '#8aa' : col;
    ctx.lineWidth = o.hover ? 2.2 : 1.2;
    pathPoly(
      faceSamples(mlFace(M), s0, s1).map(s => at(s, Math.max(6, dep))),
      false
    );
    ctx.stroke();
    // a tick at each frame
    for (const it of mlLayout(e).filter(x => x.frame)) {
      const xs = it.path.map(p => p[0]);
      for (const s of [Math.min(...xs), Math.max(...xs)]) {
        pathPoly([at(s, 0), at(s, Math.max(14, dep * 2))], false);
        ctx.stroke();
      }
    }
    const T = mlCaption(e, M, pr, dep, s0, s1);
    if (!ghost && T) {
      ctx.translate(T.s.x, T.s.y);
      ctx.rotate(T.an);
      ctx.font = T.font;
      ctx.textAlign = 'center';
      ctx.fillStyle = col;
      ctx.fillText(T.t, 0, 0);
    }
    ctx.restore();
  },
  k3: e => {
    const M = mlWall(e);
    return M
      ? [
          JSON.stringify([M.w.a, M.w.b, M.w.arc || 0, M.w.th, M.wi.ops.map(o => [o.s0, o.s1, o.o.h, o.o.sill])]),
          S.ceil,
          // the finish it sits on and the ends of the face (roundings, corners)
          JSON.stringify([M.w.zones || [], M.w.rnd || null, M.w.fa || null, M.w.fb || null, mlFace(M).s0, mlFace(M).s1])
        ]
      : 0;
  },
  build3(e) {
    const M = mlWall(e);
    if (!M) return null;
    const pr = mlProf(e.prof);
    const pw = Math.max(...pr.pts.map(p => p[1]));
    // profile in the sweep frame: X — across the path (centred), Y — off the wall; the section hangs from its top (y goes down),
    // but a plinth or molding section of a manufacturer's library (y goes up from the floor / along the wall up) stands upright
    const up = pr.zone === 'floor' || pr.zone === 'wall';
    const pts = pr.pts.map(([x, y]) => [(up ? pw - y : y) - pw / 2, x + 0.5]);
    const A = M.wi.arc,
      sd = e.side || 1;
    void sd;
    const mb = MB((s, d, z) => {
      // the face of the wall (bent onto a curved wall and around the roundings), on its finish
      const p = mlAt(M, s, d, z);
      return [p.x, p.y, z + (M.w.z || 0)];
    });
    mb.tag(A ? pr.name + ' — гибкий' : pr.name);
    // along an arc the path is split into short pieces so that it follows the curve
    const dens = path => mlDens(M, path);
    const LL = mlLayout(e);
    for (const it of LL) {
      if (it.decor || it.hidden || it.path.length < 2) continue;
      sweepProfile(
        mb,
        pts,
        e.col || pr.color,
        dens(it.path).map(([s, z]) => P(s, z)),
        Y => Y
      );
    }
    // stucco decor: relief on the face (local x — along the wall, y — up, z — off the wall)
    const dk = Math.max(...pr.pts.map(p => p[0]));
    const mr = MB((s, z, d) => {
      const p = mlAt(M, s, d, z);
      return [p.x, p.y, z + (M.w.z || 0)];
    });
    for (const it of LL) if (it.decor) mlDecorMesh(mr, it, e.col || pr.color, Math.max(10, dk));
    return meshGroup([...mb.meshes(), ...mr.meshes()], { edges: false });
  },
  group: e => `Молдинги · ${mlProf(e.prof).name}`,
  panel: e =>
    xGroups(e, [
      [
        'Молдинги',
        ML_MODE[e.mode] || '',
        [
          ['Раскладка', 'mode', 's', Object.entries(ML_MODE)],
          ['', '<button class="btn" data-mled>Редактор раскладки на стене…</button>', 'r'],
          ['Сечение', 'prof', 'sf', (mlEnsureProfiles(), profOpts('trim'))],
          ['', mlGallery(e), 'r'],
          ['Углы рамок', 'corner', 's', Object.entries(ML_CORNER)],
          ...(e.corner === 'elem'
            ? [
                ['Угловой элемент', 'ce', 's', Object.entries(ML_CE)],
                ['Размер углового элемента', 'cs', 'n']
              ]
            : [['Радиус угла', 'R', 'n']]),
          ['Рамок в ряду (0 — авто)', 'n', 'n'],
          ['Между рамками', 'gapF', 'n'],
          ['Отступ от краёв участка', 'margin', 'n'],
          ['Начало участка по стене', 's0', 'n'],
          ['Конец участка по стене', 's1', 'n'],
          ['Низ', 'z0', 'n'],
          ['Верх', 'z1', 'n'],
          ['Высота пояска', 'railZ', 'n'],
          ['Зазор у пояска', 'gapV', 'n'],
          ['Цвет', 'col', 'c'],
          [
            'Итого',
            (() => {
              const L = mlLayout(e);
              return `${mlFrames(L)} ${plural(mlFrames(L), 'рамка', 'рамки', 'рамок')}${L.some(x => x.decor) ? ` · декор ${L.filter(x => x.decor).length} шт` : ''} · ${fmtNum(L.reduce((a, x) => a + x.len, 0) / 1000, 2)} м`;
            })(),
            'r'
          ]
        ]
      ]
    ]),
  onSet(e, p, v) {
    if (p === 'prof') e.col = mlProf(v).color;
    if (p === 'mode' && v === 'custom' && !(e.items && e.items.length)) setTimeout(() => openMoldingEditor(e), 0);
  },
  bind(el, e) {
    const b = el.querySelector('[data-mled]');
    if (b) b.onclick = () => openMoldingEditor(e);
    // the gallery of the library moldings: search by article and pick by the miniature (the same change as in the list of sections)
    const find = el.querySelector('input[data-mlfind]'),
      list = el.querySelector('[data-mlgal]'),
      sel = el.querySelector('select[data-x="prof"]');
    if (find && list)
      find.oninput = () => {
        const q = find.value.trim().toLowerCase();
        for (const x of list.children) x.style.display = q && !x.dataset.q.includes(q) ? 'none' : 'flex';
      };
    if (list && sel)
      list.onclick = ev => {
        const x = ev.target.closest('button[data-mlpick]');
        if (!x) return;
        sel.value = x.dataset.mlpick;
        sel.dispatchEvent(new Event('change'));
      };
  },
  spec(e, put) {
    const pr = mlProf(e.prof);
    const L = mlLayout(e);
    const len = L.reduce((a, x) => a + x.len, 0);
    const S_ = 'Отделка: молдинги';
    const M0 = mlWall(e);
    const fx = M0 && M0.wi.arc ? ' — гибкий (радиусная стена)' : '';
    if (pr.lib) {
      // a manufacturer's section (Evroplast): the article name, metres as drawn, planks of the length of the product (waste 8 %, as for cornices); no length — metres only
      put(S_, 'ml' + pr.id + (fx ? 'f' : ''), { name: `${pr.name}${fx}`, u: 'м' }, r => {
        r.L = (r.L || 0) + len;
        r.q = Math.round((r.L / 1000) * 100) / 100;
        r.ids.push(e.id);
      });
      if (pr.len)
        put(
          S_,
          'mlb' + pr.id + (fx ? 'f' : ''),
          { name: `${pr.name}${fx} — планок по ${fmt(pr.len)} мм (запас 8 %)`, u: 'шт' },
          r => {
            r.L = (r.L || 0) + len;
            r.q = Math.ceil((r.L * 1.08) / pr.len);
            r.ids.push(e.id);
          }
        );
    } else {
      put(S_, 'ml' + pr.id + (fx ? 'f' : ''), { name: `${pr.name}${fx} (с запасом 10 %)`, u: 'м' }, r => {
        r.L = (r.L || 0) + len;
        r.q = Math.round(((r.L * 1.1) / 1000) * 10) / 10;
        r.ids.push(e.id);
      });
      put(S_, 'mlb' + pr.id + (fx ? 'f' : ''), { name: `${pr.name}${fx} — хлыстов по 2 м`, u: 'шт' }, r => {
        r.L = (r.L || 0) + len;
        r.q = Math.ceil((r.L * 1.1) / 2000);
        r.ids.push(e.id);
      });
    }
    const fr = mlFrames(L);
    const dec = {};
    for (const x of L) if (x.decor) dec[x.t] = (dec[x.t] || 0) + 1;
    for (const [t, q] of Object.entries(dec))
      put(
        S_,
        'mld' + t,
        {
          name: t.startsWith('ce_')
            ? `Угловой элемент рамки: ${ML_CE[t.slice(3)] || ''}`
            : `Лепной декор: ${ML_DECOR[t] || t}`,
          u: 'шт'
        },
        r => {
          r.q += q;
          r.ids.push(e.id);
        }
      );
    const curv = L.filter(x => x.curve).reduce((a, x) => a + x.len, 0);
    if (curv)
      put(S_, 'mlcurve' + pr.id, { name: `${pr.name} — гибкий, на дуги и кривые (с запасом 10 %)`, u: 'м' }, r => {
        r.L = (r.L || 0) + curv;
        r.q = Math.round(((r.L * 1.1) / 1000) * 10) / 10;
        r.ids.push(e.id);
      });
    if (fr)
      put(S_, 'mlf', { name: `Рамки из молдинга (${ML_CORNER[e.corner] || ''})`, u: 'шт' }, r => {
        r.q += fr;
        r.ids.push(e.id);
      });
    const cuts = L.reduce((a, x) => a + x.corners, 0);
    if (cuts)
      put(S_, 'mlc', { name: 'Запилы 45° (по 2 на угол)', u: 'шт' }, r => {
        r.q += cuts * 2;
        r.ids.push(e.id);
      });
    put(S_, 'mlg', { name: 'Клей монтажный для молдингов (туба на 8 м)', u: 'шт' }, r => {
      r.L = (r.L || 0) + len;
      r.q = Math.ceil(r.L / 8000);
      r.ids.push(e.id);
    });
  }
};

/** A molding entity on the wall face near p (whole wall, or s0…s1). */
export function moldingAt(p, mode = 'two') {
  const f = nearestWallFace(p, 600, true);
  if (!f) return null;
  mlEnsureProfiles();
  const wi = wallInfo(f.w);
  return {
    type: 'molding',
    host: f.w.id,
    side: f.side,
    s0: 0,
    s1: Math.round(wi.L),
    mode,
    prof: mode === 'rail' ? 'ml_rail' : 'ml_40',
    items: mode === 'custom' ? [] : undefined,
    corner: 'miter',
    R: 60,
    n: 0,
    gapF: 100,
    margin: 150,
    z0: 160,
    z1: Math.round(S.ceil - 200),
    railZ: 900,
    gapV: 100,
    col: '#f2f0ea'
  };
}
function mkMolding() {
  let mode = mkMolding.m || 'two';
  let part = false,
    first = null;
  return {
    name: 'molding',
    base: () => null,
    prompt: () =>
      part
        ? first
          ? 'Конец участка на той же стене:'
          : 'Начало участка на грани стены:'
        : `${ML_MODE[mode]}: щелчок у грани стены — на всю стену, или [Участок/Вид/Редактор]:`,
    onInput(s) {
      const t = s.trim().toLowerCase();
      if (t === 'у' || t === 'участок' || t === 'p') {
        part = true;
        return true;
      }
      if (t === 'р' || t === 'редактор' || t === 'e') {
        mode = mkMolding.m = 'custom';
        log('Молдинги: щёлкните у грани стены — откроется редактор раскладки');
        return true;
      }
      if (t === 'в' || t === 'вид' || t === 'k') {
        const ks = Object.keys(ML_MODE);
        mode = mkMolding.m = ks[(ks.indexOf(mode) + 1) % ks.length];
        log('Молдинги: ' + ML_MODE[mode]);
        return true;
      }
      return false;
    },
    onPoint(p) {
      const m = moldingAt(part && first ? first : p, mode);
      if (!m) {
        log('Укажите точку у грани стены', true);
        return;
      }
      if (part && !first) {
        first = p;
        return;
      }
      if (part) {
        const w = byId(m.host),
          wi = wallInfo(w);
        const a = dot(sub(first, w.a), wi.u),
          b = dot(sub(p, w.a), wi.u);
        m.s0 = Math.round(Math.max(0, Math.min(a, b)));
        m.s1 = Math.round(Math.min(wi.L, Math.max(a, b)));
        m.margin = 0;
        first = null;
      }
      const e = addEnt({ ...m, layer: ensureLayer('Отделка') });
      if (mode === 'custom') {
        e.items = [];
        openMoldingEditor(e);
        return;
      }
      const L = mlLayout(e);
      log(
        `Молдинги: ${L.filter(x => x.frame).length} ${plural(L.filter(x => x.frame).length, 'рамка', 'рамки', 'рамок')}, ${fmtNum(L.reduce((a, x) => a + x.len, 0) / 1000, 1)} м — размеры и сечение в свойствах`
      );
    },
    onEnter() {
      return 'end';
    },
    preview(cur) {
      const m = moldingAt(cur, mode);
      if (m && !part) XT.molding.draw(m, '', { hover: false }, true, '#5aa0eb');
    }
  };
}
defineTools({
  molding: {
    command: { t: 'МОЛДИНГ', m: mkMolding, a: ['molding', 'молдинг', 'молдинги', 'рамки', 'буазери'] },
    title: 'Молдинги на стене: рамки, поясок — профиль выдавливается по раскладке · МОЛДИНГ',
    icon: '<rect x="3" y="3" width="14" height="14" rx="0.5"/><rect x="5.5" y="5.5" width="9" height="4"/><rect x="5.5" y="11" width="9" height="3.5"/>'
  }
});
/**
 * Chain dimensions of a layout in face coordinates (x from the left end of the face, z from the floor):
 * under every row of frames — from the wall ends through the edges of the frames; at the left of the frames —
 * the heights of the frames and rails from the floor to the top. Items: k 'f' (x0,x1,z0,z1), 'l' (a,b).
 */
export function mlChains(items, L, H) {
  const out = [];
  const fr = items.filter(it => it.k === 'f');
  const uniq = v => {
    const s = [...v].sort((a, b) => a - b),
      o = [];
    for (const x of s) if (!o.length || x - o[o.length - 1] > 2) o.push(x);
    return o;
  };
  const rows = new Map();
  for (const f of fr) {
    const k = Math.round(f.z0 / 40);
    if (!rows.has(k)) rows.set(k, []);
    rows.get(k).push(f);
  }
  for (const list of rows.values()) {
    const z = Math.min(...list.map(f => f.z0));
    const xs = uniq([0, L, ...list.flatMap(f => [f.x0, f.x1])]);
    for (let i = 0; i + 1 < xs.length; i++) out.push({ a: [xs[i], z], b: [xs[i + 1], z], off: -32 });
  }
  if (fr.length || items.some(it => it.k === 'l')) {
    const x = fr.length ? Math.min(...fr.map(f => f.x0)) : 0;
    const hz = items.filter(it => it.k === 'l' && Math.abs(it.a[1] - it.b[1]) < 2).map(it => it.a[1]);
    const zs = uniq([0, H, ...fr.flatMap(f => [f.z0, f.z1]), ...hz]);
    for (let i = 0; i + 1 < zs.length; i++) out.push({ a: [x, zs[i]], b: [x, zs[i + 1]], off: 36 });
  }
  return out;
}

migrate.step(() => {
  for (const p of defaultProfiles()) if (!S.profiles.some(x => x.id === p.id)) S.profiles.push(p);
}, 20);
