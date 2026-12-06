// v59.32: the wall finish follows curved walls and rounded corners (smooth or flat segments) and has a panel layout
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('villa');
    const w = S.ents.find(e => e.type === 'wall' && e.id === 1);
    w.rnd = [
      { out: 500, in: 400 },
      { out: 500, in: 400 }
    ];
    const Z = (side, k, x) =>
      Object.assign(
        {
          id: 'z' + side,
          side,
          k,
          x0: 0,
          x1: 1e6,
          z0: 0,
          z1: 2700,
          mount: 'surface',
          th: 16,
          col: '#a7764a',
          joint: 'none'
        },
        x || {}
      );
    w.zones = [Z(-1, 'veneer'), Z(1, 'hpl', { th: 10 })];
    changed();
    const wi = wallInfo(w);
    // outer side: the zone runs past both straight ends around half of each rounding
    const zo = w.zones[0],
      FP = zoneFollows(w, zo);
    ok(
      FP && FP.sa < FP.F.xa - 100 && FP.sb > FP.F.xb + 100,
      'outer veneer wraps the roundings: ' + Math.round(FP.sa) + '…' + Math.round(FP.sb)
    );
    // a point in the middle of the wrap lies on the rounding (radius from its centre)
    const F = FP.F;
    const p = F.at((FP.sa + F.xa) / 2, 0),
      q = F.at(FP.sa, 0);
    ok(dist(p, q) > 50, 'the wrap has length');
    // smooth: many strips on the curve; flat segments: one facet per segment width
    const mbS = MB(),
      mbF = MB();
    panelMesh(mbS, F, FP.sa, F.xa, 0, 1000, 0, 16, '#fff', false);
    const nS = mbS.meshes().reduce((a, m) => a + m.pos.length / 9, 0);
    panelMesh(mbF, F, FP.sa, F.xa, 0, 1000, 0, 16, '#fff', true);
    const nF = mbF.meshes().reduce((a, m) => a + m.pos.length / 9, 0);
    ok(nS > nF && nF === 12, 'smooth bends (' + nS + ' triangles), a segment is one flat box (' + nF + ')');
    // the inner side (HPL, flat segments): pieces split at the bend, facets no wider than the segment width
    const zi = w.zones[1],
      FI = zoneFollows(w, zi);
    ok(zoneBend(zi) === 'seg', 'HPL is flat segments by default');
    const pcs = zonePieces(w, zi, FI, true);
    const onArc = pcs.filter(r => r.x1 <= FI.F.xa + 0.5 || r.x0 >= FI.F.xb - 0.5);
    ok(
      onArc.length >= 2 && onArc.every(r => r.x1 - r.x0 <= zoneSegW(zi) + 0.5),
      'segments on the roundings: ' + onArc.length
    );
    ok(
      pcs.every(r => !(r.x0 < FI.F.xa - 0.5 && r.x1 > FI.F.xa + 0.5)),
      'no flat panel crosses a bend'
    );
    // panel layout: widths, joint, alignment
    zi.pw = 1000;
    zi.pg = 4;
    zi.palign = 'start';
    const G = panelGrid(zi, 0, 3500);
    ok(
      G.cols[0][0] === 0 && G.cols[0][1] === 1000 && Math.abs(G.cols[1][0] - 1004) < 1e-6,
      'from the start with a 4 mm joint'
    );
    zi.palign = 'center';
    const Gc = panelGrid(zi, 0, 3500);
    const first = Gc.cols[0],
      last = Gc.cols[Gc.cols.length - 1];
    ok(Math.abs(first[1] - first[0] - (last[1] - last[0])) < 1e-6, 'centred: equal cut panels at both ends');
    ok(
      zonesPanel(w).includes('Раскладка панелей') && zonesPanel(w).includes('сегментами'),
      'layout fields in the properties'
    );
    // the specification counts the panels
    const rows = [];
    zonesSpec(
      w,
      (g, k, d, f) => {
        const r = { q: 0, ids: [], ...d };
        f(r);
        rows.push(r);
      },
      'fins'
    );
    ok(
      rows.some(r => /панели 1000×на высоту, шов 4 мм/.test(r.name) && r.q > 5),
      'panel count in the specification'
    );
    // a curved wall: the finish follows its arc
    const c = JSON.parse(JSON.stringify(w));
    Object.assign(c, {
      id: S.nextId++,
      a: P(30000, 0),
      b: P(36000, 0),
      arc: 900,
      rnd: null,
      zones: [Z(1, 'veneer', { id: 'zc' })]
    });
    S.ents.push(c);
    changed();
    const FC = zoneFollows(c, c.zones[0]);
    ok(FC && FC.F.curved, 'curved wall: along the arc');
    const A = arcOf(c);
    const m = FC.F.at((FC.sa + FC.sb) / 2, 0);
    ok(
      Math.abs(dist(m, A.C) - (A.R + c.th / 2)) < 2 || Math.abs(dist(m, A.C) - (A.R - c.th / 2)) < 2,
      'on the arc face'
    );
    // 3D and plan build without errors
    const g = build3(c);
    ok(g, '3D of the curved wall with its finish');
    wsView.all = true;
    render();
    wsView.all = false;
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
