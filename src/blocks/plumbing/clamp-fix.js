/**
 * blocks/plumbing/clamp-fix
 *
 * Fixing of the sewer pipes: to what surface a clamp is fixed (a wall / the slab over the pipe / nothing), where the nut socket of the clamp looks, the threaded rod between
 * the clamp and the surface, the size of the clamp (sewClampGap), the global switch «Хомуты» (S.x.clamps). Pure geometry: it does not know the pipe network.
 */
import { S, documentState } from '../../core/document.js';
import { inPoly } from '../../core/geom.js';
import { changed } from '../../core/history.js';
import { xInit } from '../../core/model-api.js';
import { query } from '../../core/query.js';
import { lvCur, lvNeighbour, rlinkLevels, wallInfo, wallLiningPolys } from '../building/index.js';

/* ---- settings: S.x.clamps = { on, gap, maxRod, floorTol, stock, rod } ---- */
/** Defaults of the settings of the clamps (the document keeps only what differs). */
const CLAMP_DEF = { on: true, gap: true, maxRod: 1000, floorTol: 100, stock: 1000, rod: 'M8' };
/**
 * The settings of the clamps of the document with the defaults: on (show and count the clamps), gap (the size of a clamp is still checked when they are off), maxRod (the longest rod with its allowance, mm),
 * floorTol (a pipe whose bottom is lower than this over the floor lies on the floor: no clamps), stock (the length of a rod stock, 1000 / 2000 mm), rod (M8 / M10).
 */
export function clampCfg() {
  const c = (S.x && S.x.clamps) || {};
  return {
    on: c.on !== false,
    gap: c.gap !== false,
    maxRod: c.maxRod > 50 ? +c.maxRod : CLAMP_DEF.maxRod,
    floorTol: c.floorTol >= 0 ? +c.floorTol : CLAMP_DEF.floorTol,
    stock: c.stock === 2000 ? 2000 : 1000,
    rod: c.rod === 'M10' ? 'M10' : 'M8'
  };
}
/**
 * Switches the clamps of the whole document on / off (S.x.clamps.on): off — the clamps, the rods and the plates are neither drawn nor counted. Returns the new state.
 * The size of a clamp is still checked while off, if clamps.gap is on.
 */
export function clampToggle() {
  xInit();
  S.x.clamps = { ...(S.x.clamps || {}), on: !clampCfg().on };
  changed();
  return S.x.clamps.on;
}
/** Are the clamps of the pipe e shown and counted: the switch of the document and the property «Хомуты» of the pipe (sclon = '0' — off). */
export const clampsOn = e => clampCfg().on && !(e && e.sclon === '0');
/** The way of fixing of a pipe or a riser: 'auto' (default), 'wall', 'ceil' or 'none' (the property sat). */
export const clampMode = e => (e && ['wall', 'ceil', 'none'].includes(e.sat) ? e.sat : 'auto');

/* ---- the size of a clamp ---- */
// distance from the axis of the pipe to the top of the nut of POLO-CLIP along «up» of the model (the end of the socket), mm, by DN; the data of the models (tools/gen-polokal.js)
const TOP_PK = { 40: 40.7, 50: 48.3, 90: 78.5, 110: 89.2 };
const TOP_HS = { 90: 78.5, 110: 77.9 };
// the parametric clamp «Хомут с резиновым уплотнением»: the collar is r + 3.5 thick, the lug with the nut sticks out 16 mm over it
const PP_COLLAR = 3.5,
  PP_LUG = 16;
/** The distance from the axis of the pipe to the end of the socket of a clamp, mm. opts: ser ('polokal' | 'pp'), clip ('m8' | 'm10' | 'hs'). */
export function clampTop(d, opts) {
  const o = opts || {};
  if (o.ser === 'polokal' && TOP_PK[d]) return o.clip === 'hs' && TOP_HS[d] ? TOP_HS[d] : TOP_PK[d];
  return d / 2 + PP_COLLAR + PP_LUG;
}
/**
 * The least distance from the axis of a pipe Ø d to the surface (a wall, the slab) at which the clamp with its nut socket does not go into the surface, mm (a whole number, up). By the size of the
 * model POLO-CLIP for the series polokal (opts.ser = 'polokal'; opts.clip 'hs' — the quiet clamp), by the parametric clamp for the series pp. A generator of a sewer keeps a lay at least
 * this far from a wall that the lay is fixed to.
 */
