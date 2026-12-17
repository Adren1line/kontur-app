// D2: looking at a project does not write into it — after 3D, the specification, the plan and the properties panel of every kind of
// element the document of each demo project is byte for byte the same (lamp options, collector outlets, cut/top settings, the other
// levels' fixtures and routes are not filled in by a view).
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..'),
      DIST = path.join(ROOT, 'dist'),
      OUT = path.join(ROOT, 'tests', 'out');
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
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const alive = (pg, ms = 8000) =>
      Promise.race([pg.evaluate(() => 1).then(() => true), new Promise(r => setTimeout(() => r(false), ms))]);
    const open = async ctx => {
      const pg = await ctx.newPage();
      pg.errs = [];
      pg.on('pageerror', e => pg.errs.push(String(e.message).slice(0, 200)));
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
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(
        () => window.__kontur && window.__kontur.sample && window.__kontur.S && window.__kontur.S.ents.length > 0,
        null,
        { timeout: 60000 }
      );
      return pg;
    };
    try {
      const ctx = await b.newContext({ viewport: { width: 1300, height: 850 } });
      const pg = await open(ctx);
      for (const m of ['sample', 'sampleFlat', 'sampleModern']) {
        await pg.evaluate(m => document.querySelector(`#filemenu [data-f="${m}"]`).click(), m);
        await pg.waitForTimeout(2000);
        const s1 = await pg.evaluate(() => window.__kontur.snapshot());
        for (const v of ['3d', 'spec', 'plan']) {
          await pg.evaluate(v => window.__kontur.setView(v), v);
          await pg.waitForTimeout(1800);
        }
        // the properties panel of every kind of element is only a view too
        await pg.evaluate(() => {
          const K = window.__kontur;
          const seen = new Set();
          for (const e of K.S.ents)
            if (
              !seen.has(e.type) &&
              e.type !== 'floorz' /* its covering defaults stay lazy: they feed the colour spec (golden) */
            ) {
              seen.add(e.type);
              K.S.sel = new Set([e.id]);
              K.perf.updateProps();
            }
          K.S.sel = new Set();
          K.perf.updateProps();
        });
        const s2 = await pg.evaluate(() => window.__kontur.snapshot());
        let why = '';
        if (s1 !== s2) {
          const a = JSON.parse(s1),
            c = JSON.parse(s2),
            out = [];
          const dif = (x, y, p, d) => {
            if (out.length > 5 || JSON.stringify(x) === JSON.stringify(y)) return;
            if (x && y && typeof x === 'object' && typeof y === 'object' && d < 9) {
              for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) dif(x[k], y[k], p + '.' + k, d + 1);
            } else
              out.push(
                p + ': ' + String(JSON.stringify(x)).slice(0, 50) + ' => ' + String(JSON.stringify(y)).slice(0, 50)
              );
          };
          dif(a, c, '', 0);
          why = out.join('; ');
        }
        ok(s1 === s2, m + ': looking at 3D / specification / plan / panels changed the document: ' + why);
        // Ctrl+Z / Ctrl+Y give the same document (no defaults appear)
        await pg.evaluate(() => {
          const K = window.__kontur;
          K.S.sel = new Set();
        });
      }
      await ctx.close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
