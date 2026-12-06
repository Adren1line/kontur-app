// W11 in a real browser (playwright): the built-in trap Viega by the drawing of the maker (the record 636364): the front and the side view of the free trap (as on the drawing: the body 70 × 125 × 50, the sleeve, the rosette,
// the nut, the elbow with the barb, the outlet Ø40 + the socket Ø50), the trap in a wall behind the finish of 30 mm in the «Рентген» view (the niche, the sleeve through the finish, the rosette on the face),
// a washing machine with the drain hose pushed on the barb; pictures tests/out/vt1-front.png, vt1-side.png, vt1-wall.png, vt1-xray.png, vt1-washer.png, vt1-hose.png, vt1-plan.png; no page errors.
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
        const w1 = K.addEnt({ type: 'wall', a: K.P(-500, 0), b: K.P(4000, 0), th: 200, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены' });
        w1.fa = w1.fb = { k: 'tile', th: 30, col: '#e8e4dc' };
        const fix = (kind, x, y, host, cfg) =>
          K.addEnt({ type: 'fix', kind, p: K.P(x, y), rot: 0, host, z: 0, cfg: { ...K.FIXK[kind].cfg(), ...cfg }, layer: 'Сантехника' });
        const wm = fix('washer', 1000, -100, w1.id, { water: 'ch' });
        const dq = K.portsOf(wm).find(q => q.s === 'k');
        const vt = fix('vtrap', dq.p.x, -100, w1.id, { z: 600 });
        const free = fix('vtrap', 6000, 0, undefined, { z: 600 });
        K.changed();
        K.setView('3d');
        return {
          vx: vt.p.x,
          wx: wm.p.x,
          port: K.portsOf(vt).map(q => [q.s, q.d, Math.round(q.z)]),
          msgs: K.validate().filter(i => i.id === vt.id && /облицовки/.test(i.msg)).map(i => i.msg)
        };
      });
      ok(info.port.length === 1 && info.port[0][1] === 50, 'the port DN50: ' + JSON.stringify(info.port));
      ok(!info.msgs.length, 'finish 30 mm: no remark: ' + info.msgs);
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
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'vt1-' + name + '.png'), timeout: 180000 });
      };
      const xray = on =>
        pg.evaluate(on => {
          const K = window.__kontur;
          K.S.x.cats3 = on ? { gkl: 'ghost', finish: 'ghost', tape: 'ghost', ins: 'ghost', struct: 'ghost' } : {};
          K.changed();
          K.req3 && K.req3();
        }, on);
      // the free trap: the front (as the right view of the drawing) and the side (as the left one: the wall on the left, the rosette on the right)
      await cam(6000, 25, 480, 620, 0, 0.0);
      await shot('front');
      await cam(6000, 25, 480, 620, -Math.PI / 2, 0.0);
      await shot('side');
      await cam(6000, 25, 540, 560, -0.7, 0.25);
      await shot('free');
      // in the wall
      await cam(info.vx, -100, 560, 700, -0.5, 0.2);
      await shot('wall');
      await xray(true);
      await pg.waitForTimeout(3000);
      await cam(info.vx, -100, 520, 600, -0.6, 0.25);
      await shot('xray');
      await xray(false);
      await pg.waitForTimeout(3000);
      // the washer and the hose
      await cam(info.wx + 150, -100, 600, 2200, -0.5, 0.25);
      await shot('washer');
      await cam(info.vx, -150, 480, 520, -0.9, 0.15);
      await shot('hose');
      await pg.evaluate(() => window.__kontur.setView('2d'));
      await pg.waitForTimeout(1500);
      await pg.screenshot({ path: path.join(OUT, 'vt1-plan.png') });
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
