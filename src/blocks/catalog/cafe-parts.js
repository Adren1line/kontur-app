/**
 * blocks/catalog/cafe-parts
 *
 * Geometry helpers of the café furniture recipes: lofts of rounded rectangles (seats, table tops, tapered legs), bodies of
 * revolution (pedestals, poufs, pots), thick curved sheets (shells, backs), bent tubes and the colour palette of the set.
 * Everything is built into a mesh builder (core/mesh.js MB) in millimetres, z up, the front of an item looks to −y; the
 * recipes (cafe-seating.js, cafe-tables.js) call these functions and never write triangles themselves. Smooth shading is
 * switched on only inside the helpers, the 90° edges of a loft stay sharp (the viewer averages normals within ~57°).
 */
import { TAU } from '../../core/env.js';
import { roundPath } from '../../core/mesh.js';

/** Palette of the café set (sRGB hex): wood, metal, upholstery, plastic, stone and plants. */
export const CF = {
  beech: '#c9a26e',
  oak: '#b68c58',
  ash: '#d8c3a0',
  walnut: '#6b4630',
  dark: '#4b3527',
  black: '#25272a',
  graphite: '#3c4046',
  brass: '#b99a58',
  chrome: '#c9ced4',
  iron: '#2f3033',
  steel: '#9aa1a9',
  cane: '#d8ba7c',
  rattan: '#b78a52',
  white: '#ecebe6',
  cream: '#e4d9c4',
  sage: '#8a9b87',
  mustard: '#cba24a',
  terra: '#b6694b',
  navy: '#3b4c66',
  grey: '#8d9299',
  coffee: '#5b4535',
  rose: '#c98f86',
  teal: '#3e7a7a',
  green: '#42624f',
  leather: '#7a4a30',
  marble: '#e8e5df',
  stone: '#bdb8ae',
  glass: '#bfe3f0',
  plant: '#58874a',
  plant2: '#77a35a',
  soil: '#4a3a2e',
  chalk: '#e9e9e2'
};

/** Squared length of the normal of the triangle abc (zero for a degenerate one). */
function cfArea2(a, b, c) {
  const ux = b[0] - a[0],
    uy = b[1] - a[1],
    uz = b[2] - a[2],
    vx = c[0] - a[0],
    vy = c[1] - a[1],
    vz = c[2] - a[2];
  const x = uy * vz - uz * vy,
    y = uz * vx - ux * vz,
    z = ux * vy - uy * vx;
  return x * x + y * y + z * z;
}
/** Adds the triangle abc unless it is degenerate (the rounded rectangles repeat points where the radius is zero). */
function cfTri(mb, col, a, b, c, op) {
  if (cfArea2(a, b, c) > 1e-3) mb.tri3(col, a, b, c, op);
}
/** Adds the triangle abc turned so that its normal looks along `e` (the side walls of a sheet). */
function cfTriOut(mb, col, a, b, c, e, op) {
  const ux = b[0] - a[0],
    uy = b[1] - a[1],
    uz = b[2] - a[2],
    vx = c[0] - a[0],
    vy = c[1] - a[1],
    vz = c[2] - a[2];
  const d = (uy * vz - uz * vy) * e[0] + (uz * vx - ux * vz) * e[1] + (ux * vy - uy * vx) * e[2];
  if (d >= 0) cfTri(mb, col, a, b, c, op);
  else cfTri(mb, col, a, c, b, op);
}