export function sewClampGap(d, opts) {
  return Math.ceil(clampTop(+d, opts) - 1e-6);
}
/** The least distance from the axis to a wall beside the pipe at which the ring of the clamp (the socket is turned away) does not touch the wall, mm. */
export const clampRingGap = d => Math.ceil(d / 2 + PP_COLLAR + 0.5);

/* ---- the surfaces ---- */
/**
 * The underside of the slab over the current level in its coordinates (the floor of the level is 0), mm: the slab of the upper level, or by the height of this level. With a point
 * (x, y) a ceiling slab of the level («Плита потолка», role 'ceil') over that point counts: its underside is z − th.
 */
function slabUnderside(x, y) {
  if (x != null)
    for (const e of query('slab'))
      if (e.role === 'ceil' && e.pts && e.pts.length > 2 && inPoly({ x, y }, e.pts) && e.z - (e.th || 200) > 0)
        return e.z - (e.th || 200);
  const lv = lvCur(),
    up = lvNeighbour(lv.id, 1);
  if (up) return rlinkLevels(lv, up).slabBot;
  return (lv.h || (S.ceil || 2700) + 300) + (lv.top ?? -80) - (lv.slab || 200);
}
/**
 * The plan outlines of all walls of the current level (the faces a clamp may be fixed to). A wall with a lining (wallLiningPolys: a frame
 * standing off its base with a free gap — Knauf С625 / С623, a build-up) is split into its base and its linings; its free gaps are kept
 * apart: a pipe there is not «in the wall», it is fixed to the base. { polys: [poly] (all bodies), lined: [{ gaps: [poly], linings: [poly] }] }.
 */
const wallPolys = () => {
  const polys = [],
    lined = [];
  for (const w of query('wall')) {
    const I = wallInfo(w);
    if (!I || !I.poly || I.poly.length < 3) continue;
    const LP = wallLiningPolys(w);
    if (!LP) {
      polys.push(I.poly);
      continue;
    }
    for (const p of LP.solid) polys.push(p);
    for (const l of LP.linings) polys.push(l.poly);
    lined.push({ gaps: LP.gaps, linings: LP.linings.map(l => l.poly) });
  }
  return { polys, lined };
};
let WMEMO = null;
/** The outlines of the walls of the open level (wallPolys; memo by the version of the document). */
function walls() {
  const k = documentState.docVer + '|' + (S.ents && S.ents.length);
  if (!WMEMO || WMEMO.k !== k) WMEMO = { k, v: wallPolys() };
  return WMEMO.v;
}
/** Distance along the ray from (x, y) in the direction (dx, dy) (a unit vector) to the first edge of the polygons, or Infinity. */
function wallRayHit(x, y, dx, dy, polys) {
  let best = Infinity;
  for (const poly of polys)
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      const ex = b.x - a.x,
        ey = b.y - a.y;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((a.x - x) * ey - (a.y - y) * ex) / den;
      const s = ((a.x - x) * dy - (a.y - y) * dx) / den;
      if (t > 0.01 && s >= 0 && s <= 1 && t < best) best = t;
    }
  return best;
}
/** Distance to the nearest wall in the plan and the unit direction to it: { t, v: [dx, dy] } or null. */
function nearestWall(x, y, polys) {
  let best = null;
  for (const poly of polys)
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      const ex = b.x - a.x,
        ey = b.y - a.y,
        l2 = ex * ex + ey * ey;
      const s = l2 ? Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / l2)) : 0;
      const qx = a.x + ex * s,
        qy = a.y + ey * s,
        t = Math.hypot(qx - x, qy - y);
      if (t > 0.01 && (!best || t < best.t)) best = { t, v: [(qx - x) / t, (qy - y) / t] };
    }
  return best;
}
/**
 * The linings whose free gap holds the point (x, y): a clamp of a pipe there is not fixed to them — they stand off the base, the clamp goes
 * to the base behind the gap. [poly].
 */
const gapLinings = (x, y) => walls().lined.flatMap(L => (L.gaps.some(g => inPoly({ x, y }, g)) ? L.linings : []));

/** Below this distance from the socket to the surface a clamp is screwed straight on, without a rod, mm. */
export const DIRECT_MAX = 20;
/**
 * The fixing of one clamp: the point p = [x, y, z] of the axis, the unit direction u of the pipe, d the diameter, o: top (the end of the socket from the axis, clampTop), mode (clampMode).
 * Returns { kind: 'wall' | 'ceil' | 'floor' | 'none' | 'far', dir (the unit vector from the axis to the surface, where the socket looks), t (axis → surface), rod (socket → surface, mm),
 * direct (screwed on, no rod), side (distance to the nearest wall beside the pipe, mm, or Infinity) }. 'floor' — the pipe lies on the floor / in the screed or in a wall: no clamps;
 * 'far' — the surface is beyond the longest rod (the clamp is counted, no rod).
 */
