// v59.45: distribution box — one inlet, many outlets (round / rectangular, any face), the air flow split, checks,
// spigots for the duct command, flows written into the ducts, 3D, plan, specification
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    // the box hangs at 2800 + its height: the height limit of a unit (fh2) holds it under the slab, so the room is made high enough
    S.ceil = 3200;
    documentState.docVer++;
    const e = { type: 'hvu', id: S.nextId++, kind: 'dbox', p: P(0, 0), rot: 0, z: 2800, ...dbDefaults(), sys: 'П1', layer: 'Вентиляция' };
    S.ents.push(e);
    changed();
    const sp = hvSpigots(e);
    ok(sp.length === 6, 'inlet + 5 outlets: ' + sp.length);
    const inl = sp.find(q => q.role === 'in');
    ok(Math.abs(inl.p[0] + 360) < 0.5 && Math.abs(inl.p[2] - 2925) < 0.5 && inl.d === 160, 'inlet on the left at mid height');
    let o1 = sp.find(q => q.i === 0);
    ok(o1.shape === 'rect' && o1.w === 100 && o1.hh === 50 && Math.abs(o1.p[1] - 210) < 0.5, 'outlet 100×50 in front');
    ok(Math.abs(o1.p[0] + 240) < 0.5, 'outlets share the face evenly: ' + o1.p[0]);
    // flow by area: equal outlets — equal flows
    let F = dbFlow(e);
    ok(F.outs.every(o => Math.abs(o.q - 60) < 0.01), 'by area 5×60: ' + F.outs.map(o => o.q));
    ok(Math.abs(F.outs[0].v - 60 / 3600 / 0.005) < 0.01, 'velocity in the outlet');
    ok(F.vin > 4 && hvChecks(e).some(([l, m]) => /входе/.test(m)), 'inlet velocity over the limit is reported');
    // a bigger outlet takes more: by its area
    dbOnSet(e, 'outs.4.sec', (e.outs[4].sec = '200x50'));
    ok(e.outs[4].sec === '200×50', 'section normalised');
    F = dbFlow(e);
    ok(Math.abs(F.outs[4].q - 2 * F.outs[0].q) < 0.01, 'flow by area');
    // set flows: the rest by area, dampers suggested
    e.outs[4].sec = '100×50';
    e.split = 'set';
    e.outs[0].q = 100;
    F = dbFlow(e);
    ok(Math.abs(F.outs[0].q - 100) < 0.01 && Math.abs(F.outs[1].q - 50) < 0.01, 'set + rest: ' + F.outs.map(o => o.q));
    ok(hvChecks(e).some(([l, m]) => /дроссель/.test(m)), 'dampers suggested');
    e.outs[0].q = 400;
    ok(hvChecks(e).some(([l]) => l === 'bad'), 'set flows over the inlet flow');
    delete e.outs[0].q;
    e.split = 'area';
    // a sixth outlet on the same face: they overlap
    dbAction(e, 'dbadd');
    ok(e.outs.length === 6 && hvChecks(e).some(([l, m]) => l === 'bad' && /перекрываются/.test(m)), 'overlap check');
    dbAction(e, 'dbdel5');
    ok(e.outs.length === 5, 'outlet deleted');
    // a round outlet on top and an offset
    e.outs[2] = { side: 'T', sec: 'Ø125', off: 100 };
    const t = hvSpigots(e).find(q => q.i === 2);
    ok(t.dir[2] === 1 && Math.abs(t.p[2] - (2800 + 250 + 60)) < 0.5 && Math.abs(t.p[0] - 100) < 0.5 && t.d === 125, 'top spigot');
    // the duct command finds the rectangular spigot; a duct from it is connected (no cap)
    view.k = 0.2;
    o1 = hvSpigots(e).find(q => q.i === 0);
    const at = spigotAt(P(o1.p[0], o1.p[1] + 5), 20);
    ok(at && at.shape === 'rect' && at.w === 100, 'spigot snap with the section');
    const a = P(o1.p[0], o1.p[1]),
      b = P(o1.p[0], o1.p[1] + 1500);
    const d = { type: 'duct', id: S.nextId++, shape: 'rect', w: 100, hh: 50, z: o1.p[2], sys: 'П1', layer: 'Вентиляция', pts: [a, b] };
    S.ents.push(d);
    changed();
    const caps = hvacQty().filter(r => /Заглушка/.test(r.name));
    ok(caps.reduce((s, r) => s + r.q, 0) === 1, 'only the free far end is capped: ' + JSON.stringify(caps));
    dbAction(e, 'dbflow');
    ok(d.flow === Math.round(dbFlow(e).outs[0].q) && d.flow > 40, 'flow written into the duct: ' + d.flow);
    // the duct follows its spigot when the box moves up
    const tok = hvPorts(e);
    e.z = 2700;
    hvFollow(e, tok);
    ok(Math.abs(d.pts[0].z - (2700 + 125)) < 1, 'duct follows the spigot');
    // 3D, plan, specification
    ok(build3(e), '3D');
    XT.hvu.draw(e, null, {}, false);
    const rows = [];
    XT.hvu.spec(e, (sec, k, h, f) => {
      const r = { name: h.name, q: 0, ids: [] };
      f(r);
      rows.push(r);
    });
    ok(rows.some(r => /Короб распределительный 600×300×250/.test(r.name) && /вход Ø160/.test(r.name)), 'spec: ' + JSON.stringify(rows));
    ok(/Короб 600×300×250/.test(hvLabel(e, true)), 'label');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
