// v59.34: own furniture from sheets (parts, doors, drawers, mirrors, hardware), presets, a hidden furniture door
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    const mk = (pre, extra) => {
      const c = { ...cbDefaults('sheet'), ...(extra || {}) };
      c.parts = sheetPreset(pre, c);
      const e = { type: 'cab', p: P(2000, 2000), rot: 0, z: 0, cfg: c, id: S.nextId++, layer: 'Мебель' };
      S.ents.push(e);
      return e;
    };
    // TV stand: carcass, partition, niche shelf, two drawers with fronts
    const tv = mk('tv');
    const R = cabParts(tv.cfg),
      H = cabHardware(tv.cfg, R);
    ok(R.own && R.fronts.filter(f => f.kind === 'drawer').length === 2, 'two drawer fronts');
    ok(R.parts.filter(p => /^Ящик: /.test(p.name)).length === 10, 'drawer boxes in the cutting list as panels');
    ok(
      H.some(h => /TANDEM/.test(h[0]) && h[1] === 2),
      'runners per drawer: ' + H.map(h => h[0] + ' ' + h[1]).join(' | ')
    );
    ok(
      H.some(h => /Конфирмат 7×50/.test(h[0])),
      'confirmats for the panel joints'
    );
    ok(build3(tv), '3D of the own item');
    // wall frame with a mirror door and no back: the hinges for a heavy thick door, mirror fixing, no back
    const mi = mk('mirror', { w: 600, h: 800, d: 140 });
    mi.cfg.hinge = 'thick';
    const Rm = cabParts(mi.cfg),
      Hm = cabHardware(mi.cfg, Rm);
    ok(!mi.cfg.parts.some(p => p.k === 'back'), 'open back: the wall behind stays reachable');
    ok(
      Hm.some(h => /толстых дверей/.test(h[0])) && Hm.some(h => /зеркал/.test(h[0])),
      'thick-door hinges and mirror fixing'
    );
    // own hardware rows
    mi.cfg.hwx = [{ n: 'Подсветка LED по периметру', q: 2, u: 'м' }];
    ok(
      cabHardware(mi.cfg, cabParts(mi.cfg)).some(h => /LED/.test(h[0]) && h[1] === 2),
      'own hardware added'
    );
    // the parts editor knows doors (with opening), drawer boxes, mirrors, MDF and plywood
    ok(
      PART_K.door && PART_K.dfront && PART_K.drawer && PART_K.mirror && PART_MAT.mdf && PART_MAT.ply,
      'part kinds and materials'
    );
    // a hidden door in the opening of the sample house
    const op = S.ents.find(e => e.type === 'opening');
    op.shape = 'rect';
    op.r = 0;
    op.w = Math.min(op.w, 900);
    const r = hiddenDoorFor(op, 1);
    ok(r.e, 'hidden door made: ' + (r.err || ''));
    const c = r.e.cfg;
    const leaf = c.parts.find(p => p.k === 'door'),
      jamb = c.parts.find(p => /левый/.test(p.n));
    ok(Math.abs(leaf.y + leaf.d - c.d) < 0.5, 'the leaf is flush with the finished face');
    ok(jamb.mat === 'mdf' && jamb.d === c.d, 'furniture jambs through the whole depth (hinges go into them)');
    ok(
      cabHardware(c, cabParts(c)).some(h => /толстых дверей/.test(h[0])),
      'hinges for thick doors'
    );
    const big = { ...op, w: 1200 };
    ok(hiddenDoorFor(big, 1).err, 'too wide: refused with a reason');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
