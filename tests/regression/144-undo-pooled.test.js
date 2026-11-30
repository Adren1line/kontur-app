// v59.31: undo steps share unchanged elements (pooled strings) — same behaviour, a fraction of the memory
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('villa');
    changed();
    const states = [snapshot()];
    const devs = S.ents.filter(e => e.type === 'dev');
    for (let i = 0; i < 60; i++) {
      pushUndo();
      const d = devs[i % devs.length];
      d.p = { ...d.p, x: d.p.x + 10 };
      if (i === 30) S.ents.push({ type: 'text', p: { x: 0, y: 0 }, t: 'X', h: 200, id: S.nextId++, layer: S.cur });
      if (i === 40) S.ents.splice(S.ents.indexOf(devs[0]), 1);
      changed();
      states.push(snapshot());
    }
    // memory: what the steps hold, against whole-project strings
    let pooled = 0;
    for (const k of UNDO_POOL.keys()) pooled += k.length;
    const whole = states.slice(0, -1).reduce((a, s) => a + s.length, 0);
    ok(pooled < whole / 6, 'pooled ' + Math.round(pooled / 1024) + ' KB vs ' + Math.round(whole / 1024) + ' KB');
    // undo all the way: every state comes back (restore() adds defaults on load, so compare what was edited:
    // the elements present and their positions)
    const key = js =>
      JSON.parse(js)
        .ents.map(e => e.id + ':' + (e.p ? Math.round(e.p.x) + ',' + Math.round(e.p.y) : ''))
        .join(' ');
    const cur = () => S.ents.map(e => e.id + ':' + (e.p ? Math.round(e.p.x) + ',' + Math.round(e.p.y) : '')).join(' ');
    for (let i = states.length - 2; i >= 0; i--) {
      undo();
      ok(cur() === key(states[i]), 'undo to state ' + i);
    }
    for (let i = 1; i < states.length; i++) {
      redo();
      ok(cur() === key(states[i]), 'redo to state ' + i);
    }
    // a refused property change leaves no empty step
    pushUndo();
    ok(undoSame(documentState.undoS[documentState.undoS.length - 1]), 'unchanged document: same as the step');
    S.ents[0].meta = { note: 'x' };
    ok(!undoSame(documentState.undoS[documentState.undoS.length - 1]), 'changed: differs');
    // a plain snapshot string as a step (the sample loader) still restores
    documentState.undoS = [states[0]];
    undo();
    ok(snapshot().length > 1000 && S.ents.length > 300, 'string step restores');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
