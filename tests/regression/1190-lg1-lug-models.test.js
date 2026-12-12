// lg1: the wire lugs of the panel are library models built in SolidCraft (electrical / lug: kyk-ring, kyk-fork, din46228-ferrule; tools/gen-lugs.js): the sizes of the geometry in the panel
// frame equal the tables (A, B, D, L, l / l1, l2, d1, d2, 0.1 mm), the point of the connection and the end of the collar did not move (up, horiz), the lugs are near-only (lod 'n'),
// a stand-in of the size of the row stands until the file is loaded, the wires and `panelWireClash` do not depend on the models, the models are in the 3D key of the panel.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 500));
    const near = (a, b, m) => ok(Math.abs(a - b) <= 0.1, `${m}: ${a.toFixed(3)} against ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const bb = mb => {
      const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (const m of mb.meshes()) for (let i = 0; i < m.pos.length; i++) (b[2 * (i % 3)] = Math.min(b[2 * (i % 3)], m.pos[i])), (b[2 * (i % 3) + 1] = Math.max(b[2 * (i % 3) + 1], m.pos[i]));
      return b;
    };
    const P0 = [100, 50, 1000];
    const put = (kind, row, up, horiz) => {
      const mb = MB();
      const e = kind === 'f' ? ferrule3D(mb, P0, up, row) : ringLug3D(mb, P0, up, row, kind === 'fork', horiz);
      return { b: bb(mb), e, mb };
    };
    S.x.panel.box = 0;
    S.x.panel.auto = false;
    S.x.panel.mods = [
      { id: uid(), k: 'main2', r: 'C40', g: [], label: '' },
      { id: uid(), k: 'mcb1', r: 'C16', g: [1], label: '' },
      { id: uid(), k: 'mcb1', r: 'C16', g: [2], label: '' },
      { id: uid(), k: 'nbus', r: '', g: [], label: '' },
      { id: uid(), k: 'pebus', r: '', g: [], label: '' }
    ];
    S.elec.groups = [
      { n: 1, name: 'Свет', brk: 'C10', cable: 'ВВГнг(А)-LS 3×1,5', col: '#fff' },
      { n: 2, name: 'Розетки', brk: 'C16', cable: 'ВВГнг(А)-LS 3×2,5', col: '#fff' }
    ];
    const L = panelLayout();
    const sig = () => JSON.stringify(wirePaths3D(L, 0, -96, 120).paths.map(p => p.pts)) + '|' + JSON.stringify(panelLugs(L).map(l => [l.kind, l.row && l.row.type, l.key]));
    const sig0 = sig();
    const clash0 = JSON.stringify(panelWireClash(L));
    // before loading: the stand-in of the size of the row
    const row506 = RINGS.find(r => r.type === 'KYK-506');
    const st = put('ring', row506, 1, false);
    near(st.b[5] - P0[2], row506.L - row506.B / 2, 'stand-in: the end of the collar');
    near(st.b[4] - P0[2], -row506.B / 2, 'stand-in: the far end of the ring');
    ok(lugModelsKey() === '000', 'the key before loading: ' + lugModelsKey());
    const key0 = dinModelsKey();
    // loading
    const recs = libModelsOf('electrical', 'lug');
    ok(recs.length === 3 && recs.map(r => r.id).sort().join() === 'din46228-ferrule,kyk-fork,kyk-ring', 'three models: ' + recs.map(r => r.id));
    for (const r of recs) {
      const x = baker.findModels(path.join(ROOT, 'models', 'src')).find(k => k.json.id === r.id);
      libModelInject(r.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    }
    ok(lugModelsKey() === '111' && dinModelsKey() !== key0, 'the key after loading: ' + lugModelsKey());
    ok(Object.keys(libModelInfo('kyk-ring').meta.items).length === 18 && Object.keys(libModelInfo('kyk-fork').meta.items).length === 18 && Object.keys(libModelInfo('din46228-ferrule').meta.items).length === 12, 'all rows of the tables are in the models');
    // every row of the tables: the sizes of the geometry
    for (const row of RINGS)
      for (const kind of ['ring', 'fork']) {
        const g = put(kind, row, 1, false);
        const nm = kind + ' ' + row.type;
        near(g.b[5] - P0[2], row.L - row.B / 2, nm + ': the end of the collar (L)');
        near(g.e[2] - P0[2], row.L - row.B / 2, nm + ': the returned point = the end of the collar');
        near(g.e[0], P0[0], nm + ': the returned point on the axis');
        // the collar: the diameter D and the length l (the meshes of the collar)
        const c = MB();
        const mc = g.mb.meshes().filter(m => /манжета/.test(m.tag || ''));
        ok(mc.length > 0, nm + ': the collar is tagged');
        const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
        for (const m of mc) for (let i = 0; i < m.pos.length; i++) (b[2 * (i % 3)] = Math.min(b[2 * (i % 3)], m.pos[i])), (b[2 * (i % 3) + 1] = Math.max(b[2 * (i % 3) + 1], m.pos[i]));
        near(b[1] - b[0], row.D, nm + ': D');
        near(b[5] - b[4], row.l, nm + ': l');
        const pl = g.mb.meshes().filter(m => /лапка/.test(m.tag || ''));
        ok(pl.length > 0, nm + ': the plate is tagged');
        const q = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
        for (const m of pl) for (let i = 0; i < m.pos.length; i++) (q[2 * (i % 3)] = Math.min(q[2 * (i % 3)], m.pos[i])), (q[2 * (i % 3) + 1] = Math.max(q[2 * (i % 3) + 1], m.pos[i]));
        near(q[3] - q[2], RING_T, nm + ': the sheet');
        if (kind === 'ring') {
          near(q[1] - q[0], row.B, nm + ': B');
          near(q[4] - P0[2], -row.B / 2, nm + ': the far end of the ring');
          // the hole A: vertices of the plate at the radius A/2 round the centre (the screw)
          let hole = 0;
          for (const m of pl) for (let i = 0; i < m.pos.length; i += 3) if (Math.abs(Math.hypot(m.pos[i] - P0[0], m.pos[i + 2] - P0[2]) - row.A / 2) < 0.05) hole++;
          ok(hole > 12, nm + ': the hole A: ' + hole);
        } else near(q[1] - q[0], row.B, nm + ': B of the fork');
        // the centre of the ring is the point of the connection: the plate is symmetric across x about it, the sheet about y
        near((q[0] + q[1]) / 2, P0[0], nm + ': the plate is centred on the screw (x)');
        near((q[2] + q[3]) / 2, P0[1], nm + ': the plate is centred on the screw (y)');
      }
    for (const row of FERRULES) {
      const g = put('f', row, 1);
      near(g.b[5] - P0[2], row.l1, `ferrule ${row.mm2}: l1`);
      near(g.b[4] - P0[2], 0, `ferrule ${row.mm2}: the tip at the point`);
      near(g.e[2] - P0[2], row.l1, `ferrule ${row.mm2}: the returned point`);
      const col = g.mb.meshes().filter(m => /манжета/.test(m.tag || ''));
      const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (const m of col) for (let i = 0; i < m.pos.length; i++) (b[2 * (i % 3)] = Math.min(b[2 * (i % 3)], m.pos[i])), (b[2 * (i % 3) + 1] = Math.max(b[2 * (i % 3) + 1], m.pos[i]));
      near(b[1] - b[0], row.d2, `ferrule ${row.mm2}: d2`);
      const sl = g.mb.meshes().filter(m => !/манжета/.test(m.tag || ''));
      const s = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (const m of sl) for (let i = 0; i < m.pos.length; i++) (s[2 * (i % 3)] = Math.min(s[2 * (i % 3)], m.pos[i])), (s[2 * (i % 3) + 1] = Math.max(s[2 * (i % 3) + 1], m.pos[i]));
      near(s[5] - s[4], row.l2, `ferrule ${row.mm2}: l2`);
      near(s[1] - s[0], row.d1 + 2 * row.s1, `ferrule ${row.mm2}: the sleeve (d1 + 2 s1)`);
      near((b[0] + b[1]) / 2, P0[0], 'on the axis');
    }
    // the orientation: up = −1 (the wire goes down), horiz (the wire goes along x)
    const r = row506;
    const dn = put('ring', r, -1, false);
    near(P0[2] - dn.b[4], r.L - r.B / 2, 'up −1: the collar goes down');
    near(dn.e[2] - P0[2], -(r.L - r.B / 2), 'up −1: the returned point');
    const hz = put('ring', r, 1, true),
      hm = put('ring', r, -1, true);
    near(hz.b[1] - P0[0], r.L - r.B / 2, 'horiz: the collar goes along +x');
    near(P0[0] - hm.b[0], r.L - r.B / 2, 'horiz, up −1: along −x');
    near(hz.e[0] - P0[0], r.L - r.B / 2, 'horiz: the returned point');
    near(hz.b[5] - hz.b[4], r.B, 'horiz: the plate is B wide along z');
    near(hz.b[3] - hz.b[2], r.D, 'horiz: the sheet across y is hidden by the collar D');
    const fd = put('f', FERRULES[3], -1);
    near(P0[2] - fd.b[4], FERRULES[3].l1, 'ferrule down');
    // the faces look outwards: no model triangle faces into the plate (the winding is not flipped by the turns): the average normal of the collar looks away from its axis
    for (const [up, hz_] of [[1, false], [-1, false], [1, true], [-1, true]]) {
      const g = put('ring', row506, up, hz_);
      let bad = 0,
        n = 0;
      for (const m of g.mb.meshes().filter(m => /манжета/.test(m.tag || '')))
        for (let i = 0; i < m.pos.length; i += 9) {
          const a = m.pos.slice(i, i + 3),
            b2 = m.pos.slice(i + 3, i + 6),
            d = m.pos.slice(i + 6, i + 9);
          const u = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]],
            v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
          const nr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
          const ax = hz_ ? 0 : 2;
          if (Math.abs(nr[ax]) > 0.9 * Math.hypot(...nr)) continue; // the ends of the collar
          const c = [(a[0] + b2[0] + d[0]) / 3 - P0[0], (a[1] + b2[1] + d[1]) / 3 - P0[1], (a[2] + b2[2] + d[2]) / 3 - P0[2]];
          c[ax] = 0;
          if (Math.hypot(...c) < row506.D / 2 - 0.3) continue; // the bore of the collar looks to the axis
          n++;
          if (nr[0] * c[0] + nr[1] * c[1] + nr[2] * c[2] < 0) bad++;
        }
      ok(n > 20 && bad === 0, `collar normals look outwards (up ${up}, horiz ${hz_}): ${bad} of ${n}`);
    }
    // the lugs of a panel are near-only parts, the wires and the check of the clashes do not depend on the models
    const paths = wirePaths3D(L, 0, -96, 120);
    ok(paths.lugs.length > 5, 'lugs in the panel: ' + paths.lugs.length);
    ok(sig() === sig0 && JSON.stringify(panelWireClash(L)) === clash0, 'the routes, the lugs and the clashes do not depend on the models');
    const mb = MB();
    wires3D(mb, L, 0, -96, 120);
    const lm = mb.meshes().filter(m => /^Наконечник/.test(m.tag || ''));
    ok(lm.length > 0 && lm.every(m => m.lod === 'n'), 'the lugs are near-only (lod n): ' + lm.length);
    ok(lm.some(m => /: лапка|: манжета/.test(m.tag)) && lm.some(m => /^Наконечник втулочный \d/.test(m.tag)), 'the models are in the panel');
    sample('villa');
    buildPanel();
    ok(panelLugs(panelLayout()).length > 20 && panelWireClash(panelLayout()).length === 0, 'the demo villa: panelWireClash is empty');
    // the budget of the triangles: the lugs of the demo villa had 12184 triangles with the procedural graphics (32 lugs); the models are not heavier
    const ee = { z: panelLayout().H / 2, meshes: [] };
    panelMeshes(ee);
    let tl = 0;
    for (const m of ee.meshes) if (m.lod === 'n' && /^Наконечник/.test(m.tag || '')) tl += m.pos.length / 9;
    ok(tl > 3000 && tl <= 12184, 'triangles of the lugs of the villa panel: ' + tl);
    console.log('TRIS lugs villa', tl);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
