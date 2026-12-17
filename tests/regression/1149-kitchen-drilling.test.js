// fq7: the kitchen carcass is a list of parts (kitUnit: sides, bottom, roof / rails, back, shelves — the same list as the cutting list and the drawings) with the drilling of the cabinets:
// the confirmats of the 3D = the confirmat holes of the drilling = the confirmats of the bill of the kitchen = the drawing set; the panels of the carcass keep their sizes.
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
    const M = require(path.join(ROOT, 'tools', 'gen-confirmat.js')).buildAll();
    const per = M['confirmat-7x50'].sol[0].T.length * 3;
    const row = (rows, re) => rows.filter(r => re.test(r.n || r[0])).reduce((a, r) => a + (r.q != null ? r.q : r[1]), 0);
    window.__legacySample = false;
    sample('modern');
    S.ents.length = 0;
    const k = addEnt({ type: 'kitchen', runs: [{ a: P(0, 3000), b: P(3600, 3000) }], cfg: kitDefaults(), mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(k);
    const c = k.cfg,
      L = kitLayout(k);
    // --- the parts of the carcass: the sizes of the panels are those that the kitchen drew before (the sides, the bottom, the rails or the roof, the back)
    let nUnits = 0;
    for (const it of L.items) {
      const m = it.m,
        kk = m.kind;
      if (kk === 'gap' || kk === 'wgap' || m.parts || (KM[kk] && KM[kk].fs)) continue;
      const U = kitUnit(k, it, 1);
      if (U.nobuild) continue;
      nUnits++;
      const w = +m.w;
      const box = U.parts.filter(p => p.grp === 'Корпус' && p.box).map(p => p.box.map(v => Math.round(v * 10) / 10));
      const has = b => ok(box.some(x => x.every((v, i) => Math.abs(v - b[i]) < 0.11)), `module ${kk}: panel ${JSON.stringify(b)} in ${JSON.stringify(box)}`);
      if (it.row === 'low') {
        const cd = (it.r.depth || c.depth) - 40,
          H = it.tall ? c.wallZ + c.wallH - c.legs : c.baseH;
        has([0, 0, 0, 16, cd, H]);
        has([w - 16, 0, 0, w, cd, H]);
        has([16, 0, 0, w - 16, cd, 16]);
        if (it.tall) has([16, 0, H - 16, w - 16, cd, H]);
        else {
          has([16, cd - 100, H - 16, w - 16, cd, H]);
          has([16, 0, H - 16, w - 16, 100, H]);
        }
        ok(kk === 'b_sink' || box.some(x => Math.abs(x[1] + 3) < 0.11 && Math.abs(x[4]) < 0.11), kk + ': back panel');
      } else {
        const d = c.wallD,
          H = c.wallH;
        if (kk === 'w_hood') continue;
        has([0, 0, 0, 16, d, H]);
        has([w - 16, 0, 0, w, d, H]);
        has([16, 0, 0, w - 16, d, 16]);
        has([16, 0, H - 16, w - 16, d, H]);
        if (kk !== 'w_open') ok(box.some(x => Math.abs(x[1] + 3) < 0.11 && Math.abs(x[4]) < 0.11), kk + ': back panel');
      }
    }
    ok(nUnits >= 6, 'carcass modules ' + nUnits);
    // --- the drilling of the modules: confirmats, pins, Eurovint screws
    const D = kitDrill(k, L);
    ok(D.N.conf > 40 && D.N.pin > 0 && D.N.plates > 0 && D.N.run > 0, 'drilling ' + JSON.stringify(D.N));
    const heads = [...D.items.values()].reduce((a, U) => a + U.parts.reduce((b, p) => b + (p.holes || []).filter(h => h.k === 'conf' && h.thr).length, 0), 0);
    eq(heads, D.N.conf, 'head holes = the count of the drilling');
    // the bill of the kitchen = the drilling
    const hw = kitHardware(k);
    eq(row(hw, /^Конфирмат 7×50$/), D.N.conf, 'bill: confirmats');
    eq(row(hw, /^Заглушка конфирмата/), D.N.conf, 'bill: caps');
    eq(row(hw, /^Полкодержатель/), D.N.pin, 'bill: pins');
    eq(row(hw, /^Евровинт/), D.N.plates * 2 + D.N.run, 'bill: Eurovint');
    // the hinges of the bill = the cups of the drilling
    eq(row(hw, /Blum CLIP top/), D.N.cups, 'bill: hinges = cups ' + D.N.cups);
    // the drawing set (a drawing model of the kitchen) has the same
    const fm = furnModel('kitchen', k.id);
    eq(fm.drill.conf, D.N.conf, 'drawing set: confirmats');
    eq(row(fm.hw, /^Конфирмат 7×50$/), D.N.conf, 'drawing bill: confirmats');
    eq(row(fm.hw, /^Евровинт/), row(hw, /^Евровинт/), 'drawing bill: Eurovint');
    // the project specification has the rows
    // --- 3D: before the models are loaded no screws; then the screws = the head holes; the bores are cut near the camera
    const mb0 = MB();
    kitBuild(k, mb0);
    ok(!mb0.meshes().some(m => /Конфирмат \(сталь/.test(m.tag || '')), 'models not loaded: no confirmats');
    for (const r of libModelsOf('furniture', 'screw')) libModelInject(r.id, kmbDecode(ab(built.models.find(x => x.id === r.id).rawBuf)));
    const mb = MB();
    kitBuild(k, mb);
    const ms = mb.meshes();
    const nv = ms.filter(m => /Конфирмат \(сталь/.test(m.tag || '')).reduce((a, m) => a + m.pos.length / 3, 0);
    eq(Math.round(nv / per), D.N.conf, '3D: confirmats');
    const cv = ms.filter(m => /Заглушка конфирмата/.test(m.tag || '')).reduce((a, m) => a + m.pos.length / 3, 0);
    eq(Math.round(cv / (M['confirmat-cap-12'].sol[0].T.length * 3)), D.N.conf, '3D: caps');
    ok(ms.some(m => m.lod === 'n' && /Корпус нижний/.test(m.tag || '')) && ms.some(m => m.lod === 'f' && /Корпус нижний/.test(m.tag || '')), 'bored panels near, plain far');
    ok(ms.some(m => /Корпус навесной/.test(m.tag || '')), 'wall cabinets');
    // the panels keep their volume outwards (the sign of the volume of the plain far meshes is positive)
    const vol = a => {
      let v = 0;
      for (const m of a)
        for (let i = 0; i < m.pos.length; i += 9) {
          const p = m.pos;
          v += (p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6])) / 6;
        }
      return v;
    };
    ok(vol(ms.filter(m => m.lod === 'f' && /Корпус нижний/.test(m.tag || ''))) > 1e6, 'far panels: positive volume ' + vol(ms.filter(m => m.lod === 'f' && /Корпус нижний/.test(m.tag || ''))));
    // a kitchen with a corner run (the second wall) and a mirrored run: the panels are not turned inside out
    const k2 = addEnt({ type: 'kitchen', runs: [{ a: P(0, 6000), b: P(3000, 6000) }, { a: P(3000, 6000), b: P(3000, 9000) }], cfg: kitDefaults(), mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(k2);
    const mb2 = MB();
    kitBuild(k2, mb2);
    const m2 = mb2.meshes();
    const far = m2.filter(m => m.lod === 'f' && /Корпус (нижний|навесной)/.test(m.tag || ''));
    ok(far.length > 0 && vol(far) > 1e6, 'two runs: positive volume ' + vol(far));
    const D2 = kitDrill(k2);
    const nv2 = m2.filter(m => /Конфирмат \(сталь/.test(m.tag || '')).reduce((a, m) => a + m.pos.length / 3, 0);
    eq(Math.round(nv2 / per), D2.N.conf, 'two runs: confirmats of the 3D');
    // an open hood and an own module have no carcass of their own: no confirmats in the bill for them
    const k3 = addEnt({ type: 'kitchen', runs: [{ a: P(0, 12000), b: P(1200, 12000) }], cfg: kitDefaults(), mods: [{ id: 1, kind: 'w_hood', w: 600, hood: 'dome' }, { id: 2, kind: 'w_door', w: 600 }], layer: ensureLayer('Мебель') });
    const L3 = kitLayout(k3);
    const hoodIt = L3.items.find(it => it.m.kind === 'w_hood');
    if (hoodIt) {
      ok(kitUnit(k3, hoodIt, 1).nobuild, 'dome hood: no carcass');
      ok(!kitDrill(k3, L3).items.has(hoodIt), 'dome hood: not drilled');
    }
    console.log('INFO kitchen: confirmats ' + D.N.conf + ', pins ' + D.N.pin + ', cups ' + D.N.cups + ', Eurovint ' + (D.N.plates * 2 + D.N.run) + ', modules ' + nUnits + '; two runs ' + D2.N.conf);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
