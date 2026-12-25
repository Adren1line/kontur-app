/*
 * The cable ties of the panel (owner: «вместо черных прямоугольников сделай что-то наподобие хомутов»): a nylon strap that lies tight on the wires of the bundle, with its lock and the cut tail
 * on the face side. The strap is built by the wires themselves — by the points where their curves pass its plane — so it holds the bundle whatever way the wires were laid.
 */
/** The strap: width along the bundle and thickness, mm; the shift of a strap from its place along the bundle in search of straight wires. */
const TIE_W = 2.6,
  TIE_T = 1,
  TIE_SHIFT = [0, 3, -3, 6, -6, 9, -9, 13, -13];
/** Natural nylon, and the tongue in the window of the lock. */
const TIE_COL = '#ebe8dd',
  TIE_DARK = '#8f8c82';

/**
 * The wires in the plane of a strap.
 * @param {{R: number[][], r: number}[]} paths the curves [x, d, z] of the wires and their radii
 * @param {number} ax the axis the bundle runs along: 0 — x, 2 — z
 * @param {number} at the place of the plane on it
 * @param {{s0: number, s1: number, d0: number, d1: number}} box where the bundle is: across (z or x) and in the depth
 * @returns {{c: number[][], ok: boolean}} c — [across, depth, radius] of every wire; ok — all of them run straight here
 */
function tieWires(paths, ax, at, box) {
  const c = [];
  let ok = true;
  const sx = 2 - ax;
  for (const { R, r } of paths)
    for (let i = 1; i < R.length; i++) {
      const a = R[i - 1],
        b = R[i];
      if (a[ax] < at === b[ax] < at) continue;
      const k = (at - a[ax]) / (b[ax] - a[ax]),
        s = a[sx] + (b[sx] - a[sx]) * k,
        d = a[1] + (b[1] - a[1]) * k;
      if (s < box.s0 - 1 || s > box.s1 + 1 || d < box.d0 - 1 || d > box.d1 + 1) continue;
      if (Math.abs(b[ax] - a[ax]) < 0.97 * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])) ok = false;
      c.push([s, d, r]);
    }
  return { c, ok };
}
/** The convex outline (counter-clockwise) round circles [s, d, r] made larger by `add`: corners [s, d, s and d of the same corner on the wire]. */
function tieHull(c, add) {
  const P = [];
  for (const [s, d, r] of c)
    for (let i = 0; i < 8; i++) {
      const u = Math.cos(((i + 0.5) * Math.PI) / 4),
        v = Math.sin(((i + 0.5) * Math.PI) / 4),
        q = r + 0.15;
      P.push([s + (r + add) * u, d + (r + add) * v, s + q * u, d + q * v]);
    }
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = list => {
    const H = [];
    for (const p of list) {
      while (H.length > 1) {
        const a = H[H.length - 2],
          b = H[H.length - 1];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-3) break;
        H.pop();
      }
      H.push(p);
    }
    H.pop();
    return H;
  };
  return [...half(P), ...half(P.reverse())];
}
/**
 * The place of a strap: near `at`, where the most wires of the bundle run straight.
 * @param {{R: number[][], r: number}[]} paths the wires
 * @param {{ax: number, at: number, s0: number, s1: number, d0: number, d1: number}} t the bundle
 * @returns {{at: number, c: number[][]}|null} null — there are no two wires to tie
 */
export function tiePlace(paths, t) {
  let best = null;
  for (const q of TIE_SHIFT) {
    const w = tieWires(paths, t.ax, t.at + q, t),
      v = w.c.length + (w.ok ? 0.5 : -1);
    if (w.c.length > 1 && (!best || v > best.v)) best = { at: t.at + q, c: w.c, v };
  }
  return best && { at: best.at, c: best.c };
}
/**
 * A cable tie round the wires: the strap, the lock with its window and the cut tail.
 * @param {object} mb mesh builder
 * @param {number} ax the axis of the bundle: 0 — x, 2 — z
 * @param {{at: number, c: number[][]}} t `tiePlace`
 */
