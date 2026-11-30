import { lineX } from './walls.js';
import { P, add, arcPts, clamp, dist, dot, mul, nrm, sub } from '../../../core/geom.js';

/**
 * blocks/building/walls/wall-corners.js
 *
 * Rounded wall corners. At an L-join of two walls the outer (convex) corner is rounded by clipping both wall
 * outlines with tangents of the fillet arc, the inner (concave) corner gets a fillet solid added to one of the walls.
 * Radii are set per wall end: w.rnd = [{ out, in }, { out, in }] (start, end); at a join the larger value wins.
 */



const rOf = (w, end) => (w.rnd && w.rnd[end]) || {};

/** Rounding of the corners of wall w in its local frame (x along the wall from w.a, y to the left). */
export function wallCornerMods(w, B, J) {
  const clips = [],
    fills = [],
    fillsW = [];
  if (!J) return { clips, fills, fillsW };
  const toL = p => {
    const r = sub(p, w.a);
    return [dot(r, B.u), dot(r, B.n)];
  };
  for (const end of [0, 1]) {
    const E = J.ends[end];
    if (!E || E.mode === 'none' || E.parts.length !== 1) continue;
    const o = E.parts[0].o,
      pend = E.parts[0].end;
    const Rout = Math.max(+rOf(w, end).out || 0, +rOf(o, pend).out || 0),
      Rin = Math.max(+rOf(w, end).in || 0, +rOf(o, pend).in || 0);
    if (!(Rout > 0 || Rin > 0)) continue;
    const P_ = E.P,
      d = E.d,
      dp = E.parts[0].d;
    const phi = Math.acos(clamp(dot(d, dp), -1, 1));
    if (phi < 0.09 || phi > Math.PI - 0.09) continue;
    const h = w.th / 2,
      hp = o.th / 2;
    const l = P(-d.y, d.x),
      lp = P(-dp.y, dp.x);
    const left = d.x * dp.y - d.y * dp.x > 0;
    const no = left ? mul(l, -1) : l;
    const nop = dot(lp, d) < 0 ? lp : mul(lp, -1);
    const V = lineX(add(P_, mul(no, h)), d, add(P_, mul(nop, hp)), dp),
      Vi = lineX(sub(P_, mul(no, h)), d, sub(P_, mul(nop, hp)), dp);
    if (!V || !Vi) continue;
    const bis = nrm(add(d, dp));
    const Lmax = Math.min(dist(w.a, w.b), dist(o.a, o.b)) * 0.9;
    if (Rout > 0 && Math.min(Rout, Lmax * Math.tan(phi / 2)) > Math.min(w.th, o.th) + 1) {
      // radius larger than the wall: the corner becomes a curved wall segment (annulus) — straight parts end at the
      // tangent line, the segment between the outer radius R and the inner radius R − th is built by one of the walls
      const R = Math.min(Rout, Lmax * Math.tan(phi / 2));
      const t = R / Math.tan(phi / 2);
      const T1 = add(V, mul(d, t)),
        T2 = add(V, mul(dp, t));
      const Cc = sub(T1, mul(no, R));
      clips.push({ q: toL(T1), n: [dot(d, B.u), dot(d, B.n)] });
      if (w.id < o.id) {
        const r = R - w.th;
        const outer = arcPts(Cc, R, T1, T2, 12),
          inner = arcPts(Cc, r, add(Cc, mul(no, r)), add(Cc, mul(nop, r)), 12);
        const poly = [...outer, ...inner.reverse()];
        poly.seg = outer.length; // curved segment: outer arc then inner arc (the radial ends are joints)
        fillsW.push(poly);
        fills.push(poly.map(toL));
      }
      continue;
    }
    if (Rout > 0) {
      const R = Math.min(Rout, Lmax * Math.tan(phi / 2));
      const t = R / Math.tan(phi / 2);
      const Cc = add(V, mul(bis, R / Math.sin(phi / 2)));
      for (const Q of arcPts(Cc, R, add(V, mul(d, t)), add(V, mul(dp, t)), 8)) {
        const nq = nrm(sub(Cc, Q));
        clips.push({ q: toL(Q), n: [dot(nq, B.u), dot(nq, B.n)] });
      }
    }
    if (Rin > 0 && w.id < o.id) {
      const r = Math.min(Rin, Lmax * Math.tan(phi / 2));
      const t = r / Math.tan(phi / 2);
      const Ci = add(Vi, mul(bis, r / Math.sin(phi / 2)));
      const poly = [Vi, ...arcPts(Ci, r, add(Vi, mul(d, t)), add(Vi, mul(dp, t)), 8)];
      fillsW.push(poly);
      fills.push(poly.map(toL));
    }
  }
  return { clips, fills, fillsW };
}
/** Clips a wall-local outline with the tangent half-planes of the outer fillets. */
export function applyCornerClips(lp, clips) {
  let out = lp;
  for (const c of clips) {
    const r = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[i],
        b = out[(i + 1) % out.length];
      const fa = (a[0] - c.q[0]) * c.n[0] + (a[1] - c.q[1]) * c.n[1],
        fb = (b[0] - c.q[0]) * c.n[0] + (b[1] - c.q[1]) * c.n[1];
      if (fa >= -1e-6) r.push(a);
      if (fa >= -1e-6 !== fb >= -1e-6) {
        const k = fa / (fa - fb);
        r.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
      }
    }
    if (r.length >= 3) out = r;
  }
  return out;
}
/** Length of the curved part of rounded wall corners of a wall (for the specification), mm. */
function wallCornerArcs(w) {
  let L = 0;
  for (const end of [0, 1]) {
    const r = rOf(w, end);
    if (+r.out > 0) L += (+r.out * Math.PI) / 4; // half of a 90° arc belongs to this wall
    if (+r.in > 0) L += (+r.in * Math.PI) / 4;
  }
  return L;
}
/**
 * Frame of a rounded outer corner of a framed partition, for the cavity whose centre is at local y = yc.
 * The cavity line is rounded with the radius of the outer fillet reduced by the distance from the outer face; the
 * straight frames of both walls stop at the tangent points, the bent part is built by the wall with the smaller id.
 * Returns per end: { end, xT (local x of the tangent point on this wall), own, arc: world points, Rc, La }.
 */
