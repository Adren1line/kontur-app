/**
 * blocks/finishes/finishing
 *
 * Wall finishing: whole sides or zones, panels, areas and edges for the specification, the finishing tool.
 */
import { S, documentState, view, visible } from '../../core/document.js';
import { $, ctx } from '../../core/env.js';
import { add, clamp, dist, dot, fmt, fmtNum, mul, segPt, sub } from '../../core/geom.js';
import { changed, pushUndo, save } from '../../core/history.js';
import { MB } from '../../core/mesh.js';
import { query } from '../../core/query.js';
import { FIN_MODES, surfDesc, surfFin } from '../../core/surface.js';
import { XT } from '../../core/xt.js';
import { refreshPrompt } from '../../ui/command-line.js';
import {
  FIN,
  RAL,
  archOf,
  areaXZ,
  computeType,
  cornerPieces,
  isRectOutline,
  prismXZ,
  rectSub,
  typeOf,
  wallInfo,
  wallPassCuts,
  winOpRects
} from '../building/index.js';
import { commandsState, endCmd } from '../commands/index.js';
import { finTh } from '../plumbing/index.js';
import { esc, hexOk, log, openWindow } from '../uikit/index.js';
import { hexA, pathPoly } from '../view2d/index.js';
import { W3, meshGroup } from '../view3d/index.js';
import {
  PANEL_DEF,
  facePath,
  panelGrid,
  panelMesh,
  panelPlan,
  segSplit,
  zoneBend,
  zoneSegW,
  zoneSpan
} from './finish-path.js';
import { TILEF, isTileK, tileCfg, tileGlue, tileGrout, tileLayout, tileMeshes, tilePanel } from './tiles.js';
import { WP_KINDS, WP_MOUNTS, WP_SYS, wpBatt, wpDims, wpNeedsBatten, wpSys, wpUnknown } from './wall-panels-db.js';
import { wpBattens, wpProfileRuns, wpSpec } from './wall-panels.js';

/* wall finishing tool: whole side or zones; panels surface / flush with the build-up;
   substrate made up from sheet materials; joint profiles on zone borders */
export const FINM = {
  paint: { n: 'Покраска', th: 1 },
  wallpaper: { n: 'Обои', th: 1 },
  plaster: { n: 'Декоративная штукатурка', th: 3 },
  tile: { n: 'Плитка (с клеем)', th: 12 },
  stone: { n: 'Керамогранит крупноформатный (с клеем)', th: 12 },
  veneer: { n: 'Панель МДФ шпонированная', th: 16, panel: true, col: '#a7764a' },
  mdfp: { n: 'Панель МДФ под покраску', th: 16, panel: true },
  hpl: { n: 'Панель HPL', th: 10, panel: true, col: '#6d6a66' },
  // стеновые панели по системам (wall-panels-db.js): накладные, отступ = панель + обрешётка системы
  wpanel: { n: 'Стеновые панели', th: 5, panel: true, sys: true, col: '#c9a56b' }
};
const JOINT = {
  none: 'Без профиля (стык)',
  shadow: 'Теневой профиль 10 мм',
  t: 'Т-профиль алюминиевый',
  l: 'Торцевой Г-профиль',
  u: 'П-профиль',
  tile: 'Раскладка для плитки'
};
const SUBF = {
  Фанера: [
    ['Фанера ФК 4', 4],
    ['Фанера ФК 6', 6],
    ['Фанера ФК 8', 8],
    ['Фанера ФК 10', 10],
    ['Фанера ФК 12', 12],
    ['Фанера ФК 15', 15],
    ['Фанера ФК 18', 18]
  ],
  'ГКЛ/ГВЛ': [
    ['ГКЛ 9,5', 9.5],
    ['ГВЛ 10', 10],
    ['ГКЛ 12,5', 12.5]
  ],
  МДФ: [
    ['МДФ 6', 6],
    ['МДФ 8', 8],
    ['МДФ 10', 10],
    ['МДФ 16', 16]
  ],
  ОСП: [
    ['ОСП-3 9', 9],
    ['ОСП-3 12', 12],
    ['ОСП-3 15', 15]
  ]
};
const SUBCOL = { Фанера: '#d2b17c', 'ГКЛ/ГВЛ': '#d7dad3', МДФ: '#b99a76', ОСП: '#c6a46a' };
// best set of 1–3 sheets that fills the gap without exceeding it; the rest goes to adhesive / mounting layer
function subFill(gap, fam) {
  const L = fam === 'Авто' ? Object.values(SUBF).flat() : SUBF[fam] || SUBF['Фанера'];
  let best = { items: [], rest: gap, sc: gap * 10 };
  const tryC = c => {
    const s = c.reduce((a, x) => a + x[1], 0);
    if (s > gap + 0.01) return;
    const r = gap - s,
      sc = r * 10 + c.length;
    if (sc < best.sc) best = { items: c, rest: r, sc };
  };
  for (let i = 0; i < L.length; i++) {
    tryC([L[i]]);
    for (let j = i; j < L.length; j++) {
      tryC([L[i], L[j]]);
      for (let k = j; k < L.length; k++) tryC([L[i], L[j], L[k]]);
    }
  }
  return { items: best.items, rest: Math.round(best.rest * 10) / 10 };
}
function sideLayers(w, side) {
  const L = computeType(typeOf(w)).layers.slice();
  return side > 0 ? L : L.reverse();
}
export function zoneCalc(w, z) {
  const M = FINM[z.k] || FINM.paint;
  const P0 = isTileK(z.k) ? +tileCfg(z).t + +tileCfg(z).glue : +z.th > 0 ? +z.th : M.th;
  // система панелей: чистовая плоскость = панель + обрешётка; только накладной монтаж
  const bt = M.sys ? wpBatt(wpSys(z)) : 0,
    P = P0 + bt;
  const fb = finTh(z.side > 0 ? w.fa : w.fb);
  if (!M.panel || z.mount !== 'flush' || M.sys)
    return { M, P, pt: P0, bt, fb, flush: false, outer: P, R: 0, gap: 0, subs: [], rest: 0, short: 0, removed: [] };
  let R = 0,
    chase = 0,
    chaseL = null;
  const removed = [];
  for (const l of sideLayers(w, z.side)) {
    const need = P - fb - R;
    if (need <= 0.01) break;
    if (l.cls === 'gkl' || l.cls === 'plas') {
      R += l.th;
      removed.push(l);
    } else {
      if (['aer', 'block', 'pgp', 'brick', 'conc'].includes(l.cls) && need < l.th * 0.5) {
        chase = Math.round(need * 10) / 10;
        chaseL = l;
        R += chase;
      }
      break;
    }
  }
  const gap = Math.round((R + fb - P) * 10) / 10;
  const fill = gap > 0 ? subFill(gap, z.sub || 'Фанера') : { items: [], rest: 0 };
  const short = gap < 0 ? -gap : 0;
  return {
    M,
    P,
    fb,
    flush: true,
    outer: fb + short,
    R,
    gap,
    removed,
    subs: fill.items,
    rest: fill.rest,
    short,
    chase,
    chaseL
  };
}
export function zoneOpsRects(w) {
  const wi = wallInfo(w);
  return wi.ops.flatMap(o => {
    const R = winOpRects(o.o, o.s0, o.s1),
      A = isRectOutline(o.o) ? null : archOf(o.o);
    // an arched opening: its springing line and the opening itself (the tiles over the arch are cut along it)
    return A ? R.map(r => ({ ...r, arch: { zs: r.z1 - A.rise, op: o } })) : R;
  });
}
/**
 * The finish over the arches of the openings: the corners of their bounding boxes inside a zone, cut by its cells (panels) and by what covers the wall.
 * @param {object} w wall
 * @param {object} z zone
 * @param {object[]} [cells] rectangles of the panels; without them — the whole zone
 * @returns {number[][][]} polygons in wall-local (x, z)
 */
