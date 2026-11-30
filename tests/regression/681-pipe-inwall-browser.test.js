// W8 in a real browser (playwright): the risers of the water pipes to the wall outlets inside the walls — a chase in aerated concrete (the «Рентген» view), the cross-piece and the cuts in a plasterboard partition,
// the washing machine with the rubber inlet hoses and the corrugated drain hose with a U-hook; pictures tests/out/w8-gazobeton-xray.png, w8-gkl-frame.png, w8-washer-hoses.png, w8-washer-xray.png, w8-plan-*.png;
// the chase is in the plan (dashed), no page errors.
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
        const w1 = wall([-500, 0], [4500, 0], 'wt_gb', 200).id;
        const w2 = wall([-500, 4000], [4500, 4000], 'wt_c111', 100).id;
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
        const pipesTo = f => {
          for (const q of K.portsOf(f).filter(q => q.s === 'hvs' || q.s === 'gvs'))
            mk(
              16,
              [
                [q.p.x, q.p.y - 500, 40],
                [q.p.x, q.p.y, 40],
                [q.p.x, q.p.y, q.z]
              ],
              q.s
            );
        };
        const wo1 = fix('wout', 1000, -100, w1, { use: 'basin', mode: 'bar', sys: 'hg', pitch: 150, h: 550 });
        wall([2350, -100], [2350, -2500], 'wt_gb100', 100);
        const wm = fix('washer', 3000, -100, w1, { water: 'ch' });
        const wo2 = fix('wout', 1000, 3950, w2, { use: 'basin', mode: 'bar', sys: 'hg', pitch: 150, h: 550 });
        for (const f of [wo1, wm, wo2]) pipesTo(f);
        K.changed();
        K.setView('3d');
        const pipes = K.S.ents.filter(e => e.type === 'pipe');
        return { runs: pipes.map(e => K.pwRuns(e).filter(r => r.inWall).length), n: pipes.length };
      });
      ok(info.n === 6 && info.runs.every(n => n === 1), 'every riser is in its wall: ' + JSON.stringify(info));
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
          .screenshot({ path: path.join(OUT, 'w8-' + name + '.png'), timeout: 180000 });
      };
      const xray = on =>
        pg.evaluate(on => {
          const K = window.__kontur;
          K.S.x.cats3 = on ? { gkl: 'ghost', finish: 'ghost', tape: 'ghost', ins: 'ghost', struct: 'ghost' } : {};
          K.changed();
          K.req3 && K.req3();
        }, on);
      await cam(1000, -100, 330, 950, 0.45, 0.12);
      await shot('gazobeton-closed');
      await xray(true);
      await pg.waitForTimeout(3000);
      await cam(1000, -100, 330, 950, 0.45, 0.12);
      await shot('gazobeton-xray');
      await cam(1000, 3900, 330, 950, 0.45, 0.12);
      await shot('gkl-frame');
      await cam(3000, -300, 700, 1500, 0.9, 0.45);
      await shot('washer-xray');
      await xray(false);
      await pg.waitForTimeout(3000);
      await cam(3000, -300, 700, 1500, 0.9, 0.45);
      await shot('washer-hoses');
      const plan = async (name, x, y, k) => {
        await pg.evaluate(
          ({ x, y, k }) => {
            const K = window.__kontur;
            K.setView('2d');
            K.wsView.all = true;
            K.view.k = k;
            K.view.a = 0;
            K.S.sel = new Set();
            K.changed();
            K.view.x = x;
            K.view.y = y;
            K.changed();
          },
          { x, y, k }
        );
        await pg.waitForTimeout(1500);
        await pg.screenshot({ path: path.join(OUT, 'w8-' + name + '.png') });
      };
      await plan('plan-gazobeton', 1000, -100, 1.5);
      await plan('plan-gkl', 1000, 3950, 1.5);
      await plan('plan-washer', 3300, -100, 1.0);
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