/** Outline of the rounded rectangle x0..x1 × y0..y1 (corner radius r, k points per corner), counter-clockwise. */
function cfRR(x0, y0, x1, y1, r, k) {
  const o = [];
  const c = [
    [x1 - r, y0 + r, -90],
    [x1 - r, y1 - r, 0],
    [x0 + r, y1 - r, 90],
    [x0 + r, y0 + r, 180]
  ];
  for (const [cx, cy, a0] of c)
    for (let i = 0; i <= k; i++) {
      const a = ((a0 + (90 * i) / k) * Math.PI) / 180;
      o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  return o;
}

/**
 * Loft of rounded rectangles, bottom to top: a layer is {z, x0, y0, x1, y1, r} (the plan corner radius r), every layer has the
 * same number of points, so layers may shift and narrow (a tapered or leaning leg, a seat with a rounded edge). Both ends are
 * closed. o: k — points per corner, capLo / capHi — false leaves an end open, smooth — false gives hard edges.
 */
export function cfLoft(mb, layers, col, o = {}) {
  const k = o.k || 5;
  const R = layers.map(l => cfRR(l.x0, l.y0, l.x1, l.y1, Math.max(l.r || 0, 0.01), k).map(p => [p[0], p[1], l.z]));
  const n = R[0].length;
  mb.smooth(o.smooth !== false);
  for (let i = 0; i + 1 < R.length; i++)
    for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n;
      cfTri(mb, col, R[i][j], R[i][j2], R[i + 1][j2]);
      cfTri(mb, col, R[i][j], R[i + 1][j2], R[i + 1][j]);
    }
  const cap = (ring, up) => {
    const c = [0, 1, 2].map(a => ring.reduce((t, p) => t + p[a], 0) / n);
    for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n;
      if (up) cfTri(mb, col, c, ring[j], ring[j2]);
      else cfTri(mb, col, c, ring[j2], ring[j]);
    }
  };
  if (o.capLo !== false) cap(R[0], false);
  if (o.capHi !== false) cap(R[R.length - 1], true);
  mb.smooth(false);
}

/**
 * Profile [[z, inset], …] of a slab from z0 to z1 whose bottom edge is rounded with rb and the top edge with rt (k steps
 * per quarter circle): the input of cfSlab.
 */
export function cfFil(z0, z1, rb, rt, k = 4) {
  const p = [];
  if (rb > 0)
    for (let i = 0; i <= k; i++) {
      const a = (i / k) * (Math.PI / 2);
      p.push([z0 + rb * (1 - Math.cos(a)), rb * (1 - Math.sin(a))]);
    }
  else p.push([z0, 0]);
  if (rt > 0)
    for (let i = 0; i <= k; i++) {
      const a = (i / k) * (Math.PI / 2);
      p.push([z1 - rt + rt * Math.sin(a), rt * (1 - Math.cos(a))]);
    }
  else p.push([z1, 0]);
  return p;
}

/**
 * Slab over the rectangle x0..x1 × y0..y1 with the plan corner radius o.cr (half of the shorter side — a disc or a stadium),
 * profile prof = cfFil(z0, z1, rb, rt): every layer is the rectangle narrowed by the inset. o as for cfLoft.
 */
export function cfSlab(mb, x0, y0, x1, y1, prof, col, o = {}) {
  const cr = o.cr || 0;
  const layers = prof.map(([z, d]) => ({
    z,
    x0: x0 + d,
    y0: y0 + d,
    x1: x1 - d,
    y1: y1 - d,
    r: Math.min(Math.max(cr - d, 0.01), (x1 - x0) / 2 - d, (y1 - y0) / 2 - d)
  }));
  cfLoft(mb, layers, col, o);
}

/** Round slab (a table top, a seat, a base) of the radius R with rounded edges rb (bottom) and rt (top). */
export function cfDisc(mb, cx, cy, z0, z1, R, col, rb = 0, rt = 0, o = {}) {
  cfSlab(mb, cx - R, cy - R, cx + R, cy + R, cfFil(z0, z1, rb, rt, o.fk || 4), col, { cr: R, k: o.k || 10, ...o });
}

/**
 * Body of revolution about the vertical axis through (cx, cy): prof = [[r, z], …] from the bottom (a closed solid starts and
 * ends on the axis, r = 0). o: seg — facets, a0 / a1 — the angular range (a sector with its own colour), xf(p, a, i) — a
 * free-form deformation of every point, smooth — false for hard shading.
 */
export function cfLathe(mb, prof, col, o = {}) {
  const seg = o.seg || 32,
    a0 = o.a0 || 0,
    a1 = o.a1 ?? TAU,
    cx = o.cx || 0,
    cy = o.cy || 0;
  const full = Math.abs(a1 - a0 - TAU) < 1e-6;
  const cols = full ? seg : seg + 1;
  const R = prof.map(([r, z]) => {
    const ring = [];
    for (let j = 0; j < cols; j++) {
      const a = a0 + ((a1 - a0) * j) / seg;
      const p = [cx + r * Math.cos(a), cy + r * Math.sin(a), z];
      ring.push(o.xf ? o.xf(p, a, r, z) : p);
    }
    return ring;
  });
  mb.smooth(o.smooth !== false);
  for (let i = 0; i + 1 < R.length; i++)
    for (let j = 0; j < seg; j++) {
      const j2 = full ? (j + 1) % seg : j + 1;
      cfTri(mb, col, R[i][j], R[i][j2], R[i + 1][j2]);
      cfTri(mb, col, R[i][j], R[i + 1][j2], R[i + 1][j]);
    }
  mb.smooth(false);
}