export function zoneArchPolys(w, z, cells) {
  const ops = wallInfo(w).ops.filter(o => !isRectOutline(o.o));
  if (!ops.length) return [];
  const [x0, x1] = zoneX(w, z),
    all = { x0, x1, z0: z.z0, z1: z.z1 };
  const rs = (cells || [all])
    .map(c => ({
      x0: Math.max(c.x0, x0),
      x1: Math.min(c.x1, x1),
      z0: Math.max(c.z0, z.z0),
      z1: Math.min(c.z1, z.z1)
    }))
    .filter(c => c.x1 > c.x0 && c.z1 > c.z0)
    .flatMap(c => rectSub(c, sideObstacles(w, z.side)));
  return cornerPieces(ops, rs).map(q => q.poly);
}
/** Area of the finish over the arches in a zone, mm². */
const zoneArchArea = (w, z) => zoneArchPolys(w, z).reduce((a, q) => a + areaXZ(q), 0);
/**
 * Elements that stand against a wall face and close part of it, by type:kind → (e) => { poly: world outline,
 * z0, z1 (absolute heights) } | null. A built-in bath registers itself (blocks/plumbing/baths): no finish behind it
 * below the rim.
 */
export const FACE_BLOCKERS = {};
const OBST_MEMO = new WeakMap();
/**
 * Covered parts of a wall side — no finish there: walls abutting or crossing the face (T- and X-joints, the inner
 * corners at the ends) and elements standing against it (a built-in bath up to its rim). Wall frame: x along the
 * axis from w.a, z from the bottom of the wall. [{ x0, x1, z0, z1, by: 'wall' | 'bath' | …, e }]
 */
export function sideObstacles(w, side) {
  const key = documentState.docVer + ':' + side;
  let m = OBST_MEMO.get(w);
  if (!m || m.v !== documentState.docVer) OBST_MEMO.set(w, (m = { v: documentState.docVer }));
  if (m[key]) return m[key];
  return (m[key] = sideObstacles0(w, side));
}
function sideObstacles0(w, side) {
  const wi = wallInfo(w);
  if (wi.arc) return [];
  const u = wi.u,
    n = wi.n,
    L = wi.L;
  const c0 = side * (w.th / 2 + 2),
    wz0 = +w.z || 0,
    wz1 = wz0 + (+w.h || 0);
  // x range where the outline crosses the line just in front of the face
  const band = (poly, off = 2) => {
    const c = c0 + side * (off - 2);
    const xs = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i],
        q = poly[(i + 1) % poly.length];
      const pa = [dot(sub(p, w.a), u), dot(sub(p, w.a), n)],
        qa = [dot(sub(q, w.a), u), dot(sub(q, w.a), n)];
      if ((pa[1] - c) * (qa[1] - c) <= 0 && pa[1] !== qa[1])
        xs.push(pa[0] + ((qa[0] - pa[0]) * (c - pa[1])) / (qa[1] - pa[1]));
    }
    return xs.length >= 2 ? [Math.min(...xs), Math.max(...xs)] : null;
  };
  const out = [];
  const push = (r, z0, z1, by, e, r2) => {
    if (!r) return;
    const x0 = Math.max(r[0], -w.th),
      x1 = Math.min(r[1], L + w.th);
    const a = Math.max(z0, wz0) - wz0,
      b = Math.min(z1, wz1) - wz0;
    if (x1 - x0 <= 1 || b - a <= 1) return;
    const o = { x0, x1, z0: a, z1: b, by, e };
    // a slanted face of an abutting wall: shift of its edges per mm of depth (the panel end follows it)
    if (r2 && x0 === r[0] && x1 === r[1]) {
      const k = (p, q) => (Math.abs((q - p) / 40) <= 5 ? (q - p) / 40 : 0);
      o.k0 = k(r[0], r2[0]);
      o.k1 = k(r[1], r2[1]);
    }
    out.push(o);
  };
  for (const o of S.ents) {
    if (o === w) continue;
    if (o.type === 'wall') {
      if (!o.a || !o.b || (w.__lv !== undefined && o.__lv !== undefined && o.__lv !== w.__lv)) continue;
      let poly;
      try {
        poly = wallInfo(o).poly;
      } catch (err) {
        continue;
      }
      if (!poly || poly.length < 3) continue;
      const oz = +o.z || 0;
      push(band(poly), oz, oz + (+o.h || 0), 'wall', o, band(poly, 42));
      continue;
    }
    // a niche in this side: the face is not there (the niche has its own finish inside)
    if (o.type === 'wniche') {
      if (o.host === w.id && (o.side > 0 ? 1 : -1) === side) {
        const z = +o.z || 0;
        out.push({ x0: o.t - o.w / 2, x1: o.t + o.w / 2, z0: z, z1: z + o.h, by: 'niche', e: o });
      }
      continue;
    }
    // an element that takes the place of the finish itself (XT.<type>.faceCut: the groove of a recessed profile)
    const FC = XT[o.type] && XT[o.type].faceCut;
    if (FC) {
      let c = null;
      try {
        c = FC(o, w, side);
      } catch (err) {
        c = null;
      }
      if (c) push([c.x0, c.x1], c.z0, c.z1, 'groove', o);
      continue;
    }
    const B = o.kind != null ? FACE_BLOCKERS[o.type + ':' + o.kind] : null;
    if (!B) continue;
    let b = null;
    try {
      b = B(o);
    } catch (err) {
      b = null;
    }
    // an element counts as standing against the face within 30 mm of it
    if (b && b.poly && b.poly.length >= 3) push(band(b.poly, 30), b.z0, b.z1, b.by || o.kind, o);
  }
  return out;
}
/** Everything a zone does not cover on its side: openings and the covered parts (sideObstacles). */
export function zoneCuts(w, side) {
  return [...zoneOpsRects(w), ...sideObstacles(w, side)];
}
/** Area of the covered parts of a wall side within the wall (m²) — taken off a whole-side finish. */
export function sideObstArea(w, side) {
  const L = wallInfo(w).L;
  let A = 0;
  for (const r of sideObstacles(w, side)) A += Math.max(0, Math.min(L, r.x1) - Math.max(0, r.x0)) * (r.z1 - r.z0);
  return A / 1e6;
}
/**
 * The x range (wall frame) a zone really covers: a zone that starts or ends at the wall end (x ≤ 5 mm from it) runs
 * to the ridge of an outer corner (the face is longer than the axis there); an inner corner is cut by the abutting
 * wall (sideObstacles). A zone set by hand (x0 / x1 inside the wall) is kept as is. Plan, 3D and specification read it.
 */
function zoneX(w, z) {
  if (isTileK(z.k) || ((z.x0 > 5 || z.x0 == null) && z.x1 < wallInfo(w).L - 5)) return [z.x0, z.x1];
  let F = null;
  try {
    F = facePath(w, z.side, { ends: 'out' });
  } catch (err) {
    F = null;
  }
  if (!F || F.curved) return [z.x0, z.x1];
  return [z.x0 <= 5 ? Math.min(z.x0, F.xa) : z.x0, z.x1 >= F.L - 5 ? Math.max(z.x1, F.xb) : z.x1];
}
/**
 * Pieces cut by the abutting walls get their ends along the slanted face of the wall: `x1` / `x0` is moved to the
 * structural face line and ka / kb is the shift of the end per mm of depth (see panelMesh), so the finish ends
 * exactly on the face of the neighbour at any depth and never goes into it.
 */
