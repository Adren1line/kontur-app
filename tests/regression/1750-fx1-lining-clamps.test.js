// TASK-fx1, ошибка 2: труба в свободном зазоре облицовки (Knauf С625 — каркас ПС 50 без крепления к стене, зазор 160 мм до бетона) не «в стене»:
// хомут крепится к несущей стене за зазором и его габарит проверяется так же, как без зашивки (clamp-fix.js clampSurface, wallLiningPolys);
// облицовка — не опора хомута; труба в теле стены (бетон, полость перегородки) — по-прежнему без хомутов и без проверки.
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
    const pipe = (y, z = 330) =>
      addEnt({ type: 'pipe', sys: 'k', mat: 'ПП серый (внутренняя)', d: 110, sser: 'polokal', pts: [P(2350, y), P(60, y)], z, slope: 0, layer: 'Сантехника' });
    const msgs = e => sewerChecks(e).map(c => c.msg);
    const hint = m => / хомут не помещается, нужно не меньше 90 мм/.test(m);

    // ---------- 1. the layers of the lining
    scene();
    const Ln = wallLining(Z);
    ok(Ln && Ln.gaps.length === 1 && Ln.linings.length === 1, 'С625 has one lining with a free gap');
    near(Ln.gaps[0].y0, -T / 2, 0.01, 'gap from the back face');
    near(Ln.gaps[0].y1, -T / 2 + GAP, 0.01, 'gap to the frame');
    near(Ln.linings[0].frame.y0, -T / 2 + GAP, 0.01, 'frame from');
    near(Ln.linings[0].frame.y1, -T / 2 + GAP + 50, 0.01, 'frame to');
    ok(!wallLining(W([0, 3000], [2000, 3000], 125, 'wt_fx1c111')), 'a partition С111 has no lining');
    ok(!wallLining(W([0, 4000], [2000, 4000], 220, 'wt_fx1rc')), 'a concrete wall has no lining');

    // ---------- 2. a pipe in the gap, 60 mm from the concrete: the clamp to the concrete, too near — the hint as without the lining
    scene();
    let e = pipe(60);
    bump();
    let fx = pipeClampFix(e, true);
    ok(fx.length > 0, 'a pipe in the gap has clamps (not «in the wall»)');
    ok(fx.every(c => c.kind === 'wall' && c.dir[1] < -0.99), 'the clamps look to the concrete: ' + JSON.stringify(fx.map(c => [c.kind, c.dir])));
    near(fx[0].t, 60, 0.6, 'axis → concrete');
    const withClad = msgs(e).filter(hint);
    ok(withClad.length === 1 && /в 60 мм от стены/.test(withClad[0]), 'the hint with the lining: ' + msgs(e).join(' | '));
    // the same without the lining — the same words
    scene(false);
    e = pipe(60);
    bump();
    ok(JSON.stringify(msgs(e).filter(hint)) === JSON.stringify(withClad), 'the same hint without the lining: ' + msgs(e).join(' | '));

    // ---------- 3. 90 mm: enough; the lining (70 mm away on the other side) is not taken as a support
    scene();
    e = pipe(90);
    bump();
    fx = pipeClampFix(e, true);
    ok(fx.length > 0 && fx.every(c => c.kind === 'wall' && c.dir[1] < -0.99), 'to the concrete, not to the lining');
    near(fx[0].t, 90, 0.6, 'axis → concrete 90');
    near(fx[0].side, 70, 0.6, 'the nearest face beside — the lining frame');
    ok(!msgs(e).some(hint), 'no hint at 90 mm: ' + msgs(e).join(' | '));

    // ---------- 4. in the body of a wall — still no clamps and no check
    scene();
    e = pipe(-110); // in the concrete
    bump();
    ok(pipeClampFix(e, true).length === 0 && !msgs(e).some(hint), 'a pipe in the concrete: no clamps');
    S.ents.length = 0;
    bump();
    W([-2000, 0], [5000, 0], 125, 'wt_fx1c111');
    bump();
    e = pipe(0, 600);
    bump();
    ok(pipeClampFix(e, true).length === 0 && !msgs(e).some(hint), 'a pipe in the cavity of a partition: no clamps');

    // ---------- 5. a pipe in the room in front of the lining: fixed to the lining face as before
    scene();
    e = pipe(T + 120);
    bump();
    fx = pipeClampFix(e, true);
    ok(fx.length > 0 && fx.every(c => c.kind === 'wall' && c.dir[1] < -0.99), 'in the room: to the face of the lining');
    near(fx[0].t, 120, 0.6, 'axis → face of the lining');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
