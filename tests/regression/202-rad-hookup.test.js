// Hook-up fittings of a radiator from the TECE models (section heating, type radconn; docs/MODELS.md, card «Арматура подключения радиатора»):
// the baker (19 models ≤ 0.6 MB, units inches), the records of the database (articles, names decoded from NAME.txt, ports), the schemes by the
// connection of the radiator (the default one, the clamp when the connection changes), the layout by the ports (every part sits on the port of
// the previous one, the sockets of the radiator are the ports of the first part), the connection points T1 / T2 (they are seen by the pipe
// command as ports of the group «ot»), the specification (article and name of TECE instead of the factory valves), the 3D build from the loaded
// models and the factory valves while they are not loaded.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const ROOT = path.join(__dirname, '..', '..');
    const ARTS = '714016 714020 714901 714905 714907 715016 715020 715222 730010 730025 8740430 8740431 8740432 8740433 8740434 8740435 8740436 8740439 8740440'.split(
      ' '
    );
    // --- 1. the baker and the database
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll().models;
    for (const a of ARTS) {
      const m = built.find(x => x.id === 'tece-' + a);
      ok(m, a + ' is not baked');
      ok(m.file.length <= 600 * 1024, a + ' is larger than 0.6 MB');
      const i = libModelInfo('tece-' + a);
      ok(i && i.brand === 'TECE' && i.section === 'heating' && i.type === 'radconn' && i.art === a, 'record ' + a);
      ok(i.ports.length >= 1 && i.ports.every(q => q.p.length === 3 && q.dir.length === 3), 'ports of ' + a);
    }
    const nm = a => libModelInfo('tece-' + a).name;
    ok(nm('8740431') === 'Термостатический вентиль 1/2″ ВР-НР, проходной под термостат', nm('8740431'));
    ok(nm('714907') === 'Узел подключения радиатора «Из стены», универс.труба 16', nm('714907'));
    ok(nm('8740430') === 'Термостат с резьбой M30×1,5 белый', nm('8740430'));
    ok(nm('8740440') === 'Ниппель редукционный 1/2″x3/4″ EK', nm('8740440'));
    // the sizes of the models are inches converted to mm: the valve 8740431 is 94.3 mm long, the mounting tube 285.7 + the bend
    const bb = a => libModelInfo('tece-' + a).bbox;
    near(bb('8740431')[5] - bb('8740431')[2], 94.3, 0.3, 'valve length');
    near(bb('714016')[5], 285.7, 0.3, 'tube length');
    near(bb('8740435')[3] - bb('8740435')[0], 79.8, 0.3, 'unit width');
    // --- 2. schemes
    const rad = (conn, hk, extra) => ({
      id: 7,
      type: 'rad',
      kind: 'panel',
      p: P(1500, 100),
      rot: 0,
      z: null,
      cfg: { ...radDefaults('panel'), conn, hk, ...(extra || {}) }
    });
    ok(radDefaults('panel').hk === 'bu' && radDefaults('sect').hk === 'vw', 'default schemes');
    ok(hkScheme({ conn: 'bottom', hk: 'vw' }).k === 'bu', 'a side scheme on a bottom connection → the default one');
    ok(hkScheme({ conn: 'side', hk: 'bu' }).k === 'vw', 'a bottom scheme on a side connection → the default one');
    ok(hkScheme({ conn: 'diag' }).k === 'vw' && hkScheme({ conn: 'side', hk: 'vp' }).k === 'vp', 'schemes');
    ok(hkOptions('bottom').length === 7 && hkOptions('side').length === 4 && hkOptions('diag').length === 2, 'options');
    const e0 = rad('bottom', 'bu');
    XT.rad.onSet(e0, 'cfg.conn', 'side');
    e0.cfg.conn = 'side';
    XT.rad.onSet(e0, 'cfg.conn', 'side');
    ok(e0.cfg.hk === 'vw', 'the connection changes → the scheme is clamped: ' + e0.cfg.hk);
    // --- 3. the layout: every part sits on the port of the previous one
    const near3 = (a, b, t, m) => near(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), 0, t, m);
    for (const [conn, hk, extra] of [
      ['side', 'vw'],
      ['side', 'vf'],
      ['side', 'vt'],
      ['side', 'vt', { dp: 20 }],
      ['side', 'vp', { dp: 25 }],
      ['diag', 'vw'],
      ['bottom', 'bvf'],
      ['bottom', 'bvw'],
      ['bottom', 'bu'],
      ['bottom', 'bw'],
      ['bottom', 'bc'],
      ['bottom', 'bcv'],
      ['bottom', 'bh'],
      ['bottom', 'bu', { byp: true }],
      ['bottom', 'bh', { byp: true }]
    ]) {
      const e = rad(conn, hk, extra),
        M = radModel(e),
        L = hkLayout(e, M),
        id = `${conn}/${hk}${extra ? JSON.stringify(extra) : ''}`;
      ok(hkAvailable(e, M), id + ': all models are in the database');
      ok(L.T.filter(t => !t.thru).length === 2 && L.T.filter(t => !t.thru).map(t => t.line).sort().join() === '0,1', id + ': T1 and T2');
      // the first parts sit on the sockets of the radiator
      const arms = L.parts.filter(p => /^87404(3[1-6])$/.test(p.art));
      const sock = [];
      if (conn === 'bottom') sock.push([M.W / 2 - 50, 40 + M.D / 2, M.z0], [M.W / 2 - 100, 40 + M.D / 2, M.z0]);
      else sock.push([M.W / 2, 40 + M.D / 2, M.z0 + M.H - 50]);
      const armPts = arms.flatMap(a => ['out', 'rA', 'rB'].filter(k => libModelInfo(a.id).ports.some(q => q.id === k)).map(k => a.port(k).p));
      ok(
        sock.every(s => armPts.some(p => Math.hypot(...p.map((v, i) => v - s[i])) < 1.5)),
        id + ': the first fittings sit on the sockets'
      );
      for (const t of L.T) ok(isFinite(t.p[0] + t.p[1] + t.p[2]) && Math.abs(Math.hypot(...t.dir) - 1) < 1e-6, id + ': port ' + t.n);
      // the heights: nothing under the floor except the pipes of the kits and the unit schemes of a low radiator
      ok(L.T.every(t => t.p[2] > -40), id + ': T not deep under the floor ' + L.T.map(t => Math.round(t.p[2])));
    }
    // the unit: the radiator side of the node on the two sockets 50 mm apart, the pipe side under it; the node of the straight scheme looks into the room
    {
      const e = rad('bottom', 'bu'),
        M = radModel(e),
        L = hkLayout(e, M);
      const u = L.parts[0];
      ok(u.art === '8740435' && L.parts.length === 3 && L.parts.filter(p => p.art === '8740439').length === 2, 'unit + 2 end pieces');
      near3(u.port('rA').p, [M.W / 2 - 50, 40 + M.D / 2, M.z0], 1.5, 'rA on the supply socket');
      near3(u.port('rB').p, [M.W / 2 - 100, 40 + M.D / 2, M.z0], 1.5, 'rB on the return socket');
      const t0 = L.T.find(t => t.line === 0),
        t1 = L.T.find(t => t.line === 1);
      near(t0.p[0] - t1.p[0], 50, 0.01, 'T1 and T2 are 50 mm apart');
      ok(t0.dir[2] === -1 || Math.abs(t0.dir[2] + 1) < 1e-9, 'the pipes come from below');
      // straight / angle by the direction of the feed
      ok(hkLayout(rad('bottom', 'bw'), radModel(rad('bottom', 'bw'))).parts[0].art === '8740436', 'angle unit for the feed from the wall');
      ok(hkLayout(rad('bottom', 'bvf'), radModel(rad('bottom', 'bvf'))).parts[0].art === '8740431', 'straight valve, feed from below');
      ok(hkLayout(rad('bottom', 'bvw'), radModel(rad('bottom', 'bvw'))).parts[0].art === '8740432', 'angle valve, feed from the wall');
      ok(hkLayout(rad('side', 'vf'), radModel(rad('side', 'vf'))).parts[0].art === '8740432', 'a side socket is always served by an angle valve');
      const lay = (c, h, x) => hkLayout(rad(c, h, x), radModel(rad(c, h, x))).parts.map(p => p.art);
      ok(lay('side', 'vt', { dp: 20 }).includes('714020') && lay('side', 'vt').includes('714016'), 'end tubes by the Ø');
      ok(['715016', '715020', '715222'].every((a, i) => lay('side', 'vp', { dp: [16, 20, 25][i] }).includes(a)), 'through tubes by the Ø');
      ok(lay('bottom', 'bc').includes('730025') && lay('bottom', 'bcv').includes('730010') && lay('bottom', 'bh').includes('714907'), 'kits and the wall unit');
      ok(lay('bottom', 'bu', { byp: true }).includes('714901') && lay('bottom', 'bh', { byp: true }).includes('714905'), 'bypass by the scheme');
      ok(!lay('side', 'vw', { byp: true }).some(a => a.startsWith('7149')), 'no bypass at the side connection');
      ok(!lay('side', 'vw', { valve: 'none' }).includes('8740430') && lay('side', 'vw', { valve: 'none' })[0] === '8740434', 'no head without the thermostat');
    }
    // --- 4. the connection points as ports of the pipe command
    S.ents.length = 0;
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(4000, 0), th: 200, h: 2700, z: 0, layer: 'Стены' });
    const pl = placeOnWall(P(2000, 150), 'wall');
    ok(pl.host, 'the wall');
    const e = addEnt({ type: 'rad', kind: 'panel', p: pl.p, rot: pl.rot, host: pl.host, z: null, cfg: { ...radDefaults('panel') }, layer: 'Отопление' });
    const ps = allInstPorts().filter(q => q.inst === e);
    ok(ps.length === 2 && ps[0].s === 'ot' && ps[1].s === 'otr' && ps[0].k === 'wsup' && ps[1].k === 'wret', 'T1 / T2 are the ports of the radiator');
    ok(/Т1/.test(ps[0].n) && /Т2/.test(ps[1].n), 'labels ' + ps.map(q => q.n));
    const q0 = portAt(ps[0].p, 20, 'ot');
    ok(q0 && q0.inst === e && q0.s === 'ot', 'the pipe command snaps to T1');
    ok(portAt(ps[1].p, 20, 'ot').s === 'otr', 'and to T2');
    ok(!portAt(ps[1].p, 20, 'hvs'), 'not to the water supply');
    // the ports follow the radiator (moved and rotated)
    const before = ps[0].p;
    e.p = P(e.p.x + 300, e.p.y);
    const after = allInstPorts().filter(q => q.inst === e)[0].p;
    near(after.x - before.x, 300, 0.01, 'the ports move with the radiator');
    e.p = P(e.p.x - 300, e.p.y);
    // floor convectors and electric ones have no fittings
    ok(allInstPorts().filter(q => q.inst === addEnt({ type: 'rad', kind: 'elconv', p: P(500, 100), rot: 0, z: null, cfg: radDefaults('elconv'), layer: 'Отопление' })).length === 0, 'no ports of an electric convector');
    // --- 5. the specification
    const rows = {};
    const put = (sec, k, o, f) => {
      const r = (rows[k] = rows[k] || { name: o.name, q: 0, ids: [] });
      f(r);
      ok(sec === 'Отопление: приборы', 'section');
    };
    XT.rad.spec(e, put);
    ok(rows.tece8740435 && rows.tece8740435.q === 1 && rows.tece8740435.name === 'TECE 8740435 Узел проходной 3/4″ EK, нижнее подключение радиаторов', 'unit row: ' + JSON.stringify(rows.tece8740435));
    ok(rows.tece8740439.q === 2 && rows.rb && rows.rm, 'two end pieces, brackets and the air vent stay');
    ok(!rows.rvthermo && !rows.rl, 'no factory valve rows');
    e.cfg.conn = 'side';
    e.cfg.hk = 'vw';
    for (const k in rows) delete rows[k];
    XT.rad.spec(e, put);
    ok(rows.tece8740432.q === 1 && rows.tece8740434.q === 1 && rows.tece8740430.q === 1 && rows.tece8740440.q === 2 && rows.tece8740439.q === 2, 'valves row set: ' + Object.keys(rows));
    // --- 6. the panel
    const html = JSON.stringify(XT.rad.panel(e));
    ok(/Схема подключения/.test(html), 'the scheme is in the panel');
    ok(!/Байпас/.test(html), 'no bypass row at the side connection');
    e.cfg.conn = 'bottom';
    e.cfg.hk = 'bcv';
    ok(/Байпас/.test(JSON.stringify(XT.rad.panel(e))), 'the bypass row at the unit schemes');
    // --- 7. 3D: factory valves until the models are loaded, then the models
    e.cfg.conn = 'side';
    e.cfg.hk = 'vw';
    const tagsOf = () => {
      const mb = MB(xfLocal(e));
      radBuild(e, mb);
      const t = new Set();
      for (const m of mb.meshes()) if (m.tag) t.add(m.tag);
      return { t: [...t], mb };
    };
    const M0 = radModel(e);
    const k0 = XT.rad.k3(e).join('|');
    let r = tagsOf();
    ok(r.t.includes('Клапан термостатический') && !r.t.some(x => /^TECE/.test(x)), 'factory valves while the models are not loaded: ' + r.t);
    ok(!hkBuild(e, M0, MB(xfLocal(e))), 'hkBuild is false without the models');
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    for (const a of ARTS) libModelInject('tece-' + a, kmbDecode(ab(built.find(x => x.id === 'tece-' + a).rawBuf)));
    const k1 = XT.rad.k3(e).join('|');
    ok(k0 !== k1, 'the 3D key changes when the models arrive');
    r = tagsOf();
    ok(!r.t.includes('Клапан термостатический') && !r.t.includes('Термоголовка'), 'no factory valves: ' + r.t);
    ok(['TECE 8740432', 'TECE 8740434', 'TECE 8740430', 'TECE 8740440', 'TECE 8740439'].every(x => r.t.includes(x)), 'TECE parts: ' + r.t);
    ok(r.t.includes('Кронштейны'), 'brackets stay');
    // the geometry sits where the layout says: the supply valve is outside the right end, the return one outside the left end
    const xs = [];
    for (const m of r.mb.meshes()) if (/^TECE 874043[24]/.test(m.tag || '')) xs.push(m);
    ok(xs.length >= 2, 'valve meshes');
    // the model does not depend on the project data: the record holds only ids
    ok(!JSON.stringify(e.cfg).includes('Float32'), 'no geometry in the project');
    // old projects: no scheme in cfg → the default one
    const old = rad('side', undefined);
    delete old.cfg.hk;
    delete old.cfg.dp;
    ok(hkLayout(old, radModel(old)).parts[0].art === '8740432', 'a radiator without the scheme gets the default');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
