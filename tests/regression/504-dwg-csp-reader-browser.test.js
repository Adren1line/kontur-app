// DWG 2004+ on the published page (CSP without 'unsafe-eval'): LibreDWG runs in the isolated reader page dwg-reader.html (hidden sandboxed
// iframe, own CSP). Checks: (1) the reader answers broken bytes with an error text (not silence); (2) the owner's DWG 2013 plans import
// under CSP (files: env DWG_FILES=a.dwg,b.dwg or /home/claude/work-dwg/in/{1,2}.dwg; skipped without them; counts 627/10 and 2359/12);
// (3) the page's CSP has no 'unsafe-eval' and the reader's CSP has no api.anthropic.com. LibreDWG is served from /tmp/ldwg/package (LDWG_PKG).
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
    const PKG = process.env.LDWG_PKG || '/tmp/ldwg/package',
      THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    if (!fs.existsSync(path.join(PKG, 'dist', 'libredwg-web.js'))) {
      console.log('SKIP 504: no local copy of @mlightcad/libredwg-web@0.7.9 in ' + PKG + '\nALL OK');
      return;
    }
    const files = (process.env.DWG_FILES ? process.env.DWG_FILES.split(',') : ['/home/claude/work-dwg/in/1.dwg', '/home/claude/work-dwg/in/2.dwg']).filter(f =>
      fs.existsSync(f)
    );
    const expect = { '1.dwg': [627, 10], '2.dwg': [2359, 12] };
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
    const reqs = [];
    const open = async () => {
      const ctx = await b.newContext({ viewport: { width: 1300, height: 850 } });
      const pg = await ctx.newPage();
      pg.errs = [];
      pg.on('pageerror', e => pg.errs.push(String(e.message).slice(0, 200)));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const u = r.request().url();
        reqs.push(u);
        let m = u.match(/libredwg-web@0\.7\.9\/(.*)$/);
        if (m && fs.existsSync(path.join(PKG, m[1]))) {
          const f = path.join(PKG, m[1]);
          return r.fulfill({
            body: fs.readFileSync(f),
            contentType: f.endsWith('.wasm') ? 'application/wasm' : 'application/javascript',
            headers: { 'access-control-allow-origin': '*' }
          });
        }
        m = u.match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      return { ctx, pg };
    };
    try {
      // 1. the reader page alone: broken bytes → an error message
      {
        const { ctx, pg } = await open();
        await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur-offline.html`);
        await pg.waitForFunction(() => window.__kontur && window.__kontur.S, null, { timeout: 60000 });
        const csp = await pg.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]').content);
        ok(!/unsafe-eval/.test(csp.replace(/'wasm-unsafe-eval'/g, '')), "main page CSP must not allow 'unsafe-eval'");
        const rcsp = fs.readFileSync(path.join(DIST, 'dwg-reader.html'), 'utf8').match(/Content-Security-Policy" content="([^"]+)"/)[1];
        ok(/'unsafe-eval'/.test(rcsp) && !/anthropic/.test(rcsp), 'reader CSP: eval for the module, no api.anthropic.com');
        const bad = Buffer.concat([Buffer.from('AC1027'), Buffer.alloc(40, 7), Buffer.from('garbage'.repeat(20))]);
        // the reader itself: a message of a wrong shape → an error text (not silence)
        const ans = await pg.evaluate(
          () =>
            new Promise(res => {
              const fr = document.createElement('iframe');
              fr.setAttribute('sandbox', 'allow-scripts');
              fr.src = 'dwg-reader.html';
              const t = setTimeout(() => res({ k: 'timeout' }), 30000);
              addEventListener('message', ev => {
                if (ev.source !== fr.contentWindow) return;
                if (ev.data.k === 'ready') fr.contentWindow.postMessage({ k: 'read', id: 'x', bytes: 'no' }, '*');
                else {
                  clearTimeout(t);
                  res({ k: ev.data.k, msg: ev.data.msg, origin: ev.origin });
                }
              });
              document.body.appendChild(fr);
            })
        );
        ok(ans.k === 'err' && ans.msg && ans.origin === 'null', 'reader: wrong message → error text, got ' + JSON.stringify(ans));
        // the whole chain under CSP: a DWG-looking file with garbage → a readable message in the log, nothing added
        await pg.evaluate(() => document.querySelector('#filemenu [data-f="new"]').click());
        await pg.waitForTimeout(600);
        const bf = path.join(OUT, 'bad-ac1027.dwg');
        fs.writeFileSync(bf, bad);
        await pg.setInputFiles('#fileIn', bf);
        await pg.waitForSelector('#impGo', { timeout: 20000 });
        await pg.click('#impGo');
        await pg.waitForSelector('#ldwgAsk button', { timeout: 10000 });
        await pg.click('#ldwgAsk button:has-text("Загрузить")');
        await pg.waitForFunction(() => /Чертёж не прочитан/.test(document.querySelector('#hist').innerText), null, { timeout: 90000 });
        const hb = await pg.evaluate(() => document.querySelector('#hist').innerText);
        ok(/повреждён/.test(hb), 'broken DWG: a readable message, got ' + hb.slice(-200));
        console.log('broken DWG under CSP:', hb.split('\n').filter(l => /не прочитан/.test(l))[0]);
        fs.unlinkSync(bf);
        // a foreign window must not get an answer: wrong message shape → error, not a crash
        await ctx.close();
      }
      // 2. the owner's plans under CSP
      if (!files.length) console.log('SKIP 504 part 2: no DWG 2013 files');
      for (const f of files) {
        const { ctx, pg } = await open();
        await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur-offline.html`);
        await pg.waitForFunction(() => window.__kontur && window.__kontur.S, null, { timeout: 60000 });
        await pg.evaluate(() => document.querySelector('#filemenu [data-f="new"]').click());
        await pg.waitForTimeout(600);
        await pg.setInputFiles('#fileIn', f);
        await pg.waitForSelector('#impGo', { timeout: 20000 });
        await pg.click('#impGo');
        await pg.waitForSelector('#ldwgAsk button', { timeout: 10000 });
        await pg.click('#ldwgAsk button:has-text("Загрузить")');
        await pg.waitForFunction(() => /Импорт .*элементов|Чертёж не прочитан/.test(document.querySelector('#hist').innerText), null, {
          timeout: 120000
        });
        const h = await pg.evaluate(() => document.querySelector('#hist').innerText);
        const m = h.match(/Импорт ([^\n]*?) \((DWG [^\n]*?)\): (\d+) элементов на (\d+) слоях/);
        ok(m, path.basename(f) + ": import failed under CSP: " + JSON.stringify(h.slice(-600)) + " errs " + pg.errs.join(";"));
        console.log(path.basename(f), m[2], m[3], 'elements,', m[4], 'layers');
        const e = expect[path.basename(f)];
        if (e) ok(+m[3] === e[0] && +m[4] === e[1], path.basename(f) + ': expected ' + e.join('/') + ', got ' + m[3] + '/' + m[4]);
        ok(!pg.errs.length, 'page errors: ' + pg.errs.join('; '));
        await ctx.close();
      }
      ok(!reqs.some(u => !/jsdelivr|127\.0\.0\.1/.test(u)), 'unexpected network: ' + reqs.join(', '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.error('FAIL 504:', err.message);
    process.exitCode = 1;
  }
})();
