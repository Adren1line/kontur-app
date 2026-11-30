// D2 importers in the real page: a DXF with a negative / non-numeric radius and a line at 1e308 imports only the good elements; an element
// that cannot be drawn (circle with r < 0) is skipped and the frame goes on without errors; a broken OBJ / GLB gives a readable message and
// adds nothing to the document.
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
      await pg.evaluate(() => document.querySelector('#filemenu [data-f="new"]').click());
      await pg.waitForTimeout(600);
      const imp = async (name, body) => {
        const f = path.join(OUT, name);
        fs.writeFileSync(f, body);
        await pg.setInputFiles('#fileIn', f);
        await pg.waitForSelector('#impGo', { timeout: 20000 });
        await pg.click('#impGo', { timeout: 8000 });
        await pg.waitForTimeout(1500);
        ok(await alive(pg), name + ': the page answers');
        return pg.evaluate(() => ({ n: window.__kontur.S.ents.length, h: document.querySelector('#hist').innerText }));
      };
      // a DXF: a circle with a negative radius, a line at 1e308, an arc with NaN, and three good elements
      const dxf = [
        '0',
        'SECTION',
        '2',
        'ENTITIES',
        '0',
        'CIRCLE',
        '8',
        '0',
        '10',
        '0',
        '20',
        '0',
        '40',
        '-5',
        '0',
        'LINE',
        '8',
        '0',
        '10',
        '0',
        '20',
        '0',
        '11',
        '1e308',
        '21',
        '1e308',
        '0',
        'ARC',
        '8',
        '0',
        '10',
        '0',
        '20',
        '0',
        '40',
        'abc',
        '50',
        '0',
        '51',
        '90',
        '0',
        'LINE',
        '8',
        '0',
        '10',
        '0',
        '20',
        '0',
        '11',
        '1000',
        '21',
        '0',
        '0',
        'LINE',
        '8',
        '0',
        '10',
        '1000',
        '20',
        '0',
        '11',
        '1000',
        '21',
        '800',
        '0',
        'CIRCLE',
        '8',
        '0',
        '10',
        '500',
        '20',
        '500',
        '40',
        '300',
        '0',
        'ENDSEC',
        '0',
        'EOF',
        ''
      ].join('\n');
      const r1 = await imp('d2.dxf', dxf);
      ok(r1.n === 3, 'only the 3 good elements are on the plan: ' + r1.n);
      // the frame survives an element that cannot be drawn: it is skipped and said once
      const e0 = pg.errs.length;
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.push({ id: 900, type: 'circle', c: { x: 100, y: 100 }, r: -5, layer: '0' });
        K.S.ents.push({ id: 901, type: 'arc', c: { x: 100, y: 100 }, r: 'abc', a0: 0, a1: 1, layer: '0' });
        K.changed();
        K.zoomExtents();
        K.render();
        K.render();
      });
      ok(await alive(pg), 'the frame with a negative radius answers');
      ok(pg.errs.length === e0, 'no page errors from a bad element: ' + pg.errs.slice(e0).join(' | '));
      // OBJ without faces, a GLB of a wrong length: a readable message, nothing in the document
      const n0 = await pg.evaluate(() => window.__kontur.S.ents.length);
      const r2 = await imp('bad.obj', 'v a b c\nf 1 2 3\nf 99 98 97\nv 1 2\n');
      ok(
        /Импорт не удался/.test(r2.h) && !/Cannot read|DataView|undefined|\bmin\b/.test(r2.h.split('\n').pop()),
        'OBJ: ' + r2.h.split('\n').pop()
      );
      const r3 = await imp('bad.glb', Buffer.from('glTF\x02\x00\x00\x00\xff\xff\xff\xff', 'binary'));
      ok(
        /Импорт не удался/.test(r3.h) && !/Cannot read|DataView|bounds|undefined/.test(r3.h.split('\n').pop()),
        'GLB: ' + r3.h.split('\n').pop()
      );
      ok(r3.n === n0, 'nothing was added by the broken models');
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
