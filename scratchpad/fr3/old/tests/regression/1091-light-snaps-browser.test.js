// fl2 in a real browser (playwright): hovering a spot, a chandelier and a linear light on the plan shows the snap marker of the centre,
// of a quadrant or (linear) of a corner, and nothing from the edges of the 3D model or the strokes of the symbol; the circle of drafting shows quadrants.
// Pictures tests/out/fl2-*.png. KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: the same scene from an old build (fl2-before-*.png).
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
    const PRE = BEFORE ? 'fl2-before-' : 'fl2-';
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
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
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
      await pg.waitForTimeout(800);
      // a spot, a chandelier, a linear light and a circle, far from one another; the view 0.5 px/mm
      await pg.evaluate(() => {
        const K = window.__kontur,
          P = K.P;
        K.sample('villa');
        K.S.ents.length = 0;
        K.wsView.all = true;
        K.addEnt({ type: 'dev', kind: 'lspot', p: P(1000, 1000), rot: 0, z: 2700, group: 1, layer: 'Электрика' });
        K.addEnt({
          type: 'dev',
          kind: 'lchand',
          p: P(4000, 1000),
          rot: 0,
          z: 2700,
          group: 1,
          lc: { arms: 6, drop: 450, dia: 650, col: '#c9a640', shade: '#f2efe6' },
          layer: 'Электрика'
        });
        K.addEnt({ type: 'dev', kind: 'lpendL', p: P(7000, 1000), rot: 0, z: 2700, group: 1, layer: 'Электрика' });
        K.addEnt({ type: 'circle', c: P(10000, 1000), r: 400, layer: '0' });
        K.view.k = 0.5;
        K.view.a = 0;
        K.changed();
        // snaps work while a command waits for a point
        K.startCmd('line');
      });
      const scr = (x, y) =>
        pg.evaluate(
          ([x, y]) => {
            const K = window.__kontur;
            K.view.x = x;
            K.view.y = y;
            K.render();
            const s = K.w2s({ x, y });
            const r = document.getElementById('cv').getBoundingClientRect();
            return [r.left + s.x, r.top + s.y];
          },
          [x, y]
        );
      const R = await pg.evaluate(() => Math.max(90, 6 / window.__kontur.view.k));
      /** Moves the mouse to the world point (wx, wy) with the view centred at (cx, cy) and takes a picture around it. */
      const hover = async (name, cx, cy, wx, wy) => {
        const [x0, y0] = await scr(cx, cy);
        await pg.mouse.move(x0 + 300, y0 + 200);
        const [mx, my] = [x0 + (wx - cx) * 0.5, y0 + (wy - cy) * 0.5];
        await pg.mouse.move(mx, my, { steps: 4 });
        await pg.waitForTimeout(500);
        await pg.screenshot({
          path: path.join(OUT, PRE + name + '.png'),
          clip: { x: Math.max(0, mx - 150), y: Math.max(0, my - 110), width: 300, height: 220 }
        });
      };
      await hover('spot-quadrant', 1000, 1000, 1000 + 0.65 * R + 5, 1000 + 3);
      await hover('spot-centre', 1000, 1000, 1000 + 0.2 * R, 1000 - 0.15 * R);
      await hover('spot-edge-of-3d', 1000, 1000, 1000 + 55, 1000 - 70);
      await hover('chandelier-centre', 4000, 1000, 4000 + 12, 1000 + 9);
      await hover('chandelier-3d-edge', 4000, 1000, 4000 + 300, 1000 - 180);
      await hover('linear-corner', 7000, 1000, 7000 + 2.4 * R + 4, 1000 - 0.25 * R - 3);
      await hover('linear-middle', 7000, 1000, 7000 + 1.05 * R + 6, 1000 - 0.25 * R + 8);
      await hover('circle-quadrant', 10000, 1000, 10000 + 400 + 6, 1000 + 5);
      ok(!errs.length, 'page errors: ' + errs.join('; '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
