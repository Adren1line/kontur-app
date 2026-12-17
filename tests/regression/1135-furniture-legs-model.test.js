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
    sample('modern');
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
    const LR = libModelDef('furniture', 'leg').meta.leg;
    ok(LR.use[0] === 89 && LR.use[1] === LR.max && LR.max > 130 && LR.max < 132, 'travel: use ' + LR.use + ' max ' + LR.max);
    for (const plH of [100, 130, 89, 70, 150]) {
      w.cfg.plH = plH;
      const G = cwGeom(w);
      const L = legs(cwMeshes(w));
      const bill = JSON.stringify([...cwHardware(w, G, cwUnits(w, G))]);
      const q = G.secs.reduce((a, s) => a + (s.w > 900 ? 6 : 4), 0);
      ok(G.secs.length > 1, 'sections ' + G.secs.length);
      ok(L.n === q, `legs ${L.n} vs ${q} at ${plH}`);
      ok(/Опора регулируемая Häfele 100–150 мм/.test(bill), 'bill row');
      near(L.zmin, 0, 0.01, 'sole on the floor');
      near(L.zmax, Math.min(Math.max(G.zb, LR.min), LR.max), 0.5, 'plate under the bottom ' + plH + ' zb ' + G.zb);
    }
    // the leg is picked by the range of the data (meta.leg.use); outside the range there is the nearest record (no other one yet): the leg at the end of its travel
    ok(hwLegPick(60).id === 'kleg-100' && hwLegPick(100).id === 'kleg-100' && hwLegPick(200).id === 'kleg-100', 'pick by range');
    ok(hwLegRange(100) && !hwLegRange(100).low && !hwLegRange(100).high, '100 is in the travel');
    ok(hwLegRange(88.9).low && !hwLegRange(89).low && !hwLegRange(131.4).high && hwLegRange(131.5).high, 'thresholds 89 and max');
    // above max the stud is not stretched: 150 and 200 look the same (the leg stands at max, the gap is open)
    w.cfg.plH = 150;
    const z150 = legs(cwMeshes(w)).zmax;
    w.cfg.plH = 200;
    near(legs(cwMeshes(w)).zmax, z150, 0.01, 'the leg is the same at 150 and 200');
    near(z150, LR.max, 0.5, 'and stands at max');
    // the remarks of the furniture check (info)
    const note = h => {
      w.cfg.plH = h;
      return cwChecks(w).filter(c => c[0] === 'info' && /ножк/.test(c[1])).map(c => c[1]);
    };
    ok(note(100).length === 0 && note(89).length === 0 && note(131).length === 0, 'no remark inside the travel');
    ok(/ниже хода ножки \(89–131,4 мм\): нужна низкая ножка/.test(note(80)[0] || ''), 'low: ' + note(80));
    ok(/Цоколь 150 мм выше хода ножки \(131,4 мм\)/.test(note(150)[0] || ''), 'high: ' + note(150));
    w.cfg.base = 'plinth';
    w.cfg.plH = 80;
    ok(cwChecks(w).every(c => !/ножк/.test(c[1])), 'the plinth box has no remark about legs');
    w.cfg.base = 'legs';
    // the plinth box (an old project keeps its base in cfg): no model legs; the conventional levelling feet = the bill row «Регулятор (подпятник)»
    w.cfg.base = 'plinth';
    w.cfg.plH = 80;
    ok(legs(cwMeshes(w)).nz === 0, 'plinth box: no legs');
    const feet = ms => {
      const cells = [];
      let zmin = 1e9,
        zmax = -1e9,
        nz = 0;
      for (const m of ms.filter(m => m.tag === 'Подпятник (условная графика)'))
        for (let i = 0; i < m.pos.length; i += 3) {
          nz++;
          zmin = Math.min(zmin, m.pos[i + 2]);
          zmax = Math.max(zmax, m.pos[i + 2]);
          if (m.pos[i + 2] < 0.5 && !cells.some(q => Math.hypot(q[0] - m.pos[i], q[1] - m.pos[i + 1]) < 40)) cells.push([m.pos[i], m.pos[i + 1]]);
        }
      return { n: cells.length, zmin, zmax, nz };
    };
    const Gp = cwGeom(w),
      rowP = [...cwHardware(w, Gp, cwUnits(w, Gp))].find(r => /Регулятор \(подпятник\)/.test(r.n));
    ok(rowP && rowP.q === Gp.secs.length * 4, 'plinth bill row: ' + JSON.stringify(rowP));
    const FP = feet(cwMeshes(w));
    ok(FP.n === rowP.q, `feet ${FP.n} vs bill ${rowP.q}`);
    near(FP.zmin, 0, 0.01, 'foot on the floor');
    near(FP.zmax, Gp.zb, 0.01, 'the screw up to the bottom');
    ok(!cwMeshes(w).some(m => /регулируемая 100 мм/.test(m.tag || '')), 'no leg models in the plinth box');
    // the feet are not in the legs base, the legs are not in the floor / hang bases
    w.cfg.base = 'legs';
    ok(feet(cwMeshes(w)).nz === 0, 'legs base: no conventional feet');
    // templates: a NEW product stands on legs (plH stays 80), the stored project keeps its base
    for (const kind of ['wardrobe', 'coupe', 'niche', 'hall', 'walkin', 'library']) {
      const n = mk(kind, 2900);
      ok(n.cfg.base === 'legs' && n.cfg.plH === 80, kind + ' template: ' + n.cfg.base + ' ' + n.cfg.plH);
      const Gn = cwGeom(n),
        bill = [...cwHardware(n, Gn, cwUnits(n, Gn))].map(r => r.n + ':' + r.q).join('|');
      ok(/Опора регулируемая Häfele 100–150 мм[^|]*:\d+/.test(bill) && !/подпятник/.test(bill), kind + ' bill: legs, no feet');
      ok(legs(cwMeshes(n)).n === Gn.secs.reduce((a, q) => a + (q.w > 900 ? 6 : 4), 0), kind + ' legs by the bill');
    }
    const old = JSON.parse(JSON.stringify(w));
    old.cfg.base = 'plinth';
    old.cfg.plH = 80;
    ok(cwGeom(old).zb === 80 && feet(cwMeshes(old)).n === cwGeom(old).secs.length * 4, 'a stored plinth project builds as before');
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
