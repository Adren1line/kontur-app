// @timeout 400
// mv1 (phone: iPhone 13 and Pixel 7): the command line is not on the screen and opens as a dialog from the burger («Командная строка…») and runs
// a command; the bottom status strip is folded; the properties show the basic fields with «Дополнительно» for the rest; a touch pan / pinch on the
// plan moves nothing of the interface (panels keep their places, scrollY 0, page scale 1); in the window of the case furniture the 3D is pinned
// and only the list under it scrolls, a finger on the 3D does not scroll the window. Pictures: tests/out/mv1-<device>-<plan|cmd|props|cw3d>.png.
const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium, devices } = require('/opt/node-tools/node_modules/playwright');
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
    for (const dev of ['iPhone 13', 'Pixel 7']) {
      const tag = dev.replace(/\s+/g, '').toLowerCase();
      const ctx = await b.newContext({ ...devices[dev] });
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
      const vis = sel => pg.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0 && r.height > 0; }, sel);
      // 1. command line and status strip are not on the screen
      ok(!(await vis('#cmdline')), dev + ': the command line is on the screen');
      ok(!(await vis('#status')), dev + ': the status strip is on the screen');
      ok(!(await vis('#v3msg')), dev + ': the canvas hint is on the screen');
      ok(await vis('#v3bar'), dev + ': the view button is missing');
      // the palette of the drawing tools is hidden until «✎» of the bottom panel; the choice is kept
      ok(!(await vis('#tools')) && !(await vis('#wsPlaque')), dev + ': the palette is on the screen');
      ok(await vis('#dockPal'), dev + ': no «✎» button');
      await pg.screenshot({ path: `${OUT}/mv1-${tag}-plan.png` });
      await pg.click('#dockPal'); await pg.waitForTimeout(400);
      ok(await vis('#tools') && await pg.evaluate(() => localStorage.getItem('kontur-phone-palette') === '1'), dev + ': «✎» does not open the palette');
      await pg.click('#dockPal'); await pg.waitForTimeout(400);
      ok(!(await vis('#tools')) && await pg.evaluate(() => localStorage.getItem('kontur-phone-palette') === '0'), dev + ': «✎» does not hide the palette');
      // 2. the burger has «Командная строка…»; the dialog runs a command
      await pg.click('#bMenu');
      await pg.waitForTimeout(500);
      ok(await vis('#mquick button[data-q="cmddlg"]'), dev + ': no item «Командная строка…» in the menu');
      await pg.click('#mquick button[data-q="cmddlg"]');
      await pg.waitForTimeout(600);
      ok(await pg.evaluate(() => document.documentElement.classList.contains('cmddlg')), dev + ': the dialog class is not set');
      ok(await vis('#cmdline') && await vis('#cmdHeadX') && await vis('#cin'), dev + ': the dialog is not on the screen');
      await pg.screenshot({ path: `${OUT}/mv1-${tag}-cmd.png` });
      await pg.fill('#cin', '3D');
      await pg.press('#cin', 'Enter');
      await pg.waitForTimeout(1500);
      const v = await pg.evaluate(() => document.getElementById('stage').className);
      ok(/v-3d/.test(v), dev + ': the command from the dialog did not run: ' + v);
      // Esc and ✕ close it (after a command that needs no click on the plan the dialog stays open: the result is in the history)
      ok(await pg.evaluate(() => document.documentElement.classList.contains('cmddlg')), dev + ': the dialog closed itself after a finished command');
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
      await pg.evaluate(() => window.__kontur.setView('plan'));
      await pg.click('#bMenu'); await pg.waitForTimeout(400);
      await pg.click('#mquick button[data-q="cmddlg"]'); await pg.waitForTimeout(400);
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
      ok(!(await pg.evaluate(() => document.documentElement.classList.contains('cmddlg'))), dev + ': Esc does not close the dialog');
      await pg.evaluate(() => window.__kontur.setView('plan'));
      await pg.click('#bMenu'); await pg.waitForTimeout(400);
      await pg.click('#mquick button[data-q="cmddlg"]'); await pg.waitForTimeout(400);
      await pg.click('#cmdHeadX'); await pg.waitForTimeout(200);
      ok(!(await vis('#cmdline')), dev + ': ✕ does not close the dialog');
      // a command that needs the plan: the dialog gets out of the way, a compact row with ✓ ✕ stays
      await pg.click('#bMenu'); await pg.waitForTimeout(400);
      await pg.click('#mquick button[data-q="cmddlg"]'); await pg.waitForTimeout(400);
      await pg.fill('#cin', 'ОТРЕЗОК');
      await pg.press('#cin', 'Enter');
      await pg.waitForTimeout(500);
      ok(!(await pg.evaluate(() => document.documentElement.classList.contains('cmddlg'))), dev + ': the dialog stays over the plan');
      ok(await vis('#cmdKeys button[data-k="esc"]') && !(await vis('#cin')), dev + ': the compact row of a running command is wrong');
      await pg.evaluate(() => window.__kontur.setView('plan'));
      await pg.click('#cmdKeys button[data-k="esc"]');
      await pg.waitForTimeout(300);
      // 3. gestures on the plan move no panel
      const geom = () => pg.evaluate(() => {
        const o = {};
        for (const id of ['top', 'tools', 'dock', 'v3bar', 'side', 'wsPlaque']) { const e = document.getElementById(id); const r = e ? e.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 }; o[id] = [r.left, r.top, r.width, r.height].map(Math.round).join(','); }
        o.sy = window.scrollY + document.documentElement.scrollTop + document.body.scrollTop; o.sx = window.scrollX; o.vv = visualViewport.scale;
        return o;
      });
      await pg.evaluate(() => window.__kontur.setView('plan'));
      await pg.waitForTimeout(400);
      const g0 = await geom();
      const cdp = await ctx.newCDPSession(pg);
      const touch = async (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i })) });
      const vp = pg.viewportSize();
      const cx = vp.width / 2, cy = vp.height * 0.45;
      // two fingers: pan, then pinch out; one finger: a long drag down (would pull the page / the panel)
      await touch('touchStart', [[cx - 40, cy], [cx + 40, cy]]);
      for (let i = 1; i <= 8; i++) await touch('touchMove', [[cx - 40, cy + i * 12], [cx + 40, cy + i * 12]]);
      await touch('touchEnd', []);
      await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]]);
      for (let i = 1; i <= 8; i++) await touch('touchMove', [[cx - 30 - i * 8, cy], [cx + 30 + i * 8, cy]]);
      await touch('touchEnd', []);
      await touch('touchStart', [[cx, cy]]);
      for (let i = 1; i <= 10; i++) await touch('touchMove', [[cx, cy + i * 20]]);
      await touch('touchEnd', []);
      await pg.waitForTimeout(400);
      const g1 = await geom();
      for (const k of Object.keys(g0)) ok(String(g0[k]) === String(g1[k]), `${dev}: after the gestures ${k} moved ${g0[k]} → ${g1[k]}`);
      ok(g1.sy === 0 && g1.sx === 0 && g1.vv === 1, `${dev}: the page scrolls or scales: ${g1.sy} ${g1.sx} ${g1.vv}`);
      // 4. properties: the basic fields, the rest under «Дополнительно»
      await pg.evaluate(() => { const K = window.__kontur; const e = K.S.ents.find(e => e.type === 'wall'); K.selectAndShow(e.id); });
      await pg.waitForTimeout(500);
      await pg.locator('#selBar button', { hasText: 'Свойства' }).first().click();
      await pg.waitForTimeout(800);
      const pr = await pg.evaluate(() => { const rows = [...document.querySelectorAll('#props dt')]; const shown = rows.filter(d => getComputedStyle(d).display !== 'none').length; return { all: rows.length, shown, adv: document.querySelectorAll('#props dt.adv').length, btn: !!document.getElementById('bAdv') && getComputedStyle(document.getElementById('bAdv')).display !== 'none' }; });
      ok(pr.adv > 0 && pr.shown === pr.all - pr.adv && pr.btn, `${dev}: properties: ${JSON.stringify(pr)}`);
      await pg.screenshot({ path: `${OUT}/mv1-${tag}-props.png` });
      await pg.click('#bAdv');
      await pg.waitForTimeout(300);
      const pr2 = await pg.evaluate(() => [...document.querySelectorAll('#props dt')].filter(d => getComputedStyle(d).display !== 'none').length);
      ok(pr2 === pr.all, `${dev}: «Дополнительно» does not open the rest: ${pr2} of ${pr.all}`);
      await pg.click('#bAdv');
      // 5. the window of the case furniture: the 3D is pinned, the list scrolls, a finger on the 3D does not scroll the window
      await pg.evaluate(() => { document.getElementById('side').classList.remove('open'); });
      await pg.evaluate(() => { const K = window.__kontur; K.S.ents.length = 0; const e = K.cwCreate([{ a: K.P(0, 300), b: K.P(2400, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e)); K.changed(); K.openCasework(e.id); });
      await pg.waitForTimeout(1500);
      await pg.click('#cwdlg [data-cwm="3d"]');
      await pg.waitForTimeout(2000);
      const win = () => pg.evaluate(() => { const m = document.querySelector('#cwdlg .win-main').getBoundingClientRect(), c = document.querySelector('#cwdlg .win-cols'); return { mt: Math.round(m.top), mb: Math.round(m.bottom), st: c.scrollTop, sh: c.scrollHeight - c.clientHeight, ta: getComputedStyle(document.getElementById('cw3')).touchAction, sy: window.scrollY }; });
      const w0 = await win();
      ok(w0.sh > 100, `${dev}: the list of the window does not scroll (${w0.sh})`);
      ok(w0.ta === 'none', `${dev}: touch-action of the 3D is ${w0.ta}`);
      const r3 = await pg.evaluate(() => { const r = document.getElementById('cw3').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await touch('touchStart', [[r3[0], r3[1]]]);
      for (let i = 1; i <= 10; i++) await touch('touchMove', [[r3[0] + i * 6, r3[1] + i * 14]]);
      await touch('touchEnd', []);
      await touch('touchStart', [[r3[0] - 30, r3[1]], [r3[0] + 30, r3[1]]]);
      for (let i = 1; i <= 6; i++) await touch('touchMove', [[r3[0] - 30 - i * 6, r3[1]], [r3[0] + 30 + i * 6, r3[1]]]);
      await touch('touchEnd', []);
      await pg.waitForTimeout(300);
      const w1 = await win();
      ok(w1.st === 0 && w1.mt === w0.mt && w1.sy === 0, `${dev}: a finger on the 3D moved the window: ${JSON.stringify(w0)} → ${JSON.stringify(w1)}`);
      // the checks are one line under the pinned 3D; a tap opens the list
      const ck = () => pg.evaluate(() => { const b = document.querySelector('#cwdlg .bld-bottom'); return { h: Math.round(b.getBoundingClientRect().height), open: b.classList.contains('open') }; });
      const c0 = await ck();
      ok(c0.h < 50 && !c0.open, `${dev}: the checks are not one line: ${JSON.stringify(c0)}`);
      await pg.click('#cwdlg .bld-bottom > .bld-row'); await pg.waitForTimeout(300);
      const c1 = await ck();
      ok(c1.open && c1.h > c0.h, `${dev}: a tap does not open the checks: ${JSON.stringify(c1)}`);
      await pg.click('#cwdlg .bld-bottom > .bld-row'); await pg.waitForTimeout(300);
      await pg.screenshot({ path: `${OUT}/mv1-${tag}-cw3d.png` });
      await pg.evaluate(() => { document.querySelector('#cwdlg .win-cols').scrollTop = 400; });
      await pg.waitForTimeout(300);
      const w2 = await win();
      ok(w2.st > 0 && w2.mt === w0.mt && w2.mb === w0.mb, `${dev}: the 3D is not pinned: ${JSON.stringify(w0)} → ${JSON.stringify(w2)}`);
      await pg.screenshot({ path: `${OUT}/mv1-${tag}-cw3d-scrolled.png` });
      ok(errs.length === 0, dev + ': page errors ' + errs.slice(0, 2).join(' | '));
      await ctx.close();
    }
  } finally {
    await b.close();
    srv.close();
  }
  console.log(bad ? 'FAIL ' + bad : 'ALL OK');
})().catch(e => console.log('FAIL', String(e.stack).split('\n').slice(0, 3).join(' | ')));
