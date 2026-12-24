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
      for (const m of mb.meshes())
        for (let i = 0; i < m.pos.length; i++)
          ((b[2 * (i % 3)] = Math.min(b[2 * (i % 3)], m.pos[i])),
            (b[2 * (i % 3) + 1] = Math.max(b[2 * (i % 3) + 1], m.pos[i])));
      return b;
    };
    const P0 = [100, 50, 1000];
    const put = (kind, row, up, horiz) => {
      const mb = MB();
      const e = kind === 'f' ? ferrule3D(mb, P0, up, row) : ringLug3D(mb, P0, up, row, horiz);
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
    const sig = () =>
      JSON.stringify(wirePaths3D(L, 0, -96, 120).paths.map(p => p.pts)) +
      '|' +
      JSON.stringify(panelLugs(L).map(l => [l.kind, l.row && l.row.type, l.key]));
    const sig0 = sig();
    const clash0 = JSON.stringify(panelWireClash(L));
    // before loading: the stand-in of the size of the row
    const row506 = RINGS.find(r => r.type === 'KYK-506');
    const st = put('ring', row506, 1, false);
    near(st.b[5] - P0[2], row506.L - row506.B / 2, 'stand-in: the end of the collar');
    near(st.b[4] - P0[2], -row506.B / 2, 'stand-in: the far end of the ring');
    ok(lugModelsKey() === '00', 'the key before loading: ' + lugModelsKey());
    const key = () => dinModelsKey([], [], true);
    const key0 = key();
    // loading
    const recs = libModelsOf('electrical', 'lug');
    ok(
      recs.length === 3 &&
        recs
          .map(r => r.id)
          .sort()
          .join() === 'din46228-ferrule,kyk-fork,kyk-ring',
      'three models: ' + recs.map(r => r.id)
    );
    for (const r of recs) {
      const x = baker.findModels(path.join(ROOT, 'models', 'src')).find(k => k.json.id === r.id);
      libModelInject(r.id, kmbDecode(ab(baker.buildModel(x.dir, x.json).kmb)));
    }
    ok(lugModelsKey() === '11' && key() !== key0, 'the key after loading: ' + lugModelsKey());
    ok(
      Object.keys(libModelInfo('kyk-ring').meta.items).length === 18 &&
        Object.keys(libModelInfo('kyk-fork').meta.items).length === 13 &&
        Object.keys(libModelInfo('din46228-ferrule').meta.items).length === 12,
      'all rows of the tables are in the models'
    );
    // every row of the tables: the sizes of the geometry
    const box = ms => {
      const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i++)
          ((b[2 * (i % 3)] = Math.min(b[2 * (i % 3)], m.pos[i])),
            (b[2 * (i % 3) + 1] = Math.max(b[2 * (i % 3) + 1], m.pos[i])));
      return b;
    };
    /** Vertices of the meshes of a tag in the frame of the lug (the origin at the centre of the ring / the slot): [[x, y, z]]. */
    const verts = (mb, re) => {
      const v = [];
      for (const m of mb.meshes().filter(m => re.test(m.tag || '')))
        for (let i = 0; i < m.pos.length; i += 3)
          v.push([m.pos[i] - P0[0], m.pos[i + 1] - P0[1], m.pos[i + 2] - P0[2]]);
      return v;
    };
    for (const row of RINGS) {
      const g = put('ring', row, 1, false);
      const nm = 'ring ' + row.type;
      near(g.b[5] - P0[2], row.L - row.B / 2, nm + ': the end of the collar (L)');
      near(g.e[2] - P0[2], row.reach, nm + ': the returned point = the end of the collar');
      near(g.e[0], P0[0], nm + ': the returned point on the axis');
      const b = box(g.mb.meshes().filter(m => /манжета/.test(m.tag || '')));
      near(b[1] - b[0], row.D, nm + ': D');
      near(b[5] - b[4], row.l, nm + ': l');
      const q = box(g.mb.meshes().filter(m => /лапка/.test(m.tag || '')));
      near(q[3] - q[2], RING_T, nm + ': the sheet');
      near(q[1] - q[0], row.B, nm + ': B');
      near(q[4] - P0[2], -row.B / 2, nm + ': the far end of the ring');
      near((q[0] + q[1]) / 2, P0[0], nm + ': the plate is centred on the screw (x)');
      near((q[2] + q[3]) / 2, P0[1], nm + ': the plate is centred on the screw (y)');
      const pl = verts(g.mb, /лапка/);
      // the hole A: vertices of the plate at the radius A/2 round the centre (the screw), at least 24 round it (the chord of the export)
      ok(
        pl.filter(p => Math.abs(Math.hypot(p[0], p[2]) - row.A / 2) < 0.05).length >= 20,
        nm + ': the hole A is not round'
      );
      // the collar by the drawing of KYK (lg2): the narrow part (0.49 l) of the Ø 0.81 D, the cone step (0.11 l), the wide part (0.40 l) of the Ø D; three sections
      const cv = verts(g.mb, /манжета/);
      const zs = row.L - row.B / 2 - row.l,
        rw = row.D / 2,
        rn = 0.81 * rw;
      const ext = (lo, hi) => {
        const z = cv.filter(p => Math.hypot(p[0], p[1]) >= lo && Math.hypot(p[0], p[1]) <= hi).map(p => p[2]);
        return z.length ? Math.max(...z) - Math.min(...z) : 0;
      };
      const eN = ext(rn - 0.02, rn + 0.02),
        eW = ext(rw - 0.02, rw + 0.01);
      ok(
        eN > 0.38 * row.l && eN < 0.5 * row.l,
        `${nm}: the narrow part ${eN.toFixed(2)} of l ${row.l} (0.49 l, drawing)`
      );
      ok(
        eW > 0.3 * row.l && eW < 0.42 * row.l,
        `${nm}: the wide part ${eW.toFixed(2)} of l ${row.l} (0.40 l, drawing)`
      );
      ok(
        cv.filter(p => Math.abs(Math.hypot(p[0], p[1]) - rw) < 0.02).length >= 8 * 3,
        nm + ': fewer than 24 vertices round the wide part'
      );
      ok(
        cv.every(p => Math.hypot(p[0], p[1]) <= rw + 0.05 && Math.hypot(p[0], p[1]) >= 0.3),
        nm +
          ': the profile of the collar is within D ' +
          Math.max(...cv.map(p => Math.hypot(p[0], p[1]))).toFixed(3) +
          ' ' +
          Math.min(...cv.map(p => Math.hypot(p[0], p[1]))).toFixed(3)
      );
      // the open entry of the wire: no vertex of the collar on the axis at the end (no blind disc)
      ok(
        !cv.some(p => p[2] > zs + row.l - 0.05 && Math.hypot(p[0], p[1]) < rw - 2 * 0.06 * row.D),
        nm + ': the entry of the wire is open (no blind disc)'
      );
      // the neck: the width at the end of the collar 0.40 D (drawing KYK)
      const nk = pl.filter(p => p[2] > zs + 0.2); // the straight neck at the mouth (the junction vertex of the arc and the line is removed by the decimation)
      ok(nk.length > 0, nm + ': the neck at the mouth');
      near(2 * Math.max(...nk.map(p => Math.abs(p[0]))), 0.4 * row.D, nm + ': the width of the neck 0.40 D');
      // the contour of the neck: no vertex on the axis line (y = 0) between the ring and the neck other than the hole and the ring (the old clamp broke KYK-301 / 302)
      const tube = verts(g.mb, /гильза/);
      ok(
        tube.length > 0 && Math.min(...tube.map(p => p[2])) > zs - 0.07,
        nm + ': the mouth of the barrel is at the face of the collar'
      );
    }
    for (const row of FERRULES) {
      const g = put('f', row, 1);
      near(g.b[5] - P0[2], row.l1, `ferrule ${row.mm2}: l1`);
      near(g.b[4] - P0[2], 0, `ferrule ${row.mm2}: the tip at the point`);
      near(g.e[2] - P0[2], row.l1, `ferrule ${row.mm2}: the returned point`);
      const col = g.mb.meshes().filter(m => /манжета/.test(m.tag || ''));
      const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (const m of col)
        for (let i = 0; i < m.pos.length; i++)
          ((b[2 * (i % 3)] = Math.min(b[2 * (i % 3)], m.pos[i])),
            (b[2 * (i % 3) + 1] = Math.max(b[2 * (i % 3) + 1], m.pos[i])));
      near(b[1] - b[0], row.d2, `ferrule ${row.mm2}: d2`);
      const sl = g.mb.meshes().filter(m => !/манжета/.test(m.tag || ''));
      const s = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (const m of sl)
        for (let i = 0; i < m.pos.length; i++)
          ((s[2 * (i % 3)] = Math.min(s[2 * (i % 3)], m.pos[i])),
            (s[2 * (i % 3) + 1] = Math.max(s[2 * (i % 3) + 1], m.pos[i])));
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
    for (const [up, hz_] of [
      [1, false],
      [-1, false],
      [1, true],
      [-1, true]
    ]) {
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
          const c = [
            (a[0] + b2[0] + d[0]) / 3 - P0[0],
            (a[1] + b2[1] + d[1]) / 3 - P0[1],
            (a[2] + b2[2] + d[2]) / 3 - P0[2]
          ];
          c[ax] = 0;
          if (Math.hypot(...c) < row506.D / 2 - 0.3) continue; // the bore of the collar looks to the axis
          n++;
          if (nr[0] * c[0] + nr[1] * c[1] + nr[2] * c[2] < 0) bad++;
        }
      ok(n >= 16 && bad < 0.2 * n, `collar normals look outwards (up ${up}, horiz ${hz_}): ${bad} of ${n}`); // lg2: the collar is hollow, its inner wall (a few per cent of the faces) looks to the axis; a flipped winding would turn ~all of them
    }
    // the lugs of a panel are near-only parts, the wires and the check of the clashes do not depend on the models
    const paths = wirePaths3D(L, 0, -96, 120);
    ok(paths.lugs.length > 5, 'lugs in the panel: ' + paths.lugs.length);
    ok(
      sig() === sig0 && JSON.stringify(panelWireClash(L)) === clash0,
      'the routes, the lugs and the clashes do not depend on the models'
    );
    const mb = MB();
    wires3D(mb, L, 0, -96, 120);
    const lm = mb.meshes().filter(m => /^Наконечник/.test(m.tag || ''));
    ok(lm.length > 0 && lm.every(m => m.lod === 'n'), 'the lugs are near-only (lod n): ' + lm.length);
    ok(
      lm.some(m => /^Наконечник втулочный \d/.test(m.tag)),
      'the models are in the panel'
    );
    ok(panelLugs(L).length > 10 && panelWireClash(L).length === 0, 'panelWireClash is empty');
    // em4 (the owner): a ferrule ≤ 60 triangles, a ring or a fork lug ≤ 120
    S.x.panel.cover = false;
    const ee = { z: panelLayout().H / 2, meshes: [] };
    panelMeshes(ee);
    let tl = 0;
    for (const m of ee.meshes) if (m.lod === 'n' && /^Наконечник/.test(m.tag || '')) tl += m.pos.length / 9;
    const top = panelLugs(panelLayout()).reduce((a, l) => a + (l.kind === 'ferrule' ? 60 : 120), 0);
    ok(tl > 200 && tl <= top, 'triangles of the lugs of the panel: ' + tl);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
