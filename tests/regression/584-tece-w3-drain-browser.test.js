// TECE shower drains of the w3 pack in a real browser (playwright): a shower with the channel TECEdrainline 900 (plate II base, standard siphon) and the point drain
// TECEdrainpoint S 150 — the plan (outline of the body, visible slot, the way of the sewer outlet) and the 3D from the models (each model is requested once,
// the units stand with their tops on the level of the floor, the siphons under them, the supports from the slab). Pictures tests/out/w3-drain-*.png.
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
    for (const id of ['tece-600900', 'tece-600972', 'tece-650001', 'tece-3660003', 'tece-3660011', 'tece-3601500'])
      ok(fs.existsSync(path.join(DIST, 'models', id + '.kmb')), 'dist/models/' + id + '.kmb is not built (npm run build)');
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
    const hits = [];
    const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
    pg.on('request', q => {
      if (/\.kmb$/.test(q.url())) hits.push(path.basename(q.url()));
    });
    await pg.setViewportSize({ width: 1300, height: 850 });
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
    });
    const info = await pg.evaluate(() => {
      const K = window.__kontur;
      const t = K.S.ents.find(e => e.type === 'text' && /Санузел|Ванная|Гостиная/.test(e.s));
      const pin = t ? t.p : K.P(250, 1150);
      const poly = K.roomPolyAt(pin);
      const fz = K.addFloorZ(poly, 'wet', pin);
      const c = K.polyCentroid(fz.pts);
      const mk = (cfg, p) => K.addEnt({ type: 'fix', kind: 'fdrain', p, rot: 0, z: 0, cfg: { ...K.FIXK.fdrain.cfg(), ...cfg }, layer: 'Сантехника' });
      const d1 = mk({ model: 'tdl', L: 900, low: false, base: true }, K.P(c.x - 600, c.y));
      const d2 = mk({ model: 'tdpt', size: 150, grate: 'grate', low: false }, K.P(c.x + 500, c.y));
      window.__d = [d1.id, d2.id];
      K.changed();
      return { c, ports: [d1, d2].map(d => K.portsOf(d).map(q => ({ d: q.d, s: q.s, z: Math.round(q.z), n: q.n }))) };
    });
    ok(info.ports[0].length === 1 && info.ports[0][0].d === 50 && info.ports[1][0].s === 'k', 'sewer ports: ' + JSON.stringify(info.ports));
    // the plan around the drains
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.setView('plan');
      K.zoomToEnts(window.__d.map(id => K.byId(id)));
    });
    await pg.waitForTimeout(800);
    await pg.screenshot({ path: path.join(OUT, 'w3-drain-plan.png') });
    // 3D
    await pg.evaluate(() => window.__kontur.setView('3d'));
    await pg.waitForFunction(() => window.__kontur.V3.objs && window.__kontur.V3.objs.size > 0, null, { timeout: 60000 });
    await pg.waitForFunction(() => window.__kontur.V3.objs.size > 0, null, { timeout: 60000 });
    for (let i = 0; i < 120 && !hits.includes('tece-3660003.kmb'); i++) await pg.waitForTimeout(1000);
    await pg.waitForTimeout(3000);
    const need = ['tece-600900.kmb', 'tece-600972.kmb', 'tece-650001.kmb', 'tece-3660003.kmb', 'tece-3601500.kmb'];
    ok(need.every(f => hits.filter(h => h === f).length === 1), 'each model is requested once: ' + hits.join(','));
    const dims = await pg.evaluate(() => {
      const K = window.__kontur;
      return window.__d.map(id => {
        const o = K.V3.objs.get(id);
        const b = new THREE.Box3();
        o.obj.children.filter(m => m.userData && !m.userData.edge).forEach(m => b.expandByObject(m));
        return { min: b.min.toArray(), max: b.max.toArray(), parts: [...new Set(o.obj.children.map(m => m.userData && m.userData.part))] };
      });
    });
    const w = dims[0].max[0] - dims[0].min[0],
      h = dims[0].max[1] - dims[0].min[1];
    ok(Math.max(w, h) > 900 && Math.max(w, h) < 1300, 'the channel 900 in the scene: ' + w.toFixed(0) + ' × ' + h.toFixed(0));
    ok(dims[0].parts.some(p => /plate II|Основа/.test(p || '')) || dims[0].parts.length > 2, 'the parts of the channel: ' + dims[0].parts.slice(0, 4));
    ok(dims[1].max[0] - dims[1].min[0] > 140, 'the point drain 150 in the scene');
    const cam = async (id, dist, az, el) => {
      await pg.evaluate(
        ({ id, dist, az, el }) => {
          const K = window.__kontur,
            V3 = K.V3;
          const e = K.byId(id);
          const o = V3.objs.get(id);
          const b = new THREE.Box3();
          o.obj.children.filter(m => m.userData && !m.userData.edge).forEach(m => b.expandByObject(m));
          const t = b.getCenter(new THREE.Vector3());
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { id, dist, az, el }
      );
      await pg.waitForTimeout(2500);
    };
    await cam(await pg.evaluate(() => window.__d[0]), 700, 0.5, 0.7);
    await pg.screenshot({ path: path.join(OUT, 'w3-drain-3d-channel.png') });
    await cam(await pg.evaluate(() => window.__d[1]), 330, 0.6, 0.7);
    await pg.screenshot({ path: path.join(OUT, 'w3-drain-3d-point.png') });
    ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
    ok(!pg.__warns.length, 'no message when the models are loaded');
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
