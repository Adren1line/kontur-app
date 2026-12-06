// fo3 in a real browser (playwright): the same plan of the demo villa on two sheets with its own visibility of the sections in each
// viewport (the electrics and the furniture off on one sheet), the model untouched, an old viewport follows the model. Pictures tests/out/fo3-own-*.png.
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
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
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
      const ctx = await b.newContext({ viewport: { width: 1100, height: 760 } });
      const pg = await ctx.newPage();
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
      const r = await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        delete K.S.x.ovl;
        K.wsView.all = true;
        for (const l of K.S.layers) {
          l.on = true;
          l.dim = false;
        }
        const model0 = JSON.stringify(K.S.layers.map(l => [l.name, l.on, l.dim]));
        const s1 = K.addSheet('Электрика'),
          s2 = K.addSheet('Общий'),
          s3 = K.addSheet('Старый');
        const mk = (sh, snap) => K.addPlanVp(sh, { x: 20, y: 40, w: 380, h: 240, scale: 80, title: 'План', ...(snap ? { snap: true } : {}) });
        const A = mk(s1, true),
          B = mk(s2, true),
          O = mk(s3, false);
        A.layers = { ...A.layers, furn: 'off', water: 'off', heat: 'off', vent: 'off', fin: 'dim', el: 'on' };
        K.changed();
        const ink = sh => {
          const c = K.sheetCanvas(sh, 2);
          const x = c.getContext('2d');
          const d = x.getImageData(0, 0, c.width, c.height).data;
          let n = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 600) n++;
          return { n, url: c.toDataURL('image/png') };
        };
        const a = ink(s1);
        const w0 = ink(s2).n; // warm-up: the first picture of a sheet loads fonts and rasters
        K.changed();
        const b = ink(s2);
        // a later change of the model: the snapshot viewport keeps its own, the old one follows
        for (const l of K.S.layers) if (l.name === 'Мебель' || l.name === 'Кухня') l.on = false;
        K.changed();
        const b1 = ink(s2).n;
        const b2 = ink(s2),
          o2 = ink(s3);
        const model1 = JSON.stringify(K.S.layers.map(l => [l.name, l.on, l.dim]));
        return { w0, b0: 0, b1, a: a.n, b: b.n, b2: b2.n, o2: o2.n, model0, model1, ua: a.url, ub: b.url, uo: o2.url };
      });
      fs.writeFileSync(path.join(OUT, 'fo3-own-sheet1.png'), Buffer.from(r.ua.split(',')[1], 'base64'));
      fs.writeFileSync(path.join(OUT, 'fo3-own-sheet2.png'), Buffer.from(r.ub.split(',')[1], 'base64'));
      fs.writeFileSync(path.join(OUT, 'fo3-own-sheet3-old.png'), Buffer.from(r.uo.split(',')[1], 'base64'));
      ok(r.a !== r.b && r.a < r.b, 'the same view differs by sheet: ' + r.a + ' vs ' + r.b);
      ok(r.b2 === r.b, 'the snapshot viewport does not follow the model: ' + r.b + '/' + r.b1 + '/' + r.b2 + ' w0 ' + r.w0 + ' b0 ' + r.b0);
      ok(r.o2 < r.b, 'the old viewport follows the model (furniture off): ' + r.o2 + '/' + r.b);
      ok(r.model0 !== r.model1 && JSON.parse(r.model1).some(x => x[0] === 'Мебель' && !x[1]), 'only the test changed the model');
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
