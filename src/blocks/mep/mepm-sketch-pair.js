/**
 * blocks/mep/mepm-sketch-pair
 *
 * What the sketch of a line under pressure (the water) has besides that of the sewer: where its source is and the pair «cold + hot». The graph of the solver is made by mepm-sketch-build.js
 * (skGraph); here its ports get what the series says of them (pressPort), every connected piece gets one source (pressRoots: an inlet of the flat, a manifold, a fed assembly; none — a free end or
 * an outlet, with a remark), and the sketch of the other medium of a pair gets the second line (pairTwins).
 *
 * A pair is one drawn line: its segments have `pair: 1` and lie in the sketch of the cold water, whatever system it was drawn in. The hot line is not kept: when the pair is assembled, the graph of the
 * hot water gets the twins of these segments (the vertices 1e6 + id, the segments «t» + id), their ends — at the outlets of the hot water of the same elements — and is led beside the cold line as it
 * was assembled, at the distance of the holders (pairWay). A vertex of the sketch of the hot water joined to a pair remembers the vertex of the cold one: at = { tw: id }.
 */
import { asmSys } from '../assembly/index.js';
import { byId } from '../building/index.js';
import { skHas, skOf, skP, skPorts } from './index.js';

/** What is added to the id of a vertex of the cold line for its twin. */
const TW = 1000000;
/** a − b. */
const prSub = (a, b) => [0, 1, 2].map(k => a[k] - b[k]);
/** a + b·s. */
const prAt = (a, b, s) => [0, 1, 2].map(k => a[k] + b[k] * s);
/** The dot product. */
const prDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The unit vector of v. */
const prUnit = v => {
  const l = Math.hypot(...v) || 1;
  return v.map(x => x / l);
};

/** The system that keeps the pairs of the system Y (the cold water of its series), or null when it has no pairs. */
export function pairHome(Y) {
  const m = Y && Y.route && Y.route.mate;
  if (!m) return null;
  return Y.med === 'hvs' ? Y : asmSys(m);
}
/** The segments of pairs of the sketch sk. */
export const pairEdges = sk => (sk ? sk.edges.filter(e => e.pair) : []);
/** The systems that are assembled together with sysId, in their order: the cold water with the hot one when they have a pair (or had one when they were assembled). */
export function pairSystems(sysId) {
  const C = pairHome(asmSys(sysId));
  if (!C) return [sysId];
  const hot = C.route.mate,
    a = skOf(C.id),
    b = skOf(hot);
  return pairEdges(a).length || (b && b.built && b.built.tw)
    ? [C.id, hot].filter(s => s === sysId || s === hot || skHas(skOf(s)))
    : [sysId];
}
/** The ids of the assemblies of the other threads of the pairs of the system sysId (both are shown while one is edited). */
export const pairShown = sysId =>
  pairSystems(sysId)
    .filter(s => s !== sysId)
    .map(s => ((skOf(s) || {}).built || {}).asm)
    .filter(id => id != null);
/** The outlet of the other medium of the same element for the port key at = { ent, port }: from the ports `to` (skPorts of the other system) by the ports `from` of this one: { ent, port } or null. */
export function pairPort(at, from, to) {
  const x = from.get(at.ent + ':' + at.port);
  if (!x) return null;
  const list = [...to.values()].filter(q => q.ent === at.ent);
  if (!list.length) return null;
  // the outlets of a manifold go by their numbers, the others — by the distance
  const no = q => (/вых\D*(\d+)/i.exec(q.n || '') || [])[1];
  const q =
    (no(x) && list.find(v => no(v) === no(x))) ||
    list.sort((p, v) => Math.hypot(...prSub(p.seat, x.seat)) - Math.hypot(...prSub(v.seat, x.seat)))[0];
  return { ent: q.ent, port: q.port };
}

