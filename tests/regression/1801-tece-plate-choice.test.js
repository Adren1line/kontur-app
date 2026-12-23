// mp1. The choice of the TECE mounting plate of a wall outlet: «auto» by the number of outlets, the pitch and the wall (ПС50 — 720528 does not go in, 721005 does), the remarks with the article
// that suits, the seat (the shelves on the bearing face, the threads never out of the finished face, the port where it was), the specification (a kit is one row, no double count), the Seal System
// against the sound elements, the niche / the cross-piece by the sizes of the plate, an outlet of an older project unchanged.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    S.wtypes = defaultWallTypes();
    const base = S.wtypes.find(t => t.id === 'wt_c111');
    S.wtypes.push(
      { ...base, id: 'wt_ps75', prof: 75, name: 'С111 ПС75' },
      { ...base, id: 'wt_ps50', prof: 50, name: 'С111 ПС50' }
    );
    documentState.docVer++;
    const W = {};
    let y = 0;
    for (const [k, id] of [
      ['ps50', 'wt_ps50'],
      ['ps75', 'wt_ps75'],
      ['gb', 'wt_gb'],
      ['gb100', 'wt_gb100']
    ]) {
      const th = computeType(S.wtypes.find(t => t.id === id)).total;
      W[k] = addEnt({ type: 'wall', a: P(-3000, y), b: P(3000, y), th, h: 2700, z: 0, wt: id, layer: 'Стены' });
      y += 4000;
    }
    const mk = (k, cfg, x = 300) => {
      const w = W[k];
      const e = addEnt({
        type: 'fix',
        kind: 'wout',
        p: P(x, w.a.y - w.th / 2),
        rot: 0,
        host: w.id,
        z: 0,
        // the outlets as v59.256 made them (the elbow and the backing of the new ones — tests 1831–1833)
        cfg: { ...FIXK.wout.cfg(), ...FIXK.wout.cfgNew(), elb: undefined, bar: undefined, sew: 0, ...cfg },
        layer: 'Сантехника'
      });
      documentState.docVer++;
      return e;
    };
    const seat = (k, cfg) => woutSeat(mk(k, cfg));
    const bad = e =>
      woutIssues(e)
        .filter(i => i.lvl === 'bad')
        .map(i => i.msg);
    // --- 1. auto
    for (const [k, cfg, art] of [
      ['ps50', { sys: 'h' }, '720527'],
      ['ps50', { pitch: 150 }, '721005'],
      ['ps50', { pitch: 100 }, '721005'],
      ['ps75', { pitch: 150 }, '720528'],
      ['ps75', { pitch: 80 }, '720528'],
      ['ps75', { pitch: 100 }, '721005'],
      ['gb', { pitch: 150 }, '720528'],
      ['gb', { sys: 'hgc', pitch: 75 }, '721005'],
      ['ps50', { sys: 'hgh', pitch: 75 }, '721005']
    ]) {
      const e = mk(k, cfg),
        s = woutSeat(e);
      ok(s && s.art === art && !s.why, `${k} ${JSON.stringify(cfg)}: ${s && s.art} ${s && s.why}`);
      ok(!bad(e).length, 'no errors: ' + bad(e));
      const ps = portsOf(e).filter(q => q.s !== 'k');
      ok(ps.length === (cfg.sys === 'h' ? 1 : /^hg./.test(cfg.sys || '') ? 3 : 2), 'ports ' + ps.length);
      ok(
        ps.every(q => Math.abs(q.y - woutGeo(e).fin) < 1e-6),
        'the port stands on the finished face'
      );
      ok(
        s.yT <= woutGeo(e).fin + 1e-6 && Math.abs(s.yT + s.ext - woutGeo(e).fin) < 1e-6,
        'the thread is not out of the face'
      );
      ok(s.W.frame ? -s.y0 <= s.W.skin + s.W.cav : -s.y0 < W[k].th / 2, 'the plate is inside the wall');
    }
    // --- 2. what does not go in: the remark names the one that does
    let e = mk('ps50', { fix: '720528', pitch: 150 });
    ok(/54 мм больше полости каркаса 50 мм/.test(bad(e)[0]) && /721005/.test(bad(e)[0]), bad(e)[0]);
    e = mk('ps75', { fix: '720528', pitch: 100 });
    ok(
      /нет мест под шаг 100 мм \(есть 80 \/ 150\)/.test(bad(e)[0]) && /Подойдёт: TECE 721005/.test(bad(e)[0]),
      bad(e)[0]
    );
    e = mk('ps75', { fix: '721005', pitch: 80 });
    ok(
      /нет мест под шаг 80 мм \(есть 75 \/ 100 \/ 125 \/ 150\)/.test(bad(e)[0]) && /720528/.test(bad(e)[0]),
      bad(e)[0]
    );
    e = mk('ps50', { pitch: 80 });
    ok(
      /полости каркаса 50/.test(bad(e)[0]) &&
        /Подойдёт шаг/.test(bad(e)[0]) &&
        /150 мм \(TECE 721005\)/.test(bad(e)[0]),
      'ПС50, 80: ' + bad(e)[0]
    );
    e = mk('ps75', { pitch: 133 });
    ok(!woutSeat(e) && /шагом 133 мм монтажной пластины TECE нет/.test(bad(e)[0]), bad(e)[0]);
    e = mk('gb100', { fix: '720528', pitch: 150 });
    ok(/глубже половины стены/.test(bad(e)[0]), 'a thin partition: ' + bad(e)[0]);
    ok(
      validate().some(i => /Монтажная пластина TECE/.test(i.msg)),
      'the check list has the remark'
    );
    // a stud in the deep part of the plate
    const G = gklWall(W.ps75);
    const st = G.studs.find(s => s.kind !== 'short' && s.x > 1500 && s.x < 4500);
    e = mk('ps75', { pitch: 150 }, W.ps75.a.x + st.x);
    ok(
      woutIssues(e).some(i => i.lvl === 'warn' && /Стойка каркаса/.test(i.msg)),
      'a stud behind the plate'
    );
    // --- 3. the specification
    const rows = e => FIXK.wout.spec(e);
    const has = (R, re, q) => R.some(r => re.test(r[1]) && (q == null || r[2] === q));
    e = mk('ps50', { pitch: 150 });
    let R = rows(e);
    ok(
      has(R, /^TECE 721005 /, 1) &&
        has(R, /^TECE 768516 /, 2) &&
        has(R, /^TECE 718026 /, 2) &&
        has(R, /^TECE 720524 /, 6),
      'loose: ' + R.map(r => r[1] + r[2])
    );
    for (const [a, p] of [
      ['720565', 80],
      ['721009', 150],
      ['765130', 150],
      ['720550', 150]
    ]) {
      e = mk('ps75', { fix: a });
      XT.fix.onSet(e, 'cfg.fix', a);
      documentState.docVer++;
      ok(e.cfg.pitch === p && !bad(e).length, a + ': pitch ' + e.cfg.pitch + ' ' + bad(e));
      R = rows(e);
      ok(
        R.filter(r => /^TECE 7/.test(r[1])).length === 1 && has(R, new RegExp('^TECE ' + a), 1),
        a + ' is one row: ' + R.map(r => r[1])
      );
    }
    // --- 4. the Seal System and the sound elements
    e = mk('ps75', { snd: 'foam' });
    e.cfg.seal = true;
    XT.fix.onSet(e, 'cfg.seal', true);
    ok(e.cfg.snd === 'box', 'the box instead of the sound element');
    documentState.docVer++;
    R = rows(e);
    ok(
      has(R, /^TECE 704801 /, 2) && has(R, /^TECE 704803 /, 2) && has(R, /718031/, 2) && !has(R, /718017/),
      'seal rows'
    );
    e.cfg.snd = 'foam';
    documentState.docVer++;
    ok(
      bad(e).some(m => /несовместим/.test(m) && /718031/.test(m)),
      'together — an error'
    );
    e = mk('ps75', { fix: '720565', pitch: 80, seal: true });
    ok(
      bad(e).some(m => /несовместимы с муфтой Seal System/.test(m)),
      'a kit with sound elements'
    );
    // --- 5. three outlets
    e = mk('gb', { sys: 'hg', pitch: 150 });
    e.cfg.sys = 'hgc';
    XT.fix.onSet(e, 'cfg.sys', 'hgc');
    documentState.docVer++;
    ok(
      e.cfg.pitch === 75 && portsOf(e).filter(q => q.s === 'gvc' && q.opt).length === 1,
      'the third outlet: the recirculation, optional'
    );
    ok(woutGeo({ ...e, cfg: { ...e.cfg, mode: 'mod' } }).outs.length === 2, 'a module has two places');
    // --- 6. the wall parts of the pipes: the axis at the elbow, the niche and the cross-piece by the plate
    const pipeTo = q =>
      addEnt({
        type: 'pipe',
        sys: q.s,
        d: 16,
        mat: 'PE-Xc (PEX) сшитый полиэтилен',
        pts: [
          [q.p.x, q.p.y - 500, 40],
          [q.p.x, q.p.y, 40],
          [q.p.x, q.p.y, q.z]
        ].map(p => Object.assign(P(p[0], p[1]), { z: p[2] })),
        z: 40,
        layer: 'Водоснабжение',
        ins: 0
      });
    const spec = es => {
      const M = new Map();
      for (const e of es)
        XT.pipe.spec(e, (s_, k, init, fn) => {
          if (!M.has(k)) M.set(k, { name: init.name, u: init.u, q: 0, ids: [] });
          fn(M.get(k));
        });
      return [...M.values()];
    };
    S.ents = S.ents.filter(x => x.type === 'wall');
    for (const [k, re] of [
      ['gb', /^Ниша в стене \(газобетон\) под монтажную пластину TECE, 240×50×/],
      ['ps75', /^Профиль ПН 28\/27/]
    ]) {
      const f = mk(k, { pitch: 150 }),
        s = woutSeat(f);
      const pp = portsOf(f).map(pipeTo);
      documentState.docVer++;
      const r = pwRuns(pp[0])[0];
      ok(r && Math.abs(r.ax + r.host.off - (s.fin - s.axis)) < 0.01, k + ': the riser goes on the axis of the elbow');
      const PP = pwPath(pp[0], {
        pts: [
          [pp[0].pts[1].x, pp[0].pts[1].y, 40],
          [pp[0].pts[2].x, pp[0].pts[2].y, 550]
        ],
        bends: []
      });
      ok(Math.abs(PP.pts[1][1] - (pp[0].pts[2].y + s.fin - s.axis)) < 0.01, 'path');
      const N = spec(pp).filter(x => re.test(x.name));
      ok(N.length === 1 && N[0].q > 0, k + ': ' + spec(pp).map(x => x.name));
      if (k === 'gb') ok(r.D >= r.ax + r.od / 2 - 0.01, 'the chase takes the pipe');
      for (const p of pp) {
        const mb = MB();
        pwBuild3(p, mb);
      }
    }
    // --- 7. an outlet of an older project has no field: the bar, the depth and the rows as before
    const old = mk('gb', { fix: undefined, snd: undefined }, -1500);
    ok(!woutSeat(old) && !woutIssues(old).length, 'no plate system');
    ok(has(rows(old), /^TECE 720528 /, 1) && !has(rows(old), /720524|718026/), 'the old rows');
    ok(FIXK.wout.cfg().fix === undefined && FIXK.wout.cfgNew().fix === 'auto', 'only a new outlet is «auto»');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
