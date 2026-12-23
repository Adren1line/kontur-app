/**
 * blocks/mep/mepm-sketch-build
 *
 * «Собрать»: the sketch of a route (mepm-sketch.js) becomes an assembly of the series. Here the sketch is turned into the graph of the solver (blocks/assembly/asm-route.js: its
 * nodes with the ports they are snapped to), the solver gives the parts, and they are put into the assembly of the sketch by one undo step; the tees chosen
 * on the axis of a riser are set on it (the series does it: route.tapSet). What could not be assembled stays a sketch with its reasons (`built.probs`).
 *
 * A second «Собрать» changes only what the change of the sketch touches: a chain whose input is the same is laid by the same template (built.chains), its parts have the same ids. A part
 * changed by hand (`part.man`: a replacement, a turn, a length, a slope; `part.lock`; a part put in by hand) is not touched: the chain is laid to it and on from it. `part.sk` — the
 * segment of the sketch a part belongs to.
 *
 * built = { asm (the id of the assembly), chains: { id: { key, memo } }, done: [the segments assembled], probs: [{ code, edges, msg, hint, p }], notes: [{ code, msg, p, to, mm, edges }], sum: { pipes, fits, len, ok, all } }.
 */
import { S, documentState, ensureLayer } from '../../core/document.js';
import { P, plural } from '../../core/geom.js';
import { changed, pushUndo, undoBack, undoJoin } from '../../core/history.js';
import { entsPush, entsSet, newId } from '../../core/model-api.js';
import {
  asmNew,
  asmPart,
  asmSys,
  asmVariantOf,
  asmVariantSet,
  asmW,
  routePart,
  routeSeries,
  routeSteps
} from '../assembly/index.js';
import { byId } from '../building/index.js';
import { log } from '../uikit/index.js';
import { MEPM } from './mepm-core.js';
import { pairHome, pairSystems, pairTwins, pressHand, pressPort, pressRoots } from './mepm-sketch-pair.js';
import { skAxis, skHas, skOf, skP, skPorts } from './mepm-sketch.js';
import { SIMK, simHyd, simNum } from './mepsim-core.js';

