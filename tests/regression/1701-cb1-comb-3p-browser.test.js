// Batch cb1 in a real browser (playwright): dist/kontur.html over http. The panel with two rows of breakers: row 1 — 12 single-pole breakers
// with the row chosen 3P (the PIN comb of the SolidCraft model comb-3p-bus, L1 L2 L3 by turns), row 2 — four three-pole breakers (авто → 3P);
// then row 1 back to 1P. Pictures tests/out/cb1-*.png; the model file is requested; no page errors.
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
    const PRE = 'cb1-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const IDS = ['comb-3p-bus', 'comb-1p-bus', 'em-av-1p'];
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
        P_.comb = { 0: '3p' };
        const row1 = ['main2', ...Array(12).fill('mcb1')];
        const row2 = ['mcb3', 'mcb3', 'mcb3', 'mcb3'];
        const row3 = ['nbus', 'pebus'];
        let n = 1,
          g = 1;
        P_.mods = [];
        for (const [ri, row] of [row1, row2, row3].entries())
          for (const k of row)
            P_.mods.push({ id: 'm' + n++, k, r: '', g: /^mcb/.test(k) ? [g++] : [], label: '', row: ri });
        K.addEnt({ type: 'dev', kind: 'panel', p: K.P(1500, 0), rot: 0, z: 1700, layer: 'Электрика' });
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(8000);
      await cam(1500, -60, 1700, 1050, 0.7, 0.35);
      await shot('din-wide');
      await cam(1440, -60, 1830, 300, 0.55, 0.35);
      await shot('comb3-row1');
      await cam(1400, -60, 1840, 220, 0.35, 0.85);
      await shot('comb3-top');
      await cam(1400, -60, 1830, 200, 0.75, 0.12);
      await shot('comb3-side');
      await cam(1360, -60, 1866, 110, 0.35, 1.15);
      await shot('comb3-close');
      await cam(1360, -60, 1866, 120, 0.9, 0.35);
      await shot('comb3-close-side');
      await cam(1400, -60, 1700, 300, 0.55, 0.35);
      await shot('comb3-row2');
      await cam(1400, -60, 1720, 220, 0.35, 0.85);
      await shot('comb3-row2-top');
      // the same row 1 with the wires
      await pg.evaluate(() => {
        window.__kontur.S.x.panel.autoW = true;
        window.__kontur.changed();
      });
      await idle();
      await pg.waitForTimeout(5000);
      await cam(1440, -60, 1830, 330, 0.55, 0.35);
      await shot('comb3-wires');
      // row 1 back to 1P: the single-phase comb of the library (comb-1p-bus)
      await pg.evaluate(() => {
        window.__kontur.S.x.panel.comb = { 0: '1p' };
        window.__kontur.S.x.panel.autoW = false;
        window.__kontur.changed();
      });
      await idle();
      await pg.waitForTimeout(5000);
      await cam(1440, -60, 1830, 300, 0.55, 0.35);
      await shot('comb1-row1');
      for (const id of IDS) ok(hits.includes(id + '.kmb'), id + ' was not requested: ' + hits.join());
      ok(!errs.length, 'page errors: ' + errs.join(' | '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
