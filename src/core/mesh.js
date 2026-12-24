/**
 * core/mesh.js
 *
 * MB — the mesh builder used by every 3D model (boxes, cylinders, sweeps, triangles, smooth groups, tags) and
 * surface quality (TQK).
 */
import { hex2rgb } from '../blocks/catalog/index.js';
import { csgFlip, csgPoly, csgSubtract, prismSolid } from './csg.js';
import { TAU } from './env.js';
import { surfAxis, surfKey, surfUV } from './surface.js';

/* smooth CAD surfaces: adaptive tessellation (chordal quality TQK, by camera distance),
   continuous swept tubes with parallel-transport frames and rounded corners — no slits between segments */
/** Mutable state of this module that other modules read or change. */
export const meshState = {
  TQK: 1.6,
  /** light build for a phone: near-only micro details (lod 'n') are not built, rib steps are coarser */
  lite: false
};
export function segQ(seg, r) {
  seg = seg || 12;
  if (seg <= 6) return seg;
  const b = Math.max(seg, Math.round(10 + 4 * Math.sqrt(Math.max(0, r || 0))));
  return Math.max(8, Math.min(meshState.lite ? 28 : 96, Math.round(b * meshState.TQK)));
}
/** The most crests of one ribbed sweep in the light build (a phone). */
const LITE_RIBS = 100;
/**
 * A ribbed sweep (corrugated pipe / hose) along a polyline: points every half pitch, the radius alternates between
 * r and r - depth. One mesh strip instead of a ring per rib.
 */
export function ribSweep(mb, pts, r, depth, pitch, col, seg = 8, k = 2) {
  // a phone: twice the pitch, fewer sides, a zigzag instead of a wave (a quarter of the vertices of a hose)
  if (meshState.lite) {
    let len = 0;
    for (let i = 0; i + 1 < pts.length; i++)
      len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]);
    pitch = Math.max(pitch * 2, len / LITE_RIBS); // a long hose keeps at most LITE_RIBS crests (on a phone the ribbed body is the only one drawn)
    seg = Math.min(seg, 10);
    k = Math.min(k, 2);
  }
  // k points per pitch: 2 — a zigzag, 4 and more — a rounded wave
  const rad = j => (k <= 2 ? (j % 2 ? r - depth : r) : r - (depth * (1 - Math.cos((TAU * j) / k))) / 2);
  const Q = [pts[0]],
    R = [rad(0)];
  let j = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i],
      b = pts[i + 1],
      L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      n = Math.max(1, Math.round(L / (pitch / k)));
    for (let m = 1; m <= n; m++) {
      const t = m / n;
      Q.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
      R.push(rad(++j));
    }
  }
  mb.sweep(Q, R, col, seg);
}
/** A basis (e1, e2) across the unit axis u, right-handed with u (e1 × e2 = u): the rings of the sweeps below. */
function ringBasis(u) {
  const w = Math.abs(u[2]) < 0.9 ? [-u[1], u[0], 0] : [1, 0, 0];
  const k = w[0] * u[0] + w[1] * u[1] + w[2] * u[2];
  let e1 = [w[0] - u[0] * k, w[1] - u[1] * k, w[2] - u[2] * k];
  const l = Math.hypot(e1[0], e1[1], e1[2]) || 1;
  e1 = e1.map(x => x / l);
  return [e1, [u[1] * e1[2] - u[2] * e1[1], u[2] * e1[0] - u[0] * e1[2], u[0] * e1[1] - u[1] * e1[0]]];
}
/**
 * A thin ring on a round pipe (a bead, a tape): a surface of revolution about the axis through c along the unit
 * vector u with the profile prof = [[s, radius], …] (s along the axis from c), n sides, no caps. The radii are the
 * ones of the circle; the polygon is circumscribed so its flats never sink under a round pipe. Smooth shading is the
 * caller's (mb.smooth).
 */
export function ringBand(mb, c, u, prof, col, n = 32) {
  const [e1, e2] = ringBasis(u);
  const k = 1 / Math.cos(Math.PI / n);
  const R = prof.map(([s, r]) => {
    const ring = [];
    for (let j = 0; j < n; j++) {
      const a = (TAU * j) / n,
        ca = Math.cos(a) * r * k,
        sa = Math.sin(a) * r * k;
      ring.push([
        c[0] + u[0] * s + e1[0] * ca + e2[0] * sa,
        c[1] + u[1] * s + e1[1] * ca + e2[1] * sa,
        c[2] + u[2] * s + e1[2] * ca + e2[2] * sa
      ]);
    }
    return ring;
  });
  for (let i = 0; i + 1 < R.length; i++)
    for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n;
      mb.tri3(col, R[i][j], R[i][j2], R[i + 1][j2]);
      mb.tri3(col, R[i][j], R[i + 1][j2], R[i + 1][j]);
    }
}
/**
 * A raised helical strip on a round pipe (the spiral seam): from the distance t0 to t1 along the axis from a (unit
 * u), one turn per pitch, n steps per turn, a ridge of width w and height h over the radius r (the ends taper to
 * nothing over 25 mm). Four triangles per step.
 */
export function helixRidge(mb, a, u, t0, t1, r, pitch, w, h, col, n = 14) {
  if (!(t1 - t0 > 1)) return;
  const [e1, e2] = ringBasis(u);
  const N = Math.max(2, Math.ceil(((t1 - t0) / pitch) * n));
  const k = 1 / Math.cos(Math.PI / n);
  const at = (t, rad, ang) => [
    a[0] + u[0] * t + (e1[0] * Math.cos(ang) + e2[0] * Math.sin(ang)) * rad,
    a[1] + u[1] * t + (e1[1] * Math.cos(ang) + e2[1] * Math.sin(ang)) * rad,
    a[2] + u[2] * t + (e1[2] * Math.cos(ang) + e2[2] * Math.sin(ang)) * rad
  ];
  const S = [];
  for (let i = 0; i <= N; i++) {
    const t = t0 + ((t1 - t0) * i) / N,
      ang = (TAU * t) / pitch;
    const f = Math.min(1, (t - t0) / 25, (t1 - t) / 25);
    S.push([
      at(t - w / 2, r - 0.3, ang),
      at(t, r - 0.3 + ((r + h) * k - r + 0.3) * f, ang),
      at(t + w / 2, r - 0.3, ang)
    ]);
  }
  for (let i = 0; i < N; i++)
    for (let m = 0; m < 2; m++) {
      mb.tri3(col, S[i][m], S[i + 1][m], S[i + 1][m + 1]);
      mb.tri3(col, S[i][m], S[i + 1][m + 1], S[i][m + 1]);
    }
}
/**
 * A straight extrusion of a closed section along a line: map(s, x, y) gives the 3D point of section point (x, y) at
 * the distance s; the section is a closed polygon [[x, y], …] (convex or star-shaped around its centroid for the caps).
 */
