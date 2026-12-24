// Batch ew3 in a real browser (playwright): dist/kontur.html over http. The panel with the bus N (ШНИ-6, blue insulator) and PE (yellow-green insulator) standing upright across the rail, with the wires:
// the front, from the side, a close view of the bars. Pictures tests/out/ew3-*.png; no page errors. KONTUR_BEFORE=1 + KONTUR_DIST=<old dist> builds the same scene from an old build: pictures tests/out/ew3-before-*.png.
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
    const PRE = BEFORE ? 'ew3-before-' : 'ew3-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const IDS = ['iek-shni-6x9-12', 'em-av-1p'];
    if (!BEFORE)
      for (const id of IDS)
        ok(fs.existsSync(path.join(DIST, 'models', id + '.kmb')), id + ' is not built (npm run build)');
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
          return r.fulfill({
            body: fs.readFileSync(path.join(THREE_DIR, m[1])),
            contentType: 'application/javascript'
          });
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
      // a clipping plane (keeps n·p + c >= 0) and the field of view: the section views
      const clip = (n, c, fov) =>
        pg.evaluate(
          ({ n, c, fov }) => {
            const V3 = window.__kontur.V3;
            V3.r.clippingPlanes = n ? [new THREE.Plane(new THREE.Vector3(n[0], n[1], n[2]), c)] : [];
            V3.cam.fov = fov;
            V3.cam.updateProjectionMatrix();
          },
          { n, c, fov }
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
      // the panel on the wall: row 1 — the main breaker, four breakers 1P, the bus N; row 2 — four breakers 1P, the bus PE; the cover and the door off, the wires on
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        K.addEnt({
          type: 'wall',
          a: K.P(-500, 100),
          b: K.P(6500, 100),
          th: 200,
          h: 2700,
          z: 0,
          wt: K.S.curWt,
          layer: 'Стены'
        });
        const P_ = K.S.x.panel;
        P_.auto = false;
        P_.box = 54;
        P_.cover = false;
        P_.door = 'none';
        P_.autoW = true;
        const row1 = ['main2', 'mcb1', 'mcb1', 'mcb1', 'mcb1', 'nbus'];
        const row2 = ['mcb1', 'mcb1', 'mcb1', 'mcb1', 'pebus'];
        let n = 1,
          g = 1;
        P_.mods = [];
        for (const [ri, row] of [row1, row2].entries())
          for (const k of row)
            P_.mods.push({ id: 'm' + n++, k, r: '', g: k === 'mcb1' ? [g++] : [], label: '', row: ri });
        K.addEnt({ type: 'dev', kind: 'panel', p: K.P(1500, 0), rot: 0, z: 1700, layer: 'Электрика' });
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(8000);
      await clip(null, 0, 45);
      await cam(1500, -60, 1700, 1100, 0, 0.1);
      await shot('front');
      // the section at the bar N (x = 1315 + 6 modules of 17.5 + the middle of its place) seen from the side: the bar across the rail, the wires up and down
      await clip([-1, 0, 0], 1456 + 9, 25);
      await cam(1456, -60, 1790, 650, 1.45, 0.1);
      await shot('side');
      await cam(1456, -60, 1790, 300, 1.2, 0.25);
      await shot('side-close');
      await clip(null, 0, 45);
      await cam(1500, -60, 1760, 420, 0.35, 0.2);
      await shot('bars-close');
      if (!BEFORE)
        for (const id of IDS)
          ok(hits.filter(h => h === id + '.kmb').length === 1, id + ' is requested once: ' + hits.join());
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
