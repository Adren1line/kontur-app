// The graph of a sketched route (assembly/asm-route-parts.js routeTree): the way of the flow is found from the ports; an open end, a ring, two outlets, no outlet are named with their place
// and with what to do; the reasons with numbers: a line that narrows along the flow, a DN the series has no pipes of.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const src = (p, dn = 50) => ({ sink: false, p, d: [0, -1, 0], dn, n: 'Прибор', ent: 1, port: 'k' });
    const snk = (p, dn = 110) => ({ sink: true, p, d: [1, 0, 0], dn, n: 'Стояк', ent: 2, port: 'b' });
    const N = (id, p, port) => ({ id, p, ...(port ? { port } : {}) });
    const E = (id, a, b) => ({ id, a, b });
    const line = [N(1, [0, 0, 0], snk([0, 0, 0])), N(2, [2000, 0, 50]), N(3, [2000, 1500, 90], src([2000, 1500, 90]))];
    const t = routeTree({ nodes: line, edges: [E('a', 1, 2), E('b', 2, 3)] });
    ok(t.trees.length === 1 && !t.probs.length && t.trees[0].sink === 1, 'a plain line falls to the riser');
    ok(t.trees[0].up.get(3).node === 2 && t.trees[0].up.get(2).edge === 'a', 'the way of the flow by the nodes');
    const ring = routeTree({
      nodes: [...line, N(4, [3000, 0, 60])],
      edges: [E('a', 1, 2), E('b', 2, 3), E('c', 2, 4), E('d', 4, 3)]
    });
    ok(ring.probs[0].code === 'loop' && ring.probs[0].edges.length === 1, 'a ring: one segment is named');
    const two = routeTree({
      nodes: [...line, N(5, [4000, 0, 0], { ...snk([4000, 0, 0]), n: 'Ст К1-2' })],
      edges: [E('a', 1, 2), E('b', 2, 3), E('c', 2, 5)]
    });
    ok(two.probs[0].code === 'two' && /Ст К1-2/.test(two.probs[0].msg), 'two outlets: ' + JSON.stringify(two.probs));
    const none = routeTree({ nodes: line.map(n => (n.id === 1 ? N(1, n.p) : n)), edges: [E('a', 1, 2), E('b', 2, 3)] });
    ok(
      none.probs[0].code === 'nosink' && /Направление стока не определяется/.test(none.probs[0].msg),
      'no outlet is said'
    );
    // the reasons of the solver over the graph
    const R = routeSeries(asmSys('polokal')),
      env = { walls: [], prisms: [], caps: [], slab: null };
    const open = routeSolve(
      R,
      { nodes: [...line, N(6, [1000, 900, 60])], edges: [E('a', 1, 2), E('b', 2, 3), E('c', 2, 6)] },
      env
    );
    ok(
      open.probs.some(p => p.code === 'open' && p.edges[0] === 'c' && p.p[0] === 1000),
      'an open end with its segment and its place'
    );
    ok(
      open.chains.some(c => c.ok) && open.parts.length,
      'the rest of the sketch is assembled: ' + JSON.stringify(open.probs.map(p => p.msg))
    );
    const narrow = routeSolve(
      R,
      {
        nodes: [N(1, [0, 0, 0], snk([0, 0, 0], 50)), line[1], N(3, line[2].p, src(line[2].p, 110))],
        edges: [E('a', 1, 2), E('b', 2, 3)]
      },
      env
    );
    ok(
      /Линия Ø110 приходит в раструб Ø50/.test(narrow.probs[0].msg),
      'the line does not narrow: ' + narrow.probs[0].msg
    );
    const dn = routeSolve(
      R,
      { nodes: [line[0], line[1], N(3, line[2].p, src(line[2].p, 32))], edges: [E('a', 1, 2), E('b', 2, 3)] },
      env
    );
    ok(/Ø32 — таких труб в серии нет/.test(dn.probs[0].msg), 'a DN the series has not: ' + dn.probs[0].msg);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
  process.exit();
}, 0);
