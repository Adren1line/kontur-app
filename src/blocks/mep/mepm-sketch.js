/**
 * blocks/mep/mepm-sketch
 *
 * The sketch of a route of the MEP mode as data of the project: thin lines drawn by hand in 3D that say where a pipe goes; «Собрать» (mepm-sketch-build.js) makes the
 * parts of the series by them. The sketch is kept in `S.x.mepSk[<level id>][<system id>]` = { seq, nodes: [{ id, p: [x, y, z] (the level, mm), at? }],
 * edges: [{ id, a, b }], off? (hidden), built? } — a graph: a branch stands on a node of the line it joins. An end snapped to an object remembers it:
 * at = { ent, port } — a port of a fixture, of a riser, of an assembly (the point follows the object), at = { ent, ax: 1 } — the axis of a riser (the tee is
 * chosen by «Собрать»; the height is that of the node). It is no element of the document: it has no rows in the specification, is not on the sheets and is
 * not checked for intersections; undo keeps it as all the data of the project. Here are the operations over it (no DOM, no 3D; the undo step is the caller's).
 */
import { bus } from '../../core/bus.js';
import { S } from '../../core/document.js';
import { asmW } from '../assembly/index.js';
import { byId, lvCur } from '../building/index.js';
import { mepmXPorts } from './mepm-core.js';

/** The key of the level worked on (the open one, or the one put in its place by withLevel) in the store of the sketches. */
const skLv = () => String(S.x && S.x.lv && S.x.lv.cur != null ? lvCur().id : 0);
/** The sketch of the system sysId on the open level, or null; make — an empty one is created. */
export function skOf(sysId, make) {
  const all = S.x && S.x.mepSk;
  const lv = all && all[skLv()];
  if (lv && lv[sysId]) return lv[sysId];
  if (!make) return null;
  if (!S.x.mepSk) S.x.mepSk = {};
  if (!S.x.mepSk[skLv()]) S.x.mepSk[skLv()] = {};
  return (S.x.mepSk[skLv()][sysId] = { seq: 1, nodes: [], edges: [] });
}
/** Is there anything drawn in the sketch. */
export const skHas = sk => !!sk && sk.edges.length > 0;
/** The node of the sketch by its id. */
export const skNode = (sk, id) => sk.nodes.find(n => n.id === id) || null;
/** The segment of the sketch by its id. */
export const skEdge = (sk, id) => sk.edges.find(e => e.id === id) || null;
/** The ids of the segments at the node id. */
export const skAt = (sk, id) => sk.edges.filter(e => e.a === id || e.b === id);

/**
 * The ports a sketch of the system Y may be joined to on the open level: the records of mepmXPorts with { conn, dir, sink, seat (where the end that goes into the port stops) }
 * by the key «element:port»; skip — an assembly whose ports are not given (the one the sketch has made).
 */
