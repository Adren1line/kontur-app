// Turns of the PE-Xc pipes «auto» in a real browser (playwright): a pack of seven Ø16 turning by 90° (the inner one with the elbow TECE 767016, the others by
// concentric arcs) and a closed square 1×1 m by one pipe (a circle R = 500), in the plan and in 3D. Pictures tests/out/w6-pack-plan.png, w6-pack-3d.png,
// w6-square-plan.png, w6-square-3d.png (looked at by the reviewer), no page errors.
// @timeout 400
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
      const pg = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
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
    const idle = pg =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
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
    const shot3 = async (pg, name) => {
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await idle(pg);
      await pg.waitForTimeout(900);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'w6-' + name + '.png'), timeout: 180000 });
    };
    const plan = async (pg, name, x, y, k) => {
      await pg.evaluate(
        ({ x, y, k }) => {
          const K = window.__kontur;
          K.setView('2d');
          K.wsView.all = true;
          K.view.k = k;
          K.view.a = 0;
          K.S.sel = new Set();
          K.changed();
          K.view.x = x;
          K.view.y = y;
          K.changed();
        },
        { x, y, k }
      );
      await pg.waitForTimeout(700);
      await pg.screenshot({ path: path.join(OUT, 'w6-' + name + '.png') });
    };
    const scene = (pg, which) =>
      pg.evaluate(which => {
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
            ins: 0,
            turns: 'auto'
          });
        if (which === 'pack')
          for (let k = 0; k < 7; k++) {
            const y = 50 * (6 - k),
              x = 370 - y;
            pipe(16, [
              [0, y],
              [x, y],
              [x, 370]
            ]);
          }
        else
          pipe(16, [
            [500, 0],
            [1000, 0],
            [1000, 1000],
            [0, 1000],
            [0, 0],
            [500, 0]
          ]);
        K.changed();
      }, which);
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      await scene(pg, 'pack');
      await plan(pg, 'pack-plan', 185, 170, 0.85);
      await shot3(pg, 'pack-3d');
      await pg.evaluate(() => 0);
      await cam(pg, 185, 185, 1000, 700, 0.5, 0.9);
      await pg.waitForTimeout(1500);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'w6-pack-3d.png'), timeout: 180000 });
      const tg = await pg.evaluate(() => {
        const out = new Set();
        for (const [, o] of window.__kontur.V3.objs)
          o.obj.traverse(m => {
            if (m.userData && m.userData.part && /^TECE /.test(m.userData.part))
              out.add(m.userData.part.replace(/:.*/, ''));
          });
        return [...out];
      });
      ok(tg.includes('TECE 767016'), 'the elbow of the inner pipe is drawn: ' + tg.join(', '));
      await scene(pg, 'square');
      await plan(pg, 'square-plan', 500, 480, 0.34);
      await shot3(pg, 'square-3d');
      await cam(pg, 500, 500, 1000, 2600, 0.5, 1.0);
      await pg.waitForTimeout(1500);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'w6-square-3d.png'), timeout: 180000 });
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
