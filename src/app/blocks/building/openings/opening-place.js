import { opInfo, wallInfo } from '../walls/walls.js';
import { S, pickable } from '../../../core/document.js';
import { add, clamp, dist, dot, mul, segPt, sub } from '../../../core/geom.js';

/**
 * blocks/building/openings/opening-place.js
 *
 * Placing a door, a window or an opening on a wall: the wall under a point, a free place beside the neighbours, and the
 * re-hosting of an opening that is moved or copied without its wall (it finds the wall under its new place).
 * An opening is { host (wall id), t (centre along the wall), w, sill, h }; two openings overlap when their stretches
 * of the wall and their heights overlap. Used by the commands «Дверь», «Окно», «Витраж», «Проём», by move / copy /
 * rotate / mirror / array and by the checks.
 */




/** Element types that cut a hole in a wall by their own place along it. */
const OPENING_TYPES = ['door', 'window', 'opening'];
/** The message of an opening that has no wall (or no free place) at the point it was moved or copied to. */
export const OPENING_OFF_MSG = 'проём не на стене — пропущен';
/** The message of an opening whose place on the wall is taken by another opening (or by another one of the same group). */
export const OPENING_BUSY_MSG = 'место занято другим проёмом — пропущен';
/** True for a door, a window or an opening (a hole in a wall). */
export const isWallOpening = e => !!e && OPENING_TYPES.includes(e.type);
/** Height stretch of an opening above the floor: [sill, sill + h]. */
const zSpan = o => [+o.sill || 0, (+o.sill || 0) + (+o.h || 0)];
/** Other openings of the same wall, except the ones whose ids are in `except` (an id, a Set of ids or null). */
function neighbours(host, except) {
  const ex = except == null ? null : except instanceof Set ? except : new Set([except]);
  return S.ents.filter(e => isWallOpening(e) && e.host === host && !(ex && ex.has(e.id)));
}
/** True when two openings of one wall overlap: their stretches along the wall and their heights both overlap by more than 0.5 mm. */
export function openingsOverlap(a, b) {
  const z = zSpan(a),
    zq = zSpan(b);
  if (z[1] <= zq[0] + 0.5 || zq[1] <= z[0] + 0.5) return false;
  return Math.abs(b.t - a.t) < (b.w + a.w) / 2 - 0.5;
}
/** True when the opening o (host, t, w, sill, h) overlaps another opening of its wall (the ones in `except` do not count). */
function openingBusy(o, except) {
  return neighbours(o.host, except).some(q => openingsOverlap(o, q));
}
/** The free place for an opening o on the wall `host` nearest to the wished centre t; null when it does not fit anywhere. */
export function openingSlot(host, t, o, except) {
  const wi = wallInfo(host);
  const lo = o.w / 2,
    hi = wi.L - o.w / 2;
  if (hi < lo - 0.5) return null;
  const at = c => ({ host: host.id, t: c, w: o.w, sill: o.sill, h: o.h });
  const t0 = clamp(t, lo, Math.max(lo, hi));
  const cand = [t0, lo, hi];
  for (const q of neighbours(host.id, except)) cand.push(q.t - (q.w + o.w) / 2, q.t + (q.w + o.w) / 2);
  let best = null;
  for (const c of cand) {
    if (c < lo - 0.5 || c > hi + 0.5) continue;
    const cc = clamp(c, lo, Math.max(lo, hi));
    if (openingBusy(at(cc), except)) continue;
    if (best == null || Math.abs(cc - t0) < Math.abs(best - t0)) best = cc;
  }
  return best;
}
/** The straight wall nearest to the point p whose axis is no farther than its thickness + 100 mm (null — none). */
function wallUnder(p, extra = 100) {
  let best = null,
    bd = Infinity;
  for (const w of S.ents) {
    if (w.type !== 'wall' || !pickable(w) || (w.arc && Math.abs(w.arc) >= 1)) continue;
    const d = dist(segPt(w.a, w.b, p), p);
    if (d <= w.th + extra && d < bd) {
      bd = d;
      best = w;
    }
  }
  return best;
}
/**
 * The map hook of a door, a window and an opening: puts the copy `n` of `e` on the wall under the new centre f(centre).
 * Sets host, t, flip (the side the door opens to) and hand; when there is no wall (or it is shorter than the opening)
 * marks n as off (a hidden property `_off`, see openingOff) and leaves it as it was.
 */
export function openingRehost(n, e, f) {
  const I = opInfo(e);
  if (!I) return;
  const c1 = f(I.c);
  const w1 = wallUnder(c1);
  const off = () => Object.defineProperty(n, '_off', { value: true, enumerable: false, configurable: true });
  if (!w1) return off();
  const wi = wallInfo(w1);
  if (wi.L < e.w - 0.5) return off();
  n.host = w1.id;
  n.t = clamp(dot(sub(c1, w1.a), wi.u), e.w / 2, wi.L - e.w / 2);
  if (e.flip === undefined && e.hand === undefined) return;
  // the frame of the opening (along the wall, the side it opens to) is carried by the same map
  const s0 = e.flip ? -1 : 1;
  const dv = sub(f(add(I.c, mul(I.wi.n, 100 * s0))), c1);
  const du = sub(f(add(I.c, mul(I.wi.u, 100))), c1);
  if (e.flip !== undefined) n.flip = dot(dv, wi.n) < 0;
  if (dot(du, wi.u) < 0) n.hand = !e.hand;
}
/** True when the copy n made by mapEnt cannot stand: it has no wall, or its place is taken (the openings in `except` are leaving). */
export function openingOff(n, except) {
  if (!isWallOpening(n)) return false;
  return !!n._off || openingBusy(n, except);
}
/**
 * The openings of a group (pairs [original, copy made by map]) that cannot stand, judged by the final places of the whole group: first every target is
 * found (no wall — OPENING_OFF_MSG), then the targets are checked against the openings that stay (the originals of the dropped ones stay too) and
 * against each other; a dropped one frees nothing it did not hold. `leaving` (a Set of ids or null for a copy) says that the originals go away.
 * Returns the messages aligned with the pairs ('' — stands).
 */
export function openingOffGroup(pairs, leaving) {
  const msgs = pairs.map(([, n]) => (n._off ? OPENING_OFF_MSG : ''));
  const live = () => pairs.map((_, i) => i).filter(i => !msgs[i]);
  for (;;) {
    const al = live();
    const gone = leaving ? new Set(al.map(i => pairs[i][0].id)) : null;
    let drop = al.find(i => openingBusy(pairs[i][1], gone));
    for (let x = 0; drop === undefined && x < al.length; x++)
      for (let y = x + 1; drop === undefined && y < al.length; y++) {
        const a = pairs[al[x]][1],
          b = pairs[al[y]][1];
        if (a.host === b.host && openingsOverlap(a, b)) drop = al[y];
      }
    if (drop === undefined) return msgs;
    msgs[drop] = OPENING_BUSY_MSG;
  }
}

