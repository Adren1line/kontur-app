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
    const last = () => S.ents[S.ents.length - 1];

    /* 1. drawing a rigid galvanised duct: the turns are only what its elbows make (90 / 45), also with a slope */
    const c = mkDuct();
    c.onPoint(P(0, 5000));
    c.onPoint(P(3000, 5000));
    c.onPoint(P(5000, 6200)); // about 31° off the run: becomes 45°
    c.onPoint(P(3000, 9000)); // about 80° off the new heading: becomes 90°
    c.onEnter();
    const d1 = last();
    ok(d1.type === 'duct' && !d1.flex, 'a rigid duct');
    const T1 = ductTurns(d1);
    ok(T1.length === 2, 'two turns: ' + JSON.stringify(T1.map(t => t.deg)));
    ok(
      T1.every(t => Math.abs(t.deg - 45) < 1 || Math.abs(t.deg - 90) < 1),
      'only 45 / 90: ' + JSON.stringify(T1.map(t => t.deg))
    );
    ok(ductBadTurns(d1).length === 0, 'the catalogue makes every turn');
    ok(
      ductLib(d1).ang.join() === '45,90' && ductLib(d1).vang.join() === '45,90',
      'galvanised: 45 and 90, level and vertical'
    );

    // a slope: the straight part itself goes at an angle (no elbow for a slope of a few percent)
    const c2 = mkDuct();
    c2.onInput('у');
    c2.onValue(2);
    c2.onPoint(P(0, 1000));
    c2.onPoint(P(4000, 1000));
    c2.onPoint(P(8000, 1000));
    c2.onEnter();
    const d2 = last();
    ok(
      d2.pts.length === 3 && d2.pts.every(p => p.z != null),
      'every point has its height: ' + JSON.stringify(d2.pts.map(p => p.z))
    );
    const dz = d2.pts[1].z - d2.pts[0].z;
    ok(Math.abs(dz - 80) <= 1 && Math.abs(d2.pts[2].z - d2.pts[1].z - 80) <= 1, '2 % of 4 m = 80 mm: ' + dz);
    ok(ductTurns(d2).length === 0 && ductBadTurns(d2).length === 0, 'a slope is not a turn');
    ok(build3(d2).raw.length, 'builds sloped');

    /* 2. the specification of a galvanised duct: bars, nipples with sealant; rectangular — bus rail, corners, clips */
    const rows = e => ductSysRows(e).map(r => r.name);
    const dl = addEnt({
      type: 'duct',
      pts: [P(0, 3000), P(7000, 3000)],
      shape: 'round',
      d: 160,
      w: 160,
      hh: 160,
      sys: 'П1',
      mat: 'Оцинкованная сталь',
      flow: 300,
      layer: lay
    });
    const rr = rows(dl);
    ok(
      rr.some(n => /спирально-навивной/.test(n) && /3000/.test(n) && /t=0,5/.test(n)),
      'round bars of 3 m: ' + rr
    );
    ok(rr.some(n => /Ниппель/.test(n)) && rr.some(n => /Герметик/.test(n)), 'nipples and sealant: ' + rr);
    const dr = addEnt({
      type: 'duct',
      pts: [P(0, 0), P(6000, 0)],
      shape: 'rect',
      d: 300,
      w: 400,
      hh: 200,
      sys: 'П1',
      mat: 'Оцинкованная сталь',
      flow: 300,
      layer: lay
    });
    const rq = rows(dr);
    ok(
      rq.some(n => /L = 1500/.test(n) && /t=0,7/.test(n)),
      'rect bars of 1.5 m (the rail): ' + rq
    );
    ok(
      rq.some(n => /Шина/.test(n)) && rq.some(n => /Уголок/.test(n)) && rq.some(n => /клипс/.test(n)),
      'bus rail, corners, clips: ' + rq
    );
    ok(build3(dr).raw.length, 'rect builds');

    /* 3. the spigots of a unit give the section of the duct that comes to them */
    S.ents.length = 0;
    documentState.docVer++;
    const ahu = addEnt({
      type: 'hvu',
      kind: 'ahu',
      model: 'komf-r700f',
      flow: 535,
      sysS: 'П1',
      sysE: 'В1',
      p: P(6000, 3000),
      rot: 0,
      layer: lay
    });
    const room = hvSpigots(ahu).find(q => q.role === 'sup');
    const sil = addEnt({
      type: 'hvu',
      kind: 'sil',
      p: P(8400, 2200),
      rot: 0,
      d: 200,
      L: 900,
      sys: 'П1',
      z: room.p[2],
      layer: lay
    });
    ok(flexConnect(sil, null, { rigid: true }) >= 1, 'silencer → AHU: ' + flexConnect.why);
    const rg = S.ents.find(e => e.rigid);
    const e2 = rg.pts[rg.pts.length - 1];
    const endSp = hvSpigots(ahu).find(q => Math.hypot(q.p[0] - e2.x, q.p[1] - e2.y) < 2);
    ok(endSp, 'on a spigot of the unit');
    // the duct has the section of the silencer it starts from; at the unit (another Ø) a transition takes the spigot section
    ok(rg.shape === 'round' && rg.d === sil.d, 'section of the first spigot: ' + rg.d);
    const tt = ductTransitions(rg);
    ok(
      tt.length === 1 && tt[0].d2 === endSp.d && tt[0].d1 === rg.d,
      'transition to Ø' + endSp.d + ': ' + JSON.stringify(tt)
    );
    ok(
      Math.hypot(e2.x - endSp.p[0], e2.y - endSp.p[1]) < 1 && Math.abs((e2.z != null ? e2.z : rg.z) - endSp.p[2]) < 2,
      'the duct end sits on the spigot tip, no gap'
    );
    // a straight exit of 100–150 mm along the axis before the turn
    const prev = rg.pts[rg.pts.length - 2];
    const exitL = Math.hypot(e2.x - prev.x, e2.y - prev.y);
    ok(
      exitL >= 99 && exitL <= 151,
      'rigid straight exit is 100–150 mm: ' + exitL + JSON.stringify(rg.pts.map(p => [p.x, p.y]))
    );
    const cross = ((e2.x - prev.x) * endSp.dir[1] - (e2.y - prev.y) * endSp.dir[0]) / exitL;
    ok(Math.abs(cross) < 0.03, 'along the spigot axis');

    // by hand: the same exit at the start of a duct
    const sp2 = hvSpigots(ahu).find(q => q.role === 'sup');
    const ch = mkDuct();
    ch.onPoint(P(sp2.p[0], sp2.p[1]));
    ch.onPoint(P(sp2.p[0] + 1500, sp2.p[1] - 1500));
    ch.onEnter();
    const dh = last();
    const f0 = dh.pts[0],
      f1 = dh.pts[1];
    ok(dh.pts.length >= 3, 'an exit point was put: ' + JSON.stringify(dh.pts.map(p => [p.x, p.y])));
    const eh = Math.hypot(f1.x - f0.x, f1.y - f0.y);
    ok(eh >= 99 && eh <= 151, 'hand drawing: exit ' + eh);
    ok(dh.d === sp2.d, 'hand drawing takes the spigot section');

    /* 4. a ducted air conditioner has rectangular spigots by default: the duct takes W×H of the flange */
    const ac = addEnt({
      type: 'ac',
      kind: 'duct',
      cap: 3.5,
      p: P(1000, 8000),
      rot: 0,
      z: null,
      drain: 'pump',
      route: [],
      name: 'К1',
      layer: ensureLayer('Кондиционирование')
    });
    const rs = acSpigots(ac).filter(q => q.shape === 'rect');
    ok(rs.length === 2, 'rectangular spigots of the supply and the return: ' + acSpigots(ac).map(q => q.shape));
    ok(
      rs.every(q => q.w > 100 && q.hh > 100),
      'section of the catalogue'
    );
    const sq = rs.find(q => q.role === 'sup');
    const cr = mkDuct();
    cr.onPoint(P(sq.p[0], sq.p[1]));
    cr.onPoint(P(sq.p[0] + 3000, sq.p[1] + 3000));
    cr.onEnter();
    const da = last();
    ok(
      da.shape === 'rect' && da.w === sq.w && da.hh === sq.hh,
      'rect duct from the AC: ' + da.shape + da.w + '×' + da.hh
    );
    ok(build3(da).raw.length && build3(ac).raw.length, 'builds');
    ok(!S.ents.some(e => e.type === 'hvu' && (e.kind === 'plen' || e.kind === 'dbox')), 'no adapters / boxes added');

    /* 5. a flexible connection also leaves a spigot straight before it turns */
    S.ents.length = 0;
    documentState.docVer++;
    const ahu2 = addEnt({
      type: 'hvu',
      kind: 'ahu',
      model: 'komf-r700f',
      flow: 535,
      sysS: 'П1',
      sysE: 'В1',
      p: P(6000, 3000),
      rot: 0,
      layer: lay
    });
    const pl = addEnt({
      type: 'hvu',
      kind: 'plen',
      p: P(6000, 800),
      rot: 0,
      L: 1000,
      W: 150,
      H: 250,
      n: 2,
      d: 125,
      conn: 'top',
      slots: 2,
      sw: 30,
      flow: 200,
      sys: 'П1',
      layer: lay
    });
    ok(flexConnect(pl) >= 1, 'flex: ' + flexConnect.why);
    const fx = S.ents.find(e => e.flex);
    const sf = hvSpigots(ahu2)
      .concat(hvSpigots(pl))
      .find(q => Math.hypot(q.p[0] - fx.pts[0].x, q.p[1] - fx.pts[0].y) < 2);
    ok(sf, 'flex starts on a spigot');
    ok(fx.pts.length >= 2 && build3(fx).raw.length, 'flex builds');
    const tr = flexTrace(fx);
    const a0 = tr[0],
      a1 = tr.find(p => Math.hypot(p[0] - a0[0], p[1] - a0[1], p[2] - a0[2]) > 90);
    ok(a1, 'the hose leaves straight for at least 90 mm');

    /* 6. surface: PVC is smooth, a flexible duct is ribbed (the flag of the mesh group) */
    const pv = addEnt({
      type: 'duct',
      pts: [P(0, 0), P(3000, 0)],
      shape: 'round',
      d: 160,
      w: 160,
      hh: 160,
      sys: 'П1',
      mat: PVC_MAT,
      flow: 100,
      layer: lay
    });
    const meshes = build3(pv).raw;
    ok(meshes.length && !meshes.some(m => m.crease), 'PVC: no ribbed group');
    const fl = addEnt({
      type: 'duct',
      pts: [P(0, 500), P(3000, 500)],
      shape: 'round',
      d: 160,
      w: 160,
      hh: 160,
      sys: 'П1',
      mat: 'Гибкий алюминиевый',
      flex: true,
      flow: 100,
      layer: lay
    });
    ok(
      build3(fl).raw.some(m => m.crease),
      'flexible duct: ribbed group'
    );

    /* 7. transitions between a rectangle and a circle (and between two rectangles) at a spigot */
    S.ents.length = 0;
    documentState.docVer++;
    const ac3 = addEnt({
      type: 'ac',
      kind: 'duct',
      cap: 3.5,
      p: P(1000, 8000),
      rot: 0,
      z: null,
      drain: 'pump',
      route: [],
      name: 'К1',
      layer: ensureLayer('Кондиционирование')
    });
    const rsp = acSpigots(ac3).find(q => q.role === 'sup' && q.shape === 'rect');
    const zr = Math.round(rsp.p[2]);
    const dirR = [rsp.dir[0], rsp.dir[1]];
    const mk = (sh, extra) =>
      addEnt({
        type: 'duct',
        pts: [
          { x: rsp.p[0], y: rsp.p[1], z: zr },
          { x: rsp.p[0] + dirR[0] * 1500, y: rsp.p[1] + dirR[1] * 1500, z: zr },
          { x: rsp.p[0] + dirR[0] * 1500 + 2000, y: rsp.p[1] + dirR[1] * 1500, z: zr }
        ],
        shape: sh,
        sys: 'П1',
        mat: 'Оцинкованная сталь',
        flow: 300,
        layer: lay,
        ...extra
      });
    const same = mk('rect', { d: 300, w: rsp.w, hh: rsp.hh });
    ok(ductTransitions(same).length === 0, 'same section: no transition');
    const rnd = mk('round', { d: 200, w: 200, hh: 200 });
    const t1 = ductTransitions(rnd);
    ok(
      t1.length === 1 && t1[0].s2.shape === 'rect' && t1[0].s1.shape === 'round',
      'round duct at a rect spigot: ' + JSON.stringify(t1)
    );
    ok(
      ductSysRows(rnd) && build3(rnd).raw.some(m => /^Переход .*×.*\/Ø200$/.test(m.tag || '')),
      'the loft is built and tagged: ' + build3(rnd).raw.map(m => m.tag)
    );
    drawDuct(rnd, '#fff', { trans: t1 });
    const rct = mk('rect', { d: 300, w: rsp.w + 100, hh: rsp.hh });
    const t2 = ductTransitions(rct);
    ok(t2.length === 1 && t2[0].s1.shape === 'rect' && t2[0].s2.shape === 'rect', 'rect to rect of another size');
    ok(trName(t1[0]) === rsp.w + '×' + rsp.hh + '/Ø200', 'name: ' + trName(t1[0]));
    // a rectangular duct at a round spigot of the unit
    const ahu3 = addEnt({
      type: 'hvu',
      kind: 'ahu',
      model: 'komf-r700f',
      flow: 535,
      sysS: 'П1',
      sysE: 'В1',
      p: P(9000, 3000),
      rot: 0,
      layer: lay
    });
    const rs3 = hvSpigots(ahu3).find(q => q.role === 'sup');
    const z3 = Math.round(rs3.p[2]);
    const rd = addEnt({
      type: 'duct',
      pts: [
        { x: rs3.p[0], y: rs3.p[1], z: z3 },
        { x: rs3.p[0] + rs3.dir[0] * 1500, y: rs3.p[1] + rs3.dir[1] * 1500, z: z3 }
      ],
      shape: 'rect',
      d: 300,
      w: 400,
      hh: 200,
      sys: 'П1',
      mat: 'Оцинкованная сталь',
      flow: 300,
      layer: lay
    });
    const t3 = ductTransitions(rd);
    ok(t3.length === 1 && t3[0].s2.shape === 'round' && t3[0].s2.d === rs3.d, 'rect duct at a round spigot');
    ok(
      build3(rd).raw.some(m => /^Переход 400×200\/Ø/.test(m.tag || '')),
      'rect → round loft tag'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
