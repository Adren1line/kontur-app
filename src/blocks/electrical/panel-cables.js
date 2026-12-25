/**
 * blocks/electrical/panel-cables
 *
 * The cables inside the panel (em5): the places of the cables along the edge of the box, the zone between the last row and the edge (`cableZone`), the bundle in which the cores L, N, PE of every line come
 * to their own cable (`harness`). The bundle is flat and tied: parallel lanes in layers from the face to the back, a layer of one colour; what crosses, crosses behind it. The search changes the
 * places of the cores of one cable, the slopes and the lanes until nothing crosses in sight and nothing touches; the answer is kept by its data.
 */
import { segDist3 } from './index.js';

/** Gap between two cores side by side at the cut of the sheath, mm. */
const CORE_GAP = 0.45;
/** The least gap between the cores of two cables, mm. */
const CABLE_GAP = 2;
/** Clear space to the side wall of the box, mm. */
const WALL = 9;
/**
 * The places of the cables along the edge of the box they come through.
 * @param {{x: number, od: number, cores: {c: string, ph?: number, r: number, x?: number}[]}[]} list x — where the cable wants to stand (its phase clamp); `cores[].x` is written
 * @param {number} W width of the box
 */
export function placeCables(list, W) {
  const C = list
    .map(q => {
      // the cores in the order of their clamps: they do not pass one another
      q.cores.sort((a, b) => a.from - b.from);
      let x = 0;
      const at = q.cores.map(c => ((x += 2 * c.r + CORE_GAP), x - c.r - CORE_GAP / 2)),
        w = Math.max(x, q.od + 0.6),
        i = q.cores.findIndex(c => c.c === 'L');
      at.forEach((v, k) => (at[k] = v + (w - x) / 2));
      return { q, w, at, want: q.x - (i < 0 ? w / 2 : at[i]) };
    })
    .sort((a, b) => a.want - b.want);
  const sum = C.reduce((s, c) => s + c.w, 0),
    room = W - 2 * WALL,
    gap = Math.max(0, Math.min(CABLE_GAP, (room - sum) / Math.max(1, C.length - 1)));
  // the nearest places in the order of the wishes: neighbours that push one another move as one block
  const B = [];
  for (const c of C) {
    let b = { c: [c], w: c.w, s: c.want, n: 1 };
    for (;;) {
      const p = B[B.length - 1];
      b.x = Math.max(WALL, Math.min(W - WALL - b.w, b.s / b.n));
      if (!p || p.x + p.w + gap <= b.x + 1e-9) break;
      B.pop();
      b = { c: [...p.c, ...b.c], w: p.w + gap + b.w, s: p.s + b.s - b.n * (p.w + gap), n: p.n + b.n };
    }
    B.push(b);
  }
  for (const b of B) {
    let x = b.x;
    for (const c of b.c) {
      c.q.x0 = x;
      c.q.x1 = x + c.w;
      c.q.cores.forEach((k, i) => (k.x = x + c.at[i]));
      x += c.w + gap;
    }
  }
  return list;
}
/** Pitch of the wires in the harness, mm (2.5 mm² — 3.4). */
const LANE = 3.6;
/**
 * The zone between the last row and the edge of the box the cables come through, from the row to the edge: the harness, the fan of the cores, the cut of the sheath. y — down from the top of the box,
 * o — +1 the edge is below, −1 above.
 * @param {number} yRow the edge of the bodies of the row
 * @param {number} yWall the edge of the box
 * @returns {{o: number, row: number, j0: number, lanes: number, fan: number, gap: number, cut: number}} j0 — the first lane of the harness, lanes — how many lanes one over another there is room for
 */
export function cableZone(yRow, yWall) {
  const o = Math.sign(yWall - yRow),
    Z = Math.max(8, Math.abs(yWall - yRow)),
    // under the open bars there is little room: the sheath is cut at the wall, the harness is one lane high and deeper
    low = Z < 34,
    sheath = low ? 2.5 : Math.min(26, Z * 0.3),
    fan = low ? 4 : Math.max(6, Math.min(16, Z * 0.2)),
    gap = low ? 1 : 4,
    lanes = Math.max(1, Math.min(5, Math.floor((Z - sheath - fan - gap - (low ? 0 : 4)) / LANE)));
  const cut = yWall - o * sheath;
  return { o, row: yRow, cut, fan: cut - o * fan, lanes, gap, j0: cut - o * (fan + gap + (lanes - 1) * LANE) };
}
/** The room between two wires of one layer of the harness, mm. */
const LANE_CLEAR = 3.7;
/**
 * The order of two wires of one layer: −1 — a lies over b, 1 — b over a, 0 — does not matter, null — they cannot lie in one layer without a crossing. A wire comes down at x, runs along its lane to cx
 * and goes on down.
 */
