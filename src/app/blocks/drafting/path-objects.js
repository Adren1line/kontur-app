import { plineSegs } from './polyline.js';
import { S } from '../../core/document.js';
import { P, dist } from '../../core/geom.js';
import { entsSplice, selDel } from '../../core/model-api.js';

/**
 * blocks/drafting/path-objects
 *
 * The drafting tools on objects drawn through points (wires, pipes, ducts, profiles, railings, tracks, AC lines,
 * underfloor heating loops): trim, extend, break, fillet / chamfer of a corner, lengthen, offset, explode, join.
 * - For a command the object is a polyline stand-in (pathProxy) that keeps a link to it; what the command makes
 *   (lines, polylines, arcs) is turned back into objects of the same kind with all their properties (pathFrom):
 *   a wire stays a wire with its cable and group, a pipe — a pipe with its system, diameter, heights.
 * - Arcs (fillets) become short straight pieces (no arcs in these objects).
 * - A cut end loses its connection (a wire end leaves its device, a pipe end its outlet); an offset copy is not
 *   connected at all.
 * Whole objects (walls, devices, fixtures, furniture) are not cut or extended: only moved, copied, arrayed, mirrored.
 */





export const PATH_T = new Set(['wire', 'pipe', 'duct', 'trim', 'rail', 'track', 'acl', 'ufh']);
export const isPathObj = e =>
  !!e && !e._src && PATH_T.has(e.type) && Array.isArray(e.pts) && e.pts.length >= 2 && !e.closed;
/** A polyline stand-in of a path object for the drafting commands. */
export function pathProxy(e) {
  return { type: 'pline', pts: e.pts.map(p => P(p.x, p.y)), closed: false, layer: e.layer, _src: e };
}
/** Points of a command result (line / polyline with arcs / arc). */
function ptsOf(r) {
  if (r.type === 'line') return [r.a, r.b];
  if (r.type === 'pline') {
    if (!r.b || !r.b.some(x => Math.abs(x || 0) > 1e-9)) return r.pts;
    const out = [r.pts[0]];
    for (const sg of plineSegs(r)) {
      if (sg.t === 's') out.push(sg.b);
      else {
        // an arc of a fillet: pieces of ≤ 15°
        let d = sg.a1 - sg.a0;
        if (sg.bu < 0 && d > 0) d -= 2 * Math.PI;
        if (sg.bu > 0 && d < 0) d += 2 * Math.PI;
        const n = Math.max(2, Math.ceil(Math.abs(d) / (Math.PI / 12)));
        for (let k = 1; k <= n; k++)
          out.push(P(sg.c.x + Math.cos(sg.a0 + (d * k) / n) * sg.r, sg.c.y + Math.sin(sg.a0 + (d * k) / n) * sg.r));
      }
    }
    return out;
  }
  if (r.type === 'arc') {
    let d = r.a1 - r.a0;
    if (d <= 0) d += 2 * Math.PI;
    const n = Math.max(2, Math.ceil(d / (Math.PI / 12)));
    return Array.from({ length: n + 1 }, (_, k) =>
      P(r.c.x + Math.cos(r.a0 + (d * k) / n) * r.r, r.c.y + Math.sin(r.a0 + (d * k) / n) * r.r)
    );
  }
  return null;
}
/** A copy of the path object src along the points of a command result r. copy — not connected at all. */
export function pathFrom(src, r, copy) {
  const pts = ptsOf(r);
  if (!pts || pts.length < 2) return null;
  const n = JSON.parse(JSON.stringify(src));
  delete n.id;
  delete n.rt;
  n.pts = pts.map(q => {
    const o = P(q.x, q.y);
    // heights of the points that stayed where they were (risers, drops)
    const s = src.pts.find(p => p.z != null && dist(p, q) < 1);
    if (s) o.z = s.z;
    return o;
  });
  const a0 = src.pts[0],
    a1 = src.pts[src.pts.length - 1];
  if (copy || dist(n.pts[0], a0) > 1) {
    if ('from' in n) n.from = null;
    delete n.fromPort;
  }
  if (copy || dist(n.pts[n.pts.length - 1], a1) > 1) {
    if ('to' in n) n.to = null;
    delete n.toPort;
  }
  return n;
}
/** Writes a stand-in changed in place (fillet of a corner, lengthen) back into its object. */
export function commitProxy(e) {
  if (!e || !e._src) return;
  const n = pathFrom(e._src, e);
  if (!n) return;
  e._src.pts = n.pts;
  for (const k of ['from', 'to']) if (k in n) e._src[k] = n[k];
  if (!('fromPort' in n)) delete e._src.fromPort;
  if (!('toPort' in n)) delete e._src.toPort;
  delete e._src.rt;
}
/** Explode: a path object into its straight pieces (objects of the same kind). */
export function explodePath(e) {
  const out = [];
  for (let i = 0; i + 1 < e.pts.length; i++) {
    const n = pathFrom(e, { type: 'pline', pts: [e.pts[i], e.pts[i + 1]] });
    if (n) out.push(n);
  }
  return out;
}
/**
 * Join: path objects of one kind whose ends meet (≤ 5 mm) become one; the properties are those of the first one.
 * Returns the number of joins.
 */
export function joinPaths(es) {
  let n = 0;
  const groups = new Map();
  for (const e of es.filter(isPathObj)) {
    if (!groups.has(e.type)) groups.set(e.type, []);
    groups.get(e.type).push(e);
  }
  for (const list of groups.values()) {
    let merged = true;
    while (merged) {
      merged = false;
      for (let i = 0; i < list.length && !merged; i++)
        for (let j = 0; j < list.length && !merged; j++) {
          if (i === j) continue;
          const A = list[i],
            B = list[j];
          const a = A.pts,
            b = B.pts;
          const near = (p, q) => dist(p, q) <= 5;
          let pts = null;
          if (near(a[a.length - 1], b[0])) pts = a.concat(b.slice(1));
          else if (near(a[a.length - 1], b[b.length - 1])) pts = a.concat(b.slice(0, -1).reverse());
          else if (near(a[0], b[b.length - 1])) pts = b.concat(a.slice(1));
          else if (near(a[0], b[0])) pts = b.slice().reverse().concat(a.slice(1));
          if (!pts) continue;
          A.pts = pts.map(p => {
            const o = P(p.x, p.y);
            if (p.z != null) o.z = p.z;
            return o;
          });
          delete A.rt;
          // the far ends keep their connections
          if (near(a[0], b[b.length - 1]) || near(a[0], b[0])) {
            const fromB = near(a[0], b[0]) ? { id: B.to, port: B.toPort } : { id: B.from, port: B.fromPort };
            if ('from' in A) A.from = fromB.id ?? null;
            if (fromB.port != null) A.fromPort = fromB.port;
            else delete A.fromPort;
          } else {
            const toB = near(a[a.length - 1], b[0]) ? { id: B.to, port: B.toPort } : { id: B.from, port: B.fromPort };
            if ('to' in A) A.to = toB.id ?? null;
            if (toB.port != null) A.toPort = toB.port;
            else delete A.toPort;
          }
          entsSplice(S.ents.indexOf(B), 1);
          selDel(B.id);
          list.splice(j, 1);
          n++;
          merged = true;
        }
    }
  }
  return n;
}

