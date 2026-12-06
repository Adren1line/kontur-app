// Risers make the holes in the slabs themselves (flag «Отверстие в плите») in a real browser (playwright): a sewer riser, a pair of water risers and a
// vent shaft through the slab of the ground floor and the slab above; 3D from below and from above, the plan of the upper floor with the symbols of the holes;
// pictures tests/out/rh1-below.png, rh1-above.png, rh1-plan.png; the number of holes; no page errors.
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
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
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
        K.S.x.lv = null;
        K.S.x.rl = [];
        K.S.ceil = 2700;
        const lo = K.LV().cur;
        const wall = (a, b) =>
          K.addEnt({ type: 'wall', a: K.P(...a), b: K.P(...b), th: 200, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены' });
        wall([0, 0], [8000, 0]);
        wall([8000, 0], [8000, 6000]);
        wall([8000, 6000], [0, 6000]);
        wall([0, 6000], [0, 0]);
        const lv = K.LV().list[0];
        const big = [K.P(-300, -300), K.P(8300, -300), K.P(8300, 6300), K.P(-300, 6300)];
        K.addEnt({ type: 'slab', pts: big, th: lv.slab, z: lv.top, layer: 'Перекрытия' });
        const fx = (kind, x, y, cfg) =>
          K.addEnt({
            type: 'fix',
            kind,
            p: K.P(x, y),
            rot: 0,
            z: 0,
            cfg: Object.assign(K.FIXK[kind].cfg(), K.FIXK[kind].cfgNew(), cfg || {}),
            layer: 'Сантехника'
          });
        fx('riserK', 1500, 1200, { y: 0 });
        fx('riserW', 3500, 1200, { y: 0, gap: 100 });
        fx('riserW', 5000, 4500, { y: 0, gap: 100, nodes: null });
        K.addEnt({
          type: 'vshaft',
          ...K.vsDefaults('galv'),
          slabHole: true,
          p: K.P(6800, 1200),
          rot: 0,
          host: null,
          layer: 'Вентиляция'
        });
        // an old riser without the flag: no hole
        K.addEnt({
          type: 'fix',
          kind: 'riserK',
          p: K.P(1500, 4500),
          rot: 0,
          z: 0,
          cfg: Object.assign(K.FIXK.riserK.cfg(), { y: 0 }),
          layer: 'Сантехника'
        });
        const up = K.addLevel({ copyFrom: lo });
        const nUp = K.XT.slab.k3(K.S.ents.find(e => e.type === 'slab'))[3].length;
        K.switchLevel(lo, true);
        const nLo = K.XT.slab.k3(K.S.ents.find(e => e.type === 'slab'))[3].length;
        K.S.x.lvm = null;
        K.changed();
        return { lo, up: up.id, nLo, nUp };
      });
      ok(info.nLo === 4 && info.nUp === 4, 'holes in both slabs (old riser has none) ' + JSON.stringify(info));
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.V3.lvMode = 'all';
        for (const l of K.S.layers) if (!['Сантехника', 'Вентиляция', 'Перекрытия'].includes(l.name)) l.on = false;
        K.changed();
        K.setView('3d');
      });
      await pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
      await pg.waitForTimeout(5000);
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
        await pg.waitForTimeout(1200);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg
          .locator('[data-visual3d]')
          .screenshot({ path: path.join(OUT, 'rh1-' + name + '.png'), timeout: 180000 });
      };
      await cam(1500, 1200, 2750, 1300, -0.3, -0.55);
      await shot('below');
      await cam(1500, 1200, 2920, 1000, -0.3, 0.8);
      await shot('above');
      await cam(3500, 1200, 2920, 1000, -0.3, 0.8);
      await shot('above-water');
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.setView('2d');
        K.switchLevel(K.LV().list.find(l => l.id !== K.LV().cur).id, true);
      });
      await pg.waitForTimeout(1500);
      await pg.screenshot({ path: path.join(OUT, 'rh1-plan.png') });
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
