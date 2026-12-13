// Interface at other sizes: Esc closes the burger drawer on a phone (390×844); a tablet (1024×768) has no horizontal page scroll and the
// floating panel «Слои … Показ» is whole inside the window; the layers button of the panel keeps a short label.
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
      const open = async vp => {
        const pg = await (await b.newContext({ viewport: vp })).newPage();
        await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
          const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
          if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
          return r.abort();
        });
        await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
        await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
        await pg.waitForTimeout(800);
        return pg;
      };
      // phone: the burger opens the drawer, Esc closes it
      let pg = await open({ width: 390, height: 844 });
      await pg.click('#bMenu');
      await pg.waitForTimeout(300);
      ok(await pg.evaluate(() => document.documentElement.classList.contains('mopen')), 'the drawer is open');
      await pg.keyboard.press('Escape');
      // the drawer shrinks as a circle for 340 ms before the class goes (ue1)
      await pg.waitForTimeout(500);
      ok(!(await pg.evaluate(() => document.documentElement.classList.contains('mopen'))), 'Esc closes the drawer');
      await pg.context().close();
      // tablet
      pg = await open({ width: 1024, height: 768 });
      const m = await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.layers[1].on = false;
        K.changed();
        const v = document.getElementById('v3bar').getBoundingClientRect();
        const l = document.querySelector('.lswbtn');
        return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, v: [v.left, v.right], lsw: l && l.textContent, lswOver: l && l.scrollWidth > l.clientWidth + 1 };
      });
      console.log(JSON.stringify(m));
      ok(m.sw <= m.cw, 'no horizontal page scroll: ' + m.sw + ' > ' + m.cw);
      ok(m.v[0] >= 0 && m.v[1] <= m.cw, 'the floating panel is inside the window: ' + m.v);
      // the caret is its own glyph (<i class="car">, zzzzzz-ui-rules.css): the space before it is optional in the text
      ok(/^Слои(: \d+)? ?▾$/.test(m.lsw) && !m.lswOver, 'layers label ' + m.lsw);
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
