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
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(8000, 0), th: 200, h: 3000, layer: ensureLayer('Стены') });
    const duct = (sys, d, pts, z) =>
      addEnt({
        type: 'duct',
        pts: pts.map(([x, y]) => P(x, y)),
        shape: 'round',
        d,
        w: d,
        hh: d,
        z,
        sys,
        flow: 300,
        mat: DUCT_MATS[0],
        ins: 0,
        from: null,
        to: null,
        layer: lay
      });
    // a ducted unit: a flange of the unit's section on each side by default (no auto boxes); chambers when asked for
    const ac = addEnt({
      type: 'ac',
      kind: 'duct',
      model: 'midea-mti24',
      cap: 7,
      p: P(4000, 3000),
      rot: 0,
      z: 2800,
      drain: 'pump',
      route: [],
      name: 'К1',
      layer: ensureLayer('Кондиционирование')
    });
    let sp = acSpigots(ac);
    ok(sp.length === 2 && sp.every(q => q.shape === 'rect'), 'one flange per side by default');
    ac.supply = 'cam';
    ac.ret = 'cam';
    sp = acSpigots(ac);
    ok(
      sp.filter(q => q.role === 'sup').length === 3 && sp.filter(q => q.role === 'ret').length === 2,
      'chambers when asked'
    );
    ok(
      sp.every(q => q.sys),
      'AC systems by default: ' + sp.map(q => q.sys)
    );
    ac.cn = 4;
    ac.cd = 200;
    ok(acSpigots(ac).filter(q => q.role === 'sup' && q.d === 200).length === 4, 'supply spigots set');
    ac.ret = 'free';
    ok(!acSpigots(ac).some(q => q.role === 'ret'), 'free return: no spigots');
    ac.ret = 'rect';
    ac.rw = 800;
    ac.rh = 200;
    const rr = acSpigots(ac).find(q => q.role === 'ret');
    ok(rr && rr.shape === 'rect' && rr.w === 800 && rr.hh === 200, 'rect return flange');
    ac.supply = 'grille';
    ok(!acSpigots(ac).some(q => q.role === 'sup'), 'built-in grille: no supply spigots');
    ok(
      XT.ac.build3(ac).raw.some(m => /Щелевая решётка приточная/.test(m.tag)),
      'built-in grille drawn'
    );
    // a hose may go to a rectangular spigot now (the adapter rectangle → round): nothing near is the only reason
    ok(flexConnect(ac) === 0 && /нет ни воздуховода/.test(flexConnect.why), 'why: ' + flexConnect.why);
    ac.supply = 'cam';
    ac.ret = 'cam';
    ok(flexConnect(ac) === 0 && /нет ни воздуховода/.test(flexConnect.why), 'why nothing near: ' + flexConnect.why);
    // rigid connections with bends
    const zA = acSpigots(ac)[0].p[2];
    duct(
      'К1п',
      250,
      [
        [2000, 1500],
        [6000, 1500]
      ],
      zA + 150
    );
    duct(
      'К1з',
      250,
      [
        [2000, 5000],
        [6000, 5000]
      ],
      zA
    );
    const n = flexConnect(ac, null, { rigid: true });
    ok(n === 6, 'rigid connections ' + n);
    const rg = S.ents.filter(e => e.rigid);
    ok(rg.length === 6 && rg.every(e => !e.flex && e.tap && e.mat === DUCT_MATS[0]), 'rigid galvanized');
    const up = rg.find(e => e.sys === 'К1п');
    ok(ductBends3(up).length >= 1, 'bends counted in 3D: ' + ductBends3(up));
    ok(
      build3(up).raw.some(m => /Врезка/.test(m.tag)) && build3(up).raw.some(m => /Вальцовка/.test(m.tag)),
      'saddle and rolled joint'
    );
    ok(flexConnect(ac) === 0 && /уже подключены/.test(flexConnect.why), 'why linked');
    // a spigot is not «linked» by a main that merely passes under it at another height
    const pl = addEnt({
      type: 'hvu',
      kind: 'plen',
      p: P(3000, 5000),
      rot: 0,
      L: 1000,
      W: 150,
      H: 250,
      n: 1,
      d: 160,
      conn: 'top',
      slots: 2,
      sw: 30,
      flow: 200,
      sys: 'К1п',
      layer: lay
    });
    duct(
      'К1п',
      160,
      [
        [3000, 5000],
        [3000, 6000]
      ],
      1000
    );
    ok(flexConnect(pl) === 1, 'a duct end far below does not block the spigot');
    // wall grille with an adapter: the grille looks into the room, the box is behind the face
    const pw = placeOnWall(P(2000, 130), 'wall');
    const wl = addEnt({
      type: 'hvu',
      kind: 'plen',
      mount: 'wall',
      conn: 'side',
      p: pw.p,
      rot: pw.rot,
      L: 800,
      W: 150,
      H: 200,
      n: 1,
      d: 160,
      slots: 2,
      sw: 30,
      flow: 150,
      sys: 'П1',
      layer: lay
    });
    const g = XT.hvu.build3(wl);
    const face = g.raw.find(m => /настенная/.test(m.tag));
    ok(face, 'wall grille drawn');
    let fy = -1e9;
    for (let i = 1; i < face.pos.length; i += 3) fy = Math.max(fy, face.pos[i]);
    ok(fy > pw.p.y + 3, 'the grille stands out of the wall face into the room');
    let ymin = 1e9,
      ymax = -1e9;
    for (const m of g.raw.filter(m => /Адаптер настенной/.test(m.tag)))
      for (let i = 0; i < m.pos.length; i += 3) {
        ymin = Math.min(ymin, m.pos[i + 1]);
        ymax = Math.max(ymax, m.pos[i + 1]);
      }
    ok(ymax <= pw.p.y + 1, `the box is behind the wall face: ${ymin}..${ymax}, face ${pw.p.y}`);
    const s1 = hvSpigots(wl)[0];
    ok(s1.dir[1] < -0.9, 'the spigot goes back, away from the room');
    ok(Math.abs(hvZ(wl) - 2350) < 1, 'under the ceiling');
    ok(/Решётка настенная с адаптером/.test(hvLabel(wl)), 'label');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
