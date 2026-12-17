// Notes from the object: a note is kept in the project (saved and restored with it, with the object and the photo), shows on the plan
// with a callout (a leader line and the text) while the list is open or when «always on the plan» is ticked, and not otherwise.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    const door = S.ents.find(e => e.type === 'door');
    const n = arNoteAdd({ p: { x: 2000, y: -208, z: 965 }, kind: 'issue', text: 'Зазор у косяка 12 мм', ent: door.id, photo: 'data:image/jpeg;base64,AAAA' });
    ok(n.ent === door.id && n.photo && n.state === 'open', 'the note is bound to the object, has the photo and a state');
    // the chain: saved with the project, restored with it
    const js = snapshot();
    ok(js.includes('Зазор у косяка 12 мм') && js.includes(door.id + ''), 'the note is in the project file');
    S.x.arNotes = [];
    restore(js);
    ok(arNotes().length === 1 && arNotes()[0].text === 'Зазор у косяка 12 мм' && arNotes()[0].ent === door.id, 'the note survives the save and the restore');
    ok(arNotes()[0].photo === 'data:image/jpeg;base64,AAAA', 'the photo survives too');
    // the callout on the plan: the number and the text, only when the list is open or the setting is on
    const calls = [];
    const orig = ctx.fillText;
    ctx.fillText = (t, x, y) => calls.push(String(t));
    uiHooks.planOverlay();
    ok(!calls.length, 'nothing on the plan while the list is closed');
    arCfg().planNotes = true;
    uiHooks.planOverlay();
    ok(calls.includes('1') && calls.includes('Зазор у косяка 12 мм'), 'the callout with the number and the text: ' + calls.join('|'));
    arCfg().planNotes = false;
    calls.length = 0;
    openArNotes();
    uiHooks.planOverlay();
    ok(calls.includes('Зазор у косяка 12 мм'), 'the callout while the list is open');
    // a note without text names its object in the callout
    arNoteAdd({ p: { x: 3000, y: 100, z: 0 }, kind: 'info', text: '', ent: door.id });
    calls.length = 0;
    uiHooks.planOverlay();
    ok(calls.some(t => /Дверь/.test(t)), 'the callout of a note without text names the object: ' + calls.join('|'));
    ctx.fillText = orig;
    closeArNotes();
    // the note form takes the camera frame made at the press: with a frame the box is offered, without it the form says so
    const f1 = uiHooks.arNoteForm({ x: 1, y: 2, z: 3 }, door, 'data:image/jpeg;base64,BBBB');
    ok(/data-arnp/.test(f1) && /BBBB/.test(f1), 'the form shows the frame and the «attach» box');
    const f0 = uiHooks.arNoteForm({ x: 1, y: 2, z: 3 }, door, null);
    ok(!/data-arnp/.test(f0) && /нет/.test(f0), 'no frame: the form says so');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 80);
