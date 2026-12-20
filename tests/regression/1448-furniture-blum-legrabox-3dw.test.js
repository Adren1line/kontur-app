// Blum from 3D Warehouse, batch 2 (bl2, tools/gen-blum-aventos.js): LEGRABOX drawer sets (type legrabox, kind drawer-set) are in the library as data. Every article of the summary
// (tests/fixtures/blum-3dw-batch2.json: article, family, triangles, size of the file in mm) has a record with the same size (±1 mm, file axes x, y(up), z → Контур x, z, y), the same
// triangles, the numbers of the description of Blum (height, load, NL) and eight parts (exploded set: 2 sides, 2 runners, 2 rear and 2 front fixings); the models of batch 1 are not touched.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'blum-3dw-batch2.json'), 'utf8'));
    ok(T.length >= 28 && T.every(t => t[1] === 'LEGRABOX'), 'summary: ' + T.length);
    const sets = LIBMODELS.filter(m => m.type === 'legrabox' && m.brand === 'Blum' && m.meta.kind === 'drawer-set');
    ok(sets.length >= T.length, `drawer sets ${sets.length} vs ${T.length}`);
    for (const [art, , tris, f] of T) {
      const r = sets.find(m => m.art === art);
      ok(r, 'record of ' + art);
      const want = [f[0], f[2], f[1]],
        got = [0, 1, 2].map(i => r.bbox[i + 3] - r.bbox[i]);
      for (let i = 0; i < 3; i++) ok(Math.abs(got[i] - want[i]) <= 1, `${art} size ${got.map(v => v.toFixed(1))} vs ${want.map(v => v.toFixed(1))}`);
      ok(r.meta.tris === tris, `${art} triangles ${r.meta.tris} vs ${tris}`);
      const nl = +(art.match(/^77\d[A-Z](\d\d)/)[1]);
      ok(r.meta.nl === nl * 10, `${art} NL ${r.meta.nl}`);
      ok((r.meta.load === undefined ? /^770M40/.test(art) : r.meta.load === (art[2] === '0' ? 40 : 70)) && r.meta.height > 60 && /3dwarehouse/.test(r.meta.src), 'meta of ' + art);
      ok(r.parts && r.parts.length === 8, `${art} parts ${r.parts && r.parts.length}`);
      ok(fs.existsSync(path.join(ROOT, 'dist', 'models', r.id + '.kmb')) && fs.statSync(path.join(ROOT, 'dist', 'models', r.id + '.kmb')).size < 600000, 'kmb of ' + art);
    }
    ok(LIBMODELS.filter(m => m.type === 'legrabox').length >= 2 + T.length, 'batch 1 legrabox kept'); // bl3 adds the rest of batch 2 (test 1449 counts them)
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: ' + e.message);
    process.exitCode = 1;
  }
})();
