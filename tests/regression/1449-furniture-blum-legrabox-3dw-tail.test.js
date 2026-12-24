// Blum from 3D Warehouse, batch 2, the rest (bl3, tools/gen-blum-aventos.js): 71 models downloaded by the owner on 2026-12-20 are in the library as data. Every article of the summary
// (tests/fixtures/blum-3dw-batch2b.json: article, family, triangles, size of the file in mm) has a record with the same size (±1 mm, file axes x, y(up), z → Контур x, z, y) and the
// same triangles. Drawer sets (kind drawer-set) carry the numbers of the description (height, load, NL) and are split into parts (8; 10 for height F — four front fixings; 7 for
// 773C50S0S / 773C50S0I — the rear fixing touches the runner, part runnerfix); the side profile is as high as the height of the description (+0…1.2 mm) and NL − 6.5 mm long.
// The accessories of the tail (ZA7, ZC7, ZV7, ZS7) are of type legrabox with their kind, T60L7340 — of type tipon. 770K40S0S is not taken (its file is the set 770C27S0S).
// Batch 1 and the 28 models of bl2 are not touched (their summaries stay as they were).
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', f), 'utf8'));
    const T = rd('blum-3dw-batch2b.json'),
      T2 = rd('blum-3dw-batch2.json');
    ok(T.length === 71 && T.every(t => t[1] === 'LEGRABOX'), 'summary: ' + T.length);
    const KIND = {
      'ZA7.5710.BT': 'cap',
      ZC7U10F0: 'divider',
      ZC7U10E0: 'gallery-connector',
      ZC7Q020SS: 'divider',
      ZC7Q010SS: 'divider',
      ZC7Q0P0FS: 'divider',
      ZC7A0P0C: 'adapter-plate',
      'ZV7.1043C01': 'front-piece',
      ZS7M650LU: 'stabilizer-set',
      ZS7M400LU: 'stabilizer-set',
      T60L7340: 'tipon-set'
    };
    const blum = LIBMODELS.filter(m => m.brand === 'Blum');
    for (const [art, , tris, f] of T) {
      const r = blum.find(m => m.art === art);
      ok(r, 'record of ' + art);
      const want = [f[0], f[2], f[1]],
        got = [0, 1, 2].map(i => r.bbox[i + 3] - r.bbox[i]);
      for (let i = 0; i < 3; i++) ok(Math.abs(got[i] - want[i]) <= 1, `${art} size ${got.map(v => v.toFixed(1))} vs ${want}`);
      ok(r.meta.tris === tris && /3dwarehouse/.test(r.meta.src), `${art} triangles ${r.meta.tris} vs ${tris}`);
      ok(fs.existsSync(path.join(ROOT, 'dist', 'models', r.id + '.kmb')) && fs.statSync(path.join(ROOT, 'dist', 'models', r.id + '.kmb')).size < 600000, 'kmb of ' + art);
      if (/^77/.test(art)) {
        ok(r.type === 'legrabox' && r.meta.kind === 'drawer-set', art + ' kind');
        const nl = +art.slice(4, 6) * 10;
        ok(r.meta.nl === nl && r.meta.load === (art[2] === '0' ? 40 : 70) && r.meta.heightLetter === art[3], `${art} meta ${JSON.stringify(r.meta)}`);
        const want = /^773C50/.test(art) ? 7 : art[3] === 'F' ? 10 : 8;
        ok(r.parts.length === want, `${art} parts ${r.parts.length} vs ${want}`);
        // the library record keeps the ids of the parts; the boxes are in model.json of the source (axes of the file, mm, the box is 0.5 mm wider on each side)
        const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'models', 'src', 'furniture', 'legrabox', r.id, 'model.json'), 'utf8')),
          side = src.parts.find(p => p.id === 'side1').select.box,
          h = side[3] - side[2] - 1,
          l = side[5] - side[4] - 1;
        ok(h - r.meta.height >= 0 && h - r.meta.height <= 1.2 && Math.abs(nl - 6.5 - l) <= 0.6, `${art} side ${h.toFixed(1)} × ${l.toFixed(1)}`);
      } else if (art === 'T60L7340') ok(r.type === 'tipon' && r.meta.kind === 'tipon-set' && r.meta.nlRange.join() === '350,750', 'T60L7340');
      else {
        const k = KIND[art] || (/^ZC7[SF]/.test(art) ? 'insert' : '?');
        ok(r.type === 'legrabox' && r.meta.kind === k, `${art} kind ${r.meta.kind} vs ${k}`);
        if (/^ZC7S/.test(art)) ok(r.meta.nl === +art.slice(4, 7) && r.meta.width === { RS1: 100, RS2: 200, BS3: 300 }[art.slice(-3)], art + ' NL / width');
      }
    }
    ok(!blum.some(m => m.art === '770K40S0S'), '770K40S0S must not be taken (its file is another set)');
    ok(T2.length === 28 && T2.every(([a]) => blum.some(m => m.art === a)), 'bl2 models kept');
    const b3 = new Set([...rd('blum-3dw-batch3.json'), ...rd('blum-3dw-batch4.json')].map(t => t[0])), // batches 3 and 4 (bl4, bl5): tests 1890, 1997
      leg = LIBMODELS.filter(m => m.type === 'legrabox' && !b3.has(m.art)).length;
    ok(leg === 2 + T2.length + T.length - 1, 'legrabox records ' + leg);
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: ' + e.message);
    process.exitCode = 1;
  }
})();
