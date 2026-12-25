/**
 * blocks/building/slabs/ceil-spots.js
 *
 * The frame of a plasterboard ceiling and its recessed spots (owner, 2026-12-25: «если спот попал на профиль, программа может: либо сказать об этом, либо автоматически
 * откорректировать раскладку профилей, либо предложить обрамление»). The field `spf` of the ceiling: '' — the check only tells, 'grid' — the lines of the profiles are laid clear of the
 * holes, 'frame' — the profile is cut at the hole and held by lintels ПП 60/27 between the neighbouring profiles.
 * Everything is in the axes of the layout (ceilLayout): bearing profiles along y, base ones along x.
 */
import { P } from '../../../core/geom.js';

/** The ways a ceiling treats a spot on a profile: [value, name in the properties]. */
export const SPOT_WAYS = [
  ['', 'сообщить'],
  ['grid', 'сдвинуть раскладку профилей'],
  ['frame', 'сделать обрамление']
];
/** Half-width of ПП 60/27; the clearance of a moved profile to a hole (first with a place for the clamps, then the least one); the least distance of a moved line to the wall and to the next line; the step of the search, mm. */
const HALF = 30,
  FREE = [25, 6],
  EDGE = 60,
  LINE_GAP = 100,
  GRID = 5;
/** From the edge of the hole to the axis of a lintel, mm. */
const LINTEL = 40;
/** The usual lines of the profiles: half a step from the wall, then by the step. */
const usual = (x0, x1, step) => {
  const out = [];
  for (let x = x0 + step / 2; x < x1; x += step) out.push(x);
  return out;
};
/**
 * The lines laid clear of the zones when no shift of the whole grid helps: as few lines as possible, every gap ≤ the step, the least sum of the shifts from the even places.
 * @returns {number[]|null}
 */
function moveLines(x0, x1, step, free) {
  const N = Math.floor((x1 - x0) / GRID),
    far = Math.floor(step / GRID),
    near = Math.ceil(LINE_GAP / GRID),
    edge = Math.ceil(EDGE / GRID);
  const ok = Array.from({ length: N + 1 }, (_, i) => i >= edge && i <= N - edge && free(x0 + i * GRID));
  const n0 = usual(x0, x1, step).length;
  for (let n = n0; n <= n0 + 3; n++) {
    const want = k => (n === n0 ? step / 2 + k * step : ((k + 0.5) * (x1 - x0)) / n) / GRID;
    let cost = ok.map((v, i) => (v && i <= far ? Math.abs(i - want(0)) : Infinity));
    const from = [];
    for (let k = 1; k < n; k++) {
      const next = new Array(N + 1).fill(Infinity),
        f = new Int32Array(N + 1);
      for (let i = 0; i <= N; i++) {
        if (!ok[i]) continue;
        const w = Math.abs(i - want(k));
        for (let j = Math.max(0, i - far); j <= i - near; j++)
          if (cost[j] + w < next[i]) {
            next[i] = cost[j] + w;
            f[i] = j;
          }
      }
      cost = next;
      from.push(f);
    }
    let at = -1;
    for (let i = Math.max(0, N - far); i <= N; i++) if (cost[i] < (at < 0 ? Infinity : cost[at])) at = i;
    if (at < 0) continue;
    const out = [at];
    for (let k = from.length - 1; k >= 0; k--) out.unshift(from[k][out[0]]);
    return out.map(i => x0 + i * GRID);
  }
  return null;
}
const LINE_MEMO = new Map();
/**
 * The lines of the profiles of one direction clear of the holes of the spots.
 * @param {number} x0 the edge of the ceiling
 * @param {number} x1 the other edge
 * @param {number} step the largest step of the profiles
 * @param {{x: number, r: number}[]} zones the holes: the place across the lines and the radius
 * @returns {number[]} the usual lines when nothing is in their way (or no place is found): first the whole grid is shifted with its step kept, then single lines
 */
export function spotLines(x0, x1, step, zones) {
  const own = usual(x0, x1, step),
    clear = gap => x => zones.every(z => Math.abs(z.x - x) >= z.r + HALF + gap - 1e-6);
  if (!zones.length || own.every(clear(FREE[0]))) return own;
  const key = [x0, x1, step, ...zones.flatMap(z => [z.x, z.r])].map(v => Math.round(v * 10)).join();
  if (LINE_MEMO.has(key)) return LINE_MEMO.get(key);
  let res = null;
  for (const gap of FREE) {
    if (res) break;
    const free = clear(gap);
    for (let o = GRID; !res && o < step; o += GRID)
      for (const s of [o, -o]) {
        const a = x0 + ((((step / 2 + s) % step) + step) % step),
          L = [];
        for (let x = a; x < x1; x += step) L.push(x);
        if (Math.abs(s) <= step / 2 && L.length && a - x0 >= EDGE && x1 - L[L.length - 1] >= EDGE && L.every(free)) {
          res = L;
          break;
        }
      }
    res = res || moveLines(x0, x1, step, free);
  }
  res = res || own;
  if (LINE_MEMO.size > 60) LINE_MEMO.clear();
  LINE_MEMO.set(key, res);
  return res;
}
/**
 * The framing of the holes: the profiles that a hole cuts are parted there, lintels between the neighbouring profiles hold the ends. Of the two-level frame only the lower
 * profiles are framed: a base one over the hole stays and the check tells about it.
 * @param {{bear: object[][], base: object[][], hang: object[]}} r the layout; `bear`, `base`, `hang` are changed, `lint` and `lcross` (the crabs of the lintels) are added
 * @param {{x: number, y: number, r: number}[]} spots the holes
 * @param {boolean} one a one-level frame (П113)
 * @param {number} need the least distance of a hanger to a connector
 */
