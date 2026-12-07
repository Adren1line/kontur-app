// fk4: the adjustable legs in the cabinet generator (casework: wardrobe etc., and the cab modules): the number and places of the legs = the rows of the bill
// («Опора регулируемая …»: 4 per section, from 900 mm 6), the height = the plinth (plH), the stud is stretched, the plinth box (base 'plinth') has no legs,
// the 3D cache key of the furniture (hwReady) counts the loaded leg model (before the fix the legs did not appear until another rebuild), an old project builds.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const legTag = m => /регулируемая 100 мм/.test(m.tag || '');
    const legs = ms => {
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
      return { n: cells.length, zmin, zmax, nz, cells };
    };
    window.__legacySample = false;
    sample('villa');
    S.ents.length = 0;
    const mk = (kind, b) => cwCreate([{ a: P(500, 300), b: P(b, 300) }], kind, x => ((x.id = S.nextId++), S.ents.push(x), x));
    const w = mk('wardrobe', 2900);
    // old project, the model is not loaded: builds, no legs
    w.cfg.base = 'legs';
    ok(cwMeshes(w).length > 5 && legs(cwMeshes(w)).nz === 0, 'no model: builds without legs');
    const k0 = hwReady();
    libModelInject('kleg-100', kmbDecode(ab(built.models.find(x => x.id === 'kleg-100').rawBuf)));
    ok(hwReady() === k0 + 1, 'hwReady counts the leg model: ' + k0 + ' → ' + hwReady());
    // legs: count = the bill, height = plinth
    for (const plH of [100, 150, 70]) {
      w.cfg.plH = plH;
      const G = cwGeom(w);
      const L = legs(cwMeshes(w));
      const bill = JSON.stringify([...cwHardware(w, G, cwUnits(w, G))]);
      const q = G.secs.reduce((a, s) => a + (s.w > 900 ? 6 : 4), 0);
      ok(G.secs.length > 1, 'sections ' + G.secs.length);
      ok(L.n === q, `legs ${L.n} vs ${q} at ${plH}`);
      ok(/Опора регулируемая Häfele 100–150 мм/.test(bill), 'bill row');
      near(L.zmin, 0, 0.01, 'sole on the floor');
      near(L.zmax, Math.max(G.zb, libModelDef('furniture', 'leg').meta.leg.min), 0.5, 'plate under the bottom ' + plH + ' zb ' + G.zb);
    }
    // the plinth box: no legs
    w.cfg.base = 'plinth';
    ok(legs(cwMeshes(w)).nz === 0, 'plinth box: no legs');
    ok(/Регулятор \(подпятник\)/.test(JSON.stringify([...cwHardware(w, cwGeom(w), cwUnits(w, cwGeom(w)))])), 'plinth bill unchanged');
    // the cabinet module on legs
    const cab = cbDefaults('bedside');
    const mb = MB();
    cabBuild({ ...cab, legs: true }, mb, cabParts({ ...cab, legs: true }));
    const C = legs(mb.meshes());
    ok(C.n === 4, 'cab legs ' + C.n);
    near(C.zmax, 100, 0.3, 'cab plate');
    const mb2 = MB();
    cabBuild({ ...cab, legs: false }, mb2, cabParts({ ...cab, legs: false }));
    ok(legs(mb2.meshes()).nz === 0, 'cab without legs');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
