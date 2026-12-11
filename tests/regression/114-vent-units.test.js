setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sceneState.raw = true;
    S.ceil = 2500;
    S.vent = defaultVent();
    const lay = ensureLayer('Вентиляция');
    // the standard colours of the systems
    ok(sysOf('П1').col === VKCOL['Приток'] && sysOf('В1').col === VKCOL['Вытяжка'], 'supply blue, extract red');
    ok(S.vent.systems.some(s => s.kind === 'Кондиционер: подача') && S.vent.systems.some(s => s.kind === 'Кондиционер: забор'), 'AC systems');
    const ahu = addEnt({ type: 'hvu', kind: 'ahu', model: 'komf-r700f', flow: 535, sysS: 'П1', sysE: 'В1', p: P(1200, 1200), rot: 0, z: 2700, layer: lay });
    const sp = hvSpigots(ahu);
    ok(sp.length === 4 && sp.every(q => q.d === 250), 'four spigots ø250');
    const sup = sp.find(q => q.role === 'sup');
    ok(sup.sys === 'П1' && sp.find(q => q.role === 'eta').sys === 'В1', 'spigot systems');
    const zS = sup.p[2];
    const duct = (sys, d, pts, z) =>
      addEnt({ type: 'duct', pts: pts.map(([x, y]) => P(x, y)), shape: 'round', d, w: d, hh: d, z, sys, flow: 300, mat: DUCT_MATS[0], ins: 0, from: null, to: null, layer: lay });
    const m1 = duct('П1', 250, [[sup.p[0], sup.p[1]], [3000, sup.p[1]], [3000, 4500], [7000, 4500]], zS);
    // a silencer clicked into the run cuts the duct and takes its Ø, height and system
    // the run from the spigot to the turn is 1090 mm: a 900 mm silencer with its collars fits only on a longer one
    ok(!insertSilencer(m1, 1, P(2200, sup.p[1]), { L: 900 }), 'a silencer longer than the run is refused');
    const s = insertSilencer(m1, 3, P(5000, 4500), { L: 900 });
    ok(s && s.d === 250 && s.sys === 'П1' && Math.abs(s.z - zS) < 1, 'silencer in the gap');
    const parts = S.ents.filter(e => e.type === 'duct' && e.sys === 'П1');
    ok(parts.length === 2, 'the duct is cut in two: ' + parts.length);
    const gap = Math.abs(parts[1].pts[0].x - parts[0].pts[parts[0].pts.length - 1].x);
    ok(Math.abs(gap - 1000) < 1, 'gap = silencer + spigots: ' + gap);
    // plenum with a slot grille: two spigots, flexible connections to the main
    // the unit hangs lower than the main: the height limit of a unit (fh2) holds the unit under the slab (the ceiling), so the plenum is set below the main's height
    const pl = addEnt({ type: 'hvu', kind: 'plen', p: P(5600, 4000), rot: 0, z: 1900, L: 2200, W: 150, H: 250, n: 2, d: 160, conn: 'top', slots: 2, sw: 30, flow: 780, flowTxt: '780+180', sys: 'П1', layer: lay });
    ok(Math.abs(plenSlot(pl).v - 1.64) < 0.02, 'slot velocity ' + plenSlot(pl).v);
    ok(/2200 мм, 2 щели 30 мм/.test(hvLabel(pl)) && /L=780\+180/.test(hvLabel(pl)) && /V=1,6 м\/с/.test(hvLabel(pl)), 'grille label: ' + hvLabel(pl));
    const n = flexConnect(pl);
    ok(n === 2, 'two flex connections ' + n);
    const fx = S.ents.filter(e => e.flex);
    ok(fx.every(f => f.sys === 'П1' && f.d === 160), 'flex takes system and Ø');
    ok(fx.every(f => Math.abs(f.pts[0].z - hvZ(pl) - 250 - 60) < 1), 'flex starts at the spigot end');
    ok(fx.every(f => Math.abs(f.pts[f.pts.length - 1].y - 4500) < 1), 'flex ends on the main');
    ok(flexConnect(pl) === 0, 'no second connection');
    // ducted AC with chambers
    const ac = addEnt({ type: 'ac', kind: 'duct', model: 'midea-mti24', cap: 7.03, p: P(6000, 1500), rot: Math.PI, z: null, cams: true, cn: 3, cd: 160, rn: 2, rd: 200, sysS: 'К1п', sysR: 'К1з', flow: 1229, drain: 'pump', route: [], name: 'К1', layer: ensureLayer('Кондиционирование') });
    ok(acDim(ac)[0] === 1100 && acCap(ac) === 7, 'model dims ' + acDim(ac));
    const as = acSpigots(ac);
    ok(as.length === 5, 'AC spigots ' + as.length);
    const zA = as[0].p[2];
    duct('К1п', 200, [[4500, 2700], [7500, 2700]], zA);
    duct('К1з', 250, [[4500, 300], [7500, 300]], zA);
    ok(flexConnect(ac) === 5, 'AC flex');
    // every element builds in 3D and draws its label
    for (const e of S.ents) {
      const g = e.type === 'ac' || e.type === 'hvu' ? XT[e.type].build3(e) : build3(e);
      ok(g && g.raw && g.raw.length, 'builds ' + e.type + ' ' + (e.kind || ''));
    }
    const fg = build3(fx[0]).raw;
    ok(fg.some(m => /Гибкий воздуховод/.test(m.tag)), 'flex coils');
    {
      // joints between the 3 m spiral bars (v59.43): as many as the straight length needs
      const Ly = ductLayout(parts[1]);
      ok(Ly.joints.length === Math.max(0, Math.ceil(Ly.straightL / 3000 - 1e-9) - 1), 'joints of the rigid duct');
    }
    ok(XT.ac.build3(ac).raw.some(m => /Камера подачи/.test(m.tag)), 'AC chambers');
    ok(/Midea MTI-24HW1FNXP/.test(ventLabel(ac)) && /L=1229/.test(ventLabel(ac)), 'AC label');
    ok(ventLabel(parts[0]) === 'ø250', 'duct label');
    // leaders: one per element, none twice, the text from the model
    const nl = labelSystems(null);
    ok(nl >= 6, 'leaders ' + nl);
    ok(labelSystems(null) === 0, 'no duplicates');
    const nt = S.ents.find(e => e.type === 'note' && e.target === pl.id);
    // the leader of the drawing carries the short form: the mark and the figures, without the catalogue model
    ok(nt && noteText(nt) === hvLabel(pl, true), 'leader text from the model');
    pl.flow = 900;
    ok(/L=780\+180/.test(noteText(nt)), 'updates with the model');
    // checks: a long flex
    fx[0].pts.push(Object.assign(P(fx[0].pts[2].x + 4000, fx[0].pts[2].y), { z: fx[0].pts[2].z }));
    ok(flexChecks(fx[0]).some(([l, m]) => /длиннее/.test(m)), 'long flex warning');
    // spec
    const rows = [];
    for (const e of S.ents) if (XT[e.type] && XT[e.type].spec) XT[e.type].spec(e, (s_, k, init) => rows.push(init.name));
    ok(rows.some(r => /Komfovent/.test(r)) && rows.some(r => /CSR 250\/900/.test(r)) && rows.some(r => /Решётка щелевая 2200/.test(r)) && rows.some(r => /Midea MTI-24/.test(r)), 'spec rows');
    // hiding a system
    S.vent.off = { 'К1з': true };
    ok(!visible(S.ents.find(e => e.type === 'duct' && e.sys === 'К1з')), 'hidden system');
    ok(visible(ahu), 'AHU stays');
    S.vent.off = { 'П1': true, 'В1': true };
    ok(!visible(ahu), 'AHU hidden with both systems');
    S.vent.off = {};
    // album sheets
    const sh = ventAlbum();
    ok(sh && sh.length === 3, 'three sheets');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