/**
 * Thick curved sheet: f(u, v) → [x, y, z] is its middle surface (u, v from 0 to 1), th the thickness (the top side looks
 * along ∂u × ∂v, o.flip turns it), nu × nv cells. o: off(u, v) — extra shift along the normal (ribs, weaving, channels),
 * parts: [{v1, tag}] — names of the stripes along v (the seat and the back of one shell), edges — false leaves the rim open.
 */
export function cfSheet(mb, f, nu, nv, th, col, o = {}) {
  const sg = o.flip ? -1 : 1,
    h = 1e-3;
  const T = [],
    B = [],
    M = [];
  for (let i = 0; i <= nu; i++) {
    T.push([]);
    B.push([]);
    M.push([]);
    for (let j = 0; j <= nv; j++) {
      const u = i / nu,
        v = j / nv;
      const p = f(u, v);
      const pu = f(Math.min(1, u + h), v),
        pu0 = f(Math.max(0, u - h), v),
        pv = f(u, Math.min(1, v + h)),
        pv0 = f(u, Math.max(0, v - h));
      const du = [pu[0] - pu0[0], pu[1] - pu0[1], pu[2] - pu0[2]],
        dv = [pv[0] - pv0[0], pv[1] - pv0[1], pv[2] - pv0[2]];
      let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      n = n.map(x => (x / l) * sg);
      const d = o.off ? o.off(u, v) : 0;
      T[i].push([p[0] + n[0] * (th / 2 + d), p[1] + n[1] * (th / 2 + d), p[2] + n[2] * (th / 2 + d)]);
      B[i].push([p[0] + n[0] * (d - th / 2), p[1] + n[1] * (d - th / 2), p[2] + n[2] * (d - th / 2)]);
      M[i].push(p);
    }
  }
  const parts = o.parts || null;
  const tagOf = j => {
    if (!parts) return;
    const v = (j + 0.5) / nv;
    const q = parts.find(x => v <= x.v1) || parts[parts.length - 1];
    mb.tag(q.tag);
  };
  mb.smooth(true);
  for (let j = 0; j < nv; j++) {
    tagOf(j);
    for (let i = 0; i < nu; i++) {
      const [a, b, c, d] = [T[i][j], T[i + 1][j], T[i + 1][j + 1], T[i][j + 1]];
      if (sg > 0) {
        cfTri(mb, col, a, b, c);
        cfTri(mb, col, a, c, d);
      } else {
        cfTri(mb, col, a, c, b);
        cfTri(mb, col, a, d, c);
      }
      const [e, f2, g, k] = [B[i][j], B[i + 1][j], B[i + 1][j + 1], B[i][j + 1]];
      if (sg > 0) {
        cfTri(mb, col, e, g, f2);
        cfTri(mb, col, e, k, g);
      } else {
        cfTri(mb, col, e, f2, g);
        cfTri(mb, col, e, g, k);
      }
    }
  }
  if (o.edges !== false) {
    const dir = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    for (let j = 0; j < nv; j++) {
      tagOf(j);
      for (const [i, i2] of [
        [0, 1],
        [nu, nu - 1]
      ]) {
        const e = dir(M[i][j], M[i2][j]);
        cfTriOut(mb, col, T[i][j], T[i][j + 1], B[i][j + 1], e);
        cfTriOut(mb, col, T[i][j], B[i][j + 1], B[i][j], e);
      }
    }
    for (const [j, j2] of [
      [0, 1],
      [nv, nv - 1]
    ]) {
      tagOf(j === 0 ? 0 : nv - 1);
      for (let i = 0; i < nu; i++) {
        const e = dir(M[i][j], M[i][j2]);
        cfTriOut(mb, col, T[i][j], T[i + 1][j], B[i + 1][j], e);
        cfTriOut(mb, col, T[i][j], B[i + 1][j], B[i][j], e);
      }
    }
  }
  mb.smooth(false);
}

