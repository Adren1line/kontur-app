// v59.51: the frame of GKL bodies is counted again — studs with the step, edge profiles, runners on the base,
// connectors, screws, dowels, corner beads — by the frame settings of the body
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const e = newSolid([P(0, 0), P(1000, 0), P(1000, 600), P(0, 600)], 0, 1500, 'gklf', 'Короб');
    e.id = S.nextId++;
    S.ents.push(e);
    changed();
    let FR = solidCalc(e).parts[0].frame;
    ok(FR && FR.prof === 'pp' && FR.step === 400, 'defaults ПП/ПН, step 400');
    ok(Math.abs(FR.studs - 10200) < 5 && FR.nStud === 8, 'studs: ' + FR.studs + ' / ' + FR.nStud);
    ok(Math.abs(FR.shared - 9200) < 5, 'edges: ' + FR.shared);
    ok(Math.abs(FR.base - 3200) < 5, 'base on the floor: ' + FR.base);
    ok(Math.abs(FR.outer - 9200) < 5, 'outer edges: ' + FR.outer);
    const spec = () => {
      const rows = [];
      XT.solid.spec(e, (sec, k, h, f) => {
        const r = { k, name: h.name, q: 0, ids: [] };
        f(r);
        rows.push(r);
      });
      return rows;
    };
    let R = spec();
    const g = k => R.find(r => r.k === k);
    ok(g('sfspp') && g('sfspp').q === Math.ceil(((10200 + 9200) * 1.1) / 3000), 'ПП pieces: ' + JSON.stringify(g('sfspp')));
    ok(g('sfbpp') && g('sfbpp').q === Math.ceil((3200 * 1.1) / 3000), 'ПН pieces');
    ok(g('sfc').q === 16 && g('sfd').q === 9 && g('sfu').q === 9.2, 'connectors, dowels, corner bead');
    ok(!R.some(r => /≈ 2,6 м\/м²/.test(r.name)), 'the old estimate is gone');
    // settings: step 600, ПС 50
    e.fr = { prof: 'ps50', step: 600 };
    changed();
    FR = solidCalc(e).parts[0].frame;
    ok(FR.nStud === 3 && FR.P.stud === 'Профиль ПС 50×50', 'step 600: ' + FR.nStud);
    R = spec();
    ok(R.some(r => /Профиль ПС 50×50/.test(r.name)) && R.some(r => /Профиль ПН 50×40/.test(r.name)), 'ПС/ПН 50 in the spec');
    // against a wall: the back face is on the wall — its perimeter becomes base, no corner beads there
    const wt = S.wtypes[0].id;
    S.ents.push({ type: 'wall', id: S.nextId++, a: P(-500, 700), b: P(2000, 700), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    e.fr = {};
    changed();
    FR = solidCalc(e).parts[0].frame;
    ok(Math.abs(FR.base - (2200 + 2 * 1500 + 1000)) < 5 && Math.abs(FR.outer - (2 * 1500 + 1000 + 2 * 600)) < 5, 'against the wall: base ' + FR.base + ' outer ' + FR.outer);
    ok(/Каркас: ПП 60×27/.test(XT.solid.panel(e)), 'panel');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
