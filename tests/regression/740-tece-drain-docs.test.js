// TECE drains by the documentation of the manufacturer (W11): the table TD_DOC (mounting heights 95 / 120 / 65 / 95, the travel of the supports 92–139 / 65–164 / 95–194, the feet
// 660003 for both siphons of the channel, 3 feet of the profile, one kit per drain), the flow and the water seal in the panel, the Seal System rows, the turns of the outlet
// (the channel — 45°, the profile — 180°, the point drain — 90°), the profile against the wall (48 mm), the checks: the travel of the supports and the slope of the floor.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 500));
    const t = S.ents.find(e => e.type === 'text' && /Гостиная|Санузел|Ванная/.test(e.s));
    const pin = t ? t.p : P(250, 1150);
    const poly = roomPolyAt(pin);
    const fz = addFloorZ(poly || [P(0, 0), P(3000, 0), P(3000, 2500), P(0, 2500)], 'wet', pin);
    const c0 = polyCentroid(fz.pts);
    const mk = cfg =>
      addEnt({ type: 'fix', kind: 'fdrain', p: c0, rot: 0, z: 0, cfg: { ...FIXK.fdrain.cfg(), ...cfg }, layer: ensureLayer('Сантехника') });
    const upd = () => documentState.docVer++;
    const rows = e => FIXK.fdrain.spec(e);
    const has = (e, art, q) => rows(e).some(r => r[1].includes('TECE ' + art + ' ') && (q == null || r[2] === q));
    // --- 1. the table
    const D = TD_DOC;
    ok(D[650000].minH === 95 && D[650001].minH === 120 && D[673001].minH === 65 && D[673002].minH === 95, 'the minimum mounting heights');
    ok(D[650000].feet === '660003' && D[650001].feet === '660003' && D[650001].fMin === 92 && D[650001].fMax === 139, 'the supports of the channel 660003 92–139');
    ok(D[673001].fMax === 164 && D[673002].fMax === 194 && D[673001].nFeet === 3, 'the supports of the profile: 65–164 / 95–194, 3 feet');
    ok(D[3601500].fMin === 64 && D[3601500].fMax === 165 && D[3601500].flange, 'the supports of the point drain 64–165 (to the flange)');
    // --- 2. the sets
    const dl = mk({ model: 'tdl', L: 900, low: false });
    let S1 = tdSet(dl.cfg);
    ok(S1.H === 120 && S1.Hmax === 139 && S1.leg.art === '660003' && S1.kits === 1, 'channel standard: 120 / 139 / 660003');
    dl.cfg.low = true;
    S1 = tdSet(dl.cfg);
    ok(S1.H === 95 && S1.Hmax === 139, 'channel low: 95 / 139');
    const dp = mk({ model: 'tdp', L: 1200, fin: 'satin', low: true });
    let S2 = tdSet(dp.cfg);
    ok(S2.H === 67 && S2.Hmax === 164 && S2.kits === 1 && S2.doc.nFeet === 3, 'profile low: 67 / 164, one kit of 3 feet');
    dp.cfg.low = false;
    S2 = tdSet(dp.cfg);
    ok(S2.H === 95 && S2.Hmax === 194 && has(dp, '674000', 1), 'profile standard: 95 / 194');
    const pt = mk({ model: 'tdpt', size: 150, grate: 'grate', low: false });
    ok(tdSet(pt.cfg).Hmax === null, 'point drain: no travel to the finish (the feet are measured to the flange)');
    // --- 3. the panel
    const pr = e => FIXK.fdrain.panel(e);
    ok(pr(dl).some(r => r[0] === 'Гидрозатвор' && /25|50/.test(r[1])), 'panel: the water seal');
    dl.cfg.low = true;
    ok(pr(dl).find(r => r[0] === 'Гидрозатвор')[1] === '25 мм', 'panel: 25 mm of the low siphon 650000');
    ok(/0,7–0,8/.test(pr(dl).find(r => r[0] === 'Пропускная способность')[1]), 'panel: the flow 0,7–0,8');
    ok(/660003: 92–139 мм, 4 шт/.test(pr(dl).find(r => r[0] === 'Опоры')[1]), 'panel: the supports');
    // --- 4. the Seal System rows
    ok(has(dl, '660019', 1), 'channel: the sealing tape 660019');
    dl.cfg.seal = 'no';
    ok(!has(dl, '660019'), 'channel: no tape when own waterproofing');
    ok(has(pt, '3690004', 1), 'point drain: the sleeve 3690004');
    ok(!has(dp, '660019') && !has(dp, '3690004'), 'profile: the sleeve is in the siphon (no row)');
    // --- 5. the turns of the outlet
    dl.cfg.sd = 0.5;
    ok(sdOf(dl.cfg) === 0.5, 'channel: 45° step');
    dp.cfg.sd = 1;
    ok(sdOf(dp.cfg) === 2, 'profile: only 0° / 180°');
    dp.cfg.sd = 0.4;
    ok(sdOf(dp.cfg) === 0, 'profile: a small turn is 0°');
    pt.cfg.sd = 1.5;
    ok(sdOf(pt.cfg) === 2, 'point drain: 90° steps');
    ok(pr(dp).find(r => r[1] === 'cfg.sd')[3].length === 2 && pr(dl).find(r => r[1] === 'cfg.sd')[3].length === 8, 'panel: the turns by the line');
    // --- 6. the wall
    dp.cfg.place = 'wall';
    near(drainY(dp), 48, 0.01, 'profile against the wall: 48 mm from the axis');
    // --- 7. the checks
    upd();
    const F0 = floorAt(c0);
    const drop = zoneStack(fz).surf.drop;
    const top = F0.slabTop;
    const dpw = mk({ model: 'tdp', L: 900, low: true });
    const rule = () => {
      upd();
      zoneStack(fz);
      const out = [];
      const R = CHECK_RULES.find(r => r.id === 'fix-drain-tece');
      for (const e of [dpw]) R.each(e, { add: (e2, lv, msg) => out.push([lv, msg]) });
      return out;
    };
    fz.ffl = top + 100 + drop;
    ok(rule().length === 0, 'floor 100 mm: the profile low fits (65–164)');
    fz.ffl = top + 200 + drop;
    ok(rule().some(x => x[0] === 'warn' && /до 164 мм/.test(x[1])), 'floor 200 mm: above the travel of the supports');
    fz.ffl = top + 100 + drop;
    fz.slope = { ...(fz.slope || {}), i: 0.5 };
    ok(rule().some(x => /не менее 1 %/.test(x[1])), 'slope 0.5 %: less than 1 %');
    fz.slope = { ...(fz.slope || {}), i: 3 };
    ok(rule().some(x => /не более 2 %/.test(x[1])), 'slope 3 %: more than 2 % for the profile');
    fz.slope = { ...(fz.slope || {}), i: 1.5 };
    ok(rule().length === 0, 'slope 1.5 %: fine');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL', e.stack || e);
    process.exit(1);
  }
})();