export function wallCornerFrame(w, B, J, yc) {
  const out = [];
  if (!J) return out;
  for (const end of [0, 1]) {
    const E = J.ends[end];
    if (!E || E.mode === 'none' || E.parts.length !== 1) continue;
    const o = E.parts[0].o,
      pend = E.parts[0].end;
    const Rout = Math.max(+rOf(w, end).out || 0, +rOf(o, pend).out || 0);
    if (!(Rout > 0)) continue;
    const P_ = E.P,
      d = E.d,
      dp = E.parts[0].d;
    const phi = Math.acos(clamp(dot(d, dp), -1, 1));
    if (phi < 0.09 || phi > Math.PI - 0.09) continue;
    const h = w.th / 2,
      hp = o.th / 2;
    const l = P(-d.y, d.x),
      lp = P(-dp.y, dp.x);
    const left = d.x * dp.y - d.y * dp.x > 0;
    const no = left ? mul(l, -1) : l;
    const nop = dot(lp, d) < 0 ? lp : mul(lp, -1);
    const Lmax = Math.min(dist(w.a, w.b), dist(o.a, o.b)) * 0.9;
    const R = Math.min(Rout, Lmax * Math.tan(phi / 2));
    // position of the cavity line toward the outer side (the other wall is assumed to have the same build-up)
    const sw = yc * dot(B.n, no);
    const Rc = R - (h - sw);
    if (Rc < 40) continue;
    const Vc = lineX(add(P_, mul(no, sw)), d, add(P_, mul(nop, sw - h + hp)), dp);
    if (!Vc) continue;
    const t = Rc / Math.tan(phi / 2);
    const bis = nrm(add(d, dp));
    const Cc = add(Vc, mul(bis, Rc / Math.sin(phi / 2)));
    const T1 = add(Vc, mul(d, t)),
      T2 = add(Vc, mul(dp, t));
    const La = Rc * (Math.PI - phi);
    const arc = arcPts(Cc, Rc, T1, T2, 8);
    out.push({ end, xT: dot(sub(T1, w.a), B.u), own: w.id < o.id, arc, Rc, La, C: Cc });
  }
  return out;
}

/* ---------- finishing of rounded outer corners ----------
 * Framed (Knauf) partitions: the sheets stop at the tangent points, the arc is closed by narrow segment strips of
 * GKL (flat chords), then a gypsum plaster / putty layer is floated over the strips to a smooth radius and feathered
 * out onto the straight faces. Solid walls (aerated block, brick, concrete): the corner of the body is sawn off and
 * dressed (two chamfer cuts), rounded with mortar to the body radius, and the plaster layer follows the radius.
 */