export function clampSurface(p, u, d, o) {
  const cfg = clampCfg(),
    top = o.top,
    mode = o.mode || 'auto',
    r = d / 2;
  const res = { kind: 'none', dir: [0, 0, 1], t: 0, rod: 0, direct: false, side: Infinity };
  if (mode === 'none') return res;
  const W = walls(),
    polys = W.polys;
  const vertical = Math.abs(u[2]) >= 0.7;
  if (polys.some(poly => inPoly({ x: p[0], y: p[1] }, poly)) && mode === 'auto') return { ...res, kind: 'floor' };
  if (mode === 'auto' && !vertical && p[2] - r <= cfg.floorTol) return { ...res, kind: 'floor' };
  // a pipe in the free gap of a lining: the lining is not a support (the ring still must clear it), the clamp goes to the base
  const skip = gapLinings(p[0], p[1]);
  const fixPolys = skip.length ? polys.filter(q => !skip.includes(q)) : polys;
  /** @type {{kind:string,dir:number[],t:number}[]} */
  const cand = [];
  if (vertical) {
    const nw = nearestWall(p[0], p[1], fixPolys);
    if (nw) cand.push({ kind: 'wall', dir: [nw.v[0], nw.v[1], 0], t: nw.t });
    const ns = skip.length ? nearestWall(p[0], p[1], polys) : nw;
    if (ns) res.side = ns.t;
  } else {
    const l = Math.hypot(u[0], u[1]) || 1;
    const n = [-u[1] / l, u[0] / l];
    for (const sg of [1, -1]) {
      const t = wallRayHit(p[0], p[1], n[0] * sg, n[1] * sg, polys);
      if (t < Infinity) {
        res.side = Math.min(res.side, t);
        // the first face along the ray belongs to a lining of the gap: no support on this side
        const tf = skip.length ? wallRayHit(p[0], p[1], n[0] * sg, n[1] * sg, fixPolys) : t;
        if (tf <= t + 0.01) cand.push({ kind: 'wall', dir: [n[0] * sg, n[1] * sg, 0], t });
      }
    }
    const sb = slabUnderside(p[0], p[1]);
    if (sb > p[2]) cand.push({ kind: 'ceil', dir: [0, 0, 1], t: sb - p[2] });
  }
  // the axis nearer to a wall face than the radius: the pipe is in a chase of the wall — no clamps
  if (mode === 'auto' && res.side < r - 0.5) return { ...res, kind: 'floor' };
  const pool = cand.filter(c => mode === 'auto' || c.kind === mode);
  if (!pool.length) return { ...res, kind: 'far', dir: vertical ? [1, 0, 0] : [0, 0, 1], t: Infinity, rod: Infinity };
  pool.sort((a, b) => a.t - b.t);
  const c = pool[0],
    rod = c.t - top;
  const far = rodLen(rod) > cfg.maxRod;
  return {
    ...res,
    kind: far ? 'far' : c.kind,
    dir: c.dir,
    t: c.t,
    rod: far ? rod : Math.max(0, rod),
    direct: !far && rod < DIRECT_MAX,
    fixKind: c.kind
  };
}

/**
 * The distance from the point p = [x, y, z] of the level along the unit direction dir to the surface a clamp set by hand is fixed to: the first wall face
 * along the horizontal part of dir, or the underside of the slab when dir looks up (|dz| over 0.7). Returns { t, kind: 'wall' | 'ceil' } or
 * { t: Infinity, kind: 'far' } when nothing is met.
 */
export function clampRay(p, dir) {
  if (dir[2] > 0.7) {
    const sb = slabUnderside(p[0], p[1]);
    return sb > p[2] ? { t: (sb - p[2]) / dir[2], kind: 'ceil' } : { t: Infinity, kind: 'far' };
  }
  const l = Math.hypot(dir[0], dir[1]);
  if (l < 0.3) return { t: Infinity, kind: 'far' };
  const t = wallRayHit(p[0], p[1], dir[0] / l, dir[1] / l, walls().polys);
  return t < Infinity ? { t: t / l, kind: 'wall' } : { t: Infinity, kind: 'far' };
}

