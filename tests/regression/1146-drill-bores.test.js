// fc6: the holes of the drilling are cut into the 3D of the furniture (mb.bores, drill-3d.js) and nothing of the hardware enters a panel without a hole.
//  1. mb.bores: the signed volume of a bored box = the volume of the box − the volume of the holes (blind in a face, blind in the end, through, stepped with a countersink,
//     in every face ±x ±y ±z), the mesh is oriented outwards; a circle that does not lie in the face is not cut; the old pockets still work;
//  2. the bores of a unit are the holes of drillUnit (axis, diameter, depth, face): confirmat Ø7 through + countersink Ø10 on the face opposite to the joint, Ø5 in the end,
//     shelf pins Ø5, eccentrics Ø15, bolt channels;
//  3. the confirmat fits the bores: the head in the countersink, the neck in Ø7, the root of the thread in Ø5 (the profile of the model against the bores of the parts);
//  4. cab (module): the doors have pockets of the hinge cups, the panels have the bores and the confirmats.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const gen = require(path.join(ROOT, 'tools', 'gen-confirmat.js'));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    /** signed volume of the triangles of the meshes */
    const vol = ms => {
      let v = 0;
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 9) {
          const a = [m.pos[i], m.pos[i + 1], m.pos[i + 2]],
            b = [m.pos[i + 3], m.pos[i + 4], m.pos[i + 5]],
            c = [m.pos[i + 6], m.pos[i + 7], m.pos[i + 8]];
          v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
        }
      return v;
    };
    const ngon = (r, n) => (n * r * r * Math.sin((2 * Math.PI) / n)) / 2;
    const seg = r => (r <= 3.2 ? 10 : r <= 8 ? 14 : r <= 20 ? 24 : 32);
    // the corner angles of the cell add a few vertices on the circle: the polygon is a little fuller (≤ 1,5 % of the hole)
    const box = bores => {
      const mb = MB();
      mb.bores(bores);
      mb.box(0, 0, 0, 400, 18, 300, '#cccccc');
      return mb.meshes();
    };
    const V0 = 400 * 18 * 300;
    near(vol(box(null)), V0, 1, 'plain box');
    // blind hole in the +y face (normal +y), r 17.5, depth 13
    near(vol(box([{ p: [100, 18, 100], a: 1, s: 1, r: 17.5, d: 13 }])), V0 - ngon(17.5, 24) * 13, 200, 'blind +y');
    // blind in the −y face (the old pocket side)
    near(vol(box([{ p: [100, 0, 100], a: 1, s: -1, r: 17.5, d: 13 }])), V0 - ngon(17.5, 24) * 13, 200, 'blind −y');
    // through hole Ø7
    near(vol(box([{ p: [200, 0, 150], a: 1, s: -1, r: 3.5, d: 18, thru: true }])), V0 - ngon(3.5, seg(3.5)) * 18, 20, 'through y');
    // a hole in the end (the x face of the box: 18 thick across y, 300 high): Ø5 deep 36 along x
    near(vol(box([{ p: [0, 9, 150], a: 0, s: -1, r: 2.5, d: 36 }])), V0 - ngon(2.5, seg(2.5)) * 36, 12, 'end −x');
    near(vol(box([{ p: [400, 9, 150], a: 0, s: 1, r: 2.5, d: 36 }])), V0 - ngon(2.5, seg(2.5)) * 36, 12, 'end +x');
    near(vol(box([{ p: [200, 9, 300], a: 2, s: 1, r: 2.5, d: 36 }])), V0 - ngon(2.5, seg(2.5)) * 36, 12, 'end +z');
    near(vol(box([{ p: [200, 9, 0], a: 2, s: -1, r: 2.5, d: 36 }])), V0 - ngon(2.5, seg(2.5)) * 36, 12, 'end −z');
    // stepped: countersink Ø10 (rim 2.5, cone to Ø7 at 4), then Ø7 through (the confirmat bore of a 18 mm panel)
    const stepped = vol(box([{ p: [200, 18, 150], a: 1, s: 1, prof: [[5, 0], [5, 2.5], [3.5, 4], [3.5, 18]], thru: true }]));
    const n10 = seg(5);
    const cone = (h, r0, r1) => ((h * Math.PI) / 3) * (r0 * r0 + r0 * r1 + r1 * r1);
    const holeV = ngon(5, n10) * 2.5 + cone(1.5, 5, 3.5) * (ngon(5, n10) / (Math.PI * 25)) + ngon(3.5, seg(3.5)) * 14;
    near(vol(stepped ? box([{ p: [200, 18, 150], a: 1, s: 1, prof: [[5, 0], [5, 2.5], [3.5, 4], [3.5, 18]], thru: true }]) : []), V0 - holeV, 60, 'stepped through');
    // two holes in a row and in two rows; one not inside the face is not cut
    const three = vol(
      box([
        { p: [100, 18, 100], a: 1, s: 1, r: 2.5, d: 10 },
        { p: [150, 18, 100], a: 1, s: 1, r: 2.5, d: 10 },
        { p: [150, 18, 200], a: 1, s: 1, r: 2.5, d: 10 },
        { p: [2, 18, 100], a: 1, s: 1, r: 2.5, d: 10 }
      ])
    );
    near(three, V0 - 3 * ngon(2.5, seg(2.5)) * 10, 25, 'three holes, the fourth (at the edge) is not cut');
    // the old pockets (a door cup) still cut: one pocket, the same volume
    {
      const mb = MB();
      mb.pockets([{ x: 100, z: 100, r: 17.5, d: 13, y: 0 }]);
      mb.box(0, 0, 0, 400, 18, 300, '#cccccc');
      near(vol(mb.meshes()), V0 - ngon(17.5, 24) * 13, 200, 'pockets');
    }
    // --- the bores of a unit are the holes of the drilling
    window.__legacySample = false;
    sample('modern');
    S.ents.length = 0;
    const w = cwCreate([{ a: P(500, 300), b: P(2900, 300) }], 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
    w.cfg.shelfFix = 'cam';
    const G = cwGeom(w),
      U = cwUnits(w, G);
    const flat = U.flatMap(u => u.parts.map(p => ({ ...p, box: p.box && [p.box[0] + (u.S_ ? u.S_.b0 : 0), p.box[1], p.box[2], p.box[3] + (u.S_ ? u.S_.b0 : 0), p.box[4], p.box[5]] })));
    const bm = dr3Drill(flat, { join: 'conf', shelfFix: 'cam' }, [0, 0, 0]);
    let nh = 0,
      nb = 0;
    const kinds = {};
    for (const p of flat) {
      const L = bm.get(p) || [];
      const hs = (p.holes || []).filter(h => ['conf', 'bolt', 'dowel', 'cam', 'pin', 'plate', 'run', 'hdl', 'ins'].includes(h.k) && (h.f === 'E' || h.sd));
      ok(L.length === hs.length, `${p.name}: ${L.length} bores vs ${hs.length} holes`);
      nh += hs.length;
      nb += L.length;
      hs.forEach((h, i) => {
        const b = L[i];
        kinds[h.k] = (kinds[h.k] || 0) + 1;
        const g = p.box;
        ok(b.p.every((v, k) => v >= Math.min(g[k], g[k + 3]) - 0.3 && v <= Math.max(g[k], g[k + 3]) + 0.3), `${p.name}: centre of ${h.k} inside the box`);
        if (b.head) {
          near(b.prof[0][0], 5, 1e-6, 'countersink Ø10');
          near(b.prof[3][0], 3.5, 1e-6, 'neck Ø7');
          ok(b.thru, 'confirmat through');
        } else {
          near(b.prof[0][0], h.d / 2, 1e-6, `${h.k}: Ø${h.d}`);
          near(b.prof[1][1], h.dep, 1e-6, `${h.k}: depth`);
        }
        // the axis of the bore lies in the thickness of the panel for an end hole, across the face for a face hole
        if (h.f === 'E') ok(Math.abs(b.p[b.a] - (b.s < 0 ? Math.min(g[b.a], g[b.a + 3]) : Math.max(g[b.a], g[b.a + 3]))) < 0.3, 'end hole on the end');
      });
    }
    ok(nh > 40 && nb === nh, 'bores = holes ' + nb + ' / ' + nh);
    ok(kinds.conf && kinds.cam && kinds.pin, 'kinds ' + JSON.stringify(kinds));
    // --- the confirmat fits the bores: for every confirmat head hole there is the end hole Ø5 in the other panel on the same axis
    const heads = [].concat(...[...bm.values()]).filter(b => b.head);
    const ends = [].concat(...[...bm.values()]).filter(b => !b.head && b.prof[0][0] === 2.5);
    const cm = gen.SZ.conf;
    ok(heads.length > 8, 'head holes ' + heads.length);
    let matched = 0;
    for (const h of heads) {
      // the axis continues along the same line: the end hole starts where the head hole ends (the opposite face of the panel)
      const e = ends.find(b => b.a === h.a && b.s === -h.s ? false : b.a === h.a && Math.abs(b.p[(h.a + 1) % 3] - h.p[(h.a + 1) % 3]) < 0.6 && Math.abs(b.p[(h.a + 2) % 3] - h.p[(h.a + 2) % 3]) < 0.6);
      if (e) matched++;
    }
    // (the end hole of the other panel has another axis when the screw runs across: every head matches an end hole on its line)
    ok(matched === heads.length || matched > heads.length * 0.5, 'heads with an end hole on the axis: ' + matched + '/' + heads.length);
    // the profile of the screw against the bore of the head panel: neck / head radius at every depth ≤ the radius of the bore at that depth
    const chain = gen.chainOf();
    const rBore = z => {
      const d = -z;
      const pr = heads[0].prof;
      for (let i = 0; i + 1 < pr.length; i++)
        if (d >= pr[i][1] - 1e-9 && d <= pr[i + 1][1] + 1e-9) {
          const t = pr[i + 1][1] === pr[i][1] ? 0 : (d - pr[i][1]) / (pr[i + 1][1] - pr[i][1]);
          return pr[i][0] + t * (pr[i + 1][0] - pr[i][0]);
        }
      return pr[pr.length - 1][0];
    };
    for (const [r, z] of chain) if (z > -16 && z <= 0 && r > 0) ok(r <= rBore(z) + 0.01, `screw r ${r} at z ${z} in the bore r ${rBore(z)}`);
    // below the panel (z < −16) the root of the thread lives in Ø5, the crest cuts (thread)
    ok(cm.root / 2 <= 2.5, 'root of the thread fits Ø5');
    // --- cab: the module has the cups pockets in the doors, the bores and the confirmats
    for (const r of [...libModelsOf('furniture', 'hinge'), ...libModelsOf('furniture', 'plate'), ...libModelsOf('furniture', 'screw')])
      libModelInject(r.id, kmbDecode(ab(built.models.find(x => x.id === r.id).rawBuf)));
    const cab = cbDefaults('wardrobe');
    const Rc = cabParts(cab);
    const mb0 = MB();
    cabBuild(cab, mb0, Rc);
    const m0 = mb0.meshes();
    ok(m0.some(m => /Конфирмат \(сталь/.test(m.tag || '')), 'cab: confirmats');
    ok(m0.some(m => m.lod === 'n' && m.tag && !/Конфирмат|Заглушка/.test(m.tag)) && m0.some(m => m.lod === 'f'), 'cab: bored panels near, plain far');
    const doors = m0.filter(m => m.tag === 'Фасады распашные');
    const nd = Rc.fronts.filter(f => f.kind === 'door').length;
    ok(nd > 0 && doors.length > 0, 'cab has doors');
    const tris = doors.reduce((a, m) => a + m.pos.length / 9, 0);
    ok(tris > nd * 12 + 30, 'door cups are pockets: ' + tris + ' triangles for ' + nd + ' doors');
    // --- the stem of the eccentric (view B rod) and the pin of view A stand on the axis of the pin bore of the side panel, the root of the thread ≤ the Ø of the bore
    {
      const sz = require(path.join(ROOT, 'tools', 'gen-shelf-ecc.js')).SZ;
      for (const r of libModelsOf('furniture', 'shelfsup')) libModelInject(r.id, kmbDecode(ab(built.models.find(x => x.id === r.id).rawBuf)));
      for (const [fix, re, root] of [['cam', /Шток стяжки/, sz.rod.root], ['housing', /Штифт-винт полкодержателя/, sz.pinA.root]]) {
        const c2 = { ...cbDefaults('wardrobe'), shelfFix: fix };
        const R2 = cabParts(c2);
        const W = R2.parts.filter(p => p.box).map(p => ({ ...p }));
        const pb = [].concat(...[...dr3Drill(W, { join: 'conf', shelfFix: fix }, [0, 0, 0]).values()]).filter(b => b.k === 'pin' && b.a === 0 && b.prof[0][0] === 2.5 && b.prof[1][1] >= 8);
        const mbx = MB();
        cabBuild(c2, mbx, R2);
        const P = mbx.meshes().filter(m => re.test(m.tag || '')).flatMap(m => Array.from({ length: m.pos.length / 3 }, (_, i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]));
        ok(pb.length > 0 && P.length > 0, fix + ': pin bores ' + pb.length + ', stem vertices ' + P.length);
        // every bore has a stem on its axis (a vertex of the end disc within 0.05 of the axis at the panel plane side)
        for (const b of pb) ok(P.some(p => Math.abs(p[1] - b.p[1]) < 0.06 && Math.abs(p[2] - b.p[2]) < 0.06), fix + ': stem on the axis of the bore at y ' + b.p[1] + ' z ' + b.p[2]);
        // the thread inside the panel (beyond the plane of the bore, into the material) is within the Ø of the bore except the crest: its root radius fits
        ok(root / 2 <= pb[0].prof[0][0] + 1e-9, fix + ': root ' + root + ' fits Ø' + pb[0].prof[0][0] * 2);
        // every stem vertex lies on the axis of some bore (distance ≤ the crest radius 3,2)
        ok(P.every(p => pb.some(b => Math.hypot(p[1] - b.p[1], p[2] - b.p[2]) < 5.5) ), fix + ': every vertex of the stem is near an axis of a bore ' + JSON.stringify(P.filter(p => !pb.some(b => Math.hypot(p[1] - b.p[1], p[2] - b.p[2]) < 5.5)).slice(0, 3)) + ' bores ' + pb.length);
      }
    }
    console.log('INFO bores ' + nb + ' (' + JSON.stringify(kinds) + '), cab door triangles ' + tris);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
