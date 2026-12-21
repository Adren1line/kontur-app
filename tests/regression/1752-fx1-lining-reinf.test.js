// TASK-fx1, ошибка 3: усиление (профильная труба) в облицовке со смещённым каркасом (С625, зазор 160 мм до бетона) стоит в плоскости каркаса —
// по оси слоя каркаса (wallFrameMid), а не по оси стены (там зазор); проверка «Труба … глубже каркаса (50 мм)» — по глубине каркаса облицовки
// (reinfCavity). В перегородке без облицовки — по оси, как раньше.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= (t || 0.6), m + ': ' + a + ' ≠ ' + b);
    window.__legacySample = false;
    await new Promise(r => setTimeout(r, 300));
    const bump = () => documentState.docVer++;
    const GAP = 160,
      T = GAP + 50 + 12.5;
    const addT = t => {
      const i = S.wtypes.findIndex(x => x.id === t.id);
      if (i >= 0) S.wtypes.splice(i, 1);
      S.wtypes.push(t);
    };
    addT({ id: 'wt_fx1rc', kind: 'layers', layers: [{ m: 'Железобетон', th: 220 }], name: 'ЖБ 220', auto: false });
    addT({ id: 'wt_fx1c625', kind: 'knauf', sys: 'С625', prof: 50, step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, gap: GAP, auto: true });
    addT({ id: 'wt_fx1c111', kind: 'knauf', sys: 'С111', prof: 100, step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, auto: true });
    const W = (a, b, th, wt) => addEnt({ type: 'wall', a: P(a[0], a[1]), b: P(b[0], b[1]), th, h: 2700, z: 0, wt, layer: 'Стены' });
    let Z;
    const scene = (clad = true) => {
      S.ents.length = 0;
      S.x = S.x || {};
      delete S.x.clamps;
      bump();
      W([-220, -110], [2620, -110], 220, 'wt_fx1rc'); // the concrete: its face y = 0
      Z = clad ? W([0, T / 2], [2400, T / 2], T, 'wt_fx1c625') : null; // the lining: the gap 0…160, the frame 160…210, the board to 222.5
      bump();
    };
    const deep = r => {
      issVer = -1;
      return validate().filter(i => i.id === r.id && / глубже каркаса /.test(i.msg));
    };
    scene();
    const rf = addEnt({ type: 'reinf', host: Z.id, kind: 'tube', layer: ensureLayer('Усиления'), side: 1, size: '60x40x2', orient: 'v', t: 1010, z0: 0, z1: 2700, fix: 'slab' });
    bump();
    // ---------- 1. in the plane of the frame: y = 160 … 210 in the plan, the middle 185
    near(wallFrameMid(Z), -T / 2 + GAP + 25, 0.01, 'the middle of the frame across the wall');
    const [a, b] = XT.reinf.segs(rf)[0];
    near(a.y, GAP + 25, 0.01, 'plan: the tube in the frame');
    near(a.x, 1010, 0.01, 'plan: along the wall');
    ok(Math.abs(b.y - a.y) < 0.01, 'a post: one point');
    // the 3D box: across the wall within the frame band (wallFrame y = the offset across the wall)
    const g = XT.reinf.build3(rf);
    ok(g, 'the 3D of the tube');
    // ---------- 2. the check by the frame of the lining
    ok(reinfCavity(Z) === 50, 'the depth of the frame: ' + reinfCavity(Z));
    let I = deep(rf);
    ok(I.length === 1 && I[0].msg === 'Труба 60×40×2 глубже каркаса (50 мм).', 'the check of 60×40: ' + JSON.stringify(I));
    ok(Math.abs(I[0].p.y - (GAP + 25)) < 0.01, 'the place of the issue — in the frame');
    rf.size = '50x50x2';
    bump();
    ok(deep(rf).length === 0, '50×50 fits the frame 50');
    // ---------- 3. a horizontal rail and a post of a console — also in the frame
    const rh = addEnt({ type: 'reinf', host: Z.id, kind: 'tube', layer: ensureLayer('Усиления'), side: 1, size: '50x50x2', orient: 'h', t0: 300, t1: 900, z: 1200, fix: 'studs' });
    bump();
    ok(XT.reinf.segs(rh)[0].every(p => Math.abs(p.y - (GAP + 25)) < 0.01), 'the rail in the frame');
    // ---------- 4. a partition: on the axis as before
    const pw = W([0, 3000], [2000, 3000], 125, 'wt_fx1c111');
    const rp = addEnt({ type: 'reinf', host: pw.id, kind: 'tube', layer: ensureLayer('Усиления'), side: 1, size: '60x40x2', orient: 'v', t: 500, z0: 0, z1: 2700, fix: 'slab' });
    bump();
    near(wallFrameMid(pw), 0, 0.001, 'a partition: the frame on the axis');
    near(XT.reinf.segs(rp)[0][0].y, 3000, 0.01, 'a partition: the tube on the axis');
    ok(reinfCavity(pw) === cavityOf(pw), 'a partition: the depth of its profile');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
