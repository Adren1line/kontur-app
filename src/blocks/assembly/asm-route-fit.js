/**
 * blocks/assembly/asm-route-fit
 *
 * One chain of a route without branches: from the port of the sink (a socket that takes the line) against the flow to the port of a source, both of them
 * immovable. A chain is a list of directions (level with the slope of the chain, vertical, set by a port, the middle of a bend of two fittings) with a
 * fitting of the series between every two of them; a direction may carry a pipe or none (two fittings joined directly). The angles of the fittings are
 * those of the catalogue, what is free is the lengths of the pipes, the slope, a small turn of a pipe in its sockets and the place of the tee the
 * chain starts from: fitChain finds them so that both ends meet exactly and the corners stand as near as possible to the ones drawn (a least squares
 * problem with bounds). chainTemplates makes the lists of directions from a line drawn by hand, the likeliest first. Pure functions: no document, no 3D,
 * no names of a series — its angles, legs and limits come in the record R (asm-route.js, «the description of a series»).
 */
import { D2R } from '../../core/env.js';
import { asmAt, asmCross, asmDot, asmSub, asmUnit } from './asm-core.js';

/** Radians → degrees. */
const RT_DEG = 180 / Math.PI;
/** The vertical direction. */
const RT_UP = [0, 0, 1];
/** The settings of the search (not the data of a series): the widest turn of a pipe about its nominal direction in the plan, degrees, and the units of the unknowns. */
const RT_FIT = { yaw: 1.1, uS: 0.001, uY: 0.1 };

/** The angle between two unit vectors, degrees. */
export const rtAngle = (a, b) => Math.acos(Math.max(-1, Math.min(1, asmDot(a, b)))) * RT_DEG;
/** The length of a vector. */
export const rtLen = v => Math.hypot(v[0], v[1], v[2]);
/** The unit vector u turned towards v (in their plane) by deg degrees; u itself when the two are parallel. */
function rtTurn(u, v, deg) {
  const al = u[0] * v[0] + u[1] * v[1] + u[2] * v[2],
    x = v[0] - u[0] * al,
    y = v[1] - u[1] * al,
    z = v[2] - u[2] * al,
    l = Math.sqrt(x * x + y * y + z * z);
  if (l < 1e-9 || Math.abs(deg) < 1e-12) return u.slice();
  const c = Math.cos(deg * D2R),
    k = Math.sin(deg * D2R) / l;
  return [u[0] * c + x * k, u[1] * c + y * k, u[2] * c + z * k];
}
/** The level direction of the azimuth az (degrees) that rises by the slope s. */
const levelDir = (az, s) => {
  const k = 1 / Math.sqrt(1 + s * s);
  return [Math.cos(az * D2R) * k, Math.sin(az * D2R) * k, s * k];
};
/** The azimuth of a vector in the plan, degrees 0…360. */
export const rtAz = v => {
  const a = Math.atan2(v[1], v[0]) * RT_DEG;
  return a < 0 ? a + 360 : a;
};
/** The difference of two azimuths, degrees 0…180. */
export const azDiff = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/* ---- the geometry of a template ---- */
/**
 * The unit directions of a template (against the flow). T.dirs: [{ k: 'H', az } | { k: 'V' } | { k: 'X', v } | { k: 'M', n (the number of the middle of a
 * bend), of (how many), th (the angles of the bend), uni (0 | 1 | -1) }], T.pipe: [bool]; the first and the last direction without a pipe are those of
 * the ports. s — the slope, yaw — the turn of every direction in the plan, degrees. Null when a bend is not possible.
 */
