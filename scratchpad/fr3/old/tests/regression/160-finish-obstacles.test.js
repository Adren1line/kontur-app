// v59.47: a wall finish stops where another wall abuts or crosses the face and behind a built-in bath (up to its
// rim); the floor covering under a built-in bath — a setting
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const wt = S.wtypes[0].id;
    const W = (a, b, th) => {
      const w = { type: 'wall', id: S.nextId++, a, b, th, h: 2700, z: 0, wt, layer: 'Стены' };
      S.ents.push(w);
      return w;
    };
    const back = W(P(0, 0), P(4000, 0), 200);
    W(P(0, 0), P(0, 2500), 200);
    const part = W(P(1850, 100), P(1850, 1600), 100);
    changed();
    // side of the back wall facing the room
    const side = wallSideAt(P(1000, 300)).side;
    let ob = sideObstacles(back, side);
    const pw = ob.find(r => r.e === part);
    ok(pw && Math.abs(pw.x0 - 1800) < 3 && Math.abs(pw.x1 - 1900) < 3 && pw.z1 > 2690, 'partition cuts the face: ' + JSON.stringify(pw && [pw.x0, pw.x1]));
    ok(ob.some(r => r.by === 'wall' && r.x0 < 1 && r.x1 > 95), 'inner corner at the start');
    ok(!sideObstacles(back, -side).some(r => r.e === part), 'the other side is free');
    // a tiled zone on the whole side: no tiles behind the partition
    back.zones = [{ id: 'z1', side, x0: 0, x1: 4000, z0: 0, z1: 2700, k: 'tile', tile: tileCfg({ k: 'tile' }), col: '#eee' }];
    changed();
    const A0 = zoneRects(back, back.zones[0]).reduce((a, r) => a + (r.x1 - r.x0) * (r.z1 - r.z0), 0) / 1e6;
    ok(Math.abs(A0 - ((4000 - 100 - 100) * 2700) / 1e6) < 0.05, 'zone area without the covered parts: ' + A0);
    const L1 = tileLayout(back, back.zones[0]);
    ok(!L1.pieces.some(p => p.x1 > 1801 && p.x0 < 1899), 'no tile pieces behind the partition');
    // a built-in bath in the niche against the back wall: no tiles below its rim
    const pl = placeOnWall(P(925, 380), 'wall');
    const bath = { type: 'fix', kind: 'bath', id: S.nextId++, p: pl.p, rot: pl.rot, host: pl.host, z: 0, cfg: Object.assign(FIXK.bath.cfg(), { w: 1700 }), layer: 'Сантехника' };
    S.ents.push(bath);
    changed();
    ob = sideObstacles(back, side);
    const bb = ob.find(r => r.by === 'bath');
    ok(bb && Math.abs(bb.z1 - 600) < 1 && bb.x1 - bb.x0 > 1600, 'bath covers the wall up to the rim: ' + JSON.stringify(bb && [bb.x0, bb.x1, bb.z1]));
    const L2 = tileLayout(back, back.zones[0]);
    ok(!L2.pieces.some(p => p.x0 > bb.x0 + 5 && p.x1 < bb.x1 - 5 && p.z0 < 590), 'no tiles below the rim behind the bath');
    ok(L2.pieces.some(p => p.x0 > bb.x0 && p.x1 < bb.x1 && p.z0 >= 600 && p.z0 < 604), 'tiles start on the rim');
    // the partition face at the bath end is covered too
    const ps = wallSideAt(P(1700, 600)).side;
    ok(sideObstacles(part, ps).some(r => r.by === 'bath'), 'bath end against the partition');
    // a freestanding bath does not cover the wall
    bath.cfg.type = 'free';
    changed();
    ok(!sideObstacles(back, side).some(r => r.by === 'bath'), 'freestanding bath: wall is free');
    bath.cfg.type = 'built';
    changed();
    // a whole-side paint on the other wall counts without the covered parts
    ok(sideObstArea(back, side) > 1.5, 'covered area: ' + sideObstArea(back, side));
    // floor covering under the bath: off by default, on with the setting
    const fz = { type: 'floorz', id: S.nextId++, pts: [P(100, 100), P(1800, 100), P(1800, 2000), P(100, 2000)], layer: 'Полы' };
    ok(coverCuttersIn(fz.pts).some(c => c.e === bath), 'bath cuts the covering');
    bath.cfg.floorUnder = true;
    changed();
    ok(!coverCuttersIn(fz.pts).some(c => c.e === bath), 'covering under the bath');
    ok(!cuttersIn(fz.pts, 'floor').some(c => c.e === bath), 'the floor itself is never cut');
    build3(back);
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
