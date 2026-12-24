// Blum from 3D Warehouse, batch 1 (bl1, tools/gen-blum-aventos.js): 98 AVENTOS items (types lift, liftfix) and 2 LEGRABOX items (legrabox) are in the library as data:
// every article of the summary of the conversion (tests/fixtures/blum-3dw-batch1.json: article, family, triangles, size of the file in mm) has a record with the same size
// (±1 mm, axes of the file x, y(up), z → Контур x, z, y; 20K5501 is millimetres in the file, the summary says metres) and the same triangles, the .kmb is baked
// and below the limit; the models of earlier batches (servo, drawer, hinge) keep their numbers.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'blum-3dw-batch1.json'), 'utf8'));
    ok(T.length === 100, 'summary has 100 articles');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll(); // throws when a model is over the limit of the baker (0.6 MB) or out of the ±1638 mm range
    const b3 = new Set([3, 4].flatMap(n => JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', `blum-3dw-batch${n}.json`), 'utf8')).map(t => t[0]))); // batches 3 and 4 (bl4, bl5): tests 1890, 1997
    ok(built.recs.filter(r => /^(lift|liftfix|legrabox)$/.test(r.type) && r.brand === 'Blum' && !/^(77[03]|Z[ACVS]7)/.test(r.art) && !b3.has(r.art)).length === 100, 'baked 100'); // bl3: the LEGRABOX accessories of batch 2 (ZA7, ZC7, ZV7, ZS7) are not of batch 1
    const of = t => LIBMODELS.filter(m => m.type === t && m.brand === 'Blum');
    ok(of('lift').length === 70, 'lift ' + of('lift').length);
    ok(of('liftfix').length === 28, 'liftfix ' + of('liftfix').length);
    ok(of('legrabox').filter(m => /^(ZI7\.0M07|ZS4)/.test(m.art)).length === 2, 'legrabox of batch 1 ' + of('legrabox').length); // batch 2 (bl2) adds the drawer sets, test 1448
    ok(of('servo').length === 20, 'servo of earlier batches unchanged ' + of('servo').length);
    for (const [art, fam, tris, f] of T) {
      const r = LIBMODELS.find(m => m.art === art && /^(lift|liftfix|legrabox)$/.test(m.type));
      ok(r, 'record of ' + art);
      ok((fam === 'LEGRABOX') === (r.type === 'legrabox'), 'family of ' + art);
      const k = art === '20K5501' ? 0.001 : 1;
      const want = [f[0], f[2], f[1]].map(v => v * k), // Контур x, y(room), z(up)
        got = [0, 1, 2].map(i => r.bbox[i + 3] - r.bbox[i]);
      for (let i = 0; i < 3; i++) ok(Math.abs(got[i] - want[i]) <= 1, `${art} size ${got.map(v => v.toFixed(1))} vs ${want.map(v => v.toFixed(1))}`);
      ok(r.meta.tris === tris, `${art} triangles ${r.meta.tris} vs ${tris}`);
      ok(r.meta.kind && r.meta.descEn && /3dwarehouse/.test(r.meta.src), 'meta of ' + art);
      ok(r.series, 'series of ' + art);
    }
    // the baked files: under the limit of the baker (0.6 MB), the heaviest one is the CLIP top hinge of AVENTOS HF (57 626 triangles)
    const h = LIBMODELS.find(m => m.art === '78Z5530T28');
    ok(h && h.tris > 50000, 'heaviest model');
    ok(fs.statSync(path.join(ROOT, 'dist', 'models', 'blum-22l3900.kmb')).size > 1000, 'kmb baked');
    ok(!LIBMODELS.some(m => m.type === 'drawer' && m.meta && m.meta.nl === undefined), 'every drawer keeps meta.nl (hwDrawerPick)');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: ' + e.message);
    process.exitCode = 1;
  }
})();
