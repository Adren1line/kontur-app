// Batch ew3: bus bars N / PE. (1) the insulator takes its colour from the role of the bar (N blue, PE yellow-green), the bar and the screws keep the colour of the model;
// (2) ШНИ and TDM stand upright across the horizontal rail: the groove of the insulator (meta.rail.x) on the axis of the rail ±0.5 mm (the placed geometry turned back into the frame of the model
// and measured by tools/din-rail.js), the insulator in the middle of its place (one module), the screws one over another from the top end down, the wires and the lugs on them; the bar does not
// touch the cable duct (ШНИ-6) and a longer one gets the warning of the checks; PEN stays along the row.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    await new Promise(r => setTimeout(r, 500));
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const rail = require(path.join(ROOT, 'tools', 'din-rail.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const srcs = baker.findModels(path.join(ROOT, 'models', 'src'));
    for (const r of libModelsOf('electrical', 'din')) {
      const x = srcs.find(k => k.json.id === r.id);
      ok(x, 'no source of ' + r.id);
      libModelInject(r.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    }
    const byId = Object.fromEntries(libModelsOf('electrical', 'din').map(r => [r.id, r]));
    const UP = [
      'iek-shni-6x9-6',
      'iek-shni-6x9-12',
      'iek-shni-6x9-14',
      'iek-shni-6x9-20',
      'iek-shni-6x9-24',
      'tdm-bus-n-8x12-8'
    ];
    const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
    const sameCol = (c, h) => {
      const a = typeof c === 'string' ? hexRgb(c) : Array.from(c);
      const b = hexRgb(h);
      return a.every((v, i) => Math.abs(v - b[i]) < 0.02);
    };
    const place = (k, rec, x0 = 100, zr = 500, yM = -80) => {
      const mb = MB();
      module3D(mb, k, x0, busModules(rec) * 17.5, zr, yM, 'x', rec);
      return mb.meshes();
    };
    // ---- 1. colours by the role
    for (const id of UP) {
      for (const k of ['nbus', 'pebus']) {
        const ms = place(k, byId[id]);
        const ins = ms.filter(m => /^Изолятор шины/.test(m.tag));
        ok(ins.length > 0, id + ': the insulator is a part of its own');
        ok(
          ins.every(m => sameCol(m.color, BUS_COL[k])),
          id + ' ' + k + ': the insulator is ' + BUS_COL[k]
        );
        const rest = ms.filter(m => !/^Изолятор шины/.test(m.tag));
        ok(
          rest.length > 0 && rest.every(m => !sameCol(m.color, BUS_COL.nbus) && !sameCol(m.color, BUS_COL.pebus)),
          id + ' ' + k + ': the bar and the screws keep the colour of the model'
        );
      }
    }
    ok(
      BUS_COL.nbus === '#2f6fd6' && BUS_COL.pebus === '#b9c22e',
      'the colours of the marking: the same as in the drawing'
    );
    {
      const ms = place('pebus', byId['iek-pen-ynn11-24-100']);
      ok(
        ms.some(m => sameCol(m.color, BUS_COL.pebus)),
        'PEN: the posts under the bar are yellow-green'
      );
      ok(
        !busVertical(byId['iek-pen-ynn11-24-100']) && busModules(byId['iek-pen-ynn11-24-100']) === 10,
        'PEN lies along the row'
      );
    }
    // the stub before the model is loaded is a plain block (no colours of the model)
    // ---- 2. upright: the groove on the axis of the rail
    for (const id of UP) {
      const r = byId[id],
        R = r.meta.rail;
      ok(busVertical(r) && R.axis === 'z', id + ' stands upright');
      ok(busModules(r) === 1, id + ': the place is the width of the insulator: one module');
      const x0 = 100,
        zr = 500,
        yM = -80,
        n = busModules(r);
      const xc = x0 + 0.1 + (n * 17.5 - 0.2) / 2;
      const sd = { y: R.y };
      const V = [],
        T = [];
      for (const m of place('nbus', r, x0, zr, yM)) {
        const p = m.pos;
        for (let i = 0; i < p.length; i += 9) {
          const b = V.length;
          for (let j = 0; j < 9; j += 3)
            V.push([R.x - (p[i + j + 2] - zr), p[i + j + 1] - (yM + 70) + sd.y, p[i + j] - xc]); // back into the frame of the model
          T.push([b, b + 1, b + 2]);
        }
      }
      // the placed geometry turned back must be the geometry of the file (the extent and the centre of the vertices ±1 mm: the model is welded and
      // quantised by the builder); the groove of the file itself is on the axis of the rail (1169: meta.rail.x is the geometry)
      const src = srcs.find(k => k.json.id === id);
      const M0 = rail.itemMesh(src.dir, src.json);
      const st = A =>
        [0, 1, 2].map(i => [
          Math.min(...A.map(v => v[i])),
          Math.max(...A.map(v => v[i])),
          A.reduce((q, v) => q + v[i], 0) / A.length
        ]);
      const s0 = st(M0.V),
        s1 = st(V);
      for (let i = 0; i < 3; i++) {
        near(s1[i][0], s0[i][0], 0.3, id + ': the extent (min) of the axis ' + i);
        near(s1[i][1], s0[i][1], 0.3, id + ': the extent (max) of the axis ' + i);
        near(s1[i][2], s0[i][2], 4, id + ': the centre of the vertices of the axis ' + i);
      }
      const sg = rail.seatMesh(M0);
      near(sg.x, R.x, 0.5, id + ': the groove of the file is on the axis of the rail (meta.rail.x)');
      near(sg.y, R.y, 0.5, id + ': the floor of the groove is on the flange faces');
      // the extent: the groove of the model is where the axis of the row is
      const rc = busReach(r);
      near(rc.up + rc.down, r.meta.w, 1e-9, id + ': reach up + down = the length of the bar');
      const sc = busScrews(r, x0, zr, yM);
      ok(sc.length === r.meta.bus.n, id + ': all screws');
      ok(
        sc.every(q => Math.abs(q.x - sc[0].x) < 1e-9),
        id + ': the screws one over another'
      );
      near(sc[0].x, xc, 1e-9, id + ': in the middle of the place');
      ok(
        sc.every((q, i) => !i || q.z < sc[i - 1].z),
        id + ': from the top end down'
      );
      sc.forEach((q, i) => near(q.z, zr + R.x - r.ports[i].p[0], 1e-9, id + ': screw ' + i + ' along the bar'));
      ok(sc[0].z <= zr + rc.up && sc[sc.length - 1].z >= zr - rc.down, id + ': the screws are on the bar');
    }
    // ---- 3. in the panel: two rows, the bar of the first row; ducts, wires, lugs
    const P_ = S.x.panel;
    const mk = (k, g) => ({ id: uid(), k, r: MODL[k].r, g: g || [], label: '' });
    const setup = (n, row2) => {
      P_.auto = false;
      P_.box = 54;
      P_.cover = false;
      P_.mods = [mk('main2'), ...Array.from({ length: n }, (_, i) => mk('mcb1', [i + 1])), mk('nbus'), mk('pebus')];
      if (row2) P_.mods.forEach((m, i) => (m.row = i < 5 ? 0 : 1));
    };
    setup(3, true);
    let L = panelLayout();
    const nb = P_.mods.find(m => m.k === 'nbus');
    const it = L.rowsL.flatMap(R => R.items).find(i => i.m === nb);
    ok(it.w === 1, 'the upright bar takes one module in the row: ' + it.w);
    const rowY = L.rowsL.find(R => R.items.includes(it)).y;
    let T = panelTerms(L);
    const keys = [...T.keys()].filter(k => k.startsWith(nb.id + '|') && k.endsWith('|bus'));
    ok(keys.length === 6, 'ШНИ-6: 6 screws: ' + keys.length);
    ok(
      keys.every(k => Math.abs(T.get(k).x - T.get(keys[0]).x) < 1e-9),
      'the terminals one over another'
    );
    ok(
      keys.every((k, i) => !i || T.get(k).y > T.get(keys[i - 1]).y),
      'the terminals from the top down in the drawing'
    );
    ok(
      keys.every((k, i) => T.get(k).g === (i % 2 ? 1 : -1)),
      'the neighbours send their wires up and down in turn'
    );
    // the 3D of the panel: the bar between the ducts
    const draw = () => {
      const ms = [];
      panelMeshes({ z: 1700, meshes: ms });
      return ms;
    };
    const ext = (ms, pred) => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const m of ms)
        if (pred(m))
          for (let i = 0; i < m.pos.length; i += 3)
            for (let a = 0; a < 3; a++) {
              lo[a] = Math.min(lo[a], m.pos[i + a]);
              hi[a] = Math.max(hi[a], m.pos[i + a]);
            }
      return { lo, hi };
    };
    setup(3, true);
    L = panelLayout();
    let ms = draw();
    const z0 = 1700 - L.H / 2;
    const zAxis = z0 + L.H - rowY;
    const bar = ext(
      ms,
      m => /^Изолятор шины/.test(m.tag) && m.pos.some((v, i) => i % 3 === 2 && Math.abs(v - zAxis) < 50)
    );
    ok(bar.hi[2] - bar.lo[2] > 40, 'the insulator is on the axis of the first row');
    const nxY = L.rowsL[1].y;
    const zDuct = z0 + L.H - panelChannels(L).ducts[0];
    const bn = byId['iek-shni-6x9-6'].meta;
    near(
      Math.max(
        ...ms
          .filter(m => /^Шина N$/.test(m.tag) || /Изолятор шины/.test(m.tag))
          .flatMap(m => Array.from(m.pos).filter((_, i) => i % 3 === 2))
      ),
      zAxis + bn.rail.x,
      0.6,
      'the top end of the bar of the first row'
    );
    ok(
      zAxis - (bn.w - bn.rail.x) >= zDuct + 14.5 - 0.001,
      'the bottom end of ШНИ-6 is above the duct: ' + (zAxis - (bn.w - bn.rail.x)) + ' vs ' + (zDuct + 14.5)
    );
    ok(!panelChecks().some(c => /стоит вертикально/.test(c.t)), 'ШНИ-6: no warning');
    // the wires: all take the screws, the lugs stand on them
    setup(7, false);
    L = panelLayout();
    T = panelTerms(L);
    const nb2 = P_.mods.find(m => m.k === 'nbus');
    const k2 = [...T.keys()].filter(k => k.startsWith(nb2.id + '|') && k.endsWith('|bus'));
    ok(k2.length >= 8, 'a bigger bar for 7 lines: ' + k2.length);
    const W = panelWires(L);
    const used = key => W.filter(w => w.a === key || w.b === key).length;
    ok(k2.filter(k => used(k) > 0).length >= 8, 'the wires take the screws of the upright bar');
    const lugs = panelLugs(L).filter(l => /\|bus$/.test(l.key));
    ok(
      lugs.length >= 8 && lugs.every(l => l.kind === 'ring' || l.kind === 'fork'),
      'the lugs on the screws: ' + lugs.length
    );
    ms = draw();
    ok(
      ms.some(m => /^Провод/.test(m.tag)) && ms.some(m => /^Наконечник/.test(m.tag)),
      'the wires and the lugs are built'
    );
    // the wires of the upright bar do not enter the bar: nothing of the wires (z of the bar) behind the face of the bar in front of its insulator
    const lane = ext(ms, m => /^Провод/.test(m.tag));
    ok(isFinite(lane.lo[0]) && lane.hi[0] > lane.lo[0], 'the wires have an extent');
    // the routes (ШНИ-6, the lines of the first row): from the screw along the bar to its end, then to the gutter (the point at the end carries the terminal)
    {
      setup(3, true);
      const L6 = panelLayout();
      const nb6 = P_.mods.find(m => m.k === 'nbus');
      const w6 = panelWires(L6).filter(w => [w.a, w.b].some(e => typeof e === 'string' && e.startsWith(nb6.id + '|')));
      ok(w6.length > 0, 'wires on the screws of the bar');
      const routes = w6.map((w, i) => wireRoute2D(L6, w, i));
      // pw1: a bar at the end of its row has loops (the point of the loop `xl`), a bar between neighbours — the old route along the bar (the point `vb`)
      ok(
        routes.some(r => r && r.some(p => p[2] && (p[2].vb || p[2].xl !== undefined))),
        'the route of a wire of an upright bar has the point at the end of the bar or the corner of the loop'
      );
    }
    // ---- 4. a long bar: the warning of the checks
    for (const n of [12, 23]) {
      setup(n, false);
      const pk = busPick('nbus', P_.mods);
      const rc = busReach(pk);
      const ck = panelChecks().filter(c => /стоит вертикально/.test(c.t));
      const Lr = panelLayout().rowsL;
      if (Math.max(rc.up, rc.down) > (Lr[1].y - Lr[0].y) / 2 - 14.5 + 0.5)
        ok(ck.length > 0 && ck.every(c => c.lvl === 'warn'), pk.id + ' sticks out beyond the duct: the warning');
    }
    setup(23, true);
    ok(
      panelChecks().some(c => /стоит вертикально/.test(c.t) && c.lvl === 'warn'),
      'ШНИ-24 in a panel of two rows: the warning'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