export function skPorts(Y, skip) {
  const m = new Map();
  if (!Y) return m;
  for (const x of mepmXPorts(null, Y)) {
    if (skip != null && x.ent === skip) continue;
    const k = Y.xport ? Y.xport(x.raw) : { conn: x.raw.conn || 'spig', dir: x.dw, sink: false };
    // a free socket of an assembly takes the flow, a free plain end gives it
    const asm = !!(x.raw.inst && x.raw.conn);
    const q = {
      ...x,
      conn: k.conn,
      dir: k.dir,
      sink: asm ? k.conn === 'sock' : !!k.sink,
      seat: x.raw.seat ? x.raw.seat.slice() : x.pw.slice()
    };
    // the series may know better where the pipe ends (an outlet of a wall that has its elbow already)
    m.set(x.ent + ':' + x.port, Y.route && Y.route.port ? Y.route.port(q) : q);
  }
  return m;
}
/** The axis of the riser element e in the level: { x, y, z0, z1 } or null. */
export function skAxis(e) {
  if (!e || e.view !== 'riser' || !e.cfg) return null;
  const w = asmW(e).pt([0, +e.cfg.y || 0, 0]);
  return { x: w[0], y: w[1], z0: +e.cfg.zb || 0, z1: +e.cfg.top || 2700 };
}
/** The place of the node n now: that of the object it is snapped to (it follows the object), else its own point. ports — skPorts. */
export function skP(n, ports) {
  // a vertex of the other medium of a pair (mepm-sketch-pair.js) is kept at its place
  if (!n.at || n.at.tw != null) return n.p;
  if (n.at.ax) {
    const a = skAxis(byId(n.at.ent));
    return a ? [a.x, a.y, n.p[2]] : n.p;
  }
  const q = ports && ports.get(n.at.ent + ':' + n.at.port);
  return q ? q.seat : n.p;
}
/** A new node of the sketch at the point p (at — what it is snapped to); returns its id. */
function skAdd(sk, p, at) {
  // one node on one port: two lines to it meet in the node
  const had = at && !at.ax ? sk.nodes.find(n => n.at && n.at.ent === at.ent && n.at.port === at.port) : null;
  if (had) return had.id;
  const n = { id: sk.seq++, p: p.map(v => Math.round(v * 10) / 10) };
  if (at) n.at = at;
  sk.nodes.push(n);
  return n.id;
}
/** A segment between the nodes a and b (one between two nodes); returns its id or null. */
function skLink(sk, a, b) {
  if (a === b || a == null || b == null) return null;
  const had = sk.edges.find(e => (e.a === a && e.b === b) || (e.a === b && e.b === a));
  if (had) return had.id;
  const id = 'e' + sk.seq++;
  sk.edges.push({ id, a, b });
  return id;
}
/** The segments of the line of the segment id between two branches (or ends): the vertices of two segments are passed. */
export function skSection(sk, id) {
  const out = [id];
  for (let i = 0; i < out.length; i++) {
    const e = skEdge(sk, out[i]);
    for (const n of [e.a, e.b]) {
      const at = skAt(sk, n);
      if (at.length === 2) for (const x of at) if (!out.includes(x.id)) out.push(x.id);
    }
  }
  return out;
}
/** Divides the segment id at the point p: a node on it (a branch may start there); returns the id of the node. */
export function skSplit(sk, id, p) {
  const e = skEdge(sk, id);
  if (!e) return null;
  const n = skAdd(sk, p);
  const b = e.b;
  e.b = n;
  sk.edges.push({ ...e, id: 'e' + sk.seq++, a: n, b });
  return n;
}
/** Drops the nodes that no segment holds. */
function skSweep(sk) {
  const used = new Set(sk.edges.flatMap(e => [e.a, e.b]));
  sk.nodes = sk.nodes.filter(n => used.has(n.id));
}
/** Deletes the segment id with the nodes nothing holds any more. */
export function skDelEdge(sk, id) {
  sk.edges = sk.edges.filter(e => e.id !== id);
  skSweep(sk);
}
/** Deletes the vertex id: a vertex between two segments joins them into one, at a branch or at an end its segments go with it. */
export function skDelNode(sk, id) {
  const es = skAt(sk, id);
  if (es.length === 2) {
    const o = es.map(e => (e.a === id ? e.b : e.a));
    sk.edges = sk.edges.filter(e => e !== es[1]);
    if (o[0] === o[1] || sk.edges.some(e => e !== es[0] && [e.a, e.b].includes(o[0]) && [e.a, e.b].includes(o[1])))
      sk.edges = sk.edges.filter(e => e !== es[0]);
    else Object.assign(es[0], { a: o[0], b: o[1] });
  } else sk.edges = sk.edges.filter(e => !es.includes(e));
  skSweep(sk);
}
/** Moves the vertex id to the point p; at — what it is snapped to now (null — nothing: the end is let go). A vertex put on another one or on the same port is joined with it. */
export function skMove(sk, id, p, at, into) {
  const n = skNode(sk, id);
  if (!n) return;
  const same =
    into != null
      ? skNode(sk, into)
      : at && !at.ax
        ? sk.nodes.find(q => q !== n && q.at && q.at.ent === at.ent && q.at.port === at.port)
        : null;
  if (same && same !== n) {
    for (const e of sk.edges) {
      if (e.a === id) e.a = same.id;
      if (e.b === id) e.b = same.id;
    }
    const seen = new Set();
    sk.edges = sk.edges.filter(e => {
      const k = [e.a, e.b].sort().join('-');
      if (e.a === e.b || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    skSweep(sk);
    return;
  }
  n.p = p.map(v => Math.round(v * 10) / 10);
  if (at) n.at = at;
  else delete n.at;
}
/** Lets the end id go from the object it is snapped to: it stays where it is. */
export function skDetach(sk, id, ports) {
  const n = skNode(sk, id);
  if (!n || !n.at) return false;
  n.p = skP(n, ports).map(v => Math.round(v * 10) / 10);
  delete n.at;
  return true;
}
/**
 * Adds a line to the sketch: pts — [{ p, at? (the object), node? (a vertex it is joined to), edge? (a segment it is joined to at p) }]. Returns the ids of its segments.
 */
export function skAddLine(sk, pts) {
  const ids = pts.map(q => {
    if (q.node != null && skNode(sk, q.node)) return q.node;
    if (q.edge != null && skEdge(sk, q.edge)) return skSplit(sk, q.edge, q.p);
    return skAdd(sk, q.p, q.at);
  });
  const out = [];
  for (let i = 0; i + 1 < ids.length; i++) {
    const e = skLink(sk, ids[i], ids[i + 1]);
    if (e) out.push(e);
  }
  return out;
}

// the sketches of a level go with its copy (the ends are let go: the fixtures are not copied with a level) and with the level itself
bus.on('level:copy', o => {
  const src = S.x && S.x.mepSk && S.x.mepSk[String(o.from)];
  if (!src) return;
  const n = JSON.parse(JSON.stringify(src));
  for (const sk of Object.values(n)) {
    delete sk.built;
    for (const q of sk.nodes) {
      if (!q.at) continue;
      delete q.at;
    }
  }
  S.x.mepSk[String(o.to)] = n;
});
bus.on('level:del', o => {
  if (S.x && S.x.mepSk) delete S.x.mepSk[String(o.id)];
});
