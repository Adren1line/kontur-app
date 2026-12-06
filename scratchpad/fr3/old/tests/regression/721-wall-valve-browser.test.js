// W10 in a real browser (playwright): the washing machine connection — the angle valves stand on the finished face of the wall (the bar and the elbows sunk into it, «Рентген»), the hoses end
// at the outlets of the valves, bend smoothly and do not cross; pictures tests/out/w10-washer.png (the view of the owner), w10-valves.png, w10-valves-xray.png, w10-back.png (the hoses beside the body),
// w10-column.png (a washer + dryer column), w10-over.png (the taps over the machine); no page errors.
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
        const wall = (a, b, wt, th) =>
          K.addEnt({ type: 'wall', a: K.P(a[0], a[1]), b: K.P(b[0], b[1]), th, h: 2700, z: 0, wt, layer: 'Стены' });
        const w1 = wall([-500, 0], [7500, 0], 'wt_gb', 200).id;
        const fix = (kind, x, y, host, cfg) =>
          K.addEnt({
            type: 'fix',
            kind,
            p: K.P(x, y),
            rot: 0,
            host,
            z: 0,
            cfg: { ...K.FIXK[kind].cfg(), ...cfg },
            layer: 'Сантехника'
          });
        const wm = fix('washer', 3000, -100, w1, { water: 'ch', sup: 'right' });
        const wo = fix('wout', 2590, -100, w1, { use: 'washer', mode: 'bar', sys: 'hg', pitch: 150, h: 1000, valve: true });
        const col = fix('washer', 4300, -100, w1, { water: 'ch', type: 'column', d: 660, h: 1720 });
        const ovr = fix('washer', 5600, -100, w1, { water: 'ch', sup: 'over' });
        const mk = (d, pts, sys) =>
          K.addEnt({
            type: 'pipe',
            sys,
            d,
            mat: 'PE-Xc (PEX) сшитый полиэтилен',
            pts: pts.map(p => Object.assign(K.P(p[0], p[1]), { z: p[2] })),
            z: 40,
            layer: 'Водоснабжение',
            ins: 0
          });
        for (const q of K.portsOf(wo).filter(q => q.s === 'hvs' || q.s === 'gvs'))
          mk(16, [[q.p.x, q.p.y - 500, 40], [q.p.x, q.p.y, 40], [q.p.x, q.p.y, q.z]], q.s);
        K.changed();
        K.setView('3d');
        return { ports: K.portsOf(wo).map(q => [q.s, Math.round(q.p.y), q.z]) };
      });
      ok(info.ports.some(p => p[0] === 'hvs' && p[1] === -100), 'the port of the outlet is on the finished face: ' + JSON.stringify(info));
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
          .screenshot({ path: path.join(OUT, 'w10-' + name + '.png'), timeout: 180000 });
      };
      const xray = on =>
        pg.evaluate(on => {
          const K = window.__kontur;
          K.S.x.cats3 = on ? { gkl: 'ghost', finish: 'ghost', tape: 'ghost', ins: 'ghost', struct: 'ghost' } : {};
          K.changed();
          K.req3 && K.req3();
        }, on);
      await cam(2750, -100, 700, 1500, -0.9, 0.5);
      await shot('washer');
      await cam(2600, -100, 600, 1400, -1.25, 0.2);
      await shot('back');
      await cam(2590, -100, 1000, 420, -0.5, 0.25);
      await shot('valves');
      await xray(true);
      await pg.waitForTimeout(3000);
      await cam(2590, -100, 1000, 420, -0.5, 0.25);
      await shot('valves-xray');
      await xray(false);
      await pg.waitForTimeout(3000);
      await cam(4300, -100, 1000, 2600, -0.6, 0.3);
      await shot('column');
      await cam(5600, -100, 900, 2000, -0.7, 0.35);
      await shot('over');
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
