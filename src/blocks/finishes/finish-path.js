/**
 * blocks/finishes/finish-path
 *
 * The face a wall finish lies on, as a developed strip: s runs along the face (mm), d is the depth outward from the
 * structural face. The face follows the wall: straight, curved (a wall with `arc`) and, at the ends, around the
 * rounded corners (half of each rounding — the other half belongs to the neighbour wall's finish).
 *
 * Panels on it: a layout (panel width along the face, height, joint, alignment) cuts the zone into panels; each panel
 * is either bent along the face ("smooth" — veneer, paint) or flat ("segments" — thick HPL: a facet from edge to
 * edge, moved out so it never cuts into a convex face).
 */
import { P, add, dot, mul, nrm, sub } from '../../core/geom.js';
import { arcOf, arcPt, joinsAll, wallFaceRounds, wallInfo } from '../building/index.js';
import { wallFacesAt, wallTaper } from '../building/walls/wall-taper.js';
import { faceFinishAt } from './finishing.js';
import { wpDims, wpSys } from './wall-panels-db.js';

/** Defaults of a panel layout per material key (width along the face, height 0 = whole zone, joint). */
export const PANEL_DEF = {
  veneer: { pw: 1200, ph: 0, pg: 0, bend: 'smooth' },
  mdfp: { pw: 1200, ph: 0, pg: 0, bend: 'smooth' },
  hpl: { pw: 1300, ph: 0, pg: 4, bend: 'seg' },
  // стеновые панели по системам: размеры берёт wpDims (wall-panels-db.js), это умолчание, если система их не называет
  wpanel: { pw: 1200, ph: 0, pg: 0, bend: 'seg' }
};

/** Face path of a wall side: { s0, s1, L, at(s, d) → point, out(s) → outward unit vector, xs(s) → wall x or null }. */
export function facePath(w, side, opt = {}) {
  const wi = wallInfo(w);
  const A = arcOf(w);
  const L = wi.L,
    h = w.th / 2;
  // a wedge wall (building/walls/wall-taper.js): the finish lies on the real, inclined face
  const TW = A ? null : wallTaper(w);
  const at0 = A
    ? (x, d) => arcPt(A, x, side * (h + d))
    : TW
      ? (x, d) => {
          const f = wallFacesAt(w, x);
          return add(add(w.a, mul(wi.u, x)), mul(wi.n, side > 0 ? f.ya + d : f.yb - d));
        }
      : (x, d) => add(add(w.a, mul(wi.u, x)), mul(wi.n, side * (h + d)));
  // straight part on this side: from the tangent points of the roundings (if any)
  let xa = 0,
    xb = L,
    arcs = [null, null];
  if (!A) {
    let J = null;
    try {
      J = joinsAll().get(w.id);
    } catch (err) {
      J = null;
    }
    const CA = wallFaceRounds(w, { u: wi.u, n: wi.n, L }, J);
    arcs = [CA[0][side], CA[1][side]];
    const xOf = p => dot(sub(p, w.a), wi.u);
    if (arcs[0]) xa = Math.max(0, Math.min(L, xOf(arcs[0].P0)));
    if (arcs[1]) xb = Math.max(0, Math.min(L, xOf(arcs[1].P0)));
    // ends: where the face of this side really ends (an inner corner is shorter than the axis, an outer one longer)
    if (opt.ends && wi.lp) {
      const xs = wi.lp.filter(q => Math.abs(q[1] - side * h) < 1).map(q => q[0]);
      if (xs.length >= 2) {
        // ends: 'out' — only outward (an outer corner reaches its ridge); an inner corner is cut by the neighbour wall
        const o = opt.ends === 'out';
        if (!arcs[0]) xa = o ? Math.min(0, ...xs) : Math.min(...xs);
        if (!arcs[1]) xb = o ? Math.max(L, ...xs) : Math.max(...xs);
      }
    }
  }
  const lo = Math.min(0, xa),
    hi = Math.max(L, xb);
  const wrapLen = a => {
    if (!a) return 0;
    const c = dot(nrm(sub(a.P0, a.C)), nrm(sub(a.Pm, a.C)));
    return a.R * Math.acos(Math.max(-1, Math.min(1, c)));
  };
  const L0 = wrapLen(arcs[0]),
    L1 = wrapLen(arcs[1]);
  // a point on a rounding: angle from the tangent point toward the middle, radius grows outward on a convex face
  const onArc = (a, t, d) => {
    const v0 = sub(a.P0, a.C),
      vm = sub(a.Pm, a.C);
    const sg = v0.x * vm.y - v0.y * vm.x > 0 ? 1 : -1;
    const ang = (sg * t) / a.R,
      c = Math.cos(ang),
      s_ = Math.sin(ang);
    const v = nrm(P(v0.x * c - v0.y * s_, v0.x * s_ + v0.y * c));
    return add(a.C, mul(v, a.R + (a.convex ? d : -d)));
  };
  // s: 0…xa−… the start rounding comes first (s < xa), then the face xa…xb, then the end rounding
  const s0 = xa - L0,
    s1 = xb + L1;
  const at = (s, d = 0) => {
    if (s < xa && arcs[0]) return onArc(arcs[0], xa - s, d);
    if (s > xb && arcs[1]) return onArc(arcs[1], s - xb, d);
    return at0(Math.max(A ? 0 : lo, Math.min(A ? L : hi, s)), d);
  };
  const out = s => {
    const a = at(s, 0),
      b = at(s, 10);
    return nrm(sub(b, a));
  };
  return {
    s0,
    s1,
    xa,
    xb,
    L,
    curved: !!A,
    at,
    out,
    /** where the face bends: s values at which a smooth panel must be sampled densely */
    bentAt: (sa, sb) => !!A || (arcs[0] && sa < xa) || (arcs[1] && sb > xb),
    arcR: s => (A ? A.R : s < xa && arcs[0] ? arcs[0].R : s > xb && arcs[1] ? arcs[1].R : 0)
  };
}

