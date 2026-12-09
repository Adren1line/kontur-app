// fk5: the least drawer front under the TANDEMBOX box = HW_BOX_UP + the height of the model + HW_BOX_GAP (127.2); a lower front gives the note in the checks of the
// casework, the kitchen and the cab module; LEGRABOX keeps the old minimum 120.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    const rec = libModelsOf('furniture', 'drawer')[0];
    ok(rec, 'drawer record');
    const mn = hwBoxMinFront(450);
    ok(Math.abs(mn - (HW_BOX_UP + rec.meta.height + 3)) < 1e-9 && Math.abs(mn - 127.2) < 0.05, 'min ' + mn);
    ok(!hwBoxFits(rec, mn - 0.01) && hwBoxFits(rec, mn + 0.01), 'the same threshold as hwBoxFits');
    ok(/^Фасад ящика 120 мм ниже минимума TANDEMBOX \(127 мм\)$/.test(hwBoxFrontNote('tandembox', 120)), 'note ' + hwBoxFrontNote('tandembox', 120));
    ok(hwBoxFrontNote('tandembox', 127.3) === null && hwBoxFrontNote('legrabox', 120) === null, 'no note above / other system');
    // the kitchen
    const k = addEnt({ type: 'kitchen', runs: [{ a: P(0, 0), b: P(3600, 0) }], cfg: kitDefaults(), mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(k);
    const hs = kitLayout(k).items.flatMap(it => kitFrontsOf(k, it).filter(f => f.kind === 'drawer').map(f => f.z1 - f.z0));
    ok(hs.length, 'kitchen drawers');
    const mx = Math.max(...hs), lo = Math.min(...hs);
    k.cfg.drawer = 'tandembox';
    const has = () => kitChecks(k).some(c => /ниже минимума TANDEMBOX/.test(c[1]));
    ok(has() === (lo < mn), 'kitchen tandembox: note iff a front is lower than ' + mn + ' (lowest ' + lo + ')');
    k.cfg.drawer = 'legrabox';
    ok(!has(), 'kitchen legrabox: no note');
    // a lower front in the kitchen: shrink the base height
    k.cfg.drawer = 'tandembox';
    k.cfg.baseH = 500;
    ok(kitLayout(k) && has(), 'kitchen with low base: the note');
    k.cfg.drawer = 'legrabox';
    ok(!has(), 'low base legrabox: none');
    // the casework
    const cw = cwCreate([{ a: P(0, 5000), b: P(1500, 5000) }], 'wardrobe', o => (o.id = S.nextId++, S.ents.push(o), o));
    const G = cwGeom(cw);
    const fr = G.fronts.find(f => f.kind === 'drawer');
    if (fr) {
      cw.cfg.drawer = 'tandembox';
      ok(cwChecks(cw).every(c => !/ниже минимума TANDEMBOX/.test(c[1])) || fr.z1 - fr.z0 < mn, 'casework consistent');
    }
    // the cab module
    const cab = { type: 'cab', p: P(0, 8000), rot: 0, z: 0, cfg: { ...cbDefaults('dresser') } };
    const R = cabParts(cab.cfg);
    const dh = R.fronts.filter(f => f.kind === 'drawer').map(f => f.z1 - f.z0);
    if (dh.length) {
      cab.cfg.drawer = 'tandembox';
      ok(cabChecks(cab).length > 0 === Math.min(...dh) < mn, 'cab tandembox');
      cab.cfg.drawer = 'legrabox';
      ok(cabChecks(cab).length === 0, 'cab legrabox none');
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