export function spotFrames(r, spots, one, need) {
  const T = p => P(p.y, p.x);
  /** Lines `A` along y are cut, `B` along x cross them; `back` — to the axes of the layout. */
  const cut = (A, B, back, hang) => {
    const lint = [];
    for (const q0 of spots) {
      const g = q0.edge,
        q = back
          ? { x: q0.y, y: q0.x, r: q0.r, x0: g.y0, x1: g.y1 }
          : { x: q0.x, y: q0.y, r: q0.r, x0: g.x0, x1: g.x1 };
      const s = q.r + LINTEL,
        i = A.findIndex(([a, b]) => Math.abs(a.x - q.x) < q.r + HALF + 5 && q.y > a.y - q.r && q.y < b.y + q.r);
      if (i < 0) continue;
      const [a, b] = A[i],
        ends = [];
      for (const sg of [-1, 1]) {
        let y = q.y + sg * s;
        // a crossing profile close to the lintel is the lintel
        const own = B.find(
          ([c, d]) =>
            (c.y - q.y) * sg >= q.r + HALF + 5 && (c.y - y) * sg < 2 * HALF + 5 && c.x <= a.x + 1 && d.x >= a.x - 1
        );
        if (own) y = own[0].y;
        else {
          const side = A.filter(([c, d], k) => k !== i && Math.abs(c.x - a.x) > 1 && c.y <= y + 1 && d.y >= y - 1).map(
            l => l[0].x
          );
          const x0 = Math.max(...side.filter(x => x < a.x)),
            x1 = Math.min(...side.filter(x => x > a.x));
          // at the wall the lintel is held by the edge track
          const x = [Number.isFinite(x0) ? x0 : q.x0, Number.isFinite(x1) ? x1 : q.x1];
          const same = lint.find(l => Math.abs(l[0].y - y) < 1 && l[0].x <= x[1] && l[1].x >= x[0]);
          if (same) {
            same[0] = P(Math.min(same[0].x, x[0]), y);
            same[1] = P(Math.max(same[1].x, x[1]), y);
          } else lint.push([P(x[0], y), P(x[1], y)]);
        }
        ends.push(y);
      }
      const parts = [];
      if (ends[0] - a.y > 50) parts.push([a, P(a.x, ends[0])]);
      if (b.y - ends[1] > 50) parts.push([P(a.x, ends[1]), b]);
      A.splice(i, 1, ...parts);
      // a hanger over the hole goes to the nearest whole piece
      if (hang)
        for (const h of r.hang) {
          const g = back ? T(h) : h;
          if (h.d || Math.abs(g.x - a.x) > 1 || g.y < ends[0] - need || g.y > ends[1] + need) continue;
          const y = g.y < q.y ? ends[0] - need : ends[1] + need;
          if (back) h.x = y;
          else h.y = y;
        }
    }
    return lint;
  };
  const down = cut(r.bear, r.base, false, false);
  let up = [];
  if (one) {
    const A = r.base.map(l => l.map(T)),
      B = [...r.bear].map(l => l.map(T));
    up = cut(A, B, true, true).map(l => l.map(T));
    r.base = A.map(l => l.map(T));
  }
  r.lint = [...down, ...up];
  r.lcross = [];
  const seen = (x, y) => r.lcross.some(p => Math.abs(p.x - x) < 1 && Math.abs(p.y - y) < 1);
  const put = (L, M, t) => {
    for (const [a, b] of L)
      for (const [c, d] of M) {
        const y = t ? c.y : a.y,
          x = t ? a.x : c.x;
        const inL = t ? y >= a.y - 1 && y <= b.y + 1 : x >= a.x - 1 && x <= b.x + 1,
          inM = t ? x >= c.x - 1 && x <= d.x + 1 : y >= c.y - 1 && y <= d.y + 1;
        if (inL && inM && !seen(x, y)) r.lcross.push(P(x, y));
      }
  };
  put(down, [...r.bear, ...up], false);
  put(up, one ? r.base : [], true);
}
