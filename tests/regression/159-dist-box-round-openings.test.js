// v59.46: the inlet and the outlets of a distribution box switch between round and rectangular in the properties
// (a form select and the sizes: Ø, or width × height); the body stays rectangular
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const e = { type: 'hvu', id: S.nextId++, kind: 'dbox', p: P(0, 0), rot: 0, z: 2400, ...dbDefaults(), sys: 'П1', layer: 'Вентиляция' };
    S.ents.push(e);
    changed();
    // as the form does it: the field writes the path, then onSet turns it into the section
    const set = (p, v) => {
      setPathX(e, p, v);
      XT.hvu.onSet(e, p, v);
    };
    set('outs.0.shape', 'round');
    ok(e.outs[0].sec === 'Ø100' && e.outs[0].shape === undefined, 'outlet 100×50 → round of the same area: ' + e.outs[0].sec);
    set('outs.0.d', 125);
    ok(e.outs[0].sec === 'Ø125' && e.outs[0].d === undefined, 'Ø edited');
    const q = hvSpigots(e).find(x => x.i === 0);
    ok(q.d === 125 && q.shape !== 'rect', 'round spigot');
    set('inlet.shape', 'rect');
    ok(e.inlet.sec === '160×80', 'inlet Ø160 → 160×80: ' + e.inlet.sec);
    set('inlet.h', 100);
    set('inlet.w', 200);
    ok(e.inlet.sec === '200×100', 'inlet sizes: ' + e.inlet.sec);
    const i = hvSpigots(e).find(x => x.role === 'in');
    ok(i.shape === 'rect' && i.w === 200 && i.hh === 100, 'rect inlet spigot');
    ok(JSON.stringify(hvDim(e)) === '[600,300,250]', 'the body stays rectangular');
    // the panel shows the form select and the size fields
    const h = XT.hvu.panel(e);
    ok(/data-x="outs\.0\.shape"/.test(h) && /data-x="outs\.0\.d"/.test(h) && /data-x="inlet\.w"/.test(h), 'panel fields');
    // flow uses the new areas
    const F = dbFlow(e);
    ok(Math.abs(F.Ain - 0.02) < 1e-9, 'inlet area 200×100');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
