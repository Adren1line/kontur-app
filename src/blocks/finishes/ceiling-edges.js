/**
 * blocks/finishes/ceiling-edges
 *
 * What lies along the edges of a ceiling, and what follows from it:
 *  - corners of the outline: rounded, chamfered or notched (a quarter-circle cut out of an outer corner);
 *  - shadow gaps (ceiling shadow profile along the edge): the sheet stops short of the wall by the gap;
 *  - edge runs: against a wall, against another ceiling, along a niche (a curtain rail cut out of the ceiling) or free;
 *  - boards: a free edge rises to the slab (the gap above the ceiling is closed), a step between two ceilings is
 *    closed from the lower to the higher plane (by the plasterboard ceiling of the pair, else by the lower one);
 *  - niche: its edge gets a board of the niche depth, up to the top of the niche (the highest of the ceilings it touches
 *    plus the depth, never over the slab); a hidden rail in a stretch ceiling has no board (its profile closes the edge);
 *  - joint frame: plasterboard ceilings that touch form one frame for the count (no perimeter profile along the
 *    joint, sheets cut together), unless a ceiling is set to be a separate construction.
 */
import { S, documentState } from '../../core/document.js';
import { P, add, clamp, dist, dot, inPoly, mul, nrm, sub } from '../../core/geom.js';
import { query } from '../../core/query.js';
import { ceilFrameEdges, ceilOutline, ceilTh, opInfo, prismL, wallInfo } from '../building/index.js';
import { fgProf, fgSeat } from './fergipps.js';

export const CEIL_CORN = { none: 'Без обработки', round: 'Скругление', chamfer: 'Фаска', notch: 'Обратная выборка' };
export const CEIL_CORN_IN = { none: 'Без обработки', round: 'Скругление', chamfer: 'Фаска' };
/** Corner modes of a ceiling (old projects: rOut / rIn were radii of rounding). */
export function ceilCornerCfg(e) {
  return {
    out: CEIL_CORN[e.cOut] ? e.cOut : +e.rOut > 0 ? 'round' : 'none',
    rOut: +e.rOut || 0,
    in: CEIL_CORN_IN[e.cIn] ? e.cIn : +e.rIn > 0 ? 'round' : 'none',
    rIn: +e.rIn || 0
  };
}
/**
 * Outline with its corners worked: {pts, curved (m of curved edge)}. Convex (outer) corners take cOut, concave
 * (inner) ones cIn; r — the radius, the chamfer leg or the notch radius.
 */