const STRIP_W = R => (R <= 300 ? 50 : R <= 700 ? 100 : 150);
const FEATHER = 250; // mm: plaster feathered out onto the straight faces
/** Outer rounded corners of a wall in world coordinates: [{ end, own, C, R, no, nop, d, dp, T1, T2, phi, h }]. */
export function cornerArcs(w, J) {
  const out = [];
  if (!J) return out;
  for (const end of [0, 1]) {
    const E = J.ends[end];
    if (!E || E.mode === 'none' || E.parts.length !== 1) continue;
    const o = E.parts[0].o,
      pend = E.parts[0].end;
    const Rout = Math.max(+rOf(w, end).out || 0, +rOf(o, pend).out || 0);
    if (!(Rout > 0)) continue;
    const P_ = E.P,
      d = E.d,
      dp = E.parts[0].d;
    const phi = Math.acos(clamp(dot(d, dp), -1, 1));
    if (phi < 0.09 || phi > Math.PI - 0.09) continue;
    const h = w.th / 2,
      hp = o.th / 2;
    const l = P(-d.y, d.x),
      lp = P(-dp.y, dp.x);
    const left = d.x * dp.y - d.y * dp.x > 0;
    const no = left ? mul(l, -1) : l;
    const nop = dot(lp, d) < 0 ? lp : mul(lp, -1);
    const V = lineX(add(P_, mul(no, h)), d, add(P_, mul(nop, hp)), dp);
    if (!V) continue;
    const Lmax = Math.min(dist(w.a, w.b), dist(o.a, o.b)) * 0.9;
    const R = Math.min(Rout, Lmax * Math.tan(phi / 2));
    const t = R / Math.tan(phi / 2);
    const T1 = add(V, mul(d, t)),
      T2 = add(V, mul(dp, t));
    const C = sub(T1, mul(no, R));
    out.push({ end, own: w.id < o.id, o, C, R, no, nop, d, dp, T1, T2, phi, h, seg: R > Math.min(w.th, o.th) + 1 });
  }
  return out;
}
/** Points of a concentric arc of radius r from the face of this wall (no) to the face of the other one (nop). */
export const arcR = (A, r, segs = 12) => arcPts(A.C, r, add(A.C, mul(A.no, r)), add(A.C, mul(A.nop, r)), segs);
/** Chords of the GKL segment strips on radius ro (outer face of the layer): angles split into strips ≤ STRIP_W. */
export function stripChords(A, ro, n) {
  n = n || Math.max(2, Math.ceil((A.R * (Math.PI - A.phi)) / STRIP_W(A.R)));
  const pts = arcPts(A.C, ro, add(A.C, mul(A.no, ro)), add(A.C, mul(A.nop, ro)), 64);
  // resample to n + 1 points evenly along the arc
  return Array.from({ length: n + 1 }, (_, i) => pts[Math.round((i / n) * (pts.length - 1))]);
}
/** Plaster band over the strips: from the chords to the smooth radius R + tp, feathered onto both faces. */
export function plasterBand(A, chordR) {
  const ch = stripChords(A, chordR);
  const sag = chordR * (1 - Math.cos((Math.PI - A.phi) / (ch.length - 1) / 2));
  const tp = Math.max(2, Math.ceil(sag + 1.5));
  const outer = arcR(A, A.R + tp, 24);
  return {
    tp,
    poly: [add(A.T1, mul(A.d, FEATHER)), ...outer, add(A.T2, mul(A.dp, FEATHER)), A.T2, ...ch.slice().reverse(), A.T1],
    strips: ch.length - 1
  };
}
/** Solid walls: chamfer cuts of the body (two chords through the arc midpoint at radius rb) and the mortar fill. */
export function mortarFill(A, rb) {
  const arc = arcR(A, rb, 24);
  const T1 = arc[0],
    T2 = arc[arc.length - 1],
    M = arc[Math.floor(arc.length / 2)];
  const cuts = [
    [T1, M],
    [M, T2]
  ];
  return { cuts, poly: [...arc, M], arc, M };
}
/** Polygon area of world points, mm². */
const polyA = pts =>
  Math.abs(pts.reduce((a, p, i) => a + p.x * pts[(i + 1) % pts.length].y - pts[(i + 1) % pts.length].x * p.y, 0)) / 2;
/**
 * Quantities for the specification (wall with the smaller id of the pair):
 * framed — strips (pcs, m²), plaster kg, serpyanka m; solid — mortar m³, plaster mesh m².
 */
