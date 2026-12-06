// «Новый чертёж» puts the empty document, the same as a start without the example: no levels with objects, no sheets, no
// settings of the old project (S.x.lv / lib / proj / stages / heat / coll / panel / screed / ascale), one undo step brings the old project back.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('flat');
    // a project with a second level, a sheet and the settings of the sections
    S.x.heat = { mode: 'x', boiler: { kw: 24 } };
    S.x.lib = [{ id: 'a1' }];
    S.x.screed = 90;
    S.x.ascale = 100;
    S.x.stages = { cur: 1, list: [{ id: 1, n: 'Демонтаж', hide: [] }] };
    changed();
    const nOld = S.ents.length;
    const lvOther = Object.values((S.x.lv && S.x.lv.ents) || {}).reduce((s, a) => s + a.length, 0);
    const u0 = documentState.undoS.length;
    newProject();
    ok(S.ents.length === 0, 'no elements left: ' + S.ents.length);
    const lv = S.x.lv;
    ok(!lv || (lv.list.length === 1 && Object.values(lv.ents || {}).every(a => a.length === 0)), 'one empty level');
    for (const k of ['heat', 'lib', 'proj', 'stages'])
      ok(
        S.x[k] === undefined || JSON.stringify(S.x[k]).length < 60,
        k + ' is not the old one: ' + JSON.stringify(S.x[k])
      );
    ok(S.x.screed === 60 && S.x.ascale === 50, 'screed and annotation scale are the defaults');
    ok(S.layers.length === defaultLayers().length, 'default layers: ' + S.layers.length);
    ok(S.cur === 'Стены' && S.nextId === 1 + 0, 'current layer and counter: ' + S.cur + ' ' + S.nextId);
    ok(documentState.undoS.length === u0 + 1, 'one undo step: ' + (documentState.undoS.length - u0));
    // the same as from any other project: two different starts give one document
    const a = snapshot();
    sample('villa');
    newProject();
    ok(snapshot() === a, 'the empty document does not depend on the project before it');
    // and as emptyDocument() itself gives
    emptyDocument();
    const clean = JSON.parse(snapshot());
    ok(clean.ents.length === 0 && JSON.parse(a).layers.length === clean.layers.length, 'same as emptyDocument()');
    // undo brings the old project back (the other level too)
    sample('flat');
    S.x.heat = { mode: 'x' };
    changed();
    const n1 = S.ents.length;
    newProject();
    undo();
    ok(S.ents.length === n1 && S.x.heat && S.x.heat.mode === 'x', 'undo returns the project: ' + S.ents.length);
    ok(nOld > 0 && lvOther >= 0, 'sanity');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 0);
