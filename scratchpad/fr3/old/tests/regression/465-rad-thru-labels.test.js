// A radiator with the through mounting tubes (scheme «vp») has two ports per line by design (the inlet and the outlet of the transit): the labels say so.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const e = { id: 7, type: 'rad', kind: 'panel', p: P(1500, 100), rot: 0, z: null, cfg: { ...radDefaults('panel'), conn: 'side', hk: 'vp' } };
    const M = radModel(e);
    ok(hkAvailable(e, M), 'models');
    const T = hkLayout(e, M).T;
    ok(T.length === 4, 'four ports: ' + T.length);
    for (const line of [0, 1]) {
      const t = T.filter(q => q.line === line);
      ok(t.length === 2 && t.filter(q => q.thru).length === 1, 'line ' + line);
      ok(/, вход, PEX/.test(t.find(q => !q.thru).n), 'inlet label: ' + t.find(q => !q.thru).n);
      ok(/, выход \(транзит\), PEX/.test(t.find(q => q.thru).n), 'outlet label: ' + t.find(q => q.thru).n);
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
})();
