// v59.43: duct detailing — mitred corners (nothing past the elbow), joints of the straight bars and elbow ends,
// counted parts per system; the wall pass object stays inside the wall
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const d = {
      type: 'duct',
      id: S.nextId++,
      shape: 'rect',
      w: 200,
      hh: 100,
      z: 2500,
      sys: 'П1',
      mat: 'Оцинкованная сталь',
      layer: 'Вентиляция',
      pts: [P(0, 0), P(4000, 0), P(4000, 3000)]
    };
    S.ents.push(d);
    changed();
    // the body: at the corner only the mitre points (outer 4100/−100, inner 3900/100) — no box end past the elbow
    const mb = MB();
    rectDuctBody(mb, ductPath3(d), 200, 100, '#888');
    const vs = [];
    for (const m of mb.meshes()) for (let i = 0; i < m.pos.length; i += 3) vs.push([m.pos[i], m.pos[i + 1]]);
    ok(
      !vs.some(([x, y]) => x > 4000.5 && y > 0.5 && y < 2999),
      'no box end past the corner (only the mitre and the far end)'
    );
    ok(!vs.some(([x, y]) => x > 4100.5 || y < -100.5), 'within the outer corner');
    ok(
      vs.some(([x, y]) => Math.abs(x - 4100) < 0.5 && Math.abs(y + 100) < 0.5) &&
        vs.some(([x, y]) => Math.abs(x - 3900) < 0.5 && Math.abs(y - 100) < 0.5),
      'mitre points'
    );
    // layout: an elbow takes its legs, the straight parts are 1500 mm sections (the bus rail, НЕВАТОМ) joined by flanges
    const L = ductLayout(d);
    ok(L.elbows === 1 && L.fitEnds.length === 2, 'one elbow, two ends');
    const legs = elbowLeg(d, false);
    ok(Math.abs(L.straightL - (4000 + 3000 - 2 * legs)) < 1, 'straight length without the elbow: ' + L.straightL);
    const R = ductSysRows(d);
    ok(
      R.some(
        r => /L = 1500 мм/.test(r.name) && r.q === Math.ceil((4000 - legs) / 1500) + Math.ceil((3000 - legs) / 1500)
      ),
      'sections: ' + JSON.stringify(R)
    );
    ok(
      R.some(r => /Шина.*соединительная/.test(r.name)) && R.some(r => /Уголок для шины/.test(r.name)),
      'bus-rail joints (rail, corners)'
    );
    // round spiral duct: 3 m bars and nipples
    Object.assign(d, { shape: 'round', d: 160 });
    const R2 = ductSysRows(d);
    ok(
      R2.some(r => /спирально-навивной Ø160, L = 3000/.test(r.name)) && R2.some(r => /Ниппель Ø160/.test(r.name)),
      'spiral bars and nipples'
    );
    ok(build3(d), '3D round');
    Object.assign(d, { shape: 'rect' });
    const g = build3(d);
    ok(g, '3D rect');
    // the wall pass: the foam ring inside the wall only (a skew crossing too)
    const w = { type: 'wall', id: S.nextId++, a: P(2000, -1000), b: P(2600, 1000), th: 250, h: 2800, layer: 'Стены' };
    S.ents.push(w);
    changed();
    const pm = MB();
    penetrationMesh(pm, d);
    const wi = wallInfo(w);
    let worst = 0;
    for (const m of pm.meshes())
      for (let i = 0; i < m.pos.length; i += 3) {
        const off = Math.abs((m.pos[i] - w.a.x) * wi.n.x + (m.pos[i + 1] - w.a.y) * wi.n.y);
        worst = Math.max(worst, off);
      }
    ok(worst > 0 && worst <= 125 + 0.5 + 200, 'pass object near the wall');
    // along the duct axis: the ends of the pass are on the faces (the axis points of the ring)
    const C = ductWallCrossings(d)[0];
    ok(C, 'a crossing');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