/* ---- the rods ---- */
/** Allowance of a rod over the distance socket → surface, mm: into the nut socket of the clamp 15 and into the anchor 25 (common practice, no source of a maker). */
const ROD_ALLOW = 40;
/** The length of the rod for a distance socket → surface, mm (up to 10 mm). */
export const rodLen = rod => Math.ceil((rod + ROD_ALLOW) / 10) * 10;
/**
 * Cutting of rods of the given lengths from stock rods of the length stock (first fit, longest first): the number of stock rods.
 */
function rodStocks(lens, stock) {
  const bins = [];
  let n = 0;
  for (const l of lens.slice().sort((a, b) => b - a)) {
    if (l > stock) {
      n += Math.ceil(l / stock);
      continue;
    }
    const b = bins.find(x => x >= l);
    if (b == null) bins.push(stock - l);
    else bins[bins.indexOf(b)] = b - l;
  }
  return bins.length + n;
}

/* ---- 3D of the rod ---- */
/**
 * Draws what joins a clamp to the surface (item of pipeClampFix: dir — to the surface, t — the axis → surface, direct): the threaded rod (M8 / M10) from the nut socket to the anchor
 * with the nut at the clamp and the anchor sleeve at the surface (the thread is a micro detail: lod 'n'), or, for a short distance (direct), a screw through the socket. p — the point of
 * the axis, top — the end of the socket from the axis. Nothing for 'far' (no support in reach) and 'plain'.
 */
export function drawClampRod(mb, p, item, top) {
  if (!item || (item.kind !== 'wall' && item.kind !== 'ceil')) return;
  const d = item.dir,
    at = k => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
  const m10 = (item.thr || clampCfg().rod) === 'M10',
    r = m10 ? 5 : 4,
    col = '#b9c0c6';
  mb.tag(item.direct ? 'Шурупы крепления хомутов' : `Шпильки ${m10 ? 'M10' : 'M8'}`);
  if (item.direct) {
    mb.tube(at(top - 10), at(item.t), r - 0.5, '#8d949b', 10);
    mb.tube(at(top), at(top + 2), r + 4.5, '#8d949b', 10);
    return;
  }
  mb.tube(at(top - 12), at(item.t), r, col, 10);
  mb.tube(at(top), at(top + 6.5), r + 3.4, '#98a0a7', 6);
  mb.tube(at(item.t - 12), at(item.t), r + 1.6, '#8a9299', 10);
  mb.lod('n');
  const lo = top + 9,
    hi = item.t - 14;
  const step = Math.max(10, (hi - lo) / 90);
  for (let k = lo; k < hi; k += step) mb.tube(at(k), at(Math.min(hi, k + 2.4)), r + 0.6, '#aab1b7', 8);
  mb.lod('');
}

/* ---- specification ---- */
/**
 * The specification rows of the rods of the clamps of items fx (pipeClampFix): rods cut from stock rods (the rows «Шпилька резьбовая M8, оцинк., хлыст 1 м», pieces after cutting), the anchors
 * «Анкер-цанга M8» for the ceiling; to a wall (and where the clamp is screwed straight on) the hanger bolts «Шпилька-шуруп M8×L» by length. The names are common ones (no article of a maker; the
 * lengths and the allowance are common practice, no source attached). [{ key, name, u, q }].
 */
export function clampRodRows(fx) {
  const cfg = clampCfg(),
    out = [];
  const bolts = new Map(),
    cut = new Map(),
    anch = new Map();
  for (const c of fx) {
    if (c.kind !== 'wall' && c.kind !== 'ceil') continue;
    const thr = c.thr || cfg.rod,
      L = rodLen(c.rod);
    if (c.kind === 'wall' || c.direct) {
      const k = thr + '×' + L;
      bolts.set(k, (bolts.get(k) || 0) + 1);
    } else {
      if (!cut.has(thr)) cut.set(thr, []);
      cut.get(thr).push(L);
      anch.set(thr, (anch.get(thr) || 0) + 1);
    }
  }
  for (const [k, q] of bolts)
    out.push({ key: 'ksbolt' + k, name: `Шпилька-шуруп ${k.replace('×', '×')} мм, оцинк.`, u: 'шт', q });
  for (const [thr, lens] of cut) {
    out.push({
      key: 'ksrod' + thr + cfg.stock,
      name: `Шпилька резьбовая ${thr}, оцинк., хлыст ${cfg.stock / 1000} м (по раскрою)`,
      u: 'шт',
      q: rodStocks(lens, cfg.stock)
    });
    out.push({ key: 'ksanc' + thr, name: `Анкер-цанга ${thr}`, u: 'шт', q: anch.get(thr) });
  }
  return out;
}
