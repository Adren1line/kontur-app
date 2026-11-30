setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const r = agApply(
      [
        { op: 'wall', ref: 'side', a: [-560, 0], b: [-560, 4000], th: 120, kind: 'gkl', src: 'text' },
        { op: 'wall', ref: 'in', a: [-502, 5000], b: [-502, 9000], th: 120, kind: 'gkl', src: 'text' },
        { op: 'wall', ref: 'under', a: [0, 10000], b: [0, 14000], th: 120, kind: 'gkl', src: 'text' }
      ],
      { runId: 's' }
    );
    ok(!r.errors.length, 'walls ' + JSON.stringify(r.errors));
    const [side, lap, under] = S.ents.filter(e => e.type === 'wall');
    const mk = y =>
      addEnt({
        ...stairDefaults(),
        type: 'stair',
        kind: 'straight',
        w: 1000,
        p: P(0, y),
        rot: Math.PI / 2,
        layer: S.cur
      });
    // the flight runs along +y, its steps span x −500…500
    const s1 = mk(200),
      s2 = mk(5200),
      s3 = mk(10200);
    documentState.docVer++;
    const ol = stairOutlineW(s1);
    const xs = ol.map(q => q.x);
    ok(Math.abs(Math.min(...xs) + 500) < 2 && Math.abs(Math.max(...xs) - 500) < 2, 'outline ' + xs.map(Math.round));
    // a wall whose face touches the side of the steps (axis 60 mm outside) is not cut
    ok(stairSig(side) === 0, 'a wall beside the flight is not under it');
    // a wall 58 mm into the steps (its axis only 2 mm outside): still beside
    ok(stairSig(lap) === 0, 'a wall lapping the edge of the steps is not under it');
    // a wall on the axis of the flight is under it and follows the underside
    ok(stairSig(under) !== 0, 'a wall under the flight follows its underside');
    const h = side.h || 2700;
    const zs = [];
    const xf = stairClampXF(side, (x, y, z) => [x, y, z]);
    for (let y = 0; y <= 4000; y += 50) for (const x of [-620, -560, -500, -499]) zs.push(xf(x, y, h)[2]);
    ok(
      zs.every(z => z === h),
      'no clamped vertices on the wall beside the flight'
    );
    ok(
      stairSplit(side, wallInfo(side), [{ x0: 0, x1: 4000, z0: 0, z1: h }]).length === 1,
      'the wall beside the flight is one piece'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
