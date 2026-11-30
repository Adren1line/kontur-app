import { log } from '../uikit/messages.js';
import { S } from '../../core/document.js';
import { P, dist, mid } from '../../core/geom.js';
import { tx } from '../../core/history.js';

/**
 * blocks/drafting/vertex-edit
 *
 * Editing the vertices of anything drawn through points (polylines, splines, pipes, wires, ducts, tracks, slabs,
 * ceilings, roofs, railings…), as with the multifunctional grips in CAD:
 * - a vertex grip under the cursor: Delete removes the vertex — the line goes on straight from the previous vertex
 *   to the next one; right click — a menu: move / remove / add a vertex;
 * - an edge grip (the middle of a segment): add a vertex there.
 * The number of points does not drop below 2 (3 for closed outlines).
 */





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
  'sopen'
]);
export const isClosedPts = e => !!e.closed || CLOSED_T.has(e.type);
const isClosed = isClosedPts;
/** Arrays kept in step with e.pts (one value per point). */
const PARALLEL = ['bulge', 'bulges', 'arcs', 'zs', 'ws', 'tags'];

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
    e.pts.splice(i, 1);
    for (const k of PARALLEL) if (Array.isArray(e[k]) && e[k].length === n) e[k].splice(i, 1);
    // a route recalculates from its new points
    if (e.rt) delete e.rt;
    t.touch(e);
  });
  log('Вершина удалена — линия идёт напрямую через соседние точки');
  return true;
}
/** Adds a vertex in the middle of the segment i → i+1 (or at the point p on it). */
export function addVertex(e, i, p) {
  const n = e.pts.length;
  const a = e.pts[i],
    b = e.pts[(i + 1) % n];
  if (!a || !b) return false;
  tx('addVertex', t => {
    const q = p ? P(p.x, p.y) : mid(a, b);
    if (a.z != null && b.z != null && a.z === b.z) q.z = a.z;
    e.pts.splice(i + 1, 0, q);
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