export function ceilCorners(pts, cfg) {
  const n = pts.length;
  if (n < 3 || ((cfg.out === 'none' || !cfg.rOut) && (cfg.in === 'none' || !cfg.rIn))) return { pts, curved: 0 };
  let A = 0;
  for (let i = 0; i < n; i++) A += pts[i].x * pts[(i + 1) % n].y - pts[(i + 1) % n].x * pts[i].y;
  const sg = Math.sign(A) || 1;
  const out = [];
  let curved = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n],
      v = pts[i],
      b = pts[(i + 1) % n];
    const la = dist(a, v),
      lb = dist(v, b);
    if (la < 1 || lb < 1) {
      out.push(v);
      continue;
    }
    const ua = mul(sub(a, v), 1 / la),
      ub = mul(sub(b, v), 1 / lb);
    const cr = (v.x - a.x) * (b.y - v.y) - (v.y - a.y) * (b.x - v.x);
    const convex = Math.sign(cr) === sg;
    const mode = convex ? cfg.out : cfg.in,
      r0 = convex ? cfg.rOut : cfg.rIn;
    const phi = Math.acos(clamp(dot(ua, ub), -1, 1)); // interior angle at a convex corner
    if (mode === 'none' || !(r0 > 0) || phi > Math.PI - 0.02 || phi < 0.02) {
      out.push(v);
      continue;
    }
    const lim = Math.min(la, lb) / 2;
    if (mode === 'chamfer') {
      const r = Math.min(r0, lim);
      out.push(add(v, mul(ua, r)), add(v, mul(ub, r)));
      continue;
    }
    if (mode === 'notch') {
      // a quarter (or other) circle centred in the corner, cut into the ceiling
      const r = Math.min(r0, lim);
      const a0 = Math.atan2(ua.y, ua.x);
      let a1 = Math.atan2(ub.y, ub.x);
      let dA = a1 - a0;
      while (dA > Math.PI) dA -= 2 * Math.PI;
      while (dA < -Math.PI) dA += 2 * Math.PI;
      const k = Math.max(4, Math.ceil(Math.abs(dA) / 0.12));
      for (let j = 0; j <= k; j++) {
        const t = a0 + (dA * j) / k;
        out.push(P(v.x + Math.cos(t) * r, v.y + Math.sin(t) * r));
      }
      curved += (Math.abs(dA) * r) / 1000;
      continue;
    }
    // round: tangent arc
    const tl = Math.min(r0 / Math.tan(phi / 2), lim);
    const r = tl * Math.tan(phi / 2);
    const bis = nrm(add(ua, ub));
    const c = add(v, mul(bis, r / Math.sin(phi / 2)));
    const t1 = add(v, mul(ua, tl)),
      t2 = add(v, mul(ub, tl));
    const s0 = Math.atan2(t1.y - c.y, t1.x - c.x);
    let dA = Math.atan2(t2.y - c.y, t2.x - c.x) - s0;
    while (dA > Math.PI) dA -= 2 * Math.PI;
    while (dA < -Math.PI) dA += 2 * Math.PI;
    const k = Math.max(4, Math.ceil(Math.abs(dA) / 0.12));
    for (let j = 0; j <= k; j++) {
      const t = s0 + (dA * j) / k;
      out.push(P(c.x + Math.cos(t) * r, c.y + Math.sin(t) * r));
    }
    curved += (Math.abs(dA) * r) / 1000;
  }
  return { pts: out, curved };
}
/** The gap a shadow profile leaves between the wall and the sheet: the fin of a library section (Fergipps), else the property of the ceiling. */
const shadowGapOf = (e, t) => {
  const p = fgProf(t);
  return p && p.seat ? fgSeat(t, p) : +e.shadowGap || 10;
};
/** The shadow profile (kind shadowC) that runs along more than half of the edge a→b of a ceiling, or undefined. */
function shadowTrimAt(a, b, trims, tol = 40) {
  const L = dist(a, b);
  if (L <= 50) return undefined;
  const u = mul(sub(b, a), 1 / L);
  return trims.find(t => {
    const tp = t.closed ? [...t.pts, t.pts[0]] : t.pts;
    for (let k = 0; k + 1 < tp.length; k++) {
      const p = tp[k],
        q = tp[k + 1];
      const lq = dist(p, q);
      if (lq < 50) continue;
      const v = mul(sub(q, p), 1 / lq);
      if (Math.abs(u.x * v.y - u.y * v.x) > 0.03) continue;
      const dd = Math.abs((p.x - a.x) * u.y - (p.y - a.y) * u.x);
      if (dd > tol) continue;
      const t0 = dot(sub(p, a), u),
        t1 = dot(sub(q, a), u);
      if (Math.min(L, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1)) > L * 0.5) return true;
    }
    return false;
  });
}
/** The shadow profiles of the ceiling drawn in the project (trims of the kind shadowC with a line). */
const shadowTrims = () => S.ents.filter(t => t.type === 'trim' && t.kind === 'shadowC' && t.pts && t.pts.length > 1);
/**
 * The library profile that holds the edge a→b of a sheet (the edge after the gap): { back } — how far from the edge the body of the profile
 * goes over the sheet, mm; null — no such profile. The perimeter track is not needed there (the profile is fixed to the wall or by angles).
 */
export function ceilEdgeProfile(a, b) {
  const t = shadowTrimAt(
    a,
    b,
    shadowTrims().filter(x => fgProf(x)),
    46
  );
  const p = t && fgProf(t);
  return p ? { back: p.slot ? p.bb[1] - p.seat : 0, slot: p.slot } : null;
}
/**
 * Edges along which a ceiling shadow profile runs move inward by the gap (the sheet stops short of the wall).
 * Returns the outline (same vertex count) or the input.
 */
export function ceilShadowGaps(e, pts) {
  const trims = shadowTrims();
  if (!trims.length || pts.length < 3) return pts;
  const n = pts.length;
  let A = 0;
  for (let i = 0; i < n; i++) A += pts[i].x * pts[(i + 1) % n].y - pts[(i + 1) % n].x * pts[i].y;
  const off = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    const L = dist(a, b);
    const t = L > 50 ? shadowTrimAt(a, b, trims) : null;
    off.push(t ? shadowGapOf(e, t) : 0);
  }
  if (!off.some(Boolean)) return pts;
  const lines = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    const u = nrm(sub(b, a));
    const inw = A > 0 ? P(-u.y, u.x) : P(u.y, -u.x);
    lines.push({ p: add(a, mul(inw, off[i])), u });
  }
  const res = [];
  for (let i = 0; i < n; i++) {
    const L1 = lines[(i - 1 + n) % n],
      L2 = lines[i];
    const den = L1.u.x * L2.u.y - L1.u.y * L2.u.x;
    if (Math.abs(den) < 1e-6) {
      res.push(L2.p);
      continue;
    }
    const t = ((L2.p.x - L1.p.x) * L2.u.y - (L2.p.y - L1.p.y) * L2.u.x) / den;
    res.push(add(L1.p, mul(L1.u, t)));
  }
  return res;
}

