// em5 (the owner, 2026-12-24/25): the entries of the enclosure of the panel are data, the cables of the plan come through them as into a junction box, every core of a line comes to its own cable, the bends of the
// wires are smooth, the terminals N / PE stand on the side the cables come from (or as chosen by hand).
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const P_ = () => S.x.panel;

    // ---- the entries of the enclosures
    const recs = libModelsOf('electrical', 'panelbox'),
      ent = id => recs.find(r => r.id === id).meta.ent;
    ok(recs.length === 31, 'enclosures: ' + recs.length);
    for (const r of recs) {
      const M = r.meta,
        [y0, y1] = [M.back - M.D, M.back];
      ok(M.ent && M.ent.length, r.id + ': entries');
      ok(new Set(M.ent.map(q => q.id)).size === M.ent.length, r.id + ': ids');
      for (const q of M.ent) {
        const [a, b] = q.t === 'ko' ? [q.x - q.d / 2, q.x + q.d / 2] : q.x,
          [c, d] = q.t === 'ko' ? [q.y - q.d / 2, q.y + q.d / 2] : q.y;
        ok(a >= -M.W / 2 && b <= M.W / 2 && c >= y0 - 0.1 && d <= y1 + 3.1, `${r.id} ${q.id}: inside the wall of the box: ${[a, b, c, d]}`);
      }
      // the knock-outs do not overlap
      const K = M.ent.filter(q => q.t === 'ko');
      for (const p of K) for (const q of K) ok(p === q || Math.hypot(p.x - q.x, p.y - q.y) >= (p.d + q.d) / 2 - 1.5, `${r.id}: ${p.id} × ${q.id}`);
    }
    const n = (id, d) => ent(id).filter(q => q.d === d).length;
    ok(ent('es-ip65-24').length === 17 && [16, 20, 25, 32].map(d => n('es-ip65-24', d)).join() === '6,6,2,3', 'IP65, 12 in a row: the table of the maker');
    ok(ent('es-ip65-54').length === 17 && [20, 25, 32, 50].map(d => n('es-ip65-54', d)).join() === '10,4,2,1', 'IP65, 18 in a row');
    ok(ent('es-v-24')[0].t === 'slot' && ent('es-v-24')[0].x[1] === 112 && ent('es-v-24')[0].pitch === 10, 'the slot with a membrane');
    ok(ent('es-v-18').length === 7 && ent('es-sp-24').length === 5, 'the break-outs of the boxes in the wall');
    ok(['es-m-4', 'es-v-72', 'es-n-48'].every(id => ent(id)[0].est) && !ent('es-n-24')[0].est, 'conditional places are marked');
    ok(cableOD('ВВГнг(А)-LS 5×10') === 17.4 && cableOD('ВВГнг(А)-LS 3×10') === 14.5 && cableOD('ВВГнг(А)-LS 3×2,5') === 9.8, 'the diameters of the cables');

    // ---- the curve of a wire
    const c1 = wireCurve([[0, 0, 0], [0, 0, 100], [100, 0, 100]], 3.4);
    ok(Math.abs(c1.rmin - 7 * 3.4) < 0.01 && c1.pts.length >= 8 && c1.pts.length <= 12, `a corner with room: ${c1.rmin} mm, ${c1.pts.length} points`);
    const c2 = wireCurve([[0, 0, 0], [0, 0, 60], [6, 0, 60], [6, 0, 140]], 3.4);
    ok(c2.rmin >= 4 * 3.4, 'a short step — a slope: ' + c2.rmin);
    const c3 = wireCurve([[0, 0, 0], [0, 0, 9], [100, 0, 9]], 3.4);
    ok(c3.rmin < 9 && c3.rmin > 7, 'a short leg — a smaller radius: ' + c3.rmin);
    for (const c of [c1, c2, c3])
      for (let i = 1; i + 1 < c.pts.length; i++) {
        const u = [0, 1, 2].map(k => c.pts[i][k] - c.pts[i - 1][k]),
          v = [0, 1, 2].map(k => c.pts[i + 1][k] - c.pts[i][k]),
          cs = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / Math.hypot(...u) / Math.hypot(...v);
        ok(cs > 0.96, 'no corner is left: ' + cs);
      }

    // ---- a panel with cables on the plan
    const G = ['C16 УЗО', 'C16 УЗО', 'C16 УЗО', 'C16 УЗО', 'C32', 'C10'];
    S.ents.length = 0;
    S.elec.groups = G.map((b, i) => ({ n: i + 1, name: 'Г' + (i + 1), brk: b, cable: 'ВВГнг(А)-LS ' + (b === 'C32' ? '3×6' : i % 3 ? '3×2,5' : '3×1,5') }));
    Object.assign(P_(), { box: 24, mount: 'surface', cover: false, door: 'none', autoW: true, wires: [], comb: {}, bars: 'row', head: { relay: true, uzoF: true } });
    buildPanel();
    addEnt({ type: 'dev', kind: 'panel', p: P(1500, 0), rot: 0, z: 1700, layer: 'Электрика' });
    const pd = S.ents.find(e => e.kind === 'panel');
    ok(!linesUp() && panelLayout().rowsL[1].items.some(it => it.s), 'no cables on the plan: from below, the terminals below');
    const wire = (g, method, o = {}) => {
      addEnt({ type: 'wire', pts: [P(1500, 0), P(1500, -900), P(300 + 250 * g, -900)], group: g, cable: S.elec.groups[g - 1].cable, method, z: 2600, from: pd.id, to: null, layer: 'Электрика', ...o });
      return S.ents[S.ents.length - 1];
    };
    const W1 = [1, 2, 4, 5, 6].map(g => wire(g, 'ceil')),
      w3 = wire(3, 'floor'),
      again = wire(1, 'ceil');
    documentState.docVer++;
    ok(linesUp(), 'the most of the cables come from above');
    let L = panelLayout();
    ok(L.rowsL[0].items.filter(it => it.s).length === 2 && !L.unplaced.length, 'the terminals N and PE stand in the upper row');
    const look = (nm, o = {}) => {
      const L = panelLayout(),
        W = panelWires(L),
        R = wirePaths3D(L, 0, panelDepths(L).yM);
      for (const w of W)
        for (const e of [w.a, w.b])
          if (typeof e !== 'string') {
            const q = e.input || e.exit,
              C = W.cables.find(c => c.key === q.cab);
            ok(C && Math.abs(C.X - q.X) < 0.01 && Math.abs(q.cx - C.X) <= C.od / 2 + 8, `${nm}: a core without its cable`);
          }
      // every core ends inside the sheath of its cable
      for (const p of R.paths)
        for (const [e, i] of [
          [p.w.a, 0],
          [p.w.b, p.pts.length - 1]
        ])
          if (typeof e !== 'string') {
            const c = R.cables.find(q => q.key === (e.input || e.exit).cab),
              z = p.pts[i];
            ok(Math.hypot(z[0] - c.pts[0][0], z[1] - c.pts[0][1]) + p.r <= c.r + 0.05, `${nm}: the core ${p.w.c} is not in the sheath of ${c.key}`);
            ok((z[2] - c.pts[0][2]) * (c.side === 't' ? 1 : -1) >= 0, `${nm}: the core ends before the cut`);
          }
      const X = panelFrontCross(L),
        K = panelWireClash(L);
      ok(!X.length, `${nm}: crossings ${X.length}: ` + JSON.stringify(X[0]));
      ok(!K.length, `${nm}: touches: ` + K.map(q => q.msg).join(' | '));
      // the bends: as a rule 3 diameters and more, a sharp one is an exception behind the devices
      const rs = R.paths.map(p => p.rmin / 2 / p.r).sort((a, b) => a - b);
      ok(rs[rs.length >> 1] >= (o.mid || 3), `${nm}: the bends in the middle ${rs[rs.length >> 1].toFixed(1)} diameters`);
      ok(rs.filter(r => r < 2.4).length <= Math.ceil(rs.length * (o.tight || 0.12)), `${nm}: sharp bends ${rs.filter(r => r < 2.4).map(r => r.toFixed(1))}`);
      return { L, W, R };
    };
    let q = look('cables of the plan');
    const cabs = q.W.cables;
    ok(cabs.filter(c => c.w).length === 7 && cabs.filter(c => !c.w).map(c => c.key).join() === 'in', 'every cable of the plan is in the panel, the input — a stub');
    for (const m of P_().mods.filter(m => dinRole(m.k, 'brk') && (m.g || []).length)) {
      const c = cabs.find(c => c.key === m.id);
      ok(c.w && c.w.group === m.g[0], 'the cable of the group ' + m.g[0]);
      ok(q.W.filter(w => w.b.exit && w.b.exit.cab === m.id).map(w => w.c).sort().join() === 'L,N,PE', 'L, N, PE of the group ' + m.g[0]);
    }
    ok(cabs.find(c => c.w === w3).side === 'b' && cabs.find(c => c.w === W1[0]).side === 't', 'the side — by the way the cable is laid');
    ok(cabs.some(c => c.w === again && /#1$/.test(c.key)) && q.W.filter(w => w.b.exit && /#1$/.test(w.b.exit.cab)).length >= 2, 'the second cable of a line has its cores too');
    const at = w => panelRouteEnd(pd, w);
    ok(Math.abs(at(W1[0]).z - (1700 + L.H / 2 + 45)) < 0.1 && Math.abs(at(w3).z - (1700 - L.H / 2 - 45)) < 0.1, 'the route comes over / under the box');
    ok(new Set(W1.map(w => Math.round(at(w).dx))).size === W1.length, 'every cable has its own place');

    // the route in the room (wr1) ends at its entry, and is laid anew when the entry changes
    const tail = w => {
      const p = wireRoute(w).pts3[0];
      return [p[0] - 1500, p[2]];
    };
    for (const w of [...W1, w3]) {
      const t = tail(w),
        E = at(w);
      ok(Math.abs(t[0] - E.dx) < 1.5 && Math.abs(t[1] - E.z) < 1.5, `the route of ${w.id} ends at ${t.map(v => v.toFixed(1))}, the entry ${E.dx.toFixed(1)}, ${E.z}`);
    }

    // ---- the entry chosen by hand
    const f = entryField(W1[1]);
    ok(f.sel[0][0] === '' && /^авто \(сверху/.test(f.sel[0][1]) && f.sel.length > 5, 'the choice: ' + JSON.stringify(f.sel.slice(0, 3)));
    entrySet(W1[1], 't:p@-100');
    documentState.docVer++;
    ok(Math.abs(at(W1[1]).dx + 100) < 0.01, 'the chosen place: ' + at(W1[1]).dx);
    ok(Math.abs(tail(W1[1])[0] + 100) < 1.5, 'the route goes to the chosen place: ' + tail(W1[1])[0]);
    restore(snapshot());
    const again1 = S.ents.find(e => e.id === W1[1].id);
    ok(again1.fromPort === 't:p@-100', 'it is kept');
    ok(panelPortAt(panelPorts(S.ents.find(e => e.kind === 'panel'), 't')[3].p, 'ceil').k === panelPorts(S.ents.find(e => e.kind === 'panel'), 't')[3].k, 'a point of the plan on an entry');
    P_().mount = 'ip65';
    documentState.docVer++;
    ok(!panelWires().cables.find(c => c.w && c.w.id === W1[1].id).entry.own, 'another enclosure has no such place — by the programme');
    {
      const E = panelWires().cables.map(c => c.side + c.entry.id);
      ok(new Set(E).size === E.length, 'a gland takes one cable: ' + E);
      ok(panelWires().cables.every(c => c.od <= panelLayout().rec.meta.ent.find(q => q.id === c.entry.id).dc), 'the gland is large enough');
      look('IP65', { mid: 3, tight: 0.2 });
    }
    // more thick cables than the glands take
    for (const w of S.ents.filter(e => e.type === 'wire')) w.cable = 'ВВГнг(А)-LS 5×16';
    documentState.docVer++;
    ok(panelChecks().some(c => /толще ввода|Не хватает вводов/.test(c.t)), 'a warning: ' + panelChecks().map(c => c.t).join(' | '));
    P_().mount = 'surface';

    // ---- the row of the terminals by hand
    for (const w of S.ents.filter(e => e.type === 'wire')) w.cable = 'ВВГнг(А)-LS 3×2,5';
    documentState.docVer++;
    P_().stripRow = 'b';
    ok(panelLayout().rowsL[1].items.filter(it => it.s).length === 2, 'below by hand, the cables come from above');
    delete P_().stripRow;
    P_().lineSide = 'b';
    ok(!linesUp() && panelLayout().rowsL[1].items.filter(it => it.s).length === 2, 'from below by hand');
    ok(panelWires().cables.filter(c => c.w).every(c => c.side === 'b'), 'all the cables from below');
    delete P_().lineSide;

    // ---- the drawing
    const svg = panelSvgMM();
    ok((svg.match(/class="pncab"/g) || []).length === panelWires().cables.length && /гр\. 3 · 3×2,5/.test(svg), 'the cables on the drawing');
    ok(panelEntryMarks(S.ents.find(e => e.kind === 'panel')).filter(q => q.used).length === 7, 'the marks on the plan');

    // ---- 24 modules, three kinds of the terminals, one and three phases, no cables on the plan: stubs
    S.ents.length = 0;
    documentState.docVer++;
    for (const ph3 of [false, true])
      for (const bars of ['row', 'quick'])
        for (const side of ['t', 'b']) {
          S.elec.groups = (ph3 ? [...G.slice(0, 3), 'C10'] : G).map((b, i) => ({ n: i + 1, name: 'Г' + (i + 1), brk: b, cable: 'ВВГнг(А)-LS 3×' + (b === 'C32' ? 6 : '2,5') }));
          Object.assign(P_(), { head: { relay: true, uzoF: true, ph3 }, bars, lineSide: side });
          buildPanel();
          const r = look(`${ph3 ? 3 : 1} ph, ${bars}, ${side}`, { mid: 3, tight: 0.2 });
          ok(r.W.cables.every(c => !c.w && c.entry), 'stubs');
        }

    // the open bars under the last row and the cables from above: said, with the way out
    Object.assign(P_(), { bars: 'open', lineSide: 't' });
    documentState.docVer++;
    const hint = panelChecks().find(c => /Открытые шины внизу/.test(c.t));
    ok(hint, 'open bars, the cables from above');
    hint.acts[0].run();
    ok(P_().bars === 'row' && !panelChecks().some(c => /Открытые шины внизу/.test(c.t)), 'the terminals instead');

    // ---- an old project keeps its data
    delete P_().lineSide;
    const was = JSON.stringify(P_());
    restore(snapshot());
    panelSvgMM();
    panelMeshes({ z: 1700, p: P(0, 0), meshes: [] });
    ok(JSON.stringify(P_()) === was, 'drawing writes nothing into the project');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
