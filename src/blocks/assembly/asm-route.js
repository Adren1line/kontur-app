/**
 * blocks/assembly/asm-route
 *
 * The solver of a sketched route («Собрать» of the MEP mode): the lines drawn by hand between the ports of the fixtures and of the riser → the parts of a
 * series that join them. It is a pure function of the graph of the sketch, of the description of the series and of what stands in the way (no document, no DOM, no 3D),
 * and it gives the same answer for the same input: the search is limited by the number of the tries, not by the clock.
 *
 * How: routeTree finds where the flow goes (every line falls to one port that takes it) and names the lines that cannot be assembled by their form (an open
 * end, a loop, two outlets). Every tree is divided into chains — a line from an outlet to the riser or to the tee on a larger line; the chain of the
 * largest outlet is laid first. A chain is a list of directions with the fittings of the series between them (asm-route-fit.js: chainTemplates,
 * fitChain — both ends are immovable, the lengths, the slope and the place of the tee are found). The candidates are tried from the simple to the complex: the way as it is
 * drawn → other fittings → a corner moved along the way → another place of the tee → the way moved aside round an obstacle → a way moved farther than
 * ROUTE.far (it is assembled and marked). What cannot be assembled stays a sketch: its reason names the segment, the number and what to do.
 *
 * @typedef {Object} RouteSeries  the description of a series (the record `route` of asmSystem; plumbing/asm-sewer-route.js is the first one)
 * @property {boolean} gravity  the line falls along the flow by a slope
 * @property {(d:number)=>number} smin  the least slope of DN d (a fraction); smax — the largest one
 * @property {number} tol  how far a pipe may turn in one socket, degrees
 * @property {(d:number)=>number} lmin  the least seat-to-seat length of a piece of a pipe; dl(d) — how much of it is over the pipe itself
 * @property {(d:number)=>number} gap  the distance from the axis of a pipe to the face of the wall it is fixed to
 * @property {(pd:number)=>number|null} dnOf  the DN of the line of an outlet of the diameter pd; dns() — all the DNs
 * @property {(d:number)=>{ang:number,item:object}[]} elbows  the elbows of DN d
 * @property {(d:number,b:number)=>{ang:number,level:boolean,item:object}[]} tees  the tees of the line d with the branch b
 * @property {(big:number,d:number)=>object[]|null} reducers  the parts that bring a pipe of DN d into a socket of DN big
 * @property {(skip:Set)=>object} env  what stands in the way on the open level (see routeHits)
 */
import { asmAt, asmDot, asmR3, asmR6, asmSub, asmUnit } from './asm-core.js';
import { rtAngle, rtLen } from './asm-route-fit.js';
import { ROUTE, routeCut, routePart, routeTree } from './asm-route-parts.js';
import { pwBeside, pwBuild, pwSearch, pwSizes, pwTees } from './asm-route-press.js';
import { rwDist, rwEdgeAt, rwNearOn, rwSearch, rwTees } from './asm-route-way.js';
import { rwMm, rwNoRoom, rwSoft } from './asm-route-why.js';

/* ---- the solver ---- */
/**
 * Assembles the graph g (routeTree) of the series R (routeSeries) round what stands in the way (env). o: { fixed: [{ part, edge, s }] — the parts changed by hand (they
 * stay where they are: the chain comes to them and goes on from them), old: Map(chain id → { key, memo }) — the chains assembled before (one whose input has not
 * changed is laid as it was), skip: Set (the ids of the elements that are not judged) }.
 * Returns { parts (each with sk — the id of its segment), links, ext: [{ part, port, to: { ent, port, tap? } }] (tap — a tee to be set on the riser: { dir, dn, z }), chains: [{ id, key, memo, ok, shift, edges, soft: [names] }],
 * probs: [{ code, edges, msg, hint, mm, need, p }], notes: [{ msg, p, edges, mm }] }.
 */