/** Thickness of the finish on a wall side at s (clamped to the wall) and height z: the face the trims sit on. */
export function finAt(w, side, s, z) {
  const L = wallInfo(w).L;
  try {
    return faceFinishAt(w, side, Math.max(0, Math.min(L, s)), z).th || 0;
  } catch (err) {
    return 0;
  }
}
/** The developed s range of a zone: a zone reaching a wall end continues around its rounding (unless wrap is off). */
export function zoneSpan(F, z) {
  const wrap = z.wrap !== false;
  const a = wrap && z.x0 <= 5 ? F.s0 : Math.max(F.s0, z.x0);
  const b = wrap && z.x1 >= F.L - 5 ? F.s1 : Math.min(F.s1, z.x1);
  return [a, b];
}

/** Panel layout of a zone: columns [sa, sb] along the face and rows [za, zb]; joints of pg mm between panels. */
export function panelGrid(z, sa, sb, H) {
  const D = { ...(PANEL_DEF[z.k] || { pw: 1200, ph: 0, pg: 0 }), ...wpDims(z) };
  const pw = +z.pw > 50 ? +z.pw : D.pw,
    ph = +z.ph > 50 ? +z.ph : D.ph,
    pg = z.pg != null && isFinite(+z.pg) ? Math.max(0, +z.pg) : D.pg;
  const al = z.palign || 'center';
  const cols = [];
  const span = sb - sa;
  const n = Math.max(1, Math.ceil((span + pg) / (pw + pg) - 1e-9));
  // the start of the first full panel: left edge, right edge or symmetric about the middle
  let st = sa;
  if (al === 'end') st = sb - n * (pw + pg) + pg;
  else if (al === 'center') st = (sa + sb) / 2 - (n * (pw + pg) - pg) / 2;
  for (let k = -1; k <= n; k++) {
    const a = Math.max(sa, st + k * (pw + pg)),
      b = Math.min(sb, st + k * (pw + pg) + pw);
    if (b - a > 1) cols.push([a, b]);
  }
  const rows = [];
  // зазор системы до пола и потолка (стыки с плинтусом и потолком)
  const S = wpSys(z),
    gf = S && S.gap && z.z0 <= 5 ? +S.gap.floor || 0 : 0,
    gc = S && S.gap && H > 0 && z.z1 >= H - 5 ? +S.gap.ceil || 0 : 0;
  const r0 = z.z0 + gf,
    r1 = z.z1 - gc;
  if (ph > 0) {
    for (let zc = r0; zc < r1 - 1; zc += ph + pg) rows.push([zc, Math.min(r1, zc + ph)]);
  } else rows.push([r0, r1]);
  return { cols, rows, pw, ph, pg };
}

/**
 * Flat panels cannot cross a bend: a panel is cut at the joins of the straight face and a rounding, and on a curved
 * part into facets no wider than segw (the width of a segment on a curve, set per zone; 150 mm by default).
 */
export function segSplit(F, a, b, segw) {
  const cuts = [a];
  for (const j of [F.xa, F.xb]) if (j > a + 1 && j < b - 1) cuts.push(j);
  cuts.push(b);
  const out = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const c = cuts[i],
      d = cuts[i + 1];
    if (!F.bentAt(c + 0.5, d - 0.5) || (!F.curved && c >= F.xa - 0.5 && d <= F.xb + 0.5)) {
      out.push([c, d]);
      continue;
    }
    const n = Math.max(1, Math.ceil((d - c) / Math.max(20, segw) - 1e-9));
    for (let k = 0; k < n; k++) out.push([c + ((d - c) * k) / n, c + ((d - c) * (k + 1)) / n]);
  }
  return out;
}
/** Width of a segment on a curve for a zone, mm. */
export const zoneSegW = z => (+z.segw > 20 ? +z.segw : 150);

/** Bending mode of a zone: 'smooth' (bent with the face) or 'seg' (flat facets). */
export function zoneBend(z) {
  return z.bend || (PANEL_DEF[z.k] || {}).bend || 'smooth';
}

