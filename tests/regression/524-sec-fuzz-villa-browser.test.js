// SEC-7: fuzzing of the demo project «villa» opened as someone else's file (tests/sec-fuzz.js): every string and number of
// the tables, of S.x and of one clone of each element kind carries a marked payload; the whole interface is walked
// (views, properties, object dialogs, windows and editors, sheets, workspaces, every menu item, AR). No payload runs,
// no injected element appears, no request leaves the machine.
// @timeout 900
(async () => {
  try {
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const r = await require('./sec-fuzz.js')('villa');
    console.log('payloads', r.payloads, 'walk', Math.round(r.ms / 1000) + ' s' + (r.timedOut ? ' (time limit)' : ''));
    ok(r.payloads > 300, 'too few payloads: ' + r.payloads);
    ok(!r.hits.length, 'payloads ran:\n' + r.hits.slice(0, 20).join('\n'));
    ok(!r.injected, 'injected elements in the page: ' + r.injected);
    ok(!r.outside.length, 'requests outside: ' + r.outside.slice(0, 5).join(' | '));
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e && e.message);
    process.exit(1);
  }
})();
