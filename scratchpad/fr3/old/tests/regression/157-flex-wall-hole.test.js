// v59.44: holes in the walls for flexible connections (sloped legs) and holes drawn on the plan
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const w = { type: 'wall', id: S.nextId++, a: P(1000, -1000), b: P(1000, 1000), th: 200, h: 2800, layer: 'Стены' };
    S.ents.push(w);
    const a = P(0, 0),
      b = P(2000, 0);
    a.z = 2600;
    b.z = 2400;
    const f = {
      type: 'duct',
      id: S.nextId++,
      shape: 'round',
      d: 125,
      flex: 1,
      z: 2600,
      sys: 'П1',
      layer: 'Вентиляция',
      pts: [a, b]
    };
    S.ents.push(f);
    changed();
    const C = ductWallCrossings(f);
    ok(C.length === 1, 'one crossing of the sloped flexible leg: ' + C.length);
    ok(Math.abs(C[0].z - 2500) < 30, 'z at the wall interpolated: ' + C[0].z);
    ok(C[0].round && C[0].hole.D === 145, 'hole 125 + 20: ' + JSON.stringify(C[0].hole));
    const R = penetrationRows(f);
    ok(R.some(r => /Алмазное бурение отверстия Ø145/.test(r.name)), 'drilling row: ' + JSON.stringify(R));
    const pm = MB();
    penetrationMesh(pm, f);
    ok(pm.meshes().length > 0, 'pass mesh for the flexible duct');
    ok(build3(f), '3D of the flexible duct');
    // the memo follows the edits: the wall moved past the duct end — no crossing
    w.a = P(2500, -1000);
    w.b = P(2500, 1000);
    changed();
    ok(ductWallCrossings(f).length === 0, 'memo refreshed after the wall moved');
    // a steep riser does not pass a wall sideways
    w.a = P(0, -1000);
    w.b = P(0, 1000);
    const r0 = P(0, -1),
      r1 = P(0, 1);
    r0.z = 0;
    r1.z = 2600;
    const v = { type: 'duct', id: S.nextId++, shape: 'round', d: 125, flex: 1, z: 0, sys: 'П1', layer: 'Вентиляция', pts: [r0, r1] };
    S.ents.push(v);
    changed();
    ok(ductWallCrossings(v).length === 0, 'steep riser: no side hole');
    // the plan draws the duct with its holes without errors
    drawDuct(f, null, {});
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
