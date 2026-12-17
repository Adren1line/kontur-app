// One figure for a cable in the specification: «Электрика» counts it along the route with the drops and the reserve,
// the table of the routes has no cable row of its own
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const parts = () => $('#spec').innerHTML.split('<h3>').slice(1);
    const rowsOf = p =>
      (p.match(/<tr data-ids=[\s\S]*?<\/tr>/g) || []).map(tr => (tr.match(/<td[^>]*>[\s\S]*?<\/td>/g) || []).slice(1).map(c => c.replace(/<[^>]*>/g, '')));
    // the first cell of a row is the miniature (the table: miniature · name · article · quantity · unit · price · sum): rows here are name, article, quantity …
    // a small project: a panel, a socket and two cables; the cable row is the route with the drops and the reserve
    S.ents.length = 0;
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    const pn = addEnt({ type: 'dev', kind: 'panel', p: P(500, 100), rot: 0, z: 1500, group: null, layer: 'Электрика' });
    const mk = (x, g) => {
      const d = addEnt({ type: 'dev', kind: 'sock1', p: P(x, 100), rot: 0, z: 300, group: g, layer: 'Электрика' });
      return addEnt({ type: 'wire', pts: [pn.p, P(x, 100)], group: g, cable: 'ВВГнг(А)-LS 3×2,5', method: 'wall', z: methodZ('wall'), from: pn.id, to: d.id, layer: 'Электрика' });
    };
    const w1 = mk(3000, 2),
      w2 = mk(5000, 2);
    documentState.docVer++;
    renderSpec();
    let want = 0;
    for (const w of [w1, w2]) want += (wireRoute(w).len + 2 * S.elec.reserve) / 1000;
    const el = parts().find(p => /^Электрика</.test(p));
    const row = rowsOf(el).find(r => /^Кабель ВВГнг\(А\)-LS 3×2,5$/.test(r[0]));
    ok(row, 'the cable row');
    const q = parseFloat(row[2].replace(/\s/g, '').replace(',', '.'));
    ok(Math.abs(q - want) < 0.15, 'cable ' + q + ' vs the route model ' + want.toFixed(2));
    for (const p of parts()) if (/^Электромонтаж: трассы/.test(p)) ok(!rowsOf(p).some(r => /^Кабель /.test(r[0])), 'no cable row in the routes table');
    // the demo projects: the routes table has no cable row either
    for (const kind of ['flat', 'house', 'villa', 'modern']) {
      sample(kind);
      documentState.docVer++;
      renderSpec();
      for (const p of parts()) if (/^Электромонтаж: трассы/.test(p)) ok(!rowsOf(p).some(r => /^Кабель /.test(r[0])), kind + ': no cable row in the routes table');
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
