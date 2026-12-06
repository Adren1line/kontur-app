// The axes of the origin (red X, green Y lines through (0, 0)) are the axes of the world: with a turned screen they turn with the model
// (only the grid stays along the screen). Picture: tests/out/axes-rotated.png.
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
      const pg = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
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
      await pg.waitForTimeout(800);
      const OUT = path.join(ROOT, 'tests', 'out');
      fs.mkdirSync(OUT, { recursive: true });
      const res = await pg.evaluate(async () => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.changed();
        K.view.x = 0;
        K.view.y = 0;
        K.view.k = 0.1;
        K.view.a = 0.5;
        K.dirty();
        await new Promise(r => setTimeout(r, 400));
        const cv = document.getElementById('cv');
        const o = K.w2s({ x: 0, y: 0 });
        const k = cv.width / cv.getBoundingClientRect().width;
        const c = cv.getContext('2d');
        // the reddest (lowest green) pixel of a 5 × 5 window: the line is one pixel wide
        const px = (x, y) => {
          const a = c.getImageData(Math.round(x * k) - 2, Math.round(y * k) - 2, 5, 5).data;
          let m = [255, 255, 255];
          for (let i = 0; i < a.length; i += 4) if (a[i + 1] < m[1]) m = [a[i], a[i + 1], a[i + 2]];
          return m;
        };
        // the world X axis on the screen: (cos a, -sin a)
        const d = { x: Math.cos(0.5), y: -Math.sin(0.5) };
        const on = px(o.x + d.x * 200, o.y + d.y * 200);
        const off = px(o.x + d.x * 200 - d.y * 40, o.y + d.y * 200 + d.x * 40);
        const flat = px(o.x + 200, o.y);
        const flatOff = px(o.x + 200, o.y + 40);
        return { on: [...on], off: [...off], flat: [...flat], flatOff: [...flatOff] };
      });
      // red tint: the green and blue channels are lower than on the plain paper beside the line
      await pg.screenshot({ path: path.join(OUT, 'axes-rotated.png') });
      ok(res.on[1] < res.off[1] - 10, 'the red axis runs along the turned X direction: ' + JSON.stringify(res));
      await pg.screenshot({ path: path.join(OUT, 'axes-rotated.png') });
      ok(errs.length === 0, 'no page errors: ' + errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.message);
  }
})();