function laneOrder(a, b) {
  let up = 0;
  const need = v => {
    if (up && up !== v) return false;
    up = v;
    return true;
  };
  const over = (p, x) => x > Math.min(p.x, p.cx) - LANE_CLEAR && x < Math.max(p.x, p.cx) + LANE_CLEAR;
  if (Math.abs(a.x - b.x) < LANE_CLEAR || Math.abs(a.cx - b.cx) < LANE_CLEAR) return null;
  // the wire that comes down through the run of the other one ends over it, the one that leaves through it begins under it
  if (over(a, b.x) && !need(1)) return null;
  if (over(a, b.cx) && !need(-1)) return null;
  if (over(b, a.x) && !need(-1)) return null;
  if (over(b, a.cx) && !need(1)) return null;
  return up;
}
/** The lanes of a layer (0 — the upper one), null — they do not lie in `max` lanes. */
function laneLevels(list, max) {
  const n = list.length,
    lev = new Array(n).fill(0);
  const above = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const o = laneOrder(list[i], list[j]);
      if (o === null) return null;
      if (o < 0) above[j].push(i);
      if (o > 0) above[i].push(j);
    }
  for (let pass = 0; pass <= max; pass++) {
    let ch = false;
    for (let i = 0; i < n; i++)
      for (const j of above[i])
        if (lev[i] <= lev[j]) {
          lev[i] = lev[j] + 1;
          ch = true;
        }
    if (Math.max(...lev) >= max) return null;
    if (!ch) return lev;
  }
  return null;
}
/** The colours of the harness from the back to the face. */
const LANE_CORES = ['L', 'X', 'N', 'PE'];
/** Does the bundle hide the point: box — what it hides (`harness`). */
export const underBundle = (box, x, y) => box.some(b => x > b[0] - 2 && x < b[1] + 2 && y > b[2] - 6 && y < b[3] + 6);
/** The last bundles by their data. */
const HARNESS_MEMO = new Map();
/** Are the boxes of two segments farther than `m` from one another. */
const segApart = (a, b, c, d, m) => {
  for (let k = 0; k < 3; k++)
    if (Math.min(a[k], b[k]) > Math.max(c[k], d[k]) + m || Math.max(a[k], b[k]) < Math.min(c[k], d[k]) - m) return true;
  return false;
};
/** The pairs of wires that cross in sight or touch at the cables: [i, j, how bad]; a crossing in sight is worse than a touch in the tied bundle. Past the sum `max` nobody asks: null. */
function crossPairs(H, ends, Z, max = 1e9) {
  let sum = H.n;
  const out = [],
    // with the piece from the row down to the zone
    P = H.pts.map((p, i) => [[ends[i].x, Z.row, ends[i].d], ...p]),
    B = P.map(p => [Math.min(...p.map(q => q[0])), Math.max(...p.map(q => q[0]))]);
  for (let i = 0; i < P.length; i++)
    for (let j = i + 1; j < P.length; j++) {
      if (B[i][0] > B[j][1] || B[j][0] > B[i][1]) continue;
      let hit = 0;
      for (let s = 0; s + 1 < P[i].length && hit < 30; s++)
        for (let t = 0; t + 1 < P[j].length && hit < 30; t++) {
          const a = P[i][s],
            b = P[i][s + 1],
            c = P[j][t],
            d = P[j][t + 1];
          // the boxes of the two pieces in front are apart
          if (
            Math.min(a[0], b[0]) > Math.max(c[0], d[0]) + 5 ||
            Math.max(a[0], b[0]) < Math.min(c[0], d[0]) - 5 ||
            Math.min(a[1], b[1]) > Math.max(c[1], d[1]) + 5 ||
            Math.max(a[1], b[1]) < Math.min(c[1], d[1]) - 5
          )
            continue;
          const r = [b[0] - a[0], b[1] - a[1]],
            q = [d[0] - c[0], d[1] - c[1]],
            den = r[0] * q[1] - r[1] * q[0];
          // two wires of different cables that touch
          if (
            ends[i].cab !== ends[j].cab &&
            !segApart(a, b, c, d, 5) &&
            segDist3(a, b, c, d).d < ends[i].r + ends[j].r + 0.5
          )
            hit = 10;
          if (Math.abs(den) < 1e-6) continue;
          const u = ((c[0] - a[0]) * q[1] - (c[1] - a[1]) * q[0]) / den,
            v = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
          if (u > 0 && u < 1 && v > 0 && v < 1 && !underBundle(H.box, a[0] + u * r[0], a[1] + u * r[1])) hit = 30;
        }
      if (hit) {
        out.push([i, j, hit]);
        if ((sum += hit) > max) return null;
      }
    }
  return out;
}
/**
 * The harness without crossings in sight: a wire that crosses another one on its slope goes into the bundle, two cores of one cable change places (the ends of `pts` tell it).
 * @returns {object} `harnessLay`
 */
