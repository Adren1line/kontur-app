// Connection points T1 / T2 of every water radiator in a real browser: a TECE panel (models), a sectional radiator with the factory
// valves and an in-floor convector all give two snap points (keys of XT.rad) for the pipe command; the plan marks are drawn, the electric
// convector gives none. Picture: tests/out/rad-ports-plan.png.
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
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 800 } })).newPage();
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
      const res = await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.addEnt({ type: 'wall', a: K.P(0, 0), b: K.P(6000, 0), th: 200, h: 2700, z: 0, layer: 'Стены' });
        const put = (x, kind, cfg) => {
          const pl = K.placeOnWall(K.P(x, 150), 'wall');
          return K.addEnt({
            type: 'rad',
            kind,
            p: pl.p,
            rot: pl.rot,
            host: pl.host,
            z: null,
            cfg: Object.assign({ kind }, cfg),
            layer: 'Отопление'
          });
        };
        const a = put(1000, 'panel', {
          type: '22',
          h: 500,
          L: 1000,
          conn: 'bottom',
          hk: 'bu',
          dp: 16,
          valve: 'thermo'
        });
        const s = put(2600, 'sect', { sec: 8, axis: 500, mat: 'bimet', conn: 'side', hk: 'none', valve: 'thermo' });
        const c = put(4200, 'conv', { L: 1200, w: 230 });
        const el = put(5500, 'elconv', {});
        K.changed();
        K.setWS('hvac');
        K.setView('plan');
        const n = e => K.XT.rad.keys(e).filter(k => k.k === 'end').length;
        K.S.sel = new Set([a.id, s.id, c.id]);
        K.zoomExtents && K.zoomExtents();
        K.changed();
        return { a: n(a), s: n(s), c: n(c), el: n(el) };
      });
      ok(res.a === 2, 'TECE panel: 2 points, got ' + res.a);
      ok(res.s === 2, 'sectional: 2 points, got ' + res.s);
      ok(res.c === 2, 'in-floor convector: 2 points, got ' + res.c);
      ok(res.el === 0, 'electric convector: no points, got ' + res.el);
      await pg.waitForTimeout(800);
      await pg.screenshot({ path: path.join(OUT, 'rad-ports-plan.png') });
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
