// Parametric profile from a manufacturer model (TECE 9000000 «TECEprofil», connecting angle 9010002): the baker takes only the SECTION of the
// 4500 mm bar (outline with grooves, end cap, area and inertia) — the generator extrudes any length (core/profile.js profileExtrude), closed
// and right-handed even through a mirrored map; the section size 33×33 comes from the model record (the old 50×50 is gone); the bars are
// cut with a cutting plan (profileBars); the angles stand in the joints (reinforcement in a wall: rail between posts; installation
// reinforcement `pipe: tece`; module for a washbasin); the specification carries the article and the name of the model, metres, stock bars
// (cutting plan over all pieces of the table) and the angles in pieces; before the load the procedural stand-in is built, the key of 3D changes.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const mp = built.models.find(m => m.id === 'tece-9000000'),
      ma = built.models.find(m => m.id === 'tece-9010002');
    ok(mp && ma, 'the profile and the angle are baked');
    // --- 1. the baker: the section only
    const hp = mp.header.profile;
    ok(hp && hp.axis === 'z' && hp.len === 4500, 'profile: axis z, bar 4500');
    near(hp.w, 33, 0.1, 'section width');
    near(hp.h, 33, 0.1, 'section height');
    ok(hp.loops.length === 2, 'the outline and the inner contour');
    ok(
      hp.A > 120 && hp.A < 160 && hp.Iu > 15000 && hp.Iu < 20000,
      'area and inertia of the section: ' + hp.A + ' / ' + hp.Iu
    );
    ok(mp.file.length < 4096, 'the section file is tiny (no 4.5 m of triangles): ' + mp.file.length);
    ok(mp.header.tris === 120, 'only the cap triangles are kept: ' + mp.header.tris);
    const rec = libModelInfo('tece-9000000');
    ok(
      rec && rec.type === 'profile' && rec.art === '9000000' && rec.name === 'TECEprofil' && rec.def,
      'db record of the profile'
    );
    ok(rec.profile && !rec.profile.loops && rec.profile.w === 33, 'the record keeps the size, not the loops');
    const ra = libModelInfo('tece-9010002');
    ok(ra && ra.type === 'bracket' && ra.name === 'Соединительный уголок TECEprofil', 'db record of the angle');
    ok(
      ['faceA', 'faceB', 'lugA1', 'lugA2', 'lugB1', 'lugB2'].every(id => ra.ports.some(q => q.id === id)),
      'seat ports of the angle (faces and lugs, test 240)'
    );
    ok(profileId() === 'tece-9000000' && angleId() === 'tece-9010002', 'default models of the brand');
    near(tubeSec('TECE').h, 33, 0, 'tubeSec');
    near(tubeSec('TECE').b, 33, 0, 'tubeSec b');
    // --- 2. the loader
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    libState.fetcher = id => Promise.resolve(ab(built.models.find(m => m.id === id).file));
    // before the load: no model, the stand-in
    const mb0 = MB();
    ok(profileExtrude(mb0, profileId(), (s, x, y) => [x, y, s], 0, 100) === false, 'null before the load');
    ok(profileAngle(mb0, angleId(), [0, 0, 0], [1, 0, 0], [0, 0, 1]) === false, 'angle null before the load');
    ok(!profileReady(profileId()), 'not ready');
    await new Promise(r => setTimeout(r, 50));
    for (let i = 0; i < 40 && !(profileReady(profileId()) && profileReady(angleId())); i++)
      await new Promise(r => setTimeout(r, 50));
    ok(profileReady(profileId()) && profileReady(angleId()), 'both models loaded by the first call');
    // --- 3. the extrusion: closed, right-handed, any length, any map
    const vol = mb => {
      let v = 0,
        n = 0;
      for (const m of mb.meshes())
        for (let t = 0; t < m.pos.length; t += 9) {
          const a = m.pos.subarray(t, t + 3),
            b = m.pos.subarray(t + 3, t + 6),
            c = m.pos.subarray(t + 6, t + 9);
          v +=
            (a[0] * (b[1] * c[2] - b[2] * c[1]) -
              a[1] * (b[0] * c[2] - b[2] * c[0]) +
              a[2] * (b[0] * c[1] - b[1] * c[0])) /
            6;
          n++;
        }
      return { v, n };
    };
    const maps = {
      'along z': (s, x, y) => [x, y, s],
      mirrored: (s, x, y) => [-x, y, s],
      'along x, long': (s, x, y) => [s, x, y]
    };
    for (const [nm, f] of Object.entries(maps)) {
      const L = nm.includes('long') ? 6000 : 1000;
      const mb = MB();
      ok(profileExtrude(mb, profileId(), f, 0, L), 'extrude ' + nm);
      const r = vol(mb);
      near(r.v / (rec.profile.A * L), 1, 0.02, 'volume (positive = outward faces) ' + nm);
      ok(r.n === 120 * 2 + 120 * 2, 'triangles of the bar ' + nm + ': ' + r.n);
      ok(
        mb.meshes().some(m => m.tag === 'Профиль TECEprofil (оцинк.)'),
        'tag of the profile'
      );
    }
    // a reversed run (s1 < s0) gives the same closed body
    const mbr = MB();
    profileExtrude(mbr, profileId(), (s, x, y) => [x, y, s], 800, 0);
    near(vol(mbr).v / (rec.profile.A * 800), 1, 0.02, 'reversed run');
    // the angle: the meeting of its face ports goes to P, the lugs (4.49 mm) go behind the faces of A and B; the bounding box follows the axes ey / ez
    const mba = MB();
    ok(profileAngle(mba, angleId(), [1000, 0, 500], [1, 0, 0], [0, 0, 1]), 'angle placed');
    let lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (const m of mba.meshes())
      for (let t = 0; t < m.pos.length; t += 3)
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], m.pos[t + k]);
          hi[k] = Math.max(hi[k], m.pos[t + k]);
        }
    near(hi[0], 1000 + 4.49, 0.1, 'angle: the lugs of B 4.49 mm behind the face of B (x = 1000)');
    near(lo[2], 500 - 4.49, 0.1, 'angle: the lugs of A 4.49 mm behind the face of A (z = 500)');
    near(hi[2] - lo[2], 53.75, 0.2, 'angle: height');
    near(hi[1] - lo[1], 24, 0.1, 'angle: width 24 along the third axis');
    // --- 4. the cutting plan
    const bars = profileBars([4500, 3000, 2000, 1500, 1500, 100]);
    ok(bars.length === 4, 'cutting plan: 4 bars, got ' + bars.length);
    ok(profileBars([9100]).length === 3, '9100 mm = 4500 + 4500 + 100');
    ok(profileBars([1000, 1000, 1000, 1000]).length === 1, 'four metres in one bar (kerf 3 mm each)');
    // --- 5. reinforcement in a wall: two posts and a rail between them
    window.__legacySample = false;
    S.ents.length = 0;
    S.wtypes = defaultWallTypes();
    documentState.docVer++;
    const kt = S.wtypes.find(t => t.kind === 'knauf');
    const th = computeType(kt).total;
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(4000, 0), th, h: 2700, z: 0, wt: kt.id, layer: 'Стены' });
    const R = (o, extra = {}) =>
      addEnt({
        type: 'reinf',
        kind: 'tube',
        size: 'TECE',
        host: w.id,
        side: 1,
        fix: 'slab',
        layer: 'Усиления',
        ...o,
        ...extra
      });
    const p1 = R({ orient: 'v', t: 1000, z0: 0, z1: 2700 }),
      p2 = R({ orient: 'v', t: 1600, z0: 0, z1: 2700 }),
      rl = R({ orient: 'h', t0: 1000, t1: 1600, z: 1200 });
    ok(XT.reinf.build3(rl), 'rail builds');
    const out = {};
    const put = (sec, key, def, f) => {
      out[key] = out[key] || { ...def, q: 0, ids: [] };
      f(out[key]);
    };
    for (const e of [p1, p2, rl]) XT.reinf.spec(e, put);
    near(out['tece-p'].q, 2.7 + 2.7 + 0.6 - 0.033, 0.01, 'metres: the rail is cut back to the faces of the posts');
    ok(out['tece-p'].name.startsWith('9000000 TECEprofil'), 'article and name of the profile: ' + out['tece-p'].name);
    ok(out['tece-w'].q === 2 && out['tece-w'].pcs.length === 3, 'two bars for 2.7 + 2.7 + 0.567: ' + out['tece-w'].q);
    ok(
      out['tece-c'].q === 4 && out['tece-c'].name === '9010002 Соединительный уголок TECEprofil',
      'four angles (above and below the rail at both posts): ' + out['tece-c'].q
    );
    ok(
      !/50×50/.test(
        Object.values(out)
          .map(r => r.name)
          .join('|')
      ),
      'no 50×50 in the rows'
    );
    // the strength uses the section of the model
    const tp = tubeProps('TECE');
    near(tp.I, rec.profile.Iu, 1, 'inertia of the model');
    ok(tp.kg > 1 && tp.kg < 1.3, 'mass per metre from the area: ' + tp.kg);
    // the key of 3D includes the readiness of the models
    ok(JSON.stringify(XT.reinf.k3(rl)).includes('true'), 'k3 carries the readiness');
    // --- 6. installation reinforcement with TECEprofil
    const inst = addEnt({
      type: 'fix',
      kind: 'wcinst',
      p: P(2600, -th / 2),
      rot: 0,
      cfg: { ...FIXK.wcinst.cfg(), mount: 'wall', box: false, reinf: 'on', pipe: 'tece', inst: 'tece-9300000' },
      layer: 'Сантехника'
    });
    const g = instGeo(inst);
    ok(g.tece && g.ps === 33, 'installation reinforcement: section 33');
    const mbI = MB();
    FIXK.wcinst.build(mbI, inst);
    ok(
      mbI.meshes().some(m => m.tag === 'Профиль TECEprofil (оцинк.)'),
      'the posts and the rail are the model profile'
    );
    ok(
      mbI.meshes().some(m => m.tag === 'Уголок TECEprofil (оцинк.)'),
      'angles in the joints'
    );
    const rows = FIXK.wcinst.spec(inst);
    ok(
      rows.some(r => r[0] === 'tece-c' && r[2] === 4 && /^9010002 /.test(r[1])),
      'four angles in the installation spec'
    );
    ok(
      rows.some(r => r[0] === 'tece-w' && r[4] && r[4].pcs.length === 3),
      'the bars with pieces'
    );
    // --- 7. module for a washbasin
    const mod = addEnt({
      type: 'fix',
      kind: 'tecemod',
      p: P(800, -th / 2),
      rot: 0,
      cfg: FIXK.tecemod.cfg(),
      layer: 'Сантехника'
    });
    const mbM = MB();
    FIXK.tecemod.build(mbM, mod);
    const tags = new Set(mbM.meshes().map(m => m.tag));
    ok(tags.has('Профиль TECEprofil (оцинк.)') && tags.has('Уголок TECEprofil (оцинк.)'), 'module: profile and angles');
    ok(!tags.has('Модуль TECEprofil: ригели'), 'no procedural rails once the model is loaded');
    const mrows = FIXK.tecemod.spec(mod);
    ok(mrows.find(r => r[0] === 'tece-c')[2] === 6, 'module: 4 corner angles + 2 under the cross-bar');
    near(mrows.find(r => r[0] === 'tece-p')[2], (1120 * 2 + (500 - 66) * 3) / 1000, 0.001, 'module: metres');
    const mix = addEnt({
      type: 'fix',
      kind: 'tecemod',
      p: P(1800, -th / 2),
      rot: 0,
      cfg: { ...FIXK.tecemod.cfg(), type: 'mixer' },
      layer: 'Сантехника'
    });
    ok(FIXK.tecemod.spec(mix).find(r => r[0] === 'tece-c')[2] === 4, 'mixer module: 4 angles');
    // the whole specification table: one cutting plan over the pieces of all fixtures
    const rowsAll = xSpec();
    const san = (rowsAll.find(t => t[0] === 'Сантехника: закладная') || [0, []])[1];
    const wr = san.find(r => /хлыст/.test(r.name));
    ok(
      wr && wr.pcs.length === 3 + 5 + 4 && wr.q >= 3,
      'plumbing table: one row of bars over all pieces: ' + (wr && wr.q + '/' + wr.pcs.length)
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
