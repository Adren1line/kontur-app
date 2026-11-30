import { P, add, dist, mid, mul, sub } from '../../../core/geom.js';

/**
 * blocks/building/walls/wall-arc.js
 *
 * Curved walls: a wall with `arc` — the sagitta (mm) of its axis, positive to the left of a→b (the side of the
 * wall normal n). The local frame of a curved wall is bent: x is the length along the axis arc, y the offset across
 * it (y > 0 to the left), so the outline, the joints and the layers are computed as for a straight wall and then
 * bent onto the arc. Doors, windows and wall-mounted objects are not placed on curved walls.
 */


/** Arc of a curved wall (null for a straight one): centre C, radius R, start angle ta, direction dir, length L. */
export function arcOf(w) {
  const s = +w.arc || 0;
  const c = dist(w.a, w.b);
  if (Math.abs(s) < 1 || c < 10) return null;
  const s_ = s;
  const u = P((w.b.x - w.a.x) / c, (w.b.y - w.a.y) / c),
    n = P(-u.y, u.x);
  const R = (c * c) / 4 / (2 * Math.abs(s_)) + Math.abs(s_) / 2;
  const M = mid(w.a, w.b);
  const C = add(M, mul(n, s_ - Math.sign(s_) * R));
  const ta = Math.atan2(w.a.y - C.y, w.a.x - C.x),
    tb = Math.atan2(w.b.y - C.y, w.b.x - C.x);
  // the axis bulges to +n for s > 0: walking a→b the centre is on the right — clockwise (dir −1)
  const dir = s_ > 0 ? -1 : 1;
  let sw = dir > 0 ? tb - ta : ta - tb;
  while (sw <= 0) sw += 2 * Math.PI;
  while (sw > 2 * Math.PI) sw -= 2 * Math.PI;
  return { C, R, ta, dir, sweep: sw, L: R * sw, s: s_ };
}
/** World point of the bent frame: x along the axis arc (0…L), y across (to the left of the direction of travel). */
export function arcPt(A, x, y = 0) {
  const t = A.ta + (A.dir * x) / A.R;
  const r = A.R - A.dir * y;
  return P(A.C.x + Math.cos(t) * r, A.C.y + Math.sin(t) * r);
}
/** Unit tangent (direction of travel a→b) at x. */
export function wArcTan(A, x) {
  const t = A.ta + (A.dir * x) / A.R;
  return P(-Math.sin(t) * A.dir, Math.cos(t) * A.dir);
}
/** Local [x, y] of a world point (inverse of arcPt), x unwrapped around the start. */
export function arcLocal(A, p) {
  let t = Math.atan2(p.y - A.C.y, p.x - A.C.x) - A.ta;
  t *= A.dir;
  while (t < A.sweep / 2 - Math.PI) t += 2 * Math.PI;
  while (t > A.sweep / 2 + Math.PI) t -= 2 * Math.PI;
  return [t * A.R, A.dir * (A.R - dist(p, A.C))];
}
/** Step along the arc for faceting: ≤ 3° and ≤ 120 mm. */
export function arcStep(A) {
  return Math.max(10, Math.min(120, A.R * ((3 * Math.PI) / 180)));
}
/** Local polygon densified along x, then bent to world coordinates. */
export function arcBendPoly(A, lp) {
  const st = arcStep(A);
  const out = [];
  for (let i = 0; i < lp.length; i++) {
    const a = lp[i],
      b = lp[(i + 1) % lp.length];
    const n = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]) / st));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push(arcPt(A, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t));
    }
  }
  return out;
}
/** y-range of a convex local polygon at x (null outside). */
function yRange(lp, x) {
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < lp.length; i++) {
    const a = lp[i],
      b = lp[(i + 1) % lp.length];
    if ((a[0] - x) * (b[0] - x) > 0) continue;
    if (Math.abs(b[0] - a[0]) < 1e-9) {
      lo = Math.min(lo, a[1], b[1]);
      hi = Math.max(hi, a[1], b[1]);
      continue;
    }
    const y = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
    lo = Math.min(lo, y);
    hi = Math.max(hi, y);
  }
  return lo <= hi ? [lo, hi] : null;
}
/**
 * A prism over a convex local polygon bent onto the arc (3D, world coordinates; z0…z1 above the wall base zb):
 * strips across the wall every few degrees, the faces coloured like a straight wall (C6: yp / yn / xn / zp / zn).
 */
