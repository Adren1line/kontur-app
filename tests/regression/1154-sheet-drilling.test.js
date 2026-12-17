// fb10 (ADR-001, open item 1): an item of sheets (a cab with its own parts, sheet-furniture.js) takes its fasteners from the drilling like a carcass:
// the confirmats, caps, Eurovint screws, handle screws and shelf pins of the bill = the holes of the drilling = the screws and the bores of the 3D = the drawing set.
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
    const heads = R => R.parts.reduce((a, p) => a + (p.holes || []).filter(h => h.k === 'conf' && h.thr).length, 0);
    const cnt = (R, f) => R.parts.reduce((a, p) => a + (p.holes || []).filter(f).length, 0);
    const table = [];
    for (const [kind, extra] of [['tv', { handle: 'bar' }], ['drawers', { handle: 'knob' }], ['wall', { handle: 'bar', shelfFix: 'cam' }], ['mirror', {}], ['shelf', {}]]) {
      const cfg = { ...cbDefaults('commode'), own: true, w: 1200, h: kind === 'wall' || kind === 'mirror' ? 700 : 600, d: 400, ...extra };
      cfg.parts = sheetPreset(kind, cfg);
      const cb = addEnt({ type: 'cab', p: P(5000 + 1500 * S.ents.length, 300), rot: 0, cfg, layer: 'Мебель' });
      const R = cabParts(cb.cfg);
      const hw = cabHardware(cb.cfg, R);
      const D = cabDrill(cb.cfg, R);
      const hs = heads(R);
      eq(D.N.conf, hs, kind + ': drilling counts');
      eq(row(hw, /^Конфирмат 7×50$/), hs, kind + ': confirmats = head holes');
      eq(row(hw, /^Заглушка конфирмата/), hs, kind + ': caps');
      eq(row(hw, /^Евровинт/), D.N.plates * 2 + D.N.run, kind + ': Eurovint');
      eq(row(hw, /^Винт М4×25/), cnt(R, h => h.k === 'hdl'), kind + ': handle screws');
      const pins = cnt(R, h => h.k === 'pin' && !h.mn);
      if (cb.cfg.shelfFix === 'cam') {
        eq(row(hw, /^Полкодержатель эксцентриковый/), cnt(R, h => h.k === 'pin'), kind + ': eccentric supports');
        ok(!hw.some(r => /^Полкодержатель \(4 на полку\)|^Полкодержатель Häfele/.test(r[0])), kind + ': no plain pins');
      } else {
        eq(row(hw, /^Полкодержатель Häfele Ø5$/), pins, kind + ': pins = the pin holes');
        ok(!hw.some(r => /4 на полку/.test(r[0])), kind + ': the old formula row is gone');
      }
      ok(!hw.some(r => /^Конфирмат 7×50$/.test(r[0]) && r[1] === 0), kind + ': no empty rows');
      // the drawing set has the same rows
      const fm = furnModel('cab', cb.id);
      eq(row(fm.hw, /^Конфирмат 7×50$/), hs, kind + ': the drawing bill');
      eq(row(fm.hw, /^Евровинт/), row(hw, /^Евровинт/), kind + ': the drawing bill, Eurovint');
      // 3D: the screws = the head holes; the bores of the panels (the pins, the handle holes) are cut near the camera
      const mb = MB();
      cabBuild(cb.cfg, mb, R);
      const ms = mb.meshes();
      eq(Math.round(ms.filter(m => /Конфирмат \(сталь/.test(m.tag || '')).reduce((a, m) => a + m.pos.length / 3, 0) / per), hs, kind + ': screws of the 3D');
      // the panels are cut near the camera: the near mesh of a part with holes has more than the 12 triangles of a plain box
      if (D.N.pin || D.N.hdlScrews) ok(ms.some(m => m.lod === 'n' && m.pos.length / 3 > 36), kind + ': bores in the 3D');
      if (kind === 'wall') {
        const door = ms.filter(m => /^Дверь/.test(m.tag || '') && m.lod !== 'f');
        ok(door.reduce((a, m) => a + m.pos.length / 3, 0) > 36 * 4, 'the door is bored (handle holes, hinge cups, INSERTA)');
      }
      if (cb.cfg.handle && kind !== 'shelf' && kind !== 'mirror') ok(ms.some(m => m.tag === 'Ручки'), kind + ': the handle is drawn');
      table.push(`${kind}: confirmats ${hs}, pins ${pins}, Eurovint ${D.N.plates * 2 + D.N.run}, handle screws ${D.N.hdlScrews}`);
    }
    // the old projects open: an item of sheets without any hole data still gets its bill
    {
      const cfg = { ...cbDefaults('commode'), own: true, w: 900, h: 700, d: 350 };
      cfg.parts = sheetPreset('wall', cfg);
      const R = cabParts(cfg);
      ok(cabHardware(cfg, R).length > 3, 'a bill of a plain item');
    }
    // the shelves: more shelves → more pins (the count follows the geometry of the item, not the formula)
    {
      const cfg = { ...cbDefaults('commode'), own: true, w: 900, h: 900, d: 350 };
      cfg.parts = sheetPreset('wall', cfg);
      const n0 = row(cabHardware(cfg, cabParts(cfg)), /^Полкодержатель Häfele Ø5$/);
      cfg.parts.push({ id: 99, k: 'shelf', n: 'Полка', mat: 'ldsp', x: 16, y: 0, z: 200, w: 868, d: 330, h: 16 });
      const n1 = row(cabHardware(cfg, cabParts(cfg)), /^Полкодержатель Häfele Ø5$/);
      ok(n1 > n0 && n0 > 0, 'a shelf adds pins ' + n0 + ' → ' + n1);
    }
    console.log('INFO ' + table.join('; '));
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
