/**
 * blocks/mep/mepm-widen
 *
 * «Заменить на Ø50» of the simulation of the sewer: the branch of an outlet that runs full in a pipe of the own diameter of the outlet (a bath DN40) is laid again by the same way in the
 * larger pipe of the series (route.wider). Both ends of the branch stand — the outlet and the socket it falls into — so the parts are not swapped one by one (every swap shifts what
 * hangs on it): the corners of the branch are given to the solver of the sketched routes (assembly/asm-route.js), which finds the pieces for the new legs of the elbows. An assembly
 * made by a sketch is assembled by its sketch again.
 */
import { asmBodies, asmLinkOf, asmPart, asmPortsW, asmW, routeSolve } from '../assembly/index.js';
import { byId } from '../building/index.js';
import { entPortAt } from '../routing/index.js';
import { partMap, seriesOf } from './mepm-sketch-build.js';
import { skOf } from './mepm-sketch.js';

/**
 * The branch of an outlet of its own diameter in the assembly e that may be laid by a larger pipe: [{ ent, port, dn, own, ids (its parts from the outlet down), end: { part, port }
 * (the socket it falls into — of this assembly) | { ent, port } (of a riser) | null, pd (the diameter of that socket) }].
 */
function mepmNarrow(Y, e) {
  const res = [];
  if (!e || !Y || !Y.route || !Y.route.wider) return res;
  const kit = Y.kit;
  for (const x of e.ext || []) {
    const w = entPortAt(x.to.ent, x.to.port),
      W = w ? Y.route.wider(byId(x.to.ent), w) : null;
    if (!W) continue;
    const own = +w.d,
      ids = [];
    let at = { part: x.part, port: x.port },
      end = null;
    while (at && ids.length < 200) {
      const ps = kit.ports(asmPart(e, at.part)).filter(q => !q.closed);
      const inn = ps.find(q => q.id === at.port),
        out = ps.find(q => q !== inn);
      if (!inn || inn.pd !== own || ps.length !== 2) break;
      ids.push(at.part);
      const ref = { part: at.part, port: out.id };
      const l = asmLinkOf(e, ref);
      const d = l ? null : (e.ext || []).find(q => q.part === ref.part && q.port === ref.port);
      const to = l ? (l.a.part === ref.part && l.a.port === ref.port ? l.b : l.a) : d ? d.to : null;
      end = to;
      if (!to || out.pd !== own || !l) break;
      at = to;
    }
    if (!ids.length) continue;
    let pd = 0;
    if (end && end.part != null) pd = (kit.ports(asmPart(e, end.part)).find(q => q.id === end.port) || {}).pd || 0;
    else if (end) pd = (entPortAt(end.ent, end.port) || {}).d || 0;
    res.push({ ent: x.to.ent, port: x.to.port, dn: W.dn, own, ids, end, pd });
  }
  return res;
}
/** The branch of mepmNarrow the part id of the assembly e belongs to, or null. */
export const mepmNarrowAt = (Y, e, id) => mepmNarrow(Y, e).find(b => b.ids.includes(id)) || null;

/**
 * Lays the branch b (mepmNarrow) of the assembly a (the document is changed: the caller owns the undo step) by the larger pipe. Returns { ok, msgs }.
 */
