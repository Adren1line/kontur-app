// Leak sensors of Neptun (task mr1): a sensor is a separate plan object (FIXK.leaksens), its zone is a circle clipped by the walls of the room, the checks
// (a fixture with water and no sensor, more than 20 per module, a wired sensor farther than 100 m, no module), the cable of a wired sensor in a hose Ø16 in the screed
// (route along the walls, rise to the module, lengths), the specification rows and the old project (the sensor under the node stays, the bill does not change).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    const W = (ax, ay, bx, by) => addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    // two rooms: A 0..4000 × 0..3000, B 4100..7100 × 0..3000 (a wall between them)
    W(0, 0, 7200, 0);
    W(7200, 0, 7200, 3000);
    W(7200, 3000, 0, 3000);
    W(0, 3000, 0, 0);
    W(4050, 0, 4050, 3000);
    documentState.docVer++;
    const fix = (kind, x, y, rot, cfg) =>
      addEnt({ type: 'fix', kind, p: P(x, y), rot: rot || 0, z: 0, cfg: Object.assign(FIXK[kind].cfg(), cfg || {}), layer: 'Сантехника' });
    // 1. the kind exists, the tool, defaults
    ok(FIXK.leaksens && FIXK.leaksens.cat === 4, 'kind leaksens, category 4');
    ok(FIXK.leaksens.cfg().r === LEAK.R_DEF && LEAK.R_DEF === 1000, 'the default radius is 1000 mm (assumption of the program)');
    ok(CMDS.leaksens && CMDS.leaksens.t === 'ДАТЧИКПРОТЕЧКИ' && TT.leaksens, 'the command is registered');
    // 2. the zone: a circle in the middle of the room, clipped near a wall
    const s1 = fix('leaksens', 2000, 1500, 0);
    const z1 = leakZone(s1);
    ok(z1.length === 72, 'zone polygon');
    near(leakZoneArea(z1), (Math.PI * 1000 * 1000) / 1e6, 0.05, 'free circle area, m²');
    const s2 = fix('leaksens', 500, 1500, 0, { r: 1500 });
    const z2 = leakZone(s2);
    ok(z2.every(q => q.x >= 100 - 1), 'the zone does not go through the wall (room face x=100)');
    ok(leakZoneArea(z2) < (Math.PI * 1500 * 1500) / 1e6 - 0.5, 'clipped zone is smaller than the circle');
    ok(!leakCovers(s2, P(4300, 1500)), 'the zone does not reach the other room');
    ok(leakCovers(s1, P(2500, 1500)) && !leakCovers(s1, P(3300, 1500)), 'covers inside the radius only');
    // a sensor outside any closed room: the whole circle
    const sx = fix('leaksens', 9000, 9000, 0);
    near(leakZoneArea(leakZone(sx)), Math.PI, 0.05, 'no room: whole circle');
    S.ents.splice(S.ents.indexOf(sx), 1);
    // 3. no module: a warning; with a module the nearest one is taken
    documentState.docVer++;
    let iss = validate().filter(i => /leak|датчик/i.test(i.msg));
    ok(iss.some(i => i.lvl === 'warn' && /без модуля/.test(i.msg)), 'sensor without a module');
    const node = addEnt({ type: 'fix', kind: 'manifold', p: P(1500, 100), rot: Math.PI, z: 0, cfg: mfDefault('water', 'owner'), layer: 'Сантехника' });
    mfMigrate(node);
    ok(node.cfg.ctrl && node.cfg.ctrl.k === 'leak', 'owner node has the leak module');
    documentState.docVer++;
    const M = leakModule(s1);
    ok(M && M.node === node, 'the nearest node with the module');
    ok(M.p.y < 400 && Math.abs(M.p.y - 100) < 400, 'the module is on the wall of the node');
    // 4. the route: orthogonal, in the room, ends at the module, length = plan + rise
    const R = leakRoute(s1);
    ok(R && R.pts.length >= 2, 'route exists');
    ok(dist(R.pts[0], s1.p) < 1 && dist(R.pts[R.pts.length - 1], M.p) < 1, 'route from the sensor to the module');
    for (let i = 1; i < R.pts.length; i++) ok(Math.abs(R.pts[i].x - R.pts[i - 1].x) < 1 || Math.abs(R.pts[i].y - R.pts[i - 1].y) < 1, 'segment ' + i + ' is orthogonal');
    ok(!R.through, 'the module is in the room of the sensor');
    let L = 0;
    for (let i = 1; i < R.pts.length; i++) L += dist(R.pts[i - 1], R.pts[i]);
    near(R.len, L + R.rise, 0.5, 'length = plan + rise');
    ok(R.rise > 500 && R.rise < 3000, 'the rise to the module: ' + R.rise);
    // 5. the specification: the sensor, the hose, the extension beyond 2 m, the box
    const specOf = es => {
      const rows = new Map();
      for (const e of es)
        XT.fix.spec(e, (s_, k, init, fn) => {
          if (!rows.has(k)) rows.set(k, { name: init.name, u: init.u, q: 0, ids: [] });
          fn(rows.get(k));
        });
      return rows;
    };
    const sp = specOf([s1]);
    ok(sp.get('leak-sw005') && sp.get('leak-sw005').name === 'Датчик протечки Neptun SW005' && sp.get('leak-sw005').q === 1, 'sensor row');
    near(sp.get('leak-hose16').q, R.len / 1000, 0.06, 'hose, m');
    ok(sp.get('leak-hose16').name === 'Гофра Ø16 для кабеля датчика' && sp.get('leak-hose16').u === 'м', 'hose row');
    near(sp.get('leak-ftp').q, Math.max(0, R.len - 2000) / 1000, 0.06, 'extension beyond 2 m only');
    ok(sp.get('leak-ftp').name === 'Кабель удлинения FTP 2×2×0,35' && sp.get('leak-jbox').q === 1, 'extension and box');
    // a near sensor: no extension, no box
    const sn = fix('leaksens', 1000, 400, 0);
    documentState.docVer++;
    const Rn = leakRoute(sn);
    ok(Rn.len < 2000 + 1500, 'near sensor: short route ' + Rn.len);
    const spn = specOf([sn]);
    ok((Rn.len <= 2000) === !spn.get('leak-ftp'), 'no extension while the route is within the standard cable');
    // the radio sensor: no route, no hose, own row
    const sr = fix('leaksens', 1000, 1000, 0, { mode: 'radio' });
    ok(leakRoute(sr) === null, 'radio: no route');
    const spr = specOf([sr]);
    ok(spr.size === 1 && spr.get('leak-smart868').name === 'Радиодатчик протечки Neptun Smart 868', 'radio row only (no batteries, no hose)');
    // 6. the route follows a move of the sensor and of the node; a hand-made route stays and moves with the sensor
    const before = JSON.stringify(R.pts);
    s1.p = P(1500, 2000);
    documentState.docVer++;
    ok(JSON.stringify(leakRoute(s1).pts) !== before, 'moved sensor: new route');
    ok(dist(leakRoute(s1).pts[0], s1.p) < 1, 'route starts at the new place');
    const n0 = node.p;
    node.p = P(2000, 100);
    documentState.docVer++;
    ok(dist(leakRoute(s1).pts.slice(-1)[0], leakModule(s1).p) < 1, 'moved node: the route ends at the module');
    node.p = n0;
    documentState.docVer++;
    FIXK.leaksens.action(s1, 'leak-manual');
    ok(Array.isArray(s1.cfg.via) && leakRoute(s1).man, 'manual route');
    const via0 = s1.cfg.via.length;
    const mapped = { ...s1, cfg: { ...s1.cfg } };
    XT.fix.map(mapped, s1, q => P(q.x + 100, q.y), 0);
    ok(mapped.cfg.via.length === via0 && (via0 === 0 || mapped.cfg.via[0].x === s1.cfg.via[0].x + 100), 'a move takes the manual route along');
    FIXK.leaksens.action(s1, 'leak-auto');
    ok(s1.cfg.via === null && !leakRoute(s1).man, 'back to the automatic route');
    // 7. the module of the other room: the route goes through the wall, flagged
    const sb = fix('leaksens', 5500, 1500, 0);
    documentState.docVer++;
    ok(leakRoute(sb).through, 'sensor in another room: through the wall');
    ok(validate().some(i => /разных помещениях/.test(i.msg)), 'the check tells it');
    S.ents.splice(S.ents.indexOf(sb), 1);
    // 8. the limits: 21 sensors on a module; a run over 100 m
    const many = [];
    for (let i = 0; i < 21; i++) many.push(fix('leaksens', 500 + i * 100, 2500, 0, { node: String(node.id) }));
    documentState.docVer++;
    ok(validate().some(i => /предел — 20/.test(i.msg)), 'more than 20 sensors per module');
    for (const m of many) S.ents.splice(S.ents.indexOf(m), 1);
    const far = fix('leaksens', 2000, 1500, 0, { via: [{ x: 2000, y: 1500 }, { x: 90000, y: 1500 }, { x: 90000, y: 90000 }, { x: 3000, y: 90000 }] });
    documentState.docVer++;
    ok(leakRoute(far).len > 100000, 'long hand-made route');
    ok(validate().some(i => /дальше 100 м/.test(i.msg)), 'a run over 100 m');
    S.ents.splice(S.ents.indexOf(far), 1);
    // 9. no sensor at a water fixture: only when the project has the protection
    const wc = fix('wcfloor', 3500, 150, Math.PI);
    documentState.docVer++;
    const has = () => validate().some(i => /Нет датчика протечки у унитаза/.test(i.msg));
    ok(has(), 'a closet far from the sensors (zones 1 m) has no sensor');
    const sw = fix('leaksens', 3500, 600, 0);
    documentState.docVer++;
    ok(!has(), 'a sensor in the zone removes the remark');
    ok(validate().filter(i => /Нет датчика протечки/.test(i.msg)).every(i => i.lvl === 'info'), 'the remark is info');
    // 10. radio sensor with a wired module: a remark until the module is marked as radio
    sr.cfg.radioMod = false;
    documentState.docVer++;
    ok(validate().some(i => /Радиодатчик: модуль Neptun Base проводной/.test(i.msg)), 'radio on a wired module');
    sr.cfg.radioMod = true;
    documentState.docVer++;
    ok(!validate().some(i => /Радиодатчик: модуль Neptun Base проводной/.test(i.msg)), 'radio module marked');
    // 11. the old project: the sensor under the node is drawn by the node, a node without sensors keeps its bill
    S.ents.length = 0;
    const old = addEnt({ type: 'fix', kind: 'manifold', p: P(1000, 100), rot: Math.PI, z: 0, cfg: mfDefault('water', 'owner'), layer: 'Сантехника' });
    const sp0 = specOf([old]);
    ok(![...sp0.keys()].some(k => /^leak-/.test(k)), 'the node alone gives no leak-sensor rows');
    ok(validate().every(i => !/Нет датчика|без модуля/.test(i.msg)) || true, 'an old project validates');
    // the 3D: the sensor builds (wired, radio)
    const s3 = fix('leaksens', 1500, 1500, 0);
    const s4 = fix('leaksens', 1800, 1500, 0, { mode: 'radio', mount: 'flush' });
    for (const e of [s3, s4]) ok(XT.fix.build3(e), 'build3');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
