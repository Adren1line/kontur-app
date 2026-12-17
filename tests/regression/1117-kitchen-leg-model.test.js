// fk3: the adjustable kitchen leg 100 mm (models/src/furniture/leg/kleg-100, the owner's model) replaces the generated legs (cylinders of the
// cabinet, nothing of the kitchen and of the casework on legs): the record and its parts, the stud is stretched to the height of the plinth
// (the sole stays on the floor, the plate is under the bottom), the number of the legs is as before / as in the bill (4, from 900 mm wide 6),
// an old project (the model is not loaded) builds without legs and without errors, the bill of materials is as before.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    // --- 1. the record
    const rec = libModelDef('furniture', 'leg');
    ok(rec && rec.id === 'kleg-100', 'the default leg is kleg-100');
    ok(rec.art === 'уточнить' && rec.meta.nominal === 100, 'article unknown, nominal 100');
    const L = rec.meta.leg;
    ok(L.seat === 97.9 && L.min < L.seat && L.max > L.seat, 'travel by the model');
    const bm = built.models.find(x => x.id === 'kleg-100');
    ok(bm && bm.rawBuf.length < 0.6 * 1024 * 1024, 'the model is under 0.6 MB: ' + (bm && bm.rawBuf.length));
    ok(['sole', 'rod', 'clip'].every(p => rec.parts.includes(p)), 'parts ' + rec.parts);
    // --- 2. an old project: the model is not loaded → no legs, builds
    const legTag = m => /регулируемая 100 мм/.test(m.tag || '');
    const legs = ms => {
      // legs of a mesh list: clusters of the vertices of the sole (the lowest ring), 20 mm cells
      const cells = [];
      let zmin = 1e9,
        zmax = -1e9,
        nz = 0;
      for (const m of ms.filter(legTag))
        for (let i = 0; i < m.pos.length; i += 3) {
          nz++;
          zmin = Math.min(zmin, m.pos[i + 2]);
          zmax = Math.max(zmax, m.pos[i + 2]);
          if (m.pos[i + 2] < 0.5 && !cells.some(q => Math.hypot(q[0] - m.pos[i], q[1] - m.pos[i + 1]) < 40)) cells.push([m.pos[i], m.pos[i + 1]]);
        }
      return { n: cells.length, zmin, zmax, nz };
    };
    window.__legacySample = false;
    sample('modern');
    S.ents.length = 0;
    const mkKit = () => {
      const k = addEnt({
        type: 'kitchen',
        runs: [{ a: P(0, 0), b: P(3600, 0) }],
        cfg: kitDefaults(),
        mods: [],
        layer: ensureLayer('Мебель')
      });
      kitAutofill(k);
      return k;
    };
    const k = mkKit();
    const kb = () => {
      const mb = MB();
      kitBuild(k, mb);
      return mb.meshes();
    };
    ok(kb().length > 5 && legs(kb()).nz === 0, 'the model is not loaded: the kitchen builds, no legs');
    const mkCab = () => addEnt({ type: 'cab', p: P(5000, 300), rot: 0, cfg: { ...cbDefaults('bedside') }, layer: 'Мебель' });
    const cab = mkCab();
    const cabMeshes = () => {
      const mb = MB();
      cabBuild(cab.cfg, mb, cabParts ? cabParts(cab.cfg) : { parts: [] });
      return mb.meshes();
    };
    // --- 3. load the model
    libModelInject('kleg-100', kmbDecode(ab(bm.rawBuf)));
    // the kitchen: the number of the legs = the bill (4 per module, 6 from 900 mm)
    const lo = kitLayout(k).items.filter(it => it.row === 'low' && !it.m.parts && !kmFS(it.m.kind));
    const expect = lo.reduce((a, it) => a + (+it.m.w > 900 ? 6 : 4), 0);
    const K1 = legs(kb());
    ok(lo.length > 2 && K1.n === expect, `kitchen legs ${K1.n} vs bill ${expect}`);
    near(K1.zmin, 0, 0.01, 'the sole stands on the clean floor');
    near(K1.zmax, k.cfg.legs, 0.3, 'the plate is under the bottom of the carcass');
    // the height of the plinth is taken from the parameter: 100 → 150 and → 70 (above the travel the stud is stretched as is, below it the sleeve rests on the sole)
    for (const h of [150, 70, 100]) {
      k.cfg.legs = h;
      const r = legs(kb());
      near(r.zmax, Math.min(Math.max(h, L.min), L.max), 0.3, 'plate at ' + h + ' (inside the travel min…max: the stud is not stretched above max)');
      near(r.zmin, 0, 0.01, 'sole at ' + h);
      ok(r.n === expect, 'same number of legs at ' + h);
    }
    // --- 4. the casework on legs: the rack / chest of drawers on legs
    sample('modern');
    S.ents.length = 0;
    const arr = [];
    const t = cwCreate([{ a: P(500, 300), b: P(1500, 300) }], 'tumba', x => (arr.push(x), (x.id = S.nextId++), S.ents.push(x), x));
    ok(t.cfg.base === 'legs', 'tumba stands on legs');
    const G = cwGeom(t);
    const T0 = legs(cwMeshes(t));
    ok(T0.n === G.secs.reduce((a, s) => a + (s.w > 900 ? 6 : 4), 0), 'tumba legs ' + T0.n);
    near(T0.zmax, G.zb, 0.3, 'plate under the bottom of the tumba');
    // the bill is as before
    const H = cwHardware(t, G, cwUnits(t, G));
    const rows = [...(H.values ? H.values() : H)].map(r => r.n || r.name || r[0]).join('|');
    ok(/Опора регулируемая Häfele 100–150 мм/.test(JSON.stringify([...(H.values ? H.values() : H)])), 'bill row of the leg is as before: ' + rows.slice(0, 80));
    // --- 5. the cabinet on legs
    const C = legs(cabMeshes());
    ok(C.n === 4, 'bedside cabinet: 4 legs ' + C.n);
    near(C.zmin, 0, 0.01, 'cab: sole on the floor');
    near(C.zmax, 100, 0.3, 'cab: plate at 100');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.message);
  }
})();