export function mepmWiden(Y, a, b) {
  const fail = m => ({ ok: false, msgs: [m] });
  if (!b.end) return fail(`Ветвь Ø${b.own} ни к чему не присоединена: присоедините её и повторите`);
  if (b.pd < b.dn)
    return fail(
      `Раструб, в который приходит ветвь, — Ø${b.pd}: сначала замените тройник на тройник с отводом Ø${b.dn} (поле «Замена» у детали)`
    );
  const R = seriesOf(Y),
    W = asmW(a),
    ports = asmPortsW(a);
  const of = ref => ports.find(q => q.part === ref.part && q.id === ref.port);
  const w = Y.xport ? entPortAt(b.ent, b.port) : null,
    k = Y.xport(w);
  // the ends that stand: the socket the branch falls into and the outlet
  const s =
    b.end.part != null
      ? { ...of(b.end), own: { ...b.end } }
      : (q => ({ p: [q.p.x, q.p.y, q.z || 0], d: Y.xport(q).dir, port: { pd: q.d } }))(
          entPortAt(b.end.ent, b.end.port)
        );
  const sink = {
    sink: true,
    p: s.p.slice(),
    d: s.d.slice(),
    dn: b.pd,
    n: 'ветвь',
    ...(s.own ? { own: s.own } : { ent: b.end.ent, port: b.end.port })
  };
  const leaf = {
    sink: false,
    p: w.seat ? w.seat.slice() : [w.p.x, w.p.y, w.z || 0],
    d: k.dir.slice(),
    dn: b.dn,
    n: 'выпуск',
    ent: b.ent,
    port: b.port
  };
  // the way it goes now: the middles of its fittings
  const way = b.ids
    .slice()
    .reverse()
    .map(id => asmPart(a, id))
    .filter(p => p.prm.len == null)
    .map(p => {
      const ps = Y.kit.ports(p);
      return W.pt([0, 1, 2].map(i => ps.reduce((q, x) => q + x.p[i], 0) / ps.length));
    });
  const nodes = [
    { id: 1, p: sink.p, port: sink },
    ...way.map((p, i) => ({ id: i + 3, p })),
    { id: 2, p: leaf.p, port: leaf }
  ];
  const edges = nodes.slice(1).map((n, i) => ({ id: 'w' + (i + 1), a: nodes[i].id, b: n.id }));
  // the rest of the assembly stands in the way, but the part it falls into and its neighbours
  const env = Y.route.env(new Set([a.id]));
  const near = new Set([...b.ids, b.end.part]);
  for (const l of a.links)
    if (l.a.part === b.end.part) near.add(l.b.part);
    else if (l.b.part === b.end.part) near.add(l.a.part);
  for (const q of asmBodies(a))
    if (!near.has(q.part)) env.caps.push({ id: 'asm', n: 'Деталь сборки', a: q.a, b: q.b, r: q.r });
  const r = routeSolve(R, { nodes, edges }, env, { skip: new Set([a.id]) });
  if (r.probs.length || !r.parts.length || r.ext.some(x => x.to.tap))
    return fail(`Ветвь Ø${b.dn} на этом месте не собирается: ${(r.probs[0] || { msg: 'нужна другая врезка' }).msg}`);
  const gone = new Set(b.ids),
    name = new Map(),
    has = new Set(a.parts.map(p => p.id));
  for (const p of r.parts) {
    let id = 'w' + p.id;
    while (has.has(id)) id += 'x';
    has.add(id);
    name.set(p.id, id);
  }
  const ref = q => ({ part: name.get(q.part) || q.part, port: q.port });
  const clamps = a.parts.filter(p => p.prm.host && gone.has(p.prm.host)).length;
  a.parts = a.parts.filter(p => !gone.has(p.id) && !gone.has(p.prm.host));
  a.links = a.links.filter(l => !gone.has(l.a.part) && !gone.has(l.b.part));
  a.ext = (a.ext || []).filter(x => !gone.has(x.part));
  for (const p of r.parts) {
    const { sk, ...pt } = p;
    a.parts.push(partMap({ ...pt, id: name.get(p.id) }, W, true));
  }
  a.links.push(...r.links.map(l => ({ a: ref(l.a), b: ref(l.b) })));
  a.ext.push(...r.ext.map(x => ({ ...ref(x), to: { ent: x.to.ent, port: x.to.port } })));
  return { ok: true, msgs: clamps ? [`Креплений снято: ${clamps} — поставьте их на новой трубе`] : [] };
}
/** The node of the sketch whose end stands at the outlet of the branch b, when the assembly e is the one the sketch has made, or null. */
export function mepmSkEnd(Y, e, b) {
  const sk = skOf(Y.id);
  if (!sk || !sk.built || sk.built.asm !== e.id) return null;
  return sk.nodes.find(n => n.at && n.at.ent === b.ent && n.at.port === b.port) || null;
}
