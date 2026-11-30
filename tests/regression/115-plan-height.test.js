setTimeout(() => {
  try {
    // every section on the plan: the test is about heights, not about workspaces
    wsView.all = true;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.vent = S.vent || defaultVent();
    const lay = ensureLayer('Вентиляция');
    const u = addEnt({ type: 'hvu', kind: 'plen', p: P(1000, 1000), rot: 0, L: 1000, W: 150, H: 250, n: 2, d: 125, sys: S.vent.systems[0].id, layer: lay });
    const d = addEnt({ type: 'duct', pts: [P(0, 0), P(3000, 0)], shape: 'round', d: 160, w: 160, hh: 160, z: 2900, sys: S.vent.systems[0].id, flow: 100, mat: DUCT_MATS[0], ins: 0, layer: lay });
    // which elements the plan draws: record through the type's draw
    const seen = new Set();
    const d0 = XT.hvu.draw;
    XT.hvu.draw = (e, ...a) => (seen.add(e.id), d0(e, ...a));
    drawModel({});
    ok(seen.has(u.id), 'a ventilation unit is drawn on the plan');
    ok(planElev(d) === 2900 && planElev(u) === (S.ceil || 2700), 'elevations');
    seen.clear();
    drawModel({ planZ: 1200 });
    ok(!seen.has(u.id), 'hidden above the plan height');
    seen.clear();
    S.x.planZ = 3200;
    drawModel({});
    ok(seen.has(u.id), 'shown under the plan height of the model');
    S.x.planZ = 0;
    XT.hvu.draw = d0;
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 80);
