// TASK-dm1: в демо-проектах на всех этажах нет ошибок каркаса и замечаний о вводах подрозетника; проект строится одинаково, какой бы проект ни был открыт до него
// (кэш стен прежнего проекта с теми же id не читается: выключатель санузла демо «Квартира» садился в угол стены).
// @timeout 300
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    await new Promise(r => setTimeout(r, 300));
    const bath = () => {
      sample('flat');
      return S.ents.filter(e => e.type === 'dev' && e.kind === 'sw1').map(e => [Math.round(e.p.x), Math.round(e.p.y)].join());
    };
    const a = bath();
    ok(a.includes('1400,4700'), 'the switch of the bathroom at its place: ' + a.join(' '));
    for (const k of ['house', 'villa', 'modern']) {
      sample(k);
      changed();
      ok(bath().join(' ') === a.join(' '), `the same after «${k}»`);
    }
    for (const k of ['house', 'flat', 'villa', 'modern']) {
      sample(k);
      changed();
      const L = LV();
      for (const lv of L.list) {
        switchLevel(lv.id, true);
        documentState.docVer++;
        const iss = validate();
        const bad = iss.filter(i => i.lvl === 'bad' && /стойк|каркас/.test(i.msg));
        ok(!bad.length, `${k}, ${lv.n}: ` + bad.map(i => i.msg).join(' | '));
        const box = iss.filter(i => /подрозетник/i.test(i.msg));
        ok(!box.length, `${k}, ${lv.n}: ` + box.map(i => i.msg).join(' | '));
      }
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
})();
