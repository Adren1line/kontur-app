// Batch ek3 in a real browser (playwright): dist/kontur.html over http. The panel with the buses N / PE of IEK / TDM models, the comb bus over the breakers and the cross module КНШ 4x7 instead of the drawn ones:
// every model file is requested once; pictures tests/out/ek3-*.png; no page errors. KONTUR_BEFORE=1 + KONTUR_DIST=<old dist> builds the same scene from an old build: pictures tests/out/ek3-before-*.png.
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
    const PRE = BEFORE ? 'ek3-before-' : 'ek3-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const IDS = ['iek-shni-6x9-20', 'comb-1p-bus', 'knsh-4x7', 'em-av-1p', 'em-av-2p'];
    const IDS2 = ['tdm-bus-n-8x12-8', 'iek-shni-6x9-24', 'iek-pen-ynn11-24-100'];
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
      // a panel on a wall: three rows of devices (the third: the conditional Wi-Fi controller with its antenna along the row), the front cover off, the door off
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
        const row1 = ['main2', 'mcb1', 'mcb1', 'mcb1', 'mcb1', 'mcb1', 'mcb1', 'nbus'];
        const row2 = ['mcb1', 'mcb1', 'mcb1', 'mcb1', 'mcb1', 'mcb1', 'mcb1', 'mcb1', 'pebus'];
        const row3 = ['cross', 'mcb1', 'mcb1', 'mcb1'];
        let n = 1,
          g = 1;
        P_.mods = [];
        for (const [ri, row] of [row1, row2, row3].entries())
          for (const k of row)
            P_.mods.push({ id: 'm' + n++, k, r: '', g: k === 'mcb1' ? [g++] : [], label: '', row: ri });
        K.addEnt({ type: 'dev', kind: 'panel', p: K.P(1500, 0), rot: 0, z: 1700, layer: 'Электрика' });
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(8000);
      await cam(1500, -60, 1700, 1000, 0, 0.0);
      await shot('din-front');
      await cam(1500, -60, 1700, 1050, 0.7, 0.35);
      await shot('din-wide');
      await cam(1620, -60, 1825, 330, 0.55, 0.3);
      await shot('bus-n');
      await cam(1620, -60, 1700, 330, 0.55, 0.3);
      await shot('bus-pe');
      await cam(1400, -60, 1825, 330, 0.55, 0.3);
      await shot('comb-row1');
      // the same row without the wires: the comb bus over the breakers, from above and from the front
      await pg.evaluate(() => {
        window.__kontur.S.x.panel.autoW = false;
        window.__kontur.changed();
      });
      await idle();
      await pg.waitForTimeout(4000);
      await cam(1400, -60, 1840, 260, 0.35, 0.85);
      await shot('comb-top');
      await cam(1400, -60, 1830, 220, 0.75, 0.15);
      await shot('comb-side');
      await cam(1620, -60, 1825, 300, 0.4, 0.75);
      await shot('bus-n-nowires');
      await cam(1400, -60, 1575, 330, 0.55, 0.3);
      await shot('cross');
      await cam(1620, -60, 1825, 300, -0.8, 0.5);
      await shot('bus-n-left');
      // the other bars: 6 lines (TDM of 8 screws on both), then 23 lines (PEN of 24 on PE, ШНИ-24 on N)
      const rowsPanel = rows =>
        pg.evaluate(rows => {
          const K = window.__kontur;
          const P_ = K.S.x.panel;
          let n = 1,
            g = 1;
          P_.mods = [];
          P_.autoW = true;
          for (const [ri, row] of rows.entries())
            for (const k of row)
              P_.mods.push({ id: 'q' + n++, k, r: '', g: k === 'mcb1' ? [g++] : [], label: '', row: ri });
          K.changed();
        }, rows);
      const mc = n => Array(n).fill('mcb1');
      await rowsPanel([[...mc(6), 'nbus', 'pebus']]);
      await idle();
      await pg.waitForTimeout(6000);
      await cam(1560, -60, 1825, 330, 0.5, 0.3);
      await shot('bus-tdm');
      await rowsPanel([[...mc(8), 'pebus'], mc(8), [...mc(7), 'nbus']]);
      await idle();
      await pg.waitForTimeout(6000);
      await cam(1600, -60, 1825, 330, 0.5, 0.3);
      await shot('bus-pen');
      await cam(1600, -60, 1575, 330, 0.5, 0.3);
      await shot('bus-shni24');
      if (!BEFORE) {
        for (const id of IDS2)
          ok(hits.filter(h => h === id + '.kmb').length === 1, id + ' is requested once: ' + hits.join());
        for (const id of IDS)
          ok(hits.filter(h => h === id + '.kmb').length === 1, id + ' is requested once: ' + hits.join());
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
