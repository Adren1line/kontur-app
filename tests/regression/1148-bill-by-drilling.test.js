// fq7: the bill of the furniture counts the hardware by the fact: the number of the confirmats, caps, dowels, eccentrics, shelf supports and Eurovint screws in the bill of a casework item
// and of a cabinet module = the holes of the drilling (the drawings and the CSV) = the confirmats in the 3D. The owner: «по присадке их 60, а по спецификации считают 48».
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
    const mkw = (len, prod, fn) => {
      const w = cwCreate([{ a: P(0, 300), b: P(len, 300) }], prod, x => ((x.id = S.nextId++), S.ents.push(x), x));
      w.cfg.H = 2400;
      if (fn) fn(w.cfg);
      return w;
    };
    /** holes of the drilling of the parts by the kind (the drilling written to the parts by cwDrill / cabDrill) */
    const holes = (units, f) => units.reduce((a, u) => a + u.parts.reduce((b, p) => b + (p.holes || []).filter(f).length, 0), 0);
    const row = (rows, re) => rows.filter(r => re.test(r.n || r[0])).reduce((a, r) => a + (r.q != null ? r.q : r[1]), 0);
    for (const r of libModelsOf('furniture', 'screw')) libModelInject(r.id, kmbDecode(ab(built.models.find(x => x.id === r.id).rawBuf)));
    const recs = libModelsOf('furniture', 'screw');
    const M = require(path.join(ROOT, 'tools', 'gen-confirmat.js')).buildAll();
    const per = M['confirmat-7x50'].sol[0].T.length * 3;
    /** screws in the 3D of a casework item */
    const screws3 = w => cwMeshes(w).filter(m => /Конфирмат \(сталь/.test(m.tag || '')).reduce((a, m) => a + m.pos.length / 3, 0) / per;
    const table = [];
    // --- 1. the wardrobe 2400 × 1200 of the owner and its neighbours: the confirmats of the bill = the head holes of the drilling = the screws of the 3D
    for (const [len, nm] of [[2400, '2400'], [1200, '1200']]) {
      const w = mkw(len, 'wardrobe');
      const G = cwGeom(w),
        U = cwUnits(w, G);
      const hw = cwHardware(w, G, U);
      const heads = holes(U, h => h.k === 'conf' && h.thr);
      ok(heads > 20, 'confirmats in the drilling ' + heads);
      eq(row(hw, /^Конфирмат 7×50$/), heads, nm + ': confirmats of the bill = heads of the drilling');
      eq(row(hw, /^Заглушка конфирмата/), heads, nm + ': caps');
      eq(Math.round(screws3(w)), heads, nm + ': screws of the 3D');
      eq(furnModel('casework', w.id).drill.conf, heads, nm + ': the drawing set');
      // the shelf pins: the holes of the pins of the loose shelves
      eq(row(hw, /^Полкодержатель Häfele/), holes(U, h => h.k === 'pin' && !h.mn), nm + ': shelf pins');
      // the screws of the plates and the runners (the drawing set row = the bill row)
      const plates = holes(U, h => h.k === 'plate'),
        runs = holes(U, h => h.k === 'run');
      eq(row(hw, /^Евровинт/), plates + runs, nm + ': Eurovint screws ' + plates + ' + ' + runs);
      eq(row(furnModel('casework', w.id).hw, /^Конфирмат 7×50$/), heads, nm + ': the drawing bill');
      table.push(`${nm}: confirmats ${heads}, Eurovint ${plates + runs}, pins ${row(hw, /^Полкодержатель Häfele/)}`);
    }
    // --- 2. the eccentric supports of the shelves (cfg.shelfFix): the supports and the screws of the bill = the pin holes of the drilling
    for (const fix of ['cam', 'housing']) {
      const w = mkw(2400, 'wardrobe', c => (c.shelfFix = fix));
      const G = cwGeom(w),
        U = cwUnits(w, G);
      const hw = cwHardware(w, G, U);
      const n = holes(U, h => h.k === 'pin' && !h.mn);
      ok(n > 8, fix + ': pin holes ' + n);
      eq(row(hw, /^Полкодержатель эксцентриковый/), n, fix + ': supports');
      eq(row(hw, fix === 'cam' ? /^Шток к полкодержателю/ : /^Штифт-винт/), n, fix + ': screws');
      ok(!hw.some(h => /^Полкодержатель Häfele/.test(h.n)), fix + ': no plain pins in the bill');
    }
    // --- 3. the eccentric joint (cfg.join = minifix): the eccentrics, the studs, the caps and the dowels are in the bill by the drilling
    {
      const w = mkw(2400, 'wardrobe', c => (c.join = 'minifix'));
      const G = cwGeom(w),
        U = cwUnits(w, G);
      const hw = cwHardware(w, G, U);
      const cam = holes(U, h => h.k === 'cam' && h.d === 15),
        dow = holes(U, h => h.k === 'dowel' && h.f !== 'E');
      ok(cam > 20 && dow > 20, 'minifix holes ' + cam + ' / ' + dow);
      eq(row(hw, /^Эксцентрик Minifix/), cam, 'minifix: eccentrics');
      eq(row(hw, /^Шток эксцентрика/), cam, 'minifix: studs');
      eq(row(hw, /^Заглушка эксцентрика/), cam, 'minifix: caps');
      eq(row(hw, /^Шкант 8×30/), dow, 'minifix: dowels');
      ok(!hw.some(h => /^Конфирмат/.test(h.n)), 'minifix: no confirmats in the bill');
      table.push(`minifix: eccentrics ${cam}, dowels ${dow}`);
    }
    // --- 4. modules (a carcass per section) and the product with shoe shelves (the holders of their own): the pins are not counted twice
    {
      const w = mkw(2400, 'wardrobe', c => (c.build = 'modules'));
      const G = cwGeom(w),
        U = cwUnits(w, G);
      const hwm = cwHardware(w, G, U); // the bill drills the parts of U
      const heads = holes(U, h => h.k === 'conf' && h.thr);
      eq(row(hwm, /^Конфирмат 7×50$/), heads, 'modules: confirmats');
      const h = mkw(2400, 'hall');
      const Gh = cwGeom(h),
        Uh = cwUnits(h, Gh);
      const hwh = cwHardware(h, Gh, Uh);
      const allPins = holes(Uh, x => x.k === 'pin' && !x.mn);
      const shoe = row(hwh, /^Полкодержатель наклонный/);
      eq(row(hwh, /^Полкодержатель Häfele/) + shoe * 2, allPins, 'hall: plain pins + 2 per pair of the shoe holders = the pin holes');
      eq(row(hwh, /^Конфирмат 7×50$/), holes(Uh, x => x.k === 'conf' && x.thr), 'hall: confirmats');
    }
    // --- 5. the cabinet module: the bill = the drilling = the 3D
    for (const kind of ['wardrobe', 'commode']) {
      const cb = addEnt({ type: 'cab', p: P(5000, 300), rot: 0, cfg: cbDefaults(kind), layer: 'Мебель' });
      const R = cabParts(cb.cfg);
      const hw = cabHardware(cb.cfg, R);
      const D = cabDrill(cb.cfg, R);
      const heads = R.parts.reduce((a, p) => a + (p.holes || []).filter(h => h.k === 'conf' && h.thr).length, 0);
      ok(heads > 8 && heads === D.N.conf, kind + ': the cab drilling ' + heads);
      eq(row(hw, /^Конфирмат 7×50$/), heads, kind + ': confirmats of the module');
      eq(row(hw, /^Заглушка конфирмата/), heads, kind + ': caps of the module');
      const mb = MB();
      cabBuild(cb.cfg, mb, R);
      eq(Math.round(mb.meshes().filter(m => /Конфирмат \(сталь/.test(m.tag || '')).reduce((a, m) => a + m.pos.length / 3, 0) / per), heads, kind + ': screws of the 3D');
      const fm = furnModel('cab', cb.id);
      eq(row(fm.hw, /^Конфирмат 7×50$/), heads, kind + ': the drawing bill');
      eq(row(fm.hw, /^Евровинт/), row(hw, /^Евровинт/), kind + ': Eurovint');
      table.push(`${kind}: confirmats ${heads}`);
    }
    // --- 6. the product spec of the project lists the same rows
    {
      S.ents.length = 0;
      const w = mkw(2400, 'wardrobe');
      const G = cwGeom(w),
        U = cwUnits(w, G);
      cwHardware(w, G, U);
      const heads = holes(U, h => h.k === 'conf' && h.thr);
      const sp = typeof buildSpec === 'function' ? buildSpec() : null;
      if (sp) {
        const all = JSON.stringify(sp);
        ok(all.includes('Конфирмат 7×50'), 'the spec of the project has the confirmat row');
        ok(!all.includes('Конфирмат 7×50 (+ заглушки)'), 'the old row is gone');
      }
      console.log('INFO ' + table.join('; ') + '; heads of the last ' + heads);
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
