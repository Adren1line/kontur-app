// fe5: the default does not change. A casework item without cfg.shelfFix (an old project) and with shelfFix '' has the same bill, the same drilling (every hole), the same
// checks and the same 3D (vertex for vertex) as before, with the models of the supports loaded or not; a stored project keeps the choice (JSON); the choice of a view
// changes only the supports (the carcass meshes are the same; fc6: but for the bored near panels).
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
    const w = cwCreate([{ a: P(500, 300), b: P(2900, 300) }], 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
    ok(!('shelfFix' in w.cfg), 'a new product has no shelfFix key (the default is the pins)');
    const snap = () => {
      const G = cwGeom(w),
        U = cwUnits(w, G);
      const flat = U.flatMap(u => u.parts.map(p => ({ ...p, box: p.box && [p.box[0] + (u.S_ ? u.S_.b0 : 0), p.box[1], p.box[2], p.box[3] + (u.S_ ? u.S_.b0 : 0), p.box[4], p.box[5]] })));
      const N = drillUnit({ parts: flat }, {});
      const holes = flat.map(p => (p.holes || []).map(h => [h.k, h.f, Math.round(h.x), Math.round(h.y), h.d, h.dep].join(':')).join(','));
      const ms = cwMeshes(w);
      return JSON.stringify({
        bill: [...cwHardware(w, G, U)],
        checks: cwChecks(w, G),
        N,
        holes,
        ms: ms.map(m => [m.tag, m.pos.length, Array.from(m.pos).reduce((a, v) => a + v, 0).toFixed(2)])
      });
    };
    const a0 = snap();
    w.cfg.shelfFix = '';
    ok(snap() === a0, "shelfFix '' = no key");
    w.cfg.shelfFix = 'unknown';
    ok(snap() === a0, 'an unknown value = the pins');
    delete w.cfg.shelfFix;
    ok(JSON.parse(a0).N.pin > 0 && JSON.parse(a0).N.ecc === 0, 'the pins are drilled as before');
    for (const id of ['shelfecc-a-housing', 'shelfecc-a-pin', 'shelfecc-b-cam', 'shelfecc-b-rod']) libModelInject(id, kmbDecode(ab(built.models.find(x => x.id === id).rawBuf)));
    ok(snap() === a0, 'models loaded: the default is the same');
    // the choice only adds the supports: the carcass meshes (everything but the supports) are the same
    const isSup = m => /корпус \(пластик\)|Эксцентрик полкодержателя|Штифт-винт полкодержателя|Шток стяжки/.test(m.tag || '');
    // (fc6: the panels with the holes of the drilling are near-only meshes, lod 'n': the holes of the eccentrics change them; the plain far panels stay the same)
    const rest = m => !isSup(m) && m.lod !== 'n';
    const base = cwMeshes(w).filter(rest).length;
    for (const f of ['housing', 'cam']) {
      w.cfg.shelfFix = f;
      const ms = cwMeshes(w);
      ok(ms.filter(isSup).length > 0 && ms.filter(rest).length === base, f + ': only the supports are added');
    }
    // the project file keeps the choice
    w.cfg.shelfFix = 'cam';
    const back = JSON.parse(JSON.stringify(w));
    ok(back.cfg.shelfFix === 'cam' && cwHardware(back).some(r => /Шток .* 44 мм/.test(r.n)), 'saved and restored');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
