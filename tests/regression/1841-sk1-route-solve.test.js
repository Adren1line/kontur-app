// The solver of a sketched route (assembly/asm-route.js) in an empty room: both ends in their ports, the slope 1/D, a turn of 90° by two elbows 45°, a wall — the axis at the clamp of the
// series from its face however shaky the line, a column on the way — the line goes round it, a way moved farther than 150 mm is marked, a line without height — the reason with the number, a branch by a tee.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const Y = asmSys('polokal'),
      kit = Y.kit,
      R = routeSeries(Y);
    const env = o => ({ walls: [], prisms: [], caps: [], slab: null, ...o });
    const src = (p, d, dn = 50, ent = 1) => ({ sink: false, p, d, dn, n: 'Раковина', ent, port: 'k' });
    const snk = (p, d, dn = 50) => ({ sink: true, p, d, dn, n: 'Ст К1-1', ent: 99, port: 'b' });
    const G = (pts, a, b) => ({
      nodes: pts.map((p, i) => ({
        id: i + 1,
        p,
        ...(i === 0 ? { port: a } : i === pts.length - 1 ? { port: b } : {})
      })),
      edges: pts.slice(1).map((p, i) => ({ id: 'e' + (i + 1), a: i + 1, b: i + 2 }))
    });
    const cfg = r => ({ parts: r.parts, links: r.links, ext: r.ext, sys: 'polokal', p: P(0, 0), z: 0, rot: 0 });
    /** The gaps and the turns of all the joints and of both ends. */
    const check = (r, g, tag) => {
      ok(!r.probs.length, tag + ': ' + r.probs.map(p => p.msg));
      for (const e of asmLinkEnds(kit, cfg(r))) {
        ok(Math.hypot(...asmSub(e.qa.p, e.qb.p)) < 0.1, tag + ': a joint stands apart');
        ok(180 - rtAngle(e.qa.d, e.qb.d) <= R.D.tol + 0.01, tag + ': a joint is turned over the play of a socket');
        ok(asmJointOf(e.qa, e.qb).st === 'ok', tag + ': a joint of the series');
      }
      for (const x of r.ext) {
        const q = kit.ports(asmPart(cfg(r), x.part)).find(q => q.id === x.port),
          n = g.nodes.find(n => n.port && n.port.ent === x.to.ent).port;
        ok(
          Math.hypot(...asmSub(q.p, n.p)) < 0.1 && 180 - rtAngle(q.d, n.d) <= R.D.tol + 0.01,
          tag + ': an end is in its port'
        );
      }
      ok(!pkmChecks(kit, cfg(r)).length, tag + ': ' + pkmChecks(kit, cfg(r)).map(c => c.msg));
      ok(!asmClash(cfg(r)).length, tag + ': the parts do not meet');
      ok(
        r.parts.filter(p => p.k === 'run').every(p => p.prm.len >= 94.9),
        tag + ': no pipe under the least piece'
      );
    };
    const flow = p => libModelInfo(p.prm.rec).meta.ang;
    // --- 1. a shaky way with one turn: the riser looks along +x, the outlet along −y
    const g1 = G(
      [
        [0, 0, 0],
        [900, 60, 30],
        [2100, -70, 60],
        [1950, 800, 40],
        [2000, 1500, 120]
      ],
      snk([0, 0, 0], [1, 0, 0]),
      src([2000, 1500, 120], [0, -1, 0])
    );
    const r1 = routeSolve(R, g1, env());
    check(r1, g1, 'one turn');
    ok(
      r1.parts.filter(p => p.k === 'lib').every(p => flow(p) <= 67.5),
      'no elbow of 87,5° on a level line'
    );
    ok(r1.chains[0].shift < 150 && !r1.notes.length, 'the way is the one drawn: ' + r1.chains[0].shift);
    ok(JSON.stringify(r1) === JSON.stringify(routeSolve(R, g1, env())), 'the same answer for the same sketch');
    ok(
      r1.parts.every(p => /^e\d$/.test(p.sk)),
      'every part knows its segment'
    );
    // --- 2. along a wall: the face at y = 300, the clamp of the series holds the axis
    const wall = {
      id: 5,
      n: 'Стена',
      a: [-500, 350],
      u: [1, 0],
      nn: [0, 1],
      L: 4000,
      y0: -50,
      y1: 50,
      z0: 0,
      z1: 2700,
      framed: false
    };
    const g2 = G(
      [
        [0, 0, 0],
        [350, 60, 10],
        [500, 200, 20],
        [1500, 285, 40],
        [2500, 170, 60],
        [2600, -900, 140]
      ],
      snk([0, 0, 0], [1, 0, 0]),
      src([2600, -900, 140], [0, 1, 0])
    );
    const r2 = routeSolve(R, g2, env({ walls: [wall] }));
    check(r2, g2, 'along the wall');
    const along = r2.parts
      .filter(p => p.k === 'run' && Math.abs(p.r[2][0]) > 0.99 && p.prm.len > 400)
      .sort((a, b) => b.prm.len - a.prm.len)[0];
    ok(
      along && Math.abs(300 - along.p[1] - R.D.gap(50)) < 12,
      'the axis stands off the face by the clamp ' + R.D.gap(50) + ': ' + (along && 300 - along.p[1])
    );
    // --- 3. a column on the way: round it
    const col = {
      id: 7,
      n: 'Колонна',
      poly: [
        [1000, -60],
        [1200, -60],
        [1200, 140],
        [1000, 140]
      ],
      z0: 0,
      z1: 3000
    };
    const r3 = routeSolve(R, g1, env({ prisms: [col] }));
    check(r3, g1, 'round the column');
    for (const b of asmBodies(cfg(r3)))
      ok(
        !routeHits({ a: b.a, b: b.b, r: b.r, pipe: true }, env({ prisms: [{ ...col }] }), new Set()).length,
        'nothing goes into the column'
      );
    ok(r3.chains[0].shift > r1.chains[0].shift, 'the way is moved aside');
    // the same place taken by an air duct 200×150 across the way (XT.duct.routeBodies): its box with the insulation is gone round
    const duct = { type: 'duct', shape: 'rect', w: 200, hh: 150, ins: 10, z: 60, pts: [P(1100, -60), P(1100, 140)] };
    const db = XT.duct.routeBodies(duct);
    ok(db.length === 1 && db[0].z0 === -25 && db[0].z1 === 145, 'the box of the duct: ' + JSON.stringify(db));
    ok(Math.min(...db[0].poly.map(q => q[0])) === 990 && Math.max(...db[0].poly.map(q => q[0])) === 1210, 'its width');
    const rd = routeSolve(R, g1, env({ prisms: db.map(b => ({ id: 8, n: 'Воздуховод', ...b, z0: 0, z1: 3000 })) }));
    check(rd, g1, 'round the duct');
    // --- 4. a wide body: the shift over 150 mm is marked with its number
    const wide = {
      ...col,
      poly: [
        [900, -220],
        [1200, -220],
        [1200, 220],
        [900, 220]
      ]
    };
    const r4 = routeSolve(R, g1, env({ prisms: [wide] }));
    check(r4, g1, 'far aside');
    const far = r4.notes.find(n => n.code === 'far');
    ok(
      far && far.mm > 150 && new RegExp(`Путь сдвинут на ${Math.round(far.mm)} мм`).test(far.msg),
      'the shift is said: ' + JSON.stringify(r4.notes)
    );
    // --- 5. no height: the outlet is 40 mm lower than the branch of the riser
    const g5 = G(
      [
        [0, 0, 300],
        [2000, 0, 300],
        [2000, 1500, 260]
      ],
      snk([0, 0, 300], [1, 0, 0]),
      src([2000, 1500, 260], [0, -1, 0])
    );
    const r5 = routeSolve(R, g5, env());
    const p5 = r5.probs[0];
    const need = 40 + (2000 + 1500) / 50;
    ok(p5.code === 'height' && Math.abs(p5.mm - need) < 25, `the lack of height ${need} mm: ` + JSON.stringify(p5));
    ok(
      /не хватает \d+ мм высоты/.test(p5.msg) && /опустите врезку в стояк или поднимите выпуск/.test(p5.hint),
      'what to do: ' + p5.msg
    );
    // --- 6. a branch into the line: a toilet on the line DN110, a washbasin joins it by a tee 110×50, the riser takes 110
    const g6 = {
      nodes: [
        { id: 1, p: [0, 0, 0], port: snk([0, 0, 0], [1, 0, 0], 110) },
        { id: 2, p: [1800, 40, 20] },
        { id: 3, p: [3500, -30, 40] },
        { id: 4, p: [3500, 1800, 230], port: { ...src([3500, 1800, 230], [0, -1, 0], 110, 1), n: 'Унитаз' } },
        { id: 5, p: [1750, 1000, 90] },
        { id: 6, p: [1800, 2000, 160], port: src([1800, 2000, 160], [0, -1, 0], 50, 2) }
      ],
      edges: [
        ['a', 1, 2],
        ['b', 2, 3],
        ['c', 3, 4],
        ['d', 2, 5],
        ['e', 5, 6]
      ].map(([id, a, b]) => ({ id, a, b }))
    };
    const r6 = routeSolve(R, g6, env());
    check(r6, g6, 'a branch');
    const tee = r6.parts.filter(p => p.k === 'lib' && libModelInfo(p.prm.rec).meta.fit === 'tee');
    ok(
      tee.length === 1 && libModelInfo(tee[0].prm.rec).meta.dn.b === 50 && libModelInfo(tee[0].prm.rec).meta.ang < 80,
      'one oblique tee 110×50'
    );
    ok(
      r6.parts.filter(p => p.k === 'run' && p.id.startsWith('k4')).every(p => p.prm.d === 110),
      'the line of the toilet is DN110'
    );
    ok(r6.ext.length === 3, 'three ends are docked');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
  process.exit();
}, 0);
