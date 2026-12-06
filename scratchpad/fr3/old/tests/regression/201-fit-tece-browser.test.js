// TECE fittings of the water supply in a real browser (playwright): dist/kontur.html over http, a scene of pipes with a tee on a run (20 / branch 16), a 16/16 coupling,
// a 20/16 reducer, an elbow 20 and a tee 25×16×20 (760544). On the first 3D build the fitting models and the sleeves (dist/models/tece-*.kmb) are requested once
// each, the pipe object gets the parts «TECE <art>: <name>» (the models, drawn at every distance), the 3D key of the pipes changes when the models arrive;
// as a file (offline) the procedural graphics stays (no TECE part) with one console message per failed model (not repeated) and no page errors.
// Pictures tests/out/e2-tee|coupling|reducer|elbow|tee3.png (near) and e2-far.png.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    for (const id of ['tece-760544', 'tece-766016', 'tece-767020', 'tece-704016'])
      ok(
        fs.existsSync(path.join(DIST, 'models', id + '.kmb')),
        'dist/models/' + id + '.kmb is not built (npm run build)'
      );
    const hits = [];
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (/\.kmb$/.test(f)) hits.push(path.basename(f));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        r.statusCode = 404;
        return r.end();
      }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const open = async url => {
      const pg = await (await b.newContext({ viewport: { width: 1100, height: 800 } })).newPage();
      pg.__errs = [];
      pg.__warns = [];
      pg.on('pageerror', e => pg.__errs.push(e.message));
      pg.on('console', m => {
        if (/Model library/.test(m.text())) pg.__warns.push(m.text());
      });
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({
            body: fs.readFileSync(path.join(THREE_DIR, m[1])),
            contentType: 'application/javascript'
          });
        return r.abort();
      });
      await pg.goto(url);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    const scene = pg =>
      pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const pipe = (d, pts) =>
          K.addEnt({
            type: 'pipe',
            sys: 'hvs',
            d,
            mat: 'PE-Xc (PEX) сшитый полиэтилен',
            pts: pts.map(p => K.P(p[0], p[1])),
            z: 1000,
            layer: 'Водоснабжение',
            ins: 0
          });
        pipe(20, [
          [0, 0],
          [1000, 0]
        ]);
        pipe(16, [
          [500, 0],
          [500, 500]
        ]);
        pipe(16, [
          [0, 1000],
          [400, 1000]
        ]);
        pipe(16, [
          [400, 1000],
          [800, 1000]
        ]);
        pipe(20, [
          [0, 1500],
          [400, 1500]
        ]);
        pipe(16, [
          [400, 1500],
          [800, 1500]
        ]);
        pipe(20, [
          [0, 2000],
          [400, 2000]
        ]);
        pipe(20, [
          [400, 2000],
          [400, 2400]
        ]);
        pipe(25, [
          [0, 2800],
          [400, 2800]
        ]);
        pipe(20, [
          [400, 2800],
          [800, 2800]
        ]);
        pipe(16, [
          [400, 2800],
          [400, 3200]
        ]);
        K.changed();
        K.setView('3d');
      });
    const idle = pg =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 60000 }
      );
    const tags = pg =>
      pg.evaluate(() => {
        const out = new Set();
        for (const [, o] of window.__kontur.V3.objs)
          o.obj.traverse(m => {
            if (m.userData && m.userData.part && /^TECE /.test(m.userData.part))
              out.add(m.userData.part.replace(/:.*/, ''));
          });
        return [...out];
      });
    const cam = (pg, x, y, z, dist, az, el) =>
      pg.evaluate(
        ({ x, y, z, dist, az, el }) => {
          const K = window.__kontur,
            V3 = K.V3;
          const t = new THREE.Vector3(x, y, z);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { x, y, z, dist, az, el }
      );
    const shot = async (pg, name) => {
      await pg.waitForTimeout(900);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'e2-' + name + '.png') });
    };
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      await scene(pg);
      await idle(pg);
      await pg.waitForTimeout(4000);
      const tg = await tags(pg);
      for (const a of ['TECE 760544', 'TECE 766016', 'TECE 767020', 'TECE 704016', 'TECE 704020', 'TECE 704025'])
        ok(tg.includes(a), a + ' is not drawn: ' + tg.join(', '));
      ok(
        tg.some(t => /^TECE 7605(09|11|14|15|16)|^TECE 7600/.test(t)),
        'tee on a run is drawn: ' + tg.join(', ')
      );
      const n0 = hits.length;
      ok(n0 >= 8 && new Set(hits).size === hits.length, 'every model is requested once: ' + hits.join(','));
      await cam(pg, 500, 0, 1000, 260, 0.5, 0.5);
      await shot(pg, 'tee');
      await cam(pg, 400, 1000, 1000, 200, 0.5, 0.4);
      await shot(pg, 'coupling');
      await cam(pg, 400, 1500, 1000, 200, 0.5, 0.4);
      await shot(pg, 'reducer');
      await cam(pg, 400, 2000, 1000, 260, 0.5, 0.5);
      await shot(pg, 'elbow');
      await cam(pg, 400, 2800, 1000, 300, 0.5, 0.5);
      await shot(pg, 'tee3');
      await cam(pg, 400, 1500, 1000, 6000, 0.5, 0.5);
      await shot(pg, 'far');
      const tf = await tags(pg);
      ok(tf.includes('TECE 766016'), 'drawn at every distance (no far LOD)');
      ok(hits.length === n0, 'the cache: no new requests');
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
      ok(!pg.__warns.length, 'no message when the models are loaded');
      await pg.context().close();
      // --- as a file: no models, the procedural graphics, one message
      const pf = await open('file://' + path.join(DIST, 'kontur.html'));
      await scene(pf);
      await idle(pf);
      await pf.waitForTimeout(1500);
      ok((await tags(pf)).length === 0, 'file://: no model parts');
      ok(
        pf.__warns.length >= 1 && new Set(pf.__warns).size === pf.__warns.length,
        'file://: one console message per model, got ' + pf.__warns.length
      );
      ok(!pf.__errs.length, 'file://: no page errors: ' + pf.__errs.join('; '));
      await pf.context().close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