/* ---------- edge runs ---------- */
const CE = { ver: -1, m: new Map() };
const ceilTopOf = e => (+e.z || 0) + (e.kind === 'gkl' ? ceilTh(e) : 0);
/** Top of the space over a ceiling: the slab bottom (z + gap). */
const ceilSlabZ = e => (+e.z || 0) + Math.max(0, +e.gap || 0);
/** Top of a niche: the highest of the ceilings that touch it plus its depth. */
export function nicheTop(cu, depth) {
  let z = -Infinity;
  for (const o of query('ceil', o => o.pts && o.pts.length > 2))
    if (ceilFrameEdges(o).some(f => f.cu === cu)) z = Math.max(z, +o.z || 0);
  return z + depth;
}
/** True when a ceiling takes the niche of the curtain rail with this id (a board of a plasterboard ceiling closes it). */
export function ceilNicheTaken(cu) {
  return query('ceil', o => o.kind === 'gkl' && o.pts && o.pts.length > 2).some(o =>
    ceilFrameEdges(o).some(f => f.cu === cu && f.kind === 'gkl')
  );
}
/**
 * Runs along the outline of a ceiling: [{a, b, len, kind: 'wall' | 'ceil' | 'niche' | 'free', o (the other ceiling),
 * z0, z1 (a board to draw, z0 = z1 when none), joint (the other ceiling shares the frame)}].
 */
