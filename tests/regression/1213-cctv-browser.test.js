// cc1: video surveillance in a real browser (playwright): the plan with the fields of view of three cameras (shadow of a partition, DORI levels) and the 3D models of a dome, a bullet, a PTZ and a recorder with the translucent zone on the floor;
// pictures tests/out/cctv-*.png; no page errors.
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
    const BEFORE = false;
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    const PRE = 'cctv-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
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
        K.ensureLayer('Слаботочка');
        const W = (a, b, c, d, th = 200) => K.addEnt({ type: 'wall', a: K.P(a, b), b: K.P(c, d), th, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
        W(0, 0, 8000, 0, 300);
        W(8000, 0, 8000, 4000, 300);
        W(8000, 4000, 0, 4000, 300);
        W(0, 4000, 0, 0, 300);
        W(4500, 0, 4500, 2200, 100);
        const cam = (model, extra) => ({ type: 'net', kind: 'cam', model, lens: 0, tilt: 25, env: 'in', link: 'lan', std: null, b24: false, b5: false, b6: false, tx: 0, gain: 0, ch24: 'auto', ch5: 'auto', pwr: 'poe', label: '', layer: 'Слаботочка', ...extra });
        K.addEnt(cam('cam-dh-hfw2441s', { p: K.P(150, 2000), rot: -Math.PI / 2, mount: 'wall', z: 2500, fov: 95, kbps: 6144 }));
        K.addEnt(cam('cam-hik-2143g2', { p: K.P(7850, 3000), rot: Math.PI / 2, mount: 'wall', z: 2500, fov: 103, kbps: 8000 }));
        K.addEnt(cam('cam-hik-2de2a404', { p: K.P(2000, 1500), rot: -Math.PI / 4, mount: 'ceil', z: 2650, fov: 60, kbps: 4096, tilt: 40 }));
        K.addEnt({ type: 'net', kind: 'nvr', model: 'nvr-hik-7608', p: K.P(1000, 3800), rot: Math.PI, mount: 'desk', z: 1000, hdd: 2, hddTb: 4, days: 14, std: null, b24: false, b5: false, b6: false, tx: 0, gain: 0, ch24: 'auto', ch5: 'auto', pwr: 'outlet', link: 'lan', label: '', layer: 'Слаботочка' });
        K.changed();
        K.setView('2d');
        K.wsView.all = true;
        K.view.a = 0;
        K.S.sel = new Set();
        K.zoomExtents();
        K.changed();
      });
      await pg.evaluate(() => {
        const b = [...document.querySelectorAll('button,div,span')].find(x => x.children.length === 0 && x.textContent.trim() === 'План');
        if (b) b.click();
      });
      await pg.waitForTimeout(600);
      await pg.evaluate(() => {
        window.__kontur.zoomExtents();
        window.__kontur.changed();
      });
      await pg.evaluate(() => {
        const b = document.querySelector('#wsbar button[data-ws="elec"]');
        if (b) b.click();
        window.__kontur.changed();
      });
      await pg.waitForTimeout(900);
      await pg.screenshot({ path: path.join(OUT, PRE + 'plan.png') });
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await idle();
      await pg.waitForTimeout(6000);
      await cam(4000, 2000, 0, 11000, 0.2, 0.9);
      await shot('3d-top');
      await cam(150, 2000, 2400, 1400, 1.1, 0.25);
      await shot('bullet');
      await cam(2000, 1500, 2600, 1200, 0.6, 0.2);
      await shot('ptz');
      await cam(7850, 3000, 2450, 1200, -1.0, 0.25);
      await shot('dome');
      await cam(1000, 3800, 1000, 900, 0.5, 0.3);
      await shot('nvr');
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
