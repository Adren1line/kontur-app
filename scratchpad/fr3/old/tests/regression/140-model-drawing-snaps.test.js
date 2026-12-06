// v59.27: models on the plan as a drawing (visible edges from above) and 3D snaps to the corners and edges of models,
// air conditioners, radiators and other equipment
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    // a box with a small box on top: 4 + 4 lines, the bottom edges coincide with the top ones and are kept once
    const T = [];
    const tri = (a, b, c) => T.push(...a, ...b, ...c);
    const quad = (a, b, c, d) => (tri(a, b, c), tri(a, c, d));
    const box = (x0, y0, z0, x1, y1, z1, flip) => {
      const B = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
      for (const f of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])
        quad(...(flip ? f.slice().reverse() : f).map(i => B[i]));
    };
    box(0, 0, 0, 1000, 600, 400);
    box(200, 200, 400, 400, 300, 450, true); // opposite winding: still drawn
    box(600, 100, 0, 900, 200, 300); // inside the big box: hidden from above
    const L = topLines(new Float32Array(T));
    const has = (x1, y1, x2, y2) => {
      for (let i = 0; i < L.length; i += 4) {
        const a = [L[i], L[i + 1], L[i + 2], L[i + 3]].map(Math.round);
        if ((a[0] === x1 && a[1] === y1 && a[2] === x2 && a[3] === y2) || (a[0] === x2 && a[1] === y2 && a[2] === x1 && a[3] === y1)) return true;
      }
      return false;
    };
    ok(has(0, 0, 1000, 0) && has(1000, 0, 1000, 600) && has(0, 600, 0, 0), 'outline of the big box');
    ok(has(400, 200, 400, 300) && has(200, 300, 400, 300), 'the box on top (other winding)');
    for (let i = 0; i < L.length; i += 4) {
      const mx = (L[i] + L[i + 2]) / 2,
        my = (L[i + 1] + L[i + 3]) / 2;
      ok(!(mx > 610 && mx < 890 && my > 110 && my < 190), 'the hidden box is not drawn');
    }
    // a smooth (rounded) body: the outline comes from the side faces even without creases
    const R = [],
      N = 32;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * 2 * Math.PI,
        a1 = ((i + 1) / N) * 2 * Math.PI;
      const p = (a, z) => [300 * Math.cos(a), 300 * Math.sin(a), z];
      R.push(...p(a0, 0), ...p(a1, 0), ...p(a1, 500));
      R.push(...p(a0, 0), ...p(a1, 500), ...p(a0, 500));
    }
    ok(topLines(new Float32Array(R)).length / 4 >= N, 'an open tube: its rim from above');
    // the sample: catalogue models are drawn by their lines, every copy shares them
    sample('villa');
    changed();
    modelLinesSync(true);
    const sofa = S.ents.find(e => e.type === 'inst' && e.asset === 'b_sofa');
    const c = assetLines(ASSETS.get(sofa.asset));
    ok(c && c.seg.length / 4 > 20, 'the sofa: a drawing of ' + (c ? c.seg.length / 4 : 0) + ' lines');
    let drew = 0;
    const d0 = drawModelLines;
    drawModelLines = function () {
      drew++;
      return d0.apply(this, arguments);
    };
    wsView.all = true;
    render();
    ok(drew >= 10, 'models drawn as drawings on the plan: ' + drew);
    drawModelLines = d0;
    // 3D snaps: the corner of the air handling unit's body (no such point in its plan symbol)
    const hvu = S.ents.find(e => e.type === 'hvu');
    const HL = entLines(hvu);
    ok(HL && HL.length / 4 > 30, 'lines of the unit from its 3D');
    let cx = Infinity,
      cy = Infinity;
    for (let i = 0; i < HL.length; i += 2) if (HL[i] + HL[i + 1] < cx + cy) (cx = HL[i]), (cy = HL[i + 1]);
    view.k = 0.5;
    view.x = cx;
    view.y = cy;
    const sn = findSnapAt(P(cx + 6, cy + 4), null);
    ok(sn && sn.m3 && sn.k === 'end' && Math.hypot(sn.p.x - cx, sn.p.y - cy) < 15, '3D corner snap: ' + JSON.stringify(sn));
    // perpendicular from a point to an edge of the radiator, middle of an edge
    const rad = S.ents.find(e => e.type === 'rad');
    const RL = entLines(rad);
    ok(RL && RL.length, 'radiator lines');
    let bi = 0;
    for (let i = 0; i < RL.length; i += 4)
      if (Math.hypot(RL[i + 2] - RL[i], RL[i + 3] - RL[i + 1]) > Math.hypot(RL[bi + 2] - RL[bi], RL[bi + 3] - RL[bi + 1])) bi = i;
    const a = P(RL[bi], RL[bi + 1]),
      b = P(RL[bi + 2], RL[bi + 3]),
      m = P((a.x + b.x) / 2, (a.y + b.y) / 2);
    view.x = m.x;
    view.y = m.y;
    const sm = findSnapAt(P(m.x + 3, m.y + 3), null, 'mid');
    ok(sm && sm.k === 'mid' && Math.hypot(sm.p.x - m.x, sm.p.y - m.y) < 40, 'middle of a radiator edge');
    // switched off: no 3D points
    osTypes.m3 = false;
    const s2 = findSnapAt(P(cx + 6, cy + 4), null);
    ok(!s2 || !s2.m3, 'off: no 3D snaps');
    osTypes.m3 = true;
    // the lines follow the element's 3D (kept until it changes)
    const L1 = entLines(hvu);
    ok(entLines(hvu) === L1, 'kept');
    hvu.p = { ...hvu.p, x: hvu.p.x + 100 };
    const L2 = entLines(hvu);
    ok(L2 !== L1 && Math.abs(L2[0] - L1[0] - 100) < 1, 'moved: new lines');
    modelLinesSync(false);
    wsView.all = false;
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
