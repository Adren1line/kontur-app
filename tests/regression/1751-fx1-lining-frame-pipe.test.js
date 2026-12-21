// TASK-fx1, ошибка 1: труба, заходящая в каркас облицовки (стойки и направляющие ПС 50 у С625 с зазором до бетона), даёт замечание в «Проверках»
// с местом и величиной захода, мм (checks-plumbing.js pipeLiningHits, правило «pipe»). Только геометрия: нормы зазора трубы до профиля в базе знаний нет.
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
    const issues = e => {
      issVer = -1;
      return validate().filter(i => i.id === e.id && / заходит в каркас облицовки /.test(i.msg));
    };
    // ---------- 1. the project: the axis 90 mm from the concrete, the body to 145 — 15 mm short of the frame (160): nothing
    scene();
    let e = pipe(90);
    bump();
    ok(pipeLiningHits(e).length === 0 && issues(e).length === 0, 'the project lay: no clash');
    // ---------- 2. on the site: 45 mm farther (axis 135, body to 190) — 30 mm into the frame
    e.pts.forEach(p => (p.y = 135));
    bump();
    let h = pipeLiningHits(e);
    ok(h.length === 1 && h[0].w === Z, 'one clash with the lining');
    near(h[0].mm, 30, 0.01, 'into the frame, mm');
    let I = issues(e);
    ok(I.length === 1 && I[0].lvl === 'bad', 'an issue in the checks: ' + JSON.stringify(I));
    ok(/Труба К1 Ø110 заходит в каркас облицовки на 30 мм \(стена №\d+\)/.test(I[0].msg), 'the words: ' + I[0].msg);
    ok(I[0].p && Math.abs(I[0].p.y - 135) < 1 && I[0].p.x >= 0 && I[0].p.x <= 2400, 'the place on the pipe within the wall: ' + JSON.stringify(I[0].p));
    // ---------- 3. the insulation counts; the depth is not more than the frame (a pipe through the whole frame band)
    e.ins = 9;
    bump();
    near(pipeLiningHits(e)[0].mm, 39, 0.01, 'with 9 mm insulation');
    e.ins = 0;
    e.pts.forEach(p => (p.y = 185));
    bump();
    near(pipeLiningHits(e)[0].mm, 50, 0.01, 'the body over the whole frame: its depth');
    // ---------- 4. a pipe through the lining across it (an outlet between the studs) and a pipe out of the wall height: not judged
    S.ents = S.ents.filter(x => x !== e);
    e = addEnt({ type: 'pipe', sys: 'k', mat: 'ПП серый (внутренняя)', d: 110, sser: 'polokal', pts: [P(1200, 60), P(1200, 900)], z: 330, slope: 0, layer: 'Сантехника' });
    bump();
    ok(pipeLiningHits(e).length === 0, 'across the lining: not judged');
    S.ents = S.ents.filter(x => x !== e);
    e = pipe(135, 2900);
    bump();
    ok(pipeLiningHits(e).length === 0, 'over the wall: no clash');
    // ---------- 5. a vertical pipe (a riser in the gap) touching the frame
    S.ents = S.ents.filter(x => x !== e);
    e = addEnt({ type: 'pipe', sys: 'k', mat: 'ПП серый (внутренняя)', d: 110, sser: 'polokal', pts: [{ x: 800, y: 120, z: 300 }, { x: 800, y: 120, z: 2000 }], z: 300, slope: 0, layer: 'Сантехника' });
    bump();
    const hv = pipeLiningHits(e);
    ok(hv.length === 1, 'vertical: one clash ' + JSON.stringify(pipeZ(e)));
    near(hv[0].mm, 15, 0.01, 'vertical: 120 + 55 − 160');
    // ---------- 6. a partition with a pipe in its cavity: not a lining — nothing
    S.ents.length = 0;
    bump();
    W([-2000, 0], [5000, 0], 125, 'wt_fx1c111');
    bump();
    e = pipe(0, 600);
    bump();
    ok(pipeLiningHits(e).length === 0, 'a partition: not judged');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
