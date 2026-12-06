setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('villa');
    changed();
    wsView.all = false;
    const E = t => S.ents.find(e => e.type === t);
    const wire = E('wire'),
      duct = E('duct'),
      wall = E('wall'),
      rad = E('rad'),
      pipe = S.ents.find(e => e.type === 'pipe' && e.sys === 'hvs'),
      sink = S.ents.find(e => e.type === 'fix' && e.kind === 'sink');
    // the working plan shows an engineering section only in its workspace
    setWS('arch');
    ok(in2d(wall) && in2d(sink), 'architecture and fixtures always');
    ok(!in2d(wire) && !in2d(duct) && !in2d(pipe) && !in2d(rad), 'sections hidden in «Архитектура»');
    ok(!pickable(wire), 'hidden is not picked');
    ok(visible(wire) && visible(duct), 'layers untouched: 3D, specification and checks still see everything');
    setWS('elec');
    ok(in2d(wire) && !in2d(duct) && !in2d(pipe), '«Электрика»');
    setWS('plumb');
    ok(in2d(pipe) && !in2d(wire) && !in2d(duct), '«Сантехника»');
    setWS('hvac');
    ok(in2d(duct) && in2d(rad) && !in2d(wire) && !in2d(pipe), '«Климат»');
    // heating pipes belong to both
    ok(entSection({ type: 'pipe', sys: 'ot' }) === 'plumb hvac', 'heating pipes in both sections');
    // a leader follows the element it points at
    const nt = S.ents.find(e => e.type === 'note' && e.target === duct.id) || { type: 'note', target: duct.id, layer: 'Аннотации' };
    ok(entSection(nt) === 'hvac', 'leader of a duct');
    // a selected element that hides leaves the selection
    setWS('elec');
    S.sel = new Set([wire.id, wall.id]);
    setWS('arch');
    ok(!S.sel.has(wire.id) && S.sel.has(wall.id), 'selection cleaned');
    // sheets and exports draw everything
    wsView.skip++;
    ok(in2d(wire) && in2d(duct), 'plain drawing sees all');
    wsView.skip--;
    // «Все разделы»
    wsView.all = true;
    ok(in2d(wire) && in2d(duct) && in2d(pipe), 'all sections on');
    wsView.all = false;

    // an element drawn by a command from another workspace turns the plan to its section
    setWS('arch');
    commandsState.cmd = { name: 'wire' };
    const w2 = addEnt({ type: 'wire', pts: [P(0, 0), P(500, 0)], group: 1, method: 'ceil', layer: 'Электрика' });
    commandsState.cmd = null;
    ok(curWS === 'elec' && in2d(w2), 'the workspace follows the drawn element');
    /* --- the air calculation as a function: list, open, delete --- */
    const n0 = S.ents.filter(e => e.type === 'acalc').length;
    ok(n0 >= 2, 'villa has air calculations: ' + n0);
    let items = acalcMenuItems(() => {});
    const rows = items.filter(i => i[3]);
    ok(rows.length === n0 && /№\d+ · /.test(rows[0][0]), 'a row per calculation: ' + rows[0][0]);
    ok(items.some(i => /Удалить все расчёты \(2\)/.test(i[0])), 'delete all');
    // delete one — even with its layer off
    S.layers.find(l => l.name === 'Аэрорасчёт').on = false;
    rows[0][3]();
    ok(S.ents.filter(e => e.type === 'acalc').length === n0 - 1, 'one deleted');
    undo();
    ok(S.ents.filter(e => e.type === 'acalc').length === n0, 'undo brings it back');
    ok(acalcRemove(S.ents.filter(e => e.type === 'acalc').map(e => e.id)) === n0, 'all deleted');
    ok(!acalcMenuItems(() => {}).some(i => i[3]), 'no rows left');
    // zones for all rooms again; the layer comes on and the workspace switches
    setWS('arch');
    acalcMenuItems(() => {})[2][1]();
    ok(S.ents.filter(e => e.type === 'acalc').length >= 5, 'zones for all rooms');
    ok(curWS === 'hvac' && S.layers.find(l => l.name === 'Аэрорасчёт').on, 'section and layer shown');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