function bevelRects(w, z, rs) {
  const ob = sideObstacles(w, z.side).filter(o => o.by === 'wall' && (o.k0 || o.k1));
  if (!ob.length) return rs;
  return rs.map(r => {
    let q = r;
    for (const o of ob) {
      if (o.z0 >= r.z1 - 1 || o.z1 <= r.z0 + 1) continue;
      if (o.k0 && Math.abs(r.x1 - o.x0) < 0.5) q = { ...q, x1: q.x1 - 2 * o.k0, kb: o.k0 };
      if (o.k1 && Math.abs(r.x0 - o.x1) < 0.5) q = { ...q, x0: q.x0 - 2 * o.k1, ka: o.k1 };
    }
    return q;
  });
}
/** Pieces of the columns [a, b] seen from above (the walls that cover the whole height of the zone cut them). */
function planPieces(w, z, cols) {
  const holes = sideObstacles(w, z.side).filter(o => o.by === 'wall' && o.z0 <= z.z0 + 1 && o.z1 >= z.z1 - 1);
  const out = [];
  for (const [a, b] of cols) out.push(...bevelRects(w, z, rectSub({ x0: a, x1: b, z0: z.z0, z1: z.z1 }, holes)));
  return out;
}
export function zoneRects(w, z) {
  const [x0, x1] = zoneX(w, z);
  return rectSub({ x0, x1, z0: z.z0, z1: z.z1 }, zoneCuts(w, z.side));
}
function zoneArea(w, z) {
  return (zoneRects(w, z).reduce((a, r) => a + (r.x1 - r.x0) * (r.z1 - r.z0), 0) + zoneArchArea(w, z)) / 1e6;
}
export function zonesArea(w, side) {
  return (w.zones || []).filter(z => z.side === side).reduce((a, z) => a + zoneArea(w, z), 0);
}
function zoneEdges(w, z) {
  const L = wallInfo(w).L,
    H = w.h,
    e = [];
  if (z.x0 > 5) e.push({ v: true, x: z.x0, a: z.z0, b: z.z1, dir: -1 });
  if (z.x1 < L - 5) e.push({ v: true, x: z.x1, a: z.z0, b: z.z1, dir: 1 });
  if (z.z0 > 5) e.push({ v: false, z: z.z0, a: z.x0, b: z.x1, dir: -1 });
  if (z.z1 < H - 5) e.push({ v: false, z: z.z1, a: z.x0, b: z.x1, dir: 1 });
  return e;
}
function zoneProfLen(w, z) {
  if (!z.joint || z.joint === 'none') return 0;
  return zoneEdges(w, z).reduce((a, e) => a + (e.b - e.a), 0) / 1000;
}
// finished surface offset (from the structural face) at a point of a wall side — used for bindings like the flush plate
export function faceFinishAt(w, side, t, zz) {
  let th = finTh(side > 0 ? w.fa : w.fb),
    zone = null;
  for (const z of w.zones || [])
    if (z.side === side && t >= z.x0 && t <= z.x1 && zz >= z.z0 && zz <= z.z1) {
      zone = z;
      th = zoneCalc(w, z).outer;
    }
  return { th, zone };
}
export function withZones(w, G) {
  try {
    const zg = zonesGroup(w);
    if (zg) G.add(zg);
  } catch (err) {
    console.error(err);
  }
  return G;
}
/** A box whose ends are slanted: the end x moves by ka / kb per mm of depth from the face (wall frame, y — across). */
function bevelBox(mb, r, y0, y1, face, s, col) {
  const xa = y => r.x0 + (r.ka || 0) * s * (y - face),
    xb = y => r.x1 + (r.kb || 0) * s * (y - face);
  const v = [
    [xa(y0), y0, r.z0],
    [xb(y0), y0, r.z0],
    [xb(y1), y1, r.z0],
    [xa(y1), y1, r.z0],
    [xa(y0), y0, r.z1],
    [xb(y0), y0, r.z1],
    [xb(y1), y1, r.z1],
    [xa(y1), y1, r.z1]
  ];
  const cx = v.reduce((a, p) => a + p[0], 0) / 8,
    cy = v.reduce((a, p) => a + p[1], 0) / 8,
    cz = v.reduce((a, p) => a + p[2], 0) / 8;
  for (const f of [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [1, 2, 6, 5],
    [3, 0, 4, 7]
  ]) {
    const [p, q, t, u] = f.map(i => v[i]);
    const nx = (q[1] - p[1]) * (t[2] - p[2]) - (q[2] - p[2]) * (t[1] - p[1]),
      ny = (q[2] - p[2]) * (t[0] - p[0]) - (q[0] - p[0]) * (t[2] - p[2]),
      nz = (q[0] - p[0]) * (t[1] - p[1]) - (q[1] - p[1]) * (t[0] - p[0]);
    const out = nx * (p[0] - cx) + ny * (p[1] - cy) + nz * (p[2] - cz) > 0;
    if (out) (mb.tri3(col, p, q, t), mb.tri3(col, p, t, u));
    else (mb.tri3(col, p, t, q), mb.tri3(col, p, u, t));
  }
}
/**
 * The surface of a zone of a wall for the 3D texture: decorative plaster — grain, veneer panel — grain along the height (z.grain 'h' —
 * across), the finish (matt / semi-matt / gloss) from z.fin; paint, wallpaper and tiles carry no texture here (a tile has its own).
 * @param {object} z zone
 * @returns {object|null} descriptor of core/surface.js
 */