/** The series of the systems for the solver, by the id of the system. */
const SKB = new Map();
/** The description of the series of the system Y for the solver, or null when the system has none (`route` of asmSystem). */
export function seriesOf(Y) {
  if (!Y || !Y.route) return null;
  if (!SKB.has(Y.id)) SKB.set(Y.id, routeSeries(Y));
  return SKB.get(Y.id);
}
/** The graph of the sketch sk for the solver: the nodes at their places now, with the ports they are snapped to. old — the assembly the sketch has made before. */
function skGraph(Y, sk, old, hand = []) {
  const ports = skPorts(Y, old ? old.id : null);
  const press = !Y.route.gravity;
  // no line goes into a riser over the highest outlet
  const zTop = Math.ceil(Math.max(0, ...sk.nodes.map(n => (n.at && !n.at.ax ? skP(n, ports)[2] : 0))));
  const add = { parts: [], ext: [] };
  const nodes = sk.nodes.map(n => {
    const p = skP(n, ports).slice();
    const q = { id: n.id, p };
    if (!n.at) return q;
    const e = byId(n.at.ent);
    if (n.at.ax) {
      if (!e || !skAxis(e) || !Y.route.taps) return q;
      q.port = {
        sink: true,
        p,
        d: [0, 0, 1],
        dn: 0,
        n: e.name || 'Стояк',
        ent: e.id,
        port: null,
        tapsOf: (d, taken) => Y.route.taps(e.id, d, p[2], taken, old ? old.id : null, zTop)
      };
      return q;
    }
    const x = ports.get(n.at.ent + ':' + n.at.port);
    if (press) {
      if (x) q.port = { ...pressPort(Y, x, e), ...pressHand(Y, old, n.at, hand) };
      else if (n.at.tw != null) q.id = n.id;
      return q;
    }
    if (x)
      q.port = {
        sink: x.sink,
        p: x.seat.slice(),
        d: x.dir.slice(),
        dn: x.pd,
        n: x.sink || !e || !e.kind ? (e && e.name) || x.n : Y.route.nameOf ? Y.route.nameOf(e) : x.n,
        ent: x.ent,
        port: x.port
      };
    // the outlet that gets a larger pipe (a bath), if the user has not kept its own diameter
    const W = x && !x.sink && Y.route.wider ? Y.route.wider(e, x.raw) : null;
    if (W) {
      q.wide = { ...W, own: x.pd, keep: !!n.keep, e, w: x.raw };
      if (!n.keep) widen(Y, q, add);
    }
    return q;
  });
  const g = { nodes, edges: sk.edges.map(e => ({ ...e })), add, notes: [], probs: [] };
  if (press) {
    const t = pairTwins(Y, g, ports);
    g.probs = t.probs;
    g.tw = t.any;
    // the vertices joined to a pair are the vertices of its twin
    const at = new Map(sk.nodes.filter(n => n.at && n.at.tw != null).map(n => [n.id, 1000000 + n.at.tw]));
    if (t.any && at.size) {
      const has = new Set(g.nodes.map(n => n.id)),
        to = id => (at.has(id) && has.has(at.get(id)) ? at.get(id) : id);
      for (const e of g.edges) Object.assign(e, { a: to(e.a), b: to(e.b) });
    }
    g.notes = pressRoots(g);
  }
  return g;
}
/** The outlet of the node q becomes DN q.wide.dn: its own larger side, or the end of a reducer set right behind it (add — the parts and the dockings that come with it). */
function widen(Y, q, add) {
  const P = q.port,
    { dn, side, own } = q.wide;
  if (!side) {
    const it = (Y.route.reducers(dn, own) || [])[0];
    if (!it) return;
    const ps = Y.kit.ports(Y.kit.make(it.kind, { prm: it.prm })),
      out = ps.find(x => x.pd === dn),
      inn = ps.find(x => x.pd === own);
    const pt = routePart(
      Y.kit,
      it,
      'w' + q.id,
      inn.id,
      P.p,
      P.d,
      out.id,
      Math.abs(P.d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]
    );
    const w = Y.kit.ports(pt).find(x => x.id === out.id);
    add.parts.push({ pt, node: q.id });
    add.ext.push({ part: pt.id, port: inn.id, to: { ent: P.ent, port: P.port } });
    Object.assign(P, { p: w.p, d: w.d, own: { part: pt.id, port: out.id } });
  }
  P.dn = dn;
}
/** The part of the capacity of a pipe over which it is said to be at its limit. */
const SKB_TIGHT = 0.8;
/**
 * The remarks about the diameters of the outlets that may have a larger pipe: [{ code: 'dn', node, keep, msg, over }]. The flow is that of the simulation (the table А.1), the
 * capacity — of a pipe of the own diameter of the outlet at the least slope of the branch as it is laid (simHyd).
 */
