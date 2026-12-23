// What «Собрать» does before it gives up (assembly/asm-route.js, asm-route-guide.js) in an empty room: a long body across the way is gone round on the grid however far, past everything first; what can be
// cut (furniture, a tray) is passed through only when there is no other way, with its name in the remark; a line does not leave the building; a place under a body on legs is free; the lines come by
// portions and to the same answer; a tee of the riser may look to eight sides.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const Y = asmSys('polokal'),
      R = routeSeries(Y);
    const env = o => ({ walls: [], prisms: [], caps: [], slab: null, ...o });
    const box = (id, n, x0, y0, x1, y1, z0, z1, soft) => ({
      id,
      n,
      poly: [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1]
      ],
      z0,
      z1,
      soft: !!soft
    });
    const g = () => ({
      nodes: [
        { id: 1, p: [0, 0, 0], port: { sink: true, p: [0, 0, 0], d: [1, 0, 0], dn: 50, n: 'Ст', ent: 99, port: 'b' } },
        { id: 2, p: [3000, 0, 60] },
        {
          id: 3,
          p: [3000, 1500, 200],
          port: { sink: false, p: [3000, 1500, 200], d: [0, -1, 0], dn: 50, n: 'Раковина', ent: 1, port: 'k' }
        }
      ],
      edges: [
        { id: 'a', a: 1, b: 2 },
        { id: 'b', a: 2, b: 3 }
      ]
    });
    const cfg = r => ({ parts: r.parts, links: r.links, ext: r.ext, sys: 'polokal', p: P(0, 0), z: 0, rot: 0 });
    const free = (r, e) =>
      asmBodies(cfg(r)).every(b => !routeHits({ a: b.a, b: b.b, r: b.r }, e, new Set()).some(h => !h.soft));
    // --- 1. a wall of bodies across the way: 1,1 m to one side, no end to the other
    const block = box(7, 'Шахта', 1400, -5000, 1700, 1100, -500, 3000);
    const e1 = env({ prisms: [block] });
    const r1 = routeSolve(R, g(), e1);
    ok(!r1.probs.length && r1.chains[0].shift > 700, 'gone round: ' + r1.probs.map(p => p.msg));
    ok(free(r1, e1), 'nothing goes into the body');
    ok(
      r1.notes.some(n => n.code === 'far' && n.mm > 700),
      'the shift is said'
    );
    // --- 2. closed from both sides by what can be cut: through it, with its name
    const shut = env({ prisms: [box(8, 'Кухня', 1400, -9000, 1700, 9000, -500, 3000, true)] });
    const r2 = routeSolve(R, g(), shut);
    ok(!r2.probs.length, 'assembled through the furniture: ' + r2.probs.map(p => p.msg));
    ok(
      r2.notes.some(n => n.code === 'soft' && /через «Кухня»: нужен вырез или короб/.test(n.msg)),
      'the remark: ' + r2.notes.map(n => n.msg)
    );
    // the same, but there is a passage: the furniture is not touched
    const door = env({
      prisms: [
        box(8, 'Кухня', 1400, -9000, 1700, 500, -500, 3000, true),
        box(9, 'Кухня', 1400, 800, 1700, 9000, -500, 3000, true)
      ]
    });
    const r3 = routeSolve(R, g(), door);
    ok(!r3.probs.length && !r3.notes.some(n => n.code === 'soft'), 'by the passage: ' + r3.notes.map(n => n.msg));
    // --- 3. on legs: the place under it is free
    const legs = env({ prisms: [box(8, 'Кухня', 1400, -9000, 1700, 9000, 150, 3000, true)] });
    const r4 = routeSolve(R, g(), legs);
    ok(!r4.probs.length && !r4.notes.some(n => n.code === 'soft'), 'under the legs');
    // --- 4. no way: a hard body from edge to edge — the reason names it; the building ends before the way round
    const wall = env({ prisms: [box(8, 'Ригель', 1400, -9000, 1700, 9000, -3000, 3000)] });
    const r5 = routeSolve(R, g(), wall);
    ok(
      r5.probs.length === 1 && r5.probs[0].code === 'clash' && /Ригель/.test(r5.probs[0].msg),
      JSON.stringify(r5.probs)
    );
    const hull = [
      [-300, -400],
      [3400, -400],
      [3400, 1800],
      [-300, 1800]
    ];
    const south = box(7, 'Шахта', 1400, -395, 1700, 5000, -500, 3000);
    const r6 = routeSolve(R, g(), env({ prisms: [south], hull }));
    ok(r6.probs.length === 1, 'not round through the street');
    ok(
      !routeSolve(R, g(), env({ prisms: [south] })).probs.length,
      'without the outline of the building it would go there'
    );
    // --- 5. by portions: the same answer
    const it = routeSteps(R, g(), env({ prisms: [block] }), {});
    let n = 0,
      s = it.next();
    for (; !s.done; s = it.next()) n++;
    ok(n > 3 && JSON.stringify(s.value.parts) === JSON.stringify(r1.parts), 'the same by portions: ' + n);
    // --- 6. the sides of the tee of a riser
    window.__legacySample = false;
    sample('villa');
    documentState.docVer++;
    const rz = S.ents.find(rsIs);
    const T = Y.route.taps(rz.id, 110, -80, []);
    ok(new Set(T.map(t => t.tap.dir)).size === 8, 'eight sides: ' + [...new Set(T.map(t => t.tap.dir))]);
    const t = T.find(x => x.tap.dir === 'backright');
    const pn = Y.route.tapSet(rz.id, t.tap, t.ts[0][0]);
    documentState.docVer++;
    const w = asmPortsW(byId(rz.id)).find(q => q.part + ':' + q.id === pn);
    ok(
      w && Math.hypot(w.p[0] - t.p[0], w.p[1] - t.p[1]) < 1 && rtAngle(w.d, t.d) < 0.5,
      'the tee stands as it was offered'
    );
    ok(!asmChecks(byId(rz.id)).some(c => c.sev === 'bad'), 'the riser is whole');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
  process.exit();
}, 0);
