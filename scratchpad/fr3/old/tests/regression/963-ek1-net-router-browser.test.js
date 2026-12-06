// Batch ek1 (archive el2) in a real browser (playwright): dist/kontur.html over http. Wi-Fi routers with four antennas drawn by the owner model: on a shelf and on a wall, the six-antenna one stays drawn by the program; the model file is requested once;
// pictures tests/out/ek1net-*.png; no page errors. KONTUR_BEFORE=1 + KONTUR_DIST=<old dist> builds the same scene from an old build: pictures tests/out/ek1net-before-*.png.
// @timeout 600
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
    const BEFORE = !!process.env.KONTUR_BEFORE;
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    const PRE = BEFORE ? 'ek1net-before-' : 'ek1net-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const IDS = ['net-router-4ant'];
    if (!BEFORE) for (const id of IDS) ok(fs.existsSync(path.join(DIST, 'models', id + '.kmb')), id + ' is not built (npm run build)');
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
    try {
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 760 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const idle = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 300000 }
        );
      const cam = (x, y, z, dist, az, el) =>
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
      const shot = async name => {
        await pg.waitForTimeout(900);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      await pg.evaluate(() => {
        window.__kontur.sample('flat');
        window.__kontur.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(3000);
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        K.addEnt({ type: 'wall', a: K.P(-500, 100), b: K.P(6500, 100), th: 200, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
        const base = (model, extra) => ({ type: 'net', kind: 'router', model, std: 'ac', b24: true, b5: true, b6: false, tx: 18, gain: 3, ch24: 'auto', ch5: 'auto', pwr: 'outlet', link: 'wifi', label: '', layer: 'Электрика', rot: Math.PI, ...extra });
        K.addEnt(base('rt-ac1200', { p: K.P(800, -300), mount: 'desk', z: 1000 }));
        K.addEnt(base('rt-ax3000', { p: K.P(2000, 0), mount: 'wall', z: 1900 }));
        K.addEnt(base('rt-axe5400', { p: K.P(3400, -300), mount: 'desk', z: 1000, std: 'axe', b6: true }));
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(8000);
      await cam(2000, -150, 1300, 4200, 0.3, 0.3);
      await shot('routers-wide');
      await cam(800, -300, 1130, 900, 0.5, 0.3);
      await shot('router-desk');
      await cam(800, -300, 1130, 800, 1.45, 0.15);
      await shot('router-desk-side');
      await cam(2000, 0, 2000, 900, 0.5, 0.25);
      await shot('router-wall');
      await cam(2000, 0, 2000, 800, 1.45, 0.15);
      await shot('router-wall-side');
      await cam(3400, -300, 1130, 900, 0.5, 0.3);
      await shot('router-6ant-program');
      if (!BEFORE) {
        for (const id of IDS) ok(hits.filter(h => h === id + '.kmb').length === 1, id + ' is requested once: ' + hits.join());
      }
      ok(!errs.length, 'page errors: ' + errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