function ceilRuns(e) {
  if (CE.ver !== documentState.docVer) {
    CE.ver = documentState.docVer;
    CE.m = new Map();
  }
  if (CE.m.has(e.id)) return CE.m.get(e.id);
  const res = [];
  CE.m.set(e.id, res);
  const pts = ceilOutline(e);
  if (!pts || pts.length < 3) return res;
  const n = pts.length;
  let A = 0;
  for (let i = 0; i < n; i++) A += pts[i].x * pts[(i + 1) % n].y - pts[(i + 1) % n].x * pts[i].y;
  const walls = query('wall');
  const wpolys = walls.map(w => {
    try {
      return wallInfo(w).poly;
    } catch (err) {
      return null;
    }
  });
  const others = query('ceil', o => o !== e && o.pts && o.pts.length > 2);
  const oPolys = others.map(o => ceilOutline(o));
  // openings (doors, windows, passages): two ceilings that meet inside a wall meet in the open only where an opening is
  const ops = [];
  for (const t of ['door', 'opening', 'window'])
    for (const o of query(t)) {
      let I = null;
      try {
        I = opInfo(o);
      } catch (err) {
        I = null;
      }
      if (I) ops.push({ o, rect: I.rect, z0: +o.sill || 0, z1: (+o.sill || 0) + (+o.h || 0) });
    }
  const fe = ceilFrameEdges(e);
  const classify = (p, outw) => {
    for (const f of fe) {
      const t = Math.max(
        0,
        Math.min(f.len, (p.x - f.a.x) * ((f.b.x - f.a.x) / f.len) + (p.y - f.a.y) * ((f.b.y - f.a.y) / f.len))
      );
      const c = add(f.a, mul(sub(f.b, f.a), t / f.len));
      if (dist(c, p) < 12) return { kind: 'niche', f };
    }
    for (const d of [25, 60]) {
      const q = add(p, mul(outw, d));
      const k = oPolys.findIndex(o => o && inPoly(q, o));
      if (wpolys.some(w => w && inPoly(q, w))) {
        // inside a wall: the step between two ceilings that meet here shows only in the opening of that wall
        const op = k >= 0 ? ops.find(x => inPoly(q, x.rect)) : null;
        if (op) return { kind: 'ceil', o: others[k], op };
        return { kind: 'wall' };
      }
      if (k >= 0) return { kind: 'ceil', o: others[k] };
    }
    return { kind: 'free' };
  };
  const sameCls = (c, d) => c.kind === d.kind && c.o === d.o && c.f === d.f && c.op === d.op;
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    const L = dist(a, b);
    if (L < 1) continue;
    const u = mul(sub(b, a), 1 / L);
    const outw = A > 0 ? P(u.y, -u.x) : P(-u.y, u.x);
    const at = s => classify(add(a, mul(u, s)), outw);
    const step = Math.max(40, Math.min(200, L / 6));
    // samples in the middle of the steps; the boundary between two different neighbours is found by bisection
    // (to a millimetre), so a neighbour that starts between two samples does not leave a gap or a double face
    const mids = [];
    for (let s = 0; s < L; s += step) mids.push((s + Math.min(L, s + step)) / 2);
    const cls = mids.map(at);
    let cur = { ...cls[0], s0: 0, s1: L };
    const edgeRuns = [];
    for (let k = 1; k < mids.length; k++) {
      if (sameCls(cur, cls[k])) continue;
      let lo = mids[k - 1],
        hi = mids[k];
      for (let it = 0; it < 8 && hi - lo > 0.5; it++) {
        const m = (lo + hi) / 2;
        if (sameCls(cur, at(m))) lo = m;
        else hi = m;
      }
      cur.s1 = (lo + hi) / 2;
      edgeRuns.push(cur);
      cur = { ...cls[k], s0: cur.s1, s1: L };
    }
    edgeRuns.push(cur);
    for (const r of edgeRuns) res.push(Object.assign(r, { a: add(a, mul(u, r.s0)), b: add(a, mul(u, r.s1)), u, outw }));
  }
  // a niche inside the ceiling (a hole): its edges are runs of their own
  for (const f of fe)
    if (f.hole) res.push({ kind: 'niche', f, a: f.a, b: f.b, u: nrm(sub(f.b, f.a)), outw: mul(f.inw, -1) });
  for (const r of res) {
    r.len = dist(r.a, r.b);
    r.z0 = r.z1 = +e.z || 0;
    const held = r.kind === 'free' ? ceilEdgeProfile(r.a, r.b) : null;
    if (held && held.slot) {
      // a floating edge on a profile fixed to the slab: open above the sheet, the light goes there — no board
    } else if (r.kind === 'free' && e.kind !== 'slab') {
      r.z1 = Math.max(r.z0, ceilSlabZ(e));
    } else if (r.kind === 'niche') {
      // the board of the niche: from this ceiling up to the top of the niche (the higher ceiling counts), not over the slab
      if (r.f.kind === 'gkl' && e.kind === 'gkl')
        r.z1 = Math.max(r.z0, Math.min(ceilSlabZ(e), nicheTop(r.f.cu, r.f.depth)));
    } else if (r.kind === 'ceil') {
      const o = r.o;
      const zo = +o.z || 0,
        ze = +e.z || 0;
      if (Math.abs(zo - ze) > 1) {
        // the board of the step: the plasterboard ceiling of the pair draws it, else the lower one
        const drawer =
          e.kind === 'gkl' && o.kind !== 'gkl'
            ? e
            : o.kind === 'gkl' && e.kind !== 'gkl'
              ? o
              : ze < zo || (ze === zo && e.id < o.id)
                ? e
                : o;
        if (drawer === e) {
          r.z0 = Math.min(ze, zo);
          r.z1 = Math.max(ze, zo);
          // in a doorway the step shows only as high as the opening
          if (r.op) {
            r.z0 = Math.max(r.z0, r.op.z0);
            r.z1 = Math.min(r.z1, r.op.z1);
          }
        }
      }
      r.joint = e.kind === 'gkl' && o.kind === 'gkl' && e.sep !== true && o.sep !== true;
    }
  }
  return res;
}
/** Boards of a ceiling (free edges up to the slab, steps to the neighbour): [{a, b, inw, z0, z1, len}]. */
export function ceilBoards(e) {
  return ceilRuns(e)
    .filter(r => r.z1 - r.z0 > 1 && r.len > 10)
    .map(r => ({ a: r.a, b: r.b, inw: mul(r.outw, -1), z0: r.z0, z1: r.z1, len: r.len, kind: r.kind }));
}
/** Plasterboard ceilings joined into one frame with e (sorted by id; [e] when alone or separate). */
export function ceilGroup(e) {
  if (e.kind !== 'gkl' || e.sep === true) return [e];
  const seen = new Set([e]),
    st = [e];
  while (st.length) {
    const c = st.pop();
    for (const r of ceilRuns(c))
      if (r.kind === 'ceil' && r.joint && !seen.has(r.o)) {
        seen.add(r.o);
        st.push(r.o);
      }
  }
  return [...seen].sort((a, b) => a.id - b.id);
}
/** Length of the edges a ceiling shares with the ceilings of its joint frame, m. */
export function ceilJointLen(e) {
  return (
    ceilRuns(e)
      .filter(r => r.kind === 'ceil' && r.joint)
      .reduce((s, r) => s + r.len, 0) / 1000
  );
}
/** 3D boards as prisms (thickness th, inside the outline) into a mesh builder. */
export function ceilBoardsMesh(e, mb, col, th) {
  for (const bd of ceilBoards(e)) {
    const q = [bd.a, bd.b, add(bd.b, mul(bd.inw, th)), add(bd.a, mul(bd.inw, th))].map(p => [p.x, p.y]);
    prismL(mb, q, bd.z0, bd.z1, col);
  }
}