/** s samples of a piece of the face: dense on curved parts (≤ 4°, ≤ 60 mm), the ends only on straight ones. */
export function faceSamples(F, sa, sb) {
  if (!F.bentAt(sa, sb)) return [sa, sb];
  const xs = [sa];
  let s = sa;
  while (s < sb - 1e-6) {
    const R = F.arcR(s) || F.arcR(Math.min(sb, s + 1)) || 0;
    const st = R ? Math.min(60, Math.max(8, R * 0.07)) : sb - s;
    // do not step over the joins between the straight face and a rounding
    let nx = Math.min(sb, s + st);
    for (const j of [F.xa, F.xb]) if (s < j - 1e-6 && nx > j + 1e-6) nx = j;
    xs.push(nx);
    s = nx;
  }
  return xs;
}

/**
 * Point of the face path with the ends of a panel cut along the neighbour wall: bev = { ka, kb } — the shift of the
 * start (sa) and of the end (sb) per mm of depth d (an end lying on a slanted face of an abutting wall); null — square ends.
 */
function bevAt(F, sa, sb, bev) {
  if (!bev || (!bev.ka && !bev.kb)) return (s, d) => F.at(s, d);
  return (s, d) => F.at(s === sa ? s + (bev.ka || 0) * d : s === sb ? s + (bev.kb || 0) * d : s, d);
}

/**
 * Adds a panel (s range sa…sb, height za…zb, depth da…db outward) to a mesh builder in world coordinates (z of the
 * wall base added by the caller's zw). Smooth: a bent strip; seg: one flat box from edge to edge, moved out by the
 * sagitta on a convex face.
 */
export function panelMesh(mb, F, sa, sb, za, zb, da, db, col, seg, zw = 0, bev = null) {
  const tri = (a, b, c) => mb.tri3(col, a, b, c);
  const quad = (a, b, c, d) => (tri(a, b, c), tri(a, c, d));
  const V = (p, z) => [p.x, p.y, z + zw];
  if (seg && F.bentAt(sa, sb)) {
    // a flat panel: the chord between the edges at depth da, pushed out if the face bulges past it
    const A = F.at(sa, da),
      B = F.at(sb, da);
    const u = nrm(sub(B, A));
    let n = P(-u.y, u.x);
    const om = F.out((sa + sb) / 2);
    if (dot(n, om) < 0) n = mul(n, -1);
    let push = 0;
    for (const s of faceSamples(F, sa, sb)) push = Math.max(push, dot(sub(F.at(s, da), A), n));
    const A0 = add(A, mul(n, push)),
      B0 = add(B, mul(n, push)),
      A1 = add(A0, mul(n, db - da)),
      B1 = add(B0, mul(n, db - da));
    quad(V(A1, za), V(B1, za), V(B1, zb), V(A1, zb));
    quad(V(B0, za), V(A0, za), V(A0, zb), V(B0, zb));
    quad(V(A0, zb), V(A1, zb), V(B1, zb), V(B0, zb));
    quad(V(A0, za), V(B0, za), V(B1, za), V(A1, za));
    quad(V(A0, za), V(A1, za), V(A1, zb), V(A0, zb));
    quad(V(B1, za), V(B0, za), V(B0, zb), V(B1, zb));
    return;
  }
  const ss = faceSamples(F, sa, sb);
  const at = bevAt(F, sa, sb, bev);
  for (let i = 0; i < ss.length - 1; i++) {
    const a0 = at(ss[i], da),
      b0 = at(ss[i + 1], da),
      a1 = at(ss[i], db),
      b1 = at(ss[i + 1], db);
    quad(V(a1, za), V(b1, za), V(b1, zb), V(a1, zb));
    quad(V(b0, za), V(a0, za), V(a0, zb), V(b0, zb));
    quad(V(a0, zb), V(a1, zb), V(b1, zb), V(b0, zb));
    quad(V(a0, za), V(b0, za), V(b1, za), V(a1, za));
  }
  const a0 = at(sa, da),
    a1 = at(sa, db),
    b0 = at(sb, da),
    b1 = at(sb, db);
  quad(V(a0, za), V(a1, za), V(a1, zb), V(a0, zb));
  quad(V(b1, za), V(b0, za), V(b0, zb), V(b1, zb));
}

/** Plan outline of a panel band (depth da…db): a closed polygon in world x/y. */
export function panelPlan(F, sa, sb, da, db, seg, bev = null) {
  if (seg && F.bentAt(sa, sb)) {
    const A = F.at(sa, da),
      B = F.at(sb, da);
    const u = nrm(sub(B, A));
    let n = P(-u.y, u.x);
    if (dot(n, F.out((sa + sb) / 2)) < 0) n = mul(n, -1);
    let push = 0;
    for (const s of faceSamples(F, sa, sb)) push = Math.max(push, dot(sub(F.at(s, da), A), n));
    const A0 = add(A, mul(n, push)),
      B0 = add(B, mul(n, push));
    return [A0, B0, add(B0, mul(n, db - da)), add(A0, mul(n, db - da))];
  }
  const ss = faceSamples(F, sa, sb);
  const at = bevAt(F, sa, sb, bev);
  return [...ss.map(s => at(s, da)), ...ss.reverse().map(s => at(s, db))];
}
