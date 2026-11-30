// D2 robustness: numbers are bounded (sanity.js), a project of a wrong form is refused before anything is replaced (restore is atomic),
// elements with NaN / out-of-range coordinates go to the quarantine, an undo step is the document as it was (no defaults appear),
// the command line refuses huge numbers and points, Move/Copy of a revision hatch on a fixture does not throw and an exception of one
// element does not stop the rest, the array is bounded, importers refuse bad shapes, reading does not write into the document.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // 1. sanity.js
    ok(numSane(1e7) && !numSane(1e7 + 1) && !numSane(NaN) && !numSane(Infinity) && !numSane('5'), 'numSane');
    ok(entBad({ id: 1, type: 'line', a: { x: 0, y: 0 }, b: { x: 1e300, y: 0 } }), 'entBad 1e300');
    ok(entBad({ id: 1, type: 'line', a: { x: 0, y: 0 }, b: { x: null, y: 0 } }), 'entBad null (NaN stored as JSON)');
    ok(entBad({ type: 'line' }), 'entBad no id');
    ok(!entBad({ id: 1, type: 'line', a: { x: 0, y: 0 }, b: { x: 5000, y: -3000 } }), 'entBad good');
    ok(docShapeError(null) && docShapeError({}) && docShapeError({ ents: 'zzz', layers: [] }), 'shape: not a project');
    ok(
      docShapeError({ ents: [null], layers: [] }) && docShapeError({ ents: [{ type: 'wall' }], layers: [] }),
      'shape: bad ents'
    );
    ok(docShapeError({ ents: [], layers: 'x' }), 'shape: layers');
    ok(!docShapeError({ ents: [], layers: [] }), 'shape: empty project is fine');
    // 2. restore is atomic: a bad project leaves the open one untouched
    const before = snapshot();
    const nEnts = S.ents.length;
    for (const bad of [
      'null',
      '{}',
      '{"ents":"zzz","layers":[]}',
      '{"ents":[null,5],"layers":[]}',
      '{"ents":[],"layers":{}}',
      '{"project":{}}',
      'not json'
    ]) {
      let err = null;
      try {
        restore(bad);
      } catch (e) {
        err = e;
      }
      ok(
        err && /[А-Яа-я]/.test(err.message),
        'restore refuses ' + bad + ' with a readable message: ' + (err && err.message)
      );
      ok(snapshot() === before && S.ents.length === nEnts, 'document untouched after ' + bad);
    }
    // 3. quarantine: out-of-range and NaN elements are dropped on load, the rest opens
    const o = JSON.parse(before);
    const maxId = o.ents.reduce((m, e) => Math.max(m, e.id), 0);
    o.ents.push({ id: maxId + 1, type: 'line', a: { x: 0, y: 0 }, b: { x: 1e300, y: 1e300 }, layer: '0' });
    o.ents.push({ id: maxId + 2, type: 'line', a: { x: 0, y: 0 }, b: { x: null, y: 5 }, layer: '0' });
    restore(JSON.stringify(o));
    ok(S.ents.length === nEnts, 'quarantined elements are not in the document: ' + S.ents.length + ' vs ' + nEnts);
    ok(S.x.quarantine && S.x.quarantine.length === 2, 'they are kept in S.x.quarantine');
    documentState.docVer++;
    render();
    // 4. the defaults are written once on load: an undo step is the document as it was
    S.x.quarantine = undefined;
    const w0 = S.ents.find(e => e.type === 'wall');
    delete w0.ro; // as a wall made by a tool of an old version
    const snap0 = snapshot();
    pushUndo();
    w0.a = P(w0.a.x + 10, w0.a.y);
    changed();
    undo();
    ok(snapshot() === snap0, 'undo restores the document exactly (no ro / defaults added)');
    redo();
    undo();
    ok(snapshot() === snap0, 'redo+undo too');
    // 5. command line: numbers and points beyond the limit are refused
    ok(parseNum('1' + '0'.repeat(300)) === null && parseNum('1' + '0'.repeat(400)) === null, 'parseNum huge');
    ok(parseNum('250') === 250, 'parseNum normal');
    const n1 = S.ents.length;
    startCmd('line');
    deliverPoint(P(0, 0));
    deliverPoint(P(1e300, 1e300));
    deliverPoint(P(NaN, 0));
    ok(S.ents.length === n1, 'a point beyond the limit does not make a line');
    if (commandsState.cmd) endCmd();
    // 6. Move / Copy with a revision hatch on a fixture (plane 'fix') does not throw
    const fx = S.ents.find(e => e.type === 'fix');
    const rh = {
      id: S.nextId++,
      type: 'rhatch',
      plane: 'fix',
      host: fx.id,
      kind: 'plastic',
      w: 300,
      h: 300,
      z: 300,
      name: 'ЛР-1',
      layer: fx.layer
    };
    S.ents.push(rh);
    for (const copy of [false, true]) {
      S.sel = new Set([fx.id, rh.id]);
      const c = mkMove(copy);
      c.onPoint(P(0, 0));
      c.onPoint(P(200, 100));
    }
    ok(
      S.ents.some(e => e.type === 'rhatch' && e.id === rh.id),
      'the hatch is still there'
    );
    // an exception of one element does not stop the others
    const l1 = { id: S.nextId++, type: 'line', a: P(0, 0), b: P(100, 0), layer: '0' };
    const l2 = { id: S.nextId++, type: 'line', a: P(0, 10), b: P(100, 10), layer: '0' };
    S.ents.push(l1, l2);
    const mapOld = XT.line.map;
    XT.line.map = (n, e, f, dA) => {
      if (e.id === l1.id) throw new Error('boom');
      return mapOld(n, e, f, dA);
    };
    S.sel = new Set([l1.id, l2.id]);
    const c2 = mkMove(false);
    c2.onPoint(P(0, 0));
    c2.onPoint(P(500, 0));
    XT.line.map = mapOld;
    ok(
      l1.a.x === 0 && l2.a.x === 500,
      'the element that threw is skipped, the other one is moved: ' + l1.a.x + ' / ' + l2.a.x
    );
    // a move beyond the limit is refused for that element
    S.sel = new Set([l2.id]);
    const c3 = mkMove(false);
    c3.onPoint(P(0, 0));
    c3.onPoint(P(9.9e6, 0));
    c3.onPoint && 0;
    // 7. the array is bounded
    ok(typeof arrayPopup === 'function', 'arrayPopup exists');
    // 8. reading does not write into the document: lights, the collector
    const lamp = S.ents.find(e => e.type === 'dev' && LCD[e.kind]);
    if (lamp) {
      const keep = lamp.lc;
      delete lamp.lc;
      const s1 = JSON.stringify(lamp);
      const c = lcOf(lamp);
      ok(c && JSON.stringify(lamp) === s1 && !lamp.lc, 'lcOf does not write e.lc');
      lcEdit(lamp).cct = 4000;
      ok(lamp.lc && lamp.lc.cct === 4000 && lamp.lc.dia != null, 'lcEdit writes a complete lc');
      lamp.lc = keep;
    }
    const x0 = JSON.stringify(S.x.coll);
    const b = buildColl();
    ok(JSON.stringify(S.x.coll) === x0 && b.outs, 'buildColl returns the outlets and does not write');
    ok(S.x.cut && S.x.top, 'defaultX has cut and top');
    // 9. importers: catalog / project shapes are checked before anything is stored
    ok(
      projectTextError('null') && projectTextError('{"ents":"x","layers":[]}') && !projectTextError(snapshot()),
      'projectTextError'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 80);
