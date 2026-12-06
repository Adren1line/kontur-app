// The drain bend of an installation frame turns to any angle and is cut on site (rule of the owner, 2026-12-01): «Выпуск: под углом» — the point and the
// direction of the outlet, a cut leg is a plain end (no collar in the bill, the socket of the pipe goes onto it), a pipe that leaves off the axis of the bend
// gets a note; «влево / вправо / вниз» stay as they were.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t = 0.6) => Math.abs(a - b) <= t;
    S.ents.length = 0;
    const mk = (cfg, x = 0) =>
      addEnt({ type: 'fix', kind: 'wcinst', p: P(x, 0), rot: 0, z: 0, cfg: { ...FIXK.wcinst.cfg(), ...cfg }, layer: 'Сантехника' });
    const kOf = e => portsOf(e).find(q => q.s === 'k');
    const bump = () => documentState.docVer++;
    // the old directions: the same points as before, now with a direction
    const eL = mk({ drainDir: 'left' }),
      eR = mk({ drainDir: 'right' }, 3000),
      eD = mk({ drainDir: 'down' }, 6000);
    bump();
    const qL = kOf(eL),
      qR = kOf(eR),
      qD = kOf(eD);
    ok(qL.dir[0] === -1 && qR.dir[0] === 1 && qD.dir[2] === -1, 'left / right / down have their directions');
    ok(!qL.spig && !qR.spig && !qD.spig, 'an uncut bend is not a plain end');
    ok(near(qR.p.x - 3000, -(qL.p.x - 0)) && near(qL.z, qR.z), 'left and right mirror one another');
    const full = qR.p.x - 3000,
      drainZ = qR.z;
    // the angle ±90 without a cut = right / left
    const a90 = mk({ drainDir: 'angle', drainA: 90 }, 9000);
    bump();
    const q90 = kOf(a90);
    ok(near(q90.p.x - 9000, full) && near(q90.z, drainZ) && !q90.spig, 'angle 90 uncut = «вправо»');
    // 45° to the left, cut to 200 mm
    // the water inlet on the right: the left inlet of the model of the maker lies in the plan under the far end of the pipe below (portAt looks at the plan)
    const a45 = mk({ drainDir: 'angle', drainA: -45, drainL: 200, inSide: 'right' }, 12000);
    bump();
    const q45 = kOf(a45),
      c = Math.SQRT1_2;
    ok(near(q45.p.x - 12000, -200 * c) && near(q45.z, drainZ - 200 * c), 'the end of the leg 200 mm at 45°: ' + (q45.p.x - 12000) + ', ' + q45.z);
    ok(near(q45.dir[0], -c, 1e-6) && near(q45.dir[2], -c, 1e-6) && q45.dir[1] === 0, 'the direction is along the leg');
    ok(q45.spig === true && /подрезан до 200/.test(q45.n), 'a cut leg is a plain end: ' + q45.n);
    ok(near(q45.p.y, qL.p.y), 'the bend turns in the plane behind the frame');
    // an arbitrary angle, the limits of the length and of the angle
    const a50 = mk({ drainDir: 'angle', drainA: 50, drainL: 5 }, 15000);
    bump();
    const q50 = kOf(a50);
    ok(near(Math.hypot(q50.p.x - 15000, q50.z - drainZ), 40), 'the leg is not shorter than 40 mm');
    ok(near((Math.atan2(q50.dir[0], -q50.dir[2]) * 180) / Math.PI, 50, 1e-6), 'the angle 50° is kept as it is');
    const a0 = mk({ drainDir: 'angle', drainA: 0, drainL: 0 }, 18000);
    bump();
    ok(kOf(a0).z >= 40 - 0.01 && near(kOf(a0).p.x, 18000), 'down: the end is not lower than 40 mm');
    const aBig = mk({ drainDir: 'angle', drainA: 170 }, 21000);
    bump();
    ok(near(kOf(aBig).z, drainZ), 'the angle is limited by ±90°');
    // the 3D of every variant is built
    for (const e of [eL, eD, a45, a50, a0]) {
      const mb = MB();
      FIXK.wcinst.build(mb, e);
      ok(mb, '3D is built');
    }
    // a pipe along the axis of the cut bend: no collar in the bill, no note; off the axis — a note
    const pipe = (q, dir, len) =>
      addEnt({
        type: 'pipe',
        sys: 'k',
        mat: 'ПП серый (внутренняя)',
        d: 110,
        pts: [
          { ...P(q.p.x, q.p.y), z: q.z },
          { ...P(q.p.x + dir[0] * len, q.p.y + dir[1] * len), z: q.z + dir[2] * len }
        ],
        z: q.z,
        slope: 0.02,
        layer: 'Канализация'
      });
    const pA = pipe(q45, q45.dirW, 150);
    bump();
    const rowsA = pipeFittings(pA).map(r => r.name);
    ok(!rowsA.some(n => /Манжета|выпуск прибора/.test(n)), 'no collar on a cut bend: ' + rowsA.join(' | '));
    ok(!sewerChecks(pA).some(i => /отвода инсталляции/.test(i.msg)), 'a pipe along the bend has no note');
    const pB = pipe(q50, [0, 1, 0], 400);
    bump();
    ok(sewerChecks(pB).some(i => /отвода инсталляции под 9\d/.test(i.msg)), 'a pipe across the bend gets a note');
    // the uncut bends keep the collar
    const pL = pipe(qL, [-1, 0, 0], 400);
    bump();
    ok(pipeFittings(pL).some(r => /Манжета ПП DN110/.test(r.name)), 'an uncut bend keeps the collar');
    ok(!sewerChecks(pL).some(i => /отвода инсталляции/.test(i.msg)), '«влево» has no note of the axis');
    ok(Array.isArray(validate()), 'the checks run');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
