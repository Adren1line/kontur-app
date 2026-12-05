// Corner widget of the screen rotation (ui/rot-widget.js): a compact plaque in the bottom-right corner of the plan field with
// ⟲ 90° / ⟳ 90°, the compass (click — reset), the angle (click — type a number) and «по линии». The «Экран °» button is gone from
// the «Сцена» tile, the command stays. Not shown in 3D; does not cover the dock, the right panel or the panel over the field;
// compact on a phone. Pictures: tests/out/rot-widget-<size>.png.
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
      const open = async vp => {
        const pg = await (await b.newContext({ viewport: vp })).newPage();
        const errs = [];
        pg.on('pageerror', e => errs.push(e.message));
        pg.errs = errs;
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
        await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
        await pg.evaluate(() => {
          const K = window.__kontur;
          K.sample('flat');
          K.changed();
          K.zoomExtents();
          K.render();
        });
        await pg.waitForTimeout(700);
        return pg;
      };
      const rect = (pg, sel) =>
        pg.evaluate(s => {
          const e = document.querySelector(s);
          if (!e || e.hidden || !e.offsetWidth) return null;
          const r = e.getBoundingClientRect();
          return { l: r.left, t: r.top, r: r.right, b: r.bottom };
        }, sel);
      const hit = (a, c) => a && c && a.l < c.r && a.r > c.l && a.t < c.b && a.b > c.t;
      const ang = pg => pg.evaluate(() => Math.round((((window.__kontur.view.a || 0) * 180) / Math.PI) * 1000) / 1000);

      // ---- desktop
      let pg = await open({ width: 1440, height: 900 });
      let w = await rect(pg, '#rotw');
      ok(w, 'the widget is shown on the plan');
      ok(
        w.r <= 1440 && w.b <= 900 && w.l > 720 && w.t > 450,
        'it sits in the bottom-right corner: ' + JSON.stringify(w)
      );
      ok(w.r - w.l <= 280, 'compact: ' + (w.r - w.l) + ' px');
      // the closed right panel keeps its box (it is animated by opacity), so only a visible one counts
      const sideShown = await pg.evaluate(() => getComputedStyle(document.querySelector('#side')).visibility !== 'hidden');
      for (const s of ['#dock', '#v3bar', '#status', '#side'])
        if (s !== '#side' || sideShown) ok(!hit(w, await rect(pg, s)), 'does not cover ' + s);
      const tips = await pg.evaluate(() =>
        ['rotCcw', 'rotCompass', 'rotVal', 'rotCw', 'rotLine'].map(i => document.getElementById(i).title)
      );
      ok(
        tips.every(t => t && t.length > 12),
        'full titles: ' + tips.join(' | ')
      );
      ok(
        /против часовой/.test(tips[0]) && /по часовой/.test(tips[3]) && /по линии/.test(tips[4]) && /0°/.test(tips[1]),
        'titles say what the buttons do'
      );
      // the «Экран °» button left the «Сцена» tile; the command stays
      ok(
        await pg.evaluate(
          () =>
            ![...document.querySelectorAll('#dock button, #tools button')].some(x =>
              /ПОВОРОТЭКРАНА/.test(x.title || '')
            )
        ),
        'no «Экран °» button in the dock'
      );
      ok(await pg.evaluate(() => !!window.__kontur.CMDS.rotscr), 'the command ПОВОРОТЭКРАНА stays');
      // buttons
      await pg.click('#rotCcw');
      ok((await ang(pg)) === 90, '⟲ 90°: ' + (await ang(pg)));
      ok((await pg.textContent('#rotVal')).trim() === '90°', 'the number shows 90°');
      await pg.click('#rotCw');
      await pg.click('#rotCw');
      ok((await ang(pg)) === -90, '⟳ twice: ' + (await ang(pg)));
      await pg.click('#rotCcw');
      await pg.click('#rotCcw');
      ok(Math.abs(await ang(pg)) === 90 || (await ang(pg)) === 90, 'wraps into (−180, 180]: ' + (await ang(pg)));
      await pg.click('#rotCompass');
      ok((await ang(pg)) === 0, 'the compass resets');
      // the number: a click opens a field
      await pg.click('#rotVal');
      ok(
        await pg.evaluate(
          () =>
            document.activeElement &&
            document.activeElement.tagName === 'INPUT' &&
            !!document.querySelector('#rotVal input')
        ),
        'the angle field opens'
      );
      await pg.keyboard.type('30');
      await pg.keyboard.press('Enter');
      ok((await ang(pg)) === 30, 'typed 30: ' + (await ang(pg)));
      ok((await pg.textContent('#rotVal')).trim() === '30°', 'the number shows 30°');
      await pg.click('#rotVal');
      await pg.keyboard.type('77');
      await pg.keyboard.press('Escape');
      ok((await ang(pg)) === 30 && !(await pg.$('#rotVal input')), 'Esc cancels the field');
      // the needle turns against the angle (the world «up» goes to the left when the model is turned counter-clockwise)
      const tr = await pg.evaluate(() => document.querySelector('#rotw .rw-n').style.transform);
      ok(/rotate\(-30deg\)/.test(tr), 'needle: ' + tr);
      // «по линии» starts the command at its [Линия] step
      await pg.click('#rotLine');
      const cm = await pg.evaluate(() => {
        const c = window.__kontur.commandsState.cmd;
        return c && { n: c.name, p: c.prompt() };
      });
      ok(cm && cm.n === 'rotscr' && /стене или линии/.test(cm.p), 'по линии: ' + JSON.stringify(cm));
      await pg.keyboard.press('Escape');
      await pg.evaluate(() => window.__kontur.startCmd('rotscr'));
      const cm2 = await pg.evaluate(() => window.__kontur.commandsState.cmd.prompt());
      ok(/Угол экрана/.test(cm2), 'the plain command still asks for an angle: ' + cm2);
      await pg.keyboard.press('Escape');
      await pg.click('#rotCompass');
      // the right panel: the widget moves aside and does not overlap it
      await pg.evaluate(() => {
        if (document.getElementById('app').classList.contains('sidehide')) document.getElementById('sideTog').click();
      });
      await pg.waitForTimeout(1200);
      w = await rect(pg, '#rotw');
      const sd = await rect(pg, '#side');
      ok(w && sd && !hit(w, sd), 'the open right panel is not covered: ' + JSON.stringify([w, sd]));
      ok(!hit(w, await rect(pg, '#dock')), 'nor the dock with the panel open');
      await pg.screenshot({ path: path.join(OUT, 'rot-widget-1440x900.png') });
      // 3D: no widget (the view cube is there)
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await pg.waitForTimeout(600);
      ok(!(await rect(pg, '#rotw')), 'hidden in 3D');
      await pg.evaluate(() => window.__kontur.setView('plan'));
      await pg.waitForTimeout(400);
      ok(await rect(pg, '#rotw'), 'back on the plan');
      ok(pg.errs.length === 0, 'no page errors: ' + pg.errs.join('; '));
      await pg.context().close();

      // ---- tablet: the widget does not leave the window and lifts above the dock when they would meet
      pg = await open({ width: 1024, height: 768 });
      w = await rect(pg, '#rotw');
      ok(w && w.l >= 0 && w.r <= 1024 && w.b <= 768, 'tablet: inside the window ' + JSON.stringify(w));
      ok(
        !hit(w, await rect(pg, '#dock')) && !hit(w, await rect(pg, '#status')),
        'tablet: free of the dock and the mode strip'
      );
      await pg.screenshot({ path: path.join(OUT, 'rot-widget-1024x768.png') });
      await pg.context().close();

      // ---- phone: compact, inside the window
      pg = await open({ width: 390, height: 844 });
      w = await rect(pg, '#rotw');
      ok(w && w.l >= 0 && w.r <= 390 && w.t >= 0 && w.b <= 844, 'phone: inside the window ' + JSON.stringify(w));
      ok(w.r - w.l <= 120, 'phone: compact (compass and angle only) ' + (w.r - w.l));
      for (const s of ['#dock', '#tools', '#sideTog', '#v3bar'])
        ok(!hit(w, await rect(pg, s)), 'phone: does not cover ' + s);
      // phone: the angle is typed, the compass resets
      await pg.click('#rotVal');
      await pg.keyboard.type('90');
      await pg.keyboard.press('Enter');
      ok((await ang(pg)) === 90, 'phone: the typed angle works');
      await pg.screenshot({ path: path.join(OUT, 'rot-widget-390x844.png') });
      await pg.click('#rotCompass');
      ok((await ang(pg)) === 0, 'phone: the compass resets');

      await pg.context().close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
