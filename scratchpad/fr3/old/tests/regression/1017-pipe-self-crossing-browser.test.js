// A pipe that crosses itself goes round its own earlier segment, in a real browser (playwright): a PPR loop (four 45° elbows), a PEX loop (an arc)
// and the exception — the end of the pipe touches its own segment (no crossover). Pictures tests/out/self-ppr-top.png, self-ppr-side.png, self-pex-top.png,
// self-pex-side.png, self-ring.png. Env SELF_DIST=<dir> shoots an older build («before») with prefix SELF_PREFIX and without the checks. @timeout 600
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
    const DIST = process.env.SELF_DIST || path.join(ROOT, 'dist');
    const PRE = process.env.SELF_PREFIX || 'self';
    const CHECK = !process.env.SELF_DIST;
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
        const loop = (x0, pts) => pts.map(p => [p[0] + x0, p[1]]);
        const L = [[0, 0], [1500, 0], [1500, 700], [700, 700], [700, -500]];
        pipe('hvs', 20, loop(0, L));
        const px = pipe('hvs', 16, loop(4000, L));
        px.mat = 'PE-Xc (PEX) сшитый полиэтилен';
        pipe('hvs', 20, loop(8000, [[0, 0], [1500, 0], [1500, 700], [700, 700], [700, 0]]));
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
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + '-' + name + '.png'), timeout: 180000 });
    };
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      await scene(pg);
      await idle(pg);
      await pg.waitForTimeout(5000);
      const tg = await tags(pg);
      if (CHECK) {
        ok(tg.PPR >= 2, 'the 45° elbows of the PPR loop are drawn: ' + JSON.stringify(tg));
        const cr = await pg.evaluate(() => window.__kontur.pipeCross().map(c => ({ by: c.by, e45: !!c.e45, flex: !!c.flex, self: !!c.self })));
        ok(cr.length === 2 && cr.filter(c => c.self && c.e45).length === 1 && cr.filter(c => c.self && c.flex).length === 1, 'two self crossovers, none at the ring: ' + JSON.stringify(cr));
      }
      await cam(pg, 700, 100, 1010, 900, 0.0001, 1.25);
      await shot(pg, 'ppr-top');
      await cam(pg, 700, 0, 1015, 600, Math.PI / 2, 0.03);
      await shot(pg, 'ppr-side');
      await cam(pg, 4700, 100, 1010, 900, 0.0001, 1.25);
      await shot(pg, 'pex-top');
      await cam(pg, 4700, 0, 1015, 600, Math.PI / 2, 0.03);
      await shot(pg, 'pex-side');
      await cam(pg, 8700, 100, 1010, 900, 0.0001, 1.25);
      await shot(pg, 'ring');
      ok(!CHECK || hits.filter(h => /ppr-elbow45/.test(h)).length === 1, 'the elbow model is requested once: ' + hits.join(', '));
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