function dnNotes(Y, g, r) {
  const res = [];
  for (const n of g.nodes) {
    if (!n.wide) continue;
    const id = 'k' + n.id;
    if (!r.chains.some(c => c.ok && c.id === id)) continue;
    const { dn, own, keep, e, w } = n.wide;
    const fx = Y.sim && Y.sim.fix ? Y.sim.fix(e, w) : null,
      row = fx && SIMK.a1[fx.row];
    let slope = Infinity;
    for (const p of r.parts) {
      if (!p.id.startsWith(id + '_') || p.prm.len == null) continue;
      const [a, b] = Y.kit.ports(p).map(q => q.p);
      const h = Math.hypot(a[0] - b[0], a[1] - b[1]),
        dz = Math.abs(a[2] - b[2]);
      if (h > dz && h > 1) slope = Math.min(slope, dz / h);
    }
    const H = row && slope < Infinity && Y.sim.di(own) ? simHyd(row.q, Y.sim.di(own), slope) : null;
    const nm = (fx && fx.n) || (e && e.name) || 'Прибор';
    const num = H && H.qmax ? `${simNum(row.q)} л/с при ${simNum(H.qmax)}` : '';
    // the own diameter passes the flow, but has little left (SKB_TIGHT)
    const tight = !!num && !H.over && row.q > H.qmax * SKB_TIGHT;
    const why = !num ? '' : H.over ? ` (Ø${own} переполняется: ${num})` : ` (Ø${own} проходит: ${num})`;
    res.push({
      code: 'dn',
      node: n.id,
      keep,
      own,
      dn,
      over: !!(H && H.over),
      msg: keep
        ? `${nm}: оставлен Ø${own}${why}`
        : tight
          ? `${nm}: Ø${dn} с запасом (Ø${own} — на пределе: ${num})`
          : `${nm}: Ø${dn} вместо Ø${own}${why}`,
      p: n.port.p,
      edges: g.edges.filter(x => x.a === n.id || x.b === n.id).map(x => x.id)
    });
  }
  return res;
}
/** Is the part pt of an assembly made by a sketch one the solver must not touch: changed by hand, locked, or put in by hand (a fastener is not: it follows its pipe). */
const isHand = pt => !pt.prm.host && !!(pt.lock || pt.man || !pt.sk);
/** The segment of the graph nearest to the point p: { edge, s (how far along it) }. */
function skNearEdge(g, p) {
  let best = null;
  const N = new Map(g.nodes.map(n => [n.id, n.p]));
  for (const e of g.edges) {
    const a = N.get(e.a),
      b = N.get(e.b);
    if (!a || !b) continue;
    const v = [0, 1, 2].map(k => b[k] - a[k]),
      l2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2] || 1;
    const t = Math.max(0, Math.min(1, [0, 1, 2].reduce((q, k) => q + (p[k] - a[k]) * v[k], 0) / l2));
    const d = Math.hypot(...[0, 1, 2].map(k => p[k] - a[k] - v[k] * t));
    if (!best || d < best.d) best = { edge: e.id, d, s: t };
  }
  return best;
}
/** The part pt (its place in the axes W of an assembly) moved to the axes of the level (back: from the level into them): a copy. */
export function partMap(pt, W, back) {
  const n = JSON.parse(JSON.stringify(pt));
  if (back) {
    const o = W.inv([0, 0, 0]);
    n.p = W.inv(pt.p);
    n.r = pt.r.map(v => W.inv(v).map((x, k) => x - o[k]));
  } else {
    n.p = W.pt(pt.p);
    n.r = pt.r.map(v => W.vec(v));
  }
  return n;
}
/**
 * Solves the sketch of the system sysId of the open level without a change of the document, by portions: a generator that yields { ok, all } (the lines assembled so far) and returns
 * { r (routeSolve), g, old (the assembly made before), kept (the parts that stay, the axes of the level) } or { err }.
 */
