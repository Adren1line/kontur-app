/**
 * blocks/building/walls/wall-floor-cut.js
 *
 * What a wall cuts out of the floor: the body of the wall (with the finish) minus the openings that reach the floor
 * (doors, portals, windows without a sill). XT.wall.cut('floor') gives it to plan-cutters.js, so the floor build-up, the
 * covering, its layout and the specification never lie in a wall — whatever the outline of the zone is (drawn by hand,
 * made before the wall, made by the constructor of the floor).
 */
import { documentState } from '../../../core/document.js';
import { triPolyXY } from '../../../core/geom.js';
import { wallInfo, wallPieces } from '../index.js';

/** A wall that starts higher than this over the floor (mm) hangs over it (a lintel wall over a door): it does not stand on the floor. */
export const WALL_FLOOR_REACH = 100;
/** The cutter is drawn in by this much (mm): a floor that ends exactly at the face of the wall is not cut. */
const WFC_EPS = 1.5;
/** True when the wall starts so high over the floor that it hangs over it (a lintel wall over a door). */
export const wallFloorReach = w => (+w.z || 0) > WALL_FLOOR_REACH;
const wfcMemo = new WeakMap();

/** Convex polygon [[x,y]] (any winding) moved in by d: the intersection of its half-planes shifted; null when nothing is left. */
function wfcInset(q0, d) {
  // repeated and collinear vertices make parallel neighbours: drop them
  let q = q0.filter((p, i) => Math.hypot(p[0] - q0[(i + 1) % q0.length][0], p[1] - q0[(i + 1) % q0.length][1]) > 1e-6);
  q = q.filter((p, i) => {
    const a = q[(i + q.length - 1) % q.length],
      b = q[(i + 1) % q.length];
    return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-6;
  });
  if (q.length < 3) return null;
  let A = 0;
  for (let i = 0; i < q.length; i++) A += q[i][0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * q[i][1];
  const s = A >= 0 ? 1 : -1;
  const L = q.map((a, i) => {
    const b = q[(i + 1) % q.length];
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      n = Math.hypot(dx, dy) || 1;
    // the inner normal of a CCW edge is the left one
    return { x: a[0] - (s * dy * d) / n, y: a[1] + (s * dx * d) / n, dx, dy };
  });
  const out = [];
  for (let i = 0; i < L.length; i++) {
    const a = L[(i + L.length - 1) % L.length],
      b = L[i];
    const den = a.dx * b.dy - a.dy * b.dx;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / den;
    out.push([a.x + a.dx * t, a.y + a.dy * t]);
  }
  return out;
}
/** Convex polygon [[x,y]] clipped to a ≤ x ≤ b. */
function wfcStrip(poly, a, b) {
  let cur = poly;
  for (const [lo, v] of [
    [true, a],
    [false, b]
  ]) {
    const out = [];
    const side = p => (lo ? p[0] - v : v - p[0]);
    for (let i = 0; i < cur.length; i++) {
      const p = cur[i],
        q = cur[(i + 1) % cur.length];
      const sp = side(p),
        sq = side(q);
      if (sp >= 0) out.push(p);
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    cur = out;
    if (cur.length < 3) return [];
  }
  return cur;
}
/** True when the polygon [[x,y]] is convex. */
function wfcIsConvex(q) {
  let s = 0;
  for (let i = 0; i < q.length; i++) {
    const a = q[i],
      b = q[(i + 1) % q.length],
      c = q[(i + 2) % q.length];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) < 1e-9) continue;
    if (s && cr * s < 0) return false;
    s = cr > 0 ? 1 : -1;
  }
  return true;
}
/** Convex pieces [[x,y]] of a simple polygon [[x,y]] (itself when it is convex, else triangles). */
function wfcConvexParts(q) {
  if (wfcIsConvex(q)) return [q];
  return triPolyXY(q).map(t => t.map(i => q[i]));
}
/**
 * The footprints of a body that stands on the floor (a box of drywall, a solid) as cutters of the floor: convex pieces drawn in by 1.5 mm.
 * @param {{x:number,y:number}[][]} polys plan outlines (any winding, convex or not)
 * @returns {{x:number,y:number}[][]|null}
 */
export function floorBodyCut(polys) {
  const out = [];
  for (const pl of polys)
    for (const q of wfcConvexParts(pl.map(p => [p.x, p.y]))) {
      const r = wfcInset(q, WFC_EPS);
      if (r && r.length >= 3) out.push(r.map(([x, y]) => ({ x, y })));
    }
  return out.length ? out : null;
}
/**
 * The body of a wall on the floor as convex pieces of the plan (the hook `cut` of XT.wall, only for 'floor'): the outline of
 * the wall with its joints minus the openings down to the floor, drawn in by 1.5 mm; null for a wall that does not touch the floor.
 * @param {object} w wall
 * @param {'floor'|'ceil'|'cover'} where
 * @returns {{x:number,y:number}[][]|null}
 */
export function wallFloorCut(w, where) {
  if (where !== 'floor' || w.id == null || w.id < 0) return null;
  const z0 = +w.z || 0,
    H = +w.h > 0 ? +w.h : 1;
  if (z0 > WALL_FLOOR_REACH || z0 + H <= 0) return null;
  const m = wfcMemo.get(w);
  if (m && m.v === documentState.docVer) return m.out;
  const wi = wallInfo(w);
  let parts = [];
  if (wi.arc) parts = wfcConvexParts(wi.poly.map(p => [p.x, p.y]));
  else {
    // the openings are cut out of the body along the wall (a window with a sill leaves the body under it)
    for (const pc of wallPieces(wi, H)) {
      if (pc.z0 > 0 || pc.z1 <= 0 || pc.x1 - pc.x0 < 1) continue;
      for (const q of wfcConvexParts(wfcStrip(wi.lp, pc.x0, pc.x1))) {
        if (q.length < 3) continue;
        parts.push(q.map(([x, y]) => [w.a.x + wi.u.x * x + wi.n.x * y, w.a.y + wi.u.y * x + wi.n.y * y]));
      }
    }
  }
  const out = [];
  for (const q of parts) {
    const r = wfcInset(q, WFC_EPS);
    if (r && r.length >= 3) out.push(r.map(([x, y]) => ({ x, y })));
  }
  const res = out.length ? out : null;
  wfcMemo.set(w, { v: documentState.docVer, out: res });
  return res;
}
