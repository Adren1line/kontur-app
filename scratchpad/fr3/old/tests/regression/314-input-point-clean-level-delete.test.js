// (1) A point of input is rounded to 1e-6 mm: a wall closed on the first point does not end in (0, 4000.000000000001).
// (2) Deleting a level with elements asks «Удалить этаж «N» с M объектами?»; «no» keeps it, «yes» deletes it; an empty level goes without the question.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    emptyDocument();
    changed();
    startCmd('wall');
    deliverPoint(P(0, 0));
    deliverPoint(P(6000, 0));
    deliverPoint(P(6000, 4000.000000000001));
    deliverPoint(P(0.0000000000004, 4000.000000000001));
    deliverPoint(P(0, 0));
    if (commandsState.cmd) endCmd();
    const pts = S.ents.filter(e => e.type === 'wall').flatMap(w => [w.a, w.b]);
    ok(pts.length >= 8, 'walls are made: ' + pts.length);
    const bad = pts.filter(p => p.x !== Math.round(p.x * 1e6) / 1e6 || p.y !== Math.round(p.y * 1e6) / 1e6);
    ok(!bad.length, 'no noise in the points: ' + JSON.stringify(bad.slice(0, 2)));
    ok(
      pts.some(p => p.x === 6000 && p.y === 4000),
      'the corner is exactly (6000, 4000)'
    );
    // a real fraction survives (the rounding is 1e-6, not an integer)
    startCmd('line');
    deliverPoint(P(100.5, 200.25));
    deliverPoint(P(300.125, 200.25));
    if (commandsState.cmd) endCmd();
    const ln = S.ents.filter(e => e.type === 'line').pop();
    ok(ln && ln.a.x === 100.5 && ln.b.x === 300.125, 'fractions are kept');
    // levels
    const lv2 = addLevel({ n: 'Этаж 2' });
    switchLevel(lv2.id, true);
    addEnt({ type: 'line', a: P(0, 0), b: P(1000, 0), layer: '0' });
    addEnt({ type: 'line', a: P(0, 100), b: P(1000, 100), layer: '0' });
    const first = LV().list.find(l => l.id !== lv2.id);
    switchLevel(first.id, true);
    const asked = [];
    global.confirm = m => {
      asked.push(m);
      return false;
    };
    const nL = LV().list.length;
    delLevel(lv2.id);
    ok(asked.length === 1 && /Удалить этаж «Этаж 2» с 2 объектами\?/.test(asked[0]), 'the question: ' + asked[0]);
    ok(LV().list.length === nL, '«no» keeps the level');
    global.confirm = m => (asked.push(m), true);
    delLevel(lv2.id);
    ok(LV().list.length === nL - 1, '«yes» deletes the level');
    // an empty level goes without a question
    const lv3 = addLevel({ n: 'Этаж 3' });
    asked.length = 0;
    delLevel(lv3.id);
    ok(!asked.length && LV().list.length === nL - 1, 'an empty level: no question');
    delete global.confirm;
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 0);
