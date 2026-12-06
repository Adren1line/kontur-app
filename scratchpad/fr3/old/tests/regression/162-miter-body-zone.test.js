// v59.49: 45° mitre of tiles on the outer edges of bodies (bath niche / installation boxes), and on a wall zone drawn
// by points up to an outer corner (within 30 mm)
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    // a free box 600×400×1000 on the floor: top + 4 sides tiled
    const e = newSolid([P(0, 0), P(600, 0), P(600, 400), P(0, 400)], 0, 1000, 'gklvf', 'Короб');
    e.id = S.nextId++;
    S.ents.push(e);
    changed();
    const fs = solidFaces(e);
    for (const f of fs) if (!f.contact) e.fin[f.tag] = { k: 'tile', tw: 300, th: 600, j: 2, col: '#eee' };
    changed();
    let Q = solidCalc(e);
    ok(Math.abs(Q.miter - (4 * 1000 + 2 * (600 + 400))) < 5, 'mitre on the box edges: ' + Q.miter);
    // paint on the top: only the vertical corners
    const top = solidFaces(e).find(f => f.n[2] > 0.9);
    e.fin[top.tag] = { k: 'paint' };
    changed();
    Q = solidCalc(e);
    ok(Math.abs(Q.miter - 4000) < 5, 'only vertical corners: ' + Q.miter);
    // a niche cut into the front: its reveals are outer edges too
    const front = solidFaces(e).find(f => f.n[1] < -0.9);
    solidPushRect(e, front.tag, 300, 500, 200, 300, -100, 'cut');
    changed();
    for (const f of solidFaces(e)) if (!f.contact && !(f.n[2] > 0.9 && f.c[2] > 990)) e.fin[f.tag] = { k: 'tile', tw: 300, th: 600, j: 2 };
    changed();
    Q = solidCalc(e);
    ok(Q.miter > 4000 + 900, 'niche reveals: ' + Q.miter);
    const rows = [];
    XT.solid.spec(e, (sec, k, h, f) => {
      const r = { name: h.name, q: 0, ids: [] };
      f(r);
      rows.push(r);
    });
    ok(rows.some(r => /Запил плитки \/ камня под 45°/.test(r.name) && r.q > 4.9), 'spec row');
    // a wall zone drawn 20 mm short of a free wall end still gets the corner mitre
    S.ents.length = 0;
    const wt = S.wtypes[0].id;
    const w = { type: 'wall', id: S.nextId++, a: P(0, 0), b: P(1200, 0), th: 100, h: 2700, z: 0, wt, layer: 'Стены' };
    S.ents.push(w);
    w.zones = [{ id: 'z', side: 1, x0: 0, x1: 1180, z0: 0, z1: 2700, k: 'tile', tile: tileCfg({ k: 'tile' }) }];
    changed();
    const L = tileLayout(w, w.zones[0]);
    ok(L.mit.some(m => m.corner), 'corner mitre within 30 mm: ' + JSON.stringify(L.mit));
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
