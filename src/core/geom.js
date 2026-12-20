/**
 * core/geom.js
 *
 * 2D vector math and geometric predicates (points, segments, arcs, polygons).
 */
import { TAU } from './env.js';

/* geometry */
export const P = (x, y) => ({ x, y });
export const add = (a, b) => P(a.x + b.x, a.y + b.y),
  sub = (a, b) => P(a.x - b.x, a.y - b.y),
  mul = (a, s) => P(a.x * s, a.y * s);
export const dot = (a, b) => a.x * b.x + a.y * b.y,
  cross = (a, b) => a.x * b.y - a.y * b.x;
export const len = a => Math.hypot(a.x, a.y),
  dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const nrm = a => {
  const l = len(a);
  return l < 1e-12 ? P(1, 0) : P(a.x / l, a.y / l);
};
export const ang = a => Math.atan2(a.y, a.x);
export const polar = (o, a, d) => P(o.x + Math.cos(a) * d, o.y + Math.sin(a) * d);
export const mid = (a, b) => P((a.x + b.x) / 2, (a.y + b.y) / 2);
export const rotP = (p, c, a) => {
  const s = Math.sin(a),
    co = Math.cos(a),
    dx = p.x - c.x,
    dy = p.y - c.y;
  return P(c.x + dx * co - dy * s, c.y + dx * s + dy * co);
};
export const nAng = x => ((x % TAU) + TAU) % TAU;
export const sweepOf = (a0, a1) => {
  const s = nAng(a1 - a0);
  return s < 1e-9 ? TAU : s;
};
export const angIn = (t, a0, a1) => nAng(t - a0) <= sweepOf(a0, a1) + 1e-9;
export const fmt = n => {
  const r = Math.round(n * 10) / 10;
  return (Object.is(r, -0) ? 0 : r).toString();
};
export const fmtMoney = n => Math.round(n).toLocaleString('ru-RU') + ' ₸';
/**
 * The form of a Russian noun agreeing with a number: 1, 21, 101 … → one; 2–4, 22–24 … → few; 0, 5–20, 11–14, 25 … → many;
 * a fractional number takes few («2,5 метра»). Only the word is returned: `${n} ${plural(n, 'труба', 'трубы', 'труб')}`.
 * @param {number} n the number
 * @param {string} one the form for 1 («труба»)
 * @param {string} few the form for 2 («трубы»)
 * @param {string} many the form for 5 («труб»)
 * @returns {string}
 */
export const plural = (n, one, few, many) => {
  const a = Math.abs(n);
  if (!Number.isInteger(a)) return few;
  const d = a % 10,
    h = a % 100;
  return h >= 11 && h <= 14 ? many : d === 1 ? one : d >= 2 && d <= 4 ? few : many;
};
/**
 * A number for people: fixed digits after a decimal comma («2,5»); a value that rounds to zero loses its minus.
 * Only for texts (hints, labels, remarks) — not for input fields and data.
 * @param {number} x the number
 * @param {number} [digits=1] digits after the comma, as toFixed
 * @returns {string}
 */
export const fmtNum = (x, digits = 1) => {
  let s = Number(x).toFixed(digits);
  if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
  return s.replace('.', ',');
};
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function segPt(a, b, p) {
  const d = sub(b, a),
    L2 = dot(d, d);
  let t = L2 ? dot(sub(p, a), d) / L2 : 0;
  t = clamp(t, 0, 1);
  return add(a, mul(d, t));
}
export function segSeg(a, b, c, d) {
  const r = sub(b, a),
    s = sub(d, c),
    den = cross(r, s);
  if (Math.abs(den) < 1e-12) return null;
  const t = cross(sub(c, a), s) / den,
    u = cross(sub(c, a), r) / den;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return add(a, mul(r, t));
}
export function lineLine(o1, d1, o2, d2) {
  const den = cross(d1, d2);
  if (Math.abs(den) < 1e-12) return null;
  const t = cross(sub(o2, o1), d2) / den;
  return add(o1, mul(d1, t));
}
export function segCirc(a, b, c, r) {
  const d = sub(b, a),
    f = sub(a, c),
    A = dot(d, d),
    B = 2 * dot(f, d),
    Cc = dot(f, f) - r * r;
  let disc = B * B - 4 * A * Cc;
  if (disc < 0 || A < 1e-12) return [];
  disc = Math.sqrt(disc);
  const o = [];
  for (const t of [(-B - disc) / (2 * A), (-B + disc) / (2 * A)])
    if (t >= -1e-9 && t <= 1 + 1e-9) o.push(add(a, mul(d, t)));
  return o;
}
export function circCirc(c1, r1, c2, r2) {
  const d = dist(c1, c2);
  if (d < 1e-9 || d > r1 + r2 || d < Math.abs(r1 - r2)) return [];
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, r1 * r1 - a * a)),
    m = add(c1, mul(sub(c2, c1), a / d)),
    u = P(-(c2.y - c1.y) / d, (c2.x - c1.x) / d);
  return [add(m, mul(u, h)), sub(m, mul(u, h))];
}
export function arc3(p1, p2, p3) {
  const ax = p1.x,
    ay = p1.y,
    bx = p2.x,
    by = p2.y,
    cx = p3.x,
    cy = p3.y;
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-9) return null;
  const A = ax * ax + ay * ay,
    B = bx * bx + by * by,
    Cq = cx * cx + cy * cy;
  const c = P(
    (A * (by - cy) + B * (cy - ay) + Cq * (ay - by)) / d,
    (A * (cx - bx) + B * (ax - cx) + Cq * (bx - ax)) / d
  );
  const r = dist(c, p1);
  const ccw = cross(sub(p2, p1), sub(p3, p2)) > 0;
  const q1 = ang(sub(p1, c)),
    q3 = ang(sub(p3, c));
  return ccw ? { c, r, a0: q1, a1: q3 } : { c, r, a0: q3, a1: q1 };
}
export const onArc = (pr, x) => pr.t !== 'a' || angIn(ang(sub(x, pr.c)), pr.a0, pr.a1);
export function polyArea(p) {
  let A = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length];
    A += a.x * b.y - b.x * a.y;
  }
  return A / 2;
}
export function polyCentroid(p) {
  const A = polyArea(p);
  if (Math.abs(A) < 1e-9) {
    let x = 0,
      y = 0;
    p.forEach(q => {
      x += q.x;
      y += q.y;
    });
    return P(x / p.length, y / p.length);
  }
  let cx = 0,
    cy = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length],
      f = a.x * b.y - b.x * a.y;
    cx += (a.x + b.x) * f;
    cy += (a.y + b.y) * f;
  }
  return P(cx / (6 * A), cy / (6 * A));
}
export function inPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
export function convexHull(pts) {
  if (pts.length < 3) return pts.slice();
  const s = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo = [],
    up = [];
  for (const p of s) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  for (let i = s.length - 1; i >= 0; i--) {
    const p = s[i];
    while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop();
    up.push(p);
  }
  up.pop();
  lo.pop();
  return lo.concat(up);
}