export function harness(ends, Z, dc) {
  const key = JSON.stringify([ends, Z, dc]),
    kept = HARNESS_MEMO.get(key);
  if (kept) return kept;
  ends = ends.map(e => ({ ...e }));
  const run = new Set(),
    low = new Set();
  let best = harnessLay(ends, Z, dc, run, low),
    bad = crossPairs(best, ends, Z);
  const price = (H, X) => X.reduce((v, q) => v + q[2], H.n);
  let c0 = price(best, bad);
  // what can be done with two wires that cross: they change places, one goes to its slope behind the bundle, one goes into the bundle
  const movesOf = ([i, j]) => {
    const [a, b] = [ends[i], ends[j]],
      swap = () => ([a.cx, b.cx] = [b.cx, a.cx]),
      own = a.cab === b.cab && a.cab != null ? ends.filter(e => e.cab === a.cab).sort((p, q) => p.cx - q.cx) : [],
      // the outer core goes to the other side of its cable
      turn = by => () => {
        const v = own.map(e => e.cx);
        own.forEach((e, k) => (e.cx = v[(k + by + v.length) % v.length]));
      };
    return [
      ...(own.length ? [[swap, swap]] : []),
      ...(own.length > 2
        ? [
            [turn(1), turn(-1)],
            [turn(-1), turn(1)]
          ]
        : []),
      ...[a, b].filter(e => !low.has(e) && e.d > dc + 6).map(e => [() => low.add(e), () => low.delete(e)]),
      ...[a, b].filter(e => !run.has(e) && Math.abs(e.x - e.cx) > 2).map(e => [() => run.add(e), () => run.delete(e)])
    ];
  };
  // keeps the layout when it is better
  let left = 20000;
  const better = () => {
    left--;
    const H = harnessLay(ends, Z, dc, run, low),
      X = crossPairs(H, ends, Z, c0 + 30),
      c = X ? price(H, X) : 1e9;
    if (c < c0 - 1e-9) [best, bad, c0] = [H, X, c];
    return best === H ? null : X || [];
  };
  const step = pair => {
    const moves = movesOf(pair);
    for (const [go, undo] of moves) {
      go();
      if (!better()) return true;
      undo();
    }
    // two changes at once: of the same wires, or of the ones the first change has met
    for (const [k, [go, undo]] of moves.entries()) {
      go();
      const X = better(),
        next = [
          ...moves.slice(k + 1),
          ...(left > 0 && bad.length < 7 && X.length <= bad.length + 1 ? X.flatMap(movesOf) : [])
        ];
      for (const [go2, undo2] of next) {
        go2();
        if (!better()) return true;
        undo2();
      }
      undo();
    }
    return false;
  };
  for (let k = 0; k < 40 && bad.length && left > 0; k++) if (!bad.some(step)) break;
  if (HARNESS_MEMO.size > 7) HARNESS_MEMO.delete(HARNESS_MEMO.keys().next().value);
  HARNESS_MEMO.set(key, best);
  return best;
}
/**
 * The harness: the wires that come to the edge not over their cable run along it in a flat tied bundle — parallel lanes in layers, a layer of one colour, in a layer nothing crosses; every wire turns once
 * into its lane and once out of it, at the depth of its layer.
 * @param {{x: number, d: number, cx: number, X: number, r: number, rs: number, c: string}[]} ends x, d — where the wire comes down, cx — the place of the core over the cable, X — the axis of the cable, c — the core, rs — the radius of the sheath
 * @param {object} Z `cableZone`
 * @param {number} dc the depth the cables stand at
 * @param {Set} forced the wires that go into the bundle whatever their shift
 * @param {Set} low the wires from behind whose slope begins only behind the bundle
 * @returns {{pts: number[][][], ties: {x: number, y0: number, y1: number, d0: number, d1: number}[], box: number[][], n: number}} pts — the points [x, y, d] of every wire from the end of its route to the cut,
 *   box — what the bundle hides [x0, x1, y0, y1], n — how many wires run in it
 */
