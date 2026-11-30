// SEC-10/11/14: ordinary work makes no request outside the page's own address — in kontur.html and in the published
// kontur-offline.html (libraries built in, CSP): start, the three demo projects, plan + 3D, the catalogue, the converter,
// «Сохранить проект» (.kontur) and «Экспорт проекта в JSON» with the contents window, the sheets, AR with a fake camera,
// the agent tab without a key (project check). Every request is recorded; none may leave 127.0.0.1, there are no page
// errors from CSP, and the old store of libraries in localStorage (kontur.lib.*) is removed at start.
// @timeout 600
(async () => {
  try {
    const fs = require('fs'), path = require('path'), http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const ROOT = path.join(__dirname, '..', '..'), DIST = path.join(ROOT, 'dist');
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${srv.address().port}/`;
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
    const report = [];
    for (const page of ['kontur.html', 'kontur-offline.html']) {
      const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['camera'], acceptDownloads: true });
      const reqs = [], errs = [];
      await ctx.route('**/*', r => { const u = r.request().url(); if (/^(data|blob):/.test(u)) return r.continue(); reqs.push(u); if (u.startsWith(base)) return r.continue(); return r.abort(); });
      const pg = await ctx.newPage();
      pg.on('websocket', ws => reqs.push(ws.url()));
      pg.on('pageerror', e => errs.push(String(e).slice(0, 200)));
      pg.on('console', m => { if (m.type() === 'error' && /Content Security Policy|Refused to/.test(m.text())) errs.push(m.text().slice(0, 200)); });
      await pg.addInitScript(() => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('kontur.lib.three@0.128.0/build/three.min.js', 'window.__libRan=1'); sessionStorage.setItem('seeded', '1'); } } catch (e) {} window.print = () => {}; });
      await pg.goto(base + page);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample && typeof THREE !== 'undefined', null, { timeout: 60000 });
      await pg.waitForTimeout(1500);
      ok(await pg.evaluate(() => !Object.keys(localStorage).some(k => k.startsWith('kontur.lib.')) && !window.__libRan), page + ': old library store not removed or run');
      for (const s of ['house', 'villa', 'flat']) {
        await pg.evaluate(s => { const K = window.__kontur; K.sample(s); K.changed(); K.zoomExtents(); }, s);
        await pg.evaluate(() => window.__kontur.setView('split'));
        await pg.waitForTimeout(1500);
      }
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await pg.waitForTimeout(2000);
      await pg.evaluate(() => document.getElementById('bCat').click());
      await pg.waitForTimeout(800);
      await pg.evaluate(() => { const c = document.querySelector('#catgrid .card'); if (c) c.click(); });
      await pg.waitForTimeout(500);
      await pg.evaluate(() => { const w = document.getElementById('catalog'); if (w) w.hidden = true; });
      // save and export through the contents window
      for (const title of ['Сохранить проект…', 'Экспорт проекта в JSON…']) {
        const dl = pg.waitForEvent('download', { timeout: 20000 }).catch(() => null);
        await pg.evaluate(title => { const t = [...document.querySelectorAll('#mbar [data-mi]')].find(x => x.textContent.trim() === 'Файл'); t.click(); const it = [...document.querySelectorAll('#mbmenu button')].find(x => x.textContent.includes(title)); it.click(); }, title);
        await pg.waitForTimeout(500);
        const listed = await pg.evaluate(() => { const w = document.getElementById('saveAsk'); return w && !w.hidden ? w.textContent : ''; });
        ok(/В файл войдут/.test(listed), page + ': ' + title + ' without the contents window');
        await pg.evaluate(() => document.querySelector('#saveAsk [data-wf="0"]').click());
        const d = await dl;
        ok(d, page + ': ' + title + ' gave no file');
      }
      await pg.evaluate(() => { const K = window.__kontur; const sh = K.proj().sheets; if (sh[0]) K.goSheet(sh[0]); });
      await pg.waitForTimeout(1500);
      await pg.evaluate(() => { const t = document.querySelector('#tabs button'); if (t) t.click(); });
      // converter (its own scripts in the srcdoc frame under the same policy)
      await pg.evaluate(() => { const t = [...document.querySelectorAll('#mbar [data-mi]')].find(x => x.textContent.trim() === 'Сервис'); t.click(); const it = [...document.querySelectorAll('#mbmenu button')].find(x => x.textContent.includes('Контур Конвертор')); if (it) it.click(); });
      await pg.waitForTimeout(5000);
      const conv = await pg.evaluate(() => { const f = document.getElementById('kcvFrame'); try { return !!(f && f.contentWindow.THREE && f.contentWindow.THREE.OBJLoader && f.contentWindow.fflate); } catch (e) { return 'err ' + e.message; } });
      ok(conv === true, page + ': converter frame has no three.js / loaders: ' + conv);
      await pg.evaluate(() => { const h = document.getElementById('kcvHost'); if (h) h.hidden = true; });
      // agent without a key: the project check
      await pg.evaluate(() => document.querySelector('.stabs [data-t="agent"]').click());
      await pg.waitForTimeout(500);
      const keyField = await pg.evaluate(() => { const k = document.getElementById('agKey'); return k ? k.value : null; });
      ok(keyField === '' || keyField === null, page + ': key field not empty');
      await pg.evaluate(() => { const c = document.querySelector('#agent [data-ag="check"]'); if (c) c.click(); });
      await pg.waitForTimeout(1500);
      // AR with a fake camera
      await pg.evaluate(() => window.__kontur.arStart());
      await pg.waitForTimeout(3000);
      const out = reqs.filter(u => !u.startsWith(base));
      report.push(`${page}: requests ${reqs.length}, outside ${out.length}`);
      ok(!out.length, page + ': requests outside the machine: ' + [...new Set(out)].slice(0, 6).join(' | '));
      ok(!errs.length, page + ': page errors: ' + errs.slice(0, 4).join(' | '));
      await ctx.close();
    }
    await b.close();
    srv.close();
    console.log(report.join('\n'));
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e && e.message);
    process.exit(1);
  }
})();
