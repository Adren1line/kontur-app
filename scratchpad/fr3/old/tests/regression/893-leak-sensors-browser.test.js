// Leak sensors of Neptun (task mr1) in a real browser (playwright): the plan with the zones clipped by the walls and the cable route in the hose (picture tests/out/lk1-plan.png),
// the plan with the display «Зоны протечек» (lk1-zones.png), the 3D with the hose in the screed and the rise to the module (lk1-3d.png, lk1-module.png). No page errors.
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
    ok(fs.existsSync(path.join(DIST, 'models', 'neptun-base-sens.kmb')), 'dist/models/neptun-base-sens.kmb is not built (npm run build)');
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
    const pg = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    const info = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const wt = K.S.wtypes[0].id;
      const W = (a, b, c, d) => K.addEnt({ type: 'wall', a: K.P(a, b), b: K.P(c, d), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      W(0, 0, 5000, 0);
      W(5000, 0, 5000, 3600);
      W(5000, 3600, 0, 3600);
      W(0, 3600, 0, 0);
      W(2600, 1800, 2600, 3600);
      W(2600, 1800, 3400, 1800);
      const fix = (kind, x, y, rot, cfg) =>
        K.addEnt({ type: 'fix', kind, p: K.P(x, y), rot, z: 0, cfg: Object.assign(K.FIXK[kind].cfg(), cfg || {}), layer: 'Сантехника' });
      const node = K.addEnt({ type: 'fix', kind: 'manifold', p: K.P(2600, 100), rot: Math.PI, z: 0, cfg: K.mfDefault('water', 'owner'), layer: 'Сантехника' });
      K.mfMigrate(node);
      fix('sink', 1500, 100, Math.PI);
      fix('wcfloor', 4500, 100, Math.PI);
      fix('washer', 3300, 100, Math.PI);
      const s1 = fix('leaksens', 3300, 450, 0);
      const s2 = fix('leaksens', 1500, 750, 0, { mount: 'flush' });
      const s3 = fix('leaksens', 4300, 2600, 0, { mode: 'radio', r: 1500 });
      K.changed();
      const R = K.leakRoute(s1);
      window.__s = [s1.id, s2.id, s3.id];
      return { len: R.len, n: R.pts.length, rise: R.rise, z: R.z };
    });
    ok(info.n >= 2 && info.len > 3000, 'route: ' + JSON.stringify(info));
    await pg.waitForTimeout(500);
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.setView && K.setView('plan');
      K.zoomExtents();
    });
    await pg.waitForTimeout(600);
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.zoomExtents();
      K.selectAndShow(window.__s[0]);
    });
    await pg.waitForTimeout(800);
    await pg.screenshot({ path: path.join(OUT, 'lk1-plan.png') });
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.leakZonesSet(true);
      K.selectAndShow(-1);
      K.dirty();
    });
    await pg.waitForTimeout(500);
    await pg.screenshot({ path: path.join(OUT, 'lk1-zones.png') });
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.setView('3d');
    });
    await pg.waitForFunction(() => window.__kontur.V3.objs && window.__kontur.V3.objs.size > 0, null, { timeout: 240000 });
    await pg.waitForTimeout(2500);
    const cam = (x, y, z, dist, az, el) =>
      pg.evaluate(
        ({ x, y, z, dist, az, el }) => {
          const V3 = window.__kontur.V3;
          const t = new THREE.Vector3(x, y, z);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          window.__kontur.req3 && window.__kontur.req3();
        },
        { x, y, z, dist, az, el }
      );
    const shot = async name => {
      await pg.waitForTimeout(1200);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'lk1-' + name + '.png'), timeout: 180000 });
      ok(fs.statSync(path.join(OUT, 'lk1-' + name + '.png')).size > 4000, 'picture: ' + name);
    };
    await cam(2400, 300, 0, 5200, Math.PI, 0.75);
    await shot('3d');
    await cam(1500, 200, 300, 1900, Math.PI + 0.4, 0.35);
    await shot('module');
    const objs = await pg.evaluate(() => {
      const out = [];
      for (const [, o] of window.__kontur.V3.objs)
        o.obj.traverse(m => {
          if (m.userData && m.userData.part && /Гофра|Датчик протечки/.test(m.userData.part)) out.push(m.userData.part);
        });
      return out;
    });
    ok(objs.some(t => /Гофра Ø16/.test(t)), 'the hose is in the 3D scene: ' + objs.slice(0, 5));
    ok(objs.some(t => /Датчик протечки/.test(t)), 'the sensor is in the 3D scene');
    ok(!errs.length, 'page errors: ' + errs.join('; '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
