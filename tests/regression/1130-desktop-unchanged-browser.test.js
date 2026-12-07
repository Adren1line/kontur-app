// @timeout 200
// mv1: on a computer (1440×900) nothing of the phone relief shows: the command line and the status strip are on the screen, no dialog header /
// backdrop, no «Дополнительно» / «Проект / Агент» buttons, every property row is shown, the 3D window of the case furniture is not pinned
// (no sticky), the viewport allows nothing new on desk. Picture: tests/out/mv1-desk.png.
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
    const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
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
    const vis = sel => pg.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0 && r.height > 0; }, sel);
    ok(await pg.evaluate(() => document.documentElement.dataset.form === 'desk'), 'not a desk form');
    ok(await vis('#cmdline') && await vis('#cin'), 'the command line is not on the screen');
    ok(await vis('#status'), 'the status strip is not on the screen');
    ok(!(await vis('#cmdHead')) && !(await vis('#cmdShade')), 'the dialog parts show on desk');
    ok(!(await vis('#bSideMore')), '«Проект / Агент» button shows on desk');
    ok(await pg.evaluate(() => !document.querySelector('#mquick') || getComputedStyle(document.querySelector('#mquick')).display === 'none' || !document.documentElement.classList.contains('mopen')), 'the phone menu is open on desk');
    await pg.evaluate(() => { const K = window.__kontur; const e = K.S.ents.find(e => e.type === 'wall'); K.selectAndShow(e.id); });
    await pg.waitForTimeout(600);
    const pr = await pg.evaluate(() => { const rows = [...document.querySelectorAll('#props dt')]; return { all: rows.length, shown: rows.filter(d => getComputedStyle(d).display !== 'none').length, bar: [...document.querySelectorAll('#props .advbar')].some(e => getComputedStyle(e).display !== 'none') }; });
    ok(pr.all > 8 && pr.shown === pr.all && !pr.bar, 'properties on desk: ' + JSON.stringify(pr));
    // the window of the case furniture keeps its layout: the 3D is not sticky
    await pg.evaluate(() => { const K = window.__kontur; K.S.ents.length = 0; const e = K.cwCreate([{ a: K.P(0, 300), b: K.P(2400, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e)); K.changed(); K.openCasework(e.id); });
    await pg.waitForTimeout(1500);
    const st = await pg.evaluate(() => getComputedStyle(document.querySelector('#cwdlg .win-main')).position);
    ok(st !== 'sticky', 'the 3D of the window is pinned on desk: ' + st);
    await pg.screenshot({ path: `${OUT}/mv1-desk.png` });
    ok(errs.length === 0, 'page errors ' + errs.slice(0, 2).join(' | '));
  } finally {
    await b.close();
    srv.close();
  }
  console.log(bad ? 'FAIL ' + bad : 'ALL OK');
})().catch(e => console.log('FAIL', String(e.stack).split('\n').slice(0, 3).join(' | ')));