export function arcPrism(mb, A, lp, z0, z1, C6, zb = 0) {
  if (lp.length < 3 || z1 - z0 < 1e-6) return;
  const C_ = k => (typeof C6 === 'string' ? C6 : C6[k]);
  const xs0 = lp.map(p => p[0]);
  const x0 = Math.min(...xs0),
    x1 = Math.max(...xs0);
  const st = arcStep(A);
  const xs = new Set(xs0.map(v => Math.round(v * 100) / 100));
  for (let x = x0; x < x1; x += st) xs.add(Math.round(x * 100) / 100);
  xs.add(x1);
  const X = [...xs].filter(v => v >= x0 - 1e-6 && v <= x1 + 1e-6).sort((a, b) => a - b);
  const col = X.map(x => {
    const r = yRange(lp, Math.min(x1 - 1e-6, Math.max(x0 + 1e-6, x)));
    return r ? { x, lo: r[0], hi: r[1] } : null;
  }).filter(Boolean);
  const W = (x, y, z) => {
    const p = arcPt(A, x, y);
    return [p.x, p.y, z + zb];
  };
  // a quad with the outward direction o (world): wound so its normal points along o
  const quad = (c, a, b, d, e, o) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const nx = u[1] * v[2] - u[2] * v[1],
      ny = u[2] * v[0] - u[0] * v[2],
      nz = u[0] * v[1] - u[1] * v[0];
    if (nx * o[0] + ny * o[1] + nz * o[2] < 0) {
      mb.tri3(c, a, e, d);
      mb.tri3(c, a, d, b);
    } else {
      mb.tri3(c, a, b, d);
      mb.tri3(c, a, d, e);
    }
  };
  for (let i = 0; i + 1 < col.length; i++) {
    const p = col[i],
      q = col[i + 1];
    const mx = (p.x + q.x) / 2;
    const out = arcPt(A, mx, 1),
      cen = arcPt(A, mx, 0);
    const ny = [out.x - cen.x, out.y - cen.y, 0];
    quad(C_('zp'), W(p.x, p.lo, z1), W(q.x, q.lo, z1), W(q.x, q.hi, z1), W(p.x, p.hi, z1), [0, 0, 1]);
    quad(C_('zn'), W(p.x, p.lo, z0), W(q.x, q.lo, z0), W(q.x, q.hi, z0), W(p.x, p.hi, z0), [0, 0, -1]);
    quad(C_('yp'), W(p.x, p.hi, z0), W(q.x, q.hi, z0), W(q.x, q.hi, z1), W(p.x, p.hi, z1), ny);
    quad(
      C_('yn'),
      W(p.x, p.lo, z0),
      W(q.x, q.lo, z0),
      W(q.x, q.lo, z1),
      W(p.x, p.lo, z1),
      ny.map(v => -v)
    );
  }
  const end = (c, sgn) => {
    if (c.hi - c.lo < 0.5) return;
    const t = wArcTan(A, c.x);
    quad(C_('xn'), W(c.x, c.lo, z0), W(c.x, c.hi, z0), W(c.x, c.hi, z1), W(c.x, c.lo, z1), [t.x * sgn, t.y * sgn, 0]);
  };
  if (col.length) {
    end(col[0], -1);
    end(col[col.length - 1], 1);
  }
}
/** Sagitta of the arc through a, b and a third point m (signed like `arc`); null when the points are in line. */
export function sagittaThrough(a, b, m) {
  const c = dist(a, b);
  if (c < 1) return null;
  const u = P((b.x - a.x) / c, (b.y - a.y) / c),
    n = P(-u.y, u.x);
  const r = sub(m, a);
  const x = r.x * u.x + r.y * u.y,
    y = r.x * n.x + r.y * n.y;
  if (Math.abs(y) < 1) return null;
  // circle through (0,0), (c,0), (x,y): centre (c/2, k)
  const k = (x * x + y * y - c * x) / (2 * y);
  const R = Math.hypot(c / 2, k);
  const s = -k + Math.sign(y) * R;
  return Math.abs(s) > c * 2 ? null : s;
}
/** Sagitta for a radius R (the shorter arc), with the side of the bulge sgn. */
export function sagittaOfR(c, R, sgn) {
  if (R < c / 2) return null;
  return sgn * (R - Math.sqrt(R * R - (c * c) / 4));
}