/**
 * Bent tube along the points (the corners are rounded with the bend radius o.bend, default 60), r — radius or [r0, r1] of a
 * 2-point taper. An end on the floor (z = 0) is cut flat: the end point is lifted so the tilted end ring touches z = 0.
 */
export function cfTube(mb, pts, r, col, o = {}) {
  const q = pts.map(p => p.slice());
  const rr = Array.isArray(r) ? r : [r, r];
  [
    [0, 1, rr[0]],
    [q.length - 1, q.length - 2, rr[rr.length - 1]]
  ].forEach(([i, j, rad]) => {
    if (q[i][2] > 0.5) return;
    const d = [q[j][0] - q[i][0], q[j][1] - q[i][1], q[j][2] - q[i][2]];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    q[i][2] += rad * Math.sqrt(Math.max(0, 1 - (d[2] / l) * (d[2] / l)));
  });
  const path = o.bend === 0 ? q : roundPath(q, o.bend ?? 60).pts;
  mb.sweep(path, r, col, o.seg || 12);
}

/** Tube along the curve fn(t), t from 0 to 1, sampled in n steps (rings, loops, arcs). */
export function cfCurve(mb, fn, n, r, col, o = {}) {
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(fn(i / n));
  mb.sweep(pts, r, col, o.seg || 12);
}

/** Horizontal ring (a tube bent into a circle) of the radius R at the height z, tube radius r. */
export function cfRing(mb, cx, cy, z, R, r, col, o = {}) {
  const n = o.n || 40;
  cfCurve(mb, t => [cx + R * Math.cos(t * TAU), cy + R * Math.sin(t * TAU), z], n, r, col, o);
}

/** Leg of a rectangular section: from the floor level z0 (w0 × d0, centre x, y) up to z1 (w1 × d1, shifted by dx, dy), rounded edges r. */
export function cfLeg(mb, x, y, z0, z1, w0, d0, w1, d1, col, o = {}) {
  const dx = o.dx || 0,
    dy = o.dy || 0,
    r = o.r ?? 3;
  cfLoft(
    mb,
    [
      { z: z0, x0: x - w0 / 2, y0: y - d0 / 2, x1: x + w0 / 2, y1: y + d0 / 2, r: Math.min(r, w0 / 2, d0 / 2) },
      {
        z: z1,
        x0: x + dx - w1 / 2,
        y0: y + dy - d1 / 2,
        x1: x + dx + w1 / 2,
        y1: y + dy + d1 / 2,
        r: Math.min(r, w1 / 2, d1 / 2)
      }
    ],
    col,
    { k: o.k || 3, ...o }
  );
}

/** Round tapered leg between two points (radius r0 at A, r1 at B); an end on the floor is cut flat (see cfTube). */
export function cfRod(mb, A, B, r0, r1, col, seg = 14) {
  cfTube(mb, [A, B], [r0, r1], col, { bend: 0, seg });
}

/** Lathe profile of a fillet quarter: from (r0, z0) to (r1, z1), bulging as a convex arc (k steps), for pouf and pot shoulders. */
function cfArc(r0, z0, r1, z1, k = 5, convex = true) {
  const p = [];
  for (let i = 0; i <= k; i++) {
    const a = (i / k) * (Math.PI / 2);
    const s = convex ? Math.sin(a) : 1 - Math.cos(a),
      c = convex ? 1 - Math.cos(a) : Math.sin(a);
    p.push([r0 + (r1 - r0) * s, z0 + (z1 - z0) * c]);
  }
  return p;
}

/** Catmull-Rom spline through the points, n samples per span: smooth bent-wood curves. */
export function cfSpline(pts, n = 8) {
  const out = [];
  const g = i => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++)
    for (let k = 0; k < n; k++) {
      const t = k / n,
        t2 = t * t,
        t3 = t2 * t;
      out.push(
        [0, 1, 2].map(
          a =>
            0.5 *
            (2 * g(i)[a] +
              (-g(i - 1)[a] + g(i + 1)[a]) * t +
              (2 * g(i - 1)[a] - 5 * g(i)[a] + 4 * g(i + 1)[a] - g(i + 2)[a]) * t2 +
              (-g(i - 1)[a] + 3 * g(i)[a] - 3 * g(i + 1)[a] + g(i + 2)[a]) * t3)
        )
      );
    }
  out.push(pts[pts.length - 1].slice());
  return out;
}