export function routeSolve(R, g, env, o = {}) {
  const it = routeSteps(R, g, env, o);
  for (;;) {
    const s = it.next();
    if (s.done) return s.value;
  }
}
/** The lists of the answer that a second attempt writes anew. */
const OUT = ['parts', 'links', 'ext', 'chains', 'probs', 'notes', 'taps'];
/** routeSolve by portions: a generator that yields { done, all } (the chains laid and all of them) every few milliseconds and returns the same answer; what is asked between the portions must not change the document. */
export function* routeSteps(R, g, env, o = {}) {
  const T = routeTree(g, R.D.words);
  const out = { parts: [], links: [], ext: [], chains: [], probs: T.probs.slice(), notes: [], taps: [], tries: 0 };
  const node = new Map(g.nodes.map(n => [n.id, n]));
  const edge = new Map(g.edges.map(e => [e.id, e]));
  for (const p of out.probs) p.p = node.get(p.node) ? node.get(p.node).p : null;
  const C = { R, env, o, out, node, steps: 0, cache: new Map(), better: 0, base: 0, dn: new Map() };
  // a pressure line (no slope) has its own search of the way, places of the branches and parts
  const press = !R.D.gravity,
    search = press ? pwSearch : rwSearch,
    teesOf = press ? pwTees : rwTees;
  const fixed = (o.fixed || []).slice();
  // how many times a chain was not assembled: after a few of them its line is not laid again for it
  const failed = new Map();
  const hopeless = r =>
    out.tries - C.base > ROUTE.all || r.kids.some(k => !k.ok && (failed.get(k.ch.id) || 0) >= ROUTE.again);
  for (const t of T.trees) yield* solveTree(t);
  return out;

  /** Divides the tree of the flow into chains (the largest outlet first) and lays them. */
  function* solveTree(t) {
    const kids = new Map();
    for (const id of t.order) {
      const u = t.up.get(id);
      if (u) kids.set(u.node, [...(kids.get(u.node) || []), { node: id, edge: u.edge }]);
    }
    const bad = new Set();
    /** The DN and the length of the largest line that comes to the node from above: { d, L, leaf }; only — the outlets that are left (all of them at first). */
    let best = new Map(),
      only = null;
    const weigh = () => {
      best = new Map();
      for (const id of t.order.slice().reverse()) {
        const n = node.get(id),
          ks = kids.get(id) || [];
        if (!ks.length) {
          if (only) {
            best.set(id, only.has(id) ? { d: R.D.dnOf(n.port.dn), L: 0, leaf: id } : null);
            continue;
          }
          if (!n.port || n.port.sink) {
            bad.add(id);
            const e = t.up.get(id);
            out.probs.push({
              code: 'open',
              edges: [e.edge],
              node: id,
              p: n.p,
              msg: 'Конец линии ни к чему не присоединён',
              hint: 'доведите его до выпуска прибора или удалите отрезок'
            });
            best.set(id, null);
            continue;
          }
          const d = R.D.dnOf(n.port.dn);
          if (!d) {
            const e = t.up.get(id);
            out.probs.push({
              code: 'dn',
              edges: [e.edge],
              node: id,
              p: n.p,
              msg: `«${n.port.n}»: Ø${n.port.dn} — таких труб в серии нет (есть ${R.D.dns().join(', ')})`,
              hint: 'поставьте у прибора переход на диаметр серии или другой сифон'
            });
            best.set(id, null);
            continue;
          }
          best.set(id, { d, L: 0, leaf: id });
          continue;
        }
        let b = null;
        for (const k of ks) {
          const q = best.get(k.node);
          if (!q) continue;
          const L = q.L + rtLen(asmSub(node.get(k.node).p, n.p));
          if (!b || q.d > b.d || (q.d === b.d && L > b.L)) b = { d: q.d, L, leaf: q.leaf, via: k };
        }
        best.set(id, b);
      }
    };
    if (press) for (const [e, d] of pwSizes(R.D, g, t, node.get(t.sink).port.cap, out.notes)) C.dn.set(e, d);
    weigh();
    const S = node.get(t.sink).port;
    /** The chain that comes to the node `from` by its line `k` ({ node, edge }): its nodes and edges against the flow, the chains that join it. */
    const chainOf = (from, k) => {
      const b = best.get(k.node);
      if (!b) return null;
      const ch = { from, nodes: [from, k.node], edges: [k.edge], d: b.d, leaf: b.leaf, kids: [] };
      let id = k.node;
      for (;;) {
        const ks = kids.get(id) || [];
        if (!ks.length) break;
        const via = best.get(id).via;
        for (const x of ks) if (x !== via && best.get(x.node)) ch.kids.push({ at: id, k: x });
        ch.nodes.push(via.node);
        ch.edges.push(via.edge);
        id = via.node;
      }
      ch.kids = ch.kids
        .map(x => ({ at: x.at, ch: chainOf(x.at, x.k) }))
        .sort((p, q) => q.ch.d - p.ch.d || p.ch.leaf - q.ch.leaf);
      ch.id = 'k' + ch.leaf;
      if (press) {
        ch.d = C.dn.get(ch.edges[0]);
      }
      ch.Q = ch.nodes.map(x => node.get(x).p);
      // the line this one runs beside (a pair) is followed instead of the drawn one
      if (press && g.ways) ch.way = pwBeside(ch, g.ways.get(ch.leaf));
      return ch;
    };
    /** The line of the outlets that are left with the branches on it, or null. */
    const mainOf = () => {
      // several lines may come to the port of the sink itself: the largest one takes it, the others join it at its first segment
      const roots = (kids.get(t.sink) || []).filter(k => best.get(k.node));
      if (!roots.length) return null;
      roots.sort((p, q) => best.get(q.node).d - best.get(p.node).d || best.get(q.node).L - best.get(p.node).L);
      const main = chainOf(t.sink, roots[0]);
      for (const k of roots.slice(1)) main.kids.push({ at: t.sink, ch: chainOf(t.sink, k) });
      return main;
    };
    const drawn = new Map(),
      note = ch => {
        drawn.set(ch.leaf, ch);
        ch.kids.forEach(k => note(k.ch));
      };
    const whole = mainOf();
    if (!whole) return;
    note(whole);
    // the axis of a riser: the tee is chosen by the solver — its side and its height within the free places of the riser
    const zTop = Math.ceil(Math.max(0, ...g.nodes.filter(n => n.port && !n.port.sink).map(n => n.port.p[2])));
    const tapsOf =
      S.tapsOf || (R.D.taps && S.ent != null ? (d, k) => R.D.taps(S.ent, d, S.p[2], k, o.live, zTop) : null);
    // as it is drawn; where a branch does not go so — once more with this branch laid first, by its own tee
    const keep = { ...out, ...Object.fromEntries(OUT.map(k => [k, out[k].slice()])) };
    let res = null;
    const again = early => {
      for (const k of OUT) out[k] = keep[k].slice();
      only = null;
      return lay(early);
    };
    const grab = (x, early) => ({ ...x, early, got: Object.fromEntries(OUT.map(k => [k, out[k]])) });
    for (const early of [false, true]) {
      if (early && (!res.lost.size || !tapsOf || out.tries - C.base > ROUTE.all || leavesOf(whole).length < 2)) break;
      const list = early ? [...res.lost.keys()].filter(x => drawn.get(x) !== whole) : [];
      const x = yield* again(list);
      if (!res || x.lost.size < res.lost.size) res = grab(x, list);
    }
    // it is assembled: is there a nearer and a simpler way — other lines for the branches, the ways round of the grid; the better of the two answers is taken
    if (!press && out.tries < ROUTE.all && res.got.chains.some(c => c.ok && c.shift > ROUTE.far)) {
      C.better = out.tries + ROUTE.better;
      C.base = out.tries;
      for (const early of res.early.length ? [[], res.early] : [[]]) {
        const x = yield* again(early);
        const less = x.lost.size - res.lost.size;
        if (less < 0 || (!less && x.cost < res.cost - 1)) res = grab(x, early);
      }
      C.better = 0;
    }
    Object.assign(out, res.got);
    tell(res.lost);
    return;

    /** Lays the lines of the tree: first the outlets `early` each by its own tee, then the rest as it is drawn; returns what is lost: Map(outlet → { key, probs } | null). */
    function* lay(early) {
      const start = { ...S, own: S.own || null };
      const st = { bodies: [] };
      let used = false;
      // what is not assembled as it is drawn: the branch goes to the riser by itself, by its own tee; a line without its largest outlet is laid for the rest
      let cost = 0;
      const lost = new Map(),
        alone = new Set(),
        all = leavesOf(whole);
      const queue = early.map(x => [x]);
      queue.push(all.filter(x => !early.includes(x)));
      only = new Set(queue.shift());
      if (early.length) used = true;
      weigh();
      for (let main = mainOf(); main; ) {
        const taps = S.tapsOf || used ? (tapsOf ? tapsOf(main.d, out.taps) : []) : [start];
        let left;
        if (!taps.length) {
          const pr = {
            code: 'tap',
            edges: [main.edges[0]],
            p: S.p,
            msg: `На стояке нет места для тройника с отводом Ø${main.d}`,
            hint: 'сдвиньте соседние тройники или ревизию стояка'
          };
          if (!lost.has(main.leaf)) lost.set(main.leaf, { key: '', probs: [pr] });
          alone.add(main.leaf);
          left = leavesOf(main).filter(x => x !== main.leaf);
        } else {
          let r = yield* layChain(main, taps, st, null);
          // the port of the riser it is drawn to does not suit: another tee of the same riser, at another height or side
          if (!r.ok && !S.tapsOf && !used && tapsOf) {
            const more = tapsOf(main.d, out.taps);
            const q = more.length ? yield* layChain(main, more, st, null) : r;
            if (q.ok) r = q;
          }
          left = [];
          emit(r, left, lost);
          if (r.ok) {
            cost += r.cost;
            st.bodies = r.st.bodies;
            used = true;
            for (const id of left) if (!lost.has(id)) lost.set(id, null);
          } else alone.add(main.leaf);
        }
        const next = left.filter(x => !alone.has(x));
        if (queue.length) {
          only = new Set([...next, ...queue.shift()]);
          used = false;
        } else only = new Set(next);
        if (!only.size || out.tries - C.base > ROUTE.all * 1.5) {
          for (const id of left) if (!lost.has(id)) lost.set(id, null);
          break;
        }
        weigh();
        main = mainOf();
      }
      for (const x of [...lost.keys()]) if (out.chains.some(c => c.ok && c.id === 'k' + x)) lost.delete(x);
      return { lost, cost };
    }
    /** Writes the lines that are not assembled and their reasons to the answer. */
    function tell(lost) {
      const did = new Set(out.chains.filter(c => c.ok).flatMap(c => c.edges)),
        ok = new Set(out.chains.filter(c => c.ok).map(c => c.id));
      for (const [leaf, x] of lost) {
        if (ok.has('k' + leaf)) continue;
        const ch = drawn.get(leaf);
        const edges = ch.edges.filter(e => !did.has(e));
        out.chains.push({ id: ch.id, key: (x && x.key) || '', ok: false, edges, all: edges });
        if (x) out.probs.push(...x.probs);
        else
          out.probs.push({
            code: 'parent',
            edges: edges.length ? edges : ch.edges.slice(-1),
            p: node.get(ch.from).p,
            msg: 'Ответвление не собрано: линия, к которой оно подходит, не собралась',
            hint: 'сначала исправьте её'
          });
      }
    }
  }
  /** The outlets of a chain and of the chains that join it. */
  function leavesOf(ch) {
    return [ch.leaf, ...ch.kids.flatMap(k => leavesOf(k.ch))];
  }

  /** Writes the result of a chain and of the chains on it to the answer; left — the outlets that are not assembled are added to it, lost — their reasons: Map(outlet → { key, probs }). */
  function emit(r, left, lost) {
    if (!r.ok) {
      // of two reasons of the height the one nearer to a success is told
      const was = lost.get(r.ch.leaf),
        mm = x => (x && x.probs[0] && x.probs[0].code === 'height' ? x.probs[0].mm : null);
      const next = { key: r.key, probs: r.probs };
      lost.set(r.ch.leaf, mm(was) != null && (mm(next) == null || mm(was) <= mm(next)) ? was : next);
      left.push(...leavesOf(r.ch));
      return;
    }
    out.parts.push(...r.parts);
    out.links.push(...r.links);
    out.ext.push(...r.ext);
    for (const x of r.ext) if (x.to.tap) out.taps.push({ ent: x.to.ent, tap: x.to.tap, z: x.to.tap.z });
    out.chains.push({
      id: r.ch.id,
      key: r.key,
      memo: r.memo,
      ok: true,
      shift: r.shift,
      far: r.far,
      d: r.ch.d,
      edges: r.ch.edges,
      soft: r.soft
    });
    // the second line of a pair has no drawn line of its own to be far from
    if (r.shift > ROUTE.far && !r.ch.way)
      out.notes.push({
        code: 'far',
        msg: `Путь сдвинут на ${rwMm(r.shift)} мм`,
        mm: r.shift,
        p: r.farP,
        to: r.farQ,
        edges: [r.farE]
      });
    o.ok = Math.max(o.ok || 0, out.chains.filter(c => c.ok).length);
    for (const s of r.soft) out.notes.push({ code: 'soft', msg: s.msg, what: s.what, p: s.p, edges: [s.e] });
    for (const k of r.kids) emit(k, left, lost);
  }
  /**
   * Lays a chain: starts — the ports it may begin at ([{ p, d, dn, u, t: [lo, hi], tee … }]), st — what is laid already, par — the chain it joins.
   * Returns { ok, ch, key, parts, links, ext, shift, far, soft, kids, memo } or { ok: false, ch, probs }.
   */
  function* layChain(ch, starts, st, par) {
    const rd = R.dn(ch.d);
    const leaf = node.get(ch.leaf).port;
    const mine = fixed
      .filter(f => ch.edges.includes(f.edge))
      .sort((a, b) => ch.edges.indexOf(a.edge) - ch.edges.indexOf(b.edge) || a.s - b.s);
    const S0 = starts[0];
    const key = JSON.stringify([
      asmR3(S0.p),
      S0.dn,
      ch.d,
      ch.Q.map(asmR3),
      asmR3(leaf.p),
      asmR6(leaf.d),
      starts.length,
      ch.kids.map(k => [node.get(k.at).p.map(Math.round), k.ch.d]),
      mine.map(f => [f.part.id, f.part.p, f.part.prm]),
      ...(press
        ? [ch.edges.map(e => C.dn.get(e)), ch.kids.map(k => C.dn.get(k.ch.edges[0])), o.turns || '', ch.way || 0]
        : [])
    ]);
    const fail = probs => {
      failed.set(ch.id, (failed.get(ch.id) || 0) + 1);
      return { ok: false, ch, key, probs, d: ch.d };
    };
    if (!press && S0.dn < ch.d)
      return fail([
        {
          code: 'dn',
          edges: [ch.edges[0]],
          p: S0.p,
          mm: S0.dn,
          need: ch.d,
          msg: `Линия Ø${ch.d} приходит в раструб Ø${S0.dn} («${S0.n || 'ответвление'}»): по ходу стока диаметр не уменьшается`,
          hint: `поставьте на стояке тройник с отводом Ø${ch.d}`
        }
      ]);
    if (mine.length) return yield* layFixed(ch, starts, st, mine, key);
    const old = o.old && o.old.get(ch.id);
    let best = null,
      why = null;
    // a branch that comes too high asks the line to go lower by what it lacks: laid again, twice at most
    const low = new Map();
    let tried = 0;
    const near = r => r.shift <= ROUTE.far && r.kids.every(k => k.ok && near(k));
    const lack = r => r.kids.find(k => !k.ok && k.probs[0] && k.probs[0].code === 'height');
    for (const pass of ['drawn', 'sides', 'low', 'low']) {
      if (pass === 'sides' && par) continue;
      const wide = pass === 'sides';
      const zmax = (press ? [] : ch.kids).map(k => ({
        p: node.get(k.at).p,
        at: k.at,
        z: roomZ(k.ch) - (low.get(k.ch.leaf) || 0),
        src: fallsOf(k.ch),
        low: low.get(k.ch.leaf) || 0
      }));
      const memo = pass === 'drawn' && old && old.key === key ? old.memo : null;
      const found = yield* search(C, ch, rd, starts, leaf, st, zmax, memo, par, wide);
      if (!found.list.length) {
        why = why || found.why;
        if (!best) break;
        continue;
      }
      let more = false;
      const was = best;
      for (const c of found.list.slice(0, { drawn: 5, sides: 8, low: 3 }[pass])) {
        const r = yield* withKids(ch, c, st);
        r.key = key;
        if (!best || r.lost < best.lost || (r.lost === best.lost && r.cost < best.cost)) best = r;
        // everything is assembled: the next lines are tried while the way is not a near one — the branches count with it
        if (!best.lost && (!(C.better > out.tries) || near(best) || (!wide && ++tried > 3))) break;
        if (r.lost && !wide && (hopeless(r) || lack(r))) break;
      }
      if (!best.lost || out.tries - C.base > ROUTE.all) break;
      if (pass === 'low' && best === was) break;
      for (const k of best.kids)
        if (!k.ok && k.probs[0] && k.probs[0].code === 'height') {
          low.set(k.ch.leaf, (low.get(k.ch.leaf) || 0) + k.probs[0].mm + 8);
          more = true;
        }
      if (!more && pass !== 'drawn') break;
    }
    if (best && best.none) return fail([noChange(ch, leaf)]);
    return best || fail([why]);
  }
  /** The reason «no place for a change of the diameter» of the chain ch. */
  function noChange(ch, leaf) {
    return {
      code: 'short',
      edges: ch.edges.slice(-1),
      p: leaf.p,
      msg: `«${leaf.n || 'Вывод'}»: на линии нет прямого участка для перехода диаметра`,
      hint: 'удлините прямой участок или задайте всей ветви один диаметр'
    };
  }
  /** The outlets of a chain and of those that join it with their least slopes and the least vertical piece with its two elbows: [{ p, s, drop }]. */
  function fallsOf(ch) {
    const lg = R.dn(ch.d).legs,
      e = lg[87.5] || lg[90] || lg[45];
    return [
      { p: node.get(ch.leaf).port.p, s: R.D.gravity ? R.D.smin(ch.d) : 0, drop: e.a + e.b + 6 },
      ...ch.kids.flatMap(k => fallsOf(k.ch))
    ];
  }
  /** The largest height a line may have at the junction for the chain ch to fall to it (by the length drawn), mm. */
  function roomZ(ch) {
    const s = R.D.gravity ? R.D.smin(ch.d) : 0;
    let L = 0;
    for (let i = 0; i + 1 < ch.Q.length; i++) L += Math.hypot(ch.Q[i + 1][0] - ch.Q[i][0], ch.Q[i + 1][1] - ch.Q[i][1]);
    let z = node.get(ch.leaf).port.p[2] - s * L;
    for (const k of ch.kids) z = Math.min(z, roomZ(k.ch));
    return z;
  }

  /** Puts the chains that join the candidate c of the chain ch on it; returns the result of the chain with them (lost — how many are not assembled). */
  function* withKids(ch, c, st) {
    const spans = c.f.lay.seg.map((s, i) => (c.T.pipe[i] ? [{ a: 0, b: rtLen(asmSub(s.b, s.a)) }] : []));
    const me = { ch, c, tees: [], spans };
    const st2 = { bodies: [...st.bodies, ...c.bodies.map(b => ({ ...b, ch }))] };
    const kids = [];
    let lost = 0,
      cost = c.cost;
    for (const k of ch.kids) {
      const starts = teesOf(C, me, k, node.get(k.at).p);
      const r = starts.length
        ? yield* layChain(k.ch, starts, st2, me)
        : {
            ok: false,
            ch: k.ch,
            key: '',
            probs: [rwNoRoom(C, me, k, node.get(k.at).p)]
          };
      kids.push(r);
      if (!r.ok) {
        lost += 1 + k.ch.kids.length;
        continue;
      }
      lost += r.lost;
      cost += r.cost;
      // the tee takes its place on the line
      const s = r.c0.start,
        t = r.t0;
      me.tees.push({ i: s.i, t, tee: s.tee, w: s.w, id: 't' + k.ch.leaf });
      const list = me.spans[s.i],
        j = list.findIndex(q => t >= q.a - 0.01 && t + s.tee.len <= q.b + 0.01);
      const q = list[j];
      list.splice(j, 1, { a: q.a, b: t }, { a: t + s.tee.len, b: q.b });
      st2.bodies.push(...r.st.bodies.slice(st2.bodies.length));
    }
    const parts = press ? pwBuild(C, me) : buildParts(me);
    // a change of the diameter has found no place on the way
    if (!parts) return { ok: false, ch, lost: Infinity, cost, kids, probs: [], none: true };
    return {
      ok: true,
      ch,
      lost,
      cost,
      kids,
      ...parts,
      c0: c,
      t0: c.start.t ? c.f.x.t : 0,
      st: st2,
      shift: c.shift,
      farP: c.farP,
      farQ: c.farP ? rwNearOn(c.farP, ch.Q) : null,
      farE: c.farP ? rwEdgeAt(ch, c.farP) : ch.edges[0],
      soft: rwSoft(ch, c),
      memo: c.memo || { T: plainT(c.T), start: c.start.id || '', t: c.t }
    };
  }
  /** The template as plain data for the next assembly. */
  function plainT(T) {
    return JSON.parse(JSON.stringify({ ...T, lmin: undefined }));
  }

  /** The parts of the chain `me` with the tees that stand on it: { parts, links, ext }. */
  function buildParts(me) {
    const { ch, c } = me,
      lay = c.f.lay,
      rd = R.dn(ch.d);
    const cfg = { parts: [], links: [] };
    let n = 0,
      prev = null;
    const id = k => `${ch.id}_${k}${n++}`;
    const join = (pt, port) => {
      if (prev) cfg.links.push({ a: { part: pt.id, port }, b: { ...prev } });
    };
    const first = { part: null, port: null };
    const put = (pt, inId, outId) => {
      pt.p = asmR3(pt.p);
      pt.r = pt.r.map(asmR6);
      cfg.parts.push(pt);
      join(pt, inId);
      if (!first.part) Object.assign(first, { part: pt.id, port: inId });
      prev = { part: pt.id, port: outId };
    };
    for (const x of c.red.list)
      put(
        routePart(R.kit, x.it, id('r'), x.a, x.p, c.red.d, x.b, Math.abs(c.red.d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]),
        x.a,
        x.b
      );
    /** The pipes from A to B (against the flow), cut from the lengths of the series: whole pipes and a rest that is not shorter than the least piece. */
    const pipe = (A, B) => {
      const lens = R.Y.stock(ch.d),
        all = rtLen(asmSub(B, A)),
        u = asmUnit(asmSub(B, A));
      const pcs = routeCut(R.Y, ch.d, all, rd.dl, rd.lmin);
      let P = A;
      for (const [k, x] of pcs.entries()) {
        const len = x - rd.dl,
          stock =
            lens
              .slice()
              .reverse()
              .find(q => q >= len - 0.01) || lens[0];
        put(
          routePart(
            R.kit,
            R.Y.pipeOf(ch.d, len, stock),
            id('p'),
            'a',
            P,
            u,
            'b',
            Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]
          ),
          'a',
          'b'
        );
        P = k === pcs.length - 1 ? B : asmAt(P, u, x);
      }
    };
    lay.seg.forEach((s, i) => {
      if (c.T.pipe[i]) {
        const u = lay.U[i],
          L = rtLen(asmSub(s.b, s.a));
        let t = 0;
        for (const q of me.tees.filter(x => x.i === i).sort((a, b) => a.t - b.t)) {
          if (q.t - t > 1) pipe(asmAt(s.a, u, t), asmAt(s.a, u, q.t));
          const pt = routePart(R.kit, q.tee.item, q.id, q.tee.in, asmAt(s.a, u, q.t), u, q.tee.br, q.w);
          put(pt, q.tee.in, q.tee.thru);
          t = q.t + q.tee.len;
        }
        if (L - t > 1) pipe(asmAt(s.a, u, t), s.b);
      }
      const b = lay.bend[i];
      if (b) {
        const it = rd.item[b.th],
          ps = R.probe(it);
        put(routePart(R.kit, it, id('e'), ps[0].id, b.a, b.w1, ps[1].id, b.w2), ps[0].id, ps[1].id);
      }
    });
    const leaf = node.get(ch.leaf).port;
    const ext = [];
    const S = c.start;
    if (S.tee) cfg.links.push({ a: { ...first }, b: { part: 't' + ch.leaf, port: S.tee.br } });
    else if (S.own) cfg.links.push({ a: { ...first }, b: { ...S.own } });
    else if (S.tap) ext.push({ ...first, to: { ent: S.ent, port: null, tap: { ...S.tap, z: c.f.x.t } } });
    else if (S.ent != null) ext.push({ ...first, to: { ent: S.ent, port: S.port } });
    if (leaf.own) cfg.links.push({ a: { ...prev }, b: { ...leaf.own } });
    else if (leaf.ent != null) ext.push({ ...prev, to: { ent: leaf.ent, port: leaf.port } });
    for (const pt of cfg.parts) {
      const ps = R.kit.ports(pt);
      const m = [0, 1, 2].map(k => ps.reduce((q, p) => q + p.p[k], 0) / ps.length);
      pt.sk = rwEdgeAt(ch, m);
    }
    return { parts: cfg.parts, links: cfg.links, ext };
  }

  /**
   * A chain with parts changed by hand in it: every such part stays, the chain comes to its end against the riser as to an outlet and goes on from its far end as from a
   * riser. The chains that join it stand on the pieces between, or on the free branch of a tee set by hand.
   */
  function* layFixed(ch, starts, st, mine, key) {
    const leaf = node.get(ch.leaf).port;
    const all = {
      ok: true,
      ch,
      key,
      lost: 0,
      cost: 0,
      kids: [],
      parts: [],
      links: [],
      ext: [],
      shift: 0,
      soft: [],
      memo: null,
      st: { bodies: st.bodies.slice() }
    };
    const kids = ch.kids.slice();
    let S = starts,
      from = 0;
    const cut = (s0, s1) => {
      // the drawn line between two places along it ({ i (segment), p })
      const pts = [];
      if (s0) pts.push(s0.p);
      else pts.push(ch.Q[0]);
      for (let i = (s0 ? s0.i : 0) + 1; i <= (s1 ? s1.i : ch.Q.length - 1); i++) pts.push(ch.Q[i]);
      pts.push(s1 ? s1.p : ch.Q[ch.Q.length - 1]);
      return pts.filter((p, i) => !i || rtLen(asmSub(p, pts[i - 1])) > 1);
    };
    let last = null;
    const steps = [...mine, null];
    for (const f of steps) {
      let to, here;
      let ends = null;
      if (f) {
        const ps = R.kit.ports(f.part);
        // a pressure part has no end against the riser: the one nearer to what is laid already
        const near0 = last ? S[0].p : ch.Q[0],
          a = press ? ps.slice().sort((p, q) => rtLen(asmSub(p.p, near0)) - rtLen(asmSub(q.p, near0)))[0] : ps[0],
          far = ps.slice(1).sort((p, q) => asmDot(p.d, a.d) - asmDot(q.d, a.d))[0];
        ends = { a, far, rest: ps.filter(q => q !== a && q !== far) };
        here = {
          i: ch.edges.indexOf(f.edge),
          p: rwNearOn(a.p, [ch.Q[ch.edges.indexOf(f.edge)], ch.Q[ch.edges.indexOf(f.edge) + 1]])
        };
        // the fixture the chain goes to stays no obstacle for the piece before the part
        to = {
          host: leaf.ent,
          p: a.p,
          d: a.d,
          dn: a.pd,
          own: { part: f.part.id, port: a.id },
          n: 'деталь, изменённая вручную'
        };
      } else {
        to = leaf;
        here = null;
      }
      // the part stands right at a place the chain may start from: at the port, or at a tee that slides along its line (along a riser) to it
      const right = rightAt(S, to);
      if (!right) {
        const Q = cut(last, here);
        if (Q.length < 2) Q.push(to.p);
        const sub1 = {
          ...ch,
          id: ch.id + (from ? 'm' + from : ''),
          Q,
          kids: [],
          edges: ch.edges.slice(last ? last.i : 0, (here ? here.i : ch.edges.length - 1) + 1)
        };
        // the pieces between take the branches whose junction is nearer to them than to the parts set by hand
        sub1.kids = kids.filter(
          k =>
            rwDist(node.get(k.at).p, Q) < 60 &&
            !(f && ends.rest.length && rtLen(asmSub(node.get(k.at).p, ends.a.p)) < 400)
        );
        const r = yield* laySub(sub1, S, to, all.st);
        if (!r.ok) {
          for (const p of r.probs)
            p.msg = `Не собрать вокруг детали, изменённой вручную: ${p.msg.charAt(0).toLowerCase()}${p.msg.slice(1)}`;
          return { ok: false, ch, key, probs: r.probs, d: ch.d };
        }
        for (const k of sub1.kids) kids.splice(kids.indexOf(k), 1);
        all.parts.push(...r.parts);
        all.links.push(...r.links);
        all.ext.push(...r.ext);
        all.kids.push(...r.kids);
        all.lost += r.lost;
        all.cost += r.cost;
        all.soft.push(...r.soft);
        if (r.shift > all.shift) Object.assign(all, { shift: r.shift, farP: r.farP, farQ: r.farQ, farE: r.farE });
        all.st = r.st;
        if (!all.c0) Object.assign(all, { c0: r.c0, t0: r.t0 });
      } else {
        const s = right.s;
        const me = f ? { part: f.part.id, port: ends.a.id } : null;
        if (me && s.tee) {
          all.links.push({ a: me, b: { part: 't' + ch.leaf, port: s.tee.br } });
          Object.assign(all, { c0: { start: s }, t0: right.t });
        } else if (me && s.own) all.links.push({ a: me, b: { ...s.own } });
        else if (me && s.tap) all.ext.push({ ...me, to: { ent: s.ent, port: null, tap: { ...s.tap, z: right.t } } });
        else if (me && s.ent != null) all.ext.push({ ...me, to: { ent: s.ent, port: s.port } });
        else if (!me && s.own && leaf.ent != null) all.ext.push({ ...s.own, to: { ent: leaf.ent, port: leaf.port } });
      }
      if (!f) break;
      all.kept = [...(all.kept || []), f.part.id];
      S = [
        {
          p: ends.far.p,
          d: ends.far.d,
          dn: ends.far.pd,
          own: { part: f.part.id, port: ends.far.id },
          n: 'деталь, изменённая вручную'
        }
      ];
      // the free branch of a tee set by hand takes the nearest chain
      for (const q of ends.rest) {
        const k = kids
          .slice()
          .sort((x, y) => rtLen(asmSub(node.get(x.at).p, q.p)) - rtLen(asmSub(node.get(y.at).p, q.p)))[0];
        if (!k || rtLen(asmSub(node.get(k.at).p, q.p)) > 600) continue;
        kids.splice(kids.indexOf(k), 1);
        const r = yield* layChain(
          k.ch,
          [{ p: q.p, d: q.d, dn: q.pd, own: { part: f.part.id, port: q.id }, n: 'деталь, изменённая вручную' }],
          all.st,
          null
        );
        all.kids.push(r);
        if (!r.ok) all.lost += 1 + k.ch.kids.length;
        else all.st = r.st;
      }
      last = here;
      from++;
    }
    for (const k of kids) {
      all.lost++;
      all.kids.push({
        ok: false,
        ch: k.ch,
        key: '',
        probs: [
          {
            code: 'room',
            edges: [k.ch.edges[0]],
            p: node.get(k.at).p,
            msg: 'Ответвлению нет места: рядом детали, изменённые вручную',
            hint: 'сдвиньте врезку или верните деталь автоматической'
          }
        ]
      });
    }
    return all;
  }
  /** The start of the list S that meets the end `to` head to head without a piece between: { s, t (its slide) } or null. */
  function rightAt(S, to) {
    for (const s of S) {
      if (
        s.dn !== to.dn ||
        rtAngle(
          s.d,
          to.d.map(v => -v)
        ) > R.D.tol
      )
        continue;
      let t = 0,
        p = s.p;
      if (s.t) {
        t = asmDot(asmSub(to.p, s.p), s.u);
        const q = (s.ts || [s.t]).find(x => t >= x[0] - 0.5 && t <= x[1] + 0.5);
        if (!q) continue;
        p = asmAt(s.p, s.u, t);
      }
      if (rtLen(asmSub(to.p, p)) < 1) return { s, t };
    }
    return null;
  }
  /** Lays a piece of a chain between two parts set by hand (its own end instead of the outlet). */
  function* laySub(ch, starts, to, st) {
    const rd = R.dn(ch.d);
    const keep = node.get(ch.leaf);
    node.set(ch.leaf, { ...keep, port: to });
    try {
      const zmax = (press ? [] : ch.kids).map(k => ({
        p: node.get(k.at).p,
        at: k.at,
        z: roomZ(k.ch),
        src: fallsOf(k.ch),
        low: 0
      }));
      const f = yield* search(C, ch, rd, starts, to, st, zmax, null, null);
      if (!f.list.length) return { ok: false, ch, probs: [f.why] };
      let best = null;
      for (const c of f.list.slice(0, 4)) {
        const r = yield* withKids(ch, c, st);
        if (!best || r.lost < best.lost) best = r;
        if (!best.lost) break;
      }
      return best;
    } finally {
      node.set(ch.leaf, keep);
    }
  }
}
