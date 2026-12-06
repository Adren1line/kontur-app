setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('flat');
    sceneState.raw = true;
    const st = S.ents.find(e => e.type === 'stair');
    const ol = stairOutlineW(st);
    const x1 = Math.max(...ol.map(p => p.x)),
      y0 = Math.min(...ol.map(p => p.y)),
      y1 = Math.max(...ol.map(p => p.y));
    // the top of a wall: highest z per 10 mm along its length, and how often it changes direction (a saw)
    const top = w => {
      const by = new Map();
      for (const m of build3(w).raw || [])
        for (let i = 0; i < m.pos.length; i += 3) {
          if (m.pos[i + 2] < 300) continue;
          const k = Math.round(m.pos[i + 1] / 10) * 10;
          by.set(k, Math.max(by.get(k) || 0, m.pos[i + 2]));
        }
      const ys = [...by.keys()].sort((a, b) => a - b);
      let flips = 0;
      for (let i = 2; i < ys.length; i++)
        if ((by.get(ys[i - 1]) - by.get(ys[i - 2])) * (by.get(ys[i]) - by.get(ys[i - 1])) < -1) flips++;
      return { flips, zmin: Math.min(...by.values()), zmax: Math.max(...by.values()) };
    };
    const wall = (a, b, th) => {
      const w = addEnt({ type: 'wall', a, b, th, h: 2700, z: 0, wt: S.curWt, tall: true, layer: 'Стены' }); // `tall`: the slab of the level above (underside 2660) does not hold the top — here it is the stair that does
      documentState.docVer++;
      return w;
    };
    const drop = w => {
      S.ents.splice(S.ents.indexOf(w), 1);
      documentState.docVer++;
    };
    // beside the flight: touching it, a few millimetres into it, and well into it — full height, no saw
    for (const [d, th] of [
      [50, 100],
      [45, 100],
      [0, 100],
      [-40, 100],
      [-60, 200],
      [-90, 200]
    ]) {
      const w = wall(P(x1 + d, y0 - 1000), P(x1 + d, y1 + 1000), th);
      const t = top(w);
      ok(t.flips === 0 && t.zmin > 2699, `beside the flight (axis ${d}, th ${th}): ` + JSON.stringify(t));
      const deep = d + th / 2 < 0 ? 0 : th / 2 - d;
      const warn = stairChecks(st).some(([l, m]) => /заходит на марш/.test(m));
      ok(warn === deep > 5, `overlap warning for axis ${d}, th ${th}: ${warn}`);
      drop(w);
    }
    // a partition under the flight, along it: follows the underside, level across its thickness, no saw
    const xm = x1 - 400;
    let w = wall(P(xm, y0 - 500), P(xm, y1 + 500), 100);
    let t = top(w);
    ok(t.flips <= 2, 'under the flight: no saw ' + JSON.stringify(t));
    ok(t.zmin < 1500 && t.zmax > 2699, 'under the flight: follows the underside ' + JSON.stringify(t));
    ok(!stairChecks(st).some(([l, m]) => /заходит на марш/.test(m)), 'a wall under the flight is not reported');
    drop(w);
    // across the flight under it: its middle is cut down, its ends stay full height
    const ym = (y0 + y1) / 2;
    w = wall(P(x1 - 1300, ym), P(x1 + 300, ym), 100);
    const ms = build3(w).raw || [];
    let zIn = 0,
      zOut = 0;
    for (const m of ms)
      for (let i = 0; i < m.pos.length; i += 3) {
        const x = m.pos[i],
          z = m.pos[i + 2];
        if (x > x1 - 700 && x < x1 - 300) zIn = Math.max(zIn, z);
        if (x > x1 + 100) zOut = Math.max(zOut, z);
      }
    ok(zIn < 2600 && zOut > 2699, `across under the flight: inside ${Math.round(zIn)}, outside ${Math.round(zOut)}`);
    drop(w);
    sceneState.raw = false;
    console.log('ALL OK');
  } catch (err) {
    sceneState.raw = false;
    console.log('ERR', err.stack);
  }
}, 150);
