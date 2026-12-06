// Model files and packs in a real browser (playwright): the static server of dist/ counts the requests to models/. The demo «вилла» in 3D:
// in the mode of files (the default) only <id>.kmb are asked, each once, no pack (the numbers are the «before» of the packs); with ?models=packs only
// <pack>.pak.txt are asked, each once, and the requests are fewer than the models; one model from each of 8 packs has the triangle count and the box of
// its record; a host that refuses the files (404, or a page instead of the file) is asked once, the page switches to the packs for the session and the
// model that met the refusal comes from its pack; a cut connection does not switch the mode: the factory graphics (null) stays and the next call
// after the pause loads the file / the pack. Pictures: tests/out/pk-villa-3d-<mode>.png, tests/out/pk-models.png.
// @timeout 600
// PK_DIST: another build (the numbers are only printed).
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http'),
      zlib = require('zlib');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = process.env.PK_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    ok(fs.readdirSync(path.join(DIST, 'models')).some(f => /\.pak\.txt$/.test(f)), 'dist/models/*.pak.txt is not built (npm run build)');
    // the records of the database: id → pack, tris, bbox (read from the generated module, no build needed)
    const dbText = fs.readFileSync(path.join(ROOT, 'src', 'blocks', 'catalog', 'model-db.js'), 'utf8');
    const REC = new Function(
      'return ' + /export const LIBMODELS = (\[[\s\S]*?\n\]);/.exec(dbText)[1]
    )();
    const PACKS = new Function('return ' + /export const LIBPACKS = (\{[\s\S]*?\n\});/.exec(dbText)[1])();
    // the host: 'ok' serves everything; 'nokmb' answers 404 to a .kmb; 'page' answers a .kmb with a page of the host (200, text/html)
    const startServer = mode => {
      const S = { reqs: [], cutOnce: new Set(), mode };
      S.srv = http.createServer((q, r) => {
        const u = decodeURIComponent(q.url.split('?')[0]);
        const f = path.join(DIST, u);
        if (u.startsWith('/models/')) S.reqs.push(path.basename(f));
        if (u.startsWith('/models/') && /\.kmb$/.test(f) && S.mode === 'page') {
          r.setHeader('content-type', 'text/html');
          return r.end('<!doctype html><title>host</title>');
        }
        if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory() || (S.mode === 'nokmb' && /\.kmb$/.test(f))) {
          r.statusCode = 404;
          return r.end();
        }
        const body = fs.readFileSync(f);
        const name = path.basename(f);
        if (S.cutOnce.has(name)) {
          S.cutOnce.delete(name);
          r.setHeader('content-length', body.length);
          r.write(body.subarray(0, body.length >> 1));
          return setTimeout(() => r.destroy(), 50); // the connection is cut in the middle
        }
        r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : f.endsWith('.txt') ? 'text/plain' : 'application/octet-stream');
        r.end(body);
      });
      return new Promise(res => S.srv.listen(0, '127.0.0.1', () => ((S.port = S.srv.address().port), res(S))));
    };
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const page = async (S, query = '') => {
      const pg = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage();
      pg.errs = [];
      pg.warns = [];
      pg.on('pageerror', e => pg.errs.push(e.message));
      pg.on('console', m => m.type() === 'warning' && /Model library/.test(m.text()) && pg.warns.push(m.text()));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${S.port}/kontur.html${query}`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    // the geometry of a decoded model: triangles and the box (mm)
    const geom = (pg, ids) =>
      pg.evaluate(async ids => {
        const K = window.__kontur,
          out = {};
        await Promise.all(ids.map(id => K.libModelWhen(id)));
        for (const id of ids) {
          const m = K.libModel(id);
          if (!m) {
            out[id] = null;
            continue;
          }
          let nt = 0;
          const lo = [1e9, 1e9, 1e9],
            hi = [-1e9, -1e9, -1e9];
          for (const k in m.parts)
            for (const c of m.parts[k]) {
              nt += c.i.length / 3;
              for (let i = 0; i < c.v.length; i += 3)
                for (let a = 0; a < 3; a++) {
                  lo[a] = Math.min(lo[a], c.v[i + a]);
                  hi[a] = Math.max(hi[a], c.v[i + a]);
                }
            }
          out[id] = { nt, lo, hi };
        }
        return out;
      }, ids);
    const size = f => (fs.existsSync(path.join(DIST, 'models', f)) ? fs.statSync(path.join(DIST, 'models', f)).size : 0);
    const allIds = REC.map(r => r.id);
    const checkGeom = (r, m) => {
      ok(m, r.id + ' did not load');
      ok(m.nt === r.tris, `${r.id}: ${m.nt} triangles, the record has ${r.tris}`);
      for (let a = 0; a < 3; a++) ok(Math.abs(m.lo[a] - r.bbox[a]) < 0.06 && Math.abs(m.hi[a] - r.bbox[a + 3]) < 0.06, `${r.id}: box ${a}`);
    };
    // the villa in 3D: returns { reqs, ready, bytes }
    const villa = async (S, query, tag) => {
      const pg = await page(S, query);
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.setView('3d');
      });
      await pg.waitForFunction(() => window.__kontur.V3.objs && window.__kontur.V3.objs.size > 0, null, { timeout: 60000 });
      let stable = 0,
        lastN = -1;
      for (let i = 0; i < 80 && stable < 4; i++) {
        await pg.waitForTimeout(1000);
        const rd = (await pg.evaluate(ids => ids.filter(id => window.__kontur.libModelReady(id)).length, allIds)) * 1000 + S.reqs.length;
        stable = rd === lastN && rd > 1000 ? stable + 1 : 0;
        lastN = rd;
      }
      const reqs = S.reqs.slice();
      const ready = await pg.evaluate(ids => ids.filter(id => window.__kontur.libModelReady(id)), allIds);
      const bytes = reqs.reduce((a, f) => a + size(f), 0);
      console.log(`${tag}: villa asks ${reqs.length} file(s) of models/, ${ready.length} model(s) ready, ${bytes} bytes`);
      if (process.env.PK_LIST && tag === 'files') fs.writeFileSync(process.env.PK_LIST, ready.join('\n'));
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, `pk-villa-3d-${tag}.png`) });
      ok(pg.errs.length === 0, 'page errors: ' + pg.errs.join(' | '));
      return { pg, reqs, ready, bytes };
    };
    try {
      // --- 1. the mode of files: .kmb of every model once, no pack
      const S1 = await startServer('ok');
      const v1 = await villa(S1, '', 'files');
      ok(v1.ready.length > 30, 'the villa has models: ' + v1.ready.length);
      ok(v1.reqs.every(f => /\.kmb$/.test(f)), 'only model files are asked: ' + v1.reqs.filter(f => !/\.kmb$/.test(f)));
      ok(new Set(v1.reqs).size === v1.reqs.length && v1.reqs.length === v1.ready.length, 'each model file once: ' + v1.reqs.length + ' for ' + v1.ready.length + '; not ready: ' + v1.reqs.filter(f => !v1.ready.includes(f.replace(/\.kmb$/, ''))) + '; twice: ' + v1.reqs.filter((f, i) => v1.reqs.indexOf(f) !== i) + '; warns ' + v1.pg.warns);
      ok(v1.pg.warns.length === 0, 'no warnings: ' + v1.pg.warns);
      // a model that is cut in the middle: null, the mode stays (the next file is a file), the next call after the pause loads it
      const spare = REC.filter(r => !v1.ready.includes(r.id));
      const [c0, c1] = [spare[0], spare[1]];
      S1.cutOnce.add(c0.id + '.kmb');
      const w0 = v1.pg.warns.length;
      ok((await v1.pg.evaluate(id => window.__kontur.libModelWhen(id).then(m => !!m), c0.id)) === false, 'a cut file gives no model');
      ok(v1.pg.warns.length === w0 + 1, 'one warning');
      const g1 = await geom(v1.pg, [c1.id]);
      checkGeom(c1, g1[c1.id]);
      ok(S1.reqs.slice(v1.reqs.length).join() === c0.id + '.kmb,' + c1.id + '.kmb', 'the cut did not switch the mode: ' + S1.reqs.slice(v1.reqs.length));
      await v1.pg.waitForTimeout(3300);
      await v1.pg.evaluate(id => window.__kontur.libModel(id), c0.id);
      await v1.pg.waitForFunction(id => window.__kontur.libModelReady(id), c0.id, { timeout: 20000 });
      ok(S1.reqs.filter(f => f === c0.id + '.kmb').length === 2, 'asked again once');
      await v1.pg.context().close();
      S1.srv.close();
      // --- 2. the mode of packs by the address: packs only, fewer requests than models
      const S2 = await startServer('ok');
      const v2 = await villa(S2, '?models=packs', 'packs');
      ok(v2.reqs.every(f => /\.pak\.txt$/.test(f)), 'only packs are asked: ' + v2.reqs);
      ok(new Set(v2.reqs).size === v2.reqs.length, 'each pack once: ' + v2.reqs);
      const usedPacks = new Set(v2.ready.map(id => REC.find(r => r.id === id).pk));
      ok(v2.reqs.length === usedPacks.size && v2.ready.length > v2.reqs.length, `${v2.reqs.length} requests for ${v2.ready.length} models`);
      ok(v2.ready.length === v1.ready.length, 'the same models as in the mode of files: ' + v2.ready.length + ' vs ' + v1.ready.length);
      // geometry of models of 8 packs equals the records
      const byPack = new Map();
      for (const r of REC) if (!byPack.has(r.pk)) byPack.set(r.pk, r);
      const pick = [...byPack.values()].filter((r, i) => i % Math.max(1, Math.floor(byPack.size / 8)) === 0).slice(0, 8);
      ok(pick.length === 8 && new Set(pick.map(r => r.pk)).size === 8, 'eight packs: ' + pick.length);
      const n0 = S2.reqs.length;
      const g = await geom(v2.pg, pick.map(r => r.id));
      for (const r of pick) checkGeom(r, g[r.id]);
      const fresh = S2.reqs.slice(n0);
      ok(fresh.every(f => /\.pak\.txt$/.test(f)) && new Set(fresh).size === fresh.length && fresh.length <= 8, 'the new requests are packs, once: ' + fresh);
      const n1 = S2.reqs.length;
      await geom(v2.pg, pick.map(r => r.id));
      ok(S2.reqs.length === n1, 'the cache: no new requests');
      // a picture of the models of five packs side by side
      await v2.pg.evaluate(ids => {
        const K = window.__kontur;
        const g = new THREE.Group();
        let x = 0;
        for (const id of ids) {
          const m = K.libModel(id);
          const gg = new THREE.Group();
          for (const k in m.parts)
            for (const c of m.parts[k]) {
              const geo = new THREE.BufferGeometry();
              geo.setAttribute('position', new THREE.BufferAttribute(c.v, 3));
              geo.setIndex(new THREE.BufferAttribute(c.i, 1));
              geo.computeVertexNormals();
              gg.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c.col || '#99a', side: THREE.DoubleSide })));
            }
          const bb = new THREE.Box3().setFromObject(gg);
          const sz = bb.getSize(new THREE.Vector3());
          const sc = 400 / Math.max(sz.x, sz.y, sz.z, 1);
          gg.scale.setScalar(sc);
          gg.position.set(x - ((bb.min.x + bb.max.x) / 2) * sc, -((bb.min.y + bb.max.y) / 2) * sc, 3000 - ((bb.min.z + bb.max.z) / 2) * sc);
          g.add(gg);
          x += 500;
        }
        K.V3.scene.add(g);
        K.S.ents.length = 0;
        K.changed();
        const t = new THREE.Vector3(x / 2 - 250, 0, 3000);
        K.V3.ctl.target.copy(t);
        K.V3.cam.position.set(t.x, -2600, 3500);
        K.V3.cam.lookAt(t);
        K.V3.ctl.update();
        K.V3.ctl.dispatchEvent({ type: 'change' });
        K.req3 && K.req3();
      }, pick.slice(0, 5).map(r => r.id));
      await v2.pg.waitForTimeout(900);
      await v2.pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'pk-models.png') });
      // a pack cut in the middle: null, the next call after the pause loads it, the second model comes from memory
      const cp = REC.find(r => !usedPacks.has(r.pk) && REC.filter(q => q.pk === r.pk).length >= 2);
      const cp2 = REC.filter(r => r.pk === cp.pk)[1];
      S2.cutOnce.add(cp.pk + '.pak.txt');
      const wp = v2.pg.warns.length;
      ok((await v2.pg.evaluate(id => window.__kontur.libModelWhen(id).then(m => !!m), cp.id)) === false, 'a cut pack gives no model');
      ok(v2.pg.warns.length === wp + 1 && (await v2.pg.evaluate(id => !window.__kontur.libModelReady(id), cp.id)), 'one warning, not ready');
      await v2.pg.waitForTimeout(3300);
      await v2.pg.evaluate(id => window.__kontur.libModel(id), cp.id);
      await v2.pg.waitForFunction(id => window.__kontur.libModelReady(id), cp.id, { timeout: 20000 });
      ok(S2.reqs.filter(f => f === cp.pk + '.pak.txt').length === 2, 'the pack is asked again once');
      const g2 = await geom(v2.pg, [cp.id, cp2.id]);
      checkGeom(cp, g2[cp.id]);
      checkGeom(cp2, g2[cp2.id]);
      ok(S2.reqs.filter(f => f === cp.pk + '.pak.txt').length === 2, 'the second model of the pack came from memory');
      await v2.pg.context().close();
      S2.srv.close();
      // --- 3. a host that refuses the files (404, or a page instead of the file): one refusal, then only packs
      for (const hostMode of ['nokmb', 'page']) {
        const S3 = await startServer(hostMode);
        const p3 = await page(S3);
        const a = REC.find(r => r.section === 'plumbing');
        const bb = REC.find(r => r.pk !== a.pk && r.section === 'plumbing');
        const ga = await geom(p3, [a.id]);
        checkGeom(a, ga[a.id]);
        ok(S3.reqs.join() === a.id + '.kmb,' + a.pk + '.pak.txt', hostMode + ': the file refused once, then the pack: ' + S3.reqs);
        const gb = await geom(p3, [bb.id]);
        checkGeom(bb, gb[bb.id]);
        ok(S3.reqs.join() === a.id + '.kmb,' + a.pk + '.pak.txt,' + bb.pk + '.pak.txt', hostMode + ': then only packs: ' + S3.reqs);
        ok(p3.warns.length === 0 && p3.errs.length === 0, hostMode + ': no messages: ' + p3.warns + p3.errs);
        await p3.context().close();
        S3.srv.close();
      }
      // --- 4. the number of files next to the page
      const files = fs.readdirSync(path.join(DIST, 'models'));
      const packsN = files.filter(f => /\.pak\.txt$/.test(f)).length;
      ok(packsN === Object.keys(PACKS).length && packsN <= 150 && files.length === packsN + REC.length, 'files in models/: ' + files.length + ', packs ' + packsN);
      console.log('files in dist/models:', files.length, '; packs:', packsN, 'bytes', files.filter(f => /\.pak\.txt$/.test(f)).reduce((a, f) => a + size(f), 0));
    } finally {
      await b.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
