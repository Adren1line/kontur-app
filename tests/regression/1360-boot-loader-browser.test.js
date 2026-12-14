// @timeout 300
// ld1: the start-up screen #kload (index.html, ended by uikit/progress.js loaderDone from app/boot.js).
//  1. the first frame: the loader is in the page before any script ran — graphite #2a2a2a over the whole window, the SVG of the mark
//     (plate + circle), «КОНТУР» and the version; it covers the frame of the interface (the centre of the window is the loader);
//  2. after the start it fades out and is hidden, data-kready is set, the interface is filled (tools, tabs), nothing of the frame
//     or of the loader is left over; the published page (CSP) shows no refused inline script;
//  3. phone 390×844: the loader takes the whole screen; dark and light theme of the system: the same graphite;
//  4. prefers-reduced-motion: no animation on the loader (a static mark and bar);
//  5. a start that fails does not hang on the loader: the message and «Обновить» appear.
// Pictures: tests/out/ld1-*.png (frames of the animation on the desk and the phone, the logo drawing).
const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const DIST = path.join(__dirname, '..', '..', 'dist');
const OUT = path.join(__dirname, '..', '..', 'tests', 'out');
fs.mkdirSync(OUT, { recursive: true });
// recorder of the first state of the loader: runs when #kload enters the page, before the program's scripts
const REC = () => {
  window.__kl = null;
  const look = () => {
    const l = document.getElementById('kload');
    // the loader is parsed to its last child (the parser adds the children one by one)
    if (!l || !l.querySelector('.kl-err') || window.__kl) return !!window.__kl;
    const c = getComputedStyle(l), r = l.getBoundingClientRect();
    window.__kl = {
      bg: c.backgroundColor, pos: c.position, z: c.zIndex, op: c.opacity,
      rect: [r.left, r.top, r.width, r.height], win: [innerWidth, innerHeight],
      plate: l.querySelectorAll('svg.kl-mark path').length === 3 && !!l.querySelector('svg.kl-mark path.kl-a') && !!l.querySelector('svg.kl-mark path.kl-b') && !!l.querySelector('svg.kl-mark path.kl-c'), dot: !!l.querySelector('svg.kl-mark rect.kl-mk'),
      img: l.querySelectorAll('img').length, name: (l.querySelector('.kl-name') || {}).textContent, ver: (l.querySelector('.kl-ver') || {}).textContent,
      ready: document.documentElement.hasAttribute('data-kready'), app: !!window.__kontur
    };
    return true;
  };
  if (!look()) {
    const mo = new MutationObserver(() => { if (look()) mo.disconnect(); });
    mo.observe(document, { childList: true, subtree: true });
  }
  document.addEventListener('DOMContentLoaded', () => {
    const l = document.getElementById('kload');
    const at = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    window.__klDom = { centre: !!(l && at && l.contains(at)), anims: l ? l.getAnimations({ subtree: true }).length : -1,
      fill: null, ready: document.documentElement.hasAttribute('data-kready') };
  });
};
(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
    r.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const URL0 = `http://127.0.0.1:${srv.address().port}/`;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  let bad = null;
  const ok = (c, m) => { if (!c && !bad) bad = m; };
  const open = async (opt, page = 'kontur.html', init) => {
    const ctx = await b.newContext(opt);
    const pg = await ctx.newPage();
    const errs = [], csp = [];
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text().slice(0, 160)); });
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(THREE_DIR + '/' + m[1])) return r.fulfill({ body: fs.readFileSync(THREE_DIR + '/' + m[1]), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.addInitScript(REC);
    if (init) await pg.addInitScript(init);
    await pg.goto(URL0 + page);
    return { ctx, pg, errs, csp };
  };
  const ready = pg => pg.waitForFunction(() => document.documentElement.hasAttribute('data-kready') && document.getElementById('kload').hidden, null, { timeout: 90000 });
  // restarts the animation of the loader on a ready page (for the pictures): a fresh copy of it, shown again
  const replay = pg => pg.evaluate(() => {
    const l = document.getElementById('kload'), c = l.cloneNode(true);
    c.hidden = false; c.classList.remove('kl-out');
    l.replaceWith(c);
  });
  const frames = async (pg, tag) => {
    await replay(pg);
    let t0 = Date.now();
    for (const ms of [150, 450, 800, 1150, 1700, 2300]) {
      const w = ms - (Date.now() - t0);
      if (w > 0) await pg.waitForTimeout(w);
      await pg.screenshot({ path: `${OUT}/ld1-${tag}-${String(ms).padStart(4, '0')}.png` });
    }
  };
  try {
    // 1–2. desk, the published page with its policy
    {
      const { ctx, pg, errs, csp } = await open({ viewport: { width: 1280, height: 800 } }, 'kontur-offline.html');
      await pg.waitForFunction(() => window.__kl, null, { timeout: 30000 });
      const k = await pg.evaluate(() => window.__kl);
      ok(k.bg === 'rgb(42, 42, 42)', 'first frame: the loader is not graphite: ' + k.bg);
      ok(k.pos === 'fixed' && k.rect[0] === 0 && k.rect[1] === 0 && k.rect[2] >= k.win[0] && k.rect[3] >= k.win[1], 'the loader does not cover the window: ' + JSON.stringify(k));
      ok(k.plate && k.dot && k.img === 0, 'no SVG logo (three bars + marker) or a raster picture in the loader');
      ok(k.name === 'КОНТУР' && /^v\d+\.\d+/.test(k.ver), 'name / version: ' + k.name + ' ' + k.ver);
      ok(!k.ready && !k.app, 'the loader was not first: ' + JSON.stringify(k));
      await pg.waitForFunction(() => window.__klDom, null, { timeout: 30000 });
      const dm = await pg.evaluate(() => window.__klDom);
      ok(dm.ready || dm.centre, 'the frame of the interface is above the loader at the start');
      ok(dm.ready || dm.anims > 0, 'the loader is not animated');
      await ready(pg);
      const after = await pg.evaluate(() => {
        const l = document.getElementById('kload');
        const vis = e => { if (!e || e.hidden) return false; const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0 && r.width > 0 && r.height > 0; };
        return {
          kload: vis(l), busy: vis(document.getElementById('busy')),
          skel: document.querySelectorAll('[class*="skel"], [class*="skeleton"]').length,
          tools: document.querySelectorAll('#tools button').length, tabs: document.querySelectorAll('#tabs > *').length,
          htmlBg: getComputedStyle(document.documentElement).backgroundColor,
          centre: (document.elementFromPoint(640, 400) || {}).id || (document.elementFromPoint(640, 400) || {}).tagName
        };
      });
      ok(!after.kload && !after.busy, 'the loader / indicator stays after the start: ' + JSON.stringify(after));
      ok(after.skel === 0, 'skeleton elements are left: ' + after.skel);
      ok(after.tools > 0 && after.tabs > 0, 'the interface is not filled after the loader: ' + JSON.stringify(after));
      ok(after.htmlBg !== 'rgb(42, 42, 42)', 'the page keeps the graphite of the start: ' + after.htmlBg);
      ok(!csp.length, 'policy refused something: ' + csp[0]);
      ok(!errs.length, 'page errors: ' + errs[0]);
      await pg.screenshot({ path: `${OUT}/ld1-desk-ready.png` });
      await frames(pg, 'desk');
      // the mark is the logo of the program: the finished drawing (reduced motion) equals .brand — the corner, the dashed diagonal, the marker (20x20)
      const svg = await pg.evaluate(() => document.querySelector('#kload .kl-mark').outerHTML);
      const css = await pg.evaluate(() => document.getElementById('kloadCss').textContent);
      const p2 = await ctx.newPage();
      await p2.emulateMedia({ reducedMotion: 'reduce' });
      await p2.setViewportSize({ width: 420, height: 260 });
      await p2.setContent(`<style>${css} body{margin:0;background:#2a2a2a;display:flex;gap:30px;padding:20px;align-items:center} .kl-mark{width:96px;height:96px} .kl-mark.s{width:40px;height:40px}</style>${svg}${svg.replace('class="kl-mark"', 'class="kl-mark s"')}`);
      const geo = await p2.evaluate(() => {
        const m = document.querySelector('.kl-mark'), box = n => { const r = n.getBoundingClientRect(), o = m.getBoundingClientRect(), k = 20 / o.width; return [(r.left - o.left) * k, (r.top - o.top) * k, r.width * k, r.height * k].map(v => Math.round(v * 10) / 10); };
        return { a: box(m.querySelector('.kl-a')), c: box(m.querySelector('.kl-c')), b: box(m.querySelector('.kl-b')), mk: box(m.querySelector('.kl-mk')),
          dash: getComputedStyle(m.querySelector('.kl-b')).strokeDasharray, sw: parseFloat(getComputedStyle(m.querySelector('.kl-a')).strokeWidth) * document.querySelector('.kl-mark.s').getBoundingClientRect().width / 20 };
      });
      ok(geo.a[0] === 3 && geo.a[1] === 3 && geo.a[2] === 14 && geo.a[3] === 0, 'the logo: the top side of the corner is not at its place ' + JSON.stringify(geo.a));
      ok(geo.c[0] === 3 && geo.c[1] === 3 && geo.c[2] === 0 && geo.c[3] === 14, 'the logo: the left side of the corner is not at its place ' + JSON.stringify(geo.c));
      ok(geo.b[0] === 3 && geo.b[1] === 3 && geo.b[2] === 14 && geo.b[3] === 14, 'the logo: the diagonal is not at its place ' + JSON.stringify(geo.b));
      ok(geo.mk[0] === 15.5 && geo.mk[1] === 1.5 && geo.mk[2] === 3, 'the logo: the marker is not at its place ' + JSON.stringify(geo.mk));
      ok(/^1\.41\d*(px)?[ ,]+1\.41/.test(geo.dash), 'the logo: the diagonal is not dashed ' + geo.dash);
      ok(geo.sw >= 1.5, 'the line of the 40 px logo is thinner than 1.5 px: ' + geo.sw);
      await p2.screenshot({ path: `${OUT}/ld1-mark-logo.png` });
      await p2.close();
      await ctx.close();
    }
    // 3. phone, dark and light theme of the system
    for (const scheme of ['dark', 'light']) {
      const { ctx, pg, errs } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, colorScheme: scheme });
      await pg.waitForFunction(() => window.__kl, null, { timeout: 30000 });
      const k = await pg.evaluate(() => window.__kl);
      ok(k.bg === 'rgb(42, 42, 42)', scheme + ': phone loader not graphite ' + k.bg);
      ok(k.rect[0] <= 0 && k.rect[1] <= 0 && k.rect[2] >= 390 && k.rect[3] >= 844, scheme + ': phone loader does not take the screen ' + JSON.stringify(k.rect));
      await ready(pg);
      ok(!errs.length, 'phone page errors: ' + errs[0]);
      if (scheme === 'dark') await frames(pg, 'phone');
      await ctx.close();
    }
    // 4. reduced motion: no animation, the mark is filled at once
    {
      const { ctx, pg } = await open({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
      await pg.waitForFunction(() => window.__klDom, null, { timeout: 30000 });
      await ready(pg);
      await replay(pg);
      const r = await pg.evaluate(() => { const l = document.getElementById('kload'); return { n: l.getAnimations({ subtree: true }).length, fill: getComputedStyle(l.querySelector('.kl-a')).transform, dot: getComputedStyle(l.querySelector('.kl-mk')).opacity }; });
      ok(r.n === 0, 'reduced motion: the loader is animated (' + r.n + ')');
      ok(r.fill !== 'none' && r.dot === '1', 'reduced motion: the logo is not finished at once ' + JSON.stringify(r));
      await pg.screenshot({ path: `${OUT}/ld1-desk-reduced.png` });
      await ctx.close();
    }
    // 5. a start that fails (no ResizeObserver: the start stops with an error) shows the message and «Обновить»
    {
      const { ctx, pg } = await open({ viewport: { width: 1280, height: 800 } }, 'kontur.html', () => { delete window.ResizeObserver; window.ResizeObserver = undefined; });
      await pg.waitForFunction(() => { const e = document.querySelector('#kload .kl-err'); return e && !e.hidden; }, null, { timeout: 20000 }).catch(() => {});
      const f = await pg.evaluate(() => { const l = document.getElementById('kload'), e = l.querySelector('.kl-err'); return { shown: !e.hidden && !l.hidden, btn: (e.querySelector('button') || {}).textContent, why: e.querySelector('.kl-why').textContent, ready: document.documentElement.hasAttribute('data-kready') }; });
      ok(f.shown && f.btn === 'Обновить' && !f.ready, 'a failed start hangs on the loader: ' + JSON.stringify(f));
      await pg.screenshot({ path: `${OUT}/ld1-desk-failed.png` });
      await ctx.close();
    }
  } catch (e) {
    bad = bad || 'exception: ' + (e && e.stack || e);
  } finally {
    await b.close();
    srv.close();
  }
  if (bad) { console.error('FAIL: ' + bad); process.exit(1); }
  console.log('ok 1360 boot loader');
})();
