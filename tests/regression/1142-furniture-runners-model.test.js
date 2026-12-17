// fh6: the Blum runner from the library (Tandem 563, tools/gen-blum.js: parts cab / mid / drw) stands under every drawer: casework (drawers, inner drawers),
// the cab modules, the kitchen; the rail stays, the middle rail goes half of the travel (group gid + 'M', open-anim.js oaSubs), the carriage goes with the drawer
// (the whole travel); all of it is hardware (mesh.hw: the x-ray keeps it); the kitchen has the CLIP hinges of the library and the door goes by the hinge; the model
// is stretched to NL between 100 and 500 mm of the rail (a convention); until the file is loaded nothing is drawn (an old project builds). The hardware of the
// furniture that was not marked (the feet of the plinth box) is marked now.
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
    const load = id => {
      const m = built.models.find(x => x.id === id);
      ok(m, 'baked ' + id);
      libModelInject(id, kmbDecode(ab(m.rawBuf)));
    };
    const bb = a => {
      const r = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] };
      for (const m of a)
        for (let i = 0; i < m.pos.length; i += 3)
          for (let k = 0; k < 3; k++) {
            r.lo[k] = Math.min(r.lo[k], m.pos[i + k]);
            r.hi[k] = Math.max(r.hi[k], m.pos[i + k]);
          }
      return r;
    };
    const RN = /Tandem 563/;
    const runners = ms => ms.filter(m => RN.test(m.tag || ''));
    // --- 1. the record: the parts and the data
    const rec = hwRunnerPick();
    ok(rec && rec.art === 'Tandem 563 Right 21in', 'the runner record with parts');
    ok(rec.meta.roles.cab && rec.meta.roles.mid && rec.meta.roles.drw && rec.meta.nlModel === 533.4, 'roles and the NL of the model');
    ok(built.models.find(x => x.id === rec.id).rawBuf.length < 600000, 'the model ≤ 0,6 MB');
    ok(!hwRunnerModel(), 'not loaded: no model');
    // --- 2. casework: before the load nothing, after — runners by the parts
    window.__legacySample = false;
    sample('modern');
    S.ents.length = 0;
    const mk = (kind, b, cfg) => {
      const e = cwCreate([{ a: P(0, 300), b: P(b, 300) }], kind, x => ((x.id = S.nextId++), S.ents.push(x), x));
      Object.assign(e.cfg, cfg || {});
      return e;
    };
    const e = mk('tumba', 1200, { drawer: 'tandembox' });
    const k0 = hwReady();
    ok(runners(cwMeshes(e)).length === 0, 'model not loaded: no runners');
    load(rec.id);
    ok(hwReady() === k0 + 1, 'hwReady counts the runner model');
    ok(hwRunnerModel(), 'loaded');
    const A = { anim: true };
    const ms = cwMeshes(e, A);
    const drw = A.moves.filter(m => m.kind === 'drawer');
    ok(drw.length >= 4, 'drawers move: ' + drw.length);
    ok(drw.every(m => m.sub && m.sub[0].grp === m.gid + 'M'), 'every drawer has a middle-rail group');
    for (const m of drw) {
      const g = ms.filter(q => q.grp === m.gid && RN.test(q.tag || '')),
        mid = ms.filter(q => q.grp === m.gid + 'M');
      ok(g.length && g.every(q => q.hw) && /кареточная/.test(g[0].tag), 'carriage in the group of the drawer: ' + m.gid);
      ok(mid.length && mid.every(q => q.hw && /средняя/.test(q.tag)), 'middle rail in its own group: ' + m.gid);
      const M1 = oaMatrix(m, 1),
        M2 = oaMatrix({ gid: m.sub[0].grp, base: m.base, local: m.sub[0].local }, 1);
      const s1 = Math.hypot(M1[3], M1[7], M1[11]),
        s2 = Math.hypot(M2[3], M2[7], M2[11]);
      near(s2 * 2, s1, 1e-6, 'the middle rail goes half of the travel of the drawer');
      ok(s1 > 100, 'travel ' + s1);
    }
    const cab = ms.filter(q => !q.grp && RN.test(q.tag || ''));
    ok(cab.length && cab.every(q => q.hw && /корпусная/.test(q.tag)), 'the rails stay on the carcass');
    // two runners (left and right) per drawer: the carriage meshes of one group span the width of the drawer
    const w0 = bb(ms.filter(q => q.grp === drw[0].gid && RN.test(q.tag || '')));
    const width = w0.hi[0] - w0.lo[0];
    ok(width > 300 && width < 700, 'two carriages on the sides: ' + width);
    // static view with the open drawers (cfg.showOpen): the middle rail between the rail and the carriage
    e.cfg.showOpen = true;
    const so = cwMeshes(e);
    const yc = a => (bb(a).lo[1] + bb(a).hi[1]) / 2;
    const ycab = yc(so.filter(q => RN.test(q.tag || '') && /корпусная/.test(q.tag))),
      ymid = yc(so.filter(q => /средняя/.test(q.tag || ''))),
      ydrw = yc(so.filter(q => /кареточная/.test(q.tag || '')));
    ok(ycab < ymid && ymid < ydrw, `open: rail ${ycab.toFixed(0)} < middle ${ymid.toFixed(0)} < carriage ${ydrw.toFixed(0)}`);
    e.cfg.showOpen = false;
    // --- 3. the other systems and the inner drawers
    const e2 = mk('tumba', 1200, { drawer: 'legrabox' });
    ok(runners(cwMeshes(e2)).length > 0, 'LEGRABOX drawers have the runner too (the nearest model, a convention)');
    const wd = mk('wardrobe', 2300, {});
    const Aw = { anim: true };
    const mw = cwMeshes(wd, Aw);
    const inner = Aw.moves.filter(m => m.inner);
    if (inner.length) {
      ok(inner.every(m => m.sub && mw.some(q => q.grp === m.gid + 'M' && q.hw)), 'inner drawers: the middle rail group');
    }
    // --- 4. the length: the model is stretched between 100 and 500 mm of the rail
    const lenOf = nl => {
      const a = MB(),
        b = MB(),
        c = MB();
      hwPutRunners(a, b, c, hwRunnerModel(), { xa: 0, xb: 400, y0: 0, z0: 0, nl });
      const r = bb([...a.meshes(), ...b.meshes(), ...c.meshes()]);
      return r.hi[1] - r.lo[1];
    };
    near(lenOf(533.4) - lenOf(400), 133.4, 0.5, 'the length follows NL (533 → 400)');
    near(lenOf(300) - lenOf(270), 30, 0.5, 'the length follows NL (270 → 300)');
    // --- 5. the cab modules are checked in the browser (1143: three.js groups)
    // --- 6. the kitchen: hinges and runners from the library
    S.ents.length = 0;
    const kk0 = addEnt({ type: 'kitchen', runs: [{ a: P(0, 0), b: P(3600, 0) }], cfg: kitDefaults(), mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(kk0);
    const tris = (k_, grpRe) => {
      const m_ = MB();
      kitBuild(k_, m_, { anim: true });
      let n = 0;
      for (const q of m_.meshes()) if (!q.hw && q.grp && grpRe.test(q.grp)) n += q.pos.length / 9;
      return n;
    };
    const doorGrp = /^k/;
    const trisOld = tris(kk0, doorGrp);
    const boxOld = (() => {
      const m_ = MB();
      kitBuild(kk0, m_, { anim: true });
      return m_.meshes().filter(q => /Ящик \(корпус выдвижной\)/.test(q.tag || '')).length;
    })();
    ok(boxOld > 0, 'before the models: the plain grey box of the drawer in the animation');
    for (const id of ['blum-71m2580', 'blum-173h7100']) load(id);
    ok(tris(kk0, doorGrp) > trisOld, 'hinge cups: round pockets in the doors of the kitchen (more triangles): ' + trisOld + ' → ' + tris(kk0, doorGrp));
    for (const r of libModelsOf('furniture', 'drawer')) load(r.id);
    S.ents.length = 0;
    const k = addEnt({ type: 'kitchen', runs: [{ a: P(0, 0), b: P(3600, 0) }], cfg: kitDefaults(), mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(k);
    const Ak = { anim: true };
    const mbk = MB();
    kitBuild(k, mbk, Ak);
    const kms = mbk.meshes();
    const kd = Ak.moves.filter(m => m.kind === 'drawer');
    const ms_hi = m => kms.some(q => q.grp === m.gid && /TANDEMBOX/.test(q.tag || '')) || !kms.some(q => q.grp === m.gid && /Ящик \(корпус выдвижной\)/.test(q.tag || ''));
    ok(kd.length >= 2 && kd.every(m => m.sub), 'kitchen drawers: middle-rail groups ' + kd.length);
    for (const m of kd) {
      ok(kms.some(q => q.grp === m.gid && RN.test(q.tag || '') && q.hw), 'kitchen carriage ' + m.gid);
      ok(kms.some(q => q.grp === m.gid + 'M' && q.hw), 'kitchen middle rail ' + m.gid);
    }
    ok(kms.some(q => !q.grp && RN.test(q.tag || '') && q.hw), 'kitchen rails on the carcass');
    // fr1: the model box (94,2 mm) stands on the carriage: a front lower than HW_BOX_UP + 94,2 + HW_BOX_GAP keeps the grey box with the height the front allows
    const lowDr = kitLayout(k).items.reduce((n, it) => n + kitFrontsOf(k, it).filter(f => f.kind === 'drawer' && !hwBoxFits(hwDrawerModel(450), f.z1 - f.z0)).length, 0);
    ok(kms.filter(q => /Ящик \(корпус выдвижной\)/.test(q.tag || '')).length <= lowDr * 4, 'the grey boxes are replaced by the model (but the low fronts: ' + lowDr + ')');
    for (const m of kd.filter(m => ms_hi(m))) ok(kms.some(q => q.grp === m.gid && /TANDEMBOX/.test(q.tag || '') && q.hw), 'kitchen TANDEMBOX antaro in the group of the drawer ' + m.gid);
    const kdoors = Ak.moves.filter(m => m.kind === 'door');
    ok(kdoors.length >= 2, 'kitchen doors ' + kdoors.length);
    ok(kdoors.every(m => m.links && m.ang), 'kitchen doors go by their hinges (links by the angle)');
    ok(kms.some(q => /петля|CLIP/i.test(q.tag || '') && q.grp && q.hw), 'hinge cups ride with the doors');
    ok(kms.some(q => /ответная планка/i.test(q.tag || '') && !q.grp && q.hw), 'plates stay on the panels');
    // the same door by its hinge: 95° at u = 1 is not a plain turn about the edge any more (the cup moves with the four-bar)
    const M1 = oaMatrix(kdoors[0], 1);
    ok(Math.abs(M1[3]) + Math.abs(M1[7]) > 1, 'the door by the hinge has a shift');
    // the kitchen without the library models (an old project): builds as before
    // --- 7. the feet of the plinth box are marked as hardware
    const e4 = mk('wardrobe', 2300, { base: 'plinth' });
    const fm = cwMeshes(e4).filter(q => /Подпятник/.test(q.tag || ''));
    ok(fm.length && fm.every(q => q.hw), 'the feet are hardware: ' + fm.length);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
  }
})();
