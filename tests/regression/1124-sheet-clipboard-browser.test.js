// fc3 in a real browser: a ведомость on sheet 1 → Ctrl+X → sheet 2 → Ctrl+V → the click; Esc cancels; Ctrl+Z; the menu. Pictures tests/out/clip-*.png.
// @timeout 300
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1366, 800, { theme: 'mac', scene: 'villa' });
    pg.on('dialog', d => d.accept());
    const K = (f, a) => pg.evaluate(f, a);
    const shot = n => pg.screenshot({ path: path.join(A.OUT, n) });
    // the screen point of a paper point
    const scr = (x, y) =>
      K(
        ([x, y]) => {
          const s = window.__kontur.w2s({ x, y });
          const r = document.querySelector('#cv').getBoundingClientRect();
          return { x: r.left + s.x, y: r.top + s.y };
        },
        [x, y]
      );
    const ids = await K(() => {
      const k = window.__kontur;
      const a = k.addSheet('Лист 1', { fmt: 'A3', orient: 'land' });
      const b = k.addSheet('Лист 2', { fmt: 'A3', orient: 'land' });
      k.goSheet(a.id);
      const v = k.vedAdd('arch-rooms', { name: 'Экспликация помещений' });
      const it = k.vedToSheet(v.id, a.id);
      return { a: a.id, b: b.id, v: v.id, it: it.id };
    });
    await pg.waitForTimeout(1200);
    const geo = id => K(i => { const it = window.__kontur.shCur().items.find(x => x.id === i); return it && { x: it.x, y: it.y, w: it.w, h: it.h }; }, id);
    const g0 = await geo(ids.it);
    ok(g0, 'the table is on sheet 1');
    await shot('clip-1-before-sheet1.png');
    // select by the click, Ctrl+X
    const c0 = await scr(g0.x + g0.w / 2, g0.y + g0.h / 2);
    await pg.mouse.click(c0.x, c0.y);
    ok((await K(() => window.__kontur.shCur().items.length)) === 1, 'one item');
    await pg.keyboard.press('Control+x');
    await pg.waitForTimeout(200);
    ok((await K(() => window.__kontur.shCur().items.length)) === 0, 'cut: sheet 1 is empty');
    await shot('clip-2-after-cut-sheet1.png');
    // sheet 2, Ctrl+V: the frame follows the pointer, Esc cancels
    await K(i => window.__kontur.goSheet(i), ids.b);
    await pg.waitForTimeout(500);
    const p1 = await scr(40, 260);
    await pg.mouse.move(p1.x, p1.y);
    await pg.keyboard.press('Control+v');
    await pg.mouse.move(p1.x + 5, p1.y + 5);
    await pg.waitForTimeout(250);
    ok((await K(() => window.__kontur.shCur().items.length)) === 0, 'nothing before the click');
    await shot('clip-3-paste-ghost-sheet2.png');
    await pg.keyboard.press('Escape');
    await pg.keyboard.press('Control+v');
    const p2 = await scr(60, 270);
    await pg.mouse.move(p2.x, p2.y);
    await pg.mouse.click(p2.x, p2.y);
    await pg.waitForTimeout(400);
    const g1 = await K(() => window.__kontur.shCur().items.map(i => ({ id: i.id, t: i.t, vid: i.src && i.src.vid, x: i.x, y: i.y, h: i.h })));
    ok(g1.length === 1 && g1[0].vid === ids.v && g1[0].id !== ids.it, 'pasted on sheet 2 after Esc + Ctrl+V + click: ' + JSON.stringify(g1));
    ok(Math.abs(g1[0].x - 60) < 4 && Math.abs(g1[0].y + g1[0].h - 270) < 4, 'the top left corner is at the click: ' + JSON.stringify(g1));
    ok((await K(() => window.__kontur.vedList().length)) === 1, 'the ведомость is not created again');
    await shot('clip-4-after-paste-sheet2.png');
    // the menu of the sheet item: copy / cut / paste
    const c1 = await scr(g1[0].x + 20, g1[0].y + g1[0].h / 2);
    await pg.mouse.click(c1.x, c1.y, { button: 'right' });
    await pg.waitForTimeout(200);
    const cm = await K(() => [...document.querySelectorAll('.vt-ctx button')].map(b => b.textContent));
    ok(cm.some(t => /Копировать/.test(t)) && cm.some(t => /Вырезать/.test(t)) && cm.some(t => /Вставить/.test(t)), 'menu: ' + cm);
    await shot('clip-5-menu.png');
    await K(() => document.querySelectorAll('.vt-ctx').forEach(m => m.remove()));
    // undo of the paste: one step
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(300);
    ok((await K(() => window.__kontur.shCur().items.length)) === 0, 'Ctrl+Z: the pasted table is gone');
    const errs = pg.errs.filter(e => !/WebGL|THREE|favicon/i.test(e));
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    await A.stop();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    try { await A.stop(); } catch (e) {}
  }
})();
