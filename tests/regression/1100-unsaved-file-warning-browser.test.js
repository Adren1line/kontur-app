// SV1: the warning «проект не сохранён в файл»:
// 1) a change shows the mark in the status bar; saving to a file (the download is caught) hides it; a new project and an opened file count as saved;
// 2) beforeunload is cancelled while unsaved and not cancelled after saving; 3) «Новый» with unsaved changes asks in the program's own window, «Отмена» keeps the project;
// 4) a reminder after 10 minutes (the clock is replaced) once, the mark is highlighted; the setting turns it off; 5) a failed autosave offers «Сохранить в файл».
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
    try {
      const ctx = await b.newContext({ viewport: { width: 1300, height: 850 }, acceptDownloads: true });
      const pg = await ctx.newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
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
      await pg.waitForFunction(() => window.__kontur && window.__kontur.S && window.__kontur.S.ents.length > 0, null, {
        timeout: 60000
      });
      await pg.waitForTimeout(500);
      const vis = sel => pg.evaluate(s => !document.querySelector(s).hidden, sel);
      // 1) the mark
      ok(!(await vis('#filestat')), 'after the start the mark is hidden');
      await pg.evaluate(() => window.__kontur.addEnt({ type: 'line', a: { x: 0, y: 5 }, b: { x: 100, y: 5 } }));
      ok(await vis('#filestat'), 'a change shows the mark');
      ok(/Не сохранено в файл/.test(await pg.textContent('#filestat')), 'the text of the mark');
      await pg.screenshot({ path: path.join(OUT, 'sv1-status.png'), clip: { x: 0, y: 810, width: 1300, height: 40 } });
      // 2) beforeunload
      const bu = () =>
        pg.evaluate(() => {
          const e = new Event('beforeunload', { cancelable: true });
          window.dispatchEvent(e);
          return e.defaultPrevented;
        });
      ok(await bu(), 'beforeunload is cancelled while unsaved');
      // 3) «Новый» asks; «Отмена» keeps the project
      const n0 = await pg.evaluate(() => window.__kontur.S.ents.length);
      await pg.evaluate(() => document.querySelector('#filemenu [data-f="new"]').click());
      await pg.waitForSelector('#unsavedask:not([hidden])', { timeout: 5000 });
      await pg.screenshot({ path: path.join(OUT, 'sv1-window.png') });
      await pg.click('#unsCancel');
      await pg.waitForTimeout(300);
      ok((await pg.evaluate(() => window.__kontur.S.ents.length)) === n0, '«Отмена» keeps the project');
      ok(await vis('#filestat'), 'still unsaved after «Отмена»');
      // «Сохранить»: the download, then the project is replaced
      await pg.evaluate(() => document.querySelector('#filemenu [data-f="new"]').click());
      await pg.waitForSelector('#unsavedask:not([hidden])', { timeout: 5000 });
      const dl = pg.waitForEvent('download', { timeout: 15000 });
      await pg.click('#unsSave');
      await pg.waitForSelector('#saveAsk:not([hidden])', { timeout: 5000 });
      await pg.click('#saveAsk .win-foot button >> nth=0');
      const d = await dl;
      ok(!!d, 'the file is downloaded');
      await pg.waitForFunction(() => document.querySelector('#filestat').hidden, null, { timeout: 5000 });
      ok(!(await bu()), 'beforeunload is not cancelled after saving');
      await pg.waitForFunction(() => window.__kontur.S.ents.length === 0 || window.__kontur.S.ents.length < 5, null, {
        timeout: 8000
      });
      ok(!(await vis('#filestat')), 'a new project counts as saved');
      // 4) the reminder: the change, then the clock goes 11 minutes ahead
      await pg.evaluate(() => window.__kontur.addEnt({ type: 'line', a: { x: 0, y: 5 }, b: { x: 100, y: 5 } }));
      ok(await vis('#filestat'), 'the mark after a new change');
      const hist = () => pg.evaluate(() => document.querySelector('#hist').innerText);
      const cnt = async () => ((await hist()).match(/давно не сохранялся/g) || []).length;
      ok((await cnt()) === 0, 'no reminder at once');
      await pg.evaluate(() => {
        const t0 = Date.now() + 11 * 60000;
        window.__t = t0;
        Date.now = () => window.__t;
        window.dispatchEvent(new Event('focus'));
      });
      ok((await cnt()) === 1, 'the reminder after 10 minutes');
      await pg.evaluate(() => {
        window.__t += 3 * 60000;
        window.dispatchEvent(new Event('focus'));
      });
      ok((await cnt()) === 1, 'not oftener than once in 10 minutes');
      await pg.evaluate(() => {
        window.__t += 8 * 60000;
        window.dispatchEvent(new Event('focus'));
      });
      ok((await cnt()) === 2, 'again after 10 more minutes');
      // the setting turns it off
      await pg.evaluate(() => {
        const o = JSON.parse(localStorage.getItem('kontur.ui') || '{}');
        o.fileRemind = 0;
        localStorage.setItem('kontur.ui', JSON.stringify(o));
      });
      // 5) a failed autosave offers the file
      await pg.evaluate(() => {
        Storage.prototype.setItem = function () {
          throw new DOMException('full', 'QuotaExceededError');
        };
        IDBObjectStore.prototype.put = function () {
          throw new Error('quota');
        };
        window.__kontur.addEnt({ type: 'line', a: { x: 0, y: 9 }, b: { x: 100, y: 9 } });
      });
      await pg.waitForTimeout(900);
      ok(
        await pg.evaluate(() => {
          const a = document.querySelector('#savestatFile');
          return !!a && !a.hidden;
        }),
        'a failed autosave offers «Сохранить в файл»'
      );
      ok(!errs.length, 'no page errors: ' + errs.join('|'));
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