function templateDirs(T, s, yaw) {
  const n = T.dirs.length,
    U = new Array(n);
  for (let i = 0; i < n; i++) {
    const d = T.dirs[i];
    if (d.k === 'M') continue;
    if (!T.pipe[i] && i === 0) U[i] = T.d0;
    else if (!T.pipe[i] && i === n - 1) U[i] = T.d1;
    else U[i] = d.k === 'H' ? levelDir(d.az + (yaw ? yaw[i] : 0), s) : d.k === 'V' ? RT_UP : d.v;
  }
  for (let i = 1; i < n - 1; i++) {
    const d = T.dirs[i];
    if (d.k !== 'M' || d.n !== 0) continue;
    const u = U[i - 1],
      v = U[i + d.of];
    const fi = rtAngle(u, v);
    if (!d.uni) {
      const sum = d.th.reduce((q, x) => q + x, 0);
      let cum = 0;
      for (let j = 0; j < d.of; j++) {
        cum += d.th[j];
        U[i + j] = rtTurn(u, v, (fi * cum) / sum);
      }
    } else {
      // two fittings out of the plane of the turn: the middle is at the angle th[0] to u and th[1] to v
      if (fi < 0.5) return null;
      const c1 = Math.cos(d.th[0] * D2R),
        c2 = Math.cos(d.th[1] * D2R),
        c = Math.cos(fi * D2R),
        q = 1 - c * c;
      const a = (c1 - c * c2) / q,
        b = (c2 - c * c1) / q,
        g2 = 1 - a * a - b * b - 2 * a * b * c;
      if (g2 < 0) return null;
      const w = asmUnit(asmCross(u, v)),
        g = Math.sqrt(g2) * d.uni;
      U[i] = [0, 1, 2].map(k => u[k] * a + v[k] * b + w[k] * g);
    }
  }
  return U;
}
/**
 * Lays a template out from the point P0: x = { s, yaw: [], L: [] }. Returns { U, seg: [{ a, b }] (the places of every direction: a pipe from a to b, or a
 * point), bend: [{ i, th, w1, w2, a, c, b }] (the fittings: their axes, the seat of the end against the riser, the centre, the far seat), end } or null.
 */
function layTemplate(T, legs, P0, x) {
  const U = templateDirs(T, x.s, x.yaw);
  if (!U) return null;
  let P = P0;
  const seg = [],
    bend = [];
  for (let i = 0; i < U.length; i++) {
    const b = T.pipe[i] ? asmAt(P, U[i], x.L[i]) : P;
    seg.push({ a: P, b });
    P = b;
    if (i === U.length - 1) break;
    const th = T.el[i],
      g = legs[th],
      e = (rtAngle(U[i], U[i + 1]) - th) / 2;
    const w1 = rtTurn(U[i], U[i + 1], e),
      w2 = rtTurn(U[i], U[i + 1], e + th);
    const c = asmAt(P, w1, g.a),
      q = asmAt(c, w2, g.b);
    bend.push({ i, th, w1, w2, a: P, c, b: q, e: Math.abs(e) });
    P = q;
  }
  return { U, seg, bend, end: P };
}

/* ---- the least squares with bounds ---- */
/** Solves the dense system M x = b in place (Gauss with the choice of the row); returns x or null when it is singular. */
function gauss(M, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    if (Math.abs(M[p][i]) < 1e-13) return null;
    if (p !== i) {
      [M[i], M[p]] = [M[p], M[i]];
      [b[i], b[p]] = [b[p], b[i]];
    }
    for (let r = i + 1; r < n; r++) {
      const f = M[r][i] / M[i][i];
      if (!f) continue;
      for (let c = i; c < n; c++) M[r][c] -= f * M[i][c];
      b[r] -= f * b[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let c = i + 1; c < n; c++) b[i] -= M[i][c] * b[c];
    b[i] /= M[i][i];
  }
  return b;
}
/**
 * The step dx (lo ≤ dx ≤ hi) that makes A·dx = b and is the least of ½dxᵀH dx − gᵀdx: an active set of the bounds. A soft equality: where it cannot be
 * held the nearest step is returned (the caller measures what is left).
 */
function boundedStep(H, g, A, b, lo, hi) {
  const n = g.length,
    m = b.length,
    at = new Array(n).fill(0),
    dx = new Array(n).fill(0);
  for (let it = 0; it < 4 * n + 8; it++) {
    const F = [];
    for (let i = 0; i < n; i++) if (!at[i]) F.push(i);
    const N = F.length + m,
      M = [],
      r = [];
    for (const i of F) {
      const row = new Array(N);
      let q = g[i];
      for (let j = 0; j < F.length; j++) row[j] = H[i][F[j]];
      for (let k = 0; k < m; k++) row[F.length + k] = A[k][i];
      for (let j = 0; j < n; j++) if (at[j]) q -= H[i][j] * dx[j];
      M.push(row);
      r.push(q);
    }
    for (let k = 0; k < m; k++) {
      const row = new Array(N).fill(0);
      let q = b[k];
      for (let j = 0; j < F.length; j++) row[j] = A[k][F[j]];
      for (let j = 0; j < n; j++) if (at[j]) q -= A[k][j] * dx[j];
      row[F.length + k] = -1e-7;
      M.push(row);
      r.push(q);
    }
    const y = gauss(M, r);
    if (!y) return dx;
    let worst = -1,
      wv = 1e-7;
    for (let j = 0; j < F.length; j++) {
      const i = F[j];
      dx[i] = y[j];
      const over = Math.max(lo[i] - y[j], y[j] - hi[i]);
      if (over > wv) {
        wv = over;
        worst = i;
      }
    }
    if (worst >= 0) {
      at[worst] = dx[worst] < lo[worst] ? -1 : 1;
      dx[worst] = at[worst] < 0 ? lo[worst] : hi[worst];
      continue;
    }
    // a bound that holds the step back is let go
    let rel = -1,
      rv = 1e-6;
    for (let i = 0; i < n; i++) {
      if (!at[i]) continue;
      let q = -g[i];
      for (let j = 0; j < n; j++) q += H[i][j] * dx[j];
      for (let k = 0; k < m; k++) q += A[k][i] * y[F.length + k];
      const v = at[i] < 0 ? -q : q;
      if (v > rv) {
        rv = v;
        rel = i;
      }
    }
    if (rel < 0) return dx;
    at[rel] = 0;
  }
  return dx;
}

