// v59.33: casework products — chest of drawers, blind box, open rack, wall cabinet; full-height drawers, blind panels
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    const runs = [{ a: P(500, 300), b: P(2100, 300) }];
    const mk = pr => {
      const arr = [];
      const e = cwCreate(runs, pr, x => (arr.push(x), (x.id = S.nextId++), S.ents.push(x), x));
      const G = cwGeom(e),
        U = cwUnits(e, G),
        H = cwHardware(e, G, U);
      cwMeshes(e);
      cwChecks(e, G);
      return { e, G, U, H: [...(H.values ? H.values() : H)] };
    };
    // chest of drawers: only drawer fronts, no doors, drawers share the height
    const t = mk('tumba');
    ok(t.G.fronts.length > 0 && t.G.fronts.every(f => f.kind === 'drawer'), 'tumba: drawers only');
    const sec0 = t.G.fronts.filter(f => f.sec === t.G.secs[0]);
    ok(sec0.length === 3 && Math.abs(sec0[2].z1 - (t.G.zt - t.e.cfg.fgE)) < 2, 'three drawers up to the top');
    ok(t.e.cfg.base === 'legs' && Math.abs(t.G.zt - 800) < 2, 'on legs, 800 high');
    // blind box: fixed panels, no hinges, no handles, fastening angles
    const b = mk('box');
    ok(b.G.fronts.length && b.G.fronts.every(f => f.kind === 'fixed'), 'box: blind panels');
    const names = b.H.map(h => h.n).join(' | ');
    ok(!/[Пп]етл/.test(names) && /уголок/.test(names), 'no hinges, angles: ' + names);
    ok(
      b.U.some(u => u.parts.some(p => /Панель глухая/.test(p.name))),
      'blind panels in the cutting list'
    );
    // open rack: no fronts, no back, anchored to the wall
    const r = mk('rack');
    ok(!r.G.fronts.length && r.e.cfg.back === 'none', 'rack: open, no back');
    ok(
      r.H.some(h => /опрокидывания/.test(h.n)),
      'anchoring against tipping'
    );
    // wall cabinet: hung, hangers
    const w = mk('wallcab');
    ok(w.e.cfg.base === 'hang' && w.H.some(h => /Навес/.test(h.n)), 'wall cabinet on hangers');
    ok(
      Math.abs(w.G.zt - w.G.zb - 720) < 2 && w.G.fronts.some(f => f.kind === 'door'),
      'a 720 mm cabinet with doors: ' + Math.round(w.G.zb) + '…' + Math.round(w.G.zt)
    );
    // a section of a wardrobe switched to full-height drawers / a blind panel
    const wd = mk('wardrobe');
    wd.e.secs[0].xdrAll = true;
    wd.e.secs[0].xdr = 4;
    wd.e.secs[1].fixed = true;
    const G2 = cwGeom(wd.e);
    ok(
      G2.fronts.filter(f => f.sec === G2.secs[0]).every(f => f.kind === 'drawer') &&
        G2.fronts.filter(f => f.sec === G2.secs[0]).length === 4,
      'section: 4 drawers on the full height'
    );
    ok(
      G2.fronts.filter(f => f.sec === G2.secs[1]).every(f => f.kind === 'fixed'),
      'section: blind panel'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