function* skSolveSteps(sysId) {
  const Y = asmSys(sysId),
    pair = pairSystems(sysId),
    // the other medium of a pair may have no line of its own
    sk = skOf(sysId) || (pair.length > 1 ? { seq: 1, nodes: [], edges: [] } : null);
  if (!skHas(sk) && pair.length < 2) return { err: 'Эскиза нет: нарисуйте линию инструментом «Эскиз»' };
  const R = seriesOf(Y);
  if (!R) return { err: `Сборка по эскизу для системы «${Y ? Y.n : sysId}» пока не сделана: соберите узел вручную` };
  const old = sk.built && sk.built.asm != null ? byId(sk.built.asm) : null;
  const live = old && old.parts && old.links ? old : null;
  const kept = live ? live.parts.filter(isHand).map(pt => partMap(pt, asmW(live))) : [],
    fixed = [];
  const g = skGraph(Y, sk, live, kept);
  if (live) {
    const ends = new Set(g.nodes.map(n => n.port && n.port.hand).filter(Boolean));
    for (const q of kept) {
      // a fitting on an outlet is the end of its line
      if (ends.has(q.id)) continue;
      const c = Y.kit.ports(q).reduce((s, x, i, a) => s.map((v, k) => v + x.p[k] / a.length), [0, 0, 0]);
      const at = skNearEdge(g, c);
      // a part set aside by hand far from the lines is no part of the way
      if (!at || at.d > 700) continue;
      const e = g.edges.find(x => x.id === at.edge);
      fixed.push({ part: { ...q, id: 'h:' + q.id }, edge: at.edge, s: at.s, e });
    }
  }
  const chains = (sk.built && sk.built.chains) || {};
  // the auto route of the level is put aside with the assembly (skCommit): it is no obstacle
  const skip = new Set(live ? [live.id] : []);
  if (autoOn(Y)) for (const e of Y.autoEnts()) skip.add(e.id);
  // the other medium of the pair is assembled after this one: its old pipes give way
  for (const id of pair.slice(pair.indexOf(sysId) + 1)) {
    const b = (skOf(id) || {}).built;
    if (b && b.asm != null) skip.add(b.asm);
  }
  const o = { turns: turnsOf(sysId), fixed, old: new Map(Object.entries(chains)), skip, live: live ? live.id : null };
  const all = g.nodes.filter(n => n.port && !n.port.sink).length;
  const it = routeSteps(R, g, Y.route.env(skip), o);
  let s = it.next();
  while (!s.done) {
    yield { ok: Math.min(all, o.ok || 0), all };
    s = it.next();
  }
  const r = s.value;
  // the parts that stand at the outlets themselves (a reducer behind a siphon)
  for (const x of g.add.parts)
    if (r.links.some(l => l.a.part === x.pt.id || l.b.part === x.pt.id)) {
      const e = g.edges.find(q => q.a === x.node || q.b === x.node);
      r.parts.push({ ...x.pt, sk: e ? e.id : null });
      r.ext.push(...g.add.ext.filter(q => q.part === x.pt.id));
    }
  r.notes.unshift(...dnNotes(Y, g, r), ...g.notes);
  r.probs.push(...g.probs);
  return { r, g, old: live, kept, Y, sk };
}
/** How the turns of the lines of the system are made: 'auto' — by bends of the pipe where they have room, else by elbows (the property «Повороты» of a pipe); a pair keeps it in the sketch of the cold water. */
export function turnsOf(sysId) {
  const C = pairHome(asmSys(sysId)),
    k = (C && skOf(C.id)) || skOf(sysId);
  return (k && k.turns) || 'elbow';
}
/** Is the auto route of the system Y the variant that lies on the level now. */
const autoOn = Y => !!(Y && Y.var && asmVariantOf(Y.var) === 'auto' && Y.autoEnts && Y.autoEnts().length);
/** skSolveSteps in one go. */
export function skSolve(sysId) {
  const it = skSolveSteps(sysId);
  for (;;) {
    const s = it.next();
    if (s.done) return s.value;
  }
}
/**
 * «Собрать»: assembles the sketch of the system of the mode on the open level by one undo step. Returns { ok (is anything assembled), asm (the id), sum, probs, notes } or { err }.
 */
export function skBuild(sysId = MEPM.sysId) {
  const depth = documentState.undoS.length,
    all = new Map();
  for (const id of pairSystems(sysId)) {
    const s = skSolve(id);
    if (s.err) {
      if (all.size) undoBack(depth);
      return s;
    }
    all.set(id, skCommit(id, s, depth));
  }
  return pairSum(sysId, all);
}
/** The answer of «Собрать» for the system sysId of those assembled together (all: Map(system → the answer of skCommit)): the reasons of the hot line of a pair are told with the cold one. */
function pairSum(sysId, all) {
  const r = all.get(sysId);
  if (all.size < 2) return r;
  if (r.asm != null) MEPM.asm = r.asm;
  const [a, b] = [...all.keys()].map(id => skOf(id).built),
    med = asmSys([...all.keys()][1]).medN;
  const map = q => ({ ...q, msg: `${med}: ${q.msg}`, edges: q.edges.map(e => e.replace(/^t/, '')) });
  if (a && b) {
    const own = q => q.edges.some(e => /^t/.test(e));
    a.probs.push(...b.probs.filter(own).map(map));
    a.notes.push(...b.notes.filter(own).map(map));
    a.mate = { n: med, ...b.sum };
  }
  return { ...r, probs: skOf(sysId).built.probs, notes: skOf(sysId).built.notes, all: Object.fromEntries(all) };
}
/** The portions of skBuildAsync, ms: how long the page may be held in a row. */
const SKB_SLICE = 60;
/**
 * skBuild by portions, so that the page is not held: tell({ ok, all }) after every portion; o.stop set to true (or a change of the document) ends it without a change, o.depth — see skCommit. Resolves to the
 * answer of skBuild, or { err, stop: true } when it was stopped. The assembly is the same as that of skBuild.
 */