function zoneSurfDesc(z) {
  if (z.k === 'plaster') return surfDesc('plaster', { fin: z.fin });
  if (z.k === 'veneer') return surfDesc('veneer', { fin: z.fin, dir: z.grain });
  return null;
}
function zonesGroup(w) {
  if (!w.zones || !w.zones.length) return null;
  const wi = wallInfo(w),
    u = wi.u,
    n = wi.n,
    o = w.a,
    z0w = w.z || 0;
  const mb = MB((x, y, z) => [o.x + u.x * x + n.x * y, o.y + u.y * x + n.y * y, z + z0w]);
  const mb2 = MB();
  // the holes of the routes that pass the wall go through its finish too (the boxes of the zones are cut by the same channels)
  // (the channels run past the faces by the thickest finish of the wall)
  const over = Math.max(0, ...w.zones.map(z => +zoneCalc(w, z).outer || 0)) + 5;
  mb.cuts(wallPassCuts(w, false, over), { whole: true });
  mb2.cuts(wallPassCuts(w, true, over), { whole: true });
  const AL = '#b9bec4';
  for (const z of w.zones) {
    const s = z.side,
      face = (s * w.th) / 2,
      C = zoneCalc(w, z),
      col = hexOk(z.col) ? z.col : C.M.col || '#e0ddd6';
    const Y = (a, b) => [face + s * a, face + s * b].sort((p, q) => p - q);
    const rs = bevelRects(w, z, zoneRects(w, z));
    const sd = zoneSurfDesc(z);
    mb.surf(sd);
    mb2.surf(sd);
    // the face path: curved walls, rounded corners and panel layouts are built along it, in world coordinates
    const FP = zoneFollows(w, z);
    // over an arched opening: the same layer cut along the arch (the panels keep their joints)
    const overArch = (a, b, c, tag, panels) => {
      let cells = null;
      if (panels && C.M.panel && FP) {
        const G = panelGrid(z, FP.sa, FP.sb, w.h);
        cells = G.cols.flatMap(([x0, x1]) => G.rows.map(([z0, z1]) => ({ x0, x1, z0, z1 })));
      }
      const [y0, y1] = Y(a, b);
      const qs = zoneArchPolys(w, z, cells);
      if (qs.length) mb.tag(tag);
      for (const q of qs) prismXZ(mb, q, y0, y1, c, c, c);
    };
    const slab = (a, b, c, tag, panels) => {
      overArch(a, b, c, tag, panels);
      if (FP) {
        mb2.tag(tag);
        const seg = zoneBend(z) === 'seg';
        for (const r of zonePieces(w, z, FP, panels))
          panelMesh(mb2, FP.F, r.x0, r.x1, r.z0, r.z1, a, b, c, seg && panels, z0w, { ka: r.ka, kb: r.kb });
        return;
      }
      mb.tag(tag);
      const [y0, y1] = Y(a, b);
      for (const r of rs) {
        if (!r.ka && !r.kb) mb.box(r.x0, y0, r.z0, r.x1, y1, r.z1, c);
        else bevelBox(mb, r, y0, y1, face, s, c);
      }
    };
    if (isTileK(z.k)) tileMeshes(mb, w, z, face, s, col);
    else if (!C.M.panel) slab(z.k === 'paint' ? 0.4 : 0, z.k === 'paint' ? 1.2 : C.P, col, `Отделка: ${C.M.n}`);
    else if (C.M.sys && !C.flush) {
      const G = wpGeo(w, z);
      if (C.bt > 0) {
        mb2.tag('Обрешётка');
        for (const r of G.bat.strips) panelMesh(mb2, FP.F, r.x0, r.x1, r.z0, r.z1, 0, C.bt, '#b99a76', false, z0w);
      }
      slab(C.bt, C.P, col, `${C.M.n} · ${(wpSys(z) || {}).n || ''}`, true);
    } else if (!C.flush) slab(0, C.P, col, `${C.M.n} (накладная)`, true);
    else {
      let cur = -C.R;
      for (const it of C.subs) {
        slab(cur, cur + it[1], SUBCOL[z.sub || 'Фанера'] || '#d2b17c', `Подложка: ${it[0]}`);
        cur += it[1];
      }
      if (C.short) slab(-C.R, -C.R + C.P, col, `${C.M.n} (вровень, выступает ${fmt(C.short)} мм)`, true);
      else slab(C.fb - C.P, C.fb, col, `${C.M.n} (вровень)`, true);
    }
    if (z.joint && z.joint !== 'none') {
      const out = C.outer;
      mb.tag(`Профиль: ${JOINT[z.joint]}`);
      for (const e of zoneEdges(w, z)) {
        const pc = z.joint === 'shadow' ? '#1c1f23' : z.joint === 'tile' ? '#dcdcdc' : AL;
        const wdt = z.joint === 'shadow' ? 10 : z.joint === 'tile' ? 6 : z.joint === 't' ? 8 : 3;
        const [y0, y1] = z.joint === 'shadow' ? Y(out - 8, out + 0.4) : Y(0, out + 1);
        if (e.v) {
          const x0 = z.joint === 'shadow' ? (e.dir < 0 ? e.x - wdt : e.x) : e.x - wdt / 2;
          mb.box(x0, y0, e.a, x0 + wdt, y1, e.b, pc);
        } else {
          const q0 = z.joint === 'shadow' ? (e.dir < 0 ? e.z - wdt : e.z) : e.z - wdt / 2;
          mb.box(e.a, y0, q0, e.b, y1, q0 + wdt, pc);
        }
      }
    }
  }
  return meshGroup([...mb.meshes(), ...mb2.meshes()], { edges: true });
}
/* ---- zones along the face path ---- */
/** The face path of a zone, or null when the plain straight build is exact (straight wall, no rounding, no layout). */
function zoneFollows(w, z) {
  if (isTileK(z.k)) return null;
  const F = facePath(w, z.side, { ends: 'out' });
  const [sa, sb] = zoneSpan(F, z);
  const M = FINM[z.k] || FINM.paint;
  const [zx0, zx1] = zoneX(w, z);
  if (!F.curved && !M.panel && Math.abs(sa - zx0) < 1 && Math.abs(sb - zx1) < 1 && F.xa < 1 && F.xb > F.L - 1)
    return null;
  return { F, sa, sb };
}
/** Pieces of a zone in face coordinates (x = s): the panels of its layout (panels) or the whole span, minus openings. */
function zonePieces(w, z, FP, panels) {
  const ops = zoneCuts(w, z.side);
  const out = [];
  if (panels && (FINM[z.k] || {}).panel) {
    const G = panelGrid(z, FP.sa, FP.sb, w.h);
    const seg = zoneBend(z) === 'seg';
    for (const [a0, b0] of G.cols)
      for (const [a, b] of seg ? segSplit(FP.F, a0, b0, zoneSegW(z)) : [[a0, b0]])
        for (const [c, d] of G.rows) out.push(...rectSub({ x0: a, x1: b, z0: c, z1: d }, ops));
  } else out.push(...rectSub({ x0: FP.sa, x1: FP.sb, z0: z.z0, z1: z.z1 }, ops));
  return bevelRects(
    w,
    z,
    out.filter(r => r.x1 - r.x0 > 1 && r.z1 - r.z0 > 1)
  );
}
/**
 * Geometry of a wall-panel zone for battens, profiles and the specification: pieces without layout, grid, battens
 * (wpBattens) and runs of the joint profiles (wpProfileRuns).
 */
