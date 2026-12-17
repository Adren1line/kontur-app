// fb10 (ADR-001, open items 2 and 3): a kitchen module of own parts (m.parts) is drilled like the rest — its holes are in the drawings, the 3D and the bill — and the fronts get
// the handle holes and the INSERTA holes of the drilling cut in 3D, the handle stands on the axes of the handle holes.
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
    for (const r of libModelsOf('furniture', 'screw')) libModelInject(r.id, kmbDecode(ab(built.models.find(x => x.id === r.id).rawBuf)));
    const k = addEnt({ type: 'kitchen', runs: [{ a: P(0, 3000), b: P(3600, 3000) }], cfg: kitDefaults(), mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(k);
    k.cfg.handle = 'bar';
    // the world points of the module frame
    const world = (it, x, y, z) => kitXF(it.r)(it.s0 + x, y, z);
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    /** is there a vertex of the meshes (tag by re) at the distance r0…r1 from C */
    const has = (ms, re, C, r0, r1) => {
      for (const m of ms) {
        if (re && !re.test(m.tag || '')) continue;
        for (let i = 0; i < m.pos.length; i += 3) {
          const d = dist([m.pos[i], m.pos[i + 1], m.pos[i + 2]], C);
          if (d >= r0 && d <= r1) return true;
        }
      }
      return false;
    };
    // --- 1. a module of the standard kitchen: the handle holes and the INSERTA holes of its fronts are in the 3D, the handle on the axes of the holes
    let L = kitLayout(k);
    let D = kitDrill(k, L);
    let msB = (() => {
      const mb = MB();
      kitBuild(k, mb);
      return mb.meshes();
    })();
    /** the centre of a hole of a part in the module frame (x along the module, y from the wall, z up; zb — the height of the zero of the unit) */
    const at = (p, h, zb) => {
      const g = pGeo(p),
        q = [0, 0, 0];
      q[g.aL] = g.lo[g.aL] + h.x;
      q[g.aW] = g.lo[g.aW] + h.y;
      q[g.at] = g.lo[g.at];
      return [q[0], q[1], q[2] + zb];
    };
    let nHdl = 0,
      nIns = 0;
    for (const [it, U] of D.items) {
      const zb = it.row === 'low' ? k.cfg.legs : k.cfg.wallZ;
      for (const p of U.parts.filter(p => p.grp === 'Фасады' && p.box))
        for (const h of p.holes || []) {
          if (h.k !== 'hdl' && h.k !== 'ins') continue;
          const q = at(p, h, zb),
            C = world(it, q[0], q[1], q[2]),
            r = h.d / 2;
          ok(has(msB, null, C, r - 0.06, r + 0.06), `${it.m.kind}: the ${h.k} hole Ø${h.d} of the front is cut in the 3D`);
          if (h.k === 'hdl') {
            nHdl++;
            // the handle stands on the axis of the hole: a vertex of the handle within the post
            ok(has(msB, /^Ручки/, world(it, q[0], p.box[4], q[2]), 0, 7.5), `${it.m.kind}: the handle on the axis of the hole`);
          } else nIns++;
        }
    }
    ok(nHdl >= 4 && nIns >= 4, 'holes found: handle ' + nHdl + ', INSERTA ' + nIns);
    // --- 2. a module of own parts: drilled, in the bill, in the 3D
    L = kitLayout(k);
    const it0 = L.items.find(it => it.row === 'low' && !it.tall && it.m.kind === 'b_door') || L.items.find(it => it.row === 'low' && !it.tall && it.m.kind !== 'gap' && !kmFS(it.m.kind));
    ok(it0, 'a base module');
    const before = kitDrill(k, kitLayout(k)).N.conf;
    const parts = kitModToParts(k, it0).filter(p => p.k !== 'front' && p.k !== 'tech');
    const cd = ((it0.r && it0.r.depth) || k.cfg.depth) - 40;
    parts.push({ id: 90, k: 'door', n: 'Дверь распашная', mat: 'front', x: 1.5, y: cd, z: k.cfg.legs + 1.5, w: +it0.m.w - 3, d: 18, h: k.cfg.baseH - 3, hinge: 'L' });
    it0.m.parts = parts;
    L = kitLayout(k);
    const it1 = L.items.find(it => it.m === it0.m);
    const U1 = kitUnit(k, it1, 1);
    ok(U1.custom && !U1.nobuild, 'a module of own parts is a custom unit, with a carcass');
    D = kitDrill(k, L);
    ok(D.items.has(it1), 'the module is drilled');
    const own = D.items.get(it1);
    const heads = own.parts.reduce((a, p) => a + (p.holes || []).filter(h => h.k === 'conf' && h.thr).length, 0);
    ok(heads >= 8, 'confirmats of the own module ' + heads);
    ok(own.parts.some(p => (p.holes || []).some(h => h.k === 'hdl')) && own.parts.some(p => (p.holes || []).some(h => h.k === 'cup')), 'the own door has the handle holes and the hinge cups');
    // the bill = the drilling of the whole kitchen (the own module included)
    const hw = kitHardware(k);
    eq(row(hw, /^Конфирмат 7×50$/), D.N.conf, 'bill: confirmats');
    eq(row(hw, /^Евровинт/), D.N.plates * 2 + D.N.run, 'bill: Eurovint');
    eq(row(hw, /^Винт М4×25/), D.N.hdlScrews, 'bill: handle screws');
    // the drawings: the same holes
    const fm = furnModel('kitchen', k.id);
    eq(fm.drill.conf, D.N.conf, 'drawing set: confirmats');
    eq(row(fm.hw, /^Конфирмат 7×50$/), D.N.conf, 'drawing bill: confirmats');
    // 3D: the confirmats in the own module, the door bored, the handle on the axes
    const mb = MB();
    kitBuild(k, mb);
    const ms = mb.meshes();
    eq(Math.round(ms.filter(m => /Конфирмат \(сталь/.test(m.tag || '')).reduce((a, m) => a + m.pos.length / 3, 0) / per), D.N.conf, '3D: confirmats');
    const door = own.parts.find(p => p.grp === 'Фасады' && (p.holes || []).some(h => h.k === 'hdl'));
    for (const h of door.holes.filter(h => h.k === 'hdl' || h.k === 'ins' || h.k === 'cup')) {
      const q = at(door, h, 0),
        C = world(it1, q[0], q[1], q[2]),
        r = h.d / 2;
      ok(has(ms, null, C, r - 0.06, r + 0.06), `own door: the ${h.k} hole Ø${h.d} is cut`);
      if (h.k === 'hdl') ok(has(ms, /^Ручки/, world(it1, q[0], door.box[4], q[2]), 0, 7.5), 'own door: the handle on the axis of the hole');
    }
    ok(ms.some(m => m.tag === 'Ручки'), 'the handle of the own door is drawn');
    // the old data open: a module with parts but no handle (push-to-open) gets no handle holes
    k.cfg.handle = 'push';
    const Dp = kitDrill(k, kitLayout(k));
    ok(Dp.N.hdlScrews === 0, 'no handle: no handle holes');
    console.log('INFO standard fronts: handle holes ' + nHdl + ', INSERTA holes ' + nIns + '; own module: confirmats ' + heads + ' (of ' + D.N.conf + ', before ' + before + ')');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
