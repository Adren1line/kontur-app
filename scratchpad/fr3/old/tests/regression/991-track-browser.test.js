// @timeout 400
// Track from the model in a real browser: the recessed magnetic track in a ceiling (GKL strips at 12.5 mm under the flanges, the niche between them),
// before (the model is not served: the plain box) and after (the section of the model): general view from below, the end and the corner close up,
// the cut of the ceiling at the end of the track, the track with modules, and the surface track (stays drawn by the program).
// Pictures tests/out/et1-<name>-before.png / et1-<name>-after.png (look at them: the profile is flush with the ceiling, the open side down, the corner is closed).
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
    ok(
      fs.existsSync(path.join(DIST, 'models', 'track-gs-inmag-25.kmb')),
      'dist/models/track-gs-inmag-25.kmb is not built (npm run build)'
    );
    let withModels = true;
    const hits = [];
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (/\.kmb(\.txt)?$/.test(f)) {
        hits.push(q.url);
        if (!withModels) {
          r.statusCode = 404;
          return r.end();
        }
      }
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
    const open = async () => {
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 760 } })).newPage();
      pg.__errs = [];
      pg.on('pageerror', e => pg.__errs.push(e.message));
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
      return pg;
    };
    const scene = pg =>
      pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const tr = K.addEnt({
          type: 'track',
          kind: 'mag48',
          mount: 'recessed',
          col: 'black',
          z: 2700,
          drop: 400,
          stocks: [3000, 2000],
          pts: [K.P(0, 0), K.P(2400, 0), K.P(2400, 1600)],
          layer: 'Освещение'
        });
        const sf = K.addEnt({
          type: 'track',
          kind: 'mag48',
          mount: 'surface',
          col: 'black',
          z: 2700,
          drop: 400,
          stocks: [3000, 2000],
          pts: [K.P(0, 3000), K.P(2400, 3000)],
          layer: 'Освещение'
        });
        for (const [t, kind] of [
          [500, 'spot'],
          [1300, 'lin'],
          [2900, 'spot2'],
          [3600, 'pend']
        ])
          K.addEnt({
            type: 'tmod',
            track: tr.id,
            host: tr.id,
            t,
            kind,
            pw: 10,
            cct: 3000,
            beam: 36,
            tilt: 30,
            drop: 500,
            layer: 'Освещение'
          });
        window.__tr = tr;
        window.__sf = sf;
        K.changed();
        K.setView('3d');
      });
    const show = (pg, what) =>
      pg.evaluate(what => {
        const K = window.__kontur;
        for (const o of K.V3.objs.values()) o.obj.visible = false;
        if (window.__g) K.V3.scene.remove(window.__g);
        const g = new THREE.Group();
        const add = o => o && g.add(o);
        add(K.XT.track.build3(window.__tr));
        if (what !== 'plain')
          for (const m of K.S.ents) if (m.type === 'tmod' && m.track === window.__tr.id) add(K.XT.tmod.build3(m));
        if (what === 'surface') add(K.XT.track.build3(window.__sf));
        // the ceiling: GKL strips 12.5 thick under the flanges, the niche |y| < 14 along the track (the section is cut at x = 0, the end of the track)
        const mat = new THREE.MeshLambertMaterial({ color: 0xdedcd4 });
        const strip = (x0, x1, y0, y1) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, 12.5), mat);
          m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 2700 + 6.25);
          g.add(m);
        };
        strip(0, 2386, -700, -14);
        strip(0, 2386, 14, 1700);
        strip(2386, 2414, -700, -14);
        strip(2386, 2414, 1614, 1700);
        strip(2414, 3200, -700, 1700);
        K.V3.scene.add(g);
        window.__g = g;
        K.req3 && K.req3();
      }, what);
    const cam = (pg, tx, ty, tz, dist, az, el) =>
      pg.evaluate(
        ({ tx, ty, tz, dist, az, el }) => {
          const V3 = window.__kontur.V3;
          for (const o of V3.objs.values()) o.obj.visible = false; // objects built after show()
          V3.scene.traverse(m => {
            if (!(m.isMesh || m.isLine || m.isLineSegments || m.isPoints)) return;
            for (let q = m; q; q = q.parent) if (q === window.__g) return;
            m.visible = false;
          });
          const t = new THREE.Vector3(tx, ty, tz);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          window.__kontur.req3 && window.__kontur.req3();
        },
        { tx, ty, tz, dist, az, el }
      );
    const shot = async (pg, name) => {
      await pg.waitForTimeout(600);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'et1-' + name + '.png') });
    };
    const A = Math.PI;
    const run = async tag => {
      const pg = await open();
      await scene(pg);
      await pg.waitForFunction(() => window.__kontur.V3.objs && window.__kontur.V3.objs.size > 0, null, {
        timeout: 60000
      });
      await pg.waitForTimeout(1500);
      await show(pg, 'plain');
      if (tag === 'after') {
        for (let i = 0; i < 60 && !hits.some(h => h.includes('track-gs-inmag-25')); i++) await pg.waitForTimeout(250);
        await pg.waitForTimeout(1500);
        await show(pg, 'plain');
      }
      // from below: elevation is negative
      await cam(pg, 1200, 800, 2700, 3600, A + 0.5, -0.9);
      await shot(pg, 'wide-' + tag);
      await cam(pg, 2400, 0, 2700, 420, A + 0.4, -0.8);
      await shot(pg, 'corner-' + tag);
      await cam(pg, 60, 0, 2710, 300, -A / 2 + 0.6, -0.5);
      await shot(pg, 'end-' + tag);
      // the cut: look along the track from its end (x = 0 is the cut plane), above the floor of the strips
      await cam(pg, 0, 0, 2722, 330, -A / 2, 0.0);
      await shot(pg, 'cut-' + tag);
      await show(pg, 'mods');
      await cam(pg, 1200, 300, 2600, 2600, A + 0.5, -0.5);
      await shot(pg, 'modules-' + tag);
      await show(pg, 'surface');
      await cam(pg, 1200, 1500, 2600, 4200, A + 0.4, -0.45);
      await shot(pg, 'surface-' + tag);
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join(' | '));
      await pg.close();
    };
    withModels = false;
    await run('before');
    ok(hits.length > 0, 'the track asks for the model');
    hits.length = 0;
    withModels = true;
    await run('after');
    ok(
      hits.some(h => h.includes('track-gs-inmag-25')),
      'the model is loaded: ' + hits.join(',')
    );
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(0);
  }
})();
