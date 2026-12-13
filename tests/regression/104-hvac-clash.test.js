setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const lay = ensureLayer('Вентиляция');
    S.ceil = 2700;
    const slabZ = avSlabU();
    ok(avFc(P(0, 0)) === slabZ - 350, 'default drop');
    const duct = (a, b, o = {}) =>
      addEnt({
        type: 'duct',
        pts: [P(...a), P(...b)],
        z: 2500,
        shape: 'rect',
        w: 200,
        hh: 100,
        ins: 0,
        sys: 'П1',
        mat: DUCT_MATS[0],
        layer: lay,
        ...o
      });
    const of = k => hvacClashes({ fresh: true }).filter(r => r.kind === k);
    // two ducts crossing at the same z: hard; 300 mm apart in z: nothing
    const d1 = duct([0, 0], [3000, 0]),
      d2 = duct([1500, -1000], [1500, 1000], { sys: 'В1', z: 2500 });
    ok(of('hard').length === 1 && of('hard')[0].lvl === 'bad', 'hard ' + of('hard').length);
    ok(/П1 200×100.*В1 200×100/.test(of('hard')[0].msg), 'msg ' + of('hard')[0].msg);
    d2.z = 2800;
    documentState.docVer++;
    ok(!of('hard').length && !of('soft').length, 'separated in z');
    d2.z = 2630; // 30 mm gap: soft
    documentState.docVer++;
    ok(of('soft').length === 1 && of('soft')[0].lvl === 'warn', 'soft');
    S.ents.length = 0;
    // a T-joint is a connection, not a clash; hvacQty counts one tee
    const m = duct([0, 0], [3000, 0], { z: 2400 }),
      br = duct([1500, 0], [1500, 1500], { z: 2400, w: 100, hh: 100 });
    documentState.docVer++;
    ok(!of('hard').length && !of('soft').length, 'tee is no clash');
    const tees = hvacQty().filter(r => /Тройник/.test(r.name));
    ok(tees.length === 1 && tees[0].q === 1, 'tee count ' + JSON.stringify(tees));
    // end to end with another section: transition; free ends: caps
    const nx = duct([3000, 0], [4000, 0], { z: 2400, w: 150, hh: 100 });
    const q = hvacQty();
    ok(
      q.some(r => /Переход 200×100 → 150×100/.test(r.name) && r.q === 1),
      'transition'
    );
    const caps = q.filter(r => /Заглушка/.test(r.name)).reduce((s, r) => s + r.q, 0);
    ok(caps === 3, 'caps ' + caps); // m start, branch end, nx end
    ok(
      // СП 73: a rectangular duct up to the perimeter 1600 hangs every 6 m — one traverse per duct (3 ducts, none over 6 m)
      q.filter(r => /Траверса подвеса/.test(r.name)).reduce((n, r) => n + r.q, 0) === 3,
      'hangers ' + JSON.stringify(q.filter(r => /Траверса|Шпилька|Хомут/.test(r.name)))
    );
    S.ents.length = 0;
    // wall: sleeve size = section + 2 × (ins + 25); warn for a load-bearing wall
    const w = addEnt({
      type: 'wall',
      a: P(1000, -500),
      b: P(1000, 500),
      th: 100,
      h: 2700,
      z: 0,
      wt: S.curWt,
      layer: 'Стены'
    });
    const dw = duct([0, 0], [2000, 0], { ins: 25 });
    let wl = of('wall');
    ok(
      wl.length === 1 && wl[0].hole === '300×200' && wl[0].lvl === 'info',
      'wall ' + JSON.stringify(wl.map(r => [r.hole, r.lvl]))
    );
    w.load = true;
    documentState.docVer++;
    ok(of('wall')[0].lvl === 'warn' && /конструктор/.test(of('wall')[0].msg), 'load-bearing wall warn');
    let iss = [];
    hvacClashIssues((e, l, msg) => /стену/.test(msg) && iss.push(l));
    ok(iss.length === 1 && iss[0] === 'warn', 'issues from wall');
    ok(
      hvacQty().some(r => r.grp === 'Проходки' && /(Вырезка проёма|Обход в каркасе|Алмазное бурение)/.test(r.name) && r.q === 1),
      'wall qty'
    );
    // insulation area: perimeter × length
    const ia = hvacQty().find(r => /Изоляция воздуховодов 25 мм/.test(r.name));
    ok(ia && Math.abs(ia.q - 0.6 * 2) < 1e-6, 'insulation ' + (ia && ia.q));
    // door in the wall: no sleeve needed
    addEnt({ type: 'door', host: w.id, t: 500, w: 900, h: 2100, cfg: defDoorCfg(), layer: 'Двери' });
    dw.z = 1500;
    documentState.docVer++;
    ok(!of('wall').length, 'door opening');
    dw.z = 2500;
    documentState.docVer++;
    ok(of('wall').length === 1, 'duct above the door head needs a sleeve');
    S.ents.length = 0;
    // slab and false ceiling
    duct([0, 0], [2000, 0], { z: slabZ - 20 });
    ok(of('slab').length === 1 && of('slab')[0].lvl === 'bad', 'slab');
    S.ents.length = 0;
    duct([0, 0], [2000, 0], { z: 2400 });
    ok(of('ceil').length === 1 && of('ceil')[0].z === 2350, 'ceil');
    duct([0, 3000], [2000, 3000], { z: 2500 });
    ok(of('ceil').length === 1 && !of('slab').length, 'duct above the ceiling is fine');
    S.ents.length = 0;
    // beam and pipe
    addEnt({
      type: 'beam',
      a: P(1000, -500),
      b: P(1000, 500),
      w: 150,
      h: 300,
      zt: 2650,
      mat: 'steel',
      st: { fam: 'ib', size: '30Б1', fire: 'paint' },
      layer: 'Конструкции'
    });
    duct([0, 0], [2000, 0], { z: 2500 });
    ok(of('hard').length === 1 && /ригель/.test(of('hard')[0].msg), 'beam');
    S.ents.length = 0;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