function wpGeo(w, z) {
  const FP = zoneFollows(w, z);
  const pieces = zonePieces(w, z, FP, false);
  const grid = panelGrid(z, FP.sa, FP.sb, w.h);
  const bat = wpBattens(z, pieces, FP.sa, FP.sb);
  const runs = wpProfileRuns(z, {
    pieces,
    cuts: zoneCuts(w, z.side),
    sa: FP.sa,
    sb: FP.sb,
    L: wallInfo(w).L,
    H: w.h,
    grid
  });
  return { FP, pieces, grid, bat, runs };
}
/** Offset, battens and profile runs of a wall-panel zone for the checks and tests: null for other zones. */
export function wpZoneInfo(w, z) {
  if (!(FINM[z.k] || {}).sys) return null;
  const C = zoneCalc(w, z),
    G = wpGeo(w, z);
  return {
    S: wpSys(z),
    offset: C.P,
    panel: C.pt,
    batten: C.bt,
    battens: G.bat,
    runs: G.runs,
    unknown: wpUnknown(wpSys(z))
  };
}
/** Panels of a zone for the specification: full panels and cut ones (by area), with the layout. */
function zonePanels(w, z) {
  const FP = zoneFollows(w, z) || { F: facePath(w, z.side, { ends: 'out' }), sa: zoneX(w, z)[0], sb: zoneX(w, z)[1] };
  const G = panelGrid(z, FP.sa, FP.sb, w.h);
  let full = 0,
    cut = 0;
  for (const [a, b] of G.cols)
    for (const [c, d] of G.rows) {
      const whole = b - a >= G.pw - 1 && (G.ph ? d - c >= G.ph - 1 : true);
      const rs = rectSub({ x0: a, x1: b, z0: c, z1: d }, zoneCuts(w, z.side));
      if (!rs.length) continue;
      if (whole && rs.length === 1 && rs[0].x1 - rs[0].x0 >= b - a - 1 && rs[0].z1 - rs[0].z0 >= d - c - 1) full++;
      else cut++;
    }
  return { full, cut, G, len: FP.sb - FP.sa };
}
export function drawZonesPlan(w) {
  if (!w.zones || !w.zones.length) return;
  const wi = wallInfo(w),
    u = wi.u,
    n = wi.n;
  const W = (x, y) => add(add(w.a, mul(u, x)), mul(n, y));
  for (const z of w.zones) {
    const s = z.side,
      face = (s * w.th) / 2,
      C = zoneCalc(w, z),
      col = hexOk(z.col) ? z.col : C.M.col || '#e0ddd6';
    const band = C.flush
      ? [face - s * C.R, face + s * C.fb]
      : [face + s * (C.bt || 0), face + s * Math.max(C.P, 1.5 / view.k)];
    const FP = zoneFollows(w, z);
    if (FP) {
      // along the face: every panel of the layout (joints show), bent or flat
      const da = s * (band[0] - face),
        db = s * (band[1] - face);
      const seg = zoneBend(z) === 'seg';
      const panels = !!C.M.panel;
      const cols = panels
        ? panelGrid(z, FP.sa, FP.sb).cols.flatMap(c => (seg ? segSplit(FP.F, c[0], c[1], zoneSegW(z)) : [c]))
        : [[FP.sa, FP.sb]];
      // battens of the system: a band between the wall and the panels
      if (C.bt > 0) {
        ctx.fillStyle = hexA('#b99a76', 0.9);
        for (const r of wpGeo(w, z).bat.strips) {
          pathPoly(panelPlan(FP.F, r.x0, r.x1, 0, C.bt, false));
          ctx.fill();
        }
      }
      ctx.fillStyle = hexA(col, 0.85);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      for (const r of planPieces(w, z, cols)) {
        pathPoly(panelPlan(FP.F, r.x0, r.x1, Math.min(da, db), Math.max(da, db), seg && panels, r));
        ctx.fill();
        if (panels) ctx.stroke();
      }
      continue;
    }
    const [zx0, zx1] = zoneX(w, z);
    const pcs = planPieces(w, z, [[zx0, zx1]]);
    const Wd = (x, y, k) => W(x + (k || 0) * s * (y - face), y);
    ctx.fillStyle = hexA(col, 0.85);
    for (const r of pcs) {
      pathPoly([Wd(r.x0, band[0], r.ka), Wd(r.x1, band[0], r.kb), Wd(r.x1, band[1], r.kb), Wd(r.x0, band[1], r.ka)]);
      ctx.fill();
    }
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.6;
    const yo = face + s * (C.outer + 0.5 / view.k);
    for (const r of pcs) {
      pathPoly([Wd(r.x0, yo, r.ka), Wd(r.x1, yo, r.kb)], false);
      ctx.stroke();
    }
    if (z.joint && z.joint !== 'none') {
      ctx.strokeStyle = z.joint === 'shadow' ? '#111' : '#c3c8ce';
      ctx.lineWidth = 2;
      for (const x of [z.x0, z.x1]) {
        if (x <= 5 || x >= wi.L - 5) continue;
        pathPoly([W(x, face - (s * 3) / view.k), W(x, face + s * (C.outer + 4 / view.k))], false);
        ctx.stroke();
      }
    }
  }
}
/* ---- spec ---- */
export function zonesSpec(w, put, fins) {
  for (const z of w.zones || []) {
    const C = zoneCalc(w, z),
      FP = zoneFollows(w, z),
      // along the face: with the rounded corners it wraps
      A = FP
        ? (zonePieces(w, z, FP, false).reduce((a, r) => a + (r.x1 - r.x0) * (r.z1 - r.z0), 0) + zoneArchArea(w, z)) /
          1e6
        : zoneArea(w, z);
    if (A <= 0) continue;
    const ral = z.ral ? z.ral + ' ' + ((RAL.find(r => r[0] === z.ral) || [])[1] || '') : z.col || '';
    if (isTileK(z.k)) {
      const L = tileLayout(w, z);
      put(
        fins,
        `tl|${z.k}|${L.W}x${L.H}|${L.c.t}|${z.ral || z.col}`,
        {
          name: `${z.k === 'stone' ? 'Керамогранит' : 'Плитка'} ${L.W}×${L.H}×${L.c.t} · ${ral} (с запасом ${L.c.waste} %)`,
          u: 'шт'
        },
        r => {
          r.q += L.order;
          r.ids.push(w.id);
        }
      );
      if (L.wasteA > 0.005)
        put(
          fins,
          `tlw|${z.k}|${L.W}x${L.H}`,
          {
            name: `${z.k === 'stone' ? 'Керамогранит' : 'Плитка'} ${L.W}×${L.H} — уходит в выброс при раскрое`,
            u: 'м²'
          },
          r => {
            r.q = Math.round((r.q + L.wasteA) * 100) / 100;
            r.ids.push(w.id);
          }
        );
      if (L.mitLen > 0)
        put(fins, `tlm|${z.k}`, { name: 'Запил плитки под 45° (наружные углы, откосы)', u: 'м' }, r => {
          r.q = Math.round((r.q + L.mitLen / 1000) * 100) / 100;
          r.ids.push(w.id);
        });
      put(
        fins,
        `tla|${z.k}|${L.W}x${L.H}`,
        { name: `${z.k === 'stone' ? 'Керамогранит' : 'Плитка'} ${L.W}×${L.H} — площадь облицовки`, u: 'м²' },
        r => {
          r.q += L.net;
          r.ids.push(w.id);
        }
      );
      put(
        fins,
        'grout|' + L.c.jcol,
        { name: `Затирка, шов ${L.c.j} мм (${L.c.jcol}) — ориентировочно`, u: 'кг' },
        r => {
          r.q += tileGrout(L);
          r.ids.push(w.id);
        }
      );
      put(fins, 'glue|tile', { name: 'Плиточный клей — ориентировочно', u: 'кг' }, r => {
        r.q += tileGlue(L);
        r.ids.push(w.id);
      });
      continue;
    }
    if (C.M.sys) {
      const G = wpGeo(w, z);
      wpSpec(z, { w, A, P: zonePanels(w, z), runs: G.runs, bat: G.bat, ral }, put, fins);
      continue;
    }
    put(
      fins,
      `z|${z.k}|${C.P}|${z.mount || ''}|${z.ral || z.col}`,
      { name: `${C.M.n}${C.M.panel ? ` ${fmt(C.P)} мм, ${C.flush ? 'вровень' : 'накладная'}` : ''} · ${ral}`, u: 'м²' },
      r => {
        r.q += A;
        r.ids.push(w.id);
      }
    );
    if (C.M.panel) {
      const PN = zonePanels(w, z);
      const bend = zoneBend(z) === 'seg' ? 'сегментами на скруглениях' : 'гнутые на скруглениях';
      put(
        fins,
        `zp|${z.k}|${PN.G.pw}x${PN.G.ph}|${z.ral || z.col}`,
        {
          name: `${C.M.n} — панели ${fmt(PN.G.pw)}×${PN.G.ph ? fmt(PN.G.ph) : 'на высоту'}, шов ${fmt(PN.G.pg)} мм (${bend}); в т. ч. подрезанных`,
          u: 'шт'
        },
        r => {
          r.q += PN.full + PN.cut;
          r.ids.push(w.id);
        }
      );
    }
    for (const it of C.subs)
      put(fins, 'sub|' + it[0], { name: `Подложка под панели: ${it[0]}`, u: 'м²' }, r => {
        r.q += A;
        r.ids.push(w.id);
      });
    if (C.chase)
      put(
        fins,
        'ch|' + C.chaseL.m,
        {
          name: `Штробление/фрезеровка основания под панель вровень (${C.chaseL.m}), глубина до ${fmt(C.chase)} мм`,
          u: 'м²'
        },
        r => {
          r.q += A;
          r.ids.push(w.id);
        }
      );
    if (C.flush && C.removed.length)
      put(
        fins,
        'rm|' + C.removed.map(l => l.m).join('+'),
        {
          name: `Демонтаж/невыполнение слоёв под панель вровень: ${C.removed.map(l => l.m + ' ' + fmt(l.th)).join(' + ')}`,
          u: 'м²'
        },
        r => {
          r.q += A;
          r.ids.push(w.id);
        }
      );
    const pl = zoneProfLen(w, z);
    if (pl > 0)
      put(fins, 'prof|' + z.joint, { name: `Профиль стыка: ${JOINT[z.joint]}`, u: 'м' }, r => {
        r.q += pl;
        r.ids.push(w.id);
      });
  }
}
/* ---- the tool ---- */
function brush() {
  if (!S.x.brush)
    S.x.brush = {
      mode: 'side',
      k: 'paint',
      ral: 'RAL 9016',
      col: '#f1f0ea',
      mount: 'flush',
      sub: 'Фанера',
      joint: 'shadow',
      z0: 0,
      z1: 0
    };
  return S.x.brush;
}
export function wallSideAt(p) {
  let best = null,
    bd = Infinity;
  for (const w of query('wall')) {
    if (!visible(w)) continue;
    const d = dist(segPt(w.a, w.b, p), p);
    if (d < Math.max(w.th / 2 + 300, 30 / view.k) && d < bd) {
      bd = d;
      best = w;
    }
  }
  if (!best) return null;
  const wi = wallInfo(best);
  return { w: best, wi, side: dot(sub(p, best.a), wi.n) >= 0 ? 1 : -1, t: clamp(dot(sub(p, best.a), wi.u), 0, wi.L) };
}
function applySide(ws, B) {
  const M = FINM[B.k];
  if (FIN[B.k] && !M.panel && !isTileK(B.k)) {
    ws.w[ws.side > 0 ? 'fa' : 'fb'] = { k: B.k, ral: B.ral || '', col: B.col };
    return 'side';
  }
  ws.w.zones = ws.w.zones || [];
  ws.w.zones.push(newZone(ws, 0, ws.wi.L, 0, ws.w.h, B));
  return 'zone';
}
function newZone(ws, x0, x1, z0, z1, B) {
  const M = FINM[B.k];
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    side: ws.side,
    x0: Math.round(x0),
    x1: Math.round(x1),
    z0: Math.round(z0),
    z1: Math.round(z1),
    k: B.k,
    ral: B.ral || '',
    col: B.col || M.col || '#e0ddd6',
    th: M.sys ? (wpSys({ k: B.k, sys: B.sys }) || {}).th || M.th : M.th,
    mount: M.panel && !M.sys ? B.mount : 'surface',
    ...(M.sys ? { sys: B.sys || WP_SYS[0].id, orient: B.orient || 'v' } : {}),
    sub: B.sub,
    joint: B.joint,
    ...(isTileK(B.k)
      ? {
          tile: { ...tileCfg({ k: B.k }), ...(B.tile && B.tile.k === B.k ? B.tile.v : {}) },
          joint: B.joint === 'shadow' ? 'tile' : B.joint
        }
      : {})
  };
}
export function mkFinish() {
  let first = null;
  showFinPop(true);
  const sideLbl = ws => `${ws.side > 0 ? 'А' : 'Б'}`;
  return {
    name: 'finish',
    base: () => (first ? add(first.w.a, mul(first.wi.u, first.t)) : null),
    cleanup() {
      showFinPop(false);
    },
    prompt: () =>
      brush().mode === 'side'
        ? 'Отделка: щёлкните у стороны стены — на всю сторону [Зона]:'
        : first
          ? `Зона на стороне ${sideLbl(first)}: вторая точка вдоль стены (в 3D — противоположный угол):`
          : 'Зона: первая точка у стороны стены (в 3D — угол зоны на стене) [Сторона]:',
    onInput(s) {
      const t = s.trim().toLowerCase();
      if (/^(з|зона|zone)$/.test(t)) {
        brush().mode = 'zone';
        showFinPop(true);
        return true;
      }
      if (/^(с|сторона|side)$/.test(t)) {
        brush().mode = 'side';
        first = null;
        showFinPop(true);
        return true;
      }
      return false;
    },
    onPoint(p) {
      const B = brush();
      const ws = wallSideAt(p);
      if (!ws) {
        log('Рядом нет стены', true);
        return;
      }
      const z3 = W3.last && Date.now() - W3.last.t < 600 ? W3.last.z : null;
      if (B.mode === 'side') {
        pushUndo();
        const r = applySide(ws, B);
        changed();
        log(
          r === 'side'
            ? `Сторона ${sideLbl(ws)}: ${FINM[B.k].n}${B.ral ? ' ' + B.ral : ''}`
            : `Сторона ${sideLbl(ws)} целиком: ${FINM[B.k].n} (зона)`
        );
        return;
      }
      if (!first) {
        first = { ...ws, z3 };
        return;
      }
      if (first.w !== ws.w || first.side !== ws.side) {
        log('Вторая точка — на той же стороне той же стены', true);
        return;
      }
      const x0 = Math.min(first.t, ws.t),
        x1 = Math.max(first.t, ws.t);
      if (x1 - x0 < 20) {
        log('Зона слишком узкая', true);
        return;
      }
      let z0 = +B.z0 || 0,
        z1 = +B.z1 > 0 ? +B.z1 : ws.w.h;
      if (first.z3 != null && z3 != null && Math.abs(first.z3 - z3) > 20) {
        z0 = Math.round(Math.min(first.z3, z3) / 10) * 10;
        z1 = Math.round(Math.max(first.z3, z3) / 10) * 10;
      }
      pushUndo();
      ws.w.zones = ws.w.zones || [];
      const z = newZone(ws, x0, x1, clamp(z0, 0, ws.w.h), clamp(z1, 0, ws.w.h), B);
      ws.w.zones.push(z);
      first = null;
      changed();
      const C = zoneCalc(ws.w, z);
      log(
        `Зона ${fmt(x1 - x0)}×${fmt(z.z1 - z.z0)} на стороне ${sideLbl(ws)}: ${C.M.n}` +
          (C.flush
            ? C.short
              ? ` — не хватает ${fmt(C.short)} мм глубины`
              : ` вровень, подложка ${C.subs.map(x => x[0]).join(' + ') || 'не нужна'}`
            : '')
      );
    },
    onEnter() {
      if (first) {
        first = null;
        return;
      }
      return 'end';
    },
    preview(cur) {
      const B = brush();
      const ws = wallSideAt(cur);
      if (!ws) return;
      const face = (ws.side * ws.w.th) / 2,
        W = (x, y) => add(add(ws.w.a, mul(ws.wi.u, x)), mul(ws.wi.n, y));
      const col = hexOk(B.col) ? B.col : '#f0b45e';
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 7;
      ctx.globalAlpha = 0.7;
      if (B.mode === 'side' || !first)
        pathPoly(
          B.mode === 'side'
            ? [W(0, face), W(ws.wi.L, face)]
            : [W(ws.t, face - ws.side * 40), W(ws.t, face + ws.side * 120)],
          false
        );
      else if (first.w === ws.w && first.side === ws.side) pathPoly([W(first.t, face), W(ws.t, face)], false);
      ctx.stroke();
      ctx.restore();
    }
  };
}
/** Shows or hides the floating panel of the finishing brush (a `float` window of the common frame, id finpop); closing it with × ends the command. */
function showFinPop(on) {
  if (!on) {
    const d = $('#finpop');
    if (d) d.hidden = true;
    return;
  }
  const B = brush(),
    M = FINM[B.k] || FINM.paint;
  const sel = (k, opts, v) =>
    `<select data-b="${k}">${opts.map(([a, b]) => `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
  const html = `<div class="fp-row">${sel(
    'mode',
    [
      ['side', 'Вся сторона'],
      ['zone', 'Зона']
    ],
    B.mode
  )}${sel(
    'k',
    Object.entries(FINM).map(([k, v]) => [k, v.n]),
    B.k
  )}</div>
    <div class="fp-row">${sel('ral', [['', 'Свой цвет'], ...RAL.map(r => [r[0], r[0] + ' ' + r[1]])], B.ral)}<input type="color" data-b="col" value="${hexOk(B.col) ? B.col : '#f1f0ea'}"></div>
    ${
      M.sys
        ? wpBrushHTML(B, sel)
        : M.panel
          ? `<div class="fp-row">${sel(
              'mount',
              [
                ['flush', 'вровень с отделкой'],
                ['surface', 'накладная']
              ],
              B.mount
            )}${sel('sub', [...Object.keys(SUBF).map(k => [k, 'добор: ' + k]), ['Авто', 'добор: любые листы']], B.sub)}</div>`
          : ''
    }
    ${
      isTileK(B.k)
        ? (() => {
            const tc = { ...tileCfg({ k: B.k }), ...(B.tile && B.tile.k === B.k ? B.tile.v : {}) };
            return `<div class="fp-row">${sel(
              'tfmt',
              TILEF.map(([a, b]) => [`${a}×${b}`, `${a}×${b}`]),
              `${Math.min(tc.w, tc.h)}×${Math.max(tc.w, tc.h)}`
            )}${sel(
              'tj',
              [1, 1.5, 2, 3, 4, 5].map(v => [v, 'шов ' + v + ' мм']),
              tc.j
            )}${sel(
              'tpat',
              [
                ['grid', 'прямая'],
                ['half', 'смещение 1/2'],
                ['third', 'смещение 1/3']
              ],
              tc.pat
            )}</div>`;
          })()
        : ''
    }
    <div class="fp-row">${sel('joint', Object.entries(JOINT), B.joint)}</div>
    ${B.mode === 'zone' ? `<div class="fp-row"><label>низ <input type="number" data-b="z0" value="${+B.z0 || 0}"></label><label>верх <input type="number" data-b="z1" value="${+B.z1 || 0}" title="0 — до верха стены"></label></div>` : ''}
    <div class="hint">${B.mode === 'side' ? 'Щелчок у стороны стены — отделка на всю сторону. Панели ставятся зоной на всю сторону.' : 'Два щелчка вдоль стороны стены (в 3D — два угла зоны прямо на стене). Высота: низ/верх, 0 — до верха.'} Enter / Esc — выход.</div>`;
  const win = openWindow({
    id: 'finpop',
    title: 'Отделка стен',
    float: true,
    size: 's',
    cls: 'finwin',
    body: html,
    onClose: () => {
      const c = commandsState.cmd;
      if (c && c.name === 'finish') endCmd();
    }
  });
  const d = win.el;
  d.querySelectorAll('[data-b]').forEach(
    inp =>
      (inp.onchange = () => {
        const k = inp.dataset.b;
        let v = inp.value;
        if (k === 'tfmt' || k === 'tj' || k === 'tpat') {
          if (!B.tile || B.tile.k !== B.k) B.tile = { k: B.k, v: {} };
          if (k === 'tfmt') {
            const [a, b] = v.split('×').map(Number);
            B.tile.v.w = a;
            B.tile.v.h = b;
          } else if (k === 'tj') B.tile.v.j = parseFloat(v);
          else B.tile.v.pat = v;
          save();
          showFinPop(true);
          return;
        }
        if (k === 'z0' || k === 'z1') v = parseFloat(v) || 0;
        B[k] = v;
        if (k === 'ral') {
          const r = RAL.find(q => q[0] === v);
          if (r) B.col = r[2];
        }
        if (k === 'col') B.ral = '';
        if (k === 'k') {
          const m = FINM[v];
          if (m.col) {
            B.col = m.col;
            B.ral = '';
          }
        }
        save();
        showFinPop(true);
        refreshPrompt();
      })
  );
}
/* ---- wall properties: zones ---- */
export function zonesPanel(w) {
  const zs = w.zones || [];
  if (!zs.length)
    return `<div class="hint">Зон нет. Инструмент «Отделка» (команда ОТД) — покраска стороны целиком или зоны: другой цвет, плитка, панели накладные и вровень.</div>`;
  return zs
    .map((z, i) => {
      const C = zoneCalc(w, z);
      const sel = (k, opts, v) =>
        `<select data-zn="${i}:${k}">${opts.map(([a, b]) => `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
      const num = (k, l) => `<label>${l}<input type="number" data-zn="${i}:${k}" value="${fmt(+z[k] || 0)}"></label>`;
      const calc = C.flush
        ? C.short
          ? `<b class="bad">Не хватает глубины ${fmt(C.short)} мм: снимаемые слои ${fmt(C.R)} мм + отделка ${fmt(C.fb)} мм < панели ${fmt(C.P)} мм — панель выступит. Нужна штроба, толще обшивка или накладной монтаж.</b>`
          : `Снимаем: ${C.removed.map(l => esc(l.m) + ' ' + fmt(l.th)).join(' + ') || '—'}${C.chase ? ` + штроба в основании (${esc(C.chaseL.m)}) ${fmt(C.chase)} мм` : ''} (${fmt(C.R)} мм) + отделка ${fmt(C.fb)} мм − панель ${fmt(C.P)} мм = добор ${fmt(C.gap)} мм → ${C.subs.length ? C.subs.map(x => esc(x[0])).join(' + ') : 'без подложки'}${C.rest ? ` · остаток ${fmt(C.rest)} мм — клей/монтажный слой` : ''}`
        : C.M.sys
          ? wpCalcText(z, C)
          : C.M.panel
            ? `Накладная: чистовая плоскость +${fmt(C.P)} мм от стены`
            : `Слой ${fmt(C.P)} мм`;
      return `<div class="zone"><div class="zh"><b>${i + 1}. ${esc(C.M.n)}</b> · сторона ${z.side > 0 ? 'А' : 'Б'} · ${fmt(z.x1 - z.x0)}×${fmt(z.z1 - z.z0)} · ${fmtNum(zoneArea(w, z), 2)} м²<button class="x" data-zn="${i}:del" title="Удалить зону">×</button></div>
      <div class="zg">${sel(
        'k',
        Object.entries(FINM).map(([k, v]) => [k, v.n]),
        z.k
      )}${sel('ral', [['', 'Свой цвет'], ...RAL.map(r => [r[0], r[0] + ' ' + r[1]])], z.ral)}<input type="color" data-zn="${i}:col" value="${hexOk(z.col) ? z.col : '#e0ddd6'}">${sel(
        'side',
        [
          [1, 'сторона А'],
          [-1, 'сторона Б']
        ],
        z.side
      )}
      ${num('x0', 'от')}${num('x1', 'до')}${num('z0', 'низ')}${num('z1', 'верх')}${zoneOptsHTML(
        z,
        C,
        sel,
        num
      )}${sel('joint', Object.entries(JOINT), z.joint || 'none')}${sel(
        'wrap',
        [
          ['1', 'на скругления'],
          ['0', 'только стена']
        ],
        z.wrap === false ? '0' : '1'
      )}</div>${C.M.panel && !isTileK(z.k) ? panelLayoutHTML(w, z, i) : ''}
      ${isTileK(z.k) ? tilePanel(w, z, i) : `<div class="zc">${calc}</div>`}${surfPanel(z, i, sel)}</div>`;
    })
    .join('');
}
/** Thickness / mounting / system fields of a zone row of the wall properties (a string of ready markup). */
function zoneOptsHTML(z, C, sel, num) {
  if (isTileK(z.k)) return '';
  if (C.M.sys) return wpSelHTML(z, sel, num);
  if (!C.M.panel) return '';
  const mount = sel(
    'mount',
    [
      ['flush', 'вровень'],
      ['surface', 'накладная']
    ],
    z.mount
  );
  const sub =
    z.mount === 'flush'
      ? sel('sub', [...Object.keys(SUBF).map(k => [k, 'добор: ' + k]), ['Авто', 'добор: любые']], z.sub || 'Фанера')
      : '';
  return num('th', 'толщина') + mount + sub;
}
/** System choice and orientation of a wall-panel zone (the kind and the mounting come from the system). */
function wpSelHTML(z, sel, num) {
  const S = wpSys(z);
  return (
    sel(
      'sys',
      WP_SYS.map(q => [q.id, `${WP_KINDS[q.kind]} · ${q.n} · ${q.mount ? WP_MOUNTS[q.mount].n : 'монтаж: уточнить'}`]),
      S.id
    ) +
    sel(
      'orient',
      [
        ['v', 'панели вертикально'],
        ['h', 'панели горизонтально']
      ],
      z.orient || 'v'
    ) +
    num('th', 'толщина панели') +
    (wpNeedsBatten(S) ? num('bt', 'обрешётка, мм') + num('bstep', 'шаг обрешётки') + num('bw', 'рейка, ширина') : '')
  );
}
/** Brush row of the finishing tool for wall panels: the system and the orientation. */
function wpBrushHTML(B, sel) {
  const sys = sel(
    'sys',
    WP_SYS.map(q => [q.id, WP_KINDS[q.kind] + ' · ' + q.n]),
    B.sys || WP_SYS[0].id
  );
  const or = sel(
    'orient',
    [
      ['v', 'вертикально'],
      ['h', 'горизонтально']
    ],
    B.orient || 'v'
  );
  return '<div class="fp-row">' + sys + or + '</div>';
}
/** The offset of a wall-panel zone from the wall (panel + battens) and what the system leaves to be clarified. */
function wpCalcText(z, C) {
  const S = wpSys(z),
    u = wpUnknown(S);
  return `Отступ от стены ${fmt(C.P)} мм = панель ${fmt(C.pt)}${C.bt ? ` + обрешётка ${fmt(C.bt)}` : ''}${u.length ? ` · <b class="bad">уточнить: ${esc(u.join(', '))}</b>` : ''}`;
}
/** Panel layout of a zone: size, joint, alignment, bending on curves. */
function panelLayoutHTML(w, z, i) {
  const D = { ...(PANEL_DEF[z.k] || {}), ...wpDims(z) };
  const sel = (k, opts, v) =>
    `<select data-zn="${i}:${k}">${opts.map(([a, b]) => `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
  const num = (k, l, v, t) =>
    `<label title="${esc(t || '')}">${l}<input type="number" data-zn="${i}:${k}" value="${fmt(v)}"></label>`;
  const P = zonePanels(w, z);
  const bend = zoneBend(z);
  return `<div class="zh"><b>Раскладка панелей</b></div><div class="zg">${num('pw', 'ширина', +z.pw > 50 ? +z.pw : D.pw, 'Ширина панели вдоль стены, мм')}${num('ph', 'высота', +z.ph > 50 ? +z.ph : D.ph || 0, 'Высота панели, мм; 0 — на всю высоту зоны')}${num('pg', 'шов', z.pg != null ? +z.pg : D.pg || 0, 'Шов между панелями, мм')}${sel(
    'palign',
    [
      ['center', 'от центра'],
      ['start', 'от начала'],
      ['end', 'от конца']
    ],
    z.palign || 'center'
  )}${sel(
    'bend',
    [
      ['smooth', 'гнутая (гладко)'],
      ['seg', 'сегментами']
    ],
    bend
  )}${bend === 'seg' ? num('segw', 'сегмент', zoneSegW(z), 'Ширина сегмента на скруглении и дуге, мм') : ''}</div><div class="zc">${P.full} целых + ${P.cut} подрезанных · по развёртке ${fmt(P.len)} мм${bend === 'seg' ? ' · на скруглениях — плоскими сегментами' : ''}</div>`;
}
/** Row of the surface of a zone (finish; the grain of a veneer) for the panel: plaster, veneer, panels and paint have a finish in 3D. */
function surfPanel(z, i, sel_) {
  if (isTileK(z.k)) return '';
  const fo = Object.entries(FIN_MODES).map(([k, v]) => [k, 'поверхность: ' + v.n.toLowerCase()]);
  const cur = surfFin(z.fin, (zoneSurfDesc(z) || {}).k);
  return `<div class="zg">${sel_('fin', fo, cur)}${
    z.k === 'veneer'
      ? sel_(
          'grain',
          [
            ['v', 'волокно вертикально'],
            ['h', 'волокно горизонтально']
          ],
          z.grain === 'h' ? 'h' : 'v'
        )
      : ''
  }</div>`;
}
export function bindZones(el, w) {
  el.querySelectorAll('[data-zn]').forEach(inp => {
    const [i, k] = inp.dataset.zn.split(':');
    const z = (w.zones || [])[+i];
    if (!z) return;
    const ev = inp.tagName === 'BUTTON' ? 'onclick' : 'onchange';
    inp[ev] = () => {
      pushUndo();
      if (k === 'del') {
        w.zones.splice(+i, 1);
        changed();
        return;
      }
      let v = inp.value;
      if (k.startsWith('tile.')) {
        const kk = k.slice(5);
        z.tile = Object.assign(tileCfg(z), z.tile || {});
        if (kk === 'fmt') {
          if (v !== 'custom') {
            const [a, b] = v.split('×').map(Number);
            z.tile.w = a;
            z.tile.h = b;
          }
        } else
          z.tile[kk] = ['w', 'h', 't', 'glue', 'j', 'kerf', 'waste', 'minCut'].includes(kk) ? parseFloat(v) || 0 : v;
        if (kk === 'ax' && v === 'pt' && !isFinite(+z.tile.px)) z.tile.px = (z.x0 + z.x1) / 2;
        if (kk === 'ay' && v === 'pt' && !isFinite(+z.tile.pz)) z.tile.pz = z.z0;
        z.th = +z.tile.t + +z.tile.glue;
        changed();
        return;
      }
      if (k === 'wrap') {
        z.wrap = v === '1';
        changed();
        return;
      }
      if (['x0', 'x1', 'z0', 'z1', 'th', 'side', 'pw', 'ph', 'pg', 'segw'].includes(k)) v = parseFloat(v);
      if (!['ral', 'col', 'k', 'mount', 'sub', 'joint', 'palign', 'bend', 'fin', 'grain'].includes(k) && !isFinite(v))
        if (['x0', 'x1', 'z0', 'z1', 'th', 'side', 'pw', 'ph', 'pg', 'segw', 'bt', 'bstep', 'bw'].includes(k))
          v = parseFloat(v);
      if (!['ral', 'col', 'k', 'mount', 'sub', 'joint', 'palign', 'bend', 'sys', 'orient'].includes(k) && !isFinite(v))
        return;
      z[k] = v;
      if (k === 'ral') {
        const r = RAL.find(q => q[0] === v);
        if (r) z.col = r[2];
      }
      if (k === 'col') z.ral = '';
      if (k === 'k') {
        const M = FINM[v];
        z.th = M.th;
        if (!M.panel) z.mount = 'surface';
        else if (z.mount !== 'surface') z.mount = 'flush';
        if (M.col) {
          z.col = M.col;
          z.ral = '';
        }
      }
      // another system / orientation: the layout sizes and the thickness come from the system again
      if (k === 'sys' || k === 'orient') {
        delete z.pw;
        delete z.ph;
        delete z.pg;
        const S = wpSys(z);
        if (k === 'sys' && S && S.th > 0) z.th = S.th;
      }
      if (k === 'k' && (FINM[v] || {}).sys) {
        z.sys = z.sys || WP_SYS[0].id;
        z.orient = z.orient || 'v';
        z.mount = 'surface';
        const S = wpSys(z);
        if (S && S.th > 0) z.th = S.th;
      }
      if (z.x0 > z.x1) [z.x0, z.x1] = [z.x1, z.x0];
      if (z.z0 > z.z1) [z.z0, z.z1] = [z.z1, z.z0];
      changed();
    };
  });
}
