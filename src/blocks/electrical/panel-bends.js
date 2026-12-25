/**
 * blocks/electrical/panel-bends
 *
 * The bends of the wires of the panel (em5; the owner, 2026-12-25: «Поправь углы у проводов в щите, не под таким прямым углом»): the route of a wire is a line of corners, the wire itself — a smooth
 * curve: a large radius where there is room (`BEND_FREE` diameters over the insulation, an assumption: there is no source for the bend of a single core in a panel), a slope instead of a short step, never
 * less than `BEND_MIN` diameters where the legs allow it. The legs are shared between the neighbouring corners.
 */
/** The radius of a bend in outer diameters of the wire: as it lies freely, the least one. */
const BEND_FREE = 7;
export const BEND_MIN = 2.5;
/** The difference of two points. */
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** The length of a vector. */
const vlen = v => Math.hypot(v[0], v[1], v[2]);
/** The point p moved by t along the vector u. */
const go = (p, u, t) => [p[0] + u[0] * t, p[1] + u[1] * t, p[2] + u[2] * t];
/** The scalar product. */
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The unit vector from a to b. */
const dir = (a, b) => {
  const v = vsub(b, a),
    l = vlen(v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** Without the points that repeat the last one or lie on a straight line; the 4th number of a point — the radius wished there — stays. */
function bendCorners(pts) {
  const P = [];
  for (const p of pts) {
    const q = P[P.length - 1];
    if (q && vlen(vsub(p, q)) < 0.6) {
      if (p === pts[pts.length - 1] && P.length > 1) P[P.length - 1] = p;
      continue;
    }
    P.push(p);
    for (let k = P.length - 2; k > 0 && vdot(dir(P[k - 1], P[k]), dir(P[k], P[k + 1])) > 0.9995; k = P.length - 2)
      P.splice(k, 1);
  }
  return P;
}
/** A place `t` mm from b towards a. */
const back = (a, b, t) => go(b, dir(b, a), Math.min(t, 0.5 * vlen(vsub(a, b))));
/** How far aside a wire goes by a slope and not by a run along the row; how narrow a hairpin is dropped, mm. */
const ASIDE = 16,
  HAIR = 12;
/** Over how much of an upright piece a wire goes from one layer behind the devices to the other, mm. */
const LEAD = 24;
/**
 * The route by its meaning — x along the row, y the depth, z the height: a run between two upright pieces gives up its small steps (from one layer to the other — over the end of the upright piece, a
 * shift of a few mm — a slope, a hairpin of a few mm — nothing).
 */
function tidy(pts, cut = true) {
  const P = bendCorners(pts),
    up = (a, b) => Math.abs(b[2] - a[2]) > 0.9 * vlen(vsub(b, a));
  for (let i = 0; i + 1 < P.length; i++) {
    if (!up(P[i], P[i + 1])) continue;
    const b = i + 1;
    let c = b;
    while (c + 1 < P.length && Math.abs(P[c + 1][2] - P[b][2]) < 0.1) c++;
    if (c === b || c + 1 >= P.length || !up(P[c], P[c + 1])) continue;
    const A = P[i],
      B = P[b],
      C = P[c],
      E = P[c + 1],
      on = (B[2] - A[2]) * (E[2] - C[2]) > 0,
      dx = Math.abs(C[0] - B[0]),
      hair = cut && !on && dx < HAIR && Math.abs(C[1] - B[1]) < 8;
    if (on && dx < ASIDE) {
      if (c > b + 1) P.splice(b + 1, c - b - 1);
      continue;
    }
    if (hair && i && Math.abs(B[2] - A[2]) <= Math.abs(E[2] - C[2])) {
      // up behind the devices and down again beside itself: it goes down at once
      P.splice(i, c - i + 1, [C[0], C[1], A[2]]);
      i = Math.max(-1, i - 2);
      continue;
    }
    if (hair && c + 2 < P.length && Math.abs(B[2] - A[2]) > Math.abs(E[2] - C[2])) {
      P.splice(b, c - b + 2, [B[0], B[1], E[2]]);
      i = Math.max(-1, i - 2);
      continue;
    }
    if (c - b < 2) continue;
    const H = P.slice(b, c + 1),
      dh = H.find(q => Math.abs(q[1] - B[1]) > 0.1 || Math.abs(q[0] - B[0]) > 0.1)[1];
    if (Math.abs(dh - B[1]) > 8 || Math.abs(dh - C[1]) > 8 || dx < 0.1) continue;
    P.splice(
      b,
      c - b + 1,
      ...(Math.abs(dh - B[1]) > 0.1 ? [back(A, B, LEAD)] : []),
      [B[0], dh, B[2], ...(B[3] ? [B[3]] : [])],
      [C[0], dh, C[2], ...(C[3] ? [C[3]] : [])],
      ...(Math.abs(dh - C[1]) > 0.1 ? [back(E, C, LEAD)] : [])
    );
    i = b;
  }
  return bendCorners(P);
}
/**
 * A short step aside becomes a slope: its two corners go apart along the wire.
 * @param {number[][]} P corners
 * @param {number} R the radius wished
 * @param {number} far how far a corner may go, mm (a step in the depth is not seen from the front and goes farther)
 */
function slopes(P, R, far) {
  for (let i = 1; i + 2 < P.length; i++) {
    const [a, b, c, e] = [P[i - 1], P[i], P[i + 1], P[i + 2]],
      h = vlen(vsub(c, b)),
      u = dir(a, b),
      w = dir(c, e);
    if (h > 2 * R || vdot(u, w) < (h < ASIDE ? 0.3 : 0.9) || vdot(u, dir(b, c)) > 0.8) continue;
    const s = Math.min(0.45 * h + 0.35 * R, Math.abs(c[0] - b[0]) < 0.3 ? 40 : far),
      room = (p, q, end) => (end ? 0.5 : 0.45) * vlen(vsub(p, q)),
      s1 = Math.min(s, room(a, b, i === 1)),
      s2 = Math.min(s, room(c, e, i + 3 === P.length));
    if (s1 + s2 < 0.5) continue;
    P[i] = go(b, u, -s1);
    P[i + 1] = go(c, w, s2);
  }
  return P;
}
/**
 * The smooth axis of a wire.
 * @param {number[][]} pts the corners of its route; a 4th number — the radius of the bend there (the wires of a bundle turn round one centre)
 * @param {number} d the outer diameter, mm
 * @param {number} [k] the radius in diameters
 * @param {number} [n] pieces of a bend of 90°
 * @param {boolean} [cut] a narrow hairpin behind the devices is dropped
 * @returns {{pts: number[][], rmin: number, at: number[]|null}} rmin — the least radius, mm (Infinity — a straight wire), at — where
 */
export function wireCurve(pts, d, k = BEND_FREE, n = 7, cut = true) {
  const R = k * d,
    P = slopes(tidy(pts, cut), R, k > 3 ? 18 : 8),
    m = P.length;
  if (m < 3) return { pts: P, rmin: Infinity, at: null };
  const L = P.slice(1).map((p, i) => vlen(vsub(p, P[i]))),
    U = P.slice(1).map((p, i) => dir(P[i], p)),
    th = P.map((_, i) => (i && i < m - 1 ? Math.acos(Math.max(-1, Math.min(1, vdot(U[i - 1], U[i])))) : 0)),
    // the tangents: as wished, then the legs are shared — the smaller one of two neighbours keeps its own
    T = P.map((p, i) => (th[i] ? (p[3] || R) * Math.tan(Math.min(th[i], 2.8) / 2) : 0));
  for (let pass = 0; pass < 4; pass++)
    for (let i = 0; i < m - 1; i++) {
      const room = L[i] - (i === 0 || i === m - 2 ? 0.8 : 0.05),
        [a, b] = [T[i], T[i + 1]];
      if (a + b <= room) continue;
      // one radius for both; a corner that needs less leaves the rest to its neighbour
      const [ta, tb] = [i, i + 1].map(q => (th[q] ? Math.tan(Math.min(th[q], 2.8) / 2) : 0)),
        q = room / (ta + tb || 1);
      if (a < q * ta) T[i + 1] = room - a;
      else if (b < q * tb) T[i] = room - b;
      else [T[i], T[i + 1]] = [q * ta, q * tb];
    }
  const out = [P[0]];
  let rmin = Infinity,
    at = null;
  for (let i = 1; i < m - 1; i++) {
    if (th[i] < 0.02) {
      out.push(P[i]);
      continue;
    }
    const t = Math.max(0.05, T[i]),
      r = t / Math.tan(th[i] / 2),
      A = go(P[i], U[i - 1], -t),
      cs = Math.cos(th[i]),
      v = [0, 1, 2].map(q => U[i][q] - U[i - 1][q] * cs),
      l = vlen(v) || 1,
      nn = v.map(q => q / l),
      C = go(A, nn, r),
      s = Math.max(1, Math.ceil((th[i] / (Math.PI / 2)) * n));
    if (th[i] > 0.15 && r < rmin) {
      rmin = r;
      at = P[i];
    }
    for (let q = 0; q <= s; q++) {
      const f = (th[i] * q) / s;
      out.push([0, 1, 2].map(a => C[a] - nn[a] * r * Math.cos(f) + U[i - 1][a] * r * Math.sin(f)));
    }
  }
  out.push(P[m - 1]);
  return { pts: out, rmin, at };
}
