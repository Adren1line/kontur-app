// fk3: the bill of materials does not change when the legs become the model: the rows «Опора регулируемая Häfele …» keep their names and quantities
// (kitchen 4 per base unit, 6 from 900 mm; cabinet 4; casework on legs 4 / 6 per section) with the model not loaded and loaded; the legs of the layout
// are the same places as the bill (the number of the models in the mesh = the quantity of the row for a cabinet).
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
    const k = addEnt({ type: 'kitchen', runs: [{ a: P(0, 0), b: P(3000, 0) }], cfg: kitDefaults(), mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(k);
    const rowsK = () =>
      JSON.stringify([...kitHardware(k)].filter(r => /Опора|Клипса цоколя/.test(JSON.stringify(r))));
    const cfg = cbDefaults('bedside');
    const rowsC = () => JSON.stringify(cabHardware(cfg, cabParts(cfg)).filter(r => /Опора/.test(r[0])));
    const k0 = rowsK(),
      c0 = rowsC();
    ok(/Häfele AXILO 100–150 мм/.test(k0) && /Опора регулируемая Häfele 100–150 мм/.test(c0), 'rows exist: ' + k0 + ' / ' + c0);
    ok(/\b4\b/.test(c0), 'the cabinet has 4 legs in the bill');
    libModelInject('kleg-100', kmbDecode(ab(built.models.find(x => x.id === 'kleg-100').rawBuf)));
    ok(rowsK() === k0 && rowsC() === c0, 'the bill does not depend on the model');
    // the record does not enter the bill under a name of its own
    ok(!/кухонная регулируемая/.test(k0 + c0), 'the model name is not in the bill');
    // the number of legs of a cabinet in the mesh = the bill
    const mb = MB();
    cabBuild({ ...cfg, legs: true }, mb, cabParts({ ...cfg, legs: true }));
    const cl = [];
    for (const m of mb.meshes().filter(m => /регулируемая 100 мм/.test(m.tag || '')))
      for (let i = 0; i < m.pos.length; i += 3)
        if (m.pos[i + 2] < 0.5 && !cl.some(q => Math.hypot(q[0] - m.pos[i], q[1] - m.pos[i + 1]) < 40)) cl.push([m.pos[i], m.pos[i + 1]]);
    ok(cl.length === 4, 'cabinet legs in the mesh: ' + cl.length);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.message);
  }
})();
