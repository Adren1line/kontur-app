// Kitchen autofill: no row is longer than its wall (the fridge column counts in the upper row), long walls are filled
setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    for (const L of [1800, 2400, 2700, 3000, 3600, 4000, 4800, 6000, 7300]) {
      S.ents.length = 0;
      const k = addEnt({
        type: 'kitchen',
        runs: [{ a: P(0, 0), b: P(L, 0), n: P(0, 1) }],
        cfg: kitDefaults(),
        mods: [],
        layer: 'Кухня'
      });
      kitAutofill(k);
      documentState.docVer++;
      const lay = kitLayout(k);
      ok(!lay.over.length, 'L=' + L + ': a row is over the wall: ' + JSON.stringify(lay.over.map(o => [o.row, Math.round(o.d)])));
      const r = lay.runs[0];
      if (L >= 2400) ok(r.lowEnd >= L - 150, 'L=' + L + ': lower row left empty: ' + r.lowEnd);
      if (L >= 4000) ok(r.upEnd >= L - 350, 'L=' + L + ': upper row left empty: ' + r.upEnd);
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