export async function skBuildAsync(sysId, tell, o = {}) {
  const depth = o.depth ?? documentState.undoS.length,
    all = new Map();
  for (const id of pairSystems(sysId)) {
    const it = skSolveSteps(id),
      ver = documentState.docVer;
    for (;;) {
      const t0 = performance.now();
      let s = it.next();
      while (!s.done && performance.now() - t0 < SKB_SLICE) s = it.next();
      if (s.done) {
        if (s.value.err) {
          if (all.size) undoBack(depth);
          return s.value;
        }
        all.set(id, skCommit(id, s.value, depth));
        break;
      }
      tell(s.value);
      await new Promise(r => setTimeout(r, 0));
      if (o.stop || documentState.docVer !== ver) {
        // the first thread of a pair that is in the document already goes back
        if (all.size) undoBack(depth);
        return { err: 'Сборка остановлена: ничего не изменено', stop: true };
      }
    }
  }
  return pairSum(sysId, all);
}
/**
 * Writes the solution s of the sketch (skSolve) to the document by one undo step; depth — the length of the undo list the steps after it are joined into one. inner — a part of a larger
 * action (the riser under the branch is edited: mepm-riser.js): the undo step, changed() and the messages are the caller's.
 */
export function skCommit(sysId, s, depth = documentState.undoS.length, inner = false) {
  const Y = asmSys(sysId);
  if (autoOn(Y)) {
    // the auto route of the level is put aside: the two would lie in one another
    const v = asmVariantSet(Y.var, 'man');
    if (v.ok)
      log(
        `Автотрасса этажа убрана в память проекта (${v.out}): система собирается по эскизу. Переключатель — «Авто / Вручную»`
      );
  }
  const { r, g, kept } = s;
  if (!inner) pushUndo();
  const sk = skOf(sysId) || Object.assign(skOf(sysId, true), s.sk);
  let a = s.old ? byId(s.old.id) : null;
  // the tees chosen on the axes of the risers
  const at = new Map();
  for (const x of r.ext)
    if (x.to.tap) {
      const port = Y.route.tapSet(x.to.ent, x.to.tap, x.to.tap.z);
      if (port) at.set(x, port);
    }
  const name = new Map(),
    keep = new Set(kept.map(p => p.id));
  for (const p of r.parts) {
    let id = p.id;
    while (keep.has(id)) id += 'x';
    name.set(p.id, id);
  }
  for (const p of kept) name.set('h:' + p.id, p.id);
  const parts = [...r.parts.map(p => ({ ...p, id: name.get(p.id) })), ...kept];
  const has = new Set(parts.map(p => p.id));
  const ref = q => ({ part: name.get(q.part) || q.part, port: q.port });
  const links = r.links.map(l => ({ a: ref(l.a), b: ref(l.b) })).filter(l => has.has(l.a.part) && has.has(l.b.part));
  if (a) {
    // the joints between two parts set by hand stay
    for (const l of a.links)
      if (
        keep.has(l.a.part) &&
        keep.has(l.b.part) &&
        !links.some(q => [q.a, q.b].some(e => e.part === l.a.part && e.port === l.a.port))
      )
        links.push(JSON.parse(JSON.stringify(l)));
  }
  const busy = new Set(links.flatMap(l => [l.a, l.b]).map(q => q.part + ':' + q.port));
  const ext = r.ext
    .map(x => ({ ...ref(x), to: { ent: x.to.ent, port: x.to.tap ? at.get(x) : x.to.port } }))
    .filter(x => x.to.port && has.has(x.part));
  if (a)
    for (const x of a.ext || [])
      if (
        keep.has(x.part) &&
        !busy.has(x.part + ':' + x.port) &&
        !ext.some(q => q.part === x.part && q.port === x.port)
      )
        ext.push(JSON.parse(JSON.stringify(x)));
  if (parts.length) {
    if (!a) {
      const p0 = r.ext.length ? asmPart({ parts }, ref(r.ext[0]).part).p : parts[0].p;
      a = asmNew(sysId, { name: `${Y.n.split(' ')[0]} · по эскизу`, p: P(Math.round(p0[0]), Math.round(p0[1])), z: 0 });
      a.id = newId();
      ensureLayer(a.layer);
      entsPush(a);
    }
    const W = asmW(a);
    const clamps = (a.parts || []).filter(p => p.prm.host && !p.prm.auto && has.has(p.prm.host));
    a.parts = [...parts.map(p => partMap(p, W, true)), ...clamps];
    a.links = links;
    a.ext = ext;
    if (Y.settle) Y.settle(a);
    if (Y.route.finish) Y.route.finish(a);
  } else if (a) {
    a.parts = [];
    a.links = [];
    a.ext = [];
  }
  // the memo of a chain names the tee it has got on the riser: the next assembly finds the same one
  const chains = {};
  for (const c of r.chains) {
    if (!c.ok || !c.memo) continue;
    const memo = { ...c.memo };
    const x = [...at].find(([q]) => q.part.startsWith(c.id + '_'));
    if (x) {
      const t = /^T(\d+)/.exec(x[1]);
      const p = x[0].to.tap;
      if (t) memo.start = `${p.a != null ? 'a' + p.a : p.dir}:${t[1]}`;
    }
    chains[c.id] = { key: c.key, memo, ...(memo.pts ? { edges: c.edges, d: c.d } : {}) };
  }
  const pipes = r.parts.filter(p => p.prm.len != null);
  const live = new Set(g.edges.map(e => e.id));
  sk.built = {
    asm: a ? a.id : null,
    ...(g.tw ? { tw: 1 } : {}),
    chains,
    done: r.chains.filter(c => c.ok).flatMap(c => c.edges),
    probs: r.probs.map(p => ({
      code: p.code,
      edges: p.edges.filter(e => live.has(e)),
      msg: p.msg,
      hint: p.hint || '',
      p: p.p,
      ...(p.mm != null ? { mm: Math.round(p.mm * 10) / 10 } : {}),
      ...(p.what ? { what: p.what } : {})
    })),
    notes: r.notes.map(n => ({
      code: n.code,
      msg: n.msg,
      p: n.p,
      ...(n.to ? { to: n.to } : {}),
      ...(n.mm != null ? { mm: Math.round(n.mm) } : {}),
      ...(n.node != null ? { node: n.node, keep: n.keep, over: n.over, own: n.own, dn: n.dn } : {}),
      ...(n.what ? { what: n.what } : {}),
      edges: n.edges
    })),
    sum: {
      pipes: pipes.length,
      fits: r.parts.length - pipes.length,
      len: Math.round(pipes.reduce((q, p) => q + p.prm.len, 0)),
      hand: kept.length,
      ok: r.chains.filter(c => c.ok).length,
      all: g.nodes.filter(n => n.port && !n.port.sink).length
    }
  };
  for (const n of sk.nodes) {
    const q = g.nodes.find(x => x.id === n.id);
    if (q && n.at && !n.at.ax) n.p = q.p.map(v => Math.round(v * 10) / 10);
  }
  // nothing is left of the assembly: it goes
  if (a && !a.parts.length) {
    entsSet(S.ents.filter(e => e !== a));
    sk.built.asm = null;
  }
  // the pipes are seen now: the lines assembled are hidden, those that are not stay
  if (!sk.edges.length && !a) delete sk.off;
  else if (sk.built.sum.ok) sk.off = 2;
  else delete sk.off;
  if (inner) return { ok: sk.built.sum.ok > 0, asm: sk.built.asm, sum: sk.built.sum };
  changed();
  undoJoin(depth);
  if (sk.built.asm != null) MEPM.asm = sk.built.asm;
  const m = sk.built.sum;
  log(
    `Собрано по эскизу: труб ${m.pipes}, фитингов ${m.fits}` +
      (m.ok < m.all
        ? `; не собрано ${m.all - m.ok} ${plural(m.all - m.ok, 'ветвь', 'ветви', 'ветвей')} — причины в карточке эскиза`
        : ''),
    m.ok < m.all
  );
  return { ok: m.ok > 0, asm: sk.built.asm, sum: m, probs: sk.built.probs, notes: sk.built.notes };
}
