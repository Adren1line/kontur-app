setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sceneState.raw = true;
    // the ducts hang at 2900: the height limit of a unit (fh2) holds the fittings under the slab (the ceiling), so the room is high enough
    S.ceil = 3200;
    S.vent = defaultVent();
    const lay = ensureLayer('Вентиляция');
    // colours: supply green, extract pink, AC supply light blue, AC return red
    const col = k => S.vent.systems.find(s => s.kind === k).col;
    ok(col('Приток') === '#2e9d4a' && col('Вытяжка') === '#e868a2' && col('Кондиционер: подача') === '#4fb3e8' && col('Кондиционер: забор') === '#d64545', 'standard colours');
    // an old project with the earlier standard follows; a hand-picked colour stays
    S.vent.systems[0].col = '#2f6fd6';
    S.vent.systems[1].col = '#123456';
    delete S.vent.colv;
    xMigrate();
    ok(S.vent.systems[0].col === '#2e9d4a' && S.vent.systems[1].col === '#123456', 'migration of the colours');
    S.vent.systems[1].col = '#e868a2';
    addEnt({ type: 'wall', a: P(0, 0), b: P(9000, 0), th: 200, h: 3000, layer: ensureLayer('Стены') });
    const duct = (sys, d, pts, z) =>
      addEnt({ type: 'duct', pts: pts.map(([x, y]) => P(x, y)), shape: 'round', d, w: d, hh: d, z, sys, flow: 300, mat: DUCT_MATS[0], ins: 0, from: null, to: null, layer: lay });
    const m = duct('П1', 250, [[500, 2000], [8500, 2000]], 2900);
    // a tee into the run: the duct is cut, the branch is a free spigot of the branch Ø
    const t = insertInline('tee', m, 1, P(3000, 2000), { d2: 160 });
    ok(t && t.kind === 'tee' && t.d === 250 && t.d2 === 160 && t.sys === 'П1' && t.z === 2900, 'tee in the run');
    const ts = hvSpigots(t);
    ok(ts.length === 3 && ts.find(q => q.role === 'br').d === 160, 'tee spigots');
    const parts = () => S.ents.filter(e => e.type === 'duct' && !e.flex).sort((a, b) => a.pts[0].x - b.pts[0].x);
    ok(parts().length === 2, 'cut in two');
    const inS = ts.find(q => q.role === 'in'),
      outS = ts.find(q => q.role === 'out');
    ok(Math.abs(parts()[0].pts[1].x - Math.min(inS.p[0], outS.p[0])) < 1 && Math.abs(parts()[1].pts[0].x - Math.max(inS.p[0], outS.p[0])) < 1, 'the run ends on the tee spigots');
    // a reducer further on: the tail takes the smaller Ø
    const r = insertInline('red', parts()[1], 1, P(6000, 2000), { d2: 160 });
    ok(r && r.d === 250 && r.d2 === 160, 'reducer ' + (r && r.d + '/' + r.d2));
    const pp = parts();
    ok(pp.length === 3 && pp[1].d === 250 && pp[2].d === 160, 'the tail in the smaller Ø: ' + pp.map(x => x.d));
    ok(hvLabel(r) === 'Переход ø250/ø160' && hvLabel(t) === 'Тройник ø250/ø160', 'labels');
    t.cross = true;
    ok(hvSpigots(t).length === 4 && /Крестовина/.test(hvLabel(t)), 'cross');
    t.ang = 45;
    t.cross = false;
    const b45 = hvSpigots(t).find(q => q.role === 'br');
    ok(Math.abs(Math.abs(b45.dir[0]) - Math.SQRT1_2) < 1e-6, '45° branch');
    for (const e of [t, r]) {
      ok(XT.hvu.build3(e).raw.length, 'builds ' + e.kind);
      XT.hvu.draw(e, '#fff', {}, false);
      XT.hvu.panel(e);
    }
    const rows = [];
    for (const e of S.ents) if (XT[e.type] && XT[e.type].spec) XT[e.type].spec(e, (s_, k, init) => rows.push(init.name));
    ok(rows.some(x => /Переход ø250\/ø160/.test(x)) && rows.some(x => /Тройник ø250\/ø160/.test(x)), 'spec');
    // by hand only: the duct command from the branch spigot to an adapter's spigot
    t.ang = 90;
    const pl = addEnt({ type: 'hvu', kind: 'plen', p: P(3000, 4000), rot: 0, L: 1000, W: 150, H: 250, n: 1, d: 160, conn: 'top', slots: 2, sw: 30, flow: 200, sys: 'П1', layer: lay });
    const br = hvSpigots(t).find(q => q.role === 'br'),
      ps = hvSpigots(pl)[0];
    const n0 = S.ents.length;
    const c = mkDuct({ flex: true });
    c.onPoint(P(br.p[0], br.p[1]));
    c.onPoint(P(br.p[0], 3200));
    const res = c.onPoint(P(ps.p[0], ps.p[1]));
    ok(res === 'end' && S.ents.length === n0 + 1, 'the command ends on the spigot');
    const f = S.ents[S.ents.length - 1];
    ok(f.flex && f.d === 160 && f.sys === 'П1' && f.z === 2900, 'flex from the spigot: Ø, system, height');
    ok(f.pts[f.pts.length - 1].z === Math.round(ps.p[2]) && f.pts[0].z === 2900, 'comes to the end spigot at its height');
    ok(build3(f).raw.some(x => /Гибкий/.test(x.tag)), 'flex 3D');
    // no automatic routing in the properties
    ok(!/Подвести/.test(XT.hvu.panel(pl)), 'no auto-connect button');
    // power: a unit without a power point warns; the button puts an outlet on the nearest wall
    const ahu = addEnt({ type: 'hvu', kind: 'ahu', model: 'komf-r700f', flow: 535, sysS: 'П1', sysE: 'В1', p: P(7000, 1200), rot: 0, layer: lay });
    ok(hvChecks(ahu).some(([l, x]) => l === 'warn' && /нет питания/.test(x)), 'no power warning');
    const d = addPower(ahu);
    ok(d.kind === 'eout' && d.feeds === ahu.id && d.pw === unitPower(ahu), 'outlet for the unit ' + JSON.stringify([d.kind, d.feeds, d.pw, d.host, d.p]));
    ok(!hvChecks(ahu).some(([l, x]) => /нет питания/.test(x)) && powerNear(ahu) === d, 'power found');
    ok(build3(d), 'the outlet builds');
    drawDev(d, '#fff', {});
    const ac = addEnt({ type: 'ac', kind: 'duct', cap: 3.5, p: P(2000, 6000), rot: 0, z: null, pwr: 'sock', drain: 'pump', route: [], name: 'К1', layer: ensureLayer('Кондиционирование') });
    ok(acChecks(ac).some(([l, x]) => l === 'warn' && /Нет питания/.test(x)), 'AC without power');
    ok(addPower(ac).kind === 'sock1' && !acChecks(ac).some(([l, x]) => /Нет питания/.test(x)), 'socket for the AC');
    ok(/Питание/.test(XT.ac.panel(ac)) && /Питание/.test(XT.hvu.panel(ahu)), 'power in the properties');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
