// The layer made for a new element (ensureLayer in the arguments of addEnt: roof → «Кровля», stair → «Лестницы и ограждения») belongs to the
// same undo step as the element: Ctrl+Z takes the empty layer away with it, Ctrl+Y brings both back. A layer that elements stand on stays.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    emptyDocument();
    changed();
    const has = n => S.layers.some(l => l.name === n);
    ok(!has('Кровля') && !has('Лестницы и ограждения'), 'default layers have neither');
    const n0 = S.layers.length;
    startCmd('roof');
    for (const p of [P(0, 0), P(6000, 0), P(6000, 4000), P(0, 4000)]) deliverPoint(p);
    finishIf(commandsState.cmd.onEnter());
    if (commandsState.cmd) endCmd();
    ok(S.ents.some(e => e.type === 'roof') && has('Кровля'), 'the roof and its layer are made');
    undo();
    ok(!S.ents.some(e => e.type === 'roof'), 'the roof is undone');
    ok(!has('Кровля') && S.layers.length === n0, 'the layer goes with it: ' + S.layers.map(l => l.name).join(','));
    redo();
    ok(S.ents.some(e => e.type === 'roof') && has('Кровля'), 'redo returns the roof and its layer');
    // a stair
    startCmd('stair');
    deliverPoint(P(1000, 1000));
    deliverPoint(P(1000, 4000));
    if (commandsState.cmd) endCmd();
    ok(S.ents.some(e => e.type === 'stair') && has('Лестницы и ограждения'), 'the stair and its layer');
    undo();
    ok(!S.ents.some(e => e.type === 'stair') && !has('Лестницы и ограждения'), 'undo takes both');
    ok(has('Кровля'), 'the layer of the roof stays: the roof is there');
    // a second element on the layer, then undo of it: the layer stays (the first roof stands on it)
    startCmd('roof');
    for (const p of [P(0, 5000), P(3000, 5000), P(3000, 7000)]) deliverPoint(p);
    finishIf(commandsState.cmd.onEnter());
    if (commandsState.cmd) endCmd();
    undo();
    ok(has('Кровля') && S.ents.filter(e => e.type === 'roof').length === 1, 'the layer with an element stays');
    // a layer made and not used (no element) is not lost by an unrelated edit followed by undo
    S.layers.push({ name: 'Моя', color: '#fff', on: true, lock: false });
    addEnt({ type: 'line', a: P(0, 0), b: P(10, 10), layer: '0' });
    undo();
    ok(has('Моя'), 'a layer made by hand stays after the undo of an edit');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 0);