/* ---- the fit of a template ---- */
/**
 * Fits the template T between the immovable ends. S — the start: { p (the seat of the port), t: [lo, hi] | null with u (the start may slide along u: the tee
 * of a branch on its line, the cut into a riser) }; E — the end point; R — the limits { legs (angle → { a, b }), Lmin (per direction or a number), smin, smax,
 * tol }; T.q[i] — the drawn corner of the fitting i, T.lines — [{ i, n, v, w }] the planes the fittings have to stand on (n·c = v).
 * o.free — the lengths have no least one, o.noz — only the plan is closed and the chain falls as little as it can (what is then over the end is the height
 * it lacks), o.straight — no turns of the pipes in the plan, o.zw — how much more the drawn heights weigh than the drawn places in the plan.
 * Returns { ok, x: { s, yaw, L, t }, lay, miss (mm not closed), at (the unknowns that stand at their bounds) }.
 */
export function fitChain(T, S, E, R, o = {}) {
  const n = T.dirs.length;
  // the unknowns: the slope, the turns in the plan of the level pipes, the lengths, the slide of the start
  const v = [];
  if (T.dirs.some((d, i) => d.k === 'H' && T.pipe[i]))
    v.push({
      k: 's',
      lo: R.smin / RT_FIT.uS,
      hi: Math.max(R.smin, T.smax || R.smax) / RT_FIT.uS,
      u: RT_FIT.uS,
      x: R.smin / RT_FIT.uS,
      w: 0.06
    });
  for (let i = 0; i < n; i++)
    if (T.pipe[i]) {
      if (T.dirs[i].k === 'H' && !o.straight)
        v.push({ k: 'y', i, lo: -RT_FIT.yaw / RT_FIT.uY, hi: RT_FIT.yaw / RT_FIT.uY, u: RT_FIT.uY, x: 0, w: 0.35 });
      const lo = T.lmin && T.lmin[i] ? T.lmin[i] : R.lmin;
      v.push({
        k: 'L',
        i,
        lo: o.free ? -1e5 : lo,
        hi: 1e5,
        u: 1,
        x: o.noz && T.dirs[i].k !== 'H' ? lo : Math.max(lo, T.est[i] || lo),
        w: o.noz && T.dirs[i].k !== 'H' ? 1 : 1e-9
      });
    }
  if (S.t && S.t[1] - S.t[0] > 1e-6)
    v.push({ k: 't', lo: S.t[0], hi: S.t[1], u: 1, x: Math.max(S.t[0], Math.min(S.t[1], S.t0 || 0)), w: 1e-9 });
  const X = { s: R.smin, yaw: new Array(n).fill(0), L: new Array(n).fill(0), t: S.t ? S.t[0] : 0 };
  const put = q => {
    v.forEach((e, k) => {
      const val = q[k] * e.u;
      if (e.k === 's') X.s = val;
      else if (e.k === 'y') X.yaw[e.i] = val;
      else if (e.k === 'L') X.L[e.i] = val;
      else X.t = val;
    });
    return layTemplate(T, R.legs, S.t ? asmAt(S.p, S.u, X.t) : S.p, X);
  };
  let q = v.map(e => e.x),
    lay = put(q);
  if (!lay) return { ok: false, miss: Infinity };
  const N = v.length;
  // the functions of the unknowns: the end (3), the centres of the fittings (3 each)
  const fun = l => {
    const r = [l.end[0], l.end[1], l.end[2]];
    for (const b of l.bend) r.push(b.c[0], b.c[1], b.c[2]);
    return r;
  };
  const wq = 1 / (90 * 90);
  let miss = Infinity;
  for (let it = 0; it < 7; it++) {
    const f0 = fun(lay);
    const J = v.map((e, k) => {
      // a length moves everything after its piece along the piece, the slide of the start — the whole chain
      if (e.k === 'L' || e.k === 't') {
        const u = e.k === 't' ? S.u : lay.U[e.i],
          r = [u[0], u[1], u[2]];
        for (let b = 0; b < lay.bend.length; b++) {
          const on = e.k === 't' || b >= e.i;
          r.push(on ? u[0] : 0, on ? u[1] : 0, on ? u[2] : 0);
        }
        return r;
      }
      const h = 0.05,
        q1 = q.slice();
      q1[k] += h;
      const l1 = put(q1);
      if (!l1) return f0.map(() => 0);
      return fun(l1).map((a, j) => (a - f0[j]) / h);
    });
    const H = [],
      g = new Array(N).fill(0);
    for (let i = 0; i < N; i++) H.push(new Array(N).fill(0));
    const term = (row, rhs, w) => {
      for (let i = 0; i < N; i++) {
        if (!row[i]) continue;
        g[i] += w * row[i] * rhs;
        for (let j = 0; j < N; j++) H[i][j] += w * row[i] * row[j];
      }
    };
    for (let b = 0; b < lay.bend.length; b++) {
      const Q = T.q[b];
      if (Q)
        for (let k = 0; k < (o.noz ? 2 : 3); k++) {
          const j = 3 + 3 * b + k;
          term(
            J.map(c => c[j]),
            Q[k] - f0[j],
            wq * (k === 2 && o.zw ? o.zw : 1)
          );
        }
    }
    for (const l of T.lines || []) {
      const j = 3 + 3 * l.i;
      term(
        J.map(c => c[j] * l.n[0] + c[j + 1] * l.n[1] + c[j + 2] * l.n[2]),
        l.v - (f0[j] * l.n[0] + f0[j + 1] * l.n[1] + f0[j + 2] * l.n[2]),
        l.w || 1 / 9
      );
    }
    v.forEach((e, i) => {
      H[i][i] += e.w;
      if (e.k !== 'L' && e.k !== 't') g[i] += e.w * (e.x - q[i]);
    });
    const ax = o.noz ? [0, 1] : [0, 1, 2];
    const A = ax.map(k => J.map(c => c[k])),
      b = ax.map(k => E[k] - f0[k]);
    const dx = boundedStep(
      H,
      g,
      A,
      b,
      v.map((e, i) => e.lo - q[i]),
      v.map((e, i) => e.hi - q[i])
    );
    q = q.map((a, i) => Math.max(v[i].lo, Math.min(v[i].hi, a + dx[i])));
    lay = put(q);
    if (!lay) return { ok: false, miss: Infinity };
    const m1 = o.noz ? Math.hypot(lay.end[0] - E[0], lay.end[1] - E[1]) : rtLen(asmSub(lay.end, E));
    const step = Math.max(...dx.map(Math.abs), 0);
    if (it >= 1 && m1 > 20 && m1 > miss * 0.7) {
      miss = m1;
      break;
    }
    miss = m1;
    if (miss < 1e-4 && step < 0.05) break;
  }
  put(q);
  return {
    ok: miss < 0.05,
    x: { s: X.s, yaw: X.yaw.slice(), L: X.L.slice(), t: X.t },
    lay,
    miss,
    at: v
      .map((e, i) => (q[i] <= e.lo + 1e-6 ? { ...e, side: -1 } : q[i] >= e.hi - 1e-6 ? { ...e, side: 1 } : null))
      .filter(Boolean)
  };
}
/**
 * How much the template T can rise from its start to its end, by the lengths drawn (T.est): { lo, hi } mm — with the least slope and the shortest steep pieces,
 * and with the largest slope (Infinity where a steep piece carries a pipe). Null when a bend is not possible. A cheap test before a fit.
 */
