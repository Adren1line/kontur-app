// @timeout 600
// Blum from 3D Warehouse, batch 3 (bl4, tools/gen-blum-aventos.js, table B3): 98 models are in the library as data. Every article of the summary (tests/fixtures/blum-3dw-batch3.json: article,
// family, type, kind, triangles, size of the file in mm, number of parts) has a record with the same size (±1 mm, file axes x, y(up), z → Контур x, z, y) and the same triangles; its parts hold all
// the triangles; the numbers of the description of Blum agree with the geometry of the parts: the height of the drawer side M (91 mm), the length of the sides, runners, rails and caps by NL, the
// length of the cross rails and the front piece, the width of the trays. Every model is found by its article and is put into a mesh. Not taken: ZHI.533TI5A (its file is ZHI.533TI4A) and
// ZS4.650MU (its file is ZS4.400MU). The choice of the hinge, the plate, the runner, the drawer and the TIP-ON set of a cabinet does not change.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a.toFixed(2)} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'blum-3dw-batch3.json'), 'utf8'));
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    ok(T.length === 98 && new Set(T.map(t => t[0])).size === 98, 'summary: ' + T.length);
    const blum = LIBMODELS.filter(m => m.brand === 'Blum');
    const sizeOf = chunks => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const c of chunks) for (let i = 0; i < c.v.length; i++) (lo[i % 3] = Math.min(lo[i % 3], c.v[i])), (hi[i % 3] = Math.max(hi[i % 3], c.v[i]));
      return hi.map((v, i) => v - lo[i]);
    };
    let checked = 0;
    const byLen = (P, want, art) => {
      for (const [id, s] of Object.entries(P)) near(s[1], want, 0.3, art + ' length of ' + id);
      checked++;
    };
    for (const [art, , type, kind, tris, f, np] of T) {
      const recs = blum.filter(m => m.art === art);
      ok(recs.length === 1, 'one record of ' + art + ': ' + recs.length);
      const r = recs[0];
      ok(r.section === 'furniture' && r.type === type && r.meta.kind === kind && !r.def, `${art}: ${r.type} / ${r.meta.kind}`);
      ok(/[а-я]/i.test(r.name) && r.name.endsWith(' ' + art) && r.series, 'Russian name with the article: ' + r.name);
      ok(/3dwarehouse/.test(r.meta.src) && r.meta.descEn && !/\uFFFD/.test(r.name + r.meta.descEn), 'source of ' + art);
      const want = [f[0], f[2], f[1]];
      for (let i = 0; i < 3; i++) near(r.bbox[i + 3] - r.bbox[i], want[i], 1, `${art} size ${'xyz'[i]}`);
      ok(r.meta.tris === tris && r.tris <= tris && r.tris > tris * 0.85, // the baker drops the degenerate triangles
         `${art} triangles ${r.tris} vs ${tris}`);
      ok(r.parts.length === np, `${art} parts ${r.parts}`);
      const b = built.models.find(x => x.id === r.id);
      ok(b.file.length < 600000, 'kmb of ' + art);
      const m = kmbDecode(ab(b.rawBuf));
      ok(r.parts.reduce((s, p) => s + m.parts[p].reduce((q, c) => q + c.i.length / 3, 0), 0) === r.tris, art + ': the parts hold all the triangles');
      // found by the article, put into a mesh
      ok(libModelFind({ art }) === r, 'found by the article ' + art);
      libModelInject(r.id, m);
      const mb = MB();
      libModelPut(mb, libModel(r.id), r.parts, (x, y, z) => [x + 1000, y, z], false);
      let x0 = 1e9,
        x1 = -1e9;
      for (const q of mb.meshes()) for (let i = 0; i < q.pos.length; i += 3) (x0 = Math.min(x0, q.pos[i])), (x1 = Math.max(x1, q.pos[i]));
      near(x0, 1000 + r.bbox[0], 0.2, art + ' is put, x0');
      near(x1, 1000 + r.bbox[3], 0.2, art + ' is put, x1');
      // the numbers of the description against the geometry
      const P = Object.fromEntries(r.parts.map(p => [p, sizeOf(m.parts[p])])),
        W = sizeOf(r.parts.flatMap(p => m.parts[p])),
        M = r.meta;
      if (kind === 'cabinet-profile') {
        ok(M.load === (art.startsWith('450') ? 40 : 70) && M.nl === +art.slice(4, 7), art + ' load / NL ' + M.nl);
        byLen(P, M.nl - 5.5, art);
      } else if (kind === 'side') {
        byLen(P, M.nl - 6.8, art);
        for (const s of Object.values(P)) ok(s[2] - M.height >= 0 && s[2] - M.height <= 1.2, `${art} height ${s[2]} vs ${M.height}`);
      } else if (kind === 'boxcap') byLen(P, M.nl - 9.3, art);
      else if (/^ZR4\.\d{3}RS/.test(art)) byLen(P, M.nl - 5.5, art);
      else if (/RSIC$/.test(art)) byLen(P, M.nl + 2.2, art);
      else if (M.length) (near(W[0], M.length, 0.5, art + ' length'), checked++);
      else if (art === 'ZV4.1042M') (near(W[0], 1042, 0.5, art + ' length (catalogue)'), checked++);
      else if (kind === 'insert' && art !== 'ZHI.533TI4A') (near(W[0], M.width, 1, art + ' width'), checked++);
      else if (art === 'ZC7M0200') (near(W[0], M.width, 1.1, art + ' width'), checked++);
    }
    ok(checked === 46, 'compared with the description: ' + checked);
    // pairs and sets
    const of = a => blum.find(m => m.art === a);
    ok(of('T60H4540').parts.join() === of('T60H4140').parts.join() && of('T60H4540').parts.filter(p => /^unit/.test(p)).length === 2, 'TIP-ON set: two units');
    ok(of('T60H4570').meta.sameFileAs === 'T60H4540', 'the same file is told');
    ok(of('ZI4.0MS1').parts.length === 5 && of('ZL4M00808').parts.length === 4 && of('ZSF.345E.D1').parts.length === 3, 'exploded sets are split');
    ok(of('ZIF.71M0').meta.inFile && !of('ZIF.75D0.US').meta.inFile, 'one piece of a pair is told');
    // the plate …00 is 3 mm lower than the plate …30 of the same kind
    const thin = a => Math.min(...[0, 1, 2].map(i => of(a).bbox[i + 3] - of(a).bbox[i]));
    ok(of('174H7100I').meta.lift === 0, 'lift of 174H7100I');
    near(thin('174H7130I') - thin('174H7100I'), 3, 0.2, '174H71x0I: lift 3 − 0');
    // not taken
    ok(!of('ZHI.533TI5A') && !of('ZS4.650MU'), 'the wrong files are not taken');
    // the choice of the program is the same: no model of the batch is a default or is picked for a cabinet
    const arts = new Set(T.map(t => t[0]));
    for (const t of ['hinge', 'plate']) ok(!arts.has(libModelDef('furniture', t).art), 'default ' + t);
    for (const ov of [16, 8, -2]) {
      const p = hwHingePick(ov);
      ok(p && !arts.has(p.hinge.art) && !arts.has(p.plate.art), 'hinge for ' + ov);
    }
    ok(libModelsOf('furniture', 'drawer').length === 6, 'drawer records are not touched');
    ok(hwTipBmPick(500).art === 'T60L7540', 'TIP-ON set of a drawer');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: ' + e.message);
    process.exitCode = 1;
  }
})();
