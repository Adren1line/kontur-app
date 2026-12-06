// Collector node of version 2: the operations of the constructor — insert at a port, move (base point → number), connect port to port, disconnect, delete without
// collapse, the TECE group of the catalogue, the cabinet as a part, the external ports after the edits, one undo step per operation, a template over a node.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const w = S.ents.find(w => w.type === 'wall');
    const wi = wallInfo(w);
    const pl = placeOnWall(add(w.a, mul(wi.u, 900)), 'wall');
    const mk = cfg =>
      addEnt({ type: 'fix', kind: 'manifold', p: pl.p, rot: pl.rot, host: pl.host, z: 0, cfg, layer: ensureLayer('Сантехника') });
    const e = mk(mfTemplateCfg('ufh', 'plumber', Object.keys(MFP.ufh)[0]));
    ok(mfMigrate(e) && e.cfg.v === 2, 'migrated');
    const c = () => e.cfg;
    const ext = () => portsOf(e).map(q => q.n + '|' + Math.round(q.x) + '|' + Math.round(q.y) + '|' + Math.round(q.z)).sort().join('\n');
    // the TECE group is in the catalogue: visible, with the articles, a record for each model
    const cat = mpCatalog();
    const tg = { items: cat.flatMap(g => g.items).filter(i => i.mfr === 'TECE') };
    ok(tg.items.length >= 4, 'TECE manufacturer label');
    ok(tg.items.some(i => i.kind === 'cab') && tg.items.some(i => i.kind === 'grp') && tg.items.some(i => i.kind === 'tspl') && tg.items.some(i => i.kind === 'tend'), 'TECE kinds');
    ok(tg.items.every(i => !/\d{5,}/.test(i.label) && !/^\d/.test(i.label) && i.art && i.title.includes('арт. ' + i.art)), 'TECE labels have no article, titles and the art field have it');
    ok(cat.map(g => g.cat).every(c => /^[А-Я]/.test(c)) && !cat.some(g => g.cat === 'TECE'), 'the catalogue is by categories, the manufacturer is not a category');
    // the cabinet is a part with its own size
    const cab = c().parts.find(p => p.k === 'cab');
    ok(cab && mpCabBox(cab), 'cabinet part');
    // insert to a free port: the new part meets the port and is linked
    const free = mfePortsFree(c());
    function mfePortsFree(cc) {
      const out = [];
      for (const pt of cc.parts)
        for (const q of mpPorts(pt)) if (!q.closed && !mpLinkOf(cc, { part: pt.id, port: q.id })) out.push({ part: pt.id, port: q.id, q });
      return out;
    }
    ok(free.length > 0, 'free ports exist');
    const tgt = free.find(f => mpPart(c(), f.part).k !== 'oend' && f.q.thr) || free[0];
    const n0 = c().parts.length,
      l0 = c().links.length,
      depth = (S.undo || []).length;
    let np = null;
    mpDo(e, cc => {
      np = mpInsertAt(cc, 'ball', { part: tgt.part, port: tgt.port }, 0, {});
    });
    ok(np && c().parts.length === n0 + 1 && c().links.length === l0 + 1, 'insert at port');
    const lk = mpLinkOf(c(), { part: np.id, port: mpPorts(np).find(q => mpLinkOf(c(), { part: np.id, port: q.id })).id });
    ok(Math.hypot(...mpPortPos(c(), lk.a).map((v, i) => v - mpPortPos(c(), lk.b)[i])) < 0.6, 'inserted part meets the port');
    if (S.undo) ok(S.undo.length === depth + 1, 'insert is one undo step');
    // move: base point → number (a vector d)
    const before = mpPart(c(), np.id).p.slice();
    mpDo(e, cc => mpMove(cc, [np.id], [0, 0, -80]));
    const after = mpPart(c(), np.id).p;
    ok(Math.abs(after[2] - (before[2] - 80)) < 0.01 && Math.abs(after[0] - before[0]) < 0.01, 'move by number');
    ok(!mpLinkOf(c(), { part: np.id, port: mpPorts(np).find(q => mpLinkOf(c(), { part: np.id, port: q.id })) ? mpPorts(np).find(q => mpLinkOf(c(), { part: np.id, port: q.id })).id : 'a' }), 'moved part is torn from its port');
    // connect port to port: the part A moves and turns onto B
    mpDo(e, cc => {
      const r = mpConnect(cc, { part: np.id, port: 'a' }, { part: tgt.part, port: tgt.port });
      ok(r.ok, 'connect ok ' + (r.msgs || []).join());
    });
    const A = mpPortPos(c(), { part: np.id, port: 'a' }),
      B = mpPortPos(c(), { part: tgt.part, port: tgt.port });
    ok(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) < 0.6, 'connected ports meet');
    ok(mpLinkOf(c(), { part: np.id, port: 'a' }), 'link recorded');
    // disconnect: the part stays where it is
    const pos = mpPart(c(), np.id).p.slice();
    mpDo(e, cc => mpDisconnect(cc, { part: np.id, port: 'a' }));
    ok(!mpLinkOf(c(), { part: np.id, port: 'a' }) && mpPart(c(), np.id).p.join() === pos.join(), 'disconnect keeps place');
    // delete without collapse: the neighbours stay in place
    mpDo(e, cc => mpConnect(cc, { part: np.id, port: 'a' }, { part: tgt.part, port: tgt.port }));
    const others = c().parts.filter(p => p.id !== np.id).map(p => p.id + p.p.join());
    mpDo(e, cc => mpDelete(cc, [np.id]));
    ok(!mpPart(c(), np.id) && c().parts.map(p => p.id + p.p.join()).join() === others.join(), 'delete: neighbours stay');
    ok(c().links.every(l => mpPart(c(), l.a.part) && mpPart(c(), l.b.part)), 'delete: no dangling links');
    // external ports after the edits: the node outputs still read (spec, ports, checks)
    ok(mfItems(e).length > 3 && portsOf(e).length > 0, 'spec / ports after edits');
    ok(Array.isArray(mpChecks(e)), 'checks');
    // a free open end is an external port, and a closed one is not
    const nExt = portsOf(e).length;
    mpDo(e, cc => {
      cc.parts.push(mpNew('ball', { p: [0, 40, 400], sys: 'hvs' }));
    });
    ok(portsOf(e).length > nExt, 'free port of a new part is external');
    // copy keeps the links between the copies
    const g = mpGroup(c(), c().parts.find(p => p.k === 'bar').id);
    ok(g.length > 1, 'group');
    // undo returns the node
    const nn = c().parts.length;
    undo();
    ok(byId(e.id).cfg.parts.length === nn - 1, 'undo');
    redo();
    ok(byId(e.id).cfg.parts.length === nn, 'redo');
    // a template over the node replaces the parts (the height is kept)
    const z = byId(e.id).cfg.z;
    mpDo(byId(e.id), () => {
      mpApplyTemplate(byId(e.id), 'water', 'plumber', Object.keys(MFP.water)[0], false);
    });
    ok(byId(e.id).cfg.v === 2 && byId(e.id).cfg.type === 'water' && byId(e.id).cfg.z === z, 'template over node');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 0);
