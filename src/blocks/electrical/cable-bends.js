/**
 * blocks/electrical/cable-bends
 *
 * The shape of a cable route (wr1; the owner: «у проводов есть ошибка, когда их пускает прям под прямым углом, друг в друга»): from the corners of the route in plan to an axis with no bend
 * sharper than the radius of the conduit. Pure geometry: corners in plan [x, y], the axis — a list of points with the way `s` along it.
 */
import { roundPath } from '../../core/mesh.js';

/** The vector from b to a in plan. */
const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
/** The length of a vector in plan, mm. */
const len2 = a => Math.hypot(a[0], a[1]);
/** The scalar product of two vectors in plan. */
const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
/** The unit direction from a to b in plan. */
export const dir2 = (a, b) => {
  const d = sub2(b, a),
    l = len2(d) || 1;
  return [d[0] / l, d[1] / l];
};
/** Turn of the direction u into v: sin, cos. */
const turnOf = (u, v) => [u[0] * v[1] - u[1] * v[0], dot2(u, v)];

/**
 * The corners without the ones that say nothing: repeated points, points on a straight line, and the ways back — out along a line and back beside it.
 * The first and the last point stay.
 * @param {number[][]} C corners
 * @param {number} R radius of the bend, mm
 * @returns {number[][]}
 */
export function tidyCorners(C, R) {
  const Q = C.map(p => [p[0], p[1]]);
  for (let guard = 0; guard < 60; guard++) {
    let done = true;
    for (let i = 1; i < Q.length && done; i++)
      if (len2(sub2(Q[i], Q[i - 1])) < 0.5 && Q.length > 2) {
        Q.splice(i === Q.length - 1 ? i - 1 : i, 1);
        done = false;
      }
    for (let i = 1; i + 1 < Q.length && done; i++) {
      const [s, c] = turnOf(dir2(Q[i - 1], Q[i]), dir2(Q[i], Q[i + 1]));
      if (Math.abs(s) < 0.002 || c < -0.98) {
        Q.splice(i, 1);
        done = false;
      }
    }
    // out along a line, a short piece across and back: the common part of the two ways is cut off
    for (let i = 0; i + 3 < Q.length && done; i++) {
      const [a, b, c, d] = Q.slice(i, i + 4),
        u = dir2(a, b),
        v = dir2(c, d),
        l1 = len2(sub2(b, a)),
        l3 = len2(sub2(d, c)),
        w = Math.abs(turnOf(u, sub2(c, b))[0]);
      if (dot2(u, v) > -0.98 || w >= 2 * R) continue;
      const m = Math.min(l1, l3);
      // the first and the last piece leave the wall: they keep the room for their bend
      if ((i === 0 || i + 4 === Q.length) && Q.length < 5) continue;
      if (l1 > l3) Q.splice(i + 1, 2, [b[0] - u[0] * m, b[1] - u[1] * m]);
      else Q.splice(i + 1, 2, [c[0] + v[0] * m, c[1] + v[1] * m]);
      done = false;
    }
    if (done) break;
  }
  return Q;
}
/** How far along the way the S of two arcs of the radius R moves a line by d aside, mm. */
export const jogLen = (d, R) => (d >= 2 * R ? 2 * R : Math.sqrt(Math.max(0, d * (4 * R - d))));
/** The part of a leg the bend at a corner takes, mm. */
export const bendLeg = (a, b, c, R) => {
  const [, cs] = turnOf(dir2(a, b), dir2(b, c));
  return R * Math.sqrt(Math.max(0, (1 - cs) / Math.max(1e-6, 1 + cs)));
};
/**
 * Makes room for the bends: a short step aside (a jog) becomes a slanting piece of two arcs, so that no leg is shorter than its bends need.
 * @param {number[][]} C corners (`tidyCorners`)
 * @param {number} R radius, mm
 * @param {number[]} ends what the bends beyond the ends take of the first and the last leg, mm
 * @returns {number[][]}
 */
export function roomyCorners(C, R, ends = [0, 0]) {
  const Q = C.map(p => p.slice());
  for (let guard = 0; guard < 12; guard++) {
    const T = Q.map((p, i) => (i && i + 1 < Q.length ? bendLeg(Q[i - 1], p, Q[i + 1], R) : i ? ends[1] : ends[0]));
    let k = -1,
      worst = 0.5;
    for (let i = 0; i + 1 < Q.length; i++) {
      const lack = T[i] + T[i + 1] - len2(sub2(Q[i + 1], Q[i]));
      if (lack > worst && i && i + 2 < Q.length) {
        const [s0] = turnOf(dir2(Q[i - 1], Q[i]), dir2(Q[i], Q[i + 1])),
          [s1] = turnOf(dir2(Q[i], Q[i + 1]), dir2(Q[i + 1], Q[i + 2]));
        if (s0 * s1 < 0) [k, worst] = [i, lack];
      }
    }
    if (k < 0) break;
    // the two lines the jog joins: their distance and the way the S needs
    const u = dir2(Q[k - 1], Q[k]),
      v = dir2(Q[k + 1], Q[k + 2]),
      across = Math.abs(turnOf(u, sub2(Q[k + 1], Q[k]))[0]),
      along = dot2(u, sub2(Q[k + 1], Q[k])),
      need = Math.max(0, jogLen(across, R) + 0.5 - along);
    const free0 = len2(sub2(Q[k], Q[k - 1])) - (k > 1 ? T[k - 1] : T[0]),
      free1 = len2(sub2(Q[k + 2], Q[k + 1])) - T[k + 2];
    let a = Math.min(need / 2, Math.max(0, free0 - 0.2 * R)),
      b = Math.min(need - a, Math.max(0, free1 - 0.2 * R));
    a = Math.min(need - b, Math.max(0, free0 - 0.2 * R));
    if (a + b < 0.5) break;
    Q[k] = [Q[k][0] - u[0] * a, Q[k][1] - u[1] * a];
    Q[k + 1] = [Q[k + 1][0] + v[0] * b, Q[k + 1][1] + v[1] * b];
    if (a + b < need - 0.5) break;
  }
  return Q;
}
/**
 * The axis of the route in plan: the corners rounded by arcs.
 * @param {number[][]} C corners
 * @param {number|number[]} R radius, mm (of every corner)
 * @param {number[]} [ends] what the bends into the drops at both ends take of the first and the last leg, mm
 * @returns {{p: number[][], s: number[], L: number, end: number[], arcs: number[][]}} the points, the way to each of them, the whole length, what is left for the bends at the ends, the ways of the bends
 */
