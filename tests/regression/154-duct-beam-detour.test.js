// v59.41: a duct whose top would cut into a beam dips under it automatically (3D, elbows, length; plan as drawn)
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    S.ceil = 2800;
    const bm = {
      type: 'beam',
      id: S.nextId++,
      a: P(2000, -1000),
      b: P(2000, 1000),
      w: 250,
      h: 400,
      zt: 2800,
      mat: 'rc',
      layer: 'Конструкции'
    };
    S.ents.push(bm);
    const d = {
      type: 'duct',
      id: S.nextId++,
      pts: [P(0, 0), P(5000, 0)],
      shape: 'rect',
      w: 100,
      hh: 50,
      z: 2650,
      sys: 'П1',
      mat: PVC_MAT,
      layer: 'Вентиляция'
    };
    S.ents.push(d);
    changed();
    const q = ductPath3(d);
    ok(q.length === 6, 'a dip: 4 extra points (' + q.length + ')');
    const zMin = Math.min(...q.map(x => x[2]));
    ok(zMin + 25 <= 2800 - 400 - 29, 'the top of the duct under the beam bottom with a gap: axis ' + zMin);
    ok(q[1][0] < 2000 - 125 - 50 && q[4][0] > 2000 + 125 + 50, 'room for the elbows on both sides');
    ok(ductTurns(d).filter(t => t.vertical).length === 4, '4 vertical elbows');
    ok(
      pvcSpec(d).some(r => /вертикальное 90°/.test(r.name) && r.q >= 1),
      'counted in the PVC spec'
    );
    ok(d.pts.length === 2, 'the plan route is kept');
    // a duct low enough: no dip
    d.z = 2300;
    changed();
    ok(ductPath3(d).length === 2, 'under the beam anyway: straight');
    ok(build3(d), '3D');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
