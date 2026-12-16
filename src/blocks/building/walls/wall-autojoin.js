/**
 * blocks/building/walls/wall-autojoin.js
 *
 * Walls join (L mitre / butt, T, X) only where their axis ends meet exactly. Drawn in one go the chain shares its
 * points, but a wall drawn on its own usually starts at a face corner of another wall, a few millimetres short of
 * it, or on its face — the axes miss each other and the corner stayed open or overlapped. Here the free ends of a
 * wall are brought onto the axes of the walls they touch: near another wall's end both ends move to the crossing
 * of the axes (a corner); against the side of a wall the end goes to its axis (a T, trimmed at the face by the
 * joint code). Used by the wall command and by «Состыковать стены» for walls drawn earlier.
 */
import { S, uiHooks } from '../../../core/document.js';
import { P, dist, dot, mul, sub } from '../../../core/geom.js';
import { changed, pushUndo } from '../../../core/history.js';
import { defineTools } from '../../commands/index.js';
import { log } from '../../uikit/index.js';
import { floorsFollowWalls } from '../slabs/floors.js';
import { wallFitAll } from '../slabs/wall-cap.js';

const AJ_EPS = 2;
/** Crossing of the axis lines of two walls (null for parallel ones). */
function axisCross(w, o) {
  const u = sub(w.b, w.a),
    v = sub(o.b, o.a);
  const den = u.x * v.y - u.y * v.x;
  const lu = Math.hypot(u.x, u.y),
    lv = Math.hypot(v.x, v.y);
  if (lu < 1 || lv < 1 || Math.abs(den) / (lu * lv) < 0.17) return null; // closer than ~10° — not a corner
  const t = ((o.a.x - w.a.x) * v.y - (o.a.y - w.a.y) * v.x) / den;
  return P(w.a.x + u.x * t, w.a.y + u.y * t);
}
/**
 * Moves the end `k` ('a' | 'b') of wall w onto the wall it touches. skip — ids not to join with (the rest of the
 * chain being drawn). Returns a description of what was done, or null.
 */
export function autoJoinEnd(w, k, skip) {
  const p = w[k],
    q0 = k === 'a' ? w.b : w.a;
  const Lw = dist(w.a, w.b);
  if (Lw < 10) return null;
  const others = S.ents.filter(o => o.type === 'wall' && o !== w && !(skip && skip.has(o.id)) && dist(o.a, o.b) > 10);
  // already on another axis end or inside another wall's band: the joint code handles it
  for (const o of others) if (dist(o.a, p) <= AJ_EPS || dist(o.b, p) <= AJ_EPS) return null;
  let best = null;
  for (const o of others) {
    const x = axisCross(w, o);
    if (!x) continue;
    // the crossing must lie on the line of w beyond / near its far end, not behind it
    const ux = sub(p, q0);
    if (dot(sub(x, q0), ux) <= 0) continue;
    const reach = (w.th + o.th) / 2 + 60;
    const dW = dist(x, p);
    if (dW > reach) continue;
    // a corner: x near an end of o
    for (const ek of ['a', 'b']) {
      const dO = dist(x, o[ek]);
      const of = ek === 'a' ? o.b : o.a;
      if (dO <= reach && dot(sub(x, of), sub(o[ek], of)) > 0) {
        const sc = dW + dO;
        if (!best || sc < best.sc) best = { kind: 'L', o, ek, x, sc };
      }
    }
    // a T: x on o's axis between its ends (the end of w against o's side)
    const Lo = dist(o.a, o.b);
    const t = dot(sub(x, o.a), mul(sub(o.b, o.a), 1 / Lo));
    if (t > o.th / 2 && t < Lo - o.th / 2) {
      const sc = dW + 1000; // corners first
      if (!best || sc < best.sc) best = { kind: 'T', o, x, sc };
    }
  }
  if (!best) return null;
  const x = P(Math.round(best.x.x * 10) / 10, Math.round(best.x.y * 10) / 10);
  w[k] = x;
  if (best.kind === 'L') {
    const oe = best.o[best.ek];
    // move the other wall's end only when nothing else is joined there
    const shared = others.some(z => z !== best.o && (dist(z.a, oe) <= AJ_EPS || dist(z.b, oe) <= AJ_EPS));
    if (!shared) best.o[best.ek] = x;
  }
  return best.kind;
}
/** Free ends of the given walls (or all walls) joined to their neighbours; returns the count. */
function autoJoinWalls(ws) {
  let n = 0;
  for (const w of ws)
    for (const k of ['a', 'b']) {
      const r = autoJoinEnd(w, k);
      if (r) n++;
    }
  return n;
}
/**
 * After every edit: free ends of the walls of the level that stop at another wall (drawn separately, moved by a
 * grip, imported) are joined. Ends already on an axis end and ends far from walls are left as they are.
 */
function autoJoinAfterEdit() {
  const ws = S.ents.filter(e => e.type === 'wall');
  if (ws.length < 2 || ws.length > 1500) return;
  for (const w of ws)
    for (const k of ['a', 'b']) {
      // quick reject: no other wall within reach of this end
      const p = w[k];
      let near = false;
      for (const o of ws) {
        if (o === w) continue;
        const r = (w.th + o.th) / 2 + 80;
        if (
          p.x >= Math.min(o.a.x, o.b.x) - r &&
          p.x <= Math.max(o.a.x, o.b.x) + r &&
          p.y >= Math.min(o.a.y, o.b.y) - r &&
          p.y <= Math.max(o.a.y, o.b.y) + r
        ) {
          near = true;
          break;
        }
      }
      if (near) autoJoinEnd(w, k);
    }
}
// after every edit: the ends are joined, then the heights of the walls are put in force (the level, the slab over a wall: slabs/wall-cap.js)
uiHooks.afterEdit = () => {
  autoJoinAfterEdit();
  wallFitAll();
  // the floors made from a room follow the walls (a wall drawn, moved or deleted): once per finished action, in its undo step
  floorsFollowWalls();
};
/** Command «Состыковать стены»: the selected walls, or all walls of the level. */
export function joinWallsCmd() {
  const sel = S.ents.filter(e => S.sel.has(e.id) && e.type === 'wall');
  const ws = sel.length ? sel : S.ents.filter(e => e.type === 'wall');
  if (!ws.length) return log('Нет стен', true);
  pushUndo();
  const n = autoJoinWalls(ws);
  changed();
  log(n ? `Состыковано концов стен: ${n} — углы и примыкания пересчитаны` : 'Все концы стен уже состыкованы');
}
defineTools({
  joinwalls: {
    command: {
      t: 'СОСТЫКОВАТЬ',
      m: () => {
        joinWallsCmd();
        return null;
      },
      a: ['joinwalls', 'состыковать', 'стыковка', 'соединить стены']
    }
  }
});
