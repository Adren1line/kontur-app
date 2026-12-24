// Batch dr1 in a real browser (playwright): dist/kontur.html over http. The DIN rail TS35 on the mounting plate and the devices in its groove: the section from above through a row (a clipping plane), the general view. The side sections are drawn from the geometry (scratchpad, tests/out/dr1-section-*.png). Pictures tests/out/dr1-*.png; no page errors. KONTUR_BEFORE=1 + KONTUR_DIST=<old dist> builds the same scene from an old build:
// pictures tests/out/dr1-before-*.png. The numbers (the gap rail – plate, the offset of the groove) are in 1169.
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
    const PRE = BEFORE ? 'dr1-before-' : 'dr1-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const IDS = ['comb-1p-bus', 'em-av-1p', 'em-av-2p', 'iek-shni-6x9-12'];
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
      // the panel on the wall: two rows (a main breaker, breakers 1P, the bus N; the breakers 1P of 2P, the bus PE), the front cover off, the door off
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
        P_.autoW = false;
        const row1 = ['main2', 'mcb1', 'mcb1', 'mcb1', 'mcb1', 'mcb1', 'mcb1', 'nbus'];
        const row2 = ['mcb2', 'mcb2', 'mcb1', 'mcb1', 'mcb1', 'mcb1', 'pebus'];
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
      // the row 1 axis is at z = 1825; the 1P breaker of the module 3: x = 1500 − 185 + 27.5 + 35 + 8.75
      await clip(null, 0, 45);
      await cam(1500, -60, 1760, 1100, 0.6, 0.35);
      await shot('wide');
      // from above through the row: the plate, the rail, the devices cut at the height of the axis of the rail + 8 mm
      await clip([0, 0, -1], 1833, 14);
      await cam(1500, -45, 1825, 900, 0, 1.5);
      await shot('top');
      await clip([0, 0, -1], 1833, 8);
      await cam(1386, -45, 1825, 520, 0, 1.5);
      await shot('top-close');
      await clip(null, 0, 45);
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
