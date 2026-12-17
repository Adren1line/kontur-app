// fh6: the bill of the furniture (casework, cab modules, kitchen) is the same with and without the models of the library: the runners, the hinges and the plates of the
// kitchen are only the graphics (the rows of Häfele / Blum stay as they are); the checks give the same remarks.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    window.__legacySample = false;
    sample('modern');
    S.ents.length = 0;
    const w = cwCreate([{ a: P(0, 300), b: P(2300, 300) }], 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
    const t = cwCreate([{ a: P(0, 900), b: P(1200, 900) }], 'tumba', x => ((x.id = S.nextId++), S.ents.push(x), x));
    t.cfg.drawer = 'tandembox';
    const cb = addEnt({ type: 'cab', p: P(5000, 300), rot: 0, cfg: cbDefaults('commode'), layer: 'Мебель' });
    const k = addEnt({ type: 'kitchen', runs: [{ a: P(0, 3000), b: P(3600, 3000) }], cfg: kitDefaults(), mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(k);
    const snap = () => {
      const o = {};
      for (const e of [w, t]) {
        const G = cwGeom(e);
        o['cw' + e.id] = [JSON.stringify([...cwHardware(e, G, cwUnits(e, G)).values()]), JSON.stringify(cwChecks(e).map(c => c.msg || c.t || c))];
      }
      o.cab = JSON.stringify(cabHardware(cb.cfg, cabParts(cb.cfg)));
      o.kit = JSON.stringify(kitHardware(k)) + JSON.stringify(kitChecks(k).map(c => c.msg || c.t || c));
      return JSON.stringify(o);
    };
    const before = snap();
    ok(before.length > 200, 'bill rows: ' + before.length);
    for (const id of ['blum-tandem563-right-21in', 'blum-71m2580', 'blum-173h7100', 'blum-tandembox-antaro-m-nl450'])
      libModelInject(id, kmbDecode(ab(built.models.find(x => x.id === id).rawBuf)));
    cwMeshes(w);
    cwMeshes(t);
    const mb = MB();
    kitBuild(k, mb);
    ok(mb.meshes().some(m => /Tandem 563/.test(m.tag || '')), 'the kitchen draws the runner');
    ok(snap() === before, 'the bill and the checks are the same with the models loaded');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
  }
})();
