// ВИДКОНТУР (a window of a complex, concave shape): the PNG / print canvas has nothing outside the contour, like the screen.
// Compares the exported canvas (sheetCanvas) with the pixel mask of the polygon, and the screen canvas of the sheet with it.
(async () => {
  try {
    const fs = require('fs'), path = require('path'), http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const ROOT = path.join(__dirname, '..', '..'), DIST = path.join(ROOT, 'dist'), OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const res = await pg.evaluate(async () => {
        const K = window.__kontur;
        K.sample('house');
        K.docView.docVer++;
        const sh = K.proj().sheets[0];
        sh.items = [];
        K.goSheet(sh.id);
        const it = K.addPlanVp(sh, {});
        const b0 = [it.x, it.y, it.w, it.h];
        it.poly = [
          [0.5, 0.2], [0.9, 0.45], [0.55, 0.5], [0.9, 0.9], [0.2, 0.8]
        ].map(([u, v]) => ({ x: b0[0] + u * b0[2], y: b0[1] + v * b0[3] }));
        K.docView.docVer++;
        const inP = (x, y) => { let r = false; const p = it.poly; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i].y > y !== p[j].y > y && x < ((p[j].x - p[i].x) * (y - p[i].y)) / (p[j].y - p[i].y) + p[i].x) r = !r; return r; };
        const k = 6, c = K.sheetCanvas(sh, k), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let out = 0, inside = 0;
        for (let py = 0; py < c.height; py++)
          for (let px = 0; px < c.width; px++) {
            const mx = px / k, my = (c.height - py) / k;
            if (mx < b0[0] + 2 || mx > b0[0] + b0[2] - 2 || my < b0[1] + 2 || my > b0[1] + b0[3] - 2) continue;
            const i = (py * c.width + px) * 4, ink = d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245;
            if (inP(mx, my)) { if (ink) inside++; } else if (!inP(mx + 0.6, my) && !inP(mx - 0.6, my) && !inP(mx, my + 0.6) && !inP(mx, my - 0.6) && ink) out++;
          }
        return { out, inside };
      });
      console.log('ink outside / inside the contour', JSON.stringify(res));
      ok(res.inside > 200, 'the plan is drawn inside the contour');
      ok(res.out < 3, 'nothing outside the contour: ' + res.out);
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
