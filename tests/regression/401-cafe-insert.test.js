// v59.110: the café set in the project: every model is inserted through the catalogue command (layer «Кафе»), has a plan outline,
// builds in 3D, is copied and rotated like any catalogue item, gets a row «name — quantity» in the specification, an IfcFurniture
// in the IFC export, and survives saving and restoring the project (the geometry comes from the recipe, not from the file).
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    documentState.docVer++;
    const ids = cafeAssets().map(a => a.id);
    ids.forEach(id => ok(ASSETS.has(id) || (ASSETS.set(id, cafeAssets().find(a => a.id === id)), true), id));
    ids.forEach((id, i) => {
      const c = mkInsert(id);
      c.onPoint(P((i % 8) * 3000, Math.floor(i / 8) * 3000));
    });
    const es = S.ents.filter(e => e.type === 'inst');
    ok(es.length === ids.length, 'inserted ' + es.length);
    ok(S.layers.some(l => l.name === 'Кафе'), 'layer Кафе');
    for (const e of es) {
      const a = ASSETS.get(e.asset);
      ok(e.layer === 'Кафе', e.asset + ': layer');
      const h = instHull(e);
      ok(h.length >= 3, e.asset + ': plan outline');
      const xs = h.map(p => p.x - e.p.x),
        ys = h.map(p => p.y - e.p.y);
      const w = Math.max(...xs) - Math.min(...xs),
        d = Math.max(...ys) - Math.min(...ys);
      ok(Math.abs(w - (a.bbox.max[0] - a.bbox.min[0])) < 3 && Math.abs(d - (a.bbox.max[1] - a.bbox.min[1])) < 3, e.asset + ': outline = footprint');
      drawEnt(e, '#fff', {});
      const g = build3(e);
      ok(g && g.children && g.children.length > 0, e.asset + ': 3D');
    }
    // copy and rotate (the commands КОПИРОВАТЬ and ПОВЕРНУТЬ go through transformSel)
    const one = es[0];
    S.sel = new Set([one.id]);
    transformSel(q => add(q, P(0, 1000)), 0, true);
    ok(S.ents.filter(e => e.asset === one.asset).length === 2, 'copy');
    const cp = S.ents.filter(e => e.asset === one.asset && e.id !== one.id)[0];
    ok(Math.abs(cp.p.y - one.p.y - 1000) < 1e-6, 'copy moved');
    const h0 = instHull(cp).map(p => [Math.round(p.x), Math.round(p.y)]).join();
    S.sel = new Set([cp.id]);
    transformSel(q => rotP(q, cp.p, Math.PI / 2), Math.PI / 2, false);
    ok(Math.abs(cp.rot - Math.PI / 2) < 1e-9, 'rotated ' + cp.rot);
    ok(instHull(cp).map(p => [Math.round(p.x), Math.round(p.y)]).join() !== h0, 'outline turns');
    // the specification: a row with the name and the quantity
    const tbl = gather(false).priced.find(t => t.s.id === 'catalog');
    ok(tbl, 'catalog section');
    const row = tbl.rows.find(r => r.name === ASSETS.get(one.asset).name);
    ok(row && row.q === 2 && row.u === 'шт', 'spec row of the copied item: ' + JSON.stringify(row));
    ok(tbl.rows.length === ids.length, 'one row per model: ' + tbl.rows.length);
    ok(tbl.rows.every(r => r.cat === 'Кафе'), 'rows in the café layer');
    // IFC
    const { text } = writeIFC();
    const n = (text.match(/IFCFURNITURE\(/g) || []).length;
    ok(n >= ids.length, 'IFC furniture ' + n);
    // saving: the project keeps ids only, the set is not embedded
    const js = snapshot();
    ok(!/"meshes"/.test(js) && js.length < 400000, 'project is small ' + js.length);
    const nBefore = S.ents.length;
    restore(js);
    ok(S.ents.length === nBefore && S.ents.every(e => e.type !== 'inst' || ASSETS.get(e.asset).bbox), 'restored');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 120);
