// The crossover of a PPR pipe over other pipes in a real browser (playwright): four 45° elbows (models), the pipe goes up at 45°, straight over and down at 45°.
// One pipe over one, and one over a bundle of three. The PPR parts are drawn, no page errors. Pictures tests/out/x45-one.png, x45-bundle.png, x45-side.png. @timeout 600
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
    for (const id of ['ppr-elbow45-20'])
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
        const pipe = (sys, d, pts) =>
          K.addEnt({ type: 'pipe', sys, d, mat: 'PPR PN20 армированный', pts: pts.map(p => K.P(p[0], p[1])), z: 1000, layer: 'Водоснабжение', ins: 0 });
        pipe('hvs', 25, [[0, 0], [1200, 0]]);
        pipe('gvs', 20, [[600, -500], [600, 500]]);
        for (const y of [0, 60, 120]) pipe('hvs', 20, [[3000, y], [4200, y]]);
        pipe('gvs', 20, [[3600, -500], [3600, 700]]);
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
        { timeout: 240000 }
      );
    const tags = pg =>
      pg.evaluate(() => {
        const out = {};
        for (const [, o] of window.__kontur.V3.objs)
          o.obj.traverse(m => {
            if (m.userData && m.userData.part && /^(PPR|Резьбовая вставка)/.test(m.userData.part)) {
              const k = m.userData.part.replace(/:.*/, '');
              out[k] = (out[k] || 0) + 1;
            }
          });
        return out;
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
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'x45-' + name + '.png'), timeout: 180000 });
    };
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      await scene(pg);
      await idle(pg);
      await pg.waitForTimeout(5000);
      const tg = await tags(pg);
      ok(tg.PPR >= 2, 'the 45° elbows of both crossing pipes are drawn: ' + JSON.stringify(tg));
      await cam(pg, 600, 0, 1010, 420, 0.7, 0.45);
      await shot(pg, 'one');
      await cam(pg, 600, 0, 1015, 380, Math.PI / 2, 0.03);
      await shot(pg, 'side');
      await cam(pg, 3600, 60, 1010, 520, 0.7, 0.45);
      await shot(pg, 'bundle');
      ok(hits.filter(h => /ppr-elbow45/.test(h)).length === 1, 'the elbow model is requested once: ' + hits.join(', '));
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
      await pg.context().close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
