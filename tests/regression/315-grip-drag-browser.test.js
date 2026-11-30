// The grip of a vertex: «тяните — переместить» — a drag with the button held puts the grip where the button is released; a click on the
// grip without moving (less than 4 px) leaves it picked up, and the next click puts it. Real mouse in a browser.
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
      const setup = () =>
        pg.evaluate(() => {
          const K = window.__kontur;
          K.sample('villa');
          K.S.ents.length = 0;
          const w = K.addEnt({ type: 'wall', a: K.P(0, 0), b: K.P(6000, 0), th: 200, h: 2700, z: 0, layer: 'Стены' });
          K.view.x = 3000;
          K.view.y = 0;
          K.view.k = 0.1;
          K.view.a = 0;
          K.S.sel = new Set([w.id]);
          K.changed();
          return w.id;
        });
      const scr = (x, y) =>
        pg.evaluate(
          ([x, y]) => {
            const K = window.__kontur;
            const s = K.w2s({ x, y });
            const r = document.getElementById('cv').getBoundingClientRect();
            return [r.left + s.x, r.top + s.y];
          },
          [x, y]
        );
      const wall = id =>
        pg.evaluate(id => JSON.parse(JSON.stringify(window.__kontur.S.ents.find(e => e.id === id))), id);
      const cmdName = () => pg.evaluate(() => (window.__kontur.commandsState.cmd || {}).name || null);
      // (1) a drag
      const id = await setup();
      let [x, y] = await scr(6000, 0);
      await pg.mouse.move(x, y);
      await pg.waitForTimeout(150);
      await pg.mouse.down();
      ok((await cmdName()) === 'grip', 'the grip is picked up on the press: ' + (await cmdName()));
      await pg.mouse.move(x + 20, y - 40, { steps: 5 });
      await pg.mouse.move(x - 60, y - 120, { steps: 8 });
      await pg.mouse.up();
      await pg.waitForTimeout(150);
      let w = await wall(id);
      ok((await cmdName()) === null, 'the release after a drag puts the grip: the command is over');
      ok(
        Math.abs(w.b.x - 5400) < 60 && Math.abs(w.b.y - 1200) < 60,
        'the end is where the button was released: ' + JSON.stringify(w.b)
      );
      // (2) a click without moving: stays picked up; the next click puts it
      const id2 = await setup();
      [x, y] = await scr(6000, 0);
      await pg.mouse.move(x, y);
      await pg.waitForTimeout(150);
      await pg.mouse.down();
      await pg.mouse.move(x + 2, y + 1);
      await pg.mouse.up();
      await pg.waitForTimeout(150);
      ok((await cmdName()) === 'grip', 'a click on the grip leaves it picked up');
      w = await wall(id2);
      ok(w.b.x === 6000 && w.b.y === 0, 'nothing moved yet');
      const [x2, y2] = await scr(6000, 2000);
      await pg.mouse.move(x2, y2, { steps: 4 });
      await pg.mouse.click(x2, y2);
      await pg.waitForTimeout(150);
      w = await wall(id2);
      ok(
        (await cmdName()) === null && Math.abs(w.b.y - 2000) < 30,
        'the next click puts the grip: ' + JSON.stringify(w.b)
      );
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
