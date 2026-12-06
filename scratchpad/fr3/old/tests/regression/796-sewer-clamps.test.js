// The fixing of the sewer (plumbing/clamp-fix.js, pipeClampFix in pipe-network.js): a clamp is fixed to a wall or to the slab over the pipe, the nut socket looks to that surface, a threaded rod goes
// from the socket to it (the stock rods are cut, anchors / hanger bolts in the specification); a pipe on the floor / in the screed has no clamps; the switch «Хомуты» of the document and of the pipe;
// the size of the clamp (sewClampGap): a pipe too near a wall gets a warning, a sufficient lay keeps the clamp out of the wall (the meshes); the riser of POLO-KAL NG; the series pp and polokal.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= (t || 0.6), m + ': ' + a + ' ≠ ' + b);
    window.__legacySample = false;
    await new Promise(r => setTimeout(r, 300));
    const bump = () => {
      documentState.docVer++;
    };
    const reset = () => {
      S.ents.length = 0;
      S.x = S.x || {};
      delete S.x.clamps;
      bump();
      // the wall along y = 0, 200 thick: its face on the pipe side is y = 100
      addEnt({
        type: 'wall',
        a: P(-2000, 0),
        b: P(9000, 0),
        th: 200,
        h: 2700,
        z: 0,
        wt: S.wtypes[0].id,
        layer: 'Стены'
      });
      bump();
    };
    const pipe = (d, y, z, ex, x1) =>
      addEnt(
        Object.assign(
          {
            type: 'pipe',
            sys: 'k',
            mat: 'ПП малошумный',
            d,
            pts: [P(0, y), P(x1 || 4000, y)],
            z,
            slope: 0,
            layer: 'Канализация'
          },
          ex || {}
        )
      );
    const specOf = e => {
      const rows = [];
      XT.pipe.spec(e, (s_, k, init, f) => {
        const r = { q: 0, ids: [] };
        f && f(r);
        const x = rows.find(y => y[0] === init.name);
        if (x) x[1] += r.q;
        else rows.push([init.name, r.q]);
      });
      return rows;
    };
    const qOf = (rows, re) => rows.filter(r => re.test(r[0])).reduce((s, r) => s + r[1], 0);
    const msgs = e => sewerChecks(e).map(c => c.msg);
    const SB = slabUnderside();
    ok(SB > 2500 && SB < 3000, 'the slab underside of the level: ' + SB);

    // ---------- 1. sizes of the clamp
    ok(
      sewClampGap(110, { ser: 'polokal' }) === 90 &&
        sewClampGap(90, { ser: 'polokal' }) === 79 &&
        sewClampGap(50, { ser: 'polokal' }) === 49 &&
        sewClampGap(40, { ser: 'polokal' }) === 41,
      'gap polokal by DN'
    );
    ok(sewClampGap(110, { ser: 'polokal', clip: 'hs' }) === 78, 'gap HS');
    ok(sewClampGap(110) === 75 && sewClampGap(32) === 36 && sewClampGap(75) === 57, 'gap pp (parametric)');

    // ---------- 2. under the slab: the socket up, the rods to the slab
    reset();
    let e = pipe(110, 3000, 2300, { sser: 'polokal' });
    bump();
    let fx = pipeClampFix(e);
    ok(fx.length >= 3 && fx.every(c => c.kind === 'ceil' && c.dir[2] === 1), 'ceiling: all clamps to the slab');
    near(fx[0].rod, SB - 2300 - 89.2, 0.01, 'rod = distance − socket');
    ok(!fx[0].direct, 'a long rod');
    near(fx.length, pipeClamps(e).length, 0, 'pipeClamps = the fixing');
    let rows = specOf(e);
    const L = rodLen(fx[0].rod);
    ok(L === Math.ceil((SB - 2300 - 89.2 + 40) / 10) * 10, 'rod length with the allowance');
    ok(
      qOf(rows, /POLO-CLIP|Poloplast POLO-KAL NG 0181/) === fx.length,
      'clamps in the specification: ' + JSON.stringify(rows)
    );
    ok(qOf(rows, /Анкер-цанга M8/) === fx.length, 'anchors = clamps');
    const per = Math.floor(1000 / L);
    ok(
      qOf(rows, /Шпилька резьбовая M8.*хлыст 1 м/) === Math.ceil(fx.length / per),
      'stock rods by cutting: ' + JSON.stringify(rows) + ' L=' + L
    );
    ok(!rows.some(r => /Шпилька-шуруп/.test(r[0])), 'no hanger bolts under the slab');
    // 2 m stock
    S.x.clamps = { stock: 2000 };
    bump();
    rows = specOf(e);
    ok(qOf(rows, /хлыст 2 м/) === Math.ceil(fx.length / Math.floor(2000 / L)), '2 m stock: ' + JSON.stringify(rows));
    delete S.x.clamps;
    bump();
    // a very long rod: no support in reach
    const far = pipe(110, 3000, 1000, { sser: 'polokal' });
    bump();
    ok(
      pipeClampFix(far).every(c => c.kind === 'far') && msgs(far).some(m => /далеко до опоры/.test(m)),
      'far from the slab: a warning'
    );
    ok(
      !specOf(far).some(r => /Шпилька|Анкер/.test(r[0])) && qOf(specOf(far), /POLO-KAL NG 0181/) > 0,
      'far: the clamps are counted, no rods'
    );
    ok(pipeClampFix(pipe(110, 3000, 1000, { sser: 'polokal', sat: 'none' })).length === 0, 'fixing «нет»: none');

    // ---------- 2b. a ceiling slab of the level («Плита потолка») over the pipe: its underside is the support
    reset();
    addEnt({
      type: 'slab',
      role: 'ceil',
      name: 'Плита потолка',
      th: 200,
      z: 2800,
      pts: [P(-700, 2000), P(4700, 2000), P(4700, 4000), P(-700, 4000)],
      layer: 'Перекрытия'
    });
    e = pipe(110, 3000, 2250, { sser: 'polokal' });
    bump();
    fx = pipeClampFix(e);
    ok(fx.length > 2 && fx.every(c => c.kind === 'ceil'), 'ceiling slab: ' + JSON.stringify(fx[0]));
    near(fx[0].rod, 2600 - 2250 - 89.2, 0.01, 'rod to the underside of the ceiling slab');

    // ---------- 3. along a wall: the socket to the wall
    reset();
    e = pipe(110, 250, 1200, { sser: 'polokal' });
    bump();
    fx = pipeClampFix(e);
    ok(
      fx.length >= 3 && fx.every(c => c.kind === 'wall' && Math.abs(c.dir[1] + 1) < 1e-9 && c.dir[2] === 0),
      'wall: the socket looks to the wall (−y)'
    );
    near(fx[0].t, 150, 0.01, 'axis → wall face');
    near(fx[0].rod, 150 - 89.2, 0.01, 'the rod to the wall');
    rows = specOf(e);
    ok(
      qOf(rows, /Шпилька-шуруп/) === fx.length && !rows.some(r => /Анкер-цанга/.test(r[0])),
      'the wall: hanger bolts: ' + JSON.stringify(rows)
    );
    // the other side of the wall: the clamps look to −y mirrored
    e.pts = [P(0, -250), P(4000, -250)];
    bump();
    ok(
      pipeClampFix(e).every(c => c.kind === 'wall' && c.dir[1] === 1),
      'the wall on the other side'
    );
    // a short distance: screwed on
    e.pts = [P(0, 100 + 100), P(4000, 100 + 100)];
    bump();
    fx = pipeClampFix(e);
    ok(
      fx.every(c => c.direct && c.rod < 20),
      'near the wall: screwed straight on'
    );
    // fixing forced to the slab
    e.pts = [P(0, 250), P(4000, 250)];
    e.sat = 'ceil';
    e.z = 2300;
    bump();
    ok(
      pipeClampFix(e).every(c => c.kind === 'ceil'),
      'forced to the slab'
    );

    // ---------- 4. on the floor / in the screed / in a wall: no clamps
    reset();
    e = pipe(110, 3000, 100, { sser: 'polokal' });
    bump();
    ok(
      pipeClamps(e).length === 0 && qOf(specOf(e), /POLO-CLIP|POLO-KAL NG 0181|Хомут|Шпилька/) === 0,
      'on the floor: no clamps, no rods'
    );
    e.z = -40;
    bump();
    ok(pipeClamps(e).length === 0, 'in the screed: none');
    e.z = 1000;
    e.pts = [P(0, 0), P(4000, 0)];
    bump();
    ok(pipeClamps(e).length === 0, 'in the body of a wall: none');
    e.pts = [P(0, 3000), P(4000, 3000)];
    e.z = 100;
    e.sat = 'wall';
    bump();
    ok(pipeClamps(e).length > 0, 'asked for explicitly: the clamps are there');

    // ---------- 5. the switches
    reset();
    e = pipe(110, 250, 1200, { sser: 'polokal' });
    bump();
    const n0 = pipeClamps(e).length;
    ok(n0 > 2, 'clamps on');
    S.x.clamps = { on: false };
    bump();
    ok(
      pipeClamps(e).length === 0 && qOf(specOf(e), /POLO-KAL NG 0181|Шпилька|Анкер/) === 0,
      'global off: no clamps, no rods'
    );
    ok(!msgs(e).some(m => /не помещается/.test(m)), 'off at a sufficient lay: no message');
    delete S.x.clamps;
    e.sclon = '0';
    bump();
    ok(pipeClamps(e).length === 0, 'the pipe off');
    ok(
      /data-x="sclon"/.test(XT.pipe.panel(e)) && /data-x="sat"/.test(XT.pipe.panel(e)),
      'panel: «Хомуты», «Крепление»'
    );
    e.sclon = '';
    bump();
    ok(pipeClamps(e).length === n0, 'back on');
    const t0 = clampToggle();
    ok(t0 === false && S.x.clamps.on === false && pipeClamps(e).length === 0, 'the toggle off');
    ok(clampToggle() === true && pipeClamps(e).length === n0, 'the toggle on');
    ok(CMDS.clamps && CMDS.clamps.t === 'ХОМУТЫ', 'the command');

    // ---------- 6. the size: a lay too near the wall
    reset();
    e = pipe(110, 100 + 70, 1200, { sser: 'polokal', sat: 'wall' });
    bump();
    let m = msgs(e).find(x => /не помещается/.test(x));
    ok(m && /Ø110 в 70 мм от стены/.test(m) && /не меньше 90 мм/.test(m), 'a warning: ' + m);
    ok(sewerChecks(e).find(c => /не помещается/.test(c.msg)).lvl === 'warn', 'level warn');
    // the clamps off: the size is still checked (the setting), and may be turned off
    S.x.clamps = { on: false };
    bump();
    ok(
      msgs(e).some(x => /не помещается/.test(x)),
      'off: the size is still checked'
    );
    S.x.clamps = { on: false, gap: false };
    bump();
    ok(!msgs(e).some(x => /не помещается/.test(x)), 'gap off: no check');
    delete S.x.clamps;
    // a pipe along a wall fixed to the slab: the ring of the clamp must not touch the wall
    e.sat = 'ceil';
    e.pts = [P(0, 100 + 50), P(4000, 100 + 50)];
    bump();
    ok(
      msgs(e).some(x => /Ø110 в 50 мм от стены/.test(x)),
      'along a wall: the ring: ' + msgs(e).join('|')
    );
    e.pts = [P(0, 100 + 90), P(4000, 100 + 90)];
    e.sat = 'wall';
    bump();
    ok(!msgs(e).some(x => /не помещается/.test(x)), 'the least lay: no message');

    // ---------- 7. the meshes: the clamp does not go into the wall at the least lay, does at a smaller one
    const CAP = [];
    const mg0 = meshGroup;
    meshGroup = (a, o) => {
      CAP.push(a);
      return mg0(a, o);
    };
    const inWall = (ser, d, y) => {
      reset();
      const p = pipe(d, y, 1200, { sser: ser, sat: 'wall' });
      bump();
      CAP.length = 0;
      XT.pipe.build3(p);
      let n = 0,
        tot = 0;
      for (const ms of CAP)
        for (const mm of ms)
          if (/^(Хомут|Клипс)/.test(mm.tag || ''))
            for (let i = 0; i < mm.pos.length; i += 3) {
              tot++;
              if (mm.pos[i + 1] < 100 - 0.01) {
                n++;
                if (process.env.DBG) console.log('IN', mm.tag, mm.pos[i], mm.pos[i + 1], mm.pos[i + 2]);
              }
            }
      return { n, tot };
    };
    for (const [ser, d] of [
      ['pp', 110],
      ['pp', 32],
      ['pp', 75],
      ['polokal', 110],
      ['polokal', 50]
    ]) {
      const g = sewClampGap(d, { ser });
      let r = inWall(ser, d, 100 + g);
      ok(
        r.tot > 0 && r.n === 0,
        `${ser} DN${d}: at the least lay (${g}) the clamp is out of the wall: ${r.n}/${r.tot}`
      );
      r = inWall(ser, d, 100 + g - 8);
      ok(r.n > 0, `${ser} DN${d}: 8 mm nearer — the clamp goes into the wall`);
    }
    meshGroup = mg0;

    // ---------- 8. the series pp: the clamps by the same rules
    reset();
    e = pipe(110, 3000, 2300, {});
    bump();
    rows = specOf(e);
    ok(
      pipeClampFix(e).every(c => c.kind === 'ceil') &&
        qOf(rows, /Хомут с резиновым уплотнением Ø110/) > 0 &&
        qOf(rows, /Анкер-цанга/) > 0,
      'pp: ceiling: the old row and rods: ' + JSON.stringify(rows)
    );
    e.z = 100;
    bump();
    ok(pipeClamps(e).length === 0 && qOf(specOf(e), /Хомут/) === 0, 'pp on the floor: none');
    // the water pipes are not touched
    const w = addEnt({
      type: 'pipe',
      sys: 'hvs',
      mat: PMAT.water[0],
      d: 20,
      pts: [P(0, 3000), P(3000, 3000)],
      z: 300,
      layer: 'Водоснабжение'
    });
    bump();
    ok(pipeClampFix(w).every(c => c.kind === 'plain') && pipeClamps(w).length > 0, 'water pipes: as before');

    // ---------- 9. the riser POLO-KAL NG
    reset();
    const riser = cfg =>
      addEnt({
        type: 'fix',
        kind: 'riserK',
        p: P(3000, 3000),
        rot: 0,
        z: 0,
        cfg: Object.assign(FIXK.riserK.cfg(), { top: 3000, rev: 0, sser: 'polokal' }, cfg || {}),
        layer: 'Сантехника'
      });
    const rspec = r => FIXK.riserK.spec(r).map(x => [x[1], x[2]]);
    let r1 = riser({ y: 140 });
    bump();
    let Lr = rkLayout(r1, riserKTees(r1));
    ok(
      Lr.clampFx.length === Lr.clamps.length &&
        Lr.clamps.length >= 2 &&
        Lr.clampFx.every(c => c.kind === 'wall' && c.dir[1] === -1),
      'riser: the clamps look to the wall'
    );
    near(Lr.clampFx[0].rod, 140 - 89.2, 0.01, 'riser: the rod to the wall');
    ok(
      qOf(rspec(r1), /Шпилька-шуруп/) === Lr.clamps.length,
      'riser: bolts in the specification: ' + JSON.stringify(rspec(r1))
    );
    ok(!rkChecks(r1, riserKTees(r1)).some(x => /не помещается|далеко/.test(x)), 'riser at 140: no messages');
    r1.cfg.y = 80;
    bump();
    ok(
      rkChecks(r1, riserKTees(r1)).some(x =>
        /Ø110 в 80 мм от стены: хомут не помещается, нужно не меньше 90 мм/.test(x)
      ),
      'riser at 80: the size warning'
    );
    r1.cfg.y = 600;
    bump();
    Lr = rkLayout(r1, riserKTees(r1));
    ok(
      Lr.clampFx.every(c => !c.direct) && qOf(rspec(r1), /Анкер|Шпилька-шуруп/) > 0,
      'riser far from the wall: long rods'
    );
    r1.cfg.y = 1500;
    bump();
    ok(
      rkChecks(r1, riserKTees(r1)).some(x => /далеко до опоры/.test(x)),
      'riser: far from the wall'
    );
    r1.cfg.y = 140;
    r1.cfg.sclon = '0';
    bump();
    Lr = rkLayout(r1, riserKTees(r1));
    ok(Lr.clamps.length === 0 && qOf(rspec(r1), /POLO-KAL NG 0181|Шпилька/) === 0, 'riser: clamps off');
    delete r1.cfg.sclon;
    r1.cfg.sat = 'none';
    bump();
    ok(rkLayout(r1, riserKTees(r1)).clamps.length === 0, 'riser: fixing «нет»');
    ok(
      FIXK.riserK.panel(r1).some(x => x[1] === 'cfg.sclon') && FIXK.riserK.panel(r1).some(x => x[1] === 'cfg.sat'),
      'riser panel'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
