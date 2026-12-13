// Bottom panel (docs/UI-LAYOUT.md, «Нижняя панель»): there is no «Сцена» tab; the common tools open by «Модель» (a press on the
// open tab shows or hides them); the tab strip and the tool row scroll by the wheel, by a mouse drag and by arrows, and mark
// the edges while there is more to scroll; «▾ collapse» and «⋮» stand symmetrically in the expanded panel and in one line
// (with «sheet ▾» and «⌨») in the collapsed one. Pictures: tests/out/ub1-dock-<state>.png.
(async () => {
  try {
    const path = require('path');
    const A = require(path.join(__dirname, '..', '..', 'tests', 'browser', 'ui-audit.js'));
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    try {
      const pg = await A.open(1440, 900);
      const st0 = await pg.evaluate(() => ({
        scene: !!document.getElementById('dockScene') || !!document.querySelector('#dock .dsh'),
        text: /Сцена/.test(document.getElementById('dock').innerText),
        tabsTxt: [...document.querySelectorAll('#tabs [data-tab]')].map(b => b.textContent.trim())
      }));
      console.log('tabs', JSON.stringify(st0.tabsTxt));
      ok(!st0.scene && !st0.text, 'the «Сцена» tab is still in the bottom panel');
      // the tool row opens by «Модель»
      const vis = () =>
        pg.evaluate(() => {
          const e = document.getElementById('sceneTools');
          const r = e.getBoundingClientRect();
          return { on: r.width > 0 && r.height > 0, n: e.querySelectorAll('.tool').length };
        });
      let v = await vis();
      ok(v.on && v.n >= 9, 'the tools of «Модель» are not shown by default ' + JSON.stringify(v));
      await pg.click('#tabs [data-tab="m"]');
      v = await vis();
      // dp1: on a desk the row stands in the status bar and is always visible; «Модель» toggles it on a phone only (test 1204)
      ok(v.on, 'a press on «Модель» hid the always-visible row of the status bar');
      // scrolling of the strip: shrink the window so that the tabs do not fit
      await pg.setViewportSize({ width: 1280, height: 800 });
      await pg.waitForTimeout(500);
      await pg.evaluate(() => {
        const t = document.getElementById('tabs');
        for (let i = 0; i < 14; i++) {
          const b = document.createElement('button');
          b.dataset.tab = 'x' + i;
          b.textContent = (20 + i) + '. Длинная вкладка';
          t.insertBefore(b, t.querySelector('[data-tab="new"]'));
        }
      });
      await pg.waitForTimeout(300);
      const info = () =>
        pg.evaluate(() => {
          const t = document.getElementById('tabs');
          const w = document.getElementById('tabsWrap');
          return { left: t.scrollLeft, max: t.scrollWidth - t.clientWidth, l: w.classList.contains('can-l'), r: w.classList.contains('can-r') };
        });
      let i0 = await info();
      ok(i0.max > 50, 'the tab strip does not overflow ' + JSON.stringify(i0));
      ok(i0.r && !i0.l, 'edge mark at the start: ' + JSON.stringify(i0));
      // wheel
      const box = await (await pg.$('#tabs')).boundingBox();
      await pg.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await pg.mouse.wheel(0, 200);
      await pg.waitForTimeout(250);
      let i1 = await info();
      ok(i1.left > i0.left + 50, 'the wheel did not scroll the tabs ' + JSON.stringify(i1));
      ok(i1.l, 'no mark at the left edge after scrolling');
      // drag with the mouse
      await pg.mouse.move(box.x + 300, box.y + 14);
      await pg.mouse.down();
      await pg.mouse.move(box.x + 200, box.y + 14, { steps: 6 });
      await pg.mouse.up();
      await pg.waitForTimeout(250);
      let i2 = await info();
      ok(i2.left > i1.left + 40, 'the mouse drag did not scroll the tabs ' + JSON.stringify([i1, i2]));
      // the drag did not switch a tab
      ok(await pg.evaluate(() => document.querySelector('#tabs .on').dataset.tab === 'm'), 'a drag changed the open tab');
      // the arrow
      await pg.click('#tabsWrap > .hs-a.l');
      await pg.waitForTimeout(600);
      let i3 = await info();
      ok(i3.left < i2.left - 40, 'the left arrow did not scroll back ' + JSON.stringify([i2, i3]));
      await pg.evaluate(() => { document.getElementById('tabs').scrollLeft = 99999; });
      await pg.waitForTimeout(250);
      const i4 = await info();
      ok(i4.l && !i4.r, 'edge mark at the end: ' + JSON.stringify(i4));
      await pg.screenshot({ path: path.join(A.OUT, 'ub1-dock-expanded-scrolled.png') });
      // symmetry of «▾» and «⋮» in the expanded panel
      await pg.setViewportSize({ width: 1440, height: 900 });
      await pg.waitForTimeout(500);
      const sym = await pg.evaluate(() => {
        const d = document.getElementById('dock').getBoundingClientRect();
        const a = document.getElementById('dockTog').getBoundingClientRect();
        const b = document.getElementById('dockMore').getBoundingClientRect();
        return { left: a.left - d.left, right: d.right - b.right, ya: a.top + a.height / 2, yb: b.top + b.height / 2, wa: a.width, wb: b.width };
      });
      ok(Math.abs(sym.left - sym.right) <= 1 && Math.abs(sym.ya - sym.yb) <= 1 && Math.abs(sym.wa - sym.wb) <= 1, 'dockTog and dockMore are not symmetric ' + JSON.stringify(sym));
      // collapsed: one line
      await pg.click('#dockTog');
      await pg.waitForTimeout(400);
      const line = await pg.evaluate(() =>
        ['dockTog', 'dockCur', 'dockKb', 'dockMore'].map(id => {
          const r = document.getElementById(id).getBoundingClientRect();
          return { id, w: r.width, c: r.top + r.height / 2 };
        })
      );
      ok(line.every(x => x.w > 0), 'a button of the collapsed panel is not shown ' + JSON.stringify(line));
      ok(line.every(x => Math.abs(x.c - line[0].c) <= 1.5), 'buttons of the collapsed panel are not in one line ' + JSON.stringify(line));
      ok(await pg.evaluate(() => !document.getElementById('tabsWrap').offsetWidth), 'the tab strip is shown in the collapsed panel');
      // the collapsed tool row scrolls and ends at the last tool; on a desktop window the row fits (v59.201: it scrolls on a narrow screen),
      // so the window is narrowed to 1100 px first, where the row is wider than the strip
      await pg.setViewportSize({ width: 1100, height: 900 });
      await pg.waitForTimeout(500);
      const tr = await pg.evaluate(() => {
        const t = document.getElementById('sceneTools');
        const last = [...t.querySelectorAll('.tool')].pop();
        t.scrollLeft = 99999;
        const lr = last.getBoundingClientRect(), tb = t.getBoundingClientRect();
        return { over: t.scrollWidth > t.clientWidth, lastIn: lr.right <= tb.right + 1 && lr.left >= tb.left - 1 };
      });
      ok(tr.over && tr.lastIn, 'the last common tool is not reachable in the collapsed panel ' + JSON.stringify(tr));
      await pg.screenshot({ path: path.join(A.OUT, 'ub1-dock-collapsed-scrolled.png') });
      ok(pg.errs.length === 0, 'page errors ' + pg.errs.join(' | '));
    } finally {
      await A.stop();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
