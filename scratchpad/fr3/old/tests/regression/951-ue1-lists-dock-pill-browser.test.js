// ue1, part two, in a real browser (playwright): every drop-down list opens as the circular reveal from its source button and shrinks back
// (header chips, menu bar and its items, the list of the sections, the sheet list), quick presses leave no stuck lists, the bottom panel unfolds
// and folds smoothly, the shared highlight pill of a group glides to the button under the pointer.
// Pictures: tests/out/ue1-951-*.png (the middle of the animations is a paused animation, not a delay). No page errors.
// @timeout 300
(async () => {
  try {
    const path = require('path');
    const A = require(path.join(__dirname, '..', '..', 'tests', 'browser', 'ui-audit.js'));
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const circle = c => {
      const m = /^circle\(([\d.]+)px at ([\d.-]+)px ([\d.-]+)px\)$/.exec(c || '');
      return m ? { r: +m[1], x: +m[2], y: +m[3] } : null;
    };
    await A.start();
    try {
      const pg = await A.open(1440, 900);
      const freeze = (sel, at) =>
        pg.evaluate(
          ([sel, at]) => {
            const e = document.querySelector(sel);
            const a = e.getAnimations().filter(x => x.effect && x.effect.getKeyframes().some(k => k.clipPath));
            if (!a.length) return null;
            a.forEach(x => {
              x.pause();
              x.currentTime = x.effect.getTiming().duration * at;
            });
            const r = e.getBoundingClientRect();
            return { dur: a[0].effect.getTiming().duration, clip: getComputedStyle(e).clipPath, left: r.left, top: r.top, w: r.width, h: r.height, hidden: e.hidden };
          },
          [sel, at]
        );
      const finish = () => pg.evaluate(() => document.getAnimations().forEach(a => a.finish()));
      const center = sel =>
        pg.evaluate(s => {
          const r = document.querySelector(s).getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }, sel);
      const openList = () => pg.evaluate(() => [...document.querySelectorAll('.pop, .hpop, .v3menu')].filter(e => !e.hidden && e.getBoundingClientRect().width > 1).map(e => e.id || e.className));
      // one list: opens as a circle of a middle radius around the source, ends whole, shrinks and is hidden at the end
      const check = async (name, src, list) => {
        const c = await center(src);
        await pg.click(src);
        const m = await freeze(list, 0.2);
        ok(m && m.dur >= 240 && m.dur <= 320, name + ': no reveal of 240–320 ms ' + JSON.stringify(m));
        const k = circle(m.clip);
        const far = k ? Math.hypot(Math.max(Math.abs(k.x), Math.abs(m.w - k.x)), Math.max(Math.abs(k.y), Math.abs(m.h - k.y))) : 0;
        ok(k && k.r > 0 && k.r < far, name + ': not a circle of a middle radius ' + m.clip);
        ok(Math.abs(k.x + m.left - c.x) < 3 && Math.abs(k.y + m.top - c.y) < 3, name + ': the circle is not at the source button ' + m.clip + ' ' + JSON.stringify(c));
        if (name === 'chip') await pg.screenshot({ path: path.join(A.OUT, 'ue1-951-list-mid.png') });
        await finish();
        await pg.waitForTimeout(100);
        ok((await pg.evaluate(l => getComputedStyle(document.querySelector(l)).clipPath, list)) === 'none', name + ': clip-path stays');
        await pg.click(src);
        const s = await freeze(list, 0.5);
        ok(s && circle(s.clip) && circle(s.clip).r > 0, name + ': no shrink ' + JSON.stringify(s));
        // the lists see themselves closed at once (the property hidden of popReveal); the menu bar list is shrunk by menubar.js itself
        if (name !== 'menu item') ok(s.hidden === true, name + ': the callers do not see the list closed');
        await finish();
        await pg.waitForTimeout(150);
        ok(await pg.evaluate(l => document.querySelector(l).hasAttribute('hidden'), list), name + ': the list is not hidden after the shrink');
      };
      await check('chip', '#bIss', '#issPop');
      await check('layers', '#lcMore', '#layersPop');
      await check('menu item', '#mbar [data-mi="1"]', '#mbmenu');
      await check('sections', '#wsBtn', '#wsmenu');
      // the panel over the field («Вид ▾»)
      await check('view', '#v3bar .v3g', '#v3bar .v3g + .v3menu');
      // quick presses: a double press and a hop to the next list leave nothing stuck
      await pg.click('#bIss');
      await pg.click('#bIss');
      await pg.waitForTimeout(600);
      ok(!(await openList()).length, 'a quick double press leaves a list open: ' + (await openList()));
      await pg.click('#bIss');
      await pg.click('#lcMore');
      await pg.waitForTimeout(600);
      const two = await openList();
      ok(two.length === 1 && two[0] === 'layersPop', 'after a hop to the next list: ' + two);
      await pg.mouse.click(700, 500);
      await pg.waitForTimeout(600);
      ok(!(await openList()).length, 'the click on the field leaves a list open');
      // neighbours of the menu bar: the next item replaces the list at once and does not wait
      await pg.click('#mbar [data-mi="1"]');
      await pg.waitForTimeout(500);
      await pg.hover('#mbar [data-mi="2"]');
      await pg.waitForTimeout(100);
      const nb = await pg.evaluate(() => ({ h: document.querySelector('#mbmenu').hidden, on: document.querySelector('#mbar > button.on') && document.querySelector('#mbar > button.on').dataset.mi }));
      ok(!nb.h && nb.on === '2', 'the hop to the neighbour item: ' + JSON.stringify(nb));
      await pg.keyboard.press('Escape');
      await pg.waitForTimeout(500);
      // context menu: from the point of the click
      await pg.mouse.click(760, 330, { button: 'right' });
      const cm = await freeze('#ctxmenu', 0.2);
      if (cm) {
        const k = circle(cm.clip);
        ok(k && Math.abs(k.x + cm.left - 760) < 4 && Math.abs(k.y + cm.top - 330) < 4, 'context menu circle: ' + cm.clip);
      }
      await finish();
      await pg.keyboard.press('Escape');
      await pg.waitForTimeout(500);

      // ---------- the bottom panel unfolds smoothly ----------
      const dh = () => pg.evaluate(() => document.querySelector('#dock').getBoundingClientRect().height);
      const h0 = await dh();
      await pg.click('#dockTog');
      const mid = await pg.evaluate(() => {
        const d = document.querySelector('#dock');
        d.getAnimations().forEach(a => {
          a.pause();
          a.currentTime = 40;
        });
        return { h: d.getBoundingClientRect().height, n: d.getAnimations().length, ov: getComputedStyle(d).overflow };
      });
      await pg.screenshot({ path: path.join(A.OUT, 'ue1-951-dock-mid.png') });
      await finish();
      await pg.waitForTimeout(100);
      const h1 = await dh();
      ok(Math.abs(h1 - h0) > 20, 'the dock does not change its height: ' + [h0, h1]);
      ok(mid.n >= 1 && mid.h > Math.min(h0, h1) + 2 && mid.h < Math.max(h0, h1) - 2, 'the dock in the middle has no middle height: ' + JSON.stringify([h0, mid, h1]));
      ok((await pg.evaluate(() => getComputedStyle(document.querySelector('#dock')).overflow)) !== 'hidden', 'the dock stays clipped after the animation');
      await pg.click('#dockTog');
      await finish();
      await pg.waitForTimeout(100);
      ok(Math.abs((await dh()) - h0) < 1, 'the dock does not return to its height');

      // ---------- the shared highlight pill ----------
      const tools = await pg.evaluate(() => [...document.querySelectorAll('#tools .tgrid .tool')].slice(0, 3).map((b, i) => (b.dataset.pt = i, b.dataset.c)));
      ok(tools.length >= 2, 'no tools');
      await pg.hover('#tools .tool[data-pt="0"]');
      await pg.waitForTimeout(300);
      const pillOf = () =>
        pg.evaluate(() => {
          const p = document.querySelector('#tools .k-pill');
          if (!p) return null;
          const r = p.getBoundingClientRect(),
            cs = getComputedStyle(p);
          return { l: r.left, t: r.top, w: r.width, h: r.height, op: +cs.opacity, tr: cs.transitionDuration };
        });
      const toolRect = n =>
        pg.evaluate(n => {
          const r = document.querySelector('#tools .tool[data-pt="' + n + '"]').getBoundingClientRect();
          return { l: r.left, t: r.top, w: r.width, h: r.height };
        }, n);
      const near = (a, b) => Math.abs(a.l - b.l) < 1.5 && Math.abs(a.t - b.t) < 1.5 && Math.abs(a.w - b.w) < 1.5 && Math.abs(a.h - b.h) < 1.5;
      let p0 = await pillOf();
      ok(p0 && p0.op === 1 && near(p0, await toolRect(0)), 'the pill is not under the first tool: ' + JSON.stringify([p0, await toolRect(0)]));
      await pg.hover('#tools .tool[data-pt="1"]');
      await pg.evaluate(() => {
        const p = document.querySelector('#tools .k-pill');
        p.getAnimations().forEach(a => {
          a.pause();
          a.currentTime = 70;
        });
      });
      const pm = await pillOf();
      const r0 = await toolRect(0),
        r1 = await toolRect(1);
      ok(pm && (pm.l > Math.min(r0.l, r1.l) + 0.5 || pm.t > Math.min(r0.t, r1.t) + 0.5) && (pm.l < Math.max(r0.l, r1.l) - 0.5 || pm.t < Math.max(r0.t, r1.t) - 0.5), 'the pill does not glide between the buttons: ' + JSON.stringify([r0, pm, r1]));
      await pg.screenshot({ path: path.join(A.OUT, 'ue1-951-pill-mid.png'), clip: { x: 0, y: 100, width: 220, height: 300 } });
      await finish();
      await pg.waitForTimeout(100);
      const p1 = await pillOf();
      ok(near(p1, r1), 'the pill does not come to the second button: ' + JSON.stringify([p1, r1]));
      const dur = parseFloat(p1.tr.split(',')[0]) * 1000;
      ok(dur >= 160 && dur <= 220, 'the pill glides for ' + p1.tr);
      await pg.mouse.move(700, 500);
      await pg.waitForTimeout(300);
      ok((await pillOf()).op === 0, 'the pill stays after the pointer left the group');
      // the menu bar and the items of a list use the same pill
      await pg.hover('#mbar [data-mi="2"]');
      await pg.waitForTimeout(300);
      ok(await pg.evaluate(() => !!document.querySelector('#mbar > .k-pill.shown')), 'no pill in the menu bar');
      await pg.mouse.move(700, 500);
      ok(!pg.errs.length, 'page errors: ' + pg.errs.join(' | '));
      await pg.context().close();

      // ---------- no motion ----------
      const rd = await A.open(1440, 900, { reduced: true });
      await rd.click('#bIss');
      await rd.waitForTimeout(30);
      ok((await rd.evaluate(() => document.querySelector('#issPop').getAnimations().length)) === 0 && !(await rd.evaluate(() => document.querySelector('#issPop').hidden)), 'reduced motion: the list is animated');
      await rd.click('#bIss');
      await rd.waitForTimeout(30);
      ok(await rd.evaluate(() => document.querySelector('#issPop').hasAttribute('hidden')), 'reduced motion: the list hides slowly');
      await rd.click('#dockTog');
      await rd.waitForTimeout(30);
      ok((await rd.evaluate(() => document.querySelector('#dock').getAnimations().length)) === 0, 'reduced motion: the dock is animated');
      await rd.context().close();
    } finally {
      await A.stop();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR ' + (e && e.stack ? e.stack : e));
    process.exit(1);
  }
})();
