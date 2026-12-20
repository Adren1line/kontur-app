// The least slope of the sewer is one rule everywhere: 1/D, D — the outer diameter in mm (СП 30.13330.2020, 19.1; the owner's decision): the check of a
// pipe (checks-plumbing.js), the panel of a pipe and its slope by default (pipes.js), the auto route (sewer-gen.js) and the checks of an assembly of the MEP
// mode (asm-sewer-mep.js: pkmSlopeMin) take sewSlopeMin (plumbing/asm-sewer-sim.js). The old table SEW_MIN (0,03 for DN40–50, 0,02 for DN75–110) is gone:
// a pipe DN110 at 0,01 and a pipe DN50 at 0,025 are within the rule now; DN110 at 0,008 is not.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    sceneState.raw = true;
    ok(Math.abs(sewSlopeMin(110) - 1 / 110) < 1e-12 && sewSlopeMin(50) === 0.02, 'the rule: 1/D');
    ok(sewSlopeMin(0) === null, 'no diameter — no slope');
    ok(typeof SEW_MIN === 'undefined', 'the table SEW_MIN is gone');
    S.ents.length = 0;
    S.x.lv = null;
    documentState.docVer++;
    const pipe = (d, slope, y) =>
      addEnt({
        type: 'pipe',
        sys: 'k',
        mat: 'ПП серый (внутренняя)',
        d,
        pts: [P(0, y), P(2000, y)],
        z: 300,
        slope,
        layer: 'Канализация'
      });
    const p110a = pipe(110, 0.01, 0),
      p110b = pipe(110, 0.008, 400),
      p50 = pipe(50, 0.025, 800);
    documentState.docVer++;
    const iss = validate().filter(i => /Уклон канализации/.test(i.msg));
    const of = e =>
      iss.filter(
        i =>
          i.ent === e ||
          i.id === e.id ||
          (i.msg.includes('Ø' + e.d) && i.msg.includes(String(e.slope).replace('.', ',')))
      );
    ok(of(p110a).length === 0, 'DN110 at 0,01 is within 1/110: ' + iss.map(i => i.msg).join(' | '));
    ok(of(p50).length === 0, 'DN50 at 0,025 is within 1/50 (was under 0,03): ' + iss.map(i => i.msg).join(' | '));
    const w = of(p110b);
    ok(
      w.length === 1 && /меньше минимального 0,0091 \(1\/D; СП 30\.13330\.2020, п\. 19\.1/.test(w[0].msg),
      'DN110 at 0,008 is under 1/110, the source is named: ' + iss.map(i => i.msg).join(' | ')
    );
    // the panel of the pipe shows the rule
    ok(/Мин\. уклон \(1\/D\)/.test(XT.pipe.panel(p110a)) && /0,0091/.test(XT.pipe.panel(p110a)), 'the panel shows 1/D');
    // a pipe turned into a sewer one takes the slope of its diameter
    const wv = addEnt({
      type: 'pipe',
      sys: 'hvs',
      d: 20,
      pts: [P(0, 1200), P(1000, 1200)],
      z: 300,
      layer: 'Водоснабжение'
    });
    wv.sys = 'k';
    XT.pipe.onSet(wv, 'sys', 'k');
    ok(wv.d === 50 && wv.slope === 0.02, 'a new sewer pipe: DN50, the slope 1/50: ' + wv.d + ' ' + wv.slope);
    // the auto route lays its lines at 1/D where the height allows (a toilet and a sink to a riser)
    S.ents.length = 0;
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    const W = (ax, ay, bx, by) =>
      addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    W(0, 0, 3600, 0);
    W(3600, 0, 3600, 2400);
    W(3600, 2400, 0, 2400);
    W(0, 2400, 0, 0);
    const F = (kind, x, y, rot, cfg) =>
      addEnt({ type: 'fix', kind, p: P(x, y), rot, cfg: { ...FIXK[kind].cfg(), ...(cfg || {}) }, layer: 'Сантехника' });
    F('wcfloor', 900, 500, 0);
    F('sink', 1900, 100, Math.PI);
    F('riserK', 3300, 300, Math.PI, { sser: 'polokal' });
    documentState.docVer++;
    ok(!sewerGenerate().err, 'the auto route is laid');
    documentState.docVer++;
    const ps = S.ents.filter(e => e.type === 'pipe' && e.gen === 'sewer');
    ok(ps.length >= 2, 'two lines');
    ok(
      ps.every(e => Math.abs(e.slope - sewSlopeMin(e.d)) < 1e-6),
      'every line at 1/D: ' + ps.map(e => e.d + ':' + e.slope).join(' ')
    );
    // the checks of an assembly of the MEP mode take the same rule
    ok(asmSys('polokal').slopeMin(110) === sewSlopeMin(110), 'the assembly checks: the same rule');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
