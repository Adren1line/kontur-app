/**
 * blocks/electrical/dev-host
 *
 * Wall-mounted devices (sockets, switches, panels, data outlets…) stay on the face of their wall.
 * The place on the wall is kept as the distance from the wall start (e.ht) and the side (e.hs, ±1);
 * after any change the device is put back on the current face — the wall moved, got thicker or thinner,
 * changed its type. A device the user moved is re-attached to the nearest wall face at its new place.
 * A wall device with no wall within reach is reported in the issues list.
 */
import { S, uiHooks, visible } from '../../core/document.js';
import { add, ang, clamp, dist, dot, mul, segPt, sub } from '../../core/geom.js';
import { arcLocal, arcOf, arcPt, byId, wallInfo } from '../building/index.js';
import { DEVK } from '../routing/index.js';

/** How far (mm from the wall face) a wall device still snaps to a wall when it is placed. */
const HOST_REACH = 600;
/** The same for a device the user moved: it takes the wall only if the new place is this close to it. */
const MOVE_REACH = 300;
const isWallDev = d => d.type === 'dev' && !!DEVK[d.kind] && DEVK[d.kind].mount === 'wall' && !d.free;

/** The nearest visible wall to point p, with the place on it: { w, t, side } or null. */
export function nearestWallFace(p, reach = HOST_REACH, arcs = false, prefer = null) {
  let best = null,
    bd = Infinity;
  for (const w of S.ents) {
    // nothing is mounted on a curved wall (sockets, fixtures, appliances stay free-standing there);
    // finishing along it (mouldings) asks with arcs = true
    const A = w.type === 'wall' && w.arc && Math.abs(w.arc) >= 1 ? arcOf(w) : null;
    if (w.type !== 'wall' || !visible(w) || (A && !arcs)) continue;
    const q = A ? arcPt(A, Math.max(0, Math.min(A.L, arcLocal(A, p)[0])), 0) : segPt(w.a, w.b, p);
    const d = Math.max(0, dist(q, p) - w.th / 2);
    // prefer — the wall the device already hangs on wins a tie (a copied wall lying on the same line)
    if (d < reach && (d < bd || (w === prefer && d <= bd + 0.5))) {
      bd = Math.min(bd, d);
      best = w;
    }
  }
  if (!best) return null;
  const wi = wallInfo(best);
  if (wi.arc) {
    const [x, y] = arcLocal(wi.arc, p);
    return { w: best, t: Math.max(0, Math.min(wi.L, x)), side: y >= 0 ? 1 : -1 };
  }
  return {
    w: best,
    t: clamp(dot(sub(p, best.a), wi.u), 0, wi.L),
    side: dot(sub(p, best.a), wi.n) >= 0 ? 1 : -1
  };
}
/** Point on the wall face and the rotation of a device that faces out of it. */
function facePlace(w, t, side) {
  const wi = wallInfo(w);
  const tt = clamp(t, 0, wi.L);
  const p = add(add(w.a, mul(wi.u, tt)), mul(wi.n, (side * w.th) / 2));
  return { p, rot: ang(mul(wi.n, side)) + Math.PI / 2 };
}
/**
 * The host wall of a device was flipped (its ends swapped, building flipWall): the place along the wall is counted
 * from the other end, the side changes sign, the remembered ends are the new ones (so rehostDevices does not take the
 * swap for a trimmed start).
 * @param {object} d the device
 * @param {object} w the wall (its ends already swapped)
 * @param {number} L the length of the wall
 */
