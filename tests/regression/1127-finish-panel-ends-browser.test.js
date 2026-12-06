// fp3 in a real browser (playwright): panels of a wall finish along the faces of the walls — an L-corner, a T-joint, a 45° joint and a pilon
// with four outer corners, on the plan and in 3D. Pictures tests/out/fp3-*.png (KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: fp3-before-*.png).
// The plan: the panels end on the face of the abutting wall (the strip does not go into it), the outer corner of the pilon is reached.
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
    const PRE = BEFORE ? 'fp3-before-' : 'fp3-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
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
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      await pg.waitForTimeout(800);
      await pg.evaluate(() => {
        const K = window.__kontur,
          P = K.P;
        K.sample('villa');
        K.S.ents.length = 0;
        K.wsView.all = true;
        const w = (a, b, th) => K.addEnt({ type: 'wall', a, b, th, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
        const walls = [
          w(P(0, 0), P(4000, 0), 200),
          w(P(0, 0), P(0, 3000), 200),
          w(P(2000, 100), P(2000, 2000), 100),
          w(P(3000, 100), P(3800, 900), 100)
        ];
        const pil = [P(5200, 0), P(5800, 0), P(5800, 400), P(5200, 400)];
        for (let i = 0; i < 4; i++) walls.push(w(pil[i], pil[(i + 1) % 4], 200));
        for (const e of walls)
          e.zones = [-1, 1].map(side => ({
            id: 'z' + e.id + side, side, k: 'veneer', x0: 0, x1: 1e6, z0: 0, z1: 2700, mount: 'surface', th: 16, col: '#a7764a', joint: 'none'
          }));
        for (const l of K.S.layers) l.on = true;
        K.view.x = 2700;
        K.view.y = 600;
        K.view.k = 0.22;
        K.view.a = 0;
        K.changed();
        K.render();
      });
      await pg.waitForTimeout(600);
      await pg.screenshot({ path: path.join(OUT, PRE + 'plan.png'), clip: { x: 100, y: 60, width: 820, height: 560 } });
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.view.x = 5500;
        K.view.y = 200;
        K.view.k = 0.5;
        K.render();
      });
      await pg.waitForTimeout(400);
      await pg.screenshot({ path: path.join(OUT, PRE + 'plan-pilon.png'), clip: { x: 100, y: 60, width: 820, height: 560 } });
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.view.x = 2700;
        K.view.y = 600;
        K.view.k = 0.22;
        K.render();
      });
      // the plan is drawn without errors and the panel strips are on it (brown pixels)
      const brown = await pg.evaluate(() => {
        const cv = document.getElementById('cv'),
          d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] > 120 && d[i] - d[i + 2] > 50 && d[i] - d[i + 1] > 20) n++;
        return n;
      });
      ok(brown > 200, 'panel strips on the plan: ' + brown);
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await pg.waitForFunction(() => window.__kontur.V3.objs && window.__kontur.V3.objs.size > 0, null, { timeout: 300000 });
      await pg.waitForTimeout(3000);
      const cam = (x, y, z, dist, az, el) =>
        pg.evaluate(
          ({ x, y, z, dist, az, el }) => {
            const K = window.__kontur,
              V3 = K.V3;
            const t = new THREE.Vector3(x, y, z);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, dist);
            V3.cam.up.set(0, 0, 1);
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
      await cam(5500, 200, 1300, 6000, 5.5, 0.55);
      await shot('3d-pilon');
      await cam(2200, 800, 1000, 7000, 0.6, 0.7);
      await shot('3d-joints');
      ok(!errs.length, 'page errors: ' + errs.join(' | '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
})();
