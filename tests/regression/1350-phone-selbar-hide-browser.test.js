// @timeout 300
// mb2 (phone 390x844): the selection bar has «Скрыть», «Изолировать» and «Вернуть все» (the last one also without a selection while
// something is hidden); the bar scrolls sideways; on the desk nothing changes (the bar is not shown).
// Pictures: tests/out/mb2-phone-sel.png, mb2-phone-hidden.png.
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
  const ok = (c, m) => { if (!c && !bad) bad = m; };
  try {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(THREE_DIR + '/' + m[1])) return r.fulfill({ body: fs.readFileSync(THREE_DIR + '/' + m[1]), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    await pg.waitForTimeout(900);
    const vis = sel => pg.evaluate(s => { const e = document.querySelector(s); if (!e || e.hidden) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0 && r.height > 0; }, sel);
    const btn = t => pg.locator('#selBar button', { hasText: t }).first();
    const hiddenN = () => pg.evaluate(() => document.querySelectorAll('#hideBadge:not([hidden])').length);
    const pick = () => pg.evaluate(() => { const K = window.__kontur; const e = K.S.ents.find(e => e.type === 'wall'); K.selectAndShow(e.id); return e.id; });
    ok(!(await vis('#selBar')), 'the bar is shown with no selection and nothing hidden');
    const id = await pick();
    await pg.waitForTimeout(600);
    ok(await vis('#selBar'), 'no selection bar ' + await pg.evaluate(() => JSON.stringify([document.getElementById('selBar').hidden, window.__kontur.S.sel.size, document.documentElement.dataset.form])));
    ok(await vis('#selBar button[data-sb="hide"]') && await vis('#selBar button[data-sb="iso"]'), 'no «Скрыть» / «Изолировать»');
    ok(!(await vis('#selBar button[data-sb="unhide"]')), '«Вернуть все» is shown with nothing hidden');
    await pg.screenshot({ path: `${OUT}/mb2-phone-sel.png` });
    // the row scrolls sideways when it does not fit
    const sc = await pg.evaluate(() => { const e = document.getElementById('selBar'); return { sw: e.scrollWidth, cw: e.clientWidth }; });
    ok(sc.sw > sc.cw, 'copy and rotate must be behind the scroll ' + JSON.stringify(sc));
    const first = await pg.evaluate(() => { const bar = document.getElementById('selBar').getBoundingClientRect(); return ['props','move','hide','iso','del','none'].map(k => { const r = document.querySelector('#selBar [data-sb="'+k+'"]').getBoundingClientRect(); return r.right <= bar.right + 1 && r.left >= bar.left - 1; }); });
    ok(first.every(Boolean), 'the first six buttons are not all on the first screen: ' + first);
    await btn('Скрыть').click();
    await pg.waitForTimeout(700);
    const hid = await pg.evaluate(id => window.__kontur.S.sel.size === 0 && !!document.querySelector('#hideBadge:not([hidden])'), id);
    ok(hid, 'the element is not hidden after «Скрыть»');
    ok(await vis('#selBar button[data-sb="unhide"]') && !(await vis('#selBar button[data-sb="hide"]')), 'after hiding only «Вернуть все» must be on the bar');
    await pg.screenshot({ path: `${OUT}/mb2-phone-hidden.png` });
    await btn('Вернуть все').click();
    await pg.waitForTimeout(700);
    ok((await hiddenN()) === 0, '«Вернуть все» did not return it');
    ok(!(await vis('#selBar')), 'the bar stays after everything is back');
    // isolate
    await pick(); await pg.waitForTimeout(600);
    await btn('Изолировать').click(); await pg.waitForTimeout(700);
    ok(await pg.evaluate(() => !!document.querySelector('#hideBadge:not([hidden])') && /Приглушено/.test(document.getElementById('hideBadge').textContent)), '«Изолировать» did not fade the rest');
    ok(await vis('#selBar button[data-sb="unhide"]'), 'no «Вернуть все» after isolating');
    await btn('Вернуть все').click(); await pg.waitForTimeout(500);
    ok((await hiddenN()) === 0, 'isolate was not undone');
    ok(errs.length === 0, 'page errors: ' + errs.join(' | '));
    await ctx.close();
    // the desk: no bar
    const c2 = await b.newContext({ viewport: { width: 1440, height: 900 } });
    const p2 = await c2.newPage();
    await p2.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p2.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
    await p2.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    await p2.evaluate(() => { const K = window.__kontur; K.selectAndShow(K.S.ents.find(e => e.type === 'wall').id); });
    await p2.waitForTimeout(700);
    ok(await p2.evaluate(() => { const e = document.getElementById('selBar'); return !e || e.hidden; }), 'the bar is shown on the desk');
  } catch (e) { bad = bad || 'exception: ' + e.message; }
  await b.close(); srv.close();
  if (bad) { console.error('FAIL: ' + bad); process.exit(1); }
  console.log('ALL OK');
})();