export function extrude(mb, map, sec, s0, s1, col, caps = true, op) {
  const n = sec.length;
  for (let i = 0; i < n; i++) {
    const a = sec[i],
      b = sec[(i + 1) % n];
    const A0 = map(s0, a[0], a[1]),
      B0 = map(s0, b[0], b[1]),
      A1 = map(s1, a[0], a[1]),
      B1 = map(s1, b[0], b[1]);
    mb.tri3(col, A0, B0, B1, op);
    mb.tri3(col, A0, B1, A1, op);
  }
  if (!caps) return;
  const cx = sec.reduce((t, p) => t + p[0], 0) / n,
    cy = sec.reduce((t, p) => t + p[1], 0) / n;
  for (let i = 0; i < n; i++) {
    const a = sec[i],
      b = sec[(i + 1) % n];
    mb.tri3(col, map(s0, cx, cy), map(s0, b[0], b[1]), map(s0, a[0], a[1]), op);
    mb.tri3(col, map(s1, cx, cy), map(s1, a[0], a[1]), map(s1, b[0], b[1]), op);
  }
}
/** Triangles [i, j, k] (indices) of a simple counter-clockwise polygon [[x, y], …] by ear clipping. */
function earClip(poly) {
  const idx = poly.map((_, i) => i),
    out = [];
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inside = (p, a, b, c) => cr(a, b, p) >= -1e-9 && cr(b, c, p) >= -1e-9 && cr(c, a, p) >= -1e-9;
  let guard = idx.length * idx.length;
  while (idx.length > 3 && guard-- > 0) {
    let cut = false;
    for (let m = 0; m < idx.length; m++) {
      const i = idx[(m + idx.length - 1) % idx.length],
        j = idx[m],
        k = idx[(m + 1) % idx.length];
      if (cr(poly[i], poly[j], poly[k]) <= 1e-12) continue;
      if (idx.some(q => q !== i && q !== j && q !== k && inside(poly[q], poly[i], poly[j], poly[k]))) continue;
      out.push([i, j, k]);
      idx.splice(m, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}
/**
 * A plate: the straight extrusion of a closed outline with a hole (a ring lug, a washer, a flange) from s0 to s1; the outline and
 * the hole are closed polygons [[x, y], …] that go round the centre c (star-shaped about it: the angle grows along the loop) and
 * lie one inside the other. map(s, x, y) gives the 3D point. The faces look outwards whatever the handedness of map: the two caps
 * are flat (the strip between the outline and the hole is cut by the angle round c), the walls — the outer one and the one of the
 * hole (its normals point into the hole) — are smooth round the loop and sharp at the edges to the caps. Without hole the cap is
 * a fan from c. With c = null (and no hole) the outline is any simple closed polygon (a fork lug: its slot is open): the caps are
 * cut by ear clipping.
 */
function extrudeLoops(mb, map, outer, hole, c, s0, s1, col, op) {
  const ccw = L => {
    let a = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i],
        q = L[(i + 1) % L.length];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return a > 0 ? L : L.slice().reverse();
  };
  const ang = p => {
    const t = Math.atan2(p[1] - c[1], p[0] - c[0]);
    return t < 0 ? t + TAU : t;
  };
  const start = L => {
    let k = 0;
    for (let i = 1; i < L.length; i++) if (ang(L[i]) < ang(L[k])) k = i;
    return L.slice(k).concat(L.slice(0, k));
  };
  const O = c ? start(ccw(outer)) : ccw(outer),
    Hl = c && hole && hole.length ? start(ccw(hole)) : null;
  // handedness of map: +1 when (x, y, s) is a right-handed system
  const o0 = map(0, 0, 0),
    px = map(0, 1, 0),
    py = map(0, 0, 1),
    ps = map(1, 0, 0);
  const a = [px[0] - o0[0], px[1] - o0[1], px[2] - o0[2]],
    b = [py[0] - o0[0], py[1] - o0[1], py[2] - o0[2]],
    d = [ps[0] - o0[0], ps[1] - o0[1], ps[2] - o0[2]];
  const hand =
    (a[1] * b[2] - a[2] * b[1]) * d[0] + (a[2] * b[0] - a[0] * b[2]) * d[1] + (a[0] * b[1] - a[1] * b[0]) * d[2] >= 0
      ? 1
      : -1;
  const T = (col_, p, q, r) => (hand > 0 ? mb.tri3(col_, p, q, r, op) : mb.tri3(col_, p, r, q, op));
  const P = (L, i, s) => map(s, L[i % L.length][0], L[i % L.length][1]);
  // the walls: smooth round the loop
  mb.smooth(true);
  for (let i = 0; i < O.length; i++) {
    T(col, P(O, i, s0), P(O, i + 1, s0), P(O, i + 1, s1));
    T(col, P(O, i, s0), P(O, i + 1, s1), P(O, i, s1));
  }
  if (Hl)
    for (let i = 0; i < Hl.length; i++) {
      T(col, P(Hl, i, s0), P(Hl, i + 1, s1), P(Hl, i + 1, s0));
      T(col, P(Hl, i, s0), P(Hl, i, s1), P(Hl, i + 1, s1));
    }
  // the caps: flat; the top one looks to +s, the bottom one to −s
  mb.smooth(false);
  const cap = (s, up) => {
    const F = (p, q, r) => (up ? T(col, p, q, r) : T(col, p, r, q));
    if (!c) {
      for (const [i, j, k] of earClip(O)) F(P(O, i, s), P(O, j, s), P(O, k, s));
      return;
    }
    if (!Hl) {
      for (let i = 0; i < O.length; i++) F(map(s, c[0], c[1]), P(O, i, s), P(O, i + 1, s));
      return;
    }
    let i = 0,
      j = 0;
    const no = O.length,
      nh = Hl.length;
    // the angle of the next vertex, counted over the full turn (the loop closes at 2π)
    const A = (L, k) => (k >= L.length ? ang(L[0]) + TAU : ang(L[k]));
    while (i < no || j < nh) {
      const takeO = j >= nh || (i < no && A(O, i + 1) <= A(Hl, j + 1));
      if (takeO) {
        F(P(O, i, s), P(O, i + 1, s), P(Hl, j, s));
        i++;
      } else {
        F(P(O, i, s), P(Hl, j + 1, s), P(Hl, j, s));
        j++;
      }
    }
  };
  cap(s1, true);
  cap(s0, false);
}
/**
 * A rectangular frame from a section with mitred corners: the rectangle x0..x1 × z0..z1 in the plane (x, z), section
 * points [w, d] — w inwards from the outer edge, d across the plane (depth). map(x, d, z) — to 3D.
 */
export function mitreRing(mb, map, x0, x1, z0, z1, sec, col) {
  const sides = [
    w => [
      [x0 + w, z0 + w],
      [x1 - w, z0 + w]
    ],
    w => [
      [x1 - w, z0 + w],
      [x1 - w, z1 - w]
    ],
    w => [
      [x1 - w, z1 - w],
      [x0 + w, z1 - w]
    ],
    w => [
      [x0 + w, z1 - w],
      [x0 + w, z0 + w]
    ]
  ];
  const n = sec.length;
  for (const sd of sides)
    for (let i = 0; i < n; i++) {
      const a = sec[i],
        b = sec[(i + 1) % n];
      const [a0, a1] = sd(a[0]),
        [b0, b1] = sd(b[0]);
      const A0 = map(a0[0], a[1], a0[1]),
        A1 = map(a1[0], a[1], a1[1]),
        B0 = map(b0[0], b[1], b0[1]),
        B1 = map(b1[0], b[1], b1[1]);
      mb.tri3(col, A0, B0, B1);
      mb.tri3(col, A0, B1, A1);
    }
}
/** The radius at which a flexible (round) duct is rounded in the 3D model and on the plan: one value for both views. */
export const flexRoundR = e => Math.max(((+e.d || 0) / 2 + (+e.ins || 0)) * 2.2, 140);
// round the corners of a 3D polyline. rad: bend radius (number) or (i,deg,l1,l2)=>tangent length;
// circ: true (or (i)=>true) makes the bend a circular arc of radius tangent/tan(deg/2) instead of the quadratic curve
export function roundPath(pts, rad, circ) {
  const V = (a, b) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      l = Math.hypot(d[0], d[1], d[2]);
    return [l > 1e-9 ? [d[0] / l, d[1] / l, d[2] / l] : [0, 0, 0], l];
  };
  const P = [];
  for (const p of pts) {
    const l = P[P.length - 1];
    if (!l || Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 1e-4) P.push(p);
  }
  const out = [P[0]],
    bends = [];
  if (P.length < 3) {
    for (let i = 1; i < P.length; i++) out.push(P[i]);
    return { pts: out, bends };
  }
  for (let i = 1; i < P.length - 1; i++) {
    const [u, l1] = V(P[i - 1], P[i]),
      [w, l2] = V(P[i], P[i + 1]);
    const deg = (Math.acos(Math.max(-1, Math.min(1, u[0] * w[0] + u[1] * w[1] + u[2] * w[2]))) * 180) / Math.PI;
    if (deg < 0.8 || deg > 178) {
      out.push(P[i]);
      continue;
    }
    let k = typeof rad === 'function' ? rad(i, deg, l1, l2) : rad * Math.tan((deg * Math.PI) / 360);
    const useArc = typeof circ === 'function' ? circ(i) : circ;
    // a circular arc may use a whole leg (the planner has shared the legs between the turns); the old bend only half
    k = Math.max(0, useArc ? Math.min(k, l1 - 1e-6, l2 - 1e-6) : Math.min(k, l1 * 0.5, l2 * 0.5));
    if (k < 1e-3) {
      out.push(P[i]);
      continue;
    }
    const A = [P[i][0] - u[0] * k, P[i][1] - u[1] * k, P[i][2] - u[2] * k],
      B = [P[i][0] + w[0] * k, P[i][1] + w[1] * k, P[i][2] + w[2] * k];
    const ns = Math.max(4, Math.min(48, Math.ceil(deg / (7.5 / meshState.TQK))));
    const a = out.length;
    if (useArc) {
      const th = (deg * Math.PI) / 180,
        R = k / Math.tan(th / 2),
        cs = u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
      const nn = [w[0] - u[0] * cs, w[1] - u[1] * cs, w[2] - u[2] * cs],
        nl = Math.hypot(nn[0], nn[1], nn[2]) || 1;
      const n = [nn[0] / nl, nn[1] / nl, nn[2] / nl];
      const C = [A[0] + n[0] * R, A[1] + n[1] * R, A[2] + n[2] * R];
      for (let t = 0; t <= ns; t++) {
        const f = (th * t) / ns;
        out.push([
          C[0] - n[0] * R * Math.cos(f) + u[0] * R * Math.sin(f),
          C[1] - n[1] * R * Math.cos(f) + u[1] * R * Math.sin(f),
          C[2] - n[2] * R * Math.cos(f) + u[2] * R * Math.sin(f)
        ]);
      }
      bends.push({ i, a, b: out.length - 1, deg });
      continue;
    }
    for (let t = 0; t <= ns; t++) {
      const s = t / ns,
        c0 = (1 - s) * (1 - s),
        c1 = 2 * (1 - s) * s,
        c2 = s * s;
      out.push([
        c0 * A[0] + c1 * P[i][0] + c2 * B[0],
        c0 * A[1] + c1 * P[i][1] + c2 * B[1],
        c0 * A[2] + c1 * P[i][2] + c2 * B[2]
      ]);
    }
    bends.push({ i, a, b: out.length - 1, deg });
  }
  out.push(P[P.length - 1]);
  return { pts: out, bends };
}
export function MB(xf) {
  const G = new Map();
  const T = xf || ((x, y, z) => [x, y, z]);
  let TAG = '',
    SM = false,
    RIB = false,
    SEAM = 0,
    LOD = '',
    SPOT = null,
    HW = false,
    DET = false,
    GRP = '',
    /** mb.grpRuns: the moving groups do not split the meshes, each mesh carries the runs of its triangles by group */
    RUNS = false,
    /** surface descriptor of the groups that follow (core/surface.js) or a function colour → descriptor, and the origin of its UV */
    SURF = null,
    SURFO = [0, 0, 0];
  const surfOf = col => (typeof SURF === 'function' ? SURF(col) : SURF);
  const g = (col, op, sm) => {
    const SD = surfOf(col);
    op = op ?? 1;
    const S_ = SM || !!sm;
    const k =
      col +
      '|' +
      op +
      '|' +
      TAG +
      (S_ ? '|s' : '') +
      (RIB ? '|r' : '') +
      (SEAM ? '|m' + SEAM : '') +
      (LOD || DET ? '|L' + (LOD || 'n') : '') +
      (DET ? '|D' : '') +
      (SPOT ? '|C' + SPOT.k : '') +
      (HW ? '|H' : '') +
      (GRP && !RUNS ? '|G' + GRP : '') +
      (SD ? '|S' + surfKey(SD) : '');
    if (!G.has(k))
      G.set(k, {
        sd: SD,
        uv: SD ? [] : null,
        c: Array.isArray(col) ? col : hex2rgb(col),
        op,
        p: [],
        tag: TAG,
        sm: S_,
        lod: LOD || (DET ? 'n' : ''),
        det: DET,
        spot: SPOT,
        rib: RIB,
        seam: SEAM,
        hw: HW,
        grp: RUNS ? '' : GRP,
        runs: []
      });
    const grp = G.get(k);
    if (RUNS && (grp.runs.length ? grp.runs[grp.runs.length - 1][0] : '') !== GRP)
      grp.runs.push([GRP, grp.p.length / 9]);
    if (grp.uv) UVOF.set(grp.p, grp);
    return grp.p;
  };
  /** array of positions → its group (to push the UV with the positions) */
  const UVOF = new Map();
  const tri = (a, p, q, r) => {
    if (CAP) {
      CAP.push(a, p, q, r);
      return;
    }
    a.push(...T(p[0], p[1], p[2]), ...T(q[0], q[1], q[2]), ...T(r[0], r[1], r[2]));
    const gr = UVOF.get(a);
    if (gr) {
      const ax = surfAxis(p, q, r),
        o = SURFO,
        i = ax === 2 ? 0 : ax === 1 ? 0 : 1,
        j = ax === 2 ? 1 : 2;
      for (const v of [p, q, r]) gr.uv.push(...surfUV(gr.sd, v[i] - o[i], v[j] - o[j]));
    }
  };
  /** Round pockets cut into the back face (the plane y = pk.y, the normal −y) of the boxes that follow: [{ x, z, r, d, y }]. */
  let PK = [];
  /** The pockets of PK whose circle lies inside the rectangle xa…xb × za…zb of the plane y (a pocket cut across two boxes is not cut). */
  const pocketsIn = (xa, xb, za, zb, y) =>
    PK.filter(
      k =>
        Math.abs(k.y - y) < 1e-6 &&
        k.x - k.r > xa + 0.2 &&
        k.x + k.r < xb - 0.2 &&
        k.z - k.r > za + 0.2 &&
        k.z + k.r < zb - 0.2
    );
  /** The rectangle xa…xb × za…zb of the plane y, normal −y, as two triangles. */
  const rectFace = (a, xa, xb, za, zb, y) => {
    tri(a, [xa, y, za], [xb, y, za], [xb, y, zb]);
    tri(a, [xa, y, za], [xb, y, zb], [xa, y, zb]);
  };
  /**
   * The rectangle xa…xb × za…zb of the plane y (normal −y) with a round hole pk (the hole lies inside), the wall of the pocket
   * (normals to the axis) and its floor at the depth dd. The ring between the circle and the rectangle is cut by rays from the
   * centre through the points of the circle and the corners of the rectangle, so the wall and the face share their vertices.
   */
  const pocketCell = (a, wall, floor, pk, xa, xb, za, zb, y, dd) => {
    const n = segQ(28, pk.r);
    const A = [];
    for (let k = 0; k < n; k++) A.push((k / n) * TAU);
    for (const [px, pz] of [
      [xa, za],
      [xb, za],
      [xb, zb],
      [xa, zb]
    ]) {
      const t = Math.atan2(pz - pk.z, px - pk.x);
      A.push(t < 0 ? t + TAU : t);
    }
    A.sort((p, q) => p - q);
    const U = A.filter((t, i) => i === 0 || t - A[i - 1] > 1e-6);
    const P = (t, yy) => [pk.x + pk.r * Math.cos(t), yy, pk.z + pk.r * Math.sin(t)];
    const Q = t => {
      const dx = Math.cos(t),
        dz = Math.sin(t);
      const tx = dx > 1e-9 ? (xb - pk.x) / dx : dx < -1e-9 ? (xa - pk.x) / dx : 1e9,
        tz = dz > 1e-9 ? (zb - pk.z) / dz : dz < -1e-9 ? (za - pk.z) / dz : 1e9;
      const k = Math.min(tx, tz);
      return [pk.x + k * dx, y, pk.z + k * dz];
    };
    const C = [pk.x, y + dd, pk.z];
    for (let i = 0; i < U.length; i++) {
      const t0 = U[i],
        t1 = i + 1 < U.length ? U[i + 1] : U[0] + TAU;
      tri(a, P(t0, y), Q(t0), Q(t1));
      tri(a, P(t0, y), Q(t1), P(t1, y));
      tri(wall, P(t0, y), P(t1, y), P(t1, y + dd));
      tri(wall, P(t0, y), P(t1, y + dd), P(t0, y + dd));
      tri(floor, C, P(t0, y + dd), P(t1, y + dd));
    }
  };
  /** The rectangle of the back face with the pockets of PK that lie inside it (one band per pocket); returns false if there is none. */
  const pocketFace = (a, col, op, xa, xb, za, zb, y, th) => {
    const ks = pocketsIn(xa, xb, za, zb, y).sort((p, q) => p.z - q.z);
    const use = ks.filter((k, i) => i === 0 || k.z - ks[i - 1].z > k.r + ks[i - 1].r + 1);
    if (!use.length) return false;
    const rgb = Array.isArray(col) ? col : hex2rgb(col);
    const wall = g(
        rgb.map(v => v * 0.78),
        op,
        true
      ),
      floor = g(
        rgb.map(v => v * 0.62),
        op
      );
    let z = za;
    use.forEach((k, i) => {
      const zt = i + 1 < use.length ? (k.z + use[i + 1].z) / 2 : zb;
      pocketCell(a, wall, floor, k, xa, xb, z, zt, y, Math.max(1, Math.min(k.d, th - 1)));
      z = zt;
    });
    return true;
  };
  /**
   * Bores (round holes with a profile) cut into the boxes that follow (mb.bores): [{ p: [x, y, z], a, s, prof, thru }] — `p` the centre of the
   * hole in the plane of the face it enters, `a` the axis of the hole (0 x, 1 y, 2 z), `s` the outward normal of that face along the axis (±1),
   * `prof` [[r, depth]…] the profile from the opening inwards (a wall where r stays, a cone where it falls, a floor ring where the depth stays),
   * `thru` — the hole goes through the whole box (the last point is taken to the opposite face, which gets the opening too).
   */
  let BR = [];
  /** Segments of the circle of a bore of radius r: coarse (a few hundred bores in a wardrobe), the cup of a hinge finer. */
  const boreSeg = r => (r <= 3.2 ? 10 : r <= 8 ? 14 : r <= 20 ? 24 : 32);
  /** Triangle (p, q, r) wound so that its normal looks along `hint`. */
  const triN = (a, p, q, r, hint) => {
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
      w = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) tri(a, p, r, q);
    else tri(a, p, q, r);
  };
  /**
   * The bores of BR (and the pockets of PK, which are bores of the back face) that fall on the faces of the box lo…hi:
   * a Map 'ia,s' → [{ u, v, r, prof, entry, th }] (the circle of the opening lies inside the face).
   */
  const boresOnBox = (lo, hi) => {
    const all = BR.slice();
    for (const k of PK)
      all.push({
        p: [k.x, k.y, k.z],
        a: 1,
        s: -1,
        prof: [
          [k.r, 0],
          [k.r, k.d]
        ],
        thru: false,
        pk: true
      });
    const out = new Map();
    for (const b of all) {
      const ia = b.a,
        th = hi[ia] - lo[ia];
      const ib = (ia + 1) % 3,
        ic = (ia + 2) % 3;
      const pr = b.prof.map(q => [q[0], q[1]]);
      if (b.thru) {
        pr[pr.length - 1][1] = th;
        while (pr.length > 2 && pr[pr.length - 2][1] >= th - 1e-6) pr.splice(pr.length - 2, 1);
      } else {
        const lim = Math.max(1, th - 1);
        for (const q of pr) q[1] = Math.min(q[1], lim);
      }
      for (const entry of b.thru ? [true, false] : [true]) {
        const sg = entry ? b.s : -b.s;
        const plane = sg > 0 ? hi[ia] : lo[ia];
        const want = entry ? b.p[ia] : b.p[ia] + sg * th;
        if (Math.abs(plane - want) > 0.3) continue;
        const sd = sg > 0 ? 1 : 0;
        const u0 = sg > 0 ? ib : ic,
          v0 = sg > 0 ? ic : ib;
        const r = entry ? pr[0][0] : pr[pr.length - 1][0];
        const cu = b.p[u0],
          cv = b.p[v0];
        if (cu - r <= lo[u0] + 0.2 || cu + r >= hi[u0] - 0.2 || cv - r <= lo[v0] + 0.2 || cv + r >= hi[v0] - 0.2)
          continue;
        const key = ia + ',' + sd;
        if (!out.has(key)) out.set(key, []);
        out.get(key).push({ u: cu, v: cv, r, prof: pr, entry, th, thru: !!b.thru });
      }
    }
    return out;
  };
  /**
   * One cell ua…ub × va…vb of a face with the hole `h` (the circle lies inside it): the face around the circle, the walls and floors of
   * the profile. (u, v) → xyz by the axes uAx, vAx; the depth runs against the outward normal sg of the axis ia.
   */
  const boreCell = (a, wall, floor, h, ia, sg, plane, uAx, vAx, ua, ub, va, vb) => {
    const n = boreSeg(h.r);
    const A = [];
    for (let k = 0; k < n; k++) A.push((k / n) * TAU);
    for (const [pu, pv] of [
      [ua, va],
      [ub, va],
      [ub, vb],
      [ua, vb]
    ]) {
      const t = Math.atan2(pv - h.v, pu - h.u);
      A.push(t < 0 ? t + TAU : t);
    }
    A.sort((p, q) => p - q);
    const U = A.filter((t, i) => i === 0 || t - A[i - 1] > 1e-6);
    const X = (u, v, d) => {
      const o = [0, 0, 0];
      o[ia] = plane - sg * d;
      o[uAx] = u;
      o[vAx] = v;
      return o;
    };
    const nOut = [0, 0, 0];
    nOut[ia] = sg;
    const P = (t, r, d) => X(h.u + r * Math.cos(t), h.v + r * Math.sin(t), d);
    const Q = t => {
      const dx = Math.cos(t),
        dz = Math.sin(t);
      const tx = dx > 1e-9 ? (ub - h.u) / dx : dx < -1e-9 ? (ua - h.u) / dx : 1e9,
        tz = dz > 1e-9 ? (vb - h.v) / dz : dz < -1e-9 ? (va - h.v) / dz : 1e9;
      const k = Math.min(tx, tz);
      return X(h.u + k * dx, h.v + k * dz, 0);
    };
    const pf = h.prof,
      last = pf[pf.length - 1];
    for (let i = 0; i < U.length; i++) {
      const t0 = U[i],
        t1 = i + 1 < U.length ? U[i + 1] : U[0] + TAU,
        tm = (t0 + t1) / 2;
      triN(a, P(t0, h.r, 0), Q(t0), Q(t1), nOut);
      triN(a, P(t0, h.r, 0), Q(t1), P(t1, h.r, 0), nOut);
      if (!h.entry) continue;
      // radial direction at the middle of the segment, in xyz
      const rad = X(Math.cos(tm), Math.sin(tm), 0);
      rad[ia] = 0;
      for (let j = 0; j + 1 < pf.length; j++) {
        const [r0, d0] = pf[j],
          [r1, d1] = pf[j + 1];
        if (Math.abs(r1 - r0) < 1e-9 && Math.abs(d1 - d0) < 1e-9) continue;
        const nr = -(d1 - d0),
          nd = r1 - r0;
        const hint = [rad[0] * nr, rad[1] * nr, rad[2] * nr];
        hint[ia] += nd * -sg;
        const sel = Math.abs(d1 - d0) < 1e-9 ? floor : wall;
        triN(sel, P(t0, r0, d0), P(t1, r0, d0), P(t1, r1, d1), hint);
        triN(sel, P(t0, r0, d0), P(t1, r1, d1), P(t0, r1, d1), hint);
      }
      if (last[0] > 1e-6 && !h.thru)
        triN(floor, P(t0, 0, last[1]), P(t0, last[0], last[1]), P(t1, last[0], last[1]), nOut);
    }
  };
  /**
   * The face (axis ia, outward normal sg) of a box with the holes `hs`: rows of the holes (merged by v), the plain strips between them, and
   * a cell around every hole. Returns nothing; the triangles go to `a`, the walls to `wall`, the floors to `floor`.
   */
  const holedFace = (a, wall, floor, ia, sg, plane, lo, hi, hs) => {
    const ib = (ia + 1) % 3,
      ic = (ia + 2) % 3;
    const uAx = sg > 0 ? ib : ic,
      vAx = sg > 0 ? ic : ib;
    const nOut = [0, 0, 0];
    nOut[ia] = sg;
    const rect = (ua, ub, va, vb) => {
      if (ub - ua < 1e-6 || vb - va < 1e-6) return;
      const X = (u, v) => {
        const o = [0, 0, 0];
        o[ia] = plane;
        o[uAx] = u;
        o[vAx] = v;
        return o;
      };
      triN(a, X(ua, va), X(ub, va), X(ub, vb), nOut);
      triN(a, X(ua, va), X(ub, vb), X(ua, vb), nOut);
    };
    const u0 = lo[uAx],
      u1 = hi[uAx];
    let z = lo[vAx];
    const rows = [];
    for (const h of hs.slice().sort((p, q) => p.v - q.v)) {
      const r = rows[rows.length - 1];
      if (r && h.v - h.r <= r.vb) {
        r.vb = Math.max(r.vb, h.v + h.r);
        r.hs.push(h);
      } else rows.push({ va: h.v - h.r, vb: h.v + h.r, hs: [h] });
    }
    for (const r of rows) {
      rect(u0, u1, z, r.va);
      let x = u0;
      let lastEnd = -1e9;
      for (const h of r.hs.sort((p, q) => p.u - q.u)) {
        if (h.u - h.r < lastEnd) continue; // two holes in one cell: the second is not cut
        rect(x, h.u - h.r, r.va, r.vb);
        boreCell(a, wall, floor, h, ia, sg, plane, uAx, vAx, h.u - h.r, h.u + h.r, r.va, r.vb);
        x = h.u + h.r;
        lastEnd = x;
      }
      rect(x, u1, r.va, r.vb);
      z = r.vb;
    }
    rect(u0, u1, z, hi[vAx]);
  };
  /**
   * Shaped cuts (mb.cuts): solids subtracted from the boxes (box, rbox) that follow and from what `mb.solid(fn)` draws — a mortise of a
   * hinge in steps, the pocket of a lock, a profile hole; [{ bb: [lo, hi], P: polygons of core/csg.js }]. CAP — the triangles of the solid
   * being captured (group array, p, q, r, …) while a cut solid is drawn.
   */
  let CUTS = [],
    CAP = null,
    CUT_WHOLE = false,
    CUT_DIRECT = null;
  /** A cut grows by this much, mm: no face of a cut lies in a face of the solid (the BSP of core/csg.js splits such faces badly). */
  const CUT_GROW = 0.013;
  /** The cuts whose box overlaps the box lo…hi (a touch does not count). */
  const cutsOn = (lo, hi) =>
    CUTS.filter(c => [0, 1, 2].every(i => c.bb[0][i] < hi[i] - 1e-6 && c.bb[1][i] > lo[i] + 1e-6));
  /**
   * Subtracts the cuts from the captured closed solid `cap` and draws the rest: the faces of the solid go to their own groups, the walls
   * and floors of the cuts to a darker group of the colour of the solid (a milled face reads as a cut). A solid wound inwards (a profile
   * swept the other way) is turned over for the operation and back after it.
   */
  const cutFlush = cap => {
    const lo = [1e18, 1e18, 1e18],
      hi = [-1e18, -1e18, -1e18];
    for (let i = 0; i < cap.length; i += 4)
      for (let k = 1; k <= 3; k++)
        for (let j = 0; j < 3; j++) {
          const v = cap[i + k][j];
          if (v < lo[j]) lo[j] = v;
          if (v > hi[j]) hi[j] = v;
        }
    const on = cap.length ? cutsOn(lo, hi) : [];
    if (!on.length) {
      for (let i = 0; i < cap.length; i += 4) tri(cap[i], cap[i + 1], cap[i + 2], cap[i + 3]);
      return;
    }
    const arrs = [];
    let P = [],
      vol = 0;
    for (let i = 0; i < cap.length; i += 4) {
      const a = cap[i],
        p = cap[i + 1],
        q = cap[i + 2],
        r = cap[i + 3];
      let k = arrs.indexOf(a);
      if (k < 0) k = arrs.push(a) - 1;
      const pg = csgPoly([p, q, r], k);
      if (!pg) continue;
      P.push(pg);
      vol +=
        p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
    }
    const inv = vol < 0;
    if (inv) P = P.map(csgFlip);
    for (const c of on) P = csgSubtract(P, c.P);
    if (inv) P = P.map(csgFlip);
    cutWeld(P);
    // the colour of the solid: the group of its first triangle
    let gr = null;
    for (const v of G.values()) if (v.p === arrs[0]) gr = v;
    const wall = gr
      ? g(
          gr.c.map(v => v * 0.78),
          gr.op
        )
      : arrs[0];
    // a triangle has three vertices of its polygon or, with a vertex welded into an edge (cutWeld), a fan from the centre: no triangle
    // is flat, every piece of an edge belongs to one triangle
    for (const pg of P) {
      const a = typeof pg.s === 'number' ? arrs[pg.s] : wall,
        v = pg.v,
        n = v.length;
      if (n === 3) {
        tri(a, v[0], v[1], v[2]);
        continue;
      }
      const c = [0, 0, 0];
      for (const q of v) for (let k = 0; k < 3; k++) c[k] += q[k] / n;
      for (let j = 0; j < n; j++) tri(a, c, v[j], v[(j + 1) % n]);
    }
  };
  /**
   * Removes the T-junctions of the polygons of a cut solid (a vertex of one polygon lying inside an edge of another): the vertex is put
   * into that edge too, so the triangles of the neighbours share their edges — the outline of the 3D (view3d featureEdges) draws an edge
   * that has one triangle only, and without this the faces split by core/csg.js would show their seams.
   * @param {Array<{v: number[][]}>} P polygons, changed in place
   */
  const cutWeld = P => {
    const E = 1e-3;
    const seen = new Set();
    let V = [];
    for (const pg of P)
      for (const v of pg.v) {
        const k = Math.round(v[0] * 1e4) + ',' + Math.round(v[1] * 1e4) + ',' + Math.round(v[2] * 1e4);
        if (seen.has(k)) continue;
        seen.add(k);
        V.push(v);
      }
    // the vertices in the order of x and in the cells of a grid: an edge looks at those within its range of x or in the cells of its box,
    // whichever is fewer (a long edge of a wall — the first, the short edges of a mortise with thousands of vertices — the second)
    V = V.sort((p, q) => p[0] - q[0]);
    const N = V.length,
      X = Float64Array.from(V, v => v[0]),
      Y = Float64Array.from(V, v => v[1]),
      Z = Float64Array.from(V, v => v[2]);
    const C = 25,
      cell = v => Math.floor(v / C),
      key = (i, j, k) => (i * 8192 + j) * 8192 + k;
    const grid = new Map();
    for (let k = 0; k < N; k++) {
      const c = key(cell(X[k]), cell(Y[k]), cell(Z[k])),
        l = grid.get(c);
      if (l) l.push(k);
      else grid.set(c, [k]);
    }
    const from = x => {
      let a = 0,
        b = N;
      while (a < b) {
        const m = (a + b) >> 1;
        if (X[m] < x) a = m + 1;
        else b = m;
      }
      return a;
    };
    for (const pg of P) {
      const out = [],
        n = pg.v.length;
      for (let i = 0; i < n; i++) {
        const a = pg.v[i],
          b = pg.v[(i + 1) % n];
        out.push(a);
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          dz = b[2] - a[2],
          L2 = dx * dx + dy * dy + dz * dz;
        if (L2 < 1e-8) continue;
        const x0 = Math.min(a[0], b[0]) - E,
          x1 = Math.max(a[0], b[0]) + E,
          y0 = Math.min(a[1], b[1]) - E,
          y1 = Math.max(a[1], b[1]) + E,
          z0 = Math.min(a[2], b[2]) - E,
          z1 = Math.max(a[2], b[2]) + E;
        const on = [];
        const test = k => {
          if (X[k] < x0 || X[k] > x1 || Y[k] < y0 || Y[k] > y1 || Z[k] < z0 || Z[k] > z1) return;
          const t = ((X[k] - a[0]) * dx + (Y[k] - a[1]) * dy + (Z[k] - a[2]) * dz) / L2;
          if (t <= 1e-6 || t >= 1 - 1e-6) return;
          const ex = a[0] + dx * t - X[k],
            ey = a[1] + dy * t - Y[k],
            ez = a[2] + dz * t - Z[k];
          if (ex * ex + ey * ey + ez * ez < E * E) on.push([t, V[k]]);
        };
        const k0 = from(x0),
          k1 = from(x1);
        const i0 = cell(x0),
          i1 = cell(x1),
          j0 = cell(y0),
          j1 = cell(y1),
          l0 = cell(z0),
          l1 = cell(z1);
        if ((k1 - k0) / 4 <= (i1 - i0 + 1) * (j1 - j0 + 1) * (l1 - l0 + 1)) for (let k = k0; k < k1; k++) test(k);
        else
          for (let i = i0; i <= i1; i++)
            for (let j = j0; j <= j1; j++)
              for (let l = l0; l <= l1; l++) {
                const c = grid.get(key(i, j, l));
                if (c) for (const k of c) test(k);
              }
        on.sort((p, q) => p[0] - q[0]);
        for (const [, v] of on) out.push(v);
      }
      pg.v = out;
    }
  };
  /**
   * Draws `fn` as one closed solid with the cuts subtracted. With no level of detail set, the cut solid is drawn near the camera (lod 'n')
   * and the plain one from afar (lod 'f') — as the drilled panels of the furniture (drill-3d.js dr3Box); on a phone (meshState.lite) — the
   * plain one only, at any distance.
   */
  const cutRun = fn => {
    if (CAP) return fn();
    // `whole` cuts (a hole through a wall) are part of the shape: cut at any distance and on a phone, no plain stand-in
    const split = LOD === '' && !DET && !HW && !CUT_WHOLE;
    // a phone (meshState.lite) builds no near-only part (meshes() drops lod 'n'): the plain solid is drawn at any distance, as dr3Box does —
    // else the far stand-in hides near the camera and nothing takes its place (the leaf of a door vanished, v59.218)
    if (split && meshState.lite) {
      const C = CUTS;
      CUTS = [];
      try {
        return fn();
      } finally {
        CUTS = C;
      }
    }
    if (split) {
      const C = CUTS;
      CUTS = [];
      LOD = 'f';
      fn();
      CUTS = C;
      LOD = 'n';
    }
    CAP = [];
    try {
      fn();
    } finally {
      const cap = CAP;
      CAP = null;
      cutFlush(cap);
      if (split) LOD = '';
    }
  };
  /**
   * A cut of mb.cuts as a solid of core/csg.js with its box: { box: [x0, y0, z0, x1, y1, z1] } — a box; { poly: [[u, v]…], a, t0, t1 } —
   * a prism along the axis a (0 x, 1 y, 2 z) from t0 to t1, the outline in the axes (a + 1) % 3, (a + 2) % 3; { cyl: [u, v], r, a, t0, t1, n }
   * — a round hole as a prism of n sides (the polygon goes round the circle: the hole is not smaller than r). With `fr` = { o, u, v, n } (unit
   * vectors, a right-handed frame) the prism of `poly` / `cyl` is oblique: the outline lies in (u, v) at o and runs along n from t0 to t1 —
   * a hole drilled at an angle to the faces of the solid (a duct or a pipe through a wall).
   */
  const cutSolid = c => {
    const e = CUT_GROW;
    if (c.box) {
      const b = c.box,
        lo = [Math.min(b[0], b[3]) - e, Math.min(b[1], b[4]) - e, Math.min(b[2], b[5]) - e],
        hi = [Math.max(b[0], b[3]) + e, Math.max(b[1], b[4]) + e, Math.max(b[2], b[5]) + e];
      const E = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1]
      ];
      return {
        bb: [lo, hi],
        P: prismSolid(
          { o: [0, 0, 0], u: E[0], v: E[1], n: E[2] },
          [
            [lo[0], lo[1]],
            [hi[0], lo[1]],
            [hi[0], hi[1]],
            [lo[0], hi[1]]
          ],
          lo[2],
          hi[2],
          'cut'
        )
      };
    }
    const a = c.a | 0,
      ib = (a + 1) % 3,
      ic = (a + 2) % 3;
    let pts = c.poly;
    if (c.cyl) {
      const n = c.n || boreSeg(c.r) + 2,
        R = c.r / Math.cos(Math.PI / n);
      pts = [];
      for (let k = 0; k < n; k++)
        pts.push([c.cyl[0] + R * Math.cos((k / n) * TAU), c.cyl[1] + R * Math.sin((k / n) * TAU)]);
    }
    // the outline grows by e too (each vertex along the bisector of its edges): a face of the item that lies on the wall of the mortise
    // is not inside the solid
    {
      let ar = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i],
          q = pts[(i + 1) % pts.length];
        ar += p[0] * q[1] - q[0] * p[1];
      }
      const sg = ar > 0 ? 1 : -1,
        n = pts.length;
      const nrm = (p, q) => {
        const dx = q[0] - p[0],
          dy = q[1] - p[1],
          l = Math.hypot(dx, dy) || 1;
        return [(sg * dy) / l, (-sg * dx) / l];
      };
      pts = pts.map((p, i) => {
        const a = nrm(pts[(i + n - 1) % n], p),
          b = nrm(p, pts[(i + 1) % n]);
        const k = e / Math.max(0.2, 1 + a[0] * b[0] + a[1] * b[1]);
        return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k];
      });
    }
    const E = i => [0, 1, 2].map(j => (j === i ? 1 : 0));
    const t0 = Math.min(c.t0, c.t1) - e,
      t1 = Math.max(c.t0, c.t1) + e;
    if (c.fr) {
      const F = c.fr,
        P0 = prismSolid(F, pts, t0, t1, 'cut');
      // the sides of the prism come last; four of them a quarter of the outline apart go first — the BSP of the cut then splits a
      // big face of the solid into four big pieces round the hole and cuts only the small patch in the middle by the other sides
      // (else every side sends a long sliver from the hole to the far edge of the face, and the welding of the seams crawls)
      const n = pts.length,
        caps = P0.length - n;
      let P = P0;
      if (n > 4 && caps >= 0) {
        const first = [0, Math.round(n / 4), Math.round(n / 2), Math.round((3 * n) / 4)];
        const sides = P0.slice(caps);
        P = [...first.map(i => sides[i]), ...P0.slice(0, caps), ...sides.filter((_, i) => !first.includes(i))];
      }
      const lo = [1e18, 1e18, 1e18],
        hi = [-1e18, -1e18, -1e18];
      for (const pg of P)
        for (const v of pg.v)
          for (let j = 0; j < 3; j++) {
            if (v[j] < lo[j]) lo[j] = v[j];
            if (v[j] > hi[j]) hi[j] = v[j];
          }
      return { bb: [lo, hi], P };
    }
    const lo = [0, 0, 0],
      hi = [0, 0, 0];
    lo[a] = t0;
    hi[a] = t1;
    lo[ib] = Math.min(...pts.map(q => q[0]));
    hi[ib] = Math.max(...pts.map(q => q[0]));
    lo[ic] = Math.min(...pts.map(q => q[1]));
    hi[ic] = Math.max(...pts.map(q => q[1]));
    return { bb: [lo, hi], P: prismSolid({ o: [0, 0, 0], u: E(ib), v: E(ic), n: E(a) }, pts, t0, t1, 'cut') };
  };
  const sweepFn = (pts, r, col, seg, op, caps, alt) => {
    // r: one radius, or one per point (a profile along the path: ribs of a corrugated pipe, a taper)
    const Q = [],
      RR = Array.isArray(r) ? [] : null;
    pts.forEach((p, k) => {
      const l = Q[Q.length - 1];
      if (!l || Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 1e-4) {
        Q.push(p);
        if (RR) RR.push(r[k]);
      }
    });
    const n = Q.length;
    if (RR) r = Math.max(...RR);
    if (n < 2 || !(r > 0)) return;
    seg = segQ(seg || 14, r);
    const ar = g(col, op, true);
    // alt: the pieces between the rings go to two groups by turns (the group key differs by 1e-4 in the seam threshold), so the
    // smooth shading never averages across a ring — a hard edge at every joint of an elbow made of segments
    let ar2 = ar;
    if (alt) {
      const s0 = SEAM;
      SEAM = s0 + 1e-4;
      ar2 = g(col, op, true);
      SEAM = s0;
    }
    const nr = v => {
      const l = Math.hypot(v[0], v[1], v[2]);
      return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : null;
    };
    const D = [];
    for (let i = 0; i < n - 1; i++) D.push(nr([Q[i + 1][0] - Q[i][0], Q[i + 1][1] - Q[i][1], Q[i + 1][2] - Q[i][2]]));
    const Tn = Q.map((_, i) =>
      i === 0
        ? D[0]
        : i === n - 1
          ? D[n - 2]
          : nr([D[i - 1][0] + D[i][0], D[i - 1][1] + D[i][1], D[i - 1][2] + D[i][2]]) || D[i]
    );
    const perp = d => {
      const w = Math.abs(d[2]) < 0.9 ? [-d[1], d[0], 0] : [1, 0, 0];
      const k = w[0] * d[0] + w[1] * d[1] + w[2] * d[2];
      return nr([w[0] - d[0] * k, w[1] - d[1] * k, w[2] - d[2] * k]);
    };
    let u = perp(Tn[0]);
    const R = [],
      cs = [],
      sn = [];
    for (let j = 0; j < seg; j++) {
      cs.push(Math.cos((j / seg) * TAU));
      sn.push(Math.sin((j / seg) * TAU));
    }
    for (let i = 0; i < n; i++) {
      const t = Tn[i];
      if (i > 0) {
        const k = u[0] * t[0] + u[1] * t[1] + u[2] * t[2];
        u = nr([u[0] - t[0] * k, u[1] - t[1] * k, u[2] - t[2] * k]) || perp(t);
      }
      const v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
      let bh = null,
        s = 1;
      if (i > 0 && i < n - 1) {
        const c = D[i - 1][0] * t[0] + D[i - 1][1] * t[1] + D[i - 1][2] * t[2];
        if (c < 0.9999) {
          const bb = [D[i][0] - D[i - 1][0], D[i][1] - D[i - 1][1], D[i][2] - D[i - 1][2]];
          const kk = bb[0] * t[0] + bb[1] * t[1] + bb[2] * t[2];
          bh = nr([bb[0] - t[0] * kk, bb[1] - t[1] * kk, bb[2] - t[2] * kk]);
          s = 1 / Math.max(c, 0.3);
        }
      }
      const ring = [],
        ri = RR ? RR[i] : r;
      for (let j = 0; j < seg; j++) {
        let o = [
          (u[0] * cs[j] + v[0] * sn[j]) * ri,
          (u[1] * cs[j] + v[1] * sn[j]) * ri,
          (u[2] * cs[j] + v[2] * sn[j]) * ri
        ];
        if (bh) {
          const ob = (o[0] * bh[0] + o[1] * bh[1] + o[2] * bh[2]) * (s - 1);
          o = [o[0] + bh[0] * ob, o[1] + bh[1] * ob, o[2] + bh[2] * ob];
        }
        ring.push([Q[i][0] + o[0], Q[i][1] + o[1], Q[i][2] + o[2]]);
      }
      R.push(ring);
    }
    for (let i = 0; i < n - 1; i++) {
      const A = R[i],
        B = R[i + 1];
      for (let j = 0; j < seg; j++) {
        const j2 = (j + 1) % seg;
        tri(i % 2 ? ar2 : ar, A[j], A[j2], B[j2]);
        tri(i % 2 ? ar2 : ar, A[j], B[j2], B[j]);
      }
    }
    if (caps ?? (op == null || op >= 1)) {
      const A = R[0],
        B = R[n - 1];
      for (let j = 0; j < seg; j++) {
        const j2 = (j + 1) % seg;
        tri(ar, Q[0], A[j2], A[j]);
        tri(ar, Q[n - 1], B[j], B[j2]);
      }
    }
  };
  return {
    sweep(pts, r, col, seg, op, caps, alt) {
      sweepFn(pts, r, col, seg, op, caps, alt);
    },
    tag(t) {
      TAG = t || '';
    },
    /**
     * The surface of the groups that follow: a descriptor of core/surface.js (surfDesc), or a function colour (as given to the primitive: '#rrggbb' or rgb) → descriptor | null,
     * or null — plain colour. The triangles get UV in the sizes of the material (mm, turned by `rot`) in the frame of the builder (before xf).
     */
    surf(d) {
      SURF = d || null;
    },
    /** The origin [x, y, z] of the UV of the surface (the corner of a tile, of a sheet); not a part of the group key. */
    surfAt(x, y, z) {
      SURFO = [x || 0, y || 0, z || 0];
    },
    /**
     * Round pockets for the boxes (box, rbox) that follow: [{ x, z, r, d, y }] — the centre (x, z) in the plane y of the back face
     * (the normal −y), radius r, depth d (limited by the thickness of the box). A pocket is cut into the box whose back face holds
     * the whole circle (a flat cell of the rounded box), the wall and the floor are darker than the face; empty list — off.
     * The cups of the hinges sit in such pockets of the door.
     */
    pockets(list) {
      PK = list || [];
    },
    /**
     * Bores for the boxes (`box`) that follow, in any face of a box and in its end: [{ p: [x, y, z], a, s, prof | r + d, thru }] — the centre `p`
     * of the hole in the plane of the face it enters, `a` the axis of the hole (0 x, 1 y, 2 z), `s` the outward normal of that face (±1),
     * `prof` [[r, depth]…] the profile from the opening inwards (a wall, a cone, a floor ring; `r` + `d` is a plain blind hole), `thru` — through
     * the whole box (the opposite face gets the opening too). A bore whose circle does not lie inside the face is not cut. The meshes of the
     * walls and floors are darker than the face; the pockets of `pockets` are cut by the same code when bores are present. An empty list — off.
     */
    bores(list) {
      BR = (list || []).map(b =>
        b.prof
          ? b
          : {
              ...b,
              prof: [
                [b.r, 0],
                [b.r, b.d]
              ]
            }
      );
    },
    /**
     * Shaped cuts for the boxes (`box`, `rbox`) that follow and for `solid(fn)`: [{ box } | { poly, a, t0, t1 } | { cyl, r, a, t0, t1 }] in the
     * coordinates of the builder (see cutSolid) — the mortises of door hardware (the data `meta.cut` of a model: blocks/building/openings/door-models.js).
     * A box that a cut touches is subtracted by core/csg.js: the cut one near the camera, the plain one from afar. Empty list or nothing — off.
     * A cut may be oblique: { poly | cyl + r, fr: { o, u, v, n }, t0, t1 } (see cutSolid); `parts` — the convex outlines an
     * outline that is not convex is made of (each is subtracted). `opt.whole` — the cuts are part of the shape (a
     * hole through a wall): the cut solid is drawn at any distance and on a phone, with no plain stand-in from afar. A list may
     * carry its own way to draw a cut box, `list.direct(mb, lo, hi, col)` → true when the box is drawn (the holes of a wall, wall-passes.js: far
     * cheaper than the solids); false — the solids are used.
     */
    cuts(list, opt) {
      CUTS = (list || [])
        .flatMap(c => (c.parts ? c.parts.map(poly => ({ ...c, poly })) : [c]))
        .map(cutSolid)
        .filter(c => c.P.length);
      CUT_WHOLE = !!(opt && opt.whole && CUTS.length);
      CUT_DIRECT = (CUT_WHOLE && list.direct) || null;
    },
    /** Draws fn (any primitives: a swept profile of a door frame) as one closed solid with the cuts of `cuts` subtracted. */
    solid(fn) {
      if (!CUTS.length) return fn();
      cutRun(fn);
    },
    smooth(v) {
      SM = !!v;
    },
    /** Seams (a segmented elbow): smooth shading of what follows keeps a crease between faces turned apart by more than this threshold (cosine of the angle, e.g. 0.97 ≈ 14°); 0 — the usual smoothing. */
    seams(v) {
      SEAM = +v || 0;
    },
    /** Ribbed surface (a corrugated hose): smooth shading keeps the creases between the ribs (what follows). */
    ribbed(v) {
      RIB = !!v;
    },
    /** Level of detail of what follows: 'n' — only near the camera (small details), 'f' — only from afar (their
       simple stand-ins), '' — always; without an argument — the current value. */
    lod(v) {
      if (!arguments.length) return LOD; // only a call without arguments reads; mb.lod(undefined) resets (callers pass m.lod of a mesh that has none)
      LOD = v || '';
    },
    /**
     * Small model detail (a fitting, a clip, an end piece, a screw) for what follows: near-only like lod 'n' (an empty lod becomes 'n'),
     * drawn from afar by no stand-in, kept in the light build and cut into cells (see meshes()) so that each cell is drawn by its own distance.
     */
    det(v) {
      if (v === undefined) return DET;
      DET = !!v;
    },
    /**
     * Three stages of a small detail that repeats many times (a connector or a hanger of a frame): what follows with lod 'n' is drawn near, with
     * lod 'm' — in the middle zone (a silhouette without holes), farther nothing is drawn. q = { k, p, r, a, b, lines }: k — the key of the cell (the meshes of one cell
     * go together), p — its centre in the axes of this builder, r — its radius (mm), a and b — the size (mm) that holds the near and the middle
     * zone (view3d/scene.js lodReach: a size of 120 is near up to ≈4 m). Both stages take the distance from the same sphere, so they never show together. lines: false — no feature lines (the head of a screw). null — off.
     */
    spot(q) {
      SPOT = q ? { ...q, p: T(q.p[0], q.p[1], q.p[2]) } : null;
    },
    /** Hardware (hinges, runners, drawer boxes, handles, legs, rods) for what follows: the meshes carry `hw: true` (the «Рентген» view keeps them solid). */
    hw(v) {
      HW = !!v;
    },
    /** Moving group of what follows (the id of a front, blocks/view3d/open-anim): the meshes carry `grp`; '' — static. */
    grp(v) {
      GRP = v || '';
    },
    /**
     * The moving groups (`grp`) of what follows do not split the meshes: the meshes are the same as without groups, and a mesh that holds
     * triangles of a group carries `runs` — [[group, first triangle, count], …] over all its triangles ('' — static). For products that
     * stand still most of the time (a door): one mesh of a colour, taken apart by its runs only when it moves (blocks/view3d/open-anim-3d).
     */
    grpRuns(v) {
      RUNS = !!v;
    },
    box(x0, y0, z0, x1, y1, z1, col, op) {
      if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6 || z1 - z0 < 1e-6) return;
      if (CUTS.length && !CAP && cutsOn([x0, y0, z0], [x1, y1, z1]).length)
        if (CUT_DIRECT && !BR.length && (op == null || op === 1) && CUT_DIRECT(this, [x0, y0, z0], [x1, y1, z1], col))
          return;
        else return cutRun(() => this.box(x0, y0, z0, x1, y1, z1, col, op));
      const a = g(col, op);
      const v = [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y1, z0],
        [x0, y1, z0],
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1]
      ];
      if (BR.length) {
        // bores (mb.bores): every face with holes is built cell by cell, the rest as plain rectangles
        const lo = [x0, y0, z0],
          hi = [x1, y1, z1];
        const on = boresOnBox(lo, hi);
        const rgb = Array.isArray(col) ? col : hex2rgb(col);
        let wall = null,
          floor = null;
        for (let ia = 0; ia < 3; ia++)
          for (const sd of [0, 1]) {
            const hs = on.get(ia + ',' + sd);
            const sg = sd ? 1 : -1;
            if (!hs) {
              const ib = (ia + 1) % 3,
                ic = (ia + 2) % 3;
              const uA = sg > 0 ? ib : ic,
                vA = sg > 0 ? ic : ib;
              const X = (u, w) => {
                const o = [0, 0, 0];
                o[ia] = sd ? hi[ia] : lo[ia];
                o[uA] = u;
                o[vA] = w;
                return o;
              };
              const nOut = [0, 0, 0];
              nOut[ia] = sg;
              triN(a, X(lo[uA], lo[vA]), X(hi[uA], lo[vA]), X(hi[uA], hi[vA]), nOut);
              triN(a, X(lo[uA], lo[vA]), X(hi[uA], hi[vA]), X(lo[uA], hi[vA]), nOut);
              continue;
            }
            wall =
              wall ||
              g(
                rgb.map(v => v * 0.78),
                op,
                true
              );
            floor =
              floor ||
              g(
                rgb.map(v => v * 0.62),
                op
              );
            holedFace(a, wall, floor, ia, sg, sd ? hi[ia] : lo[ia], lo, hi, hs);
          }
        return;
      }
      const holed = PK.length > 0 && pocketFace(a, col, op, x0, x1, z0, z1, y0, y1 - y0);
      for (const f of [
        [0, 2, 1],
        [0, 3, 2],
        [4, 5, 6],
        [4, 6, 7],
        ...(holed
          ? []
          : [
              [0, 1, 5],
              [0, 5, 4]
            ]),
        [1, 2, 6],
        [1, 6, 5],
        [2, 3, 7],
        [2, 7, 6],
        [3, 0, 4],
        [3, 4, 7]
      ])
        tri(a, v[f[0]], v[f[1]], v[f[2]]);
    },
    /**
     * Box with rounded edges and corners (radius r, k segments per quarter): upholstery, worktops, soft shapes.
     * r up to half of the smallest side gives capsules / ellipsoid-like cushions. Smooth normals.
     */
    rbox(x0, y0, z0, x1, y1, z1, r, col, k = 4, op) {
      r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2));
      if (r < 0.5) return this.box(x0, y0, z0, x1, y1, z1, col, op);
      if (CUTS.length && !CAP && cutsOn([x0, y0, z0], [x1, y1, z1]).length)
        return cutRun(() => this.rbox(x0, y0, z0, x1, y1, z1, r, col, k, op));
      const a = g(col, op, true);
      const lo = [x0, y0, z0],
        hi = [x1, y1, z1];
      // grid lines of one axis: the rounded zones get k divisions, the flat middle one
      const ax = i => {
        const L = [];
        for (let j = 0; j <= k; j++) L.push(lo[i] + (r * j) / k);
        for (let j = 0; j <= k; j++) L.push(hi[i] - r + (r * j) / k);
        return L.filter((v, j) => j === 0 || v > L[j - 1] + 1e-6);
      };
      const A = [ax(0), ax(1), ax(2)];
      // bores (mb.bores) and pockets in the flat middle of the faces ±y of the rounded box (the front of a door): the holes whose circle lies inside the flat cell are cut
      const on = BR.length ? boresOnBox(lo, hi) : null;
      let wallG = null,
        floorG = null;
      const proj = v => {
        const c = v.map((x, i) => Math.min(Math.max(x, lo[i] + r), hi[i] - r));
        const d = [v[0] - c[0], v[1] - c[1], v[2] - c[2]];
        const l = Math.hypot(d[0], d[1], d[2]);
        return l < 1e-9 ? v : [c[0] + (d[0] / l) * r, c[1] + (d[1] / l) * r, c[2] + (d[2] / l) * r];
      };
      for (const [ia, s] of [
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 1],
        [2, 0],
        [2, 1]
      ]) {
        const ib = (ia + 1) % 3,
          ic = (ia + 2) % 3;
        const fix = s ? hi[ia] : lo[ia];
        const B = A[ib],
          C = A[ic];
        const P_ = (u, w) => {
          const v = [0, 0, 0];
          v[ia] = fix;
          v[ib] = u;
          v[ic] = w;
          return proj(v);
        };
        const back = PK.length > 0 && ia === 1 && !s && !on;
        let hs = ia === 1 && on ? on.get('1,' + s) : null;
        if (hs) {
          // the face ±y: u runs along z for the outward normal +y and along x for −y (as in holedFace)
          const uA = s ? 2 : 0,
            vA = s ? 0 : 2;
          hs = hs.filter(
            h =>
              h.u - h.r > lo[uA] + r + 0.2 &&
              h.u + h.r < hi[uA] - r - 0.2 &&
              h.v - h.r > lo[vA] + r + 0.2 &&
              h.v + h.r < hi[vA] - r - 0.2
          );
          if (!hs.length) hs = null;
        }
        let holedDone = false;
        for (let i = 0; i + 1 < B.length; i++)
          for (let j = 0; j + 1 < C.length; j++) {
            // the flat middle cell of a face with holes
            if (
              hs &&
              B[i] >= lo[ib] + r - 1e-6 &&
              B[i + 1] <= hi[ib] - r + 1e-6 &&
              C[j] >= lo[ic] + r - 1e-6 &&
              C[j + 1] <= hi[ic] - r + 1e-6
            ) {
              if (!holedDone) {
                holedDone = true;
                const rgb = Array.isArray(col) ? col : hex2rgb(col);
                wallG =
                  wallG ||
                  g(
                    rgb.map(v => v * 0.78),
                    op,
                    true
                  );
                floorG =
                  floorG ||
                  g(
                    rgb.map(v => v * 0.62),
                    op
                  );
                holedFace(
                  a,
                  wallG,
                  floorG,
                  1,
                  s ? 1 : -1,
                  fix,
                  [lo[0] + r, 0, lo[2] + r],
                  [hi[0] - r, 0, hi[2] - r],
                  hs
                );
              }
              continue;
            }
            // the back face (normal −y): B runs along z, C along x
            if (back && pocketFace(a, col, op, C[j], C[j + 1], B[i], B[i + 1], fix, y1 - y0)) continue;
            const p00 = P_(B[i], C[j]),
              p10 = P_(B[i + 1], C[j]),
              p11 = P_(B[i + 1], C[j + 1]),
              p01 = P_(B[i], C[j + 1]);
            if (s) {
              tri(a, p00, p10, p11);
              tri(a, p00, p11, p01);
            } else {
              tri(a, p00, p11, p10);
              tri(a, p00, p01, p11);
            }
          }
      }
    },
    cyl(cx, cy, z0, z1, r, col, seg = 24, op, r2) {
      r2 = r2 ?? r;
      seg = segQ(seg, Math.max(r, r2));
      const a = g(col, op, true);
      for (let i = 0; i < seg; i++) {
        const t0 = (i / seg) * TAU,
          t1 = ((i + 1) / seg) * TAU,
          c0 = Math.cos(t0),
          s0 = Math.sin(t0),
          c1 = Math.cos(t1),
          s1 = Math.sin(t1);
        const p0 = [cx + c0 * r, cy + s0 * r, z0],
          p1 = [cx + c1 * r, cy + s1 * r, z0],
          q0 = [cx + c0 * r2, cy + s0 * r2, z1],
          q1 = [cx + c1 * r2, cy + s1 * r2, z1];
        tri(a, p0, p1, q1);
        tri(a, p0, q1, q0);
        tri(a, [cx, cy, z0], p1, p0);
        tri(a, [cx, cy, z1], q0, q1);
      }
    },
    raw(col, op, arr) {
      const a = g(col, op);
      for (let i = 0; i < arr.length; i++) a.push(arr[i]);
    },
    tri3(col, a, b, c, op) {
      tri(g(col, op), a, b, c);
    },
    box6(x0, y0, z0, x1, y1, z1, c) {
      if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6 || z1 - z0 < 1e-6) return;
      const v = [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y1, z0],
        [x0, y1, z0],
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1]
      ];
      for (const [k, f1, f2] of [
        ['zn', [0, 2, 1], [0, 3, 2]],
        ['zp', [4, 5, 6], [4, 6, 7]],
        ['yn', [0, 1, 5], [0, 5, 4]],
        ['xp', [1, 2, 6], [1, 6, 5]],
        ['yp', [2, 3, 7], [2, 7, 6]],
        ['xn', [3, 0, 4], [3, 4, 7]]
      ]) {
        const a = g(c[k]);
        tri(a, v[f1[0]], v[f1[1]], v[f1[2]]);
        tri(a, v[f2[0]], v[f2[1]], v[f2[2]]);
      }
    },
    tube(A, B, r, col, seg = 10, op) {
      sweepFn([A, B], r, col, seg, op);
    },
    obox(A, B, w, h, col, op, sv) {
      const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
      const L = Math.hypot(d[0], d[1], d[2]);
      if (L < 1e-6) return;
      for (let i = 0; i < 3; i++) d[i] /= L;
      // sv: the direction of the width (a vertical leg keeps the width of the level run it turns from)
      let s = sv ? sv.slice() : Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [-d[1], d[0], 0];
      const sl = Math.hypot(s[0], s[1], s[2]);
      s = s.map(x => x / sl);
      const up = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]];
      const c = (o, i, j) => [
        o[0] + (s[0] * i * w) / 2 + (up[0] * j * h) / 2,
        o[1] + (s[1] * i * w) / 2 + (up[1] * j * h) / 2,
        o[2] + (s[2] * i * w) / 2 + (up[2] * j * h) / 2
      ];
      const v = [
        c(A, -1, -1),
        c(A, 1, -1),
        c(A, 1, 1),
        c(A, -1, 1),
        c(B, -1, -1),
        c(B, 1, -1),
        c(B, 1, 1),
        c(B, -1, 1)
      ];
      const ar = g(col, op);
      for (const f of [
        [0, 1, 2],
        [0, 2, 3],
        [4, 6, 5],
        [4, 7, 6],
        [0, 4, 5],
        [0, 5, 1],
        [1, 5, 6],
        [1, 6, 2],
        [2, 6, 7],
        [2, 7, 3],
        [3, 7, 4],
        [3, 4, 0]
      ])
        tri(ar, v[f[0]], v[f[1]], v[f[2]]);
    },
    meshes() {
      const out = [];
      for (const v of G.values()) {
        const lod = v.lod || (v.hw ? 'n' : '');
        if (!v.p.length || (meshState.lite && lod === 'n' && !v.hw && !v.det)) continue;
        // a stage of a detail with a middle stage (mb.spot): the light build of a phone keeps the middle one alone
        if (v.spot && meshState.lite && lod === 'n') continue;
        // hardware and small model details are cut into cells: each cell is drawn by its own distance to the camera
        const tg = v.runs.length ? runTags(v.runs, v.p.length / 9) : null,
          cellTags = [];
        const parts = lod === 'n' && (v.hw || v.det) && !v.sd && !v.spot ? lodCells(v.p, tg, cellTags) : [v.p];
        for (const [ip, p] of parts.entries()) {
          const m = { pos: new Float32Array(p), color: v.c, op: v.op };
          if (v.tag) m.tag = v.tag;
          if (v.sm) m.smooth = true;
          if (v.rib) m.crease = 0.9;
          else if (v.seam) m.seam = v.seam;
          if (lod) m.lod = lod;
          if (v.spot) {
            m.lodC = true;
            m.lodQ = meshState.lite ? { ...v.spot, a: 0 } : v.spot;
          } else if (parts.length > 1 || (lod === 'n' && (v.hw || v.det) && !v.sd)) {
            m.lodC = true;
            m.lodS = detailSize(p);
          }
          if (v.hw) m.hw = true;
          if (v.det) m.det = true;
          if (v.grp) m.grp = v.grp;
          if (tg) {
            const runs = tagRuns(cellTags[ip] || tg);
            if (runs.length > 1 || runs[0][0]) m.runs = runs;
          }
          if (v.sd) {
            m.surf = v.sd;
            m.uv = new Float32Array(v.uv);
          }
          out.push(m);
        }
      }
      return out;
    }
  };
}
/**
 * Characteristic size of the details in a flat triangle array (9 numbers a triangle): the mean of the longest edge of a triangle, mm.
 * A cell of hardware may hold many small parts far from each other; its sphere says how far they are scattered, this says how big
 * the parts are (fine meshes of a screw or a hinge — a few mm, a box of a rail — its length). The level of detail takes it for the
 * size on the screen (view3d/scene.js lodReach).
 * @param {number[]} p positions
 */