/* ---------- fillets ---------- */
/**
 * Rounds the corners of a closed polygon. `radius(i, convex)` returns the radius for vertex i (0 = sharp);
 * convex corners are cut, concave (inner) corners get material added — the same formula works for both,
 * because the arc centre always lies on the bisector inside the corner wedge.
 * Radii are reduced so that two fillets never overlap on one edge. `segs` — arc segments per 90°.
 */
export function filletPoly(pts, radius, segs = 8) {
  const n = pts.length;
  if (n < 3) return pts.slice();
  const area = polyArea(pts);
  const out = [];
  const want = pts.map((V, i) => {
    const A = pts[(i - 1 + n) % n],
      B = pts[(i + 1) % n];
    const turn = cross(sub(V, A), sub(B, V));
    const convex = area > 0 ? turn > 0 : turn < 0;
    return Math.max(0, +radius(i, convex) || 0);
  });
  for (let i = 0; i < n; i++) {
    const V = pts[i],
      A = pts[(i - 1 + n) % n],
      B = pts[(i + 1) % n];
    const la = dist(V, A),
      lb = dist(V, B);
    const ua = nrm(sub(A, V)),
      ub = nrm(sub(B, V));
    const phi = Math.acos(clamp(dot(ua, ub), -1, 1));
    let r = want[i];
    if (r <= 0 || phi < 1e-3 || Math.PI - phi < 1e-3) {
      out.push(V);
      continue;
    }
    const tanH = Math.tan(phi / 2);
    // share each edge with the neighbouring fillet in proportion to the wanted tangent lengths
    const tl = j => {
      const k = (j + n) % n;
      const P0 = pts[k],
        Pa = pts[(k - 1 + n) % n],
        Pb = pts[(k + 1) % n];
      const ph = Math.acos(clamp(dot(nrm(sub(Pa, P0)), nrm(sub(Pb, P0))), -1, 1));
      return want[k] > 0 && ph > 1e-3 ? want[k] / Math.tan(ph / 2) : 0;
    };
    let t = r / tanH;
    const ta = tl(i - 1),
      tb = tl(i + 1);
    t = Math.min(t, (la * t) / Math.max(t + ta, 1e-9), (lb * t) / Math.max(t + tb, 1e-9));
    r = t * tanH;
    const T1 = add(V, mul(ua, t)),
      T2 = add(V, mul(ub, t));
    const C = add(V, mul(nrm(add(ua, ub)), r / Math.sin(phi / 2)));
    out.push(...arcPts(C, r, T1, T2, segs));
  }
  return out;
}
/** Points of the short arc around C from P1 to P2 (both on the circle), including the ends. */
export function arcPts(C, r, P1, P2, segs = 8) {
  const a0 = ang(sub(P1, C));
  let da = ang(sub(P2, C)) - a0;
  while (da > Math.PI) da -= TAU;
  while (da < -Math.PI) da += TAU;
  const k = Math.max(2, Math.ceil((Math.abs(da) / (Math.PI / 2)) * segs));
  return Array.from({ length: k + 1 }, (_, i) => polar(C, a0 + (da * i) / k, r));
}

// polygon helpers
export function triPolyXY(pts) {
  const n = pts.length;
  if (n < 3) return [];
  let idx = [...Array(n).keys()];
  let A = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[(i + 1) % n];
    A += a[0] * b[1] - b[0] * a[1];
  }
  if (A < 0) idx.reverse();
  const out = [];
  let guard = 0;
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inT = (p, a, b, c) => cr(a, b, p) >= -1e-9 && cr(b, c, p) >= -1e-9 && cr(c, a, p) >= -1e-9;
  while (idx.length > 3 && guard++ < 5000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const i0 = idx[(i + idx.length - 1) % idx.length],
        i1 = idx[i],
        i2 = idx[(i + 1) % idx.length];
      const a = pts[i0],
        b = pts[i1],
        c = pts[i2];
      if (cr(a, b, c) <= 1e-9) continue;
      let ok = true;
      for (const j of idx) {
        if (j === i0 || j === i1 || j === i2) continue;
        if (inT(pts[j], a, b, c)) {
          ok = false;
          break;
        }
      }
      if (ok) {
        out.push([i0, i1, i2]);
        idx.splice(i, 1);
        cut = true;
        break;
      }
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push(idx.slice());
  return out;
}
