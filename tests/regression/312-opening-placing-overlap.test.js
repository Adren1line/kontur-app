// Placing doors, windows and openings: an opening put on another one goes to the nearest free place of the wall, or is refused when the
// wall has none; a wall shorter than the opening says so («Стена короче проёма (L мм < ширина W мм)»). The checks «проёмы накладываются»
// (properties can still do it) and «стена поверх стены» (collinear overlap longer than 50 mm).
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const hist = () => document.querySelector('#hist').innerHTML || '';
    emptyDocument();
    changed();
    startCmd('wall');
    deliverPoint(P(0, 0));
    deliverPoint(P(6000, 0));
    if (commandsState.cmd) endCmd();
    startCmd('wall');
    deliverPoint(P(8000, 0));
    deliverPoint(P(8500, 0));
    if (commandsState.cmd) endCmd();
    const [w1, w2] = S.ents.filter(e => e.type === 'wall');
    const put = (kind, p) => {
      startCmd(kind);
      deliverPoint(p);
      if (commandsState.cmd) endCmd();
    };
    const ops = () => S.ents.filter(e => e.type === 'door' || e.type === 'window');
    put('door', P(3000, 0));
    ok(ops().length === 1 && Math.abs(ops()[0].t - 3000) < 1, 'first door at 3000');
    // the second one over the first: the nearest free place (the door is 866 wide: 3000 + 866)
    put('door', P(3100, 0));
    ok(ops().length === 2, 'the second door is made');
    const d2 = ops()[1];
    ok(Math.abs(d2.t - 3866) < 1, 'shifted to the free place beside: ' + d2.t);
    ok(/сдвинут/.test(hist()), 'the shift is said');
    ok(!validate().some(i => /накладывается/.test(i.msg)), 'no overlap reported');
    // a window over the doors: the door is 2041 high from the floor, the window from 900 — they overlap in height, so it is shifted too
    put('window', P(3000, 0));
    const wn = ops().find(e => e.type === 'window');
    ok(
      wn && (wn.t + wn.w / 2 <= 3000 - 433 + 1 || wn.t - wn.w / 2 >= 3866 + 433 - 1),
      'the window does not touch the doors: t ' + (wn && wn.t)
    );
    // no free place: a wall of 1800 mm with a door in the middle has two stretches of 467 mm
    startCmd('wall');
    deliverPoint(P(0, 2000));
    deliverPoint(P(1800, 2000));
    if (commandsState.cmd) endCmd();
    put('door', P(900, 2000));
    const n = ops().length;
    put('door', P(1500, 2000));
    ok(ops().length === n, 'no place on the wall: not made');
    ok(/нет свободного места/.test(hist()), 'the refusal is said');
    // a wall shorter than the opening
    const n2 = ops().length;
    put('door', P(8250, 0));
    ok(ops().length === n2, 'the short wall takes no door');
    ok(
      /Стена короче проёма \(500 мм (<|&lt;) ширина 866 мм\)/.test(hist()),
      'the short wall message: ' + hist().slice(-300)
    );
    // the check: two openings put on one place by the properties
    const a = ops()[0],
      b = ops()[1];
    b.t = a.t + 100;
    documentState.docVer++;
    ok(
      validate().some(i => i.id === b.id && /накладывается/.test(i.msg)),
      'overlapping openings are reported'
    );
    b.t = a.t + 866;
    documentState.docVer++;
    ok(!validate().some(i => i.id === b.id && /накладывается/.test(i.msg)), 'touching is not an overlap');
    // a wall on a wall: along the same line, a shared stretch longer than 50 mm
    ok(!validate().some(i => /поверх стены/.test(i.msg)), 'no wall on a wall yet');
    const tw = Object.assign(JSON.parse(JSON.stringify(w1)), { id: undefined });
    tw.a = P(5000, 0);
    tw.b = P(7000, 0);
    const w3 = addEnt(tw);
    ok(
      validate().some(i => i.id === w3.id && /поверх стены/.test(i.msg)),
      'a wall on a wall is reported'
    );
    w3.a = P(5980, 0);
    documentState.docVer++;
    ok(!validate().some(i => i.id === w3.id && /поверх стены/.test(i.msg)), 'a shared stretch of 20 mm is not');
    ok(w2.id !== w1.id, 'sanity');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 0);