export function cornerFinishQty(w, J, knauf, outerFinTh, sheetLayers) {
  const r = { strips: 0, stripA: 0, putty: 0, tape: 0, mortar: 0, mesh: 0, cuts: 0 };
  const H = w.h / 1000;
  for (const A of cornerArcs(w, J)) {
    if (!A.own) continue;
    if (knauf) {
      const pb = plasterBand(A, A.R);
      const n = pb.strips * Math.max(1, sheetLayers) * (A.seg ? 2 : 1);
      r.strips += n;
      r.stripA += (((A.seg ? 2 * A.R - w.th : A.R) * (Math.PI - A.phi)) / 1000) * H * Math.max(1, sheetLayers);
      r.putty += (polyA(pb.poly) / 1e6) * H * 900; // kg, gypsum putty ≈ 0.9 t/m³ of layer
      r.tape += pb.strips * H;
    } else {
      const rb = A.R - outerFinTh;
      if (rb < 20) continue;
      if (A.seg) {
        // curved masonry segment: blocks cut to the radius, plaster mesh on both faces
        r.mesh += ((2 * rb * (Math.PI - A.phi) + 600) / 1000) * H;
        continue;
      }
      const mf = mortarFill(A, rb);
      r.mortar += (polyA(mf.poly) / 1e6) * H * 1.15;
      r.mesh += ((rb * (Math.PI - A.phi) + 300) / 1000) * H;
      r.cuts += H * 2;
    }
  }
  return r;
}

/**
 * The rounded faces at the ends of wall w, per side, for finishes that follow them: for each end (0 — at w.a, 1 —
 * at w.b) and side (1 — A, the left of a→b; −1 — B) the arc of that face from the tangent point on w to the middle
 * of the rounding (the other half belongs to the neighbour wall). { C, R, P0 (tangent on w), Pm (middle),
 * convex (outer face: the outward direction points away from C) }.
 */
export function wallFaceRounds(w, B, J) {
  const out = [
    { 1: null, '-1': null },
    { 1: null, '-1': null }
  ];
  if (!J) return out;
  for (const end of [0, 1]) {
    const E = J.ends[end];
    if (!E || E.mode === 'none' || E.parts.length !== 1) continue;
    const o = E.parts[0].o,
      pend = E.parts[0].end;
    const Rout = Math.max(+rOf(w, end).out || 0, +rOf(o, pend).out || 0),
      Rin = Math.max(+rOf(w, end).in || 0, +rOf(o, pend).in || 0);
    if (!(Rout > 0 || Rin > 0)) continue;
    const P_ = E.P,
      d = E.d,
      dp = E.parts[0].d;
    const phi = Math.acos(clamp(dot(d, dp), -1, 1));
    if (phi < 0.09 || phi > Math.PI - 0.09) continue;
    const h = w.th / 2,
      hp = o.th / 2;
    const l = P(-d.y, d.x),
      lp = P(-dp.y, dp.x);
    const left = d.x * dp.y - d.y * dp.x > 0;
    const no = left ? mul(l, -1) : l;
    const nop = dot(lp, d) < 0 ? lp : mul(lp, -1);
    const V = lineX(add(P_, mul(no, h)), d, add(P_, mul(nop, hp)), dp),
      Vi = lineX(sub(P_, mul(no, h)), d, sub(P_, mul(nop, hp)), dp);
    if (!V || !Vi) continue;
    const bis = nrm(add(d, dp));
    const Lmax = Math.min(dist(w.a, w.b), dist(o.a, o.b)) * 0.9;
    const sOut = dot(no, B.n) > 0 ? 1 : -1;
    const half = (C, R, T1, T2, convex) => {
      const m = nrm(add(nrm(sub(T1, C)), nrm(sub(T2, C))));
      return { C, R, P0: T1, Pm: add(C, mul(m, R)), convex };
    };
    if (Rout > 0 && Math.min(Rout, Lmax * Math.tan(phi / 2)) > Math.min(w.th, o.th) + 1) {
      // a curved wall segment: the outer face at R, the inner one at R − th
      const R = Math.min(Rout, Lmax * Math.tan(phi / 2));
      const t = R / Math.tan(phi / 2);
      const T1 = add(V, mul(d, t)),
        T2 = add(V, mul(dp, t));
      const Cc = sub(T1, mul(no, R));
      out[end][sOut] = half(Cc, R, T1, T2, true);
      const r = R - w.th;
      if (r > 1) out[end][-sOut] = half(Cc, r, add(Cc, mul(no, r)), add(Cc, mul(nop, r)), false);
      continue;
    }
    if (Rout > 0) {
      const R = Math.min(Rout, Lmax * Math.tan(phi / 2));
      const t = R / Math.tan(phi / 2);
      const Cc = add(V, mul(bis, R / Math.sin(phi / 2)));
      out[end][sOut] = half(Cc, R, add(V, mul(d, t)), add(V, mul(dp, t)), true);
    }
    if (Rin > 0) {
      const r = Math.min(Rin, Lmax * Math.tan(phi / 2));
      const t = r / Math.tan(phi / 2);
      const Ci = add(Vi, mul(bis, r / Math.sin(phi / 2)));
      out[end][-sOut] = half(Ci, r, add(Vi, mul(d, t)), add(Vi, mul(dp, t)), false);
    }
  }
  return out;
}

