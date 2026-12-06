setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const js = o => JSON.stringify(o);
    sample('flat');
    const ev = [];
    const off = bus.on('model:ents-changed', d => ev.push(d));
    const ents0 = js(S.ents);
    const u0 = documentState.undoS.length;
    const wall = S.ents.find(e => e.type === 'wall');
    const door = S.ents.find(e => e.type === 'door');
    ok(wall && door, 'sample has a wall and a door');

    // a plain pushUndo()/changed() keeps working and reports "unknown" through the same event
    pushUndo();
    changed();
    ok(ev.length === 1 && ev[0].name === null && ev[0].ids === null, 'plain changed(): ' + js(ev));
    ok(documentState.undoS.length === u0 + 1, 'plain pushUndo = one step');
    ev.length = 0;

    // add / patch / remove in one transaction: one undo step, one changed, one event
    const n0 = S.ents.length,
      id0 = S.nextId,
      u1 = documentState.undoS.length,
      th0 = wall.th;
    const line = { type: 'line', layer: S.cur, a: { x: 0, y: 0 }, b: { x: 100, y: 0 } };
    const keep = { id: 987654, type: 'line', layer: S.cur, a: { x: 0, y: 5 }, b: { x: 100, y: 5 } };
    const gone = door.id,
      gt = door.type;
    let args;
    const ret = tx('demo', t => {
      args = Object.keys(t).sort().join();
      t.add(line);
      t.add(keep);
      t.patch(wall.id, { th: th0 + 1 });
      t.remove(gone);
      t.touch(wall);
      return 'r';
    });
    ok(ret === 'r', 'tx returns the value of fn');
    ok(args === 'add,patch,remove,touch', 'api ' + args);
    ok(line.id === id0 && S.nextId === id0 + 1, 'new id for an element without one: ' + line.id);
    ok(keep.id === 987654, 'an element with an id keeps it');
    ok(S.ents.length === n0 + 2 - 1, 'ents count ' + S.ents.length);
    ok(S.ents.some(e => e.id === line.id) && !S.ents.some(e => e.id === gone), 'add and remove applied');
    ok(wall.th === th0 + 1, 'patch applied');
    ok(documentState.undoS.length === u1 + 1, 'one undo step');
    ok(ev.length === 1, 'one event ' + ev.length);
    const d = ev[0];
    ok(d.name === 'demo', 'name');
    ok(js(d.added) === js([line.id, 987654]), 'added ' + js(d.added));
    ok(js(d.removed) === js([gone]), 'removed ' + js(d.removed));
    ok(js(d.ids) === js([line.id, 987654, wall.id, gone]), 'ids ' + js(d.ids));
    ok(js(d.types) === js(['line', 'wall', gt]), 'types ' + js(d.types));
    ev.length = 0;
    undo();
    ok(js(S.ents) === ents0 + '' || S.ents.length === n0, 'undo of the transaction restores the ents');
    ok(
      S.ents.find(e => e.id === wall.id).th === th0 && S.ents.some(e => e.id === gone),
      'undo restores patch and remove'
    );
    ok(documentState.undoS.length === u1, 'undo took exactly one step');
    ev.length = 0;

    // nesting: one undo step, one changed, one event at the end of the outer one
    const u2 = documentState.undoS.length;
    const w1 = S.ents.find(e => e.type === 'wall');
    const nested = tx('outer', t => {
      t.patch(w1.id, { th: w1.th + 2 });
      const inner = tx('inner', t2 => {
        ok(t2 === t, 'inner transaction joins the outer one');
        t2.patch(w1.id, { h: (w1.h || 0) + 1 });
        return 5;
      });
      ok(ev.length === 0, 'no event before the outer end');
      ok(documentState.undoS.length === u2 + 1, 'inner tx took no undo step');
      return inner + 1;
    });
    ok(nested === 6, 'nested return');
    ok(ev.length === 1 && ev[0].name === 'outer' && js(ev[0].ids) === js([w1.id]), 'nested event ' + js(ev));
    ok(documentState.undoS.length === u2 + 1, 'nested = one undo step');
    ev.length = 0;
    undo();
    ev.length = 0;

    // an exception restores the document, is re-thrown, emits nothing, leaves no undo step and keeps redo
    const before = js(S.ents),
      snap = snapshot(),
      u3 = documentState.undoS.length;
    documentState.redoS = ['keep-me'];
    let err = null;
    try {
      tx('boom', t => {
        t.add({ type: 'line', layer: S.cur, a: { x: 1, y: 1 }, b: { x: 2, y: 2 } });
        t.patch(w1.id, { th: 1 });
        t.remove(S.ents.find(e => e.type === 'window').id);
        throw new Error('boom!');
      });
    } catch (e) {
      err = e;
    }
    ok(err && err.message === 'boom!', 'error re-thrown');
    ok(ev.length === 0, 'no event after a failure ' + js(ev));
    ok(js(S.ents) === before && snapshot() === snap, 'document restored after a failure');
    ok(documentState.undoS.length === u3, 'no undo step left after a failure');
    ok(documentState.redoS.length === 1 && documentState.redoS[0] === 'keep-me', 'redo stack kept');
    documentState.redoS = [];
    // a failure inside a nested tx rolls back the whole outer one
    err = null;
    try {
      tx('o2', t => {
        t.patch(w1.id, { th: 3 });
        tx('i2', () => {
          throw new Error('inner!');
        });
      });
    } catch (e) {
      err = e;
    }
    ok(err && err.message === 'inner!', 'nested error ' + err);
    ok(js(S.ents) === before, 'nested: ents restored');
    ok(ev.length === 0, 'nested: no event ' + js(ev));
    // patch of a missing id is an error and rolls back too
    err = null;
    try {
      tx('miss', t => t.patch(-1, { th: 1 }));
    } catch (e) {
      err = e;
    }
    ok(err && js(S.ents) === before && ev.length === 0, 'patch of a missing id fails');
    // a plain call after a failed tx still emits the unknown event
    changed();
    ok(ev.length === 1 && ev[0].name === null, 'event works after a failure');
    ev.length = 0;

    // converted call sites give the same result as before: one step, undo restores
    const pl = { type: 'pline', layer: S.cur, pts: [P(0, 0), P(100, 0), P(100, 100), P(0, 100)], closed: false };
    addEnt(pl);
    ev.length = 0;
    const u4 = documentState.undoS.length,
      pts0 = js(pl.pts);
    ok(addVertex(pl, 0, P(50, 0)) === true && pl.pts.length === 5 && pl.pts[1].x === 50, 'addVertex');
    ok(ev.length === 1 && ev[0].name === 'addVertex' && js(ev[0].ids) === js([pl.id]), 'addVertex event ' + js(ev));
    ok(documentState.undoS.length === u4 + 1, 'addVertex = one step');
    ok(removeVertex(pl, 1) === true && js(pl.pts) === pts0, 'removeVertex');
    ok(ev[1].name === 'removeVertex' && documentState.undoS.length === u4 + 2, 'removeVertex event/step');
    undo();
    undo();
    ok(js(S.ents.find(e => e.id === pl.id).pts) === pts0, 'undo');
    ev.length = 0;
    const pm = S.x.phaseMode;
    setPhaseMode(pm === 'demo' ? 'all' : 'demo');
    ok(ev.length === 1 && ev[0].name === 'setPhaseMode' && ev[0].ids.length === 0, 'setPhaseMode event');
    undo();
    ok(S.x.phaseMode === pm, 'setPhaseMode undo');

    off();
    console.log('ALL OK');
  } catch (e) {
    console.error('TEST ERR', e);
  }
}, 300);