/** The port of the solver for the port x (skPorts) of the element e with what the series asks of a pressure line: its name, its flow, the kind of its joint, how sure a source it is. */
export function pressPort(Y, x, e) {
  const R = Y.route,
    fixed = x.conn !== 'fixw' && !/^thr|^nut|^euro/.test(x.conn),
    thr = x.raw.thr || (/¾/.test(x.raw.n || '') ? '3/4' : '1/2');
  const n =
    e && e.kind
      ? `${R.nameOf(e)}${x.raw.s === Y.med && /вых|ввод/i.test(x.n) ? ' · ' + x.n : ''}`
      : (e && e.name) || x.n;
  return {
    sink: false,
    p: x.seat.slice(),
    d: x.dir.slice(),
    dn: x.pd,
    n,
    ent: x.ent,
    port: x.port,
    q: R.flow(x, e),
    src: R.source(x, e, Y.med, byId),
    raw: { conn: x.conn, thr, kind: e && e.kind },
    ...(fixed ? { cap: x.pd } : {})
  };
}
/** The port of a fitting of the assembly `old` changed by hand that stands on the port at: the line goes to its free end instead: { p, d, dn, own } or null. hand — the parts kept, in the axes of the level. */
export function pressHand(Y, old, at, hand) {
  const x = old && (old.ext || []).find(q => q.to.ent === at.ent && q.to.port === at.port),
    pt = x && hand.find(p => p.id === x.part);
  if (!pt) return null;
  const q = Y.kit.ports(pt).find(p => p.id !== x.port && p.pd);
  return q
    ? {
        p: q.p,
        d: q.d,
        dn: q.pd,
        cap: q.pd,
        own: { part: 'h:' + pt.id, port: q.id },
        ent: null,
        port: null,
        raw: null,
        hand: pt.id
      }
    : null;
}
/**
 * Every connected piece of the graph g gets its one source (port.sink): the port that gives the water; when there is none — a free end of the line, an end of another assembly or the largest outlet, and a
 * remark in the list returned: [{ code: 'nosrc', msg, p, edges }]. Two sources are left for the solver to name.
 */
export function pressRoots(g) {
  const nb = new Map(g.nodes.map(n => [n.id, []])),
    N = new Map(g.nodes.map(n => [n.id, n])),
    seen = new Set(),
    notes = [];
  for (const e of g.edges) {
    if (!nb.has(e.a) || !nb.has(e.b)) continue;
    nb.get(e.a).push({ n: e.b, e: e.id });
    nb.get(e.b).push({ n: e.a, e: e.id });
  }
  for (const n0 of g.nodes) {
    if (seen.has(n0.id) || !nb.get(n0.id).length) continue;
    const comp = [n0.id];
    seen.add(n0.id);
    for (let i = 0; i < comp.length; i++)
      for (const x of nb.get(comp[i]))
        if (!seen.has(x.n)) {
          seen.add(x.n);
          comp.push(x.n);
        }
    const ps = comp.map(id => N.get(id)).filter(n => n.port);
    const src = ps.filter(n => n.port.src > 0);
    if (src.length) {
      src.forEach(n => (n.port.sink = true));
      continue;
    }
    if (!ps.length) continue;
    const open = comp.map(id => N.get(id)).find(n => !n.port && nb.get(n.id).length === 1);
    let root = open;
    if (open) {
      // the free end: the pipe ends there as it comes
      const v = prSub(N.get(nb.get(open.id)[0].n).p, open.p),
        k = [0, 1, 2].sort((a, b) => Math.abs(v[b]) - Math.abs(v[a]))[0];
      const d =
        Math.abs(v[k]) > 0.97 * Math.hypot(...v) ? [0, 1, 2].map(i => (i === k ? Math.sign(v[k]) : 0)) : prUnit(v);
      open.port = { sink: true, free: true, p: open.p, d, dn: null, n: 'конец линии', ent: null, port: null };
    } else if (ps.length > 1) {
      root = ps.slice().sort((a, b) => !!b.port.cap - !!a.port.cap || b.port.dn - a.port.dn || a.id - b.id)[0];
      root.port.sink = true;
    } else continue;
    notes.push({
      code: 'nosrc',
      msg: `Источник воды не найден: линия собрана от «${root.port.n}»`,
      p: root.p,
      edges: [...new Set(comp.flatMap(id => nb.get(id).map(x => x.e)))]
    });
  }
  return notes;
}

/**
 * The line beside the way pts (the corners from the source) at the distance s for the other thread of a pair: the side is carried along the turns, so that the two never cross; of the four sides at the
 * beginning the one is taken that comes nearest to the ends of the other thread (A at the source, B at the outlet).
 */
