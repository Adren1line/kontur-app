/**
 * blocks/drafting/vertex-edit
 *
 * Editing the vertices of anything drawn through points (polylines, splines, pipes, wires, ducts, tracks, slabs,
 * ceilings, roofs, railings…), as with the multifunctional grips in CAD:
 * - a vertex grip under the cursor: Delete removes the vertex — the line goes on straight from the previous vertex
 *   to the next one; right click — a menu: move / remove / add a vertex;
 * - an edge grip (the middle of a segment): add a vertex there.
 * The number of points does not drop below 2 (3 for closed outlines).
 * An outline with arc segments (the bulges `e.b` of a polyline, of a slab opening of a free shape — the hook
 * `XT.<type>.arcEdges`): the bulges stay in step with the points (a vertex added on an arc splits it into two arcs, a
 * removed vertex leaves a straight segment), and an edge is bent into an arc or straightened from the menu of its grip.
 */
import { S } from '../../core/document.js';
import { P, cross, dist, dot, mid, sub } from '../../core/geom.js';
import { tx } from '../../core/history.js';
import { XT } from '../../core/xt.js';
import { log } from '../uikit/index.js';
import { arcMid, bulgeArc } from './polyline.js';

/** Types whose points form a closed outline. */
const CLOSED_T = new Set([
  'slab',
  'ceil',
  'floor',
  'room',
  'hatch',
  'roof',
  'gbody',
  'zone',
  'flcov',
  'tiles',
  'sopen',
  'shole'
]);
export const isClosedPts = e => !!e.closed || CLOSED_T.has(e.type);
const isClosed = isClosedPts;
/** Arrays kept in step with e.pts (one value per point). */
const PARALLEL = ['bulge', 'bulges', 'arcs', 'zs', 'ws', 'tags'];

/** The largest bulge a dragged arc gets (tan of a quarter of its angle: 1 — a half circle, 4 — about 304°). */
const BULGE_MAX = 4;
/** True when the outline of the element keeps arc segments as bulges in `e.b` (the hook `XT.<type>.arcEdges`). */
export function hasArcEdges(e) {
  const X = e && XT[e.type];
  return !!(X && X.arcEdges && Array.isArray(e.pts) && X.arcEdges(e));
}
/** The bulges of an outline as numbers, one per point (missing ones are 0); a copy. */
function bulgesOf(e) {
  const n = e.pts.length,
    B = [];
  for (let i = 0; i < n; i++) B.push((Array.isArray(e.b) && +e.b[i]) || 0);
  return B;
}
/** True when the segment i → i+1 of an outline with arc segments is an arc. */
export function edgeIsArc(e, i) {
  return hasArcEdges(e) && Array.isArray(e.b) && Math.abs(+e.b[i] || 0) > 1e-9;
}
/**
 * Bulge of the arc from a to b that passes through the point p (the sign as in a polyline: positive — counter-clockwise from a to b);
 * 0 when p lies on the chord, limited by BULGE_MAX.
 * @param {{x:number,y:number}} a start of the segment
 * @param {{x:number,y:number}} b end of the segment
 * @param {{x:number,y:number}} p point on the arc
 * @returns {number}
 */
function bulgeThrough(a, b, p) {
  const va = sub(a, p),
    vb = sub(b, p),
    la = Math.hypot(va.x, va.y),
    lb = Math.hypot(vb.x, vb.y),
    ch = dist(a, b);
  if (la < 1e-6 || lb < 1e-6 || ch < 1e-6) return 0;
  const side = cross(sub(b, a), sub(p, a));
  // closer than 1/400 of the chord to its line: a straight segment
  if (Math.abs(side) / ch < ch / 400) return 0;
  const phi = Math.acos(Math.max(-1, Math.min(1, dot(va, vb) / (la * lb))));
  return Math.min(BULGE_MAX, Math.tan((Math.PI - phi) / 2)) * (side < 0 ? 1 : -1);
}
/**
 * A grip that bends the segment i → i+1 of an outline with arc segments: the point the grip is put to lies on the arc
 * (on the chord — a straight segment again). For `mkGrip`: { p, edge, seg, prompt, apply(orig, p) → changed copy }.
 * @param {object} e element with `pts` and the hook `arcEdges`
 * @param {number} i index of the first point of the segment
 * @returns {{p:{x:number,y:number}, edge:boolean, seg:number, prompt:string, apply:function(object,{x:number,y:number}):object}|null}
 */