export function templateRise(T, R) {
  const n = T.dirs.length;
  const L = T.est.map((e, i) => (T.pipe[i] ? Math.max(R.lmin, T.dirs[i].k === 'H' ? e : 0) : 0));
  const steep = i => T.pipe[i] && T.dirs[i].k !== 'H';
  const a = layTemplate(T, R.legs, [0, 0, 0], { s: R.smin, yaw: null, L });
  if (!a) return null;
  for (let i = 0; i < n; i++) if (steep(i) && a.U[i][2] > 0.5) return { lo: a.end[2], hi: Infinity };
  const b = layTemplate(T, R.legs, [0, 0, 0], { s: Math.max(R.smin, T.smax || R.smax), yaw: null, L });
  return { lo: a.end[2], hi: b ? b.end[2] : Infinity };
}
/** The largest turn of a joint of a chain that is laid out (T, lay), degrees: a pipe in the sockets of its two ends, two fittings joined directly. */
export function chainDeflection(T, lay) {
  const n = T.dirs.length;
  let m = 0;
  for (let i = 0; i < n; i++) {
    const before = i ? lay.bend[i - 1].w2 : T.d0,
      after = i < n - 1 ? lay.bend[i].w1 : T.d1;
    if (T.pipe[i]) m = Math.max(m, rtAngle(before, lay.U[i]), rtAngle(lay.U[i], after));
    else m = Math.max(m, rtAngle(before, after));
  }
  return m;
}