function pairWay(pts, s, A, B) {
  const U = [];
  for (let i = 0; i + 1 < pts.length; i++) U.push(prUnit(prSub(pts[i + 1], pts[i])));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const h = Math.abs(U[0][2]) > 0.9 ? [1, 0, 0] : [0, 0, 1],
    e1 = prUnit(
      prSub(
        h,
        U[0].map(v => v * prDot(h, U[0]))
      )
    ),
    e2 = cross(U[0], e1);
  let best = null;
  const sides = [e1, e2].flatMap(e => [e, e.map(v => -v)]);
  // the side the other outlet really is on, for a line that starts aslant to the lattice of the sides
  if (A) {
    const v = prSub(A, pts[0]),
      w = prSub(
        v,
        U[0].map(x => x * prDot(v, U[0]))
      );
    if (Math.hypot(...w) > 5) sides.unshift(prUnit(w));
  }
  for (const o0 of sides) {
    let o = o0;
    const off = [o0];
    for (let i = 1; i < U.length; i++) {
      const a = U[i - 1],
        b = U[i],
        n = cross(a, b),
        sn = Math.hypot(...n);
      if (sn > 1e-6) {
        // the turn a → b carries the side with it
        const k = prUnit(n),
          cs = prDot(a, b),
          kx = cross(k, o),
          kd = prDot(k, o);
        o = [0, 1, 2].map(j => o[j] * cs + kx[j] * sn + k[j] * kd * (1 - cs));
      }
      off.push(o);
    }
    const way = pts.map((p, i) => {
      const a = off[Math.max(0, i - 1)],
        b = off[Math.min(off.length - 1, i)];
      if (!i || i === pts.length - 1) return prAt(p, i ? a : b, s);
      const u = U[i - 1],
        v = U[i],
        c = prDot(u, v),
        w = prSub(b, a);
      const t = 1 - c * c < 1e-9 ? 0 : (prDot(w, u) - prDot(w, v) * c) / (1 - c * c);
      return prAt(prAt(p, a, s), u, t * s);
    });
    const gap = (p, q) => (q ? Math.hypot(...prSub(p, q)) : 0);
    // a pipe on the floor has no room under it
    const under = Math.min(...way.map(p => p[2])) < 0 && Math.min(...pts.map(p => p[2])) >= 0;
    const c = gap(way[0], A) + gap(way[way.length - 1], B) + (under ? 1000 : 0);
    if (!best || c < best.c - 1) best = { c, way };
  }
  // the ends of the other thread itself: the line goes from its outlet beside the first one
  const w = best.way;
  return [...(A ? [A] : []), ...w, ...(B ? [B] : [])];
}
/** The point of the segment a–b nearest to p. */
function nearOn(p, a, b) {
  const v = prSub(b, a),
    l2 = prDot(v, v) || 1;
  return prAt(a, v, Math.max(0, Math.min(1, prDot(prSub(p, a), v) / l2)));
}
/**
 * The whole ways from the source to every outlet of the assembled sketch sk: [{ leaf (the vertex of the outlet), edges, pts (the corners), d }] — a branch with the part of the line before it. The chains
 * keep their corners themselves (built.chains[…].memo.pts).
 */
