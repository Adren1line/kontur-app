import { TAU } from './env.js';
import { P, add, dist, mul, nrm, sub, triPolyXY } from './geom.js';

/**
 * core/solids.js
 *
 * Generic solids: prisms from polygons, slabs, rounded treads.
 */



/* ---------- generic solids ---------- */
export function prism3(mb, base, v, col, op) {
  const top = base.map(p => [p[0] + v[0], p[1] + v[1], p[2] + v[2]]);
  const all = [...base, ...top];
  const C = [0, 1, 2].map(k => all.reduce((a, p) => a + p[k], 0) / all.length);
  const face = pts => {
    const fc = [0, 1, 2].map(k => pts.reduce((a, p) => a + p[k], 0) / pts.length);
    for (let i = 1; i + 1 < pts.length; i++) {
      const a = pts[0],
        b = pts[i],
        c = pts[i + 1];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const d = (fc[0] - C[0]) * nn[0] + (fc[1] - C[1]) * nn[1] + (fc[2] - C[2]) * nn[2];
      if (d >= 0) mb.tri3(col, a, b, c, op);
      else mb.tri3(col, a, c, b, op);
    }
  };
  face(base);
  face(top);
  for (let i = 0; i < base.length; i++) {
    const j = (i + 1) % base.length;
    face([base[i], base[j], top[j], top[i]]);
  }
}
export const slabXY = (mb, poly, z0, z1, col, op) => {
  if (z1 - z0 < 0.3) return;
  if (poly.length === 4 || isConvex2(poly))
    prism3(
      mb,
      poly.map(([x, y]) => [x, y, z0]),
      [0, 0, z1 - z0],
      col,
      op
    );
  else prismPoly(mb, poly, (a, b, t) => [a, b, t], z0, z1, col, op);
};
function isConvex2(p) {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length],
      c = p[(i + 2) % p.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) < 1e-6) continue;
    if (!s) s = Math.sign(cr);
    else if (Math.sign(cr) !== s) return false;
  }
  return true;
}
/** Extrudes any simple 2D polygon (profile coords a, b; either winding) between t0..t1; map(a, b, t) → [x, y, z]. A closed body: no open edges. */
export function prismPoly(mb, poly, map, t0, t1, col, op) {
  // the caps come from triPolyXY (always counter-clockwise): a clockwise outline is turned over, or its sides would be wound
  // against the caps and the body would not be closed (open edges: no section cap)
  let A = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    A += a[0] * b[1] - b[0] * a[1];
  }
  if (A < 0) poly = poly.slice().reverse();
  const T = triPolyXY(poly);
  for (const [i, j, k] of T) {
    mb.tri3(col, map(...poly[i], t0), map(...poly[k], t0), map(...poly[j], t0), op);
    mb.tri3(col, map(...poly[i], t1), map(...poly[j], t1), map(...poly[k], t1), op);
  }
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const q = [map(...a, t0), map(...b, t0), map(...b, t1), map(...a, t1)];
    mb.tri3(col, q[0], q[1], q[2], op);
    mb.tri3(col, q[0], q[2], q[3], op);
  }
}
// rounded corners of a tread (лучковая ступень): front corners on chosen sides
export function roundTread(poly, side, R) {
  if (!side) return poly;
  const out = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p = poly[i];
    const front = i === 0 || i === 3;
    const isR = i === 0,
      isL = i === 3;
    if (front && (side === 'both' || (side === 'right' && isR) || (side === 'left' && isL))) {
      const a = poly[(i + n - 1) % n],
        b = poly[(i + 1) % n];
      const ua = nrm(sub(P(...a), P(...p))),
        ub = nrm(sub(P(...b), P(...p)));
      const r = Math.min(R, dist(P(...a), P(...p)) * 0.5, dist(P(...b), P(...p)) * 0.9);
      const A = add(P(...p), mul(ua, r)),
        B = add(P(...p), mul(ub, r));
      const c = add(add(P(...p), mul(ua, r)), mul(ub, r));
      for (let q = 0; q <= 8; q++) {
        const t = q / 8;
        const a0 = Math.atan2(A.y - c.y, A.x - c.x),
          a1 = Math.atan2(B.y - c.y, B.x - c.x);
        let da = a1 - a0;
        if (da > Math.PI) da -= TAU;
        if (da < -Math.PI) da += TAU;
        const an = a0 + da * t;
        out.push([c.x + Math.cos(an) * r, c.y + Math.sin(an) * r]);
      }
    } else out.push(p);
  }
  return out;
}
/**
 * A horizontal slab z0…z1 over the polygon `outer` ([[x,y]…]) with holes (sink cut-outs and the like).
 * map(x, y, z) → [x,y,z] (a local frame). Falls back to a slab without holes when there is no triangulator.
 */
export function slabCut(mb, outer, holes, z0, z1, col, map = (x, y, z) => [x, y, z], op) {
  const area = pl => {
    let s = 0;
    for (let i = 0; i < pl.length; i++) {
      const a = pl[i],
        b = pl[(i + 1) % pl.length];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return s / 2;
  };
  const O = area(outer) < 0 ? outer.slice().reverse() : outer;
  const H = (holes || []).filter(h => h.length > 2).map(h => (area(h) > 0 ? h.slice().reverse() : h));
  const TH = typeof THREE !== 'undefined' && THREE.ShapeUtils ? THREE : null;
  if (!TH || !H.length) {
    prismPoly(mb, O, (a, b, t) => map(a, b, t), z0, z1, col, op);
    return;
  }
  const tris = TH.ShapeUtils.triangulateShape(
    O.map(([x, y]) => new TH.Vector2(x, y)),
    H.map(h => h.map(([x, y]) => new TH.Vector2(x, y)))
  );
  const all = [...O, ...H.flat()];
  for (const [i, j, k] of tris) {
    const a = all[i],
      b = all[j],
      c = all[k];
    if (!a || !b || !c) continue;
    const up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
    const [p, q] = up ? [b, c] : [c, b];
    mb.tri3(col, map(a[0], a[1], z1), map(p[0], p[1], z1), map(q[0], q[1], z1), op);
    mb.tri3(col, map(a[0], a[1], z0), map(q[0], q[1], z0), map(p[0], p[1], z0), op);
  }
  // walls: the outline counter-clockwise, the holes clockwise — the faces look out of the material
  for (const pl of [O, ...H])
    for (let i = 0; i < pl.length; i++) {
      const a = pl[i],
        b = pl[(i + 1) % pl.length];
      const a0 = map(a[0], a[1], z0),
        b0 = map(b[0], b[1], z0),
        b1 = map(b[0], b[1], z1),
        a1 = map(a[0], a[1], z1);
      mb.tri3(col, a0, b0, b1, op);
      mb.tri3(col, a0, b1, a1, op);
    }
}

