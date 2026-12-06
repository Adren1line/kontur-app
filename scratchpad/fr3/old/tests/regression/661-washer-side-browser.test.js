// W7 in a real browser (playwright): a washing machine with cold + hot water at a wall, the taps and the trap BESIDE the body (not behind), pipes to them with the corner fittings, the outlet «Вывод со стены» added
// by the button, a washer-dryer column and a drying cabinet; pictures tests/out/w7-washer.png, w7-pipes.png, w7-column.png, w7-cabinet.png, w7-plan.png; the points are not behind the bodies; no page errors.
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
        // a partition on the left of the first washer: the machine takes the free side
        K.addEnt({ type: 'wall', a: K.P(250, 0), b: K.P(250, -3000), th: 100, h: 2700, z: 0, layer: 'Стены' });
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
        const mk = (d, pts, sys, mat) =>
          K.addEnt({
            type: 'pipe',
            sys,
            d,
            mat: mat || 'PE-Xc (PEX) сшитый полиэтилен',
            pts: pts.map(p => Object.assign(K.P(p[0], p[1]), { z: p[2] })),
            z: 1000,
            layer: 'Водоснабжение',
            ins: 0
          });
        const w = fix('washer', 1000, { water: 'ch' });
        const col = fix('washer', 3500, { type: 'column', water: 'ch', drain: 'sewer' });
        const cab = fix('drycab', 5500, {});
        const out = { left: [], behind: [] };
        for (const f of [w, col, cab])
          for (const q of K.portsOf(f)) {
            const lx = Math.abs(q.p.x - f.p.x);
            out.behind.push(lx <= f.cfg.w / 2 + 30 && q.z <= f.cfg.h);
          }
        // the outlet of what the button «+ Вывод со стены» makes: between the taps, at their height, cold + hot, a valve, the stub at the trap height
        const tp = K.portsOf(w).filter(q => q.s !== 'k');
        const xc = tp.reduce((s, q) => s + q.p.x, 0) / tp.length;
        const wo = fix('wout', xc, { use: 'washer', sys: 'hg', pitch: 80, h: tp[0].z, sewDz: tp[0].z - 550, valve: true, vart: 'auto' });
        // the water pipes from below to the ports of the machine and the column; the drain pipes down
        for (const f of [w, col])
          for (const q of K.portsOf(f).filter(q => q.s === 'hvs' || q.s === 'gvs'))
            mk(16, [[q.p.x, q.p.y, q.z - 400], [q.p.x, q.p.y, q.z]], q.s);
        for (const f of [w, col, cab])
          for (const q of K.portsOf(f).filter(q => q.s === 'k'))
            mk(q.d, [[q.p.x, q.p.y - 300, q.z - 200], [q.p.x, q.p.y, q.z]], 'k', 'ПП серый (внутренняя)');
        K.changed();
        K.setView('3d');
        const q = K.portsOf(w).find(q => q.s === 'gvs');
        out.wx = q.p.x;
        out.wy = q.p.y;
        out.wz = q.z;
        out.side = Math.sign(q.p.x - w.p.x);
        out.wout = wo ? K.portsOf(wo).map(p => [Math.round(p.p.x - w.p.x), Math.round(p.z)]) : null;
        out.msgs = K.validate()
          .filter(i => /Подвод за|Шланг не дотягивается/.test(i.msg))
          .map(i => i.msg);
        return out;
      });
      ok(info.behind.length > 5 && info.behind.every(x => !x), 'no point behind a body: ' + info.behind);
      ok(info.side === 1, 'the partition is on the left (x < 250): the points go to the right of the plan (x > 0): ' + info.side);
      ok(info.wout && info.wout.length === 3, 'the outlet by the button: ' + JSON.stringify(info.wout));
      ok(!info.msgs.length, 'no access warnings: ' + info.msgs.join('; '));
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
          .screenshot({ path: path.join(OUT, 'w7-' + name + '.png'), timeout: 180000 });
      };
      await cam(1000, 0, 700, 2800, 0.0, 0.12);
      await shot('washer');
      await cam(info.wx, info.wy, 800, 1300, 0.35, 0.2);
      await shot('pipes');
      await cam(3500, 0, 800, 3300, 0.3, 0.15);
      await shot('column');
      await cam(5500, 0, 800, 3300, 0.3, 0.15);
      await shot('cabinet');
      await pg.evaluate(() => window.__kontur.setView('2d'));
      await pg.waitForTimeout(1500);
      await pg.screenshot({ path: path.join(OUT, 'w7-plan.png') });
      for (const id of ['base-wm-front.kmb', 'base-dm-hp.kmb', 'base-dcab.kmb'])
        ok(hits.filter(h => h === id).length <= 1, id + ' is requested at most once: ' + hits.join());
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
