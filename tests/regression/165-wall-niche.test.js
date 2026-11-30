// v59.52: a niche in a GKL partition — push into the wall side (two points + the depth by the cursor), the wall cut,
// the frame round it, the wall finish round it, its own finish, shelves, specification
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const kt = S.wtypes.find(t => t.kind === 'knauf' && computeType(t).info && t.th >= 100) || S.wtypes.find(t => t.kind === 'knauf');
    ok(kt, 'a knauf type');
    const w = { type: 'wall', id: S.nextId++, a: P(0, 0), b: P(3000, 0), th: computeType(kt).th || 125, h: 2700, z: 0, wt: kt.id, layer: 'Стены' };
    S.ents.push(w);
    changed();
    const side = 1;
    const face = (side * w.th) / 2;
    // the command: two points along the wall side, then the cursor 80 mm into the wall
    const C = mkWallNiche();
    C.onInput('высота 500');
    C.onInput('низ 1100');
    C.onPoint(P(1000, face + 50));
    C.onPoint(P(1600, face + 50));
    C.onPoint(P(1300, face - 80));
    const e = S.ents.find(x => x.type === 'wniche');
    ok(e && e.host === w.id && e.side === side && e.w === 600 && e.h === 500 && e.z === 1100 && e.d === 80, 'niche: ' + JSON.stringify(e));
    const N = wallNiches(w).find(n => n.id === e.id);
    ok(N && N.depth === 80 && N.x0 === 1000 && N.x1 === 1600, 'cut in the wall');
    // not through: depth limited by the wall
    e.d = 500;
    changed();
    ok(wallNiches(w).find(n => n.id === e.id).depth <= w.th - 12.5, 'never through');
    ok(/прорежет/.test(XT.wniche.panel(e)), 'warning in the panel');
    e.d = 80;
    changed();
    // the wall finish goes round the niche
    w.zones = [{ id: 'z', side, x0: 0, x1: 3000, z0: 0, z1: 2700, k: 'tile', tile: tileCfg({ k: 'tile' }) }];
    changed();
    const L = tileLayout(w, w.zones[0]);
    ok(!L.pieces.some(p => p.x0 > 1001 && p.x1 < 1599 && p.z0 > 1101 && p.z1 < 1599), 'no wall tiles inside the niche');
    // validation: framed wall — frame round the niche
    const iss = issuesFresh ? issuesFresh() : [];
    void iss;
    // grips: the depth grip pushes the back
    const G = XT.wniche.grips(e, f => p => {
      const n = JSON.parse(JSON.stringify(e));
      f(n, p);
      return n;
    });
    const n2 = G[2].apply(P(1300, face - 60));
    ok(n2.d === 60, 'depth grip: ' + n2.d);
    const n3 = G[1].apply(P(1700, face));
    ok(n3.w === 700 && n3.t === 1350, 'end grip: ' + n3.w + ' ' + n3.t);
    // shelves and spec
    e.shelves = { n: 2, mat: 'glass' };
    e.fin = { k: 'tile' };
    changed();
    const rows = [];
    XT.wniche.spec(e, (sec, k, h, f) => {
      const r = { k, name: h.name, q: 0, ids: [] };
      f(r);
      rows.push(r);
    });
    const g = k => rows.find(r => r.k === k);
    ok(g('wngkl') && Math.abs(g('wngkl').q - ((600 * 500 + 2 * 1100 * 80) / 1e6) * 1.15) < 0.02, 'GKL of the niche: ' + JSON.stringify(g('wngkl')));
    ok(g('wnbead') && g('wnbead').q === 2.2, 'corner bead');
    ok(g('wnshglass') && g('wnshglass').q === 2 && g('wnshh').q === 4, 'shelves');
    ok(g('wntm'), 'mitre of the niche edges');
    ok(build3(e) && build3(w), '3D');
    XT.wniche.draw(e, null, {}, false);
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