function harnessLay(ends, Z, dc, forced, low) {
  const at = new Map();
  // where a wire comes from: 0 — from the face of the terminals, 1 — in the plane of the cables, 2 — from behind the devices
  const plane = e => (e.d < dc - 6 ? 0 : e.d > dc + 6 ? 2 : 1);
  const far = e => Math.abs(e.x - e.cx),
    over = (e, x) => x > Math.min(e.x, e.cx) - 3.6 && x < Math.max(e.x, e.cx) + 3.6;
  // a small shift — by a slope, when no other core is in the way: a wire that is behind the bundle passes the ones that run in it
  const past = (e, o) =>
    o !== e &&
    ((e.x - o.x) * (e.cx - o.cx) < 0 && far(o) <= 16
      ? true
      : plane(e) === 0 &&
        ((e.x - o.cx) * (e.cx - o.cx) < 0 || Math.abs(e.x - o.cx) < 3.6 || (far(o) > 5.5 && over(e, o.x))));
  const run = ends.filter(e => forced.has(e) || far(e) > (ends.some(o => past(e, o)) ? 3 : 16));
  // the layers from the face to the back: by the plane the wires come in, in a plane — by the colour
  let depth = Math.min(dc, ...run.map(e => e.d)) - LANE;
  const bottom = Z.j0 + Z.o * (Z.lanes - 1) * LANE;
  for (const pl of [0, 1, 2]) {
    if (pl && run.some(e => plane(e) === pl)) depth = Math.max(depth, dc - LANE);
    for (const c of [...LANE_CORES].reverse()) {
      const own = [];
      for (const e of run.filter(q => q.c === c && plane(q) === pl).sort((a, b) => a.cx - b.cx)) {
        let l = own.find(q => laneLevels([...q, e], Z.lanes));
        if (!l) own.push((l = []));
        l.push(e);
      }
      for (const l of own) {
        const lev = laneLevels(l, Z.lanes),
          m = Math.max(...lev);
        depth += LANE;
        l.forEach((e, i) => at.set(e, { y: bottom - Z.o * (m - lev[i]) * LANE, d: depth }));
      }
    }
  }
  const pts = ends.map(e => {
    // into the sheath: straight on inside it
    const off = (e.cx - e.X) * 0.4,
      lim = Math.max(0, (e.rs || 4.9) - e.r - 0.5),
      x = e.X + Math.max(-lim, Math.min(lim, off)),
      cut = [
        [x, Z.cut - Z.o, dc],
        [x, Z.cut + Z.o * 7, dc]
      ],
      p = at.get(e);
    // a slope: over the whole zone when the wire comes from behind
    if (!p) {
      const back = Math.abs(Z.j0 - Z.row),
        up = plane(e) === 2 ? (low.has(e) ? 0 : Math.min(20, 0.6 * back)) : far(e) > 2 ? 0 : Math.min(8, back);
      return [[e.x, Z.j0 - Z.o * up, e.d], ...cut];
    }
    // a wire that comes from behind the devices stays behind the bundle down to its lane, one from the face comes to its layer before it
    const come =
      e.d > p.d + 6
        ? [[e.x, p.y, e.d]]
        : e.d < p.d - 8
          ? [[e.x, Z.j0 - Z.o * Math.min(6, Math.abs(Z.j0 - Z.row)), p.d]]
          : // past the open bars in front of them
            e.d < p.d - 0.5
            ? [[e.x, Z.row, e.d]]
            : [];
    return [...come, [e.x, p.y, p.d], [e.cx, p.y, p.d], ...cut];
  });
  const span = e => [Math.min(e.x, e.cx), Math.max(e.x, e.cx)],
    ties = [],
    xs = run.flatMap(span);
  if (run.length > 1) {
    const a = Math.min(...xs) + 9,
      b = Math.max(...xs) - 9,
      k = Math.max(1, Math.round((b - a) / 42));
    for (let i = 0; i <= k; i++) {
      const x = a + ((b - a) * i) / k,
        q = run.filter(e => span(e)[0] < x - 3 && span(e)[1] > x + 3).map(e => at.get(e));
      // the wires that lie apart in the depth have ties of their own
      q.sort((u, v) => u.d - v.d);
      const parts = [];
      for (const p of q) {
        const g = parts[parts.length - 1];
        if (g && p.d - g[g.length - 1].d < 9) g.push(p);
        else parts.push([p]);
      }
      for (const g of parts) {
        if (g.length < 2) continue;
        const ys = g.map(p => p.y);
        ties.push({
          x,
          y0: Math.min(...ys) - 2.1,
          y1: Math.max(...ys) + 2.1,
          d0: g[0].d - 2.1,
          d1: g[g.length - 1].d + 2.1
        });
      }
    }
  }
  const box = run.map(e => [...span(e), at.get(e).y - LANE / 2 - 0.1, at.get(e).y + LANE / 2 + 0.1]);
  return { pts, ties, box, n: run.length };
}
