// v59.54: furniture generator — a hanging shelf (hidden mounting) and furniture built into a niche (e.g. a cabinet
// above an installation); a button of a wall niche makes the furniture in its size; lighting under them
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const wt = S.wtypes[0].id;
    const w = { type: 'wall', id: S.nextId++, a: P(0, 0), b: P(3000, 0), th: 150, h: 2700, z: 0, wt, layer: 'Стены' };
    S.ents.push(w);
    changed();
    // a hanging shelf 800 along the wall
    const sh = cwCreate([{ a: P(500, 75), b: P(1300, 75), n: P(0, 1) }], 'shelf');
    const G = cwGeom(sh);
    ok(sh.cfg.product === 'shelf' && sh.cfg.base === 'hang' && G.zb === 1300 && G.zt === 1600 && sh.cfg.open === 'none', 'shelf: ' + G.zb + '…' + G.zt);
    const hw = cwHardware(sh).map(x => x.n || x.name || x[0]).join(' | ');
    ok(/Крепёж полки скрытый/.test(hw) && !/Навес/.test(hw), 'hidden mounting, no hangers: ' + hw);
    ok(/Навесная полка/.test(XT.casework.group(sh)), 'name');
    // a shallow cabinet above an installation
    const nc = cwCreate([{ a: P(1600, 75), b: P(2200, 75), n: P(0, 1) }], 'nichecab');
    nc.cfg.D = 180;
    ok(cwGeom(nc).Dc < 250 && cwGeom(nc).zb === 1150, 'shallow niche cabinet: Dc ' + cwGeom(nc).Dc);
    // a niche in the wall → furniture in its size
    const n = { type: 'wniche', id: S.nextId++, host: w.id, side: 1, t: 2600, w: 600, h: 800, z: 1100, d: 120, layer: 'Стены' };
    S.ents.push(n);
    changed();
    const f = wnFurniture(n);
    const GF = cwGeom(f);
    ok(f && f.niche === n.id && f.cfg.D === 120 && GF.zb === 1100 && GF.zt === 1900, 'furniture in the niche: D ' + f.cfg.D + ' z ' + GF.zb + '…' + GF.zt);
    ok(Math.abs(dist(f.runs[0].a, f.runs[0].b) - 600) < 1, 'width of the niche');
    // lighting under the shelf
    const C = mkLedLine();
    C.onPoint(P(900, 300));
    const L = S.ents.find(x => x.type === 'ledline' && x.src === sh.id);
    ok(L && Math.abs(ledLen(L) - (800 - 2 * 16 - 20)) < 40, 'LED under the shelf: ' + (L && ledLen(L)));
    ok(Math.abs(ledSegs(L)[0][0][2] - 1297) < 1, 'under the bottom');
    ok(build3(sh) && build3(f), '3D');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
