// «Перенести» for a wall device: near a wall (300 mm) it takes that wall (host, rotation), far from walls it stays
// where it was put and is reported «не на стене (N мм от поверхности)»
setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    S.ceil = 2700;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const wt = S.wtypes[0].id;
    const w1 = addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    const w2 = addEnt({ type: 'wall', a: P(0, 4000), b: P(6000, 4000), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    const so = addEnt({ type: 'dev', kind: 'sock1', p: P(1000, 100), rot: Math.PI, z: 300, group: 2, layer: 'Электрика' });
    changed();
    const move = (dx, dy) => {
      S.sel = new Set([so.id]);
      pushUndo();
      transformSel(q => add(q, P(dx, dy)), 0, false);
      changed();
    };
    const wall = id => S.ents.find(e => e.id === id);
    ok(so.host === w1.id, 'placed on the first wall');
    const issues = () => validate().filter(i => /не на стене/.test(i.msg));
    ok(issues().length === 0, 'no issue on the wall');
    // 1) along the wall: stays on it
    move(1500, 0);
    ok(so.host === w1.id && Math.abs(so.p.y - 100) < 0.5 && Math.abs(so.p.x - 2500) < 0.5, 'slides along the wall');
    // 2) to the other wall, 200 mm from its surface (within 300): takes it, faces the room, the old host is gone
    move(0, 3600 - 100 + 100);
    ok(so.host === w2.id, 'takes the wall within 300 mm: host ' + so.host);
    ok(Math.abs(so.p.y - 3900) < 0.5, 'on the surface: y ' + so.p.y);
    ok(issues().length === 0, 'no issue on the second wall');
    // 3) into the middle of the room: stays there, no host, the issue names the distance
    move(0, -1900);
    ok(so.host == null, 'no host in the middle of the room: ' + so.host);
    ok(Math.abs(so.p.y - 2000) < 0.5, 'stays where it was put: ' + so.p.y);
    const is = issues();
    ok(is.length === 1 && /1\d\d\d мм от поверхности/.test(is[0].msg), 'the issue tells the distance: ' + (is[0] && is[0].msg));
    // 4) back to a wall at 400 mm: too far for a move (300) — stays
    move(0, 1500);
    ok(so.host == null, 'a move to 400 mm from the surface stays free');
    // 5) 250 mm from the surface: takes the wall again
    move(0, 150);
    ok(so.host === w2.id && Math.abs(so.p.y - 3900) < 0.5, 'takes the wall again');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
