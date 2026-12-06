setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ceil = 2700;
    S.vent = defaultVent();
    const W = (a, b) => addEnt({ type: 'wall', a: P(...a), b: P(...b), th: 200, h: 2900, layer: ensureLayer('Стены') });
    W([0, 0], [5000, 0]);
    W([5000, 0], [5000, 4000]);
    W([5000, 4000], [0, 4000]);
    W([0, 4000], [0, 0]);
    const room = addEnt({ type: 'floorz', pts: [P(100, 100), P(4900, 100), P(4900, 3900), P(100, 3900)], name: 'Гостиная', pre: 'tile', ffl: 0, layers: [], slope: { mode: 'none', i: 1.5 }, layer: ensureLayer('Полы') });
    const pl = placeOnWall(P(100, 2000), 'wall');
    const ac = addEnt({ type: 'ac', kind: 'split', cap: 3.5, p: pl.p, rot: pl.rot, host: pl.host, z: null, drain: 'sewer', route: [], name: 'К1', layer: ensureLayer('Кондиционирование') });
    addEnt({ type: 'dev', kind: 'vdiff', p: P(3800, 1000), rot: 0, z: 2700, sys: 'П1', flow: 120, size: '160', layer: ensureLayer('Вентиляция') });
    const c = mkAcalc();
    c.onPoint(P(2500, 2000));
    const z = S.ents.find(e => e.type === 'acalc');
    ok(z && z.pts.length >= 4, 'zone over the room');
    let R = acalcRun(z);
    ok(R.R === room, 'the drawn room');
    ok(Math.abs(R.A - 18.24) < 0.1 && Math.abs(R.V - 18.24 * 2.7) < 0.3, 'area and volume ' + R.A + ' ' + R.V);
    ok(R.air.sup > 0 && R.air.hs === 120, 'air by the norm and placed: ' + R.air.sup + ' / ' + R.air.hs);
    ok(R.load.Q > 500 && R.cool === 3.5, 'cooling: gains and the AC');
    ok(R.loss && R.loss.Q > 0 && R.heatW >= 3800, 'heating: losses and the AC heat ' + R.heatW);
    ok(R.jets.length === 5, 'jets: split + 4 diffuser branches ' + R.jets.length);
    // summer: the cold jet of the split falls at the far wall — a draught near it at the head of a sitting person
    ok(R.draft > 0, 'a draught in summer');
    const hot = R.pts.filter(p => p.v > R.M.vmax);
    ok(hot.every(p => p.x > 3500), 'the draught is at the far wall, not at the unit: ' + Math.min(...hot.map(p => p.x)));
    ok(acalcChecks(z).some(([l, m]) => l === 'warn' && /сквозняк/.test(m)), 'check');
    // the split turned off: no draught
    const keep = ac.layer;
    S.ents.splice(S.ents.indexOf(ac), 1);
    documentState.docVer++;
    R = acalcRun(z);
    ok(R.draft === 0 && R.cool === 0, 'without the AC: no draught, no cooling');
    ok(acalcChecks(z).some(([l, m]) => /холода/.test(m)), 'cooling missing');
    S.ents.push(ac);
    documentState.docVer++;
    // ankles in winter: the heat jet goes down
    z.mode = 'heat';
    z.h = 100;
    R = acalcRun(z);
    ok(R.jets.length === 5 && R.M.vmax === 0.2, 'winter');
    // a fan coil: no outdoor unit, heats
    ac.fc = 'water';
    ok(!acChecks(ac).some(([, m]) => /наружный блок/.test(m)), 'fan coil without an outdoor unit');
    ok(acHeat(ac) === 5.3, 'fan coil heat ' + acHeat(ac));
    const rows = [];
    XT.ac.spec(ac, (s_, k, init) => rows.push(init.name));
    ok(rows.some(x => /Фанкойл/.test(x)) && rows.some(x => /Узел обвязки/.test(x)) && !rows.some(x => /Медная труба/.test(x)), 'fan coil spec: ' + rows.join(' | '));
    ok(/фанкойл/.test(XT.ac.panel(ac)), 'fan coil in the properties');
    // drawing and the panel
    drawAcalc(z, '#fff', {}, false);
    const h = XT.acalc.panel(z);
    ok(/Воздухообмен/.test(h) && /Охлаждение/.test(h) && /Отопление/.test(h) && /Движение воздуха/.test(h), 'panel');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
