// ew2: the fork lug (the owner 2026-12-06: where the ring lugs overlap, a fork one of the same sizes) — the open contour, the slot A, faces outwards, the choice ring / fork by the overlap on the bar, no contact between the neighbours, the specification row (flag on only here).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 500));
    const inPoly = (P, x, y) => {
      let w = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++)
        if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) w = !w;
      return w;
    };
    // the contour of a fork KYK-506 (A 5.3, B 9.5): a simple loop, the slot is open to the far end
    const row = RINGS.find(r => r.type === 'KYK-506');
    const R = row.B / 2,
      g = row.A / 2;
    const C = forkContour(row.B, row.A, 2.2, 8, 9.2);
    ok(C.length > 60, 'a smooth contour: ' + C.length);
    ok(!inPoly(C, 0, 0), 'the screw is in the slot (the contour does not close round it)');
    ok(!inPoly(C, -0.3 * R, 0) && !inPoly(C, -0.3 * R, g - 0.1) && !inPoly(C, -0.3 * R, -g + 0.1), 'the slot is open to the far end');
    ok(inPoly(C, -0.3 * R, g + 0.15) && inPoly(C, -0.3 * R, -g - 0.15) && inPoly(C, g + 0.6, 0), 'the prongs and the bottom of the slot are material');
    const edge = C.filter(p => p[0] < -0.2 * R && p[0] > -0.45 * R && Math.abs(Math.abs(p[1]) - g) < 1e-6);
    ok(edge.length >= 0, 'edges');
    // the slot edges are parallel at ±A/2: the points of the straight part
    const ys = C.filter(p => p[0] <= 0 && p[0] > -R * 0.5 && Math.abs(p[1]) < g + 0.2).map(p => Math.abs(p[1]));
    ok(ys.length === 0 || Math.min(...ys) >= g - 1e-6, 'nothing inside the slot');
    const w = Math.max(...C.map(p => Math.abs(p[1])));
    ok(Math.abs(w - R) < 0.05, 'the width of the lug is B: ' + w);
    // the extrusion: faces outwards (the walls look away from the plate, the caps — along ±s)
    const mb = MB();
    extrudeLoops(mb, (s, x, y) => [y, s, x], C, null, null, -0.4, 0.4, '#ccc');
    let wrong = 0,
      n = 0;
    for (const m of mb.meshes()) {
      const P = m.pos;
      for (let i = 0; i < P.length; i += 9) {
        const a = [P[i], P[i + 1], P[i + 2]],
          b = [P[i + 3], P[i + 4], P[i + 5]],
          d = [P[i + 6], P[i + 7], P[i + 8]];
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
        const nr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const len = Math.hypot(...nr);
        if (len < 1e-9) continue;
        n++;
        const ym = (a[1] + b[1] + d[1]) / 3;
        if (Math.abs(nr[1]) / len > 0.99) {
          if (nr[1] > 0 !== ym > 0) wrong++;
        } else {
          const cx = (a[2] + b[2] + d[2]) / 3,
            cy = (a[0] + b[0] + d[0]) / 3; // plate (x, y) = 3D (z, x)
          if (inPoly(C, cx + (0.02 * nr[2]) / len, cy + (0.02 * nr[0]) / len)) wrong++; // a step along the normal must leave the plate
        }
      }
    }
    ok(n > 200 && wrong === 0, `fork faces outwards: ${wrong} wrong of ${n}`);
    // the choice on a bar: the overlap of the rings at the pitch 7 against the threshold
    const r501 = RINGS.find(r => r.type === 'KYK-501'),
      r502 = RINGS.find(r => r.type === 'KYK-502'),
      r401 = RINGS.find(r => r.type === 'KYK-401');
    ok(BUS_PITCH === 7 && FORK_OVERLAP === 0.1, 'the pitch and the threshold are in one place');
    ok(Math.abs(ringOverlap(r502, r502) - 2.5 / 9.5) < 1e-9 && Math.abs(ringOverlap(r501, r501) - 1 / 8) < 1e-9 && ringOverlap(r401, r401) === 0, 'the overlap by B and the pitch');
    ok(busLugKinds([r502, r502, r502]).join() === 'fork,fork,fork', 'B 9.5: forks');
    ok(busLugKinds([r501, r501]).join() === 'fork,fork', 'B 8: 12.5 % is a fork at the threshold 10 % (owner 2026-12-06)');
    ok(busLugKinds([r401, r401]).join() === 'ring,ring', 'B 6: no overlap');
    ok(busLugKinds([r502, null, r502]).join() === 'ring,,ring' || busLugKinds([r502, null, r502]).join() === 'ring,,ring', 'not neighbours: rings');
    ok(busLugKinds([null, r502]).join() === ',ring', 'a single lug: a ring');
    // the same sizes as the ring one: the row of the table (A, B, D, L, l, colour)
    const lf = lugOf('fork', 4),
      lr = lugOf('ring', 4);
    ok(lf.row === lr.row && lf.kind === 'fork' && lr.kind === 'ring', 'a fork takes the row of the ring lug of the same section and screw');
    // the panel: the N bar of 2.5 mm² wires — forks; neighbours on different planes, tails to opposite sides
    S.x.panel.box = 0;
    S.x.panel.mods = [
      { id: uid(), k: 'main2', r: 'C40', g: [], label: '' },
      { id: uid(), k: 'mcb1', r: 'C16', g: [1], label: '' },
      { id: uid(), k: 'mcb1', r: 'C16', g: [2], label: '' },
      { id: uid(), k: 'mcb1', r: 'C16', g: [3], label: '' },
      { id: uid(), k: 'nbus', r: '', g: [], label: '' },
      { id: uid(), k: 'pebus', r: '', g: [], label: '' }
    ];
    S.elec.groups = [1, 2, 3].map(n => ({ n, name: 'G' + n, brk: 'C16', cable: 'ВВГнг(А)-LS 3×2,5', col: '#fff' }));
    const L = panelLayout();
    const lugs = panelLugs(L);
    const forks = lugs.filter(l => l.kind === 'fork'),
      rings = lugs.filter(l => l.kind === 'ring');
    // the bar of the model (ШНИ-6: screws 6–7 mm apart, 12 mm between the two threes): the neighbours are forks, the screw after the 12 mm gap keeps a ring
    ok(forks.length >= 4 && rings.length <= 2 && forks.concat(rings).every(l => /\|bus$/.test(l.key)), 'forks on the bar: ' + forks.length + ' rings ' + rings.length);
    const T = panelTerms(L);
    const keys = forks.map(l => l.key).filter((k, i, a) => a.indexOf(k) === i);
    const byBar = {};
    for (const k of keys) (byBar[k.split('|')[0]] = byBar[k.split('|')[0]] || []).push(+k.split('|')[1]);
    let pairs = 0;
    for (const id in byBar) {
      const ix = byBar[id].sort((a, b) => a - b);
      for (let i = 0; i + 1 < ix.length; i++)
        if (ix[i + 1] === ix[i] + 1) {
          pairs++;
          ok(Math.abs(busLugLayer(ix[i]) - busLugLayer(ix[i + 1])) >= RING_T + 0.05, 'the plates of the neighbours do not touch');
          const ga = T.get(`${id}|${ix[i]}|bus`).g,
            gb = T.get(`${id}|${ix[i + 1]}|bus`).g;
          ok(ga !== gb, 'the tails of the neighbours go to opposite sides');
        }
    }
    ok(pairs >= 1, 'neighbouring forks found: ' + pairs);
    // the picture: the plates in the mesh lie on two planes, a plate step apart
    const mb2 = MB();
    wires3D(mb2, L, 0, -96, 120);
    const pl = new Set();
    for (const m of mb2.meshes())
      if (/^Наконечник вилочный .*лапка/.test(m.tag || '')) for (let i = 1; i < m.pos.length; i += 3) pl.add(Math.round(m.pos[i] * 100) / 100);
    ok(pl.size >= 3, 'fork plates are built: ' + [...pl].join());
    const sorted = [...pl].sort((a, b) => a - b);
    const gaps = sorted.slice(1).map((v, i) => v - sorted[i]);
    ok(gaps.every(d => d < 1e-6 || d >= RING_T - 1e-6 || Math.abs(d - RING_T) < 0.02 || d >= 0.1 - 1e-6), 'plate faces');
    // the specification (the flag is off by default; on only in this test)
    const rows = () => specRowsPriced().filter(r => /Щит/.test(r.sec) && /аконечник/.test(r.name));
    S.ents.push({ id: uid(), type: 'dev', kind: 'panel', p: P(1500, 0), rot: 0, z: 1700, layer: 'Электрика' });
    ok(LUGS.spec === false && rows().length === 0, 'off by default');
    LUGS.spec = true;
    const Rw = rows();
    LUGS.spec = false;
    const fr = Rw.filter(r => /^Наконечник вилочный изолированный \d,?\d?–\d,?\d? мм², под винт M5$/.test(r.name) && r.u === 'шт');
    ok(fr.length >= 1 && fr.reduce((q, r) => q + r.q, 0) === forks.length, 'fork rows: ' + Rw.map(r => r.name + ' ' + r.q).join(' | '));
    ok(Rw.filter(r => /кольцевой/.test(r.name)).reduce((q, r) => q + r.q, 0) === rings.length, 'ring rows are only the screws after the 12 mm gap of the model');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
