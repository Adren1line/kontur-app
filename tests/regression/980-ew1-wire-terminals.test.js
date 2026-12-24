// ew1, em1: the wires of the panel end in the wire windows of the devices (ports «terminal» of the library records, given by tools/sc-din.py); the ends do not wait for the models,
// the scheme, the wires and the specification of the devices do not change when they are loaded.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 500));
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const kinds = ['mcb1', 'mcb2', 'main2', 'mcb4', 'rcbo', 'imp', 'irel', 'ind', 'meter6', 'uzo'];
    const srcs = baker
      .findModels(path.join(ROOT, 'models', 'src'))
      .filter(k => kinds.some(q => dinModelOf(q, MODL[q].w).id === k.json.id));
    ok(srcs.length === 9, 'the models of the kinds: ' + srcs.length);
    const mk = (k, g) => ({ id: uid(), k, r: MODL[k].r, g: g || [], label: '' });
    // 1. the number of the points: poles × 2, the order of the poles, the data of a window
    for (const x of srcs) {
      const rec = libModelInfo(x.json.id);
      const k = kinds.find(q => dinModelOf(q, MODL[q].w).id === rec.id);
      const poles = modPoles(k, MODL[k].w);
      const T = rec.ports.filter(p => p.s === 'terminal');
      ok(T.length === poles * 2, `${rec.id}: ${T.length} terminal points, poles ${poles}`);
      for (let p = 0; p < poles; p++)
        for (const side of ['t', 'b']) {
          const q = T.find(a => a.pole === p && a.id[0] === side);
          ok(
            q && q.size[0] >= 3.5 && q.size[1] >= 3.5 && q.depth > 0 && Math.abs(q.dir[2]) === 1,
            `${rec.id}: the window ${side}${p}`
          );
          ok(side === 't' ? q.dir[2] === -1 : q.dir[2] === 1, 'the wire goes into the body');
        }
      for (let p = 1; p < poles; p++) ok(T.find(a => a.pole === p && a.id[0] === 't').p[1] !== undefined, 'order');
    }
    // 2. the old points before the loading, the windows after it; the scheme does not change
    S.x.panel.box = 0;
    S.x.panel.mods = kinds.map((k, i) => mk(k, [i + 1]));
    S.x.panel.mods.push(mk('nbus'), mk('pebus'));
    const L0 = panelLayout();
    const snap = () =>
      JSON.stringify([
        autoWires(L0).map(w => [w.a, w.b, w.c]),
        specRowsPriced()
          .filter(r => /Щит/.test(r.sec) && !/аконечник/.test(r.name))
          .map(r => r.name + r.q)
      ]);
    const before = snap();
    const E0 = JSON.stringify([...termEnds3D(L0)]);
    for (const x of srcs) libModelInject(x.json.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    const E1 = termEnds3D(L0);
    ok(JSON.stringify([...E1]) === E0, 'the ends do not wait for the models');
    let n = 0;
    for (const m of S.x.panel.mods) {
      if (m.k === 'nbus' || m.k === 'pebus') continue;
      const rec = dinModelOf(m.k, MODL[m.k].w);
      const it = L0.rowsL.flatMap(r => r.items).find(i => i.m === m);
      const X3 = L0.x0 + it.x * 17.5 - L0.W / 2,
        w = it.w * 17.5,
        kx = (w - 0.2) / rec.meta.w;
      const poles = modPoles(m.k, MODL[m.k].w);
      for (let p = 0; p < poles; p++)
        for (const side of ['t', 'b']) {
          const e = E1.get(`${m.id}|${p}|${side}`);
          const q = rec.ports.find(a => a.id === side + p),
            win = { x: q.p[0], y: q.p[1] };
          ok(e && e.w3, 'window point ' + m.k + p + side);
          ok(
            Math.abs(e.x - (X3 + 0.1 + win.x * kx)) <= 1,
            `${m.k} ${side}${p}: x ${e.x} vs window ${X3 + 0.1 + win.x * kx}`
          );
          ok(
            Math.abs(e.y - (70 + win.y - rec.meta.rail.y)) <= 1,
            `${m.k} ${side}${p}: y ${e.y} vs window ${70 + win.y - rec.meta.rail.y}`
          );
          ok(e.out === (side === 't' ? 1 : -1), 'the wire goes out of the window upwards for the top one');
          n++;
        }
    }
    ok(n >= 20, 'checked windows: ' + n);
    // the end of every wire at a device lies in the window box of its pole (±1 mm): the tip of the lug is the centre of the window
    const mb = MB();
    wires3D(mb, L0, 0, -96, 120);
    const fer = mb.meshes().filter(m => /^Наконечник втулочный/.test(m.tag || ''));
    ok(fer.length > 0, 'ferrules are built');
    const used = new Set();
    for (const w of panelLugs(L0)) if (w.kind === 'ferrule') used.add(w.key);
    const combed = new Set(panelCombRuns(L0).flatMap(c => c.ids));
    for (const key of used) {
      const e = { ...E1.get(key) };
      // em4: under a single-row comb the wire goes into the window before the pin
      if (e.out > 0 && combed.has(key.split('|')[0])) e.y -= COMB1.wire;
      if (e.front) continue; // a clamp taken from the face: the ferrule stands along the depth (test 1990)
      // the vertices of the ferrules round the window: their middle is the axis of the window (±1 mm)
      let sx = 0,
        sy = 0,
        c = 0,
        zl = 1e9,
        zh = -1e9;
      for (const m of fer)
        for (let i = 0; i < m.pos.length; i += 3)
          if (Math.abs(m.pos[i] - e.x) < 2.5 && Math.abs(m.pos[i + 1] - (e.y - 96)) < 2.5)
            ((sx += m.pos[i]),
              (sy += m.pos[i + 1]),
              c++,
              (zl = Math.min(zl, m.pos[i + 2])),
              (zh = Math.max(zh, m.pos[i + 2])));
      ok(
        c > 20 && Math.abs(sx / c - e.x) <= 1 && Math.abs(sy / c - (e.y - 96)) <= 1,
        `a ferrule on the axis of ${key}: ${c}`
      );
      ok(zl < e.z - 1 && zh > e.z + 1, `the sleeve goes through the face of the clamp ${key}: ${zl}…${zh} vs ${e.z}`);
    }
    ok(snap() === before, 'the scheme, the wires and the specification of the devices do not depend on the model');
    ok(panelMeshes({ z: 1700 }), 'builds');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
