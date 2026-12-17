// «Собрать проводку»: lights get switch keys (nearest switch, keys shared out), the lights' method is the one of the
// settings and «behind the ceiling» only where a ceiling is — no new remarks about lights after the rebuild
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const light = m => /не управляется|Пустые клавиши|по потолку|не подключён: нет питания/.test(m);
    for (const kind of ['flat', 'house']) {
      sample(kind);
      documentState.docVer++;
      const had = validate().filter(i => light(i.msg)).length;
      optimizeWiring();
      documentState.docVer++;
      const L = S.ents.filter(d => isLight(d) && visible(d) && !(d.lc && d.lc.sw === 'own'));
      ok(L.length && L.every(l => l.swk || lightKeyOf(l)), kind + ': every light has a key');
      const now = validate().filter(i => light(i.msg));
      ok(now.length === 0 || now.length <= had, kind + ': remarks about lights: ' + now.map(i => i.msg).join(' | '));
      ok(!now.some(i => /по потолку|не управляется|Пустые/.test(i.msg)), kind + ': no light remarks');
      ok(
        !S.ents.some(w => w.type === 'wire' && w.method === 'ceil' && wireRoute(w).noCeil),
        kind + ': nothing behind a ceiling that is not there'
      );
      // the same keys are given again by a second run (the keys are kept)
      const keys = L.map(l => l.id + ':' + l.swk).join();
      optimizeWiring();
      ok(L.map(l => l.id + ':' + l.swk).join() === keys, kind + ': a second run keeps the keys');
    }
    // the setting of the wiring is taken for the lights
    sample('modern');
    S.elec.defMethod = 'wall';
    optimizeWiring();
    ok(
      S.ents.filter(w => w.type === 'wire' && w.role === 'lfeed').every(w => w.method === 'wall'),
      'the method of the settings'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
