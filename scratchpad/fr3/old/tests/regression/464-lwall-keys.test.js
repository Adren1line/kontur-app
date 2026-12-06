// «Собрать проводку»: wall lights (lwall) with the default group switching are bound to the keys of the nearest switch like the other lights.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('house');
    documentState.docVer++;
    const walls = () => S.ents.filter(e => e.type === 'dev' && e.kind === 'lwall');
    ok(walls().length >= 2, 'wall lights in the sample ' + walls().length);
    for (const l of walls()) {
      delete l.swk;
      ok(!(l.lc && l.lc.sw === 'own'), 'group switching');
    }
    for (const w of S.ents.filter(e => e.type === 'wire' && e.sw)) S.ents.splice(S.ents.indexOf(w), 1);
    optimizeWiring();
    const un = walls().filter(l => !lightKeyOf(l));
    ok(!un.length, 'wall lights without a key: ' + un.map(l => l.id + '@' + Math.round(l.p.x) + ',' + Math.round(l.p.y)));
    ok(
      !validate().some(i => walls().some(l => l.id === i.id) && /без выключателя|нет выключателя|не привяз/i.test(i.msg)),
      'no «unbound» note'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 150);
