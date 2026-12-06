// fh2 (v59.164) in a real browser (playwright): heights typed long ago (before a slab was put in over the room) of a heater, an air conditioner, a wall cabinet and a window.
// The room 6000 × 4000, walls 2700; the heights are above the slab that comes later (underside 2600). View from inside at the south wall: the heater, the split and the cabinet are
// drawn under the slab, the window is not changed (the check «Проём выше стены» tells). Pictures tests/out/fh2-*.png; no page errors.
// KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: the same scene from an old build (fh2-before-*.png).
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
    const PRE = BEFORE ? 'fh2-before-' : 'fh2-';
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
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 760 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const idle = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 300000 }
        );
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
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      await pg.evaluate(() => {
        window.__kontur.sample('flat');
        window.__kontur.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(2000);
      // an old project: the heights were typed when there was no slab; then «Плита потолка» (underside 2600) is put in
      const ids = await pg.evaluate(() => {
        const K = window.__kontur,
          P = K.P;
        K.S.ents.length = 0;
        K.S.ceil = 2700;
        const ws = [];
        for (const [a, b] of [
          [P(0, 0), P(6000, 0)],
          [P(6000, 0), P(6000, 4000)],
          [P(6000, 4000), P(0, 4000)],
          [P(0, 4000), P(0, 0)]
        ])
          ws.push(K.addEnt({ type: 'wall', a, b, th: 200, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' }));
        const w = ws[0];
        const win = K.addEnt({ type: 'window', host: w.id, t: 900, w: 1200, h: 1400, sill: 1500, cfg: K.defWinCfg(1200), layer: 'Окна' });
        const rad = K.addEnt({ type: 'rad', kind: 'panel', p: P(2300, 100), rot: Math.PI, host: w.id, z: 2200, cfg: K.radDefaults('panel'), layer: 'Отопление' });
        const ac = K.addEnt({ type: 'ac', kind: 'split', cap: 3.5, p: P(3700, 100), rot: Math.PI, z: 2400, layer: 'Кондиционирование' });
        const cab = K.addEnt({ type: 'cab', p: P(5000, 100), rot: Math.PI, host: w.id, z: 2100, cfg: K.cbDefaults('commode'), layer: 'Мебель' });
        K.addEnt({ type: 'slab', pts: [P(0, 0), P(6000, 0), P(6000, 4000), P(0, 4000)], th: 200, z: 2800, role: 'ceil', name: 'Плита потолка', layer: 'Перекрытия' });
        K.changed();
        return { w: w.id, win: win.id, rad: rad.id, ac: ac.id, cab: cab.id };
      });
      await idle();
      await pg.waitForTimeout(3000);
      const state = () =>
        pg.evaluate(ids => {
          const K = window.__kontur;
          const ext = id => {
            const o = K.V3.objs.get(id);
            if (!o) return null;
            (o.obj || o).updateMatrixWorld(true);
            const b = new THREE.Box3().setFromObject(o.obj || o);
            return [Math.round(b.min.z), Math.round(b.max.z)];
          };
          const win = K.S.ents.find(e => e.id === ids.win),
            wl = K.S.ents.find(e => e.id === ids.w);
          return { rad: ext(ids.rad), ac: ext(ids.ac), cab: ext(ids.cab), win: ext(ids.win), wallH: wl.h, winTop: win.sill + win.h };
        }, ids);
      const hide = names =>
        pg.evaluate(names => {
          for (const l of window.__kontur.S.layers) l.on = !names.includes(l.name);
          window.__kontur.changed();
        }, names);
      await hide(['Потолки']);
      await idle();
      await pg.waitForTimeout(2500);
      await cam(3000, 100, 1600, 3400, Math.PI, 0.02);
      const s0 = await state();
      await shot('1-front');
      await cam(2900, 100, 2200, 3000, Math.PI, -0.05);
      await shot('2-front-high');
      await cam(3000, 100, 1700, 3600, Math.PI + 0.9, 0.05);
      await shot('3-side');
      console.log('STATE', JSON.stringify(s0));
      if (!BEFORE) {
        ok(s0.rad[1] <= 2600 + 5, 'the heater is drawn under the slab: ' + s0.rad);
        ok(s0.ac[1] <= 2600 + 5, 'the split is drawn under the slab: ' + s0.ac);
        ok(s0.cab[1] <= 2600 + 5, 'the cabinet is drawn under the slab: ' + s0.cab);
        ok(s0.wallH === 2600 && s0.winTop === 2900, 'the wall is cut to the slab, the window stays as it was: ' + JSON.stringify(s0));
      }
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
