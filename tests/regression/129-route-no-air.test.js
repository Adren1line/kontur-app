setTimeout(() => {
  try {
    window.__legacySample = false;
    // the demo house: level 2 has the void of the second light over the living room (x 8000…14000)
    sample();
    changed();
    const lay = ensureLayer('Освещение');
    const dev = (kind, x, y) => addEnt({ type: 'dev', kind, p: P(x, y), rot: 0, z: S.ceil, group: 1, layer: lay });
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const G = routeGrid('ceil');
    ok(G.air, 'void mask built from the level above');
    const hole = (S.x.lv.ents[LV().list.find(l => l.id !== LV().cur).id] || []).find(e => e.type === 'shole');
    ok(G.air[G.cell(hole.p)] === 1 && G.air[G.cell(P(1500, 1500))] === 0, 'void under the second light, slab over the rooms');
    // a ceiling cell under the void costs more than any cell under the slab
    const k0 = G.cell(P(1500, 1500)),
      k1 = G.cell(hole.p);
    ok(gridCost(G, k0, k1) - gridCost(G, k0, k0) >= 80, 'the void is expensive');
    // a stair well in the slab above the rooms (x 2500…5500, y 4000…6000) between two lights: the route goes round it
    const up = LV().list.find(l => l.id !== LV().cur);
    S.x.lv.ents[up.id].push({ id: S.nextId++, type: 'shole', shape: 'rect', p: P(4000, 5000), w: 3000, h: 2000, rot: 0, layer: 'Отверстия и проходки' });
    documentState.docVer++;
    ok(routeGrid('ceil').air[routeGrid('ceil').cell(P(4000, 5000))] === 1, 'the stair well is a void');
    const a = dev('lsurf', 4000, 1500),
      b = dev('lsurf', 4000, 8500);
    const w = addEnt({ type: 'wire', pts: [a.p, b.p], group: 1, cable: 'ВВГнг(А)-LS 3×1,5', method: 'ceil', from: a.id, to: b.id, layer: ensureLayer('Электрика') });
    changed();
    let g = 0;
    while (!RTE.done && g++ < 80) routeAll();
    const R = RTE.m.get(w.id) || wireRoute(w);
    const G2 = routeGrid('ceil');
    ok(R && R.pts3 && R.pts3.length > 1, 'routed');
    let air = 0;
    for (let i = 0; i + 1 < R.pts3.length; i++) {
      const p = R.pts3[i],
        q = R.pts3[i + 1];
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]),
        n = Math.max(1, Math.ceil(L / 50));
      for (let k = 0; k < n; k++) if (G2.air[G2.cell(P(p[0] + ((q[0] - p[0]) * (k + 0.5)) / n, p[1] + ((q[1] - p[1]) * (k + 0.5)) / n))]) air += L / n;
    }
    ok(air < 200, 'the route keeps under the slab: ' + Math.round(air) + ' mm under the void');
    // the test house: crossing and overlapping cables are laid beside each other
    sample('villa');
    changed();
    let guard = 0;
    while (!RTE.done && guard++ < 80) routeAll();
    routeAll();
    const ws = S.ents.filter(e => e.type === 'wire');
    const RR = ws.map(e => [e, RTE.m.get(e.id)]).filter(([e, R]) => R && R.pts3 && R.pts3.length > 1);
    const segD = (p1, p2, q1, q2) => {
      let m = 1e9;
      for (let i = 0; i <= 40; i++) {
        const t = i / 40, a = [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t, p1[2] + (p2[2] - p1[2]) * t];
        const d = [q2[0] - q1[0], q2[1] - q1[1], q2[2] - q1[2]], L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
        const s = Math.max(0, Math.min(1, ((a[0] - q1[0]) * d[0] + (a[1] - q1[1]) * d[1] + (a[2] - q1[2]) * d[2]) / L2));
        m = Math.min(m, Math.hypot(a[0] - q1[0] - d[0] * s, a[1] - q1[1] - d[1] * s, a[2] - q1[2] - d[2] * s));
      }
      return m;
    };
    let clash = 0, ex = [];
    for (let x = 0; x < RR.length; x++)
      for (let y = x + 1; y < RR.length; y++) {
        const [eA, A] = RR[x], [eB, B] = RR[y];
        if (eA.from === eB.from || eA.from === eB.to || eA.to === eB.from || eA.to === eB.to) continue;
        const r = ((A.gof || 20) + (B.gof || 20)) / 2 - 1;
        let hit = false;
        for (let i = 0; i + 1 < A.pts3.length && !hit; i++)
          for (let j = 0; j + 1 < B.pts3.length && !hit; j++) {
            const d = segD(A.pts3[i], A.pts3[i + 1], B.pts3[j], B.pts3[j + 1]);
            if (d < r) { hit = true; ex.push([eA.id, eB.id, A.method, B.method, Math.round(d), A.pts3[i].map(Math.round).join(','), A.pts3[i + 1].map(Math.round).join(','), B.pts3[j].map(Math.round).join(','), B.pts3[j + 1].map(Math.round).join(',')]); }
          }
        if (hit) clash++;
      }
    ok(RR.length > 50, 'villa wires routed: ' + RR.length);
    ok(clash === 0, 'no cable goes through another in 3D: ' + clash + ' ' + JSON.stringify(ex.slice(0, 3)));
    ok(RR.some(([e, R]) => R.stacked), 'some runs laid beside others');

    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