export function devHostFlip(d, w, L) {
  if (d.ht != null) d.ht = Math.round((L - d.ht) * 10) / 10;
  if (d.hs) d.hs = -d.hs;
  if (w.a && w.b) {
    d._ha = { x: w.a.x, y: w.a.y };
    d._hb = { x: w.b.x, y: w.b.y };
  }
}
/** Puts every wall device back on its wall face. Returns the number of moved devices. */
function rehostDevices() {
  let n = 0;
  for (const d of S.ents) {
    if (!isWallDev(d) || !d.p) continue;
    let w = d.host != null ? byId(d.host) : null;
    if (w && w.type !== 'wall') continue; // columns and other hosts: as placed
    const moved = !d._hp || Math.abs(d._hp.x - d.p.x) > 0.5 || Math.abs(d._hp.y - d.p.y) > 0.5;
    if (moved || !w || d.ht == null || !d.hs) {
      // first time, or the user moved the device: attach to the nearest wall at its place
      // a moved device (it was placed before) takes the wall only within MOVE_REACH, else it stays where it was put
      const f = nearestWallFace(d.p, d._hp ? MOVE_REACH : HOST_REACH, false, w);
      if (!f) {
        // not on a wall any more: the old host must not stay (it would hide the device from the check)
        d.host = null;
        d.ht = null;
        d.hs = 0;
        d._hp = { x: d.p.x, y: d.p.y };
        continue;
      }
      w = f.w;
      d.host = w.id;
      d.ht = Math.round(f.t * 10) / 10;
      d.hs = f.side;
    } else if (d._ha && d._hb && w.a && w.b && !w.arc) {
      // the wall start was trimmed or stretched along its own line (a joint recalculated, an end dragged) and the
      // wall did not simply slide: the device keeps its place in the room, its distance from the start changes
      const wi = wallInfo(w);
      const da = sub(w.a, d._ha),
        db = sub(w.b, d._hb);
      const along = dot(da, wi.u);
      if (
        Math.abs(along) > 0.05 &&
        Math.abs(dot(da, wi.n)) < 0.5 &&
        Math.abs(dot(db, wi.n)) < 0.5 &&
        Math.abs(dot(db, wi.u) - along) > 0.05
      )
        d.ht = Math.round((d.ht - along) * 10) / 10;
    }
    if (w.a && w.b) {
      d._ha = { x: w.a.x, y: w.a.y };
      d._hb = { x: w.b.x, y: w.b.y };
    }
    const F = facePlace(w, d.ht, d.hs);
    if (Math.abs(F.p.x - d.p.x) > 0.05 || Math.abs(F.p.y - d.p.y) > 0.05) n++;
    d.p = F.p;
    // the device always faces out of its wall
    const r0 = d.rot || 0;
    const dr = Math.abs(((r0 - F.rot + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    if (dr > 0.01) d.rot = F.rot;
    d._hp = { x: d.p.x, y: d.p.y };
  }
  return n;
}
uiHooks.onChanged = () => {
  try {
    rehostDevices();
  } catch (err) {
    console.error(err);
  }
};
/** The gap, mm, between a point and the surface of the nearest straight wall (Infinity when there is none). */
function wallGap(p) {
  const f = nearestWallFace(p, Infinity);
  return f ? Math.max(0, dist(segPt(f.w.a, f.w.b, p), p) - f.w.th / 2) : Infinity;
}
/** Issues: wall devices that are not on a wall: no wall at their place (the gap to the surface is told). */
export function devHostIssues(add_) {
  for (const d of S.ents) {
    if (!isWallDev(d) || !visible(d) || d.kind === 'panel') continue;
    const w = d.host != null ? byId(d.host) : null;
    if (w && !(w.a && w.b)) continue; // a column or another host: as placed
    const gap = wallGap(d.p);
    // on its own wall face the gap is 0; a hosted device with a wall off its place is as wrong as a free one
    if (w && gap <= 30) continue;
    const N = Number.isFinite(gap) ? Math.round(gap) + ' мм от поверхности стены' : 'стен нет';
    add_(
      d,
      'bad',
      `«${(DEVK[d.kind] || {}).n || 'Устройство'}» не на стене (${N}) — висит в воздухе. Перенесите к стене ближе ${MOVE_REACH} мм: встанет на её поверхность сам.`,
      d.p
    );
  }
}
