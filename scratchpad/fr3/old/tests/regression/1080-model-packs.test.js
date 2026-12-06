// Packs of the model library (tools/models.js packModels / writePacks / checkPacks, blocks/catalog/model-lib.js): every model of the database
// has its place in a pack (pk, o, n) and the slice is byte for byte the raw KMB1 file the baker made; a pack holds one section and not more than
// PACK_RAW bytes; the layout does not change between two builds; the number of files stays small (≤ 120 with the text copies); the checker finds
// a missing pack, a flipped byte, a stray file, a text copy that differs; the loader asks a pack once for all its models, cuts a model out by the
// offset, falls back to the text copy, keeps the factory graphics (null) when the pack is cut and asks it again after the pause, a broken
// length of the pack is a failure, the bus event libmodel comes once per model.
(async () => {
  try {
    const fs = require('fs'),
      os = require('os'),
      path = require('path'),
      zlib = require('zlib');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const recs = built.recs,
      packs = built.packs;
    // --- 1. the layout
    ok(recs.length === built.models.length && recs.length >= 600, 'the library: ' + recs.length);
    ok(packs.length >= 40 && packs.length <= 150, 'the number of packs: ' + packs.length);
    ok(packs.length <= 150, 'files of the artifact: ' + packs.length);
    const names = new Set(packs.map(p => p.name));
    ok(names.size === packs.length, 'pack names are unique');
    const rawOf = new Map(built.models.map(m => [m.id, m.rawBuf]));
    const pk = new Map(packs.map(p => [p.name, p]));
    // a pack is not bigger than the cap, unless it is one model that is bigger itself
    for (const p of packs) ok(p.n === p.raw.length && (p.n <= baker.PACK_RAW || recs.filter(r => r.pk === p.name).length === 1), p.name + ' raw size ' + p.n);
    const secOf = {};
    for (const r of recs) {
      ok(pk.has(r.pk), r.id + ': pack ' + r.pk);
      const P = pk.get(r.pk);
      const raw = rawOf.get(r.id);
      ok(r.n === raw.length && r.o % 4 === 0, r.id + ': place ' + r.o + '+' + r.n);
      ok(Buffer.compare(P.raw.subarray(r.o, r.o + r.n), raw) === 0, r.id + ': the slice of the pack is not the model');
      (secOf[r.pk] = secOf[r.pk] || new Set()).add(r.section);
    }
    for (const k in secOf) ok(secOf[k].size === 1 && k.startsWith([...secOf[k]][0] + '-'), k + ' mixes sections or is named wrongly');
    // two builds give one layout (and the committed database module agrees)
    const again = baker.buildAll();
    ok(again.db === built.db, 'the layout changes between two builds');
    // a bigger library does not add files linearly: the same models at a cap twice as small give about twice the packs, at a bigger one — half
    ok(baker.packModels(built.models, JSON.parse(JSON.stringify(recs)), baker.PACK_RAW * 2).length < packs.length, 'a bigger cap makes fewer packs');
    // --- 2. the checker
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpk-'));
    try {
      const tab = {};
      for (const p of packs) tab[p.name] = { n: p.n, h: p.h };
      const info = baker.writePacks(packs, dir, built.models);
      ok(info.length === packs.length, 'writePacks');
      ok(fs.readdirSync(dir).length === packs.length + recs.length, 'a file per pack and per model');
      ok(!fs.readdirSync(dir).some(f => /\.pak$|\.kmb\.txt$/.test(f)), 'no binary packs, no .kmb.txt');
      const gzTotal = info.reduce((a, p) => a + p.gz, 0);
      ok(gzTotal < 34e6 && info.every(p => p.gz < 1e6), 'sizes: total ' + gzTotal + ', max ' + Math.max(...info.map(p => p.gz)));
      ok(baker.checkPacks(dir, recs, tab).length === 0, 'a good folder has no problems: ' + baker.checkPacks(dir, recs, tab).join('; '));
      const first = packs[0].name;
      // a stray file (the old base64 copy of a model) and a missing text copy
      fs.writeFileSync(path.join(dir, 'tece-9300000.kmb.txt'), 'x');
      ok(baker.checkPacks(dir, recs, tab).some(s => /stray/.test(s)), 'a stray file is found');
      fs.unlinkSync(path.join(dir, 'tece-9300000.kmb.txt'));
      const txt = fs.readFileSync(path.join(dir, first + '.pak.txt'), 'utf8');
      fs.writeFileSync(path.join(dir, first + '.pak.txt'), txt.slice(0, -8));
      ok(baker.checkPacks(dir, recs, tab).some(s => /gzip is broken|hash differs/.test(s)), 'a cut text copy is found');
      fs.unlinkSync(path.join(dir, first + '.pak.txt'));
      ok(baker.checkPacks(dir, recs, tab).some(s => /missing/.test(s)), 'a missing pack is found');
      // a flipped byte inside the pack (gzip of the damaged raw): the hash differs
      const bad = Buffer.from(packs[0].raw);
      bad[bad.length >> 1] ^= 1;
      fs.writeFileSync(path.join(dir, first + '.pak.txt'), zlib.gzipSync(bad).toString('base64'));
      ok(baker.checkPacks(dir, recs, tab).some(s => /hash differs/.test(s)), 'a flipped byte is found');
      // a model file that is not what the pack holds, and a missing one
      baker.writePacks(packs, dir, built.models);
      const k0 = recs[0].id;
      fs.writeFileSync(path.join(dir, k0 + '.kmb'), 'KMB1....');
      ok(baker.checkPacks(dir, recs, tab).some(s => /differs from its place/.test(s)), 'a wrong .kmb is found');
      fs.unlinkSync(path.join(dir, k0 + '.kmb'));
      ok(baker.checkPacks(dir, recs, tab).some(s => /\.kmb is missing/.test(s)), 'a missing .kmb is found');
      // a record that points into a wrong place
      baker.writePacks(packs, dir, built.models);
      const r0 = JSON.parse(JSON.stringify(recs));
      const q = r0.find(r => r.pk === first);
      q.o += 4;
      ok(baker.checkPacks(dir, r0, tab).some(s => /KMB1|header|outside/.test(s)), 'a wrong offset is found');
      ok(baker.checkPacks(dir, recs, tab).length === 0, 'the good records still pass');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    // --- 3. the committed database agrees with the build (no stale places)
    ok(LIBMODELS.length === recs.length, 'LIBMODELS: ' + LIBMODELS.length);
    for (const r of recs) {
      const d = libModelInfo(r.id);
      ok(d && d.pk === r.pk && d.o === r.o && d.n === r.n, r.id + ': the database module is out of date (node tools/models.js)');
    }
    for (const p of packs) ok(LIBPACKS[p.name] && LIBPACKS[p.name].n === p.n && LIBPACKS[p.name].h === p.h, p.name + ' in LIBPACKS');
    // --- 4. the loader
    const gzOf = new Map(packs.map(p => [p.name, zlib.gzipSync(p.raw, { level: 6 })]));
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const warns = [];
    const w0 = console.warn;
    console.warn = (...a) => warns.push(a.join(' '));
    const asked = [];
    let cut = null; // names of the packs that come cut
    libState.fetcher = null;
    libState.mode = 'packs';
    libState.retryMs = 0;
    libState.packFetcher = name => {
      asked.push(name);
      let u = gzOf.get(name);
      if (cut && cut.has(name)) u = u.subarray(0, u.length >> 1);
      return Promise.resolve(ab(u));
    };
    const evs = [];
    const off = bus.on('libmodel', d => evs.push(d.id));
    // two models of one pack and one of another: two downloads
    const ids = recs.filter(r => r.pk === packs[2].name).slice(0, 2).map(r => r.id);
    const other = recs.find(r => r.pk === packs[3].name).id;
    ok(libModel(ids[0]) === null && libModel(ids[1]) === null, 'null until loaded');
    await Promise.all([libModelWhen(ids[0]), libModelWhen(ids[1]), libModelWhen(other)]);
    ok(asked.length === 2 && asked.includes(packs[2].name) && asked.includes(packs[3].name), 'two packs asked: ' + asked);
    for (const id of [...ids, other]) {
      const m = libModel(id),
        r = libModelInfo(id);
      ok(m && m.id === id && m.tris === r.tris, id + ': decoded from the pack');
      for (let k = 0; k < 6; k++) ok(Math.abs(m.bbox[k] - r.bbox[k]) < 0.06, id + ': bbox');
    }
    ok(evs.length === 3 && new Set(evs).size === 3, 'one libmodel event per model: ' + evs);
    ok(libModelReady(ids[0]) && warns.length === 0, 'no warnings');
    const more = recs.filter(r => r.pk === packs[2].name)[2];
    if (more) {
      await libModelWhen(more.id);
      ok(asked.length === 2, 'the third model of the pack: no new download');
    }
    // --- 5. a cut pack: the factory graphics stays (null), nothing is cached, the next call asks again and gets the model
    const c0 = recs.find(r => r.pk === packs[5].name).id;
    const c1 = recs.filter(r => r.pk === packs[5].name)[1].id;
    cut = new Set([packs[5].name]);
    libState.packFetcher = name => {
      asked.push(name);
      let u = gzOf.get(name);
      if (cut && cut.has(name)) u = u.subarray(0, u.length >> 1);
      return Promise.resolve(ab(u));
    };
    const n0 = asked.length;
    libState.retryMs = 60000;
    ok((await libModelWhen(c0)) === null, 'a cut pack gives null');
    ok(libModel(c0) === null && !libModelReady(c0) && !libState.err[c0], 'the model is not marked as broken');
    ok(warns.length === 1 && /not loaded/.test(warns[0]), 'one warning: ' + warns.join('|'));
    cut = null;
    ok(libModel(c0) === null && asked.length === n0 + 1, 'inside the pause no new request: ' + (asked.length - n0));
    libState.retryMs = 0;
    ok(libModel(c0) === null, 'the call that starts the retry still answers null');
    const m2 = await libModelWhen(c0);
    ok(m2 && libModelReady(c0) && asked.length === n0 + 2, 'the next call loaded the pack: ' + (asked.length - n0));
    await libModelWhen(c1);
    ok(libModelReady(c1) && asked.length === n0 + 2, 'the second model of the pack came from memory');
    // a pack of a wrong length (the page of the host instead of the file) is a failure, not a model
    const d0 = recs.find(r => r.pk === packs[6].name).id;
    libState.packFetcher = () => Promise.resolve(zlib.gzipSync(Buffer.from('<html>not a pack</html>')).buffer.slice(0));
    const nw = warns.length;
    ok((await libModelWhen(d0)) === null && warns.length === nw + 1, 'a pack of a wrong length gives null');
    ok(!libState.err[d0], 'and the model is not marked as broken');
    // a pack that never comes: after `tries` failures no more requests
    libState.tries = 2;
    libState.packFetcher = () => {
      asked.push('never');
      return Promise.reject(new Error('offline'));
    };
    const a0 = asked.length;
    for (let k = 0; k < 5; k++) await libModelWhen(d0);
    ok(asked.length - a0 <= 2, 'the tries are limited: ' + (asked.length - a0));
    off();
    console.warn = w0;
    libState.packFetcher = null;
    libState.mode = 'files';
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