/* ---- the templates of a line drawn by hand ---- */
/** The distance from the point p to the segment [a, b]. */
export function rtSegDist(p, a, b) {
  const d = asmSub(b, a),
    l2 = asmDot(d, d);
  const t = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, asmDot(asmSub(p, a), d) / l2));
  return rtLen(asmSub(p, asmAt(a, d, t)));
}
/** The points of the polyline Q left after the small breaks (nearer than eps to the straight line) are dropped (Douglas — Peucker); the indices. */
export function rtSimplify(Q, eps) {
  const keep = new Set([0, Q.length - 1]);
  const go = (i, j) => {
    let bd = eps,
      bk = -1;
    for (let k = i + 1; k < j; k++) {
      const d = rtSegDist(Q[k], Q[i], Q[j]);
      if (d > bd) {
        bd = d;
        bk = k;
      }
    }
    if (bk < 0) return;
    keep.add(bk);
    go(i, bk);
    go(bk, j);
  };
  go(0, Q.length - 1);
  return [...keep].sort((a, b) => a - b);
}
/** The azimuths a drawn segment of the azimuth az may take: the nearest ones of every base (degrees, modulo 45), the nearest first: [{ az, d }]. */
function snapAz(az, bases) {
  const out = [];
  for (const b of bases) {
    const k = Math.floor((az - b) / 45);
    for (const j of [k, k + 1]) {
      const a = (((b + j * 45) % 360) + 360) % 360,
        d = azDiff(a, az);
      const had = out.find(x => azDiff(x.az, a) < 0.6);
      if (had) had.d = Math.min(had.d, d);
      else out.push({ az: a, d: d + (((j % 2) + 2) % 2) * 4 });
    }
  }
  return out.sort((p, q) => p.d - q.d || p.az - q.az);
}
/** The combinations of the lists (one item of each, an item has its cost c), the cheapest first, not more than cap: [{ v: [items], c }]. */
function combos(lists, cap) {
  let out = [{ v: [], c: 0 }];
  for (const l of lists) {
    if (l.length === 1) {
      const b = l[0],
        c = b.c || 0;
      for (const a of out) {
        a.v.push(b);
        a.c += c;
      }
      continue;
    }
    const nx = [];
    for (const a of out) for (const b of l) nx.push({ v: [...a.v, b], c: a.c + (b.c || 0) });
    nx.sort((p, q) => p.c - q.c);
    if (nx.length > cap) nx.length = cap;
    out = nx;
  }
  return out;
}
/**
 * The ways to make a turn of fi degrees with the angles of the series: [{ th: [angles], uni, c (the cost) }]. flat — a turn between two level directions
 * (an elbow over 80° is not wanted there), tol — how far the sum of the angles may be from the turn, fall — also the pairs that turn and go down at once.
 */
function bendWays(fi, angs, flat, tol, fall) {
  const key = `${Math.round(fi * 1000)}|${flat ? 1 : 0}${fall ? 1 : 0}|${tol}|${angs.join()}`;
  if (!BENDS.has(key)) BENDS.set(key, bendList(Math.round(fi * 1000) / 1000, angs, flat, tol, fall));
  return BENDS.get(key);
}
/** The bends found before, by the angle (they depend on nothing else). */
const BENDS = new Map();
/** The list of bendWays. */
function bendList(fi, angs, flat, tol, fall) {
  const out = [];
  for (const a of angs) if (Math.abs(a - fi) <= tol) out.push({ th: [a], uni: 0, c: 30 + (flat && a > 80 ? 120 : 0) });
  for (const a of angs)
    for (const b of angs) {
      if (Math.abs(a + b - fi) <= tol && a <= 67.5 && b <= 67.5)
        out.push({ th: [a, b], uni: 0, c: 62 + (a === b ? 0 : 14) });
    }
  if (fi > 100)
    for (const a of angs)
      for (const b of angs)
        if (Math.abs(2 * a + b - fi) <= tol && a <= 67.5 && b <= 67.5)
          out.push({ th: [a, b, a], uni: 0, c: 100 + (a === b ? 0 : 14) });
  if (fall && flat && fi > 20)
    for (const [a, b] of [
      [67.5, 67.5],
      [45, 67.5],
      [67.5, 45],
      [45, 45]
    ])
      if (angs.includes(a) && angs.includes(b) && a + b > fi + tol)
        for (const u of [1, -1]) out.push({ th: [a, b], uni: u, c: 76 + (a + b - fi) * 0.3 });
  if (!out.some(x => x.th.length < 3) && fi > 0.5) {
    const uni = [];
    for (const a of angs)
      for (const b of angs)
        if (a <= 67.5 && b <= 67.5 && Math.abs(a - b) < fi - 0.2 && a + b > fi + tol)
          for (const u of [1, -1]) uni.push({ th: [a, b], uni: u, c: 90 + (a + b - fi) });
    uni.sort((p, q) => p.c - q.c || p.th[0] - q.th[0] || q.uni - p.uni);
    out.push(...uni.slice(0, 6));
  }
  return out.sort((p, q) => p.c - q.c).slice(0, fall ? 9 : 5);
}
/** The kind of a port direction for a template: level, vertical or neither. */
const portKind = d => (Math.abs(d[2]) > 0.985 ? 'V' : Math.abs(d[2]) < 0.09 ? 'H' : 'X');

