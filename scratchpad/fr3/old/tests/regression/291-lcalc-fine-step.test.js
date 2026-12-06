// Light calculation: a grid pitch of 5-10 mm no longer breaks the calculation (RangeError in Math.min(...))
setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    addEnt({ type: 'dev', kind: 'lspot', p: P(2000, 2000), rot: 0, z: 2700, pw: 9, layer: S.cur });
    const pts = [P(0, 0), P(4000, 0), P(4000, 4000), P(0, 4000)];
    for (const step of [5, 10, 49, 50, 60, 500]) {
      const z = addEnt({ type: 'lcalc', pts, ...lcalcDefaults(), room: 'living', step, layer: S.cur });
      documentState.docVer++;
      const r = lcalcRun(z);
      ok(r.step >= 50, 'step ' + step + ' -> ' + r.step);
      ok(r.pts.length > 0 && r.pts.length <= 40000, 'points ' + r.pts.length);
      ok(Number.isFinite(r.Emin) && r.Emax >= r.Emin, 'statistics');
      ok(step >= 50 || r.stepNote, 'a message for the changed step ' + step);
      ok(step < 50 || r.step === step || r.stepNote, 'kept or explained ' + step);
      lcalcChecks(z);
      S.ents.splice(S.ents.indexOf(z), 1);
    }
    // a big zone: the points are capped by raising the pitch
    const big = addEnt({ type: 'lcalc', pts: [P(0, 0), P(30000, 0), P(30000, 30000), P(0, 30000)], ...lcalcDefaults(), step: 60, layer: S.cur });
    documentState.docVer++;
    const rb = lcalcRun(big);
    ok(rb.pts.length <= 40000 && rb.step > 60 && rb.stepNote, 'big zone capped: ' + rb.pts.length + ' step ' + rb.step);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
