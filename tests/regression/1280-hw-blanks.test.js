// gen1: the library of the blanks of hardware (hw-blanks.js): the numbers are the program's one truth — the drilling (drillUnit) takes them from the library,
// the blank of a shelf support takes them from meta.drill of the model, the lock and the strike from LOCK_MILL, a glass hole from the panel; what no source gives is «уточнить».
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const eq = (a, b, m) => ok(a === b, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    window.__legacySample = false;
    sample('modern');
    S.ents.length = 0;
    // 1. every blank has a source, a tolerance text and a place; the hinge cup is the drilling's
    for (const [id, b] of Object.entries(HW_BLANKS)) {
      ok(b.src && b.title && b.host && b.kind, 'blank ' + id + ' is described');
      ok(typeof b.tol === 'string' && Array.isArray(b.todo), 'blank ' + id + ' has tol and todo');
    }
    const cup = hwBlank('hinge-cup');
    eq(cup.feats.length, 3, 'cup and two INSERTA holes');
    const c0 = cup.feats.find(f => f.k === 'cup');
    eq(c0.d, 35, 'cup Ø');
    eq(c0.u, 22.5, 'cup axis from the edge');
    eq(c0.dep, HW_HINGE.cup.dep, 'cup depth from the constant of the drilling');
    ok(cup.tol === HW_TBD, 'the tolerance of the cup is not in the sources: «уточнить»');
    // the drilling of a wall cabinet with a door writes the same numbers as the blank
    const cb = addEnt({ type: 'cab', p: P(5000, 300), rot: 0, cfg: { ...cbDefaults('wardrobe'), handle: 'bar' }, layer: 'Мебель' });
    const R = cabParts(cb.cfg);
    cabDrill(cb.cfg, R);
    const H = R.parts.flatMap(p => p.holes || []);
    const cups = H.filter(h => h.k === 'cup'),
      ins = H.filter(h => h.k === 'ins'),
      plate = H.filter(h => h.k === 'plate');
    ok(cups.length && ins.length === cups.length * 2, 'cups and INSERTA holes in the drilling ' + cups.length + '/' + ins.length);
    ok(cups.every(h => h.d === c0.d && h.dep === c0.dep), 'drilled cups = the blank');
    ok(ins.every(h => h.d === 8 && h.dep === HW_HINGE.ins.dep), 'drilled INSERTA = the blank');
    ok(plate.every(h => h.d === HW_HINGE.plate.d), 'drilled plates = the blank');
    // 2. the handle blank: the axis distance is the owner's size, the holes are through
    const hd = hwBlank('handle', { mo: 160 });
    eq(hd.feats.length, 2, 'two handle holes');
    eq(hd.feats[1].v - hd.feats[0].v, 160, 'axis distance 160');
    ok(hd.feats.every(f => f.thr && f.d === 5), 'through Ø5');
    // 3. TIP-ON: the drilling is not in any source — no invented holes, the todo says so
    const tip = hwBlank('tip-on');
    eq(tip.feats.length, 0, 'TIP-ON has no holes');
    ok(tip.todo.some(t => /уточнить/.test(t)), 'TIP-ON asks to check');
    // 4. the shelf support takes the sizes from meta.drill of the model, not from a copy
    for (const r of libModelsOf('furniture', 'shelfsup')) libModelInject(r.id, kmbDecode(ab(built.models.find(x => x.id === r.id).rawBuf)));
    for (const fix of ['housing', 'cam']) {
      const dr = sfDrill(fix);
      ok(dr, 'meta.drill of ' + fix);
      const b = hwBlank('shelf-ecc', dr);
      eq(b.feats.length, 1, fix + ': one hole');
      eq(b.feats[0].d, dr.D, fix + ': Ø = meta.drill.D');
      eq(b.feats[0].dep, dr.depth, fix + ': depth = meta.drill.depth');
      eq(b.feats[0].u, dr.edge, fix + ': edge = meta.drill.edge');
    }
    eq(hwBlank('shelf-ecc', sfDrill('housing')).feats[0].tol, 0.5, 'tolerance of the edge distance from meta.drill');
    eq(hwBlank('shelf-ecc', null).feats.length, 0, 'no model — no holes, no numbers of its own');
    // 5. the lock and the strike take LOCK_MILL
    for (const [k, L] of Object.entries(LOCK_MILL)) {
      if (!L) continue;
      const lk = hwBlank('door-lock', L),
        st = hwBlank('door-strike', L);
      eq(lk.feats[0].h, L.face[1], k + ': forend plate length');
      eq(lk.feats[0].dep, L.face[2], k + ': forend plate depth');
      eq(lk.feats[1].dep, L.body[2], k + ': body depth');
      eq(st.feats[0].h, L.strike[1], k + ': strike length');
      eq(st.feats[1].w, L.pocket[0], k + ': strike pocket');
    }
    // 6. the glass hole and notch: the numbers of the panel
    const gh = hwBlank('glass-hole', { d: 12 });
    eq(gh.feats[0].d, 12, 'glass hole Ø');
    const gn = hwBlank('glass-notch', { w: 50, d: 30 });
    eq(gn.feats[0].h, 50, 'notch along the edge');
    eq(gn.feats[0].w, 30, 'notch into the glass');
    // 7. placing: u from the edge, mirrored for the right edge, swapped for a horizontal edge
    const L1 = hwPlace(cup, { x: 100, y: 500, ux: 1, no: 1 }),
      R1 = hwPlace(cup, { x: 900, y: 500, ux: -1, no: 1 });
    eq(L1[0].x, 122.5, 'placed at the left edge');
    eq(R1[0].x, 877.5, 'placed at the right edge');
    const S1 = hwPlace(gn, { x: 300, y: 0, ux: 1, swap: true, no: 2 });
    eq(S1[0].w, 50, 'swapped width');
    eq(S1[0].y, 15, 'swapped depth along y');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: 1280-hw-blanks — ' + e.message);
    process.exitCode = 1;
  }
})();
