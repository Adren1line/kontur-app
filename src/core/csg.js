/**
 * core/csg.js
 *
 * Constructive solid geometry on polygon meshes with BSP trees (union, subtract, intersect).
 * A solid is a list of convex planar polygons { v: [[x,y,z]…], s } where s is an opaque tag carried through every
 * operation (the face key: which feature / face a fragment came from, used for materials and push/pull).
 * Coordinates in mm; the plane tolerance CSG_EPS is 1e-4 mm.
 */
const CSG_EPS = 1e-4;
const CSG_CO = 0,
  CSG_F = 1,
  CSG_B = 2,
  CSG_SP = 3;

const csgSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const csgDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const csgCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const csgLen = a => Math.hypot(a[0], a[1], a[2]);
const csgLerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Plane through three points: { n, w } with n·p = w. Null for degenerate input. */
function csgPlaneOf(v) {
  // Newell's method: robust for slightly non-planar or nearly collinear first vertices
  let n = [0, 0, 0];
  for (let i = 0; i < v.length; i++) {
    const a = v[i],
      b = v[(i + 1) % v.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = csgLen(n);
  if (l < 1e-9) return null;
  n = [n[0] / l, n[1] / l, n[2] / l];
  return { n, w: csgDot(n, v[0]) };
}
/** A polygon of a solid: { v, s, pl } (null for a degenerate one); s — the tag carried through the operations. */
export function csgPoly(v, s, pl) {
  const p = pl || csgPlaneOf(v);
  return p ? { v, s, pl: p } : null;
}
/** The polygon turned over (the normal reversed, the tag kept). */
export const csgFlip = p => ({
  v: p.v.slice().reverse(),
  s: p.s,
  pl: { n: [-p.pl.n[0], -p.pl.n[1], -p.pl.n[2]], w: -p.pl.w }
});

/** Splits polygon p by plane pl into the four lists. */
function csgSplit(pl, p, cf, cb, f, b) {
  let type = 0;
  const types = p.v.map(q => {
    const t = csgDot(pl.n, q) - pl.w;
    const ty = t < -CSG_EPS ? CSG_B : t > CSG_EPS ? CSG_F : CSG_CO;
    type |= ty;
    return ty;
  });
  switch (type) {
    case CSG_CO:
      (csgDot(pl.n, p.pl.n) > 0 ? cf : cb).push(p);
      break;
    case CSG_F:
      f.push(p);
      break;
    case CSG_B:
      b.push(p);
      break;
    default: {
      const fv = [],
        bv = [];
      for (let i = 0; i < p.v.length; i++) {
        const j = (i + 1) % p.v.length;
        const ti = types[i],
          tj = types[j],
          vi = p.v[i],
          vj = p.v[j];
        if (ti !== CSG_B) fv.push(vi);
        if (ti !== CSG_F) bv.push(vi);
        if ((ti | tj) === CSG_SP) {
          const t = (pl.w - csgDot(pl.n, vi)) / csgDot(pl.n, csgSub(vj, vi));
          const x = csgLerp(vi, vj, t);
          fv.push(x);
          bv.push(x.slice());
        }
      }
      if (fv.length >= 3) f.push({ v: fv, s: p.s, pl: p.pl });
      if (bv.length >= 3) b.push({ v: bv, s: p.s, pl: p.pl });
    }
  }
}
/** BSP node. */
class CsgNode {
  constructor(polys) {
    this.pl = null;
    this.front = null;
    this.back = null;
    this.polys = [];
    if (polys) this.build(polys);
  }
  invert() {
    // iterative over the tree to avoid deep recursion on large inputs
    const st = [this];
    while (st.length) {
      const n = st.pop();
      n.polys = n.polys.map(csgFlip);
      if (n.pl) n.pl = { n: [-n.pl.n[0], -n.pl.n[1], -n.pl.n[2]], w: -n.pl.w };
      const t = n.front;
      n.front = n.back;
      n.back = t;
      if (n.front) st.push(n.front);
      if (n.back) st.push(n.back);
    }
  }
  clipPolygons(polys) {
    if (!this.pl) return polys.slice();
    // an explicit stack: the tree of a convex mesh is a chain as deep as its polygon count
    const out = [],
      st = [[this, polys]];
    while (st.length) {
      const [n, ps] = st.pop();
      const f = [],
        b = [];
      for (const p of ps) csgSplit(n.pl, p, f, b, f, b);
      if (f.length) {
        if (n.front && n.front.pl) st.push([n.front, f]);
        else for (const p of f) out.push(p);
      }
      if (b.length && n.back) {
        if (n.back.pl) st.push([n.back, b]);
        else for (const p of b) out.push(p);
      }
    }
    return out;
  }
  clipTo(bsp) {
    const st = [this];
    while (st.length) {
      const n = st.pop();
      n.polys = bsp.clipPolygons(n.polys);
      if (n.front) st.push(n.front);
      if (n.back) st.push(n.back);
    }
  }
  allPolygons() {
    const out = [],
      st = [this];
    while (st.length) {
      const n = st.pop();
      for (const p of n.polys) out.push(p);
      if (n.front) st.push(n.front);
      if (n.back) st.push(n.back);
    }
    return out;
  }
  build(polys) {
    if (!polys.length) return;
    // explicit stack of (node, polygons)
    const st = [[this, polys]];
    while (st.length) {
      const [n, ps] = st.pop();
      if (!ps.length) continue;
      if (!n.pl) n.pl = ps[0].pl;
      const f = [],
        b = [];
      for (const p of ps) csgSplit(n.pl, p, n.polys, n.polys, f, b);
      if (f.length) {
        if (!n.front) n.front = new CsgNode();
        st.push([n.front, f]);
      }
      if (b.length) {
        if (!n.back) n.back = new CsgNode();
        st.push([n.back, b]);
      }
    }
  }
}
/** A ∪ B */
export function csgUnion(A, B) {
  if (!A.length) return B.slice();
  if (!B.length) return A.slice();
  const a = new CsgNode(A),
    b = new CsgNode(B);
  a.clipTo(b);
  b.clipTo(a);
  b.invert();
  b.clipTo(a);
  b.invert();
  a.build(b.allPolygons());
  return a.allPolygons();
}
/** A − B */
export function csgSubtract(A, B) {
  if (!A.length || !B.length) return A.slice();
  const a = new CsgNode(A),
    b = new CsgNode(B);
  a.invert();
  a.clipTo(b);
  b.clipTo(a);
  b.invert();
  b.clipTo(a);
  b.invert();
  a.build(b.allPolygons());
  a.invert();
  return a.allPolygons();
}
/** A ∩ B */
function csgIntersect(A, B) {
  if (!A.length || !B.length) return [];
  const a = new CsgNode(A),
    b = new CsgNode(B);
  a.invert();
  b.clipTo(a);
  b.invert();
  a.clipTo(b);
  b.clipTo(a);
  a.build(b.allPolygons());
  a.invert();
  return a.allPolygons();
}

/**
 * Prism: 2D polygon (array points [u, v]) in a plane frame { o, u, v, n } extruded along n from t0 to t1.
 * Face tags: key + ':b' (bottom, t0), ':t' (top, t1), ':s' + edge index.
 */
export function prismSolid(F, pts, t0, t1, key) {
  if (t1 < t0) [t0, t1] = [t1, t0];
  if (t1 - t0 < 1e-6 || pts.length < 3) return [];
  // orientation: CCW in (u, v) so that the outward normals point out of the prism
  let A = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    A += a[0] * b[1] - b[0] * a[1];
  }
  // a left-handed frame (mirrored body) flips the orientation
  const lh = csgDot(csgCross(F.u, F.v), F.n) < 0;
  const ccw = A < 0 ? pts.slice().reverse() : pts;
  const P2 = lh ? ccw.slice().reverse() : ccw;
  const at = (q, t) => [
    F.o[0] + F.u[0] * q[0] + F.v[0] * q[1] + F.n[0] * t,
    F.o[1] + F.u[1] * q[0] + F.v[1] * q[1] + F.n[1] * t,
    F.o[2] + F.u[2] * q[0] + F.v[2] * q[1] + F.n[2] * t
  ];
  const out = [];
  // caps can be non-convex: split into convex pieces by ear clipping triangles (BSP accepts any planar convex polygons)
  for (const tri0 of csgEarClip(ccw)) {
    const tri = lh ? tri0.slice().reverse() : tri0;
    const b = csgPoly(tri.map(q => at(q, t0)).reverse(), key + ':b');
    const t = csgPoly(
      tri.map(q => at(q, t1)),
      key + ':t'
    );
    if (b) out.push(b);
    if (t) out.push(t);
  }
  for (let i = 0; i < P2.length; i++) {
    const a = P2[i],
      b = P2[(i + 1) % P2.length];
    const p = csgPoly([at(a, t0), at(b, t0), at(b, t1), at(a, t1)], key + ':s' + i);
    if (p) out.push(p);
  }
  return out;
}
/** Ear clipping of a simple CCW polygon (array points); returns triangles as point triples. */
function csgEarClip(pts) {
  const n = pts.length;
  if (n === 3) return [pts];
  const idx = pts.map((_, i) => i);
  const tris = [];
  const area2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i - 1 + idx.length) % idx.length],
        ib = idx[i],
        ic = idx[(i + 1) % idx.length];
      const a = pts[ia],
        b = pts[ib],
        c = pts[ic];
      if (area2(a, b, c) <= 1e-9) continue;
      let inside = false;
      for (const j of idx) {
        if (j === ia || j === ib || j === ic) continue;
        const p = pts[j];
        if (area2(a, b, p) >= -1e-9 && area2(b, c, p) >= -1e-9 && area2(c, a, p) >= -1e-9) {
          inside = true;
          break;
        }
      }
      if (inside) continue;
      tris.push([a, b, c]);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) tris.push(idx.map(i => pts[i]));
  return tris;
}
/** Volume of a closed polygon solid, mm³ (divergence theorem). */
export function solidVolume(P) {
  let V = 0;
  for (const p of P) for (let i = 1; i + 1 < p.v.length; i++) V += csgDot(p.v[0], csgCross(p.v[i], p.v[i + 1])) / 6;
  return Math.abs(V);
}
/** Area of a planar polygon, mm². */
export function csgPolyArea(p) {
  let s = [0, 0, 0];
  for (let i = 1; i + 1 < p.v.length; i++) {
    const c = csgCross(csgSub(p.v[i], p.v[0]), csgSub(p.v[i + 1], p.v[0]));
    s = [s[0] + c[0], s[1] + c[1], s[2] + c[2]];
  }
  return csgLen(s) / 2;
}
/** Bounding box of a polygon solid. */
export function solidBBox(P) {
  const mn = [Infinity, Infinity, Infinity],
    mx = [-Infinity, -Infinity, -Infinity];
  for (const p of P)
    for (const q of p.v)
      for (let k = 0; k < 3; k++) {
        mn[k] = Math.min(mn[k], q[k]);
        mx[k] = Math.max(mx[k], q[k]);
      }
  return { mn, mx };
}
/** Orthonormal frame of a plane with normal n: u horizontal when possible (for walls: along, v up). */
export function csgFrame(n, o) {
  const nn = n.map(x => x / (csgLen(n) || 1));
  let u = Math.abs(nn[2]) > 0.9 ? [1, 0, 0] : csgCross([0, 0, 1], nn);
  const lu = csgLen(u);
  u = u.map(x => x / lu);
  const v = csgCross(nn, u);
  return { o: o.slice(), u, v, n: nn };
}
const CSGV = { csgSub, csgDot, csgCross, csgLen };
