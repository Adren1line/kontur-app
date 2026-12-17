// Vertical face on the border of two ceilings of different height in a real browser (playwright): the lower ceiling starts between two
// samples of the old step; pictures tests/out/ce2-<tag>-*.png (CE2_DIST / CE2_TAG: another build, «before»).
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
    const DIST = process.env.CE2_DIST || path.join(ROOT, 'dist');
    const TAG = process.env.CE2_TAG || 'after';
    const OUT = path.join(ROOT, 'tests', 'out');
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
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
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
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const W = (a, b) => K.addEnt({ type: 'wall', a, b, th: 200, h: 3000, z: 0, layer: 'Стены' });
        W(K.P(-100, 0), K.P(4100, 0));
        W(K.P(4000, -100), K.P(4000, 3100));
        W(K.P(4100, 3000), K.P(-100, 3000));
        W(K.P(0, 3100), K.P(0, -100));
        const C = (pts, z) =>
          K.addEnt({
            type: 'ceil',
            kind: 'gkl',
            pts: pts.map(([x, y]) => K.P(x, y)),
            z,
            gap: 400,
            sys: 'П112',
            layers: 1,
            sheet: 'ГКЛ',
            stepB: 1000,
            stepC: 500,
            stepH: 900,
            str: { mat: 'pvc', fin: 'mat', prof: 'shadow', col: '#f4f4f2' },
            fin: { col: '#f1f0ea' },
            layer: 'Потолки'
          });
        // the lower ceiling starts at y = 1590, between two samples of the old 200 mm step
        C([[100, 100], [2500, 100], [2500, 2900], [100, 2900]], 2600);
        C([[2500, 1590], [3900, 1590], [3900, 2900], [2500, 2900]], 2400);
        K.changed();
        K.setView('3d');
      });
      const idle = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 60000 }
        );
      await idle();
      await pg.waitForTimeout(1500);
      await idle();
      const cam = (tx, ty, tz, dist, az, el) =>
        pg.evaluate(
          ({ tx, ty, tz, dist, az, el }) => {
            const K = window.__kontur,
              V3 = K.V3;
            const t = new THREE.Vector3(tx, ty, tz);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, dist);
            V3.cam.up.set(0, 0, 1);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { tx, ty, tz, dist, az, el }
        );
      const shot = async name => {
        await pg.waitForTimeout(700);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, `ce2-${TAG}-${name}.png`) });
      };
      // from the room of the lower ceiling: the step at x = 2500 from y = 1590 on, the free edge above it
      await cam(2500, 1590, 2500, 1700, 0.7, -0.35);
      await shot('step');
      await cam(2500, 1590, 2500, 1500, 2.6, -0.25);
      await shot('step-b');
      // the boards are in the scene: the step and the free edge are two parts of the board mesh
      const nb = await pg.evaluate(() => {
        let n = 0;
        for (const [, o] of window.__kontur.V3.objs) o.obj.traverse(m => m.userData && m.userData.part === 'Короб / перепад ГКЛ' && n++);
        return n;
      });
      console.log('board meshes', nb);
      ok(!errs.length, 'page errors: ' + errs);
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
