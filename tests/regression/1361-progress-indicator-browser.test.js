// @timeout 400
// ld1: the one indicator of heavy operations (uikit/progress.js, window #busy): graphite over the page, the mark, the name, the bar.
//  1. IFC import (file input → «Импортировать»): the indicator appears, the share of the IFC parse grows, it goes away at the end;
//  2. the set of drawings (sheetsHTML): «Комплект листов», a share per sheet that grows, «Отмена», gone at the end;
//  3. a quick operation (< 300 ms) shows nothing;
//  4. an operation that fails: the indicator goes away and the message is in the command line;
//  5. the 3D rebuild of a big project: a small plate that takes no input (kp-passive);
//  an1: the mark of the window is the copy of the loader's layers (no SVG), the known share moves the stripe by transform: scaleX
//     (the compositor), not by its width.
// The processor is slowed down (CDP) so that the operations of the demo project last. Pictures: tests/out/ld1-progress-*.png.
const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const DIST = path.join(__dirname, '..', '..', 'dist');
const OUT = path.join(__dirname, '..', '..', 'tests', 'out');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
    r.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  let bad = null;
  const T0 = Date.now();
  const ok = (c, m) => { if (!c && !bad) bad = m; };
  try {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('dialog', d => d.accept());
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(THREE_DIR + '/' + m[1])) return r.fulfill({ body: fs.readFileSync(THREE_DIR + '/' + m[1]), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample && document.documentElement.hasAttribute('data-kready'), null, { timeout: 90000 });
    await pg.evaluate(() => { const K = window.__kontur; K.sample('villa'); K.changed(); });
    await pg.waitForTimeout(800);
    const cdp = await ctx.newCDPSession(pg);
    const slow = rate => cdp.send('Emulation.setCPUThrottlingRate', { rate });
    // what the indicator showed, sampled from the page
    const watch = () => pg.evaluate(() => {
      window.__pw = { vis: 0, passive: 0, cancel: 0, mark: 0, scale: 0, width: 0 };
      const t = setInterval(() => {
        const e = document.getElementById('busy');
        if (e && !e.hidden && getComputedStyle(e).display !== 'none') {
          window.__pw.vis++;
          if (e.classList.contains('kp-passive')) window.__pw.passive++;
          const c = document.getElementById('busyCancel');
          if (c && !c.hidden) window.__pw.cancel++;
          if (e.querySelectorAll('.kp-mark .kl-mark > i').length === 5 && !e.querySelector('.kp-mark svg')) window.__pw.mark++;
          const bi = e.querySelector('.kp-bar:not(.kp-ind) > i');
          if (bi && /scaleX\(/.test(bi.style.transform)) window.__pw.scale++;
          if (bi && bi.style.width) window.__pw.width++;
        }
      }, 30);
      window.__pwStop = () => clearInterval(t);
    });
    const stopWatch = () => pg.evaluate(() => { window.__pwStop(); return window.__pw; });
    const logOf = name => pg.evaluate(n => window.__kontur.progressState.log.filter(x => x.name === n).map(x => x.frac), name);
    const grows = fr => { const f = fr.filter(x => x != null); return f.length >= 2 && f.every((x, i) => !i || x >= f[i - 1]) && f[f.length - 1] > f[0]; };
    const gone = () => pg.evaluate(() => document.getElementById('busy').hidden && !window.__kontur.progressState.jobs.length);

    // 1. IFC import of the project's own IFC file
    const ifc = await pg.evaluate(() => window.__kontur.writeIFC().text);
    ok(typeof ifc === 'string' && ifc.length > 1000, 'no IFC text to import');
    await pg.evaluate(() => (window.__kontur.progressState.log.length = 0));
    await pg.setInputFiles('#fileIn', { name: 'villa.ifc', mimeType: 'application/octet-stream', buffer: Buffer.from(ifc) });
    await pg.waitForSelector('#impGo', { timeout: 20000 });
    await watch();
    await slow(3);
    await pg.click('#impGo');
    let shot = false;
    for (let i = 0; i < 400; i++) {
      await pg.waitForTimeout(100);
      if (!shot && (await pg.evaluate(() => !document.getElementById('busy').hidden))) {
        await pg.screenshot({ path: `${OUT}/ld1-progress-import.png` });
        shot = true;
      }
      if (await pg.evaluate(() => !window.__kontur.progressState.jobs.length && window.__kontur.progressState.log.length)) break;
    }
    await slow(1);
    const w1 = await stopWatch();
    const f1 = await logOf('Разбираю IFC…');
    ok(w1.vis > 0, 'the indicator was not shown on the IFC import ' + JSON.stringify(w1));
    ok(grows(f1), 'the share of the IFC import does not grow: ' + JSON.stringify(f1));
    await pg.waitForTimeout(300);
    ok(await gone(), 'the indicator stays after the import');

    console.log('1 import', Date.now() - T0, JSON.stringify(w1), f1.length);
    // 2. the set of drawings: sheet by sheet
    await pg.evaluate(() => { const K = window.__kontur; K.sample('villa'); K.changed(); if (!K.proj().sheets.length) K.addStarterSet(); const P = K.proj(); if (P.sheets.length > 4) P.sheets.length = 4; });
    const nSh = await pg.evaluate(() => window.__kontur.proj().sheets.length);
    ok(nSh >= 2, 'no sheets for the set: ' + nSh);
    await pg.evaluate(() => (window.__kontur.progressState.log.length = 0));
    await watch();
    await slow(6);
    const dl = pg.waitForEvent('download', { timeout: 240000 }).catch(() => null);
    await pg.evaluate(() => { window.__setDone = false; window.__kontur.sheetsHTML().then(() => (window.__setDone = true)); });
    shot = false;
    for (let i = 0; i < 2400 && !(await pg.evaluate(() => window.__setDone)); i++) {
      await pg.waitForTimeout(100);
      if (!shot && (await pg.evaluate(() => !document.getElementById('busy').hidden))) {
        await pg.screenshot({ path: `${OUT}/ld1-progress-sheets.png` });
        shot = true;
      }
    }
    await slow(1);
    const w2 = await stopWatch();
    const f2 = await logOf('Комплект листов');
    ok(await pg.evaluate(() => window.__setDone), 'the set of drawings did not end');
    ok(w2.vis > 0 && w2.cancel > 0, 'no indicator / «Отмена» on the set of drawings ' + JSON.stringify(w2));
    ok(w2.mark === w2.vis, 'the mark of the window is not the layers of the loader ' + JSON.stringify(w2));
    ok(w2.scale > 0 && !w2.width, 'the share of the set does not move the stripe by scaleX ' + JSON.stringify(w2));
    ok(grows(f2) && f2[f2.length - 1] === 1, 'the share of the set does not grow to 1: ' + JSON.stringify(f2));
    ok(await gone(), 'the indicator stays after the set');
    ok(!!(await dl), 'the set was not saved');

    console.log('2 sheets', Date.now() - T0, JSON.stringify(w2), f2.length);
    // 3. a quick operation shows nothing
    await pg.evaluate(() => (window.__kontur.progressState.log.length = 0));
    await watch();
    await pg.evaluate(() => window.__kontur.withProgress('Быстро', async j => { j.step(0.5); await new Promise(r => setTimeout(r, 60)); j.step(1); }));
    await pg.waitForTimeout(400);
    const w3 = await stopWatch();
    ok(w3.vis === 0 && !(await logOf('Быстро')).length, 'a quick operation showed the indicator ' + JSON.stringify(w3));

    // 4. an operation that fails
    await watch();
    const r4 = await pg.evaluate(() => window.__kontur.withProgress('Сбой проверки', async j => { j.step(0.3, 'шаг'); await new Promise(r => setTimeout(r, 700)); throw new Error('проверка индикатора'); }));
    const w4 = await stopWatch();
    ok(r4 === undefined || r4 === null, 'a failed operation returned a result');
    ok(w4.vis > 0, 'the failing operation did not show the indicator');
    ok(await gone(), 'the indicator stays after an error');
    const hist = await pg.evaluate(() => document.getElementById('hist').textContent);
    ok(/Сбой проверки: ошибка — проверка индикатора/.test(hist), 'no message of the error: ' + hist);

    ok(!errs.length, 'page errors: ' + errs[0]);
    await ctx.close();
    // 5. the 3D rebuild of the villa in a fresh page: the passive plate (the software renderer builds it in slices)
    {
      const ctx2 = await b.newContext({ viewport: { width: 1280, height: 800 } });
      const p2 = await ctx2.newPage();
      await p2.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(THREE_DIR + '/' + m[1])) return r.fulfill({ body: fs.readFileSync(THREE_DIR + '/' + m[1]), contentType: 'application/javascript' });
        return r.abort();
      });
      await p2.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await p2.waitForFunction(() => window.__kontur && document.documentElement.hasAttribute('data-kready'), null, { timeout: 90000 });
      await p2.evaluate(() => { const K = window.__kontur; K.sample('villa'); K.changed(); K.progressState.log.length = 0; });
      await p2.evaluate(() => {
        window.__pw = { vis: 0, passive: 0 };
        setInterval(() => { const e = document.getElementById('busy'); if (e && !e.hidden) { window.__pw.vis++; if (e.classList.contains('kp-passive')) window.__pw.passive++; } }, 30);
      });
      await p2.click('[data-v="3d"]');
      shot = false;
      for (let i = 0; i < 1500; i++) {
        await p2.waitForTimeout(100);
        if (!shot && (await p2.evaluate(() => !document.getElementById('busy').hidden))) {
          await p2.screenshot({ path: `${OUT}/ld1-progress-3d.png` });
          shot = true;
        }
        if (await p2.evaluate(() => { const K = window.__kontur; return K.V3.objs && K.V3.objs.size > 0 && !K.perf.sync3DBusy(); })) break;
      }
      const w5 = await p2.evaluate(() => window.__pw);
      const f5 = await p2.evaluate(() => window.__kontur.progressState.log.filter(x => x.name === 'Строю 3D-модель').map(x => x.frac));
      ok(w5.passive === w5.vis, 'the 3D plate blocks the page ' + JSON.stringify(w5));
      ok(!w5.vis || grows(f5), 'the share of the 3D build does not grow ' + JSON.stringify(f5));
      console.log('3D', Date.now() - T0, 'plate samples: ' + w5.vis + ', shares ' + JSON.stringify(f5.slice(0, 6)));
      await p2.waitForTimeout(300);
      ok(await p2.evaluate(() => document.getElementById('busy').hidden), 'the 3D plate stays after the build');
      await ctx2.close();
    }
  } catch (e) {
    bad = bad || 'exception: ' + (e && e.stack || e);
  } finally {
    await b.close();
    srv.close();
  }
  if (bad) { console.error('FAIL: ' + bad); process.exit(1); }
  console.log('ok 1361 progress indicator');
})();