function detailSize(p) {
  const n = p.length / 9;
  let s = 0;
  for (let t = 0; t < n; t++) {
    const o = t * 9;
    const e = (i, j) => Math.hypot(p[o + i] - p[o + j], p[o + i + 1] - p[o + j + 1], p[o + i + 2] - p[o + j + 2]);
    s += Math.max(e(0, 3), e(3, 6), e(6, 0));
  }
  return n ? Math.round((s / n) * 10) / 10 : 0;
}
/** The group of each of n triangles by the starts [[group, first triangle], …] ('' before the first one). */
function runTags(starts, n) {
  const r = new Array(n).fill('');
  starts.forEach(([g, a], i) => r.fill(g, a, i + 1 < starts.length ? starts[i + 1][1] : n));
  return r;
}
/** The runs [[group, first triangle, count], …] of the triangles by their groups. */
function tagRuns(tags) {
  const r = [];
  tags.forEach((g, t) => {
    const q = r[r.length - 1];
    if (q && q[0] === g) q[2]++;
    else r.push([g, t, 1]);
  });
  return r;
}
/** Side of a cell (mm) of the level-of-detail split: hardware and model details are drawn cell by cell by their own distance. */
const LOD_CELL = 1500;
/**
 * Splits a flat triangle array (9 numbers a triangle) into groups of the triangles whose centres fall into one cell of LOD_CELL.
 * @param {number[]} p positions
 * @param {string[]|null} [tg] the moving group of every triangle (mb.grpRuns)
 * @param {string[][]} [out] gets the groups of the triangles of every cell (with tg)
 * @returns {number[][]} one array when everything lies in one cell
 */
function lodCells(p, tg, out) {
  const n = p.length / 9;
  const M = new Map(),
    T = new Map();
  for (let t = 0; t < n; t++) {
    const o = t * 9;
    const k =
      Math.floor((p[o] + p[o + 3] + p[o + 6]) / (3 * LOD_CELL)) +
      ',' +
      Math.floor((p[o + 1] + p[o + 4] + p[o + 7]) / (3 * LOD_CELL)) +
      ',' +
      Math.floor((p[o + 2] + p[o + 5] + p[o + 8]) / (3 * LOD_CELL));
    let a = M.get(k);
    if (!a) {
      M.set(k, (a = []));
      T.set(k, []);
    }
    for (let i = 0; i < 9; i++) a.push(p[o + i]);
    if (tg) T.get(k).push(tg[t]);
  }
  if (tg) out.push(...T.values());
  return [...M.values()];
}