export function planCurve(C, R, ends = [0, 0]) {
  const T = legShare(C, R, ends),
    Q = roundPath(
      C.map(q => [q[0], q[1], 0]),
      i => T[i],
      true
    ),
    p = Q.pts.map(q => [q[0], q[1]]);
  const s = [0];
  for (let i = 1; i < p.length; i++) s.push(s[i - 1] + len2(sub2(p[i], p[i - 1])));
  return { p, s, L: s[s.length - 1], end: [T[0], T[T.length - 1]], arcs: Q.bends.map(b => [s[b.a], s[b.b]]) };
}
/** What every bend takes of its legs: the radius R, less only where a leg is too short for the bends at both its ends. */
function legShare(C, R, ends) {
  const T = C.map((p, i) =>
    i && i + 1 < C.length ? bendLeg(C[i - 1], p, C[i + 1], typeof R === 'number' ? R : R[i]) : ends[i ? 1 : 0]
  );
  const k = C.map(() => 1);
  for (let i = 0; i + 1 < C.length; i++) {
    const l = Math.hypot(...C[i + 1].map((v, q) => v - C[i][q])),
      f = (T[i] + T[i + 1]) / Math.max(1e-6, l - 0.02);
    if (f > 1) for (const j of [i, i + 1]) k[j] = Math.min(k[j], 1 / f);
  }
  return T.map((t, i) => t * k[i]);
}
/**
 * The same for corners in space.
 * @param {number[][]} C [x, y, z]
 * @param {number|function(number): number} R radius (of the corner i; 0 — the corner is left as it is)
 * @returns {number[][]}
 */
export function roundCorners3(C, R) {
  const Q = C.filter((p, i) => !i || Math.hypot(...p.map((v, k) => v - C[i - 1][k])) > 0.05),
    at = i => (typeof R === 'function' ? R(Q[i]) : R),
    U = Q.slice(1).map((p, i) => {
      const d = p.map((v, k) => v - Q[i][k]),
        l = Math.hypot(...d);
      return { d: d.map(v => v / l), l };
    });
  const T = Q.map((p, i) => {
    if (!i || i + 1 >= Q.length) return 0;
    const cs = U[i - 1].d.reduce((c, v, k) => c + v * U[i].d[k], 0);
    return cs < -0.999 ? 0 : at(i) * Math.sqrt(Math.max(0, (1 - cs) / (1 + cs)));
  });
  const f = Q.map(() => 1);
  U.forEach((u, i) => {
    const q = (T[i] + T[i + 1]) / Math.max(1e-6, u.l - 0.02);
    if (q > 1) for (const j of [i, i + 1]) f[j] = Math.min(f[j], 1 / q);
  });
  return roundPath(Q, i => T[i] * f[i], true).pts;
}
/** The steps of a change of the height by h over the way of the S (two arcs of the radius R, a straight upright piece between them when h > 2 R): [[way, height], …] from 0 to h. */
export function rampPts(h, R) {
  const a = Math.abs(h),
    sg = Math.sign(h),
    n = 6,
    q = Math.acos(Math.max(0, 1 - a / (2 * R))),
    out = [];
  for (let k = 0; k <= n; k++) out.push([R * Math.sin((q * k) / n), sg * R * (1 - Math.cos((q * k) / n))]);
  const L = jogLen(a, R);
  for (let k = n; k >= 0; k--) out.push([L - R * Math.sin((q * k) / n), sg * (a - R * (1 - Math.cos((q * k) / n)))]);
  return out;
}
/** The point of a plan curve at the way s, and the direction there. */
export function curveAt(K, s) {
  let a = 0,
    b = K.s.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (K.s[m] <= s) a = m;
    else b = m;
  }
  const l = K.s[b] - K.s[a] || 1,
    t = Math.max(0, Math.min(1, (s - K.s[a]) / l)),
    p = K.p[a],
    q = K.p[b];
  return { p: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], u: [(q[0] - p[0]) / l, (q[1] - p[1]) / l] };
}