function pairPaths(sk) {
  const C = Object.entries((sk.built && sk.built.chains) || {})
    .filter(([, c]) => c.memo && c.memo.pts && c.edges)
    .map(([id, c]) => ({ leaf: +id.slice(1), edges: c.edges, pts: c.memo.pts, d: c.d || 16 }));
  const ends = id => {
    const e = sk.edges.find(x => x.id === id);
    return e ? [e.a, e.b] : [];
  };
  const len = (a, b) => Math.hypot(...prSub(a, b));
  const whole = (c, deep) => {
    // the line the branch stands on has the vertex the branch begins at
    const v = ends(c.edges[0]);
    let best = null;
    for (const p of C) {
      if (p === c || deep > 8) continue;
      const n = p.edges.findIndex((e, i) => {
        const [a, b] = ends(e),
          nx = p.edges[i + 1] ? ends(p.edges[i + 1]) : [p.leaf];
        return v.includes(nx.includes(a) ? a : b);
      });
      if (n < 0) continue;
      for (let i = 0; i + 1 < p.pts.length; i++) {
        const q = nearOn(c.pts[0], p.pts[i], p.pts[i + 1]),
          gap = len(q, c.pts[0]);
        if (gap < 60 && (!best || gap < best.gap - 0.1)) best = { p, n, i, q, gap };
      }
    }
    if (!best) return { edges: c.edges, pts: c.pts };
    const { p, n, i, q } = best,
      w = whole(p, deep + 1);
    return {
      edges: [...w.edges.slice(0, w.edges.length - p.edges.length), ...p.edges.slice(0, n + 1), ...c.edges],
      // the point the axes meet at instead of the seat of the tee
      pts: [...w.pts.slice(0, w.pts.length - p.pts.length + i + 1), q, ...c.pts.slice(1)].filter(
        (x, k, a) => !k || len(x, a[k - 1]) > 1
      )
    };
  };
  return C.map(c => ({ ...c, ...whole(c, 0) }));
}
/**
 * Adds to the graph g of the hot water (the system Y, its ports P) the twins of the pairs of the cold water; own — the sketch of the hot water. Returns { probs (an element without an outlet of the hot
 * water), any }.
 */
export function pairTwins(Y, g, P) {
  const C = pairHome(Y);
  if (!C || C === Y) return { probs: [], any: false };
  const sk = skOf(C.id),
    es = pairEdges(sk);
  if (!es.length) return { probs: [], any: false };
  const Pc = skPorts(C, sk.built ? sk.built.asm : null),
    probs = [];
  const used = new Set(es.flatMap(e => [e.a, e.b]));
  const N = new Map();
  for (const n of sk.nodes) {
    if (!used.has(n.id)) continue;
    const q = { id: TW + n.id, p: skP(n, Pc).slice() };
    if (n.at && n.at.port) {
      const m = pairPort(n.at, Pc, P),
        x = m && P.get(m.ent + ':' + m.port),
        e = byId(n.at.ent);
      if (x) {
        q.p = x.seat.slice();
        q.port = pressPort(Y, x, e);
      } else
        probs.push({
          code: 'pair',
          edges: es.filter(v => v.a === n.id || v.b === n.id).map(v => 't' + v.id),
          p: q.p,
          msg: `Пара: у «${e ? C.route.nameOf(e) : 'прибора'}» нет второго вывода`,
          hint: 'снимите «Пара» с отрезка или ведите вторую линию отдельно'
        });
    }
    N.set(n.id, q);
    g.nodes.push(q);
  }
  for (const e of es) g.edges.push({ id: 't' + e.id, a: TW + e.a, b: TW + e.b, ...(e.d ? { d: e.d } : {}) });
  // beside the cold line as it is assembled
  g.ways = new Map();
  const inPair = new Set(es.map(e => e.id));
  for (const { leaf, edges, pts, d } of pairPaths(sk)) {
    if (!edges.every(e => inPair.has(e))) continue;
    // the end of the first segment that is not on the second one: the source
    const e0 = es.find(e => e.id === edges[0]),
      e1 = edges[1] ? es.find(e => e.id === edges[1]) : { a: leaf, b: leaf },
      root = N.get([e1.a, e1.b].includes(e0.a) ? e0.b : e0.a),
      end = N.get(leaf);
    g.ways.set(TW + leaf, {
      edges: edges.map(e => 't' + e),
      way: pairWay(pts, Y.route.pitch(d, d), root && root.port ? root.p : null, end && end.port ? end.p : null)
    });
  }
  return { probs, any: true };
}
/** The ends of a line drawn as a pair in the sketch of the hot water, moved to the outlets of the cold one: the points for skAddLine of the cold sketch, or null when an element has no such outlet. */
export function pairToHome(pts, Y) {
  const C = pairHome(Y);
  if (!C || C === Y) return pts;
  const P = skPorts(Y),
    Pc = skPorts(C);
  const out = [];
  for (const q of pts) {
    if (!q.at || q.at.ax) {
      out.push(q);
      continue;
    }
    const m = pairPort(q.at, P, Pc);
    if (!m) return null;
    out.push({ ...q, at: m, p: Pc.get(m.ent + ':' + m.port).seat.slice() });
  }
  return out;
}
