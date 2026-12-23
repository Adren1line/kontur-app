// mp2. The outlets saved before (v59.256: `cfg.fix` without `elb` / `bar`, and still older ones) keep their elbow, extension, seat, port and backing; the angle valve of a new outlet is screwed into the thread: its
// rosette on the finished face, the hose follows it.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t = 0.06) => Math.abs(a - b) <= t;
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    S.wtypes = defaultWallTypes();
    const base = S.wtypes.find(t => t.id === 'wt_c111');
    S.wtypes.push({ ...base, id: 'wt_ps75', prof: 75 }, { ...base, id: 'wt_ps50', prof: 50 });
    const W = {};
    ['ps50', 'ps75', 'gb'].forEach((k, i) => {
      const th = computeType(S.wtypes.find(t => t.id === 'wt_' + k)).total;
      W[k] = addEnt({
        type: 'wall',
        a: P(-3000, i * 4000),
        b: P(3000, i * 4000),
        th,
        h: 2700,
        z: 0,
        wt: 'wt_' + k,
        layer: 'Стены'
      });
    });
    const tile = (k, on) => {
      const w = W[k];
      w.zones = on
        ? [
            newZone({ w, wi: wallInfo(w), side: -1 }, 0, 6000, 0, 2400, {
              k: 'tile',
              col: '#ddd',
              joint: 'tile',
              mount: 'surface'
            })
          ]
        : [];
      documentState.docVer++;
    };
    const mk = (k, cfg, x = 300) => {
      const w = W[k];
      const e = addEnt({
        type: 'fix',
        kind: 'wout',
        p: P(x, w.a.y - w.th / 2),
        rot: 0,
        host: w.id,
        z: 0,
        cfg: { ...FIXK.wout.cfg(), ...FIXK.wout.cfgNew(), sew: 0, ...cfg },
        layer: 'Сантехника'
      });
      documentState.docVer++;
      return e;
    };
    const rows = e => FIXK.wout.spec(e).map(r => r[1] + ' × ' + r[2]);
    const pipeTo = (q, x) =>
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
        ins: 0,
        ...x
      });
    const names = es => {
      const M = new Set();
      for (const e of es) XT.pipe.spec(e, (s_, k, init) => M.add(init.name));
      return [...M];
    };
    for (const k of ['ps50', 'ps75', 'gb']) tile(k, true);
    const OLD = { elb: undefined, bar: undefined, sink: undefined, trim: undefined, sinkA: undefined };
    const e = mk('ps75', { pitch: 150, ...OLD }),
      s = woutSeat(e),
      pp = portsOf(e).map(q => pipeTo(q));
    documentState.docVer++;
    ok(
      s.elb === null && near(s.yT, -12.5 - 54 + 2 + 2 + 4.2 + 42, 0.3) && near(s.ext, 13 - s.yT),
      'the old seat ' + s.yT
    );
    ok(
      portsOf(e).every(q => near(q.y, 13)),
      'the port on the finished face'
    );
    ok(rows(e).some(r => /^TECE 768516/.test(r)) && rows(e).some(r => /^Удлинитель/.test(r)), rows(e).join('; '));
    ok(!woutIssues(e).some(i => /Уголок|удлинитель/.test(i.msg)), 'no new remarks');
    ok(
      names(pp).some(n => /^Профиль ПН 28/.test(n)) && !names(pp).some(n => /Фанера/.test(n)),
      'the old backing: ' + names(pp)
    );
    for (const p of pp) p.wlb = 'ply';
    documentState.docVer++;
    ok(names(pp).includes('Фанера 18 мм, полоса 150 мм (закладная под водорозетки)'), 'the old strip of plywood');
    const rowsOf = FIXK.wout.panel(e).filter(r => ['cfg.elb', 'cfg.bar'].includes(r[1]));
    ok(
      rowsOf.length === 2 && rowsOf.every(r => r[3][0][0] === '' && /старом проекте/.test(r[3][0][1])),
      'the panel says so'
    );
    const bare = mk('ps75', { fix: undefined, snd: undefined, ...OLD });
    ok(!woutSeat(bare) && !woutIssues(bare).length, 'a still older outlet');
    // --- the valve
    const at = (cfg, k = 'ps75') => {
      S.ents = S.ents.filter(x => x.type === 'wall');
      const w = mk(k, { sys: 'h', valve: true, h: 900, ...cfg });
      const q = woutValveFor({ ...w, id: 'machine' }, { s: 'hvs', x: 0, z: 900 });
      return { y: q[1] - WV_OUT[1], s: woutSeat(w) };
    };
    let v = at(OLD);
    ok(near(WV_OUT[1], 27.4) && near(v.y, 13), 'the old valve: the rosette on the finished face');
    v = at({ d: 20 });
    ok(near(v.y, 13), 'new: the rosette on the finished face, the tail in the extension: ' + v.y);
    v = at({ sinkA: false, trim: true });
    ok(near(v.y, 13), 'the thread cut flush');
    v = at({ elb: '768503', fix: '721005' }, 'gb');
    ok(v.s.ext > 0 && v.s.ext <= 5 && near(v.y, 13) && WV_TAIL - v.s.ext > 7, 'the thread under the face: turns stay');
    v = at({ sinkA: false });
    ok(v.s.over > 1 && near(v.y, v.s.port), 'the thread that stands out carries the rosette');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
