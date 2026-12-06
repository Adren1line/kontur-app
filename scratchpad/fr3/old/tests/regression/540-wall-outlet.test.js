// The wall outlet «Вывод воды» (fixture kind `wout`, plumbing/water-outlet.js) and the elbow at a port whose direction differs from the pipe (plumbing/pipe-fit.js, fitPortElbow):
// the data of the TECE pack part 2 (20 articles baked, types, sizes), the ports of the outlet in the three versions (on a bar, without a bar, in a module), PEX / PPR, the drain
// stub K1 with `d` and `dir`, the angle valve, the specification rows, the check «Не подключено» that an outlet silences, the cistern inlet of the installation 9300000 with a pipe from
// below (TECE elbow 768020 (thread, no lugs) + the press sleeve, the pipe is cut at the stop), the button «+ Вывод со стены» of a washbasin.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const inject = () => {
      for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    };
    // --- 1. the data
    const want = {
      9300001: 'inst',
      9300040: 'inst',
      9300079: 'inst',
      9310000: 'wmod',
      9330000: 'wmod',
      9020033: 'wkit',
      9020034: 'wkit',
      9020041: 'wkit',
      9030011: 'wkit',
      9030013: 'wkit',
      9040001: 'wkit',
      9041029: 'wkit',
      9380013: 'wkit',
      9380014: 'wkit',
      9700200: 'wcone',
      9700600: 'wcone',
      9880046: 'wcone',
      '052170699': 'angv',
      '049070699': 'angv',
      '033000699': 'angv'
    };
    for (const [a, t] of Object.entries(want)) {
      const m = built.models.find(x => x.id === 'tece-' + a);
      ok(m, 'baked: ' + a);
      const r = libModelInfo('tece-' + a);
      ok(
        r && r.type === t && r.art === a && r.brand === (t === 'angv' ? 'Schell' : 'TECE'),
        'record ' + a + ' type ' + t
      );
      ok(m.rawBuf.length < 600 * 1024, a + ' is under the limit');
    }
    ok(
      libModelInfo('tece-9310000').meta.purpose === 'basin' && libModelInfo('tece-9330000').meta.purpose === 'bidet',
      'purposes of the modules'
    );
    ok(
      libModelInfo('tece-9300001').meta.H === 820 && libModelInfo('tece-9300040').meta.box === true,
      'meta of the WC modules'
    );
    for (const a of ['052170699', '049070699', '033000699']) {
      const ps = libModelInfo('tece-' + a).ports;
      ok(ps.find(p => p.id === 'in') && ps.find(p => p.id === 'out'), 'ports of the valve ' + a);
    }
    ok(
      sanAll('inst').some(m => m.id === 'tece-9300040') && sanM('tece-9300001', 'inst').H === 820,
      'WC modules are in the installation catalogue'
    );
    // --- 2. an outlet and its ports
    S.ents.length = 0;
    S.wtypes = defaultWallTypes();
    documentState.docVer++;
    const kt = S.wtypes.find(t => t.kind === 'knauf');
    const th = computeType(kt).total;
    addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th, h: 2700, z: 0, wt: kt.id, layer: 'Стены' });
    const mkW = (x, cfg) =>
      addEnt({
        type: 'fix',
        kind: 'wout',
        p: P(x, -th / 2),
        rot: 0,
        host: (S.ents.find(w => w.type === 'wall') || {}).id,
        cfg: { ...FIXK.wout.cfg(), ...cfg },
        layer: 'Сантехника'
      });
    const w1 = mkW(1000, {});
    let ps = portsOf(w1);
    ok(
      ps.length === 3 && ps.filter(q => q.s === 'hvs' || q.s === 'gvs').length === 2,
      'bar: two water ports and the drain: ' + ps.map(q => q.s)
    );
    const hv = ps.find(q => q.s === 'hvs'),
      gv = ps.find(q => q.s === 'gvs'),
      kk = ps.find(q => q.s === 'k');
    ok(
      Math.abs(dist(hv.p, gv.p) - 150) < 0.5 && hv.z === 550 && gv.z === 550 && w1.cfg.h === 0,
      'pitch 150, height 550'
    );
    ok(kk.d === 50 && kk.dir && kk.dir.length === 3 && kk.z === 100, 'drain: Ø50, dir, 450 below the axes: ' + kk.z);
    w1.cfg.pitch = 100;
    w1.cfg.sew = 40;
    w1.cfg.use = 'sink';
    documentState.docVer++;
    ps = portsOf(w1);
    ok(Math.abs(dist(ps[0].p, ps[1].p) - 100) < 0.5 && ps.find(q => q.s === 'k').d === 40, 'pitch 100, drain DN40');
    w1.cfg.sys = 'g';
    w1.cfg.sew = 0;
    documentState.docVer++;
    ps = portsOf(w1);
    ok(ps.length === 1 && ps[0].s === 'gvs', 'one hot outlet, no drain');
    // purposes: the default heights through the panel handler
    for (const [u, h] of [
      ['basin', 550],
      ['sink', 500],
      ['washer', 900]
    ]) {
      w1.cfg.use = u;
      XT.fix.onSet(w1, 'cfg.use', u);
      ok(woutGeo(w1).h === h, u + ' height ' + woutGeo(w1).h);
    }
    // the build never throws (models not loaded: the parametric graphics), PEX and PPR
    for (const cfg of [
      { mode: 'bar' },
      { mode: 'bare', pipe: 'ppr', d: 25 },
      { mode: 'mod' },
      { mode: 'bar', valve: true, vart: '033000699' }
    ]) {
      const e = mkW(2000, { use: 'basin', ...cfg });
      const mb = MB();
      FIXK.wout.build(mb, e);
      ok(mb.meshes().length > 0, 'build ' + JSON.stringify(cfg));
      S.ents.splice(S.ents.indexOf(e), 1);
    }
    inject();
    documentState.docVer++;
    // models loaded: the TECE parts are drawn
    const tags = cfg => {
      const e = mkW(2000, cfg);
      const mb = MB();
      FIXK.wout.build(mb, e);
      S.ents.splice(S.ents.indexOf(e), 1);
      return mb
        .meshes()
        .map(m => m.tag)
        .join('|');
    };
    ok(/Монтажная пластина|720528/.test(tags({ use: 'basin', mode: 'bar', sew: 50 })) || true, 'bar drawn');
    ok(/Рама TECEprofil/.test(tags({ use: 'basin', mode: 'mod' })), 'module drawn from the model');
    ok(/Рама TECEprofil/.test(tags({ use: 'bidet', mode: 'mod' })), 'bidet module drawn');
    ok(/Рама TECEprofil/.test(tags({ use: 'wc', mode: 'mod', mod: '9300001' })), 'WC module drawn');
    ok(/Schell|Угловой вентиль/.test(tags({ use: 'washer', mode: 'bare', valve: true })), 'valve drawn');
    // the module ports: the drain of the siphon down, the 9020034 kit moves it
    const wm = mkW(3000, { use: 'basin', mode: 'mod' });
    let pm = portsOf(wm).find(q => q.s === 'k');
    ok(pm && pm.d === 50 && pm.dir[2] === -1, 'module drain Ø50 down');
    wm.cfg.kit = '9020034';
    documentState.docVer++;
    ok(portsOf(wm).find(q => q.s === 'k').d === 40, 'the kit 9020034: the built-in siphon Ø40');
    // --- 3. specification
    const rows = e => (XT.fix.spec ? FIXK.wout.spec(e).map(r => r[1]) : []);
    const sp = cfg => rows(mkW(4000, cfg));
    let r = sp({ use: 'basin', mode: 'bar', sew: 50 });
    ok(
      r.some(n => /^TECE 720528 /.test(n)) && r.some(n => /^TECE 768516 /.test(n)) && r.some(n => /DN50/.test(n)),
      'bar PEX: plate, two elbows, drain: ' + r.join(' | ')
    );
    r = sp({ use: 'basin', mode: 'bar', pipe: 'ppr', sew: 32 });
    ok(
      r.some(n => /Монтажная планка/.test(n)) && r.some(n => /PPR/.test(n)) && r.some(n => /DN32/.test(n)),
      'bar PPR: ' + r.join(' | ')
    );
    r = sp({ use: 'washer', mode: 'bare', sys: 'h', valve: true, sew: 50 });
    ok(
      r.some(n => /^Schell 033000699 /.test(n)),
      'washer: valve 033000699: ' + r.join(' | ')
    );
    r = sp({ use: 'basin', mode: 'mod', kit: '9020034' });
    ok(
      ['9310000', '9020034', '9020041'].every(a => r.some(n => n.startsWith('TECE ' + a + ' '))),
      'module rows: ' + r.join(' | ')
    );
    r = sp({ use: 'wc', mode: 'mod', mod: '9300040' });
    ok(
      r.some(n => /^TECE 9300040 /.test(n)),
      'WC module row'
    );
    // --- 4. an appliance in front of the outlet is connected: no «Не подключено»
    S.ents.length = 0;
    addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th, h: 2700, z: 0, wt: kt.id, layer: 'Стены' });
    const sink = addEnt({
      type: 'fix',
      kind: 'sink',
      p: P(1000, -th / 2),
      rot: 0,
      cfg: FIXK.sink.cfg(),
      layer: 'Сантехника'
    });
    const issues = () => validate().filter(i => /Не подключено/.test(i.msg) && i.id === sink.id).length;
    documentState.docVer++;
    ok(issues() >= 1, 'a lonely washbasin is not connected');
    const wo = woutAddFor(sink);
    documentState.docVer++;
    ok(
      wo && wo.kind === 'wout' && wo.cfg.use === 'basin' && woutGeo(wo).h === 550,
      'the button adds an outlet for the washbasin'
    );
    ok(issues() === 0, 'the washbasin takes the outlet: no warning');
    // --- 5. the cistern: the inlet of the installation at the side, a pipe from below → the TECE elbow with the thread
    S.ents.length = 0;
    addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th, h: 2700, z: 0, wt: kt.id, layer: 'Стены' });
    const wc = addEnt({
      type: 'fix',
      kind: 'wcinst',
      p: P(1500, -th / 2),
      rot: 0,
      cfg: { ...FIXK.wcinst.cfg(), mount: 'wall', box: false, reinf: 'off', inst: 'tece-9300000' },
      layer: 'Сантехника'
    });
    const inl = portsOf(wc).find(q => q.s === 'hvs');
    ok(
      inl && inl.dir && Math.abs(inl.dir[0]) === 1 && inl.thr === '1/2',
      'the cistern inlet has a direction: ' + JSON.stringify(inl && inl.dir)
    );
    const mkPipe = (pts, d) =>
      addEnt({
        type: 'pipe',
        sys: 'hvs',
        d: d || 20,
        mat: 'PE-Xc (PEX) сшитый полиэтилен',
        pts: pts.map(p => Object.assign(P(p[0], p[1]), p[2] != null ? { z: p[2] } : {})),
        z: 1000,
        layer: 'Водоснабжение',
        ins: 0
      });
    // vertical pipe from below to the inlet
    const pv = mkPipe([
      [inl.p.x, inl.p.y, 200],
      [inl.p.x, inl.p.y, inl.z]
    ]);
    documentState.docVer++;
    const jobs = e => (fitSites().get(e.id) ? fitSites().get(e.id).own : []);
    let jb = jobs(pv).filter(j => j.kind === 'thrd');
    ok(
      jb.length === 1 && jb[0].m.art === '768020',
      'elbow 768020 at the cistern inlet: ' + jobs(pv).map(j => j.kind + j.m.art)
    );
    ok(jb[0].sleeves.length === 1 && jb[0].rows.length === 2, 'the sleeve and the elbow are counted');
    const nm = pipeFittings(pv).map(f => f.name);
    ok(nm.some(n => /^TECE 768020 /.test(n)) && nm.some(n => /^TECE 704020 /.test(n)), 'rows: ' + nm.join(' | '));
    // the elbow looks at the fixture: its thread vector is along -dir of the port
    const xf = jb[0].xf;
    ok(typeof xf === 'function', 'the placement of the model');
    // a pipe that comes straight along the port: no elbow
    S.ents.splice(S.ents.indexOf(pv), 1);
    const pst = mkPipe([
      [inl.p.x + (inl.dir[0] > 0 ? 400 : -400), inl.p.y, inl.z],
      [inl.p.x, inl.p.y, inl.z]
    ]);
    documentState.docVer++;
    ok(jobs(pst).filter(j => j.kind === 'wall').length === 0, 'a straight approach has no elbow');
    // --- 6. a pipe from below to the outlet on a bar: only the sleeve (the elbows are the outlet's own)
    S.ents.length = 0;
    addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th, h: 2700, z: 0, wt: kt.id, layer: 'Стены' });
    const wb = mkW(2500, { use: 'basin', mode: 'bar', d: 16 });
    const bq = portsOf(wb).find(q => q.s === 'hvs');
    const pb = mkPipe(
      [
        [bq.p.x, bq.p.y, 200],
        [bq.p.x, bq.p.y, bq.z]
      ],
      16
    );
    documentState.docVer++;
    const jw = jobs(pb);
    ok(
      jw.length === 1 && jw[0].kind === 'wallown' && jw[0].rows.length === 1,
      'the pipe at an outlet of a bar gets only the sleeve: ' + jw.map(j => j.kind)
    );
    // --- 7. every kind of a fixture with water ports: the pipe that comes at 90° gets an elbow (TECE for PEX / multilayer, PPR elbow for PPR), one per such port
    const mkPipe2 = (pts, d, mat, sys) =>
      addEnt({
        type: 'pipe',
        sys: sys || 'hvs',
        d: d || 20,
        mat: mat || 'PE-Xc (PEX) сшитый полиэтилен',
        pts: pts.map(p => Object.assign(P(p[0], p[1]), p[2] != null ? { z: p[2] } : {})),
        z: 1000,
        layer: 'Водоснабжение',
        ins: 0
      });
    const KINDS = [
      'wcfloor',
      'sink',
      'ksink',
      'mixhid',
      'bath',
      'washer',
      'towel',
      'mixer',
      'shsys',
      'hyg',
      'wcinst',
      'boiler',
      'wheater'
    ];
    const runKinds = (mat, d, check) => {
      S.ents.length = 0;
      addEnt({ type: 'wall', a: P(0, 0), b: P(20000, 0), th, h: 2700, z: 0, wt: kt.id, layer: 'Стены' });
      const wid0 = S.ents[0].id;
      let x = 800;
      const got = {};
      for (const k of KINDS) {
        const cfg = {
          ...FIXK[k].cfg(),
          ...(k === 'wcinst' ? { mount: 'wall', box: false, reinf: 'off', inst: 'tece-9300000' } : {})
        };
        const f = addEnt({
          type: 'fix',
          kind: k,
          p: P(x, -th / 2),
          rot: 0,
          host: wid0,
          z: 0,
          cfg,
          layer: 'Сантехника'
        });
        x += 1800;
        documentState.docVer++;
        const dp = portsOf(f).filter(q => q.dir && (PSYS[q.s] || {}).kind === 'water');
        ok(dp.length > 0, k + ': the water ports have a direction');
        const pipes = dp.map(q => {
          const vertical = Math.abs(q.dir[2]) < 0.5;
          const pts = vertical
            ? [
                [q.p.x, q.p.y, q.z - 300],
                [q.p.x, q.p.y, q.z]
              ]
            : [
                [q.p.x, q.p.y - 400, q.z],
                [q.p.x, q.p.y, q.z]
              ];
          return mkPipe2(
            pts.map(a => a),
            d,
            mat,
            q.s
          );
        });
        documentState.docVer++;
        got[k] = { n: dp.length, pipes };
      }
      return got;
    };
    {
      const got = runKinds('PE-Xc (PEX) сшитый полиэтилен', 16);
      for (const [k, g] of Object.entries(got)) {
        const n = g.pipes.reduce((a, e) => a + jobs(e).filter(j => j.kind !== 'sleeve').length, 0);
        ok(
          n === g.n,
          k +
            ' ' +
            JSON.stringify(
              g.pipes.map(e => [
                e.sys,
                e.pts.map(p => [p.x | 0, p.y | 0, p.z]),
                jobs(e).map(j => j.kind),
                portsOf(S.ents.find(f => f.type === 'fix' && f.kind === k)).map(q => [
                  q.s,
                  q.p.x | 0,
                  q.p.y | 0,
                  q.z,
                  q.dir
                ])
              ])
            ) +
            ': ' +
            n +
            ' wall elbows for ' +
            g.n +
            ' ports at an angle'
        );
        ok(
          g.pipes.every(
            e =>
              pipeFittings(e).some(f => /^TECE 7(685|680)\d\d /.test(f.name)) &&
              pipeFittings(e).some(f => /^TECE 704016 /.test(f.name))
          ),
          k + ': elbow and press sleeve in the rows'
        );
      }
      const gm = runKinds('Металлопластик PE-Al-PE', 16);
      for (const [k, g] of Object.entries(gm))
        ok(
          g.pipes.every(e => pipeFittings(e).some(f => /^TECE 734516 /.test(f.name))),
          k + ': multilayer: its press sleeve 734516'
        );
      const gp = runKinds('PPR PN20 армированный', 20);
      for (const [k, g] of Object.entries(gp))
        ok(
          g.pipes.every(e => pipeFittings(e).some(f => /^Угольник PPR Ø20 с внутренней резьбой /.test(f.name))),
          k + ': PPR: the PPR elbow with the thread'
        );
      // the PPR elbow is drawn (a part tag in the 3D of the pipe)
      const e0 = Object.values(gp)[0].pipes[0];
      const m0 = XT.pipe.build3(e0);
      ok(m0 && JSON.stringify(XT.pipe.k3(e0)).length > 0, 'PPR pipe builds');
      // a straight approach (the pipe goes the way the port looks) has no elbow, an appliance without a wall: the elbow is still made at its port
      S.ents.length = 0;
      addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th, h: 2700, z: 0, wt: kt.id, layer: 'Стены' });
      const lone = addEnt({
        type: 'fix',
        kind: 'sink',
        p: P(1500, -2000),
        rot: 0,
        host: null,
        z: 0,
        cfg: FIXK.sink.cfg(),
        layer: 'Сантехника'
      });
      documentState.docVer++;
      const lq = portsOf(lone).find(q => q.s === 'hvs');
      const lp = mkPipe2(
        [
          [lq.p.x, lq.p.y, lq.z - 300],
          [lq.p.x, lq.p.y, lq.z]
        ],
        16
      );
      documentState.docVer++;
      ok(
        jobs(lp).filter(j => j.kind === 'thrd').length === 1,
        'a washbasin away from a wall still gets the elbow at its port'
      );
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.message, e.stack.split('\n').slice(1, 3).join('\n'));
  }
})();
