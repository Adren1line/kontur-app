// Blum BLUMOTION for doors, TIP-ON, TIP-ON BLUMOTION, SERVO-DRIVE (tools/gen-blum.js, furniture/hw-models.js, electrical/furn-load.js):
// the records of the loaded models (types, articles, meta), the choice by door / drawer variant, the specification rows, an old project
// (default config) keeps its rows and meshes, the SERVO-DRIVE power supply is a 230 V consumer: no socket → warning «furn-socket»,
// a socket inside the cabinet → its load goes to the group of the panel (groupStats) and the warning is gone.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    // --- 1. records
    const of = t => LIBMODELS.filter(m => m.type === t && m.brand === 'Blum');
    ok(of('damper').length >= 9, 'dampers ' + of('damper').length);
    ok(of('tipon').length === 16, 'tipon ' + of('tipon').length); // 11 of fm3 + T60L7340 (bl3) and four T60H (bl4) of 3D Warehouse
    ok(of('servo').length === 20, 'servo ' + of('servo').length);
    ok(of('plate').some(m => m.art === '956A1201') || of('plate').some(m => /^956/.test(m.art)), 'TIP-ON adapters in plate');
    for (const m of of('tipon').concat(of('servo'), of('damper'))) ok(m.art, 'art of ' + m.id);
    ok(of('servo').some(m => m.art === 'Z10NE04UG' && m.meta.elec && m.meta.elec.w === 72), 'power supply 72 W in meta');
    ok(of('tipon').some(m => m.art === 'T60L7540'), 'TIP-ON BLUMOTION T60L7540');
    ok(of('damper').some(m => m.art === '973A0700') || of('damper').some(m => /^973/.test(m.art)), 'hinge-arm damper');
    // --- 2. the choice
    ok(hwTipBmPick(300) === 'T60L7140' || /T60L7140/.test(JSON.stringify(hwTipBmPick(300))), 'NL 300 → T60L7140');
    ok(/T60L7540/.test(JSON.stringify(hwTipBmPick(500))), 'NL 500 → T60L7540');
    ok(/T60L7570/.test(JSON.stringify(hwTipBmPick(650))), 'NL 650 → T60L7570');
    ok(hwServoWatts() === 72, 'servo watts');
    // --- 3. rows and meshes of an old project (default config)
    sample('modern');
    S.ents.length = 0;
    const mk = (prod, cfg) => {
      const e = cwCreate([{ a: P(0, 300), b: P(1200, 300) }], prod, x => ((x.id = S.nextId++), S.ents.push(x), x));
      Object.assign(e.cfg, cfg || {});
      return e;
    };
    const rows = e => [...cwHardware(e, cwGeom(e)).values()].map(h => h.n);
    const w0 = mk('wallcab', {});
    const r0 = rows(w0).join('|');
    ok(!/BLUMOTION 97|TIP-ON 956|TIP-ON BLUMOTION T60|SERVO/.test(r0), 'default door: no new rows: ' + r0);
    w0.cfg.dmp = 'a973';
    ok(/973A0600/.test(rows(w0).join('|')), 'dmp a973 row');
    w0.cfg.dmp = 'a971';
    ok(/971A0500/.test(rows(w0).join('|')), 'dmp a971 row');
    w0.cfg.dmp = '';
    w0.cfg.handle = 'push';
    const rp = rows(w0).join('|');
    ok(!/956[.A]1201/.test(rp), 'push without cfg.tip: adapter row not added (as before)');
    w0.cfg.tip = 'adapter';
    ok(/956[.A]1201/.test(rows(w0).join('|')), 'push + tip adapter: adapter row');
    const t0 = mk('tumba', { drawer: 'tandembox' });
    ok(cwGeom(t0).fronts.some(f => f.kind === 'drawer'), 'drawers');
    const rt0 = rows(t0).join('|');
    ok(!/T60L|SERVO|Z10/.test(rt0), 'default drawers: no new rows: ' + rt0);
    t0.cfg.dopen = 'tipbm';
    ok(/T60L7/.test(rows(t0).join('|')), 'tipbm rows');
    t0.cfg.dopen = 'servo';
    ok(/Z10/.test(rows(t0).join('|')), 'servo rows');
    ok(hwDrawerLabel(t0.cfg) === 'SERVO-DRIVE', 'label servo');
    // --- 4. the electrics of SERVO-DRIVE
    documentState.docVer++;
    const f1 = () => validate().filter(i => /furn|SERVO|блок питания/.test(i.msg));
    ok(f1().some(i => i.id === t0.id), 'no socket → warning ' + JSON.stringify(f1().map(i => i.msg)));
    t0.cfg.dopen = '';
    documentState.docVer++;
    ok(!f1().some(i => i.id === t0.id), 'plain drawers: no warning');
    t0.cfg.dopen = 'servo';
    const sk = addEnt({ type: 'dev', kind: 'sock1', p: P(600, 300), rot: 0, z: 300, group: 1, layer: S.cur });
    documentState.docVer++;
    ok(!f1().some(i => i.id === t0.id), 'socket in a group inside the cabinet: no warning ' + JSON.stringify(f1().map(i => i.msg)));
    const st = groupStats();
    ok(st.get(1) && st.get(1).P >= 72, 'group 1 carries 72 W: ' + (st.get(1) && st.get(1).P));
    sk.group = null;
    documentState.docVer++;
    ok(f1().some(i => /группе/.test(i.msg)), 'socket without a group → warning');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.message);
  }
})();
