// em4 (owner: «поправить подвод проводов к гребенкам. Провода пересекаются, выглядит не аккуратно»): the layout of the wires of the panel. 32 panels — 12 / 24 / 36 / 48 modules, one and three
// phases, breakers and devices 1P+N (the blue comb), the feed by a wire and by a terminal: seen from the front (3D) nothing crosses at the combs, nothing touches (panelWireClash).
// With the duct what is left crosses at a right angle and not more than the limit of its kind of panel. The drawing of the front follows the same layout.
// Both ways of the panel are checked: with the cable duct between the rows and without it (the default, the owner: the white block between the rails is not in the real enclosures) — there the wires
// run behind the devices, only upright wires are seen in the gaps.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    documentState.docVer++;
    const make = (box, ph3, o) => {
      const P_ = S.x.panel;
      S.elec.groups = Array.from({ length: 40 }, (_, i) => ({
        n: i + 1,
        name: 'Г' + (i + 1),
        brk: 'C16',
        cable: 'ВВГнг(А)-LS 3×2,5'
      }));
      let n = 1,
        g = 1;
      const rows = box / 12,
        M = [];
      const add = (k, row, gr, wd) =>
        M.push({ id: 'm' + n++, k, r: '', g: gr ? [g++] : [], label: '', row, ...(wd ? { wd } : {}) });
      add(ph3 ? 'mcb4' : 'main2', 0);
      if (rows === 1) for (let i = 0; i < 2; i++) add(o.n ? 'rcbo' : 'mcb1', 0, true);
      else for (const k of [ph3 ? 'uzo4' : 'uzoF', 'relay']) add(k, 0);
      // the last row of a big panel keeps its place for the terminals N / PE
      for (let r = 1; r < (rows > 2 ? rows - 1 : rows); r++)
        for (let i = 0; i < (rows === 2 || (o.n && r % 2) ? 5 : 10); i++)
          if (!o.n) add('mcb1', r, true);
          else if (r % 2) add('rcbo', r, true);
          else add('mcb1n', r, true, 1);
      add('nbus');
      add('pebus');
      Object.assign(P_, {
        auto: false,
        box,
        mount: 'flush',
        cover: false,
        door: 'none',
        autoW: true,
        wires: [],
        comb: ph3 ? { 0: '3p', 1: '3p', 2: '3p', 3: '3p' } : {},
        feedIn: o.clamp ? 'clamp' : '',
        duct: o.duct,
        bars: o.bars || 'row',
        combN: undefined,
        mods: M
      });
    };
    /** Crossings of the wires on the drawing of the front (horizontal against vertical pieces). */
    const cross2 = L => {
      const F = pfPlan(L).wires.map(q => q.pts);
      const seg = F.map(p => p.slice(1).map((q, i) => [p[i], q]));
      const hor = s => Math.abs(s[0][1] - s[1][1]) < 0.01,
        inside = (v, a, b) => v > Math.min(a, b) + 0.01 && v < Math.max(a, b) - 0.01;
      let c = 0;
      for (let i = 0; i < F.length; i++)
        for (let j = i + 1; j < F.length; j++)
          for (const p of seg[i])
            for (const q of seg[j]) {
              if (hor(p) === hor(q)) continue;
              const [h, v] = hor(p) ? [p, q] : [q, p];
              if (inside(v[0][0], h[0][0], h[1][0]) && inside(h[0][1], v[0][1], v[1][1])) c++;
            }
      return c;
    };
    // the limits: [3D, 2D] by the panel (the rest — 0 in 3D); before em4 — 44…87 for one row, up to 1 420 for four
    // (em5: the cores L, N, PE of a line come to one cable, on the drawing they pass over the ones of the other lines; in 3D they do it in the tied bundle)
    const LIM = {
      '12 1 0': [7, 12],
      '12 1 1': [14, 18],
      '12 3 0': [17, 22],
      '12 3 1': [29, 34],
      '24 1 0': [0, 145],
      '24 1 1': [4, 72],
      '24 3 0': [0, 300],
      '24 3 1': [16, 90],
      '36 1 0': [0, 230],
      '36 1 1': [0, 115],
      '36 3 0': [0, 400],
      '36 3 1': [0, 135],
      '48 1 0': [0, 930],
      '48 1 1': [0, 660],
      '48 3 0': [6, 980],
      '48 3 1': [5, 735]
    };
    let tied = 0;
    ok(panelDuct() === false, 'an old project and a new one have no duct between the rows');
    for (const box of [12, 24, 36, 48])
      for (const ph of [1, 3])
        for (const n of [0, 1])
          for (const clamp of [0, 1]) {
            make(box, ph === 3, { n, clamp });
            const L = panelLayout(),
              nm = `no duct: ${box} modules, ${ph} ph, N ${n}, terminal ${clamp}`,
              X = panelFrontCross(L),
              C = panelWireClash(L);
            ok(!L.unplaced.length, nm + ': the terminals have their place');
            ok(!X.length, `${nm}: ${X.length} crossings in front: ` + JSON.stringify(X[0]));
            ok(!C.length, `${nm}: ${C.length} touches: ` + C.slice(0, 3).map(q => q.msg).join(' | '));
            const { rear, paths, ties } = wirePaths3D(L, 0, panelDepths(L).yM);
            ok(rear && paths.length === panelWires(L).length, nm + ': the wires run behind');
            tied += ties.length;
            // a wire changes its place along the row only behind a row, never in the gap between the rows (em5: but at the cables — over the first row and under the last one)
            for (const p of paths)
              // (a short wire between two clamps one under the other stays in front)
              if (p.pts.some(q => q[1] > rear.h - 1))
                for (let i = 1; i < p.pts.length; i++) {
                  const [u, v] = [p.pts[i - 1], p.pts[i]];
                  if (Math.abs(u[0] - v[0]) < 0.5) continue;
                  const top = q => L.H - q[2] < L.rowsL[0].y - 45,
                    low = q => L.H - q[2] > L.rowsL[L.rowsL.length - 1].y + 45;
                  if ((top(u) && top(v)) || (low(u) && low(v))) continue;
                  ok(
                    u[1] > rear.h - 1 && v[1] > rear.h - 1 && L.rowsL.some(R => Math.abs(L.H - u[2] - R.y) < 40),
                    `${nm}: wire ${p.i + 1} runs along the row in sight`
                  );
                }
          }
    ok(tied > 40, 'the bundles are tied up: ' + tied);
    let total = 0;
    for (const box of [12, 24, 36, 48])
      for (const ph of [1, 3])
        for (const n of [0, 1])
          for (const clamp of [0, 1]) {
            make(box, ph === 3, { n, clamp, duct: true });
            const L = panelLayout(),
              nm = `${box} modules, ${ph} ph, N ${n}, terminal ${clamp}`,
              X = panelFrontCross(L),
              C = panelWireClash(L),
              [a, b] = LIM[`${box} ${ph} ${n}`],
              d2 = cross2(L);
            ok(panelCombRuns(L).length > 0 && panelWires(L).length >= (box === 12 ? 10 : 18), nm + ': the scene');
            ok(!X.some(q => q.comb), nm + ': the wires cross at a comb: ' + JSON.stringify(X.filter(q => q.comb)[0]));
            ok(!C.length, nm + ': the wires touch: ' + C.map(q => q.msg).join(' | '));
            ok(X.length <= a, `${nm}: ${X.length} crossings in front, the limit ${a}`);
            ok(
              // (at the cables the cores fan out by a slope)
              X.every(q => q.right || q.y < L.rowsL[0].y - 45 || q.y > L.rowsL[L.rows - 1].y + 45),
              nm + ': a crossing not at a right angle'
            );
            ok(d2 <= b, `${nm}: ${d2} crossings on the drawing, the limit ${b}`);
            total += X.length;
            // the shape of the routes
            const { yM } = panelDepths(L),
              ctx = routeCtx(L, panelWires(L), true);
            for (const p of wirePaths3D(L, 0, yM).paths) {
              // a line straight out of the box has no step: it changes the depth by a slope along the wire
              const pl = ctx.plan.get(p.w);
              if (pl && pl.xo != null && pl.xs == null)
                for (let i = 1; i < p.pts.length; i++) {
                  const [u, v] = [p.pts[i - 1], p.pts[i]];
                  ok(
                    Math.abs(v[2] - u[2]) >= Math.abs(v[1] - u[1]) - 0.01,
                    `${nm}: wire ${p.i + 1} has a step at its clamp`
                  );
                }
            }
          }
    ok(total <= 166, 'crossings of all the panels: ' + total);
    // ---- the terminals in the row: a clamp is a point with a direction; the wires come out of them parallel
    for (const ph of [1, 3])
      for (const n1 of [0, 1])
        for (const duct of [false, true]) {
          make(24, ph === 3, { n: n1, duct });
          const L = panelLayout(),
            nm = `terminals, ${ph} ph, N ${n1}, duct ${duct}`,
            T = panelTerms(L),
            W = panelWires(L),
            C = panelWireClash(L),
            X = panelFrontCross(L);
          const atBar = W.flatMap(w => [
            [w.a, w.b],
            [w.b, w.a]
          ]).filter(([e]) => typeof e === 'string' && T.get(e) && T.get(e).bus);
          ok(atBar.length > 6 && atBar.every(([e]) => T.get(e).w3), nm + ': the wires of the clamps');
          ok(new Set(atBar.map(([e]) => e)).size === atBar.length, nm + ': a clamp per wire');
          ok(
            atBar.every(([e, o]) => !o.exit || T.get(e).g > 0) && atBar.every(([e, o]) => !o.input || T.get(e).g < 0),
            nm + ': out — down, in — from above'
          );
          for (const id of new Set(atBar.map(([e]) => T.get(e).m.id))) {
            const xs = atBar
              .filter(([e, o]) => T.get(e).m.id === id && o.exit)
              .map(([e, o]) => [T.get(e).x, o.exit.x]);
            ok(
              xs.every(([x], i) => !i || x > xs[i - 1][0]),
              nm + ': the clamps in the order of the lines'
            );
          }
          if (!duct) {
            ok(!X.length, `${nm}: ${X.length} crossings in front: ` + JSON.stringify(X[0]));
            ok(!C.length, `${nm}: the wires touch: ` + C.map(q => q.msg).join(' | '));
          } else ok(!X.some(q => q.comb), nm + ': at a comb');
        }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