/**
 * The templates of the line Q (the points against the flow: Q[0] — the start port, the last — the port of the source) between the port directions d0 (outward
 * from the sink, against the flow) and d1 (into the source, against the flow): lists of directions with the fittings of the series, the likeliest first.
 * R — { angs, legs, lmin, smin, smax, tol }; o — { bases (the azimuths of the walls and of the ports, modulo 45), plane(a, b, k) → [{ n, v, w }] (the planes
 * a segment has to lie on: the face of a wall), drops (add vertical pieces where none is drawn), jogs (add side steps), max }.
 */
export function chainTemplates(Q, d0, d1, R, o = {}) {
  const seen = new Set(),
    out = [],
    max = o.max || 260;
  // the templates dearer than the last one that is kept are not made
  let dear = Infinity;
  const lines = [];
  const k0 = portKind(d0),
    k1 = portKind(d1);
  const first = k0 === 'H' ? { k: 'H', az: rtAz(d0) } : k0 === 'V' ? { k: 'V' } : { k: 'X', v: d0 },
    last = k1 === 'H' ? { k: 'H', az: rtAz(d1) } : k1 === 'V' ? { k: 'V' } : { k: 'X', v: d1 };
  if ((k0 === 'V' && d0[2] < 0) || (k1 === 'V' && d1[2] < 0)) return [];
  const bases = o.bases && o.bases.length ? o.bases : [0];
  for (const eps of o.eps || [45, 110, 180, 260]) {
    const ix = rtSimplify(Q, eps);
    const pts = ix.map(i => Q[i]);
    // every drawn segment as one or more directions: [{ list: [dir…], c }]
    const segs = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i],
        b = pts[i + 1],
        v = asmSub(b, a),
        h = Math.hypot(v[0], v[1]),
        dz = v[2];
      if (h < 45 && Math.abs(dz) < 60) continue;
      const pl = o.plane ? o.plane(a, b) : [];
      const V = { k: 'V', a, b, pl: o.plane ? o.plane(a, b, true) : [] };
      const az = rtAz(v);
      const hs = h < 45 ? [] : snapAz(az, bases).filter((x, j) => (j === 0 || x.d < 34) && x.d < 40);
      const H = hs.slice(0, 3).map(x => ({ d: { k: 'H', az: x.az, a, b, pl: x.d < 12 ? pl : [] }, c: x.d * 2.2 }));
      const alt = [];
      if (Math.abs(dz) > h * 1.7) {
        if (dz > 0) alt.push({ list: [V], c: 0 });
        else alt.push({ list: [], c: 25 });
        // a low drop may be given to the slope of the pipes after it: two elbows and the least pipe between them take more height
        if (dz > 0 && dz < 450) alt.push({ list: [], c: 45 });
        for (const x of H.slice(0, 1))
          alt.push(
            { list: dz > 0 ? [V, x.d] : [x.d], c: 40 + x.c },
            ...(dz > 0 ? [{ list: [x.d, V], c: 40 + x.c }] : [])
          );
      } else {
        for (const x of H) alt.push({ list: [x.d], c: x.c });
        if (dz > 90 && dz > h * 0.12)
          for (const x of H.slice(0, 2)) alt.push({ list: [x.d, V], c: x.c + 12 }, { list: [V, x.d], c: x.c + 18 });
        // a short piece of a shaky line may be nothing at all
        if (h < 330) alt.push({ list: [], c: 45 });
      }
      if (alt.length) segs.push(alt);
    }
    for (const { v: pick, c: pc } of combos(segs, 28)) {
      const c0 = pc + eps * 0.05;
      const line = pick.flatMap(x => x.list);
      const vars = [{ line, c: c0 }];
      if (o.drops && line.length < 6) {
        vars.push({ line: [...line, { k: 'V', a: pts[pts.length - 1], b: pts[pts.length - 1], pl: [] }], c: c0 + 60 });
        for (let j = 1; j < line.length; j++)
          vars.push({
            line: [...line.slice(0, j), { k: 'V', a: line[j].a, b: line[j].a, pl: [] }, ...line.slice(j)],
            c: c0 + 70
          });
        vars.push({ line: [{ k: 'V', a: pts[0], b: pts[0], pl: [] }, ...line], c: c0 + 80 });
        // a level piece that goes down by a step: 45°, 30° or 15° in its own plane
        line.forEach((d, j) => {
          if (d.k !== 'H') return;
          const m = [0, 1, 2].map(k => (d.a[k] + d.b[k]) / 2);
          for (const el of [45, 30, 15]) {
            const c = Math.cos(el * D2R);
            const v = [Math.cos(d.az * D2R) * c, Math.sin(d.az * D2R) * c, Math.sin(el * D2R)];
            vars.push({
              line: [
                ...line.slice(0, j),
                { ...d, b: m },
                { k: 'X', v, a: m, b: m, pl: [] },
                { ...d, a: m },
                ...line.slice(j + 1)
              ],
              c: c0 + 74 + (el === 45 ? 0 : 6)
            });
          }
        });
      }
      if (o.jogs)
        for (let j = -1; j <= line.length; j++) {
          const d = j < 0 ? first : j === line.length ? last : line[j];
          if (d.k !== 'H') continue;
          const a = d.a || (j < 0 ? pts[0] : pts[pts.length - 1]),
            b = d.b || a,
            m = [0, 1, 2].map(k => (a[k] + b[k]) / 2);
          for (const [sg, w] of [
            [45, 0],
            [-45, 0],
            [90, 30],
            [-90, 30],
            [30, 12],
            [-30, 12],
            [15, 14],
            [-15, 14]
          ]) {
            const J = { k: 'H', az: (d.az + sg + 360) % 360, a: m, b: m, pl: [], jog: true };
            const same = { ...d, a: m, b, pl: d.pl || [] };
            // at the outlet over a drop: aside right after the port, then down (the short piece drawn from the port to the drop goes)
            if (j === line.length && Math.abs(sg) === 90) {
              const end = pts[pts.length - 1],
                cut =
                  line.length > 1 &&
                  line[line.length - 1].k === 'H' &&
                  rtLen(asmSub(line[line.length - 1].a, end)) < 260
                    ? line.slice(0, -1)
                    : line;
              if (cut.length && cut[cut.length - 1].k === 'V')
                vars.push({ line: [...cut, { ...J, a: end, b: end }], c: c0 + 15 });
            }
            vars.push({
              line:
                j < 0
                  ? [J, ...(line[0] && line[0].k === 'H' && azDiff(line[0].az, d.az) < 3 ? [] : [same]), ...line]
                  : j === line.length
                    ? [
                        ...line,
                        ...(line.length && line[line.length - 1].k === 'H' && azDiff(line[line.length - 1].az, d.az) < 3
                          ? []
                          : [{ ...same, a, b: m }]),
                        J
                      ]
                    : [...line.slice(0, j), { ...d, b: m }, J, same, ...line.slice(j + 1)],
              c: c0 + 90 + w
            });
          }
        }
      lines.push(...vars);
    }
  }
  // the cheapest lines first: the rest is not looked at when the list is full of cheaper templates
  lines.sort((a, b) => a.c - b.c);
  for (const x of lines) {
    if (x.c > dear) break;
    buildLine(x.line, x.c);
  }
  out.sort((a, b) => a.c - b.c);
  return out.slice(0, max);

  /** Turns a list of directions into templates: the ports at the ends, the equal neighbours joined, a bend of the series at every turn. */
  function buildLine(line, c0) {
    const D = [{ ...first, a: Q[0], b: Q[0], pl: [], port: 0 }];
    for (const d of [...line, { ...last, a: Q[Q.length - 1], b: Q[Q.length - 1], pl: [], port: 1 }]) {
      const p = D[D.length - 1];
      const same = (p.k === 'V' && d.k === 'V') || (p.k === 'H' && d.k === 'H' && azDiff(p.az, d.az) < 3.2);
      if (same) {
        // the direction of a port is the exact one
        const keep = d.port === 1 && p.port == null ? { az: d.az } : {};
        D[D.length - 1] = { ...p, ...keep, b: d.b, pl: p.pl.length ? p.pl : d.pl, end: d.port === 1 || p.end };
      } else D.push({ ...d, end: d.port === 1 });
    }
    const sig =
      D.map(d =>
        d.k === 'H' ? 'H' + Math.round(d.az) : d.k === 'X' ? 'X' + d.v.map(q => Math.round(q * 20)) : d.k
      ).join() + (D[0].pl.length ? 'p' : '');
    if (seen.has(sig) || D.length > 8 || c0 > dear) return;
    seen.add(sig);
    const n = D.length;
    // a single straight direction from port to port
    const U = D.map(d => (d.k === 'H' ? levelDir(d.az, R.smin) : d.k === 'V' ? RT_UP : d.v));
    const ways = [];
    for (let i = 0; i + 1 < n; i++) {
      const fi = rtAngle(U[i], U[i + 1]);
      if (fi > 150) return;
      const w = bendWays(fi, R.angs, D[i].k === 'H' && D[i + 1].k === 'H', 2 * R.tol, o.drops);
      if (!w.length) return;
      ways.push(w);
    }
    // the corners drawn: where one direction goes over into the next one
    const cor = [];
    for (let i = 0; i + 1 < n; i++) {
      const a = D[i],
        b = D[i + 1];
      const p = i === 0 ? b.a : i === n - 2 && b.end && !b.jog ? a.b : a.b;
      const q = b.a;
      cor.push([0, 1, 2].map(k => (p[k] + q[k]) / 2));
    }
    const cheap = ways.reduce((q, w) => q + w[0].c, 0);
    if (c0 + cheap > dear) return;
    for (const { v: w, c: wc } of combos(ways, 14)) {
      if (c0 + wc > dear) break;
      // which directions carry a pipe
      const est = D.map((d, i) => {
        const A = i === 0 ? Q[0] : cor[i - 1],
          B = i === n - 1 ? Q[Q.length - 1] : cor[i];
        const g0 = i ? R.legs[w[i - 1].th[w[i - 1].th.length - 1]].b : 0,
          g1 = i < n - 1 ? R.legs[w[i].th[0]].a : 0;
        return rtLen(asmSub(B, A)) - g0 - g1;
      });
      const pip = D.map((d, i) => {
        const mn = R.lmin;
        if (n === 1) return [{ on: true, c: 0 }];
        // a pipe at an oblique angle between the level and the vertical is not laid
        if (d.k === 'X' && i !== 0 && d.v[2] < 0.6) return [{ on: false, c: 0 }];
        if (est[i] > mn * 3.2) return [{ on: true, c: 8 }];
        if ((i === 0 || i === n - 1) && est[i] < mn * 0.4)
          return [
            { on: false, c: 0 },
            { on: true, c: 26 }
          ];
        return est[i] > mn * 0.9
          ? [
              { on: true, c: 8 },
              { on: false, c: 22 }
            ]
          : [
              { on: false, c: 4 },
              { on: true, c: 16 }
            ];
      });
      for (const { v: pp, c: pc } of combos(pip, 12)) put(D, w, pp, est, cor, c0 + wc + pc);
    }
  }
  /** Puts one template in the list: the bends of several fittings get their middle directions (without a pipe, or with one: a cut corner). */
  function put(D, w, pp, est, cor, c) {
    if (c > dear) return;
    if (out.length >= max * 1.5) {
      out.sort((p, q) => p.c - q.c);
      out.length = max;
      dear = out[max - 1].c;
    }
    for (const cut of w.some(x => x.th.length === 2) ? [false, true] : [false]) {
      const T = { d0, d1, dirs: [], pipe: [], el: [], q: [], est: [], lines: [], c: c + (cut ? 34 : 0) };
      D.forEach((d, i) => {
        if (d.pl)
          for (const l of d.pl) {
            if (T.el.length) T.lines.push({ i: T.el.length - 1, ...l });
            if (i < D.length - 1) T.lines.push({ i: T.el.length, ...l });
          }
        T.dirs.push(d.k === 'H' ? { k: 'H', az: d.az } : d.k === 'V' ? { k: 'V' } : { k: 'X', v: d.v });
        T.pipe.push(pp[i].on);
        T.est.push(Math.max(0, est[i]));
        if (i === D.length - 1) return;
        const b = w[i];
        b.th.forEach((th, j) => {
          T.el.push(th);
          T.q.push(cor[i]);
          if (j < b.th.length - 1) {
            T.dirs.push({ k: 'M', n: j, of: b.th.length - 1, th: b.th, uni: b.uni });
            T.pipe.push(cut && b.th.length === 2);
            T.est.push(R.lmin);
          }
        });
      });
      out.push(T);
    }
  }
}
