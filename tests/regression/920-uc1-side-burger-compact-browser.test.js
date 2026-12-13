// uc1 in a real browser (playwright): the right panel opens and closes smoothly (a finite width, no jump of the field, no animation with
// prefers-reduced-motion; since ue1 the movement is the circular reveal of the panel: a clip-path circle that grows from the button, 300–380 ms,
// not a shift with a fade of 180–240 ms — test 950 checks the circle itself, here only that there is a finite animation and that the panel ends whole), it holds no blocks of checks and layers (they are the drop-downs of the header) but keeps the hints and keys;
// the burger turns into the logo of the program (the corner, the dashed diagonal, the marker) while the menu is open; the compact mode (F4, the button) hides the panels and brings them back.
// Pictures: tests/out/uc1-after-*.png. No page errors.
// @timeout 300
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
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
    const port = srv.address().port;
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    await pg.evaluate(() => window.__kontur.sample('villa'));
    await pg.waitForTimeout(800);
    const side = () =>
      pg.evaluate(() => {
        const s = document.querySelector('#side'),
          cs = getComputedStyle(s),
          r = s.getBoundingClientRect();
        const an = s.getAnimations().find(a => a.effect && a.effect.getKeyframes().some(k => k.clipPath));
        return {
          w: r.width,
          op: +cs.opacity,
          vis: cs.visibility,
          open: s.classList.contains('open'),
          tr: cs.transitionDuration,
          dur: an ? an.effect.getTiming().duration : 0,
          clip: cs.clipPath
        };
      });
    // 1. closed: out of reach and invisible, but with a width (it does not jump)
    let s0 = await side();
    ok(!s0.open && s0.vis === 'hidden' && s0.w > 200, 'closed: ' + JSON.stringify(s0));
    await pg.screenshot({ path: path.join(OUT, 'uc1-after-closed.png') });
    // 2. opening: in the middle of the animation the panel is half there, then it is fully shown
    await pg.click('#sideTog');
    await pg.waitForTimeout(90);
    const mid = await side();
    await pg.screenshot({ path: path.join(OUT, 'uc1-after-open-mid.png') });
    await pg.waitForTimeout(450);
    const s1 = await side();
    // the list of categories is filled as soon as the panel opens, without waiting for the first edit
    ok((await pg.evaluate(() => document.querySelectorAll('#browser .bcat').length)) > 0, 'categories are listed in a freshly opened panel');
    await pg.screenshot({ path: path.join(OUT, 'uc1-after-open.png') });
    ok(mid.dur > 0 && /^circle\(/.test(mid.clip), 'the opening is not animated: ' + JSON.stringify(mid));
    ok(s1.open && s1.vis === 'visible' && s1.op === 1 && isFinite(s1.w) && s1.w >= 240 && s1.w <= 720, 'opened: ' + JSON.stringify(s1));
    ok(mid.dur >= 300 && mid.dur <= 380, 'duration of the reveal ' + mid.dur);
    ok(s1.clip === 'none', 'the clip-path stays after the opening: ' + s1.clip);
    // 3. no duplicates of the header drop-downs, the hints and keys are in place
    const inside = await pg.evaluate(() => {
      const s = document.querySelector('#side');
      return {
        iss: !!s.querySelector('#secIss,#issues,#issPop'),
        lay: !!s.querySelector('#secLayers,#layers,#layersPop,#bAddLayer'),
        help: !!s.querySelector('#secHelp #ctxHelp') && !!s.querySelector('#snapHelp'),
        keys: s.querySelectorAll('#secKeys kbd').length,
        issPopOut: !!document.querySelector('#issPop') && !s.contains(document.querySelector('#issPop')),
        layPopOut: !!document.querySelector('#layersPop') && !s.contains(document.querySelector('#layersPop'))
      };
    });
    ok(!inside.iss && !inside.lay, 'the right panel holds checks or layers: ' + JSON.stringify(inside));
    ok(inside.help && inside.keys >= 8 && inside.issPopOut && inside.layPopOut, 'hints/keys: ' + JSON.stringify(inside));
    // 4. closing: gone after the animation; the panel opened and closed again keeps its width
    await pg.click('#sideTog');
    await pg.waitForTimeout(500);
    const s2 = await side();
    ok(!s2.open && s2.vis === 'hidden' && Math.abs(s2.w - s1.w) < 1, 'closed again: ' + JSON.stringify(s2));
    // 5. prefers-reduced-motion: no animation
    const pr = await ctx.newPage();
    await pr.emulateMedia({ reducedMotion: 'reduce' });
    await pr.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await pr.goto(`http://127.0.0.1:${port}/kontur.html`);
    await pr.waitForFunction(() => window.__kontur, null, { timeout: 60000 });
    const rd = await pr.evaluate(() => getComputedStyle(document.querySelector('#side')).transitionDuration);
    ok(/^0s(, 0s)*$/.test(rd), 'reduced motion: ' + rd);
    await pr.close();
    // 6. the burger and the logo of the program (the corner, the dashed diagonal, the marker: the same paths as .brand in the header)
    const bm = () =>
      pg.evaluate(() => {
        const bt = document.querySelector('#bMenu');
        const tf = c => getComputedStyle(bt.querySelector(c)).transform;
        return {
          open: bt.classList.contains('open'),
          a: tf('.bm-a'),
          b: tf('.bm-b'),
          c: tf('.bm-c'),
          dash: getComputedStyle(bt.querySelector('.bm-b')).strokeDasharray,
          mark: +getComputedStyle(bt.querySelector('.bm-mark')).opacity,
          menu: !document.querySelector('#mbmenu').hidden
        };
      });
    // the marker of the logo is the one of .brand
    const same = await pg.evaluate(() => {
      const r = document.querySelector('#bMenu .bm-mark'),
        q = document.querySelector('.brand rect');
      return ['x', 'y', 'width', 'height'].every(k => r.getAttribute(k) === q.getAttribute(k));
    });
    ok(same, 'the marker differs from the logo of the header');
    const m0 = await bm();
    ok(!m0.open && m0.mark === 0 && m0.a === 'matrix(1, 0, 0, 1, 3, 6)' && m0.c === 'matrix(1, 0, 0, 1, 3, 14)', 'burger at rest: ' + JSON.stringify(m0));
    // the burger turns in 140–300 ms (the mark 180 ms later): wait until every transition has ended, not for a fixed time (a slow frame)
    const settle = async () => {
      await pg.waitForTimeout(100);
      await pg.waitForFunction(() => document.querySelector('#bMenu').getAnimations({ subtree: true }).every(a => a.playState === 'finished'), null, { timeout: 5000 });
    };
    await pg.click('#bMenu');
    await settle();
    const m1 = await bm();
    await pg.screenshot({ path: path.join(OUT, 'uc1-after-menu.png'), clip: { x: 0, y: 0, width: 520, height: 320 } });
    // open: the top bar is the top side of the corner (3,3 → 17,3), the bottom one is the left side, the middle one is the dashed diagonal
    ok(m1.open && m1.menu && m1.mark === 1 && m1.a === 'matrix(1, 0, 0, 1, 3, 3)', 'burger with the menu open: ' + JSON.stringify(m1));
    ok(/matrix\(6\.1e-17, 1, -1, 6\.1e-17, 3, 3\)|matrix\(0, 1, -1, 0, 3, 3\)/.test(m1.c) || Math.abs(parseFloat(m1.c.slice(7).split(',')[0])) < 1e-9, 'left side: ' + m1.c);
    const dg = m1.b.slice(7, -1).split(',').map(Number);
    ok(Math.abs(dg[0] - 1) < 1e-3 && Math.abs(dg[1] + 1) < 1e-3 && dg[4] === 3 && dg[5] === 17, 'diagonal: ' + m1.b);
    ok(/1\.41/.test(m1.dash), 'the diagonal is not dashed: ' + m1.dash);
    await pg.click('#bMenu');
    await settle();
    // three big pictures of the button: closed, the middle of the animation (stopped, not waited for), open
    const big = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 4 })).newPage();
    await big.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await big.goto(`http://127.0.0.1:${port}/kontur.html`);
    await big.waitForFunction(() => window.__kontur, null, { timeout: 60000 });
    await big.waitForTimeout(500);
    const clip = { x: 0, y: 0, width: 96, height: 96 };
    await big.screenshot({ path: path.join(OUT, 'uc1-burger-1-closed.png'), clip });
    await big.click('#bMenu');
    await big.evaluate(() => {
      document.querySelector('#bMenu').getAnimations({ subtree: true }).forEach(a => {
        a.pause();
        a.currentTime = 150;
      });
    });
    const midN = await big.evaluate(() => document.querySelector('#bMenu').getAnimations({ subtree: true }).length);
    ok(midN >= 3, 'no animations on the burger: ' + midN);
    await big.screenshot({ path: path.join(OUT, 'uc1-burger-2-mid.png'), clip });
    await big.evaluate(() => document.querySelector('#bMenu').getAnimations({ subtree: true }).forEach(a => a.finish()));
    await big.mouse.move(700, 500);
    await big.waitForTimeout(100);
    await big.screenshot({ path: path.join(OUT, 'uc1-burger-3-open.png'), clip });
    await big.close();
    await pg.waitForTimeout(100);
    const m2 = await bm();
    ok(!m2.open && !m2.menu && m2.mark === 0 && m2.a === 'matrix(1, 0, 0, 1, 3, 6)', 'burger after closing: ' + JSON.stringify(m2));
    await pg.click('#bMenu');
    await pg.waitForTimeout(200);
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(500);
    ok(!(await bm()).open, 'Esc does not return the burger');
    // 7. compact mode: with the right panel open, F4 hides everything, the button stays, F4 brings it all back
    // 6b. phone (400×850): the bottom sheet has no list «Элементы по категориям» and no checks (the counter and the list are in the header), the rest stays
    const ph = await (await b.newContext({ viewport: { width: 400, height: 850 }, hasTouch: true, isMobile: true })).newPage();
    await ph.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await ph.goto(`http://127.0.0.1:${port}/kontur.html`);
    await ph.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    await ph.evaluate(() => window.__kontur.sample('villa'));
    await ph.waitForTimeout(600);
    await ph.evaluate(() => document.querySelector('#sideTog').click());
    await ph.waitForTimeout(700);
    const pi = await ph.evaluate(() => {
      const s = document.querySelector('#side');
      const shown = sel => {
        const e = s.querySelector(sel);
        return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0;
      };
      return {
        form: document.documentElement.dataset.form,
        open: s.classList.contains('open'),
        list: shown('#secBrowser') || shown('#browser'),
        tabs: shown('.stabs'),
        props: shown('#secProps'),
        help: shown('#secHelp'),
        keys: shown('#secKeys'),
        iss: !!s.querySelector('#issues,#secIss,.issrow,#bIss,#issN'),
        hdrIss: !!document.querySelector('#bIss') && !s.contains(document.querySelector('#bIss'))
      };
    });
    await ph.screenshot({ path: path.join(OUT, 'uc1-phone-after.png') });
    ok(pi.form === 'phone' && pi.open, 'phone sheet: ' + JSON.stringify(pi));
    // the phone sheet holds the properties; the tabs stay under «Проект / Агент» (zz-responsive.css, html.sidemore); the hints and the keys
    // are not shown on the phone at all (commit mv1: «разгрузка мобильной версии»)
    ok(!pi.list && !pi.iss && !pi.tabs && pi.props && !pi.help && !pi.keys && pi.hdrIss, 'phone sheet content: ' + JSON.stringify(pi));
    await ph.click('#bSideMore');
    await ph.waitForTimeout(300);
    const pm = await ph.evaluate(() => {
      const s = document.querySelector('#side');
      const shown = sel => {
        const e = s.querySelector(sel);
        return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0;
      };
      return { tabs: shown('.stabs'), help: shown('#secHelp'), keys: shown('#secKeys') };
    });
    ok(pm.tabs && !pm.help && !pm.keys, '«Проект / Агент» shows the tabs, and the hints and keys stay hidden on the phone: ' + JSON.stringify(pm));
    await ph.close();
    await pg.click('#sideTog');
    await pg.waitForTimeout(500);
    const vis = () =>
      pg.evaluate(() => {
        const sh = sel => {
          const e = document.querySelector(sel);
          if (!e) return false;
          const cs = getComputedStyle(e),
            r = e.getBoundingClientRect();
          return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0 && r.width > 0 && r.height > 0;
        };
        const st = document.querySelector('#stage').getBoundingClientRect();
        return {
          top: sh('#top'),
          tools: sh('#tools'),
          dock: sh('#dock'),
          v3bar: sh('#v3bar'),
          side: sh('#side'),
          mbar: sh('#mbar'),
          btn: sh('#bCompact'),
          iss: sh('#bIss'),
          stage: [Math.round(st.x), Math.round(st.y), Math.round(st.width), Math.round(st.height)],
          saved: (() => {
            try {
              return !!JSON.parse(localStorage.getItem('kontur.ui') || '{}').compact;
            } catch (_) {
              return null;
            }
          })(),
          proj: JSON.stringify(window.__kontur.S.ents.length)
        };
      });
    const c0 = await vis();
    ok(c0.top && c0.tools && c0.dock && c0.v3bar && c0.side && c0.btn && !c0.saved, 'before compact: ' + JSON.stringify(c0));
    await pg.screenshot({ path: path.join(OUT, 'uc1-after-normal.png') });
    await pg.keyboard.press('F4');
    await pg.waitForTimeout(400);
    const c1 = await vis();
    await pg.screenshot({ path: path.join(OUT, 'uc1-after-compact.png') });
    ok(!c1.top && !c1.tools && !c1.dock && !c1.v3bar && !c1.side && !c1.mbar && !c1.iss, 'compact: panels are still visible ' + JSON.stringify(c1));
    ok(c1.btn && c1.saved === true, 'compact: the return button or the saved state: ' + JSON.stringify(c1));
    ok(c1.stage[0] === 0 && c1.stage[1] === 0 && c1.stage[2] >= 1430 && c1.stage[3] >= 890, 'compact: the field does not fill the window ' + c1.stage);
    ok(c1.proj === c0.proj, 'the project changed');
    // the state is remembered: a new load of the page opens in the compact mode
    const pg2 = await ctx.newPage();
    await pg2.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await pg2.goto(`http://127.0.0.1:${port}/kontur.html`);
    await pg2.waitForFunction(() => window.__kontur, null, { timeout: 60000 });
    ok(await pg2.evaluate(() => document.documentElement.classList.contains('compact')), 'the compact mode is not remembered');
    await pg2.close();
    // the button brings the panels back, the right panel is open as it was
    await pg.click('#bCompact');
    await pg.waitForTimeout(400);
    const c2 = await vis();
    ok(c2.top && c2.tools && c2.dock && c2.v3bar && c2.side && c2.mbar && !c2.saved, 'after the return: ' + JSON.stringify(c2));
    await pg.screenshot({ path: path.join(OUT, 'uc1-after-restored.png') });
    // the command КОМПАКТ does the same as the key
    await pg.evaluate(() => {
      const c = document.querySelector('#cin');
      c.value = 'компакт';
    });
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => document.documentElement.classList.contains('compact')), 'the command КОМПАКТ does not work');
    await pg.keyboard.press('F4');
    await pg.waitForTimeout(300);
    ok(!(await pg.evaluate(() => document.documentElement.classList.contains('compact'))), 'F4 does not return');
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR ' + (e && e.stack ? e.stack : e));
    process.exit(1);
  }
})();
