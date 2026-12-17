// fr8: the pin row of the casework and the cabinet modules is «Полкодержатель Häfele Ø5» (the number = the pin holes of the drilling); the niches of the kitchen for built-in appliances
// (fridge, freezer, ovens, steamer, coffee machine, wine cabinet, the microwave of a wall cabinet) have no shelves: not in the 3D, the cutting list, the drilling, the bill.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const eq = (a, b, m) => ok(a === b, `${m}: ${a} vs ${b}`);
    window.__legacySample = false;
    sample('modern');
    S.ents.length = 0;
    // --- the name of the row in the casework and in the cabinet module (the old name is gone)
    const w = cwCreate([{ a: P(500, 300), b: P(2900, 300) }], 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
    const G = cwGeom(w);
    const hw = [...cwHardware(w, G, cwUnits(w, G))];
    ok(hw.some(r => r.n === 'Полкодержатель Häfele Ø5' && r.q > 0), 'casework row ' + JSON.stringify(hw.map(r => r.n)));
    ok(!hw.some(r => /4 шт/.test(r.n)), 'casework: no old name');
    const cab = cbDefaults('wardrobe');
    const hc = cabHardware(cab, cabParts(cab));
    ok(hc.some(r => r[0] === 'Полкодержатель Häfele Ø5' && r[1] > 0), 'cab row ' + JSON.stringify(hc.map(r => r[0])));
    ok(!hc.some(r => /4 шт/.test(r[0])), 'cab: no old name');
    // --- the kitchen: niche modules have no shelves, ordinary ones keep them
    const mods = ['t_fridge', 't_freezer', 't_oven', 't_oven2', 't_steam', 't_coffee', 't_wine', 't_store', 'b_door', 'w_mw', 'w_door'];
    const k = addEnt({
      type: 'kitchen',
      runs: [{ a: P(0, 3000), b: P(9000, 3000) }],
      cfg: kitDefaults(),
      mods: mods.map((kind, i) => ({ id: i + 1, kind, w: 600, run: 0 })),
      layer: ensureLayer('Мебель')
    });
    const L = kitLayout(k);
    const NICHE = ['t_fridge', 't_freezer', 't_oven', 't_oven2', 't_steam', 't_coffee', 't_wine', 'w_mw'];
    const shelves = U => U.parts.filter(p => p.name === 'Полка').reduce((a, p) => a + (p.qty || 1), 0);
    const pins = U => U.parts.reduce((a, p) => a + (p.holes || []).filter(h => h.k === 'pin').length, 0);
    const D = kitDrill(k, L);
    let seen = 0;
    for (const it of L.items) {
      const kind = it.m.kind;
      if (!mods.includes(kind)) continue;
      const U = kitUnit(k, it, 1);
      seen++;
      if (NICHE.includes(kind)) {
        eq(shelves(U), 0, kind + ': shelves in the cutting list');
        const du = D.items.get(it);
        eq(du ? pins(du) : 0, 0, kind + ': pin holes');
      } else ok(shelves(U) > 0, kind + ': ordinary section keeps its shelves');
    }
    eq(seen, mods.length, 'all modules laid out');
    // the bill: pins = the pin holes of the ordinary modules only
    const bill = kitHardware(k);
    const pinRow = bill.filter(r => /^Полкодержатель/.test(r.n || r[0])).reduce((a, r) => a + (r.q != null ? r.q : r[1]), 0);
    eq(pinRow, D.N.pin, 'bill: pins = drilling');
    // 3D: shelves of niches are not drawn (the tag of a shelf is «Полка»)
    const only = kinds => {
      const e = addEnt({
        type: 'kitchen',
        runs: [{ a: P(0, 6000), b: P(3000, 6000) }],
        cfg: kitDefaults(),
        mods: kinds.map((kind, i) => ({ id: i + 1, kind, w: 600, run: 0 })),
        layer: ensureLayer('Мебель')
      });
      const mb = MB();
      kitBuild(e, mb);
      return { n: mb.meshes().filter(m => /^Полка$/.test(m.tag || '')).length, D: kitDrill(e) };
    };
    const a = only(['t_fridge', 't_oven']);
    eq(a.n, 0, '3D: no shelves in the niches');
    eq(a.D.N.pin, 0, 'niches only: no pins');
    const b = only(['t_fridge', 't_store']);
    ok(b.n > 0 && b.D.N.pin > 0, '3D: the ordinary section keeps its shelf ' + b.n);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
