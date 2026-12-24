// @timeout 600
// Blum from 3D Warehouse, batch 4 (bl5, tools/gen-blum-aventos.js, table B4): 97 models are in the library as data. Every article of the summary (tests/fixtures/blum-3dw-batch4.json: article,
// series, type, kind, triangles, size of the file in mm, number of parts) has a record with the same size (±1 mm, file axes x, y(up), z → Контур x, z, y) and the same triangles; its parts hold all
// the triangles; the numbers of the description of Blum agree with the geometry: the length of the runners and the drawer sides by NL, the width and the depth of the ORGA-LINE sets, the trays, the
// divider profile, the front piece, the spacer. Every model is found by its article and is put into a mesh. Not taken: ZSI.500FI1 (its geometry is ZSI.550FI1), T51.1400 and 79A9498BT (3D Warehouse
// has no glb of them). The choice of the hinge, the plate, the runner, the drawer and the TIP-ON set of a cabinet does not change.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a.toFixed(2)} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'blum-3dw-batch4.json'), 'utf8'));
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    ok(T.length === 97 && new Set(T.map(t => t[0])).size === 97, 'summary: ' + T.length);
    const blum = LIBMODELS.filter(m => m.brand === 'Blum');
    const sizeOf = chunks => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const c of chunks) for (let i = 0; i < c.v.length; i++) (lo[i % 3] = Math.min(lo[i % 3], c.v[i])), (hi[i % 3] = Math.max(hi[i % 3], c.v[i]));
      return hi.map((v, i) => v - lo[i]);
    };
    let checked = 0;
    // the length over NL of a runner, by the series (as measured in the files), and NL from the article (three digits, or in tenths: 5330 → 533)
    const LEN = [
      [/^554H/, 26.3],
      [/^563[FH]/, 14],
      [/^563\./, 11.5],
      [/^763H/, 13.5],
      [/^763\./, 8],
      [/^769\./, 11],
      [/^769R5330S$/, 13],
      [/^769R5337SF$/, 26.4]
    ];
    const NLOF = a => +a.replace(/^\d{3}[A-Z.]/, '').slice(0, 3);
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
      const W = sizeOf(r.parts.flatMap(p => m.parts[p])),
        M = r.meta;
      const over = /^578/.test(art) ? -2.8 : /^378/.test(art) ? 0 : /^563H?\.?2290|^563F2290/.test(art) ? 30 : art === '554H2290B01' ? 45 : LEN.find(([re]) => re.test(art))?.[1];
      if (type === 'runner' || kind === 'side') {
        ok(M.nl === NLOF(art) && (kind === 'side' || M.load === (art.startsWith('769') ? 60 : art.startsWith('763') ? 40 : 30)), `${art} NL ${M.nl}, load ${M.load}`);
        near(W[1] - M.nl, over, 1.6, art + ' length − NL');
        checked++;
      } else if (kind === 'insert') {
        near(W[0], M.width, 0.5, art + ' width');
        near(W[1], M.nl - 26, 0.3, art + ' depth');
        checked++;
      } else if (kind === 'tray') (near(W[0], M.width, 0.5, art + ' width'), near(W[1], M.length, 0.7, art + ' length'), checked++);
      else if (art === 'Z40H1077A') (near(W[0], M.length, 0.2, art + ' length'), checked++);
      else if (art === 'Z31L1036A') (near(W[0], 1036, 0.5, art + ' length (catalogue)'), checked++);
      else if (art === 'T59.3570') (near(W[0], M.thickness, 0.2, art + ' thickness'), checked++);
    }
    ok(checked === 57, 'compared with the description: ' + checked);
    // pairs, sets, hinges
    const of = a => blum.find(m => m.art === a);
    ok(of('295H5750').parts.join() === 'lock1,strike1,lock2,strike2' && of('T51.1700.23').parts.join() === 'lock1,lock2' && of('ZS7M686MU').parts.join() === 'rod,rack', 'sets are split');
    ok(of('578.5501B').meta.inFile && !of('769R5337SF').meta.inFile && of('769R5337SF').meta.pair, 'one piece of a pair is told');
    // the brackets of the heights D and B: 224 − 160 = 64 mm in the description and in the geometry
    const hz = a => of(a).bbox[5] - of(a).bbox[2];
    near(hz('Z30D000SL') - hz('Z30B000S.04'), 64, 0.2, 'brackets D − B');
    const hm = a => { const m = of(a).meta; return [m.angle, m.frontAngle, m.overlay, m.fix].join(); };
    ok(hm('79A5491BT') === ',-30,максимальная,inserta' && hm('79T9580') === '95,,вкладная,press' && hm('79T8530') === '60,,,press' && hm('79T5550') === '110,45,,screw', 'facts of the hinges');
    // not taken
    ok(!of('ZSI.500FI1') && !of('T51.1400') && !of('79A9498BT'), 'the wrong files are not taken');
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
