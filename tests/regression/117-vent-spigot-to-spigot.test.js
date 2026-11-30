setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sceneState.raw = true;
    S.ceil = 2700;
    S.vent = defaultVent();
    const lay = ensureLayer('Вентиляция');
    // only equipment, no ducts at all (as placed from the palette)
    const ac = addEnt({ type: 'ac', kind: 'duct', supply: 'cam', ret: 'cam', cap: 3.5, p: P(1000, 3000), rot: 0, z: null, drain: 'pump', route: [], name: 'К1', layer: ensureLayer('Кондиционирование') });
    const pl = addEnt({ type: 'hvu', kind: 'plen', p: P(1000, 1200), rot: 0, L: 1000, W: 150, H: 250, n: 2, d: 125, conn: 'top', slots: 2, sw: 30, flow: 200, sys: 'П1', layer: lay });
    const ahu = addEnt({ type: 'hvu', kind: 'ahu', model: 'komf-r700f', flow: 535, sysS: 'П1', sysE: 'В1', p: P(6000, 3000), rot: 0, layer: lay });
    const sil = addEnt({ type: 'hvu', kind: 'sil', p: P(8200, 2800), rot: 0, d: 250, L: 900, sys: 'П1', z: hvSpigots(ahu).find(q => q.role === 'sup').p[2], layer: lay });
    // the click finds the air conditioner by its body, its chamber and its spigot
    ok(unitAt(P(1000, 2800)) === ac, 'AC by the body');
    const s0 = acSpigots(ac).find(q => q.role === 'sup');
    ok(unitAt(P(s0.p[0], s0.p[1])) === ac, 'AC by a spigot');
    ok(unitAt(P(s0.p[0], s0.p[1] + 200)) === ac, 'AC by the chamber');
    ok(unitAt(P(6000, 3000)) === ahu && unitAt(P(4000, 500)) === null, 'units');
    // the adapter goes to the nearest free spigots of the air conditioner and takes its system
    const n = flexConnect(pl);
    ok(n === 2, 'adapter → AC: ' + n + ' ' + flexConnect.why);
    const fx = S.ents.filter(e => e.type === 'duct');
    const sup = acSpigots(ac).filter(q => q.role === 'sup');
    ok(fx.every(f => sup.some(q => Math.hypot(f.pts[f.pts.length - 1].x - q.p[0], f.pts[f.pts.length - 1].y - q.p[1]) < 2)), 'ends on the supply spigots ' + JSON.stringify(fx.map(f => f.pts.map(p => [p.x, p.y, p.z]))) + JSON.stringify(acSpigots(ac).map(q => [q.role, q.p.map(Math.round)])));
    ok(pl.sys === sup[0].sys && fx.every(f => f.sys === sup[0].sys), 'the adapter takes the AC supply system: ' + pl.sys);
    ok(fx.every(f => !f.tap), 'no saddle between two spigots');
    ok(flexConnect(pl) === 0 && /уже подключены/.test(flexConnect.why), 'linked now');
    // from the air conditioner: the two supply spigots are taken, the third and the return find nothing but far units
    // the silencer to the supply spigot of the air handling unit, rigid
    const n2 = flexConnect(sil, null, { rigid: true });
    ok(n2 === 1, 'silencer → AHU: only the end that faces it ' + n2 + JSON.stringify(S.ents.filter(e => e.rigid).map(f => f.pts.map(p => [p.x, p.y, p.z]))));
    const rg = S.ents.find(e => e.rigid);
    const room = hvSpigots(ahu).filter(q => q.role === 'sup' || q.role === 'eta');
    const end = rg.pts[rg.pts.length - 1];
    ok(room.some(q => Math.hypot(end.x - q.p[0], end.y - q.p[1]) < 2), 'to a room-side spigot of the unit');
    ok(sil.sys === room.find(q => Math.hypot(end.x - q.p[0], end.y - q.p[1]) < 2).sys, 'the silencer takes that system');
    ok(!S.ents.some(e => e.type === 'duct' && hvSpigots(ahu).some(q => (q.role === 'oda' || q.role === 'eha') && Math.hypot(e.pts[e.pts.length - 1].x - q.p[0], e.pts[e.pts.length - 1].y - q.p[1]) < 2)), 'never to the street side');
    for (const e of S.ents.filter(e => e.type === 'duct')) ok(build3(e).raw.length, 'builds');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
