// A kitchen made with the default heights passes its own checks (the hood is not lower than the norm over the hob)
setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    for (const L of [2400, 3500, 5000]) {
      S.ents.length = 0;
      const k = addEnt({ type: 'kitchen', runs: [{ a: P(0, 0), b: P(L, 0), n: P(0, 1) }], cfg: kitDefaults(), mods: [], layer: 'Кухня' });
      kitAutofill(k);
      documentState.docVer++;
      const bad = kitChecks(k).filter(([lvl, m]) => lvl !== 'info' && /Вытяжка/.test(m));
      ok(!bad.length, 'L=' + L + ': ' + bad.map(b => b[1]).join(' | '));
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
