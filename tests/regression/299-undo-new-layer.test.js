// A layer made for a command is made inside its undo step: undo does not leave an empty layer behind
setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    S.layers = S.layers.filter(l => l.name !== 'Новый-слой');
    documentState.undoS = [];
    documentState.redoS = [];
    changed();
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const has = () => S.layers.some(l => l.name === 'Новый-слой');
    addEnt({ type: 'dev', kind: 'sock1', p: P(0, 0), rot: 0, z: 300, layer: ensureLayer('Новый-слой') });
    ok(has() && S.ents.length === 1, 'made');
    undo();
    ok(S.ents.length === 0 && !has(), 'undo takes the layer away with the element');
    redo();
    ok(S.ents.length === 1 && has(), 'redo brings both back');
    // a layer that is in use stays through the next steps
    const k = addEnt({ type: 'dev', kind: 'sock1', p: P(500, 0), rot: 0, z: 300, layer: ensureLayer('Новый-слой') });
    undo();
    ok(S.ents.length === 1 && has(), 'a used layer is kept by undo of a later step');
    // a layer made by hand (the layer manager) and left empty is kept by undo of the next action
    S.layers.push({ name: 'Пустой-слой', color: '#fff', on: true, lock: false });
    changed();
    addEnt({ type: 'dev', kind: 'sock1', p: P(900, 0), rot: 0, z: 300, layer: ensureLayer('Новый-слой') });
    undo();
    ok(S.layers.some(l => l.name === 'Пустой-слой'), 'an empty layer made earlier is not lost');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