export function tie3D(mb, ax, t) {
  // [across, depth, along] → the coordinates of the panel
  const pt = (s, d, a) => (ax ? [s, d, a] : [a, d, s]);
  /** A flat polygon turned to the outward direction `n`. */
  const face = (col, v, n) => {
    const [a, b, c] = v,
      u = [0, 1, 2].map(i => b[i] - a[i]),
      w = [0, 1, 2].map(i => c[i] - a[i]),
      m = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2],
      q = m < 0 ? [...v].reverse() : v;
    for (let i = 2; i < q.length; i++) mb.tri3(col, q[0], q[i - 1], q[i]);
  };
  const O = tieHull(t.c, TIE_T),
    a0 = t.at - TIE_W / 2,
    a1 = t.at + TIE_W / 2,
    n = O.length;
  const out = (p, q) => pt(q[1] - p[1], p[0] - q[0], 0);
  mb.smooth(true);
  for (let i = 0; i < n; i++) {
    const p = O[i],
      q = O[(i + 1) % n];
    face(TIE_COL, [pt(p[0], p[1], a0), pt(q[0], q[1], a0), pt(q[0], q[1], a1), pt(p[0], p[1], a1)], out(p, q));
  }
  mb.smooth(false);
  // the edges of the strap
  O.forEach((p, i) => {
    const q = O[(i + 1) % n];
    for (const [a, sg] of [
      [a0, -1],
      [a1, 1]
    ])
      face(TIE_COL, [pt(p[0], p[1], a), pt(q[0], q[1], a), pt(q[2], q[3], a), pt(p[2], p[3], a)], pt(0, 0, sg));
  });
  // the lock — on the face side (the smaller depth), in the middle of the bundle
  const S = O.map(p => p[0]),
    m = (Math.min(...S) + Math.max(...S)) / 2;
  let k = 0,
    dk = Infinity;
  O.forEach((p, i) => {
    const q = O[(i + 1) % n];
    if ((p[0] - m) * (q[0] - m) > 0 || Math.abs(p[0] - q[0]) < 1e-6) return;
    const d = p[1] + ((q[1] - p[1]) * (m - p[0])) / (q[0] - p[0]);
    if (d < dk) [k, dk] = [i, d];
  });
  const p = O[k],
    q = O[(k + 1) % n],
    l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1,
    e = [(q[0] - p[0]) / l, (q[1] - p[1]) / l],
    N = [e[1], -e[0]];
  // e — along the strap, N — out of the bundle
  const at = (u, h, a) => pt(m + e[0] * u + N[0] * h, dk + e[1] * u + N[1] * h, t.at + a);
  const dir = (u, h, a) => pt(e[0] * u + N[0] * h, e[1] * u + N[1] * h, a);
  const ring = (h, u, a) => [at(-u, h, -a), at(u, h, -a), at(u, h, a), at(-u, h, a)];
  const side = (A, B) => {
    [dir(0, 0, -1), dir(1, 0, 0), dir(0, 0, 1), dir(-1, 0, 0)].forEach((d, i) =>
      face(TIE_COL, [A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]], d)
    );
  };
  const A = ring(-0.7, 2.5, 2.3),
    B = ring(2, 2.5, 2.3),
    C = ring(2.7, 1.9, 1.7);
  side(A, B);
  side(B, C);
  face(TIE_COL, C, dir(0, 1, 0));
  face(TIE_DARK, ring(2.75, 1.1, 1.1), dir(0, 1, 0));
  // the tail: comes out of the lock and is cut short
  const g = Math.cos(0.45),
    f = Math.sin(0.45),
    T = (x, h, a) => at(2.3 + x * g - h * f, 0.7 + x * f + h * g, a),
    w = TIE_W / 2 - 0.2,
    D = [T(0, 0, -w), T(0, 1, -w), T(0, 1, w), T(0, 0, w)],
    E = [T(6, 0, -w), T(6, 1, -w), T(6, 1, w), T(6, 0, w)];
  [dir(0, 0, -1), dir(-f, g, 0), dir(0, 0, 1), dir(f, -g, 0)].forEach((d, i) =>
    face(TIE_COL, [D[i], D[(i + 1) % 4], E[(i + 1) % 4], E[i]], d)
  );
  face(TIE_COL, E, dir(g, f, 0));
}
