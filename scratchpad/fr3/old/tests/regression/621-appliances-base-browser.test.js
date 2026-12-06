// Washing machine with cold + hot water and pipes (corner fittings at both ports), a washer-dryer column, a dryer and a drying cabinet in a real browser (playwright): dist/kontur.html over http,
// the base graphics of the library (no brand) are requested once each; pictures tests/out/w5-washer-hot.png (from behind, close), w5-washer-front.png, w5-column.png, w5-dryer.png, w5-cabinet.png; no page errors.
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
    for (const id of ['base-wm-front', 'base-dm-hp', 'base-dcab', 'tece-768516', 'tece-704016'])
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
    try {
      const pg = await (await b.newContext({ viewport: { width: 1100, height: 800 } })).newPage();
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
      const info = await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.addEnt({ type: 'wall', a: K.P(-500, 0), b: K.P(8000, 0), th: 120, h: 2700, z: 0, layer: 'Стены' });
        const host = K.S.ents.find(e => e.type === 'wall').id;
        const fix = (kind, x, cfg) =>
          K.addEnt({
            type: 'fix',
            kind,
            p: K.P(x, -60),
            rot: 0,
            host,
            z: 0,
            cfg: { ...K.FIXK[kind].cfg(), ...cfg },
            layer: 'Сантехника'
          });
        const mk = (d, pts, sys) =>
          K.addEnt({
            type: 'pipe',
            sys,
            d,
            mat: 'PE-Xc (PEX) сшитый полиэтилен',
            pts: pts.map(p => Object.assign(K.P(p[0], p[1]), { z: p[2] })),
            z: 1000,
            layer: 'Водоснабжение',
            ins: 0
          });
        const w = fix('washer', 1000, { water: 'ch' });
        for (const q of K.portsOf(w).filter(q => q.s === 'hvs' || q.s === 'gvs'))
          mk(
            16,
            [
              [q.p.x, q.p.y, q.z - 300],
              [q.p.x, q.p.y, q.z]
            ],
            q.s
          );
        fix('washer', 2500, { type: 'column' });
        fix('washer', 4000, { type: 'dryer' });
        fix('drycab', 5500, {});
        K.changed();
        K.setView('3d');
        const q = K.portsOf(w).find(q => q.s === 'gvs');
        return { wx: q.p.x, wy: q.p.y, wz: q.z };
      });
      await pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
      await pg.waitForTimeout(6000);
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
        await pg
          .locator('[data-visual3d]')
          .screenshot({ path: path.join(OUT, 'w5-' + name + '.png'), timeout: 180000 });
      };
      await cam(1000, 300, 450, 2600, 0.5, 0.25);
      await shot('washer-front');
      await cam(2500, 300, 850, 3300, 0.55, 0.2);
      await shot('column');
      await cam(4000, 300, 450, 1900, 0.5, 0.25);
      await shot('dryer');
      await cam(5500, 300, 880, 3500, 0.55, 0.2);
      await shot('cabinet');
      // from behind, the wall is taken away: the pipes and the corner fittings of both ports
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.splice(
          K.S.ents.findIndex(e => e.type === 'wall'),
          1
        );
        K.changed();
      });
      await pg.waitForTimeout(3000);
      await cam(info.wx + 40, info.wy, info.wz - 150, 700, 2.7, 0.2);
      await shot('washer-hot');
      for (const id of ['base-wm-front.kmb', 'base-dm-hp.kmb', 'base-dcab.kmb'])
        ok(hits.filter(h => h === id).length === 1, id + ' is requested once: ' + hits.join());
      const drawn = await pg.evaluate(() => {
        const out = new Set();
        for (const [, o] of window.__kontur.V3.objs)
          o.obj.traverse(m => {
            if (m.userData && m.userData.part) out.add(m.userData.part.replace(/:.*/, ''));
          });
        return [...out];
      });
      ok(drawn.includes('Стекло люка') && drawn.includes('Корпус'), 'the model parts are drawn: ' + drawn.join());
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
