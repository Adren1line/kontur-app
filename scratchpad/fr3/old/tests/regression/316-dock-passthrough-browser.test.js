// The bottom panel («Сцена», tabs, command line) lies over the lower part of the field: it takes the pointer only with its own controls and
// texts. A click on its background (between the controls) belongs to the plan, so a command waiting for a point is not blocked there; and
// «Показать всё» fits the plan above the panel. Real mouse in a browser; picture: tests/out/dock-passthrough.png.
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
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.changed();
      });
      // fit: the whole plan lies above the panel
      const fit = await pg.evaluate(() => {
        const K = window.__kontur;
        K.zoomExtents();
        const r = document.getElementById('cv').getBoundingClientRect();
        let maxY = -1e9;
        for (const e of K.S.ents)
          if (e.type === 'wall') for (const p of [e.a, e.b]) maxY = Math.max(maxY, K.w2s(p).y + r.top);
        return { maxY, dockTop: document.getElementById('dock').getBoundingClientRect().top };
      });
      ok(fit.maxY < fit.dockTop, 'the plan is above the panel after «Показать всё»: ' + JSON.stringify(fit));
      // the controls of the panel still take the pointer; its background gives it to the field
      const probe = await pg.evaluate(() => {
        const d = document.getElementById('dock').getBoundingClientRect();
        let pass = null,
          ctl = null;
        for (let y = d.top + 26; y < d.bottom - 26; y += 6)
          for (let x = d.left + 26; x < d.right - 26; x += 6) {
            const e = document.elementFromPoint(x, y);
            if (!e) continue;
            if (e.id === 'cv' && !pass) pass = [x, y];
            if ((e.tagName === 'BUTTON' || e.tagName === 'INPUT') && !ctl) ctl = [x, y];
          }
        return { pass, ctl };
      });
      ok(probe.pass, 'a point of the panel background reaches the field');
      ok(probe.ctl, 'a control of the panel takes the pointer');
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        K.changed();
        K.startCmd('line');
      });
      const prompt = () => pg.evaluate(() => document.getElementById('prompt').textContent);
      const p0 = await prompt();
      await pg.mouse.move(probe.pass[0], probe.pass[1]);
      await pg.mouse.click(probe.pass[0], probe.pass[1]);
      await pg.waitForTimeout(150);
      const p1 = await prompt();
      ok(p0 !== p1, 'the click on the panel background is a point of the command: «' + p0 + '» → «' + p1 + '»');
      await pg.screenshot({ path: path.join(OUT, 'dock-passthrough.png') });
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
