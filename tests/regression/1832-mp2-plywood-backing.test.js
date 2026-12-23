// mp2. The backing of a TECE plate in a plasterboard frame is a sheet of plywood between two studs by default (the owner 2026-12-23): behind the shelves, never in the board, with a window for the deep part of
// the plate and slots for the pipes; m² and the screws once per outlet; the profile and the timber by choice (the outlet, then the pipe).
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
    const spec = es => {
      const M = new Map();
      for (const e of es)
        XT.pipe.spec(e, (s_, k, init, fn) => {
          if (!M.has(k)) M.set(k, { name: init.name, u: init.u, q: 0, ids: [] });
          fn(M.get(k));
        });
      return [...M.values()];
    };
    for (const k of ['ps50', 'ps75'])
      for (const cfg of [{ sys: 'h' }, { pitch: 150 }, { sys: 'hgc', pitch: 75 }, { fix: '720550', pitch: 150 }]) {
        S.ents = S.ents.filter(e => e.type === 'wall');
        const e = mk(k, cfg),
          s = woutSeat(e),
          m = k + ' ' + s.art,
          pp = portsOf(e).map(q => pipeTo(q));
        documentState.docVer++;
        const r = pwRuns(pp[0])[0];
        ok(near(r.ax, -s.axis), `${m}: the axis of the pipe ${r.ax} = the axis of the elbow ${-s.axis}`);
        const Q = mtpPly(s, s.xs, r.od);
        ok(
          Q.th === 18 && Q.y <= -s.W.skin - s.P.t + 1e-6,
          m + ': the sheet stands behind the shelves, not in the board: ' + Q.y
        );
        ok(-Q.y + Q.th <= s.W.skin + s.W.cav, m + ': inside the cavity');
        // the deep part of the plate is in a window, the shelves are over the sheet
        const inHole = (x, z) => Q.holes.some(h => x > h[0] && x < h[2] && z > h[1] && z < h[3]);
        for (const x of s.xs) ok(inHole(x, 0), m + ': the elbow at ' + x + ' is in the window');
        for (const w of s.wings)
          ok(!inHole((w[0] + w[1]) / 2, (s.P.z[0] + s.P.z[1]) / 2), m + ': the shelf is on the sheet');
        // a pipe in the thickness of the sheet has a slot
        if (s.axis + r.od / 2 > Q.y - Q.th) for (const x of s.xs) ok(inHole(x, Q.z0 + 5), m + ': the slot');
        const R = spec(pp),
          ply = R.filter(x => /^Фанера ФСФ 18 мм/.test(x.name)),
          scr = R.filter(x => /^Саморез .*фанерной/.test(x.name));
        const b = pwBar(r),
          N = pwSheetEnds(b);
        // one end stands on the web of a stud, the other at the flanges of a stud open to the bay
        ok(N.t0 >= b.a && N.t1 <= b.b && N.open.length === (b.da > 0) + (b.db < 0), m + ': ends');
        const cnt = re => (R.find(x => re.test(x.name)) || { q: 0 }).q;
        ok(cnt(/^Уголок стальной 25×25×2/) === 2 && cnt(/^Брусок 40×50/) === N.open.length, m + ': the fixing');
        ok(
          ply.length === 1 && ply[0].u === 'м²' && near(ply[0].q, ((N.t1 - N.t0) * 150) / 1e6, 0.0011),
          `${m}: m² ${JSON.stringify(R)}`
        );
        ok(
          scr.length === 1 && scr[0].q === 3 * (4 + N.open.length) && !R.some(x => /Профиль ПН|Брус 50/.test(x.name)),
          m + ': screws'
        );
        const mb = MB();
        pwBuild3(pp[0], mb);
        ok(pwRows(pp[0])[1][3][0][1].includes('фанера'), 'the panel of the pipe names the backing of the outlet');
        // the choice of the outlet and of the pipe
        e.cfg.bar = 'pn';
        documentState.docVer++;
        ok(
          spec(pp).some(x => /^Профиль ПН 28/.test(x.name)) && !spec(pp).some(x => /Фанера/.test(x.name)),
          'the profile'
        );
        for (const p of pp) p.wlb = 'wood';
        documentState.docVer++;
        ok(
          spec(pp).some(x => /^Брус/.test(x.name)),
          'the timber by the pipe'
        );
        pwBuild3(pp[0], MB());
      }
    // masonry has a niche, no backing
    const g = mk('gb', { pitch: 150 }),
      gp = portsOf(g).map(q => pipeTo(q));
    documentState.docVer++;
    ok(spec(gp).some(x => /^Ниша/.test(x.name)) && !spec(gp).some(x => /Фанера/.test(x.name)), 'a niche');
    ok(near(pwRuns(gp[0])[0].ax, -woutSeat(g).axis), 'masonry: the axis');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
