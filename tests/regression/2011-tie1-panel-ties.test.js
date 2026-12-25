// Owner: «В электрощите, вместо черных прямоугольников, сделай что-то наподобие хамутов»: the ties of the panel are nylon straps with a lock. Every strap lies on the wires it holds (two and
// more), cuts no other wire along its bundle, and is light (≤ 110 triangles).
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
    let n = 0,
      most = 0;
    for (const [box, ph3, o] of [
      [24, 0, { duct: false }],
      [24, 0, { duct: false, bars: 'open' }],
      [36, 1, { duct: false, bars: 'quick' }],
      [48, 1, { duct: false, n: true }]
    ]) {
      make(box, ph3, o);
      const L = panelLayout(),
        z0 = 0,
        { paths, ties, straps } = wirePaths3D(L, z0, panelDepths(L).yM);
      const T = [
        ...ties.map(t => ({ ax: 2, at: t.z, s0: t.x0, s1: t.x1, d0: t.d - 3, d1: t.d + 3 })),
        ...straps.map(t => ({ ax: 0, at: t.x - L.W / 2, s0: L.H - t.y1, s1: L.H - t.y0, d0: t.d0, d1: t.d1 }))
      ];
      ok(T.length, `${box}: there are bundles to tie`);
      for (const t of T) {
        const q = tiePlace(paths, t);
        if (!q) continue;
        n++;
        ok(q.c.length > 1, 'a tie holds two wires and more');
        const P = [];
        tie3D({ smooth() {}, tri3: (c, a, b, d) => P.push(a, b, d) }, t.ax, q);
        most = Math.max(most, P.length / 3);
        ok(
          P.every(p => p.every(Number.isFinite)),
          'no broken points'
        );
        // the strap goes round every wire: it reaches past each of them and nowhere enters one
        const sx = 2 - t.ax;
        for (const [s, d, r] of q.c) {
          ok(
            Math.max(...P.map(p => p[sx])) >= s + r && Math.min(...P.map(p => p[sx])) <= s - r,
            'round the wire across'
          );
          ok(Math.min(...P.map(p => Math.hypot(p[sx] - s, p[1] - d))) > r - 0.15, 'the strap does not enter a wire');
        }
      }
    }
    ok(n > 10, `ties: ${n}`);
    ok(most <= 110, `triangles of a tie: ${most}`);
    console.log('ties', n, 'most', most);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
    process.exitCode = 1;
  }
}, 50);
