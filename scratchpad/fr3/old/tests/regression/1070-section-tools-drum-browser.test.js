// fu2, in a real browser (playwright): the row of the section tools («Архитектура ▾» and the tools beside it) on a phone is a drum like
// the common tools of the bottom panel: the class `drum`, the tool in the middle is large (--ds) and the edges are small, the padding at the ends
// lets the first tool reach the middle, the mouse wheel and a drag with a fling move the row, and after the move a tool stands in the middle
// (snap). Off a phone (1366) the row is the column of the desk and has no drum. Pictures tests/out/fu2-drum-390.png, fu2-drum-390-moved.png.
// @timeout 300
(async () => {
  try {
    const K = require('../fu2-kit.js');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const H = await K.start();
    const info = pg =>
      pg.evaluate(() => {
        const t = document.querySelector('#tools'),
          sr = t.getBoundingClientRect(),
          mid = sr.left + sr.width / 2;
        let best = 1e9,
          big = null,
          bigK = 0;
        t.querySelectorAll('.tool').forEach(b => {
          const r = b.getBoundingClientRect(),
            d = Math.abs(r.left + r.width / 2 - mid),
            k = parseFloat(b.style.getPropertyValue('--ds') || '0');
          best = Math.min(best, d);
          if (k > bigK) {
            bigK = k;
            big = b.dataset.c;
          }
        });
        return { sl: Math.round(t.scrollLeft), max: t.scrollWidth - t.clientWidth, drum: t.classList.contains('drum'), pad: parseFloat(getComputedStyle(t.querySelector('.tmain')).paddingLeft), snap: getComputedStyle(t).scrollSnapType, off: best, bigK, big };
      });
    {
      const pg = await H.open(390, 800);
      await pg.evaluate(() => {
        window.__kontur.sample('villa');
        window.__kontur.setView('plan');
      });
      await pg.waitForTimeout(2500);
      const a = await info(pg);
      await H.shot(pg, 'drum-390');
      if (K.CHECK) {
        ok(a.drum && /x/.test(a.snap), 'the section row is a drum: ' + JSON.stringify(a));
        ok(a.pad > 60, 'padding at the ends so that the first tool reaches the middle: ' + a.pad);
        ok(a.bigK > 1.2 && a.off < 3, 'the tool in the middle is large and stands in the middle: ' + JSON.stringify(a));
        ok(a.max > 200, 'the row does not fit (there is something to scroll): ' + a.max);
        // wheel
        await pg.mouse.move(300, 650);
        await pg.mouse.wheel(0, 240);
        await pg.waitForTimeout(900);
        const w = await info(pg);
        ok(w.sl > a.sl + 100, 'the wheel scrolls the row: ' + a.sl + ' → ' + w.sl);
        ok(w.off < 3, 'after the wheel a tool is in the middle: ' + w.off);
        // a drag with the mouse and a fling
        await pg.mouse.move(340, 650);
        await pg.mouse.down();
        for (let i = 1; i <= 6; i++) {
          await pg.mouse.move(340 - i * 25, 650);
          await pg.waitForTimeout(12);
        }
        await pg.mouse.up();
        const m1 = await info(pg);
        await pg.waitForTimeout(250);
        const m2 = await info(pg);
        await pg.waitForTimeout(1500);
        const m3 = await info(pg);
        ok(m2.sl > m1.sl + 5 || m3.sl > m1.sl + 5, 'the fling goes on after the mouse is released: ' + [m1.sl, m2.sl, m3.sl]);
        ok(m3.sl > w.sl + 60, 'the drag moved the row: ' + w.sl + ' → ' + m3.sl);
        ok(m3.off < 3, 'after the fling a tool is in the middle (snap): ' + m3.off);
        await H.shot(pg, 'drum-390-moved');
        ok(pg.__errs.length === 0, 'page errors: ' + pg.__errs.join('; '));
      }
      await pg.context().close();
    }
    {
      const pg = await H.open(1366, 800);
      await pg.evaluate(() => {
        window.__kontur.sample('villa');
        window.__kontur.setView('plan');
      });
      await pg.waitForTimeout(2000);
      const d = await info(pg);
      if (K.CHECK) ok(!d.drum, 'the column of the desk is not a drum');
      await pg.context().close();
    }
    await H.close();
    console.log('ALL OK');
    process.exit(0);
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(0);
  }
})();