export function arcEdgeGrip(e, i) {
  if (!hasArcEdges(e)) return null;
  const n = e.pts.length,
    j = (i + 1) % n,
    a = e.pts[i],
    b = e.pts[j];
  if (!a || !b || dist(a, b) < 1e-6) return null;
  const bu = (Array.isArray(e.b) && +e.b[i]) || 0;
  return {
    p: Math.abs(bu) > 1e-9 ? arcMid(bulgeArc(a, b, bu)) : mid(a, b),
    edge: true,
    seg: i,
    prompt: '** ДУГА ** Точка на дуге (на линии отрезка — прямой отрезок):',
    apply: (o, p) => {
      const nn = JSON.parse(JSON.stringify(o));
      const B = bulgesOf(nn);
      B[i] = bulgeThrough(nn.pts[i], nn.pts[j], p);
      nn.b = B;
      return nn;
    }
  };
}
/** Makes the arc segment i → i+1 of an outline straight again. */
export function straightenEdge(e, i) {
  if (!edgeIsArc(e, i)) return false;
  tx('straightenEdge', t => {
    const B = bulgesOf(e);
    B[i] = 0;
    e.b = B;
    t.touch(e);
  });
  log('Дуга выпрямлена — отрезок идёт напрямую между вершинами');
  return true;
}
/** The vertex a grip stands on: {e, i} or null. */
export function gripVertex(it) {
  if (!it || !it.e || !Array.isArray(it.e.pts) || it.g.edge) return null;
  const e = it.e;
  let i = e.pts.indexOf(it.g.p);
  if (i < 0) i = e.pts.findIndex(q => q && dist(q, it.g.p) < 1e-6);
  return i < 0 ? null : { e, i };
}
/** The segment an edge grip stands on (its middle): {e, i} — between points i and i+1 — or null. */
export function gripEdge(it) {
  if (!it || !it.e || !Array.isArray(it.e.pts)) return null;
  if (it.g && it.g.seg != null) return { e: it.e, i: it.g.seg };
  const e = it.e,
    n = e.pts.length,
    m = isClosed(e) ? n : n - 1;
  for (let i = 0; i < m; i++) if (dist(mid(e.pts[i], e.pts[(i + 1) % n]), it.g.p) < 1e-3) return { e, i };
  return null;
}
function minPts(e) {
  return isClosed(e) ? 3 : 2;
}
export function canRemoveVertex(e) {
  return Array.isArray(e.pts) && e.pts.length > minPts(e);
}
/** Removes vertex i: the neighbours are joined directly. */
export function removeVertex(e, i) {
  if (!canRemoveVertex(e)) {
    log(`Нельзя: у объекта останется меньше ${minPts(e)} точек`, true);
    return false;
  }
  tx('removeVertex', t => {
    const n = e.pts.length;
    // arc segments: the segment that joins the neighbours is straight
    const B = hasArcEdges(e) && Array.isArray(e.b) ? bulgesOf(e) : null;
    e.pts.splice(i, 1);
    for (const k of PARALLEL) if (Array.isArray(e[k]) && e[k].length === n) e[k].splice(i, 1);
    if (B) {
      B.splice(i, 1);
      if (i > 0) B[i - 1] = 0;
      else if (isClosed(e)) B[B.length - 1] = 0;
      e.b = B;
    }
    // a route recalculates from its new points
    if (e.rt) delete e.rt;
    t.touch(e);
  });
  log('Вершина удалена — линия идёт напрямую через соседние точки');
  return true;
}
/** Adds a vertex in the middle of the segment i → i+1 (or at the point p on it); on an arc segment — in the middle of the arc, which becomes two arcs of the same circle. */
export function addVertex(e, i, p) {
  const n = e.pts.length;
  const a = e.pts[i],
    b = e.pts[(i + 1) % n];
  if (!a || !b) return false;
  tx('addVertex', t => {
    const B = hasArcEdges(e) && Array.isArray(e.b) ? bulgesOf(e) : null,
      bu = B ? B[i] : 0,
      arc = Math.abs(bu) > 1e-9;
    const q = arc ? arcMid(bulgeArc(a, b, bu)) : p ? P(p.x, p.y) : mid(a, b);
    if (a.z != null && b.z != null && a.z === b.z) q.z = a.z;
    e.pts.splice(i + 1, 0, q);
    if (B) {
      // half of the arc: a quarter of its angle is halved
      const h = arc ? Math.tan(Math.atan(bu) / 2) : 0;
      B.splice(i, 1, h, h);
      e.b = B;
    }
    for (const k of PARALLEL)
      if (Array.isArray(e[k]) && e[k].length === n) e[k].splice(i + 1, 0, typeof e[k][i] === 'number' ? 0 : e[k][i]);
    if (e.rt) delete e.rt;
    t.touch(e);
  });
  log('Вершина добавлена в середине отрезка — тяните её ручку');
  return true;
}
/** Delete over a grip: true when a vertex was handled (the object itself is not erased). */
export function deleteHoveredVertex(it) {
  const v = gripVertex(it);
  if (!v) return false;
  if (!S.ents.includes(v.e)) return false;
  removeVertex(v.e, v.i);
  return true;
}
