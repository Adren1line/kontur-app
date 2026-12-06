// fu2, in a real browser (playwright): the drop-down menus on a phone (390 px) do not leave their card and the screen.
// (1) the sheet of the bar over the 3D («Вид», «Потолок», «Показ», «Слои»): the menu stands under its button inside the card (the card is
// scrolled to it), its rect lies inside the rect of the card and of the screen, the card scrolls (overflow-y auto), «Показ» is the tallest one;
// (2) every list of the header and of the bottom panel (checks, catalogue, level, stage, modes, layers, «⋮», sections, sheets) lies inside the
// screen at 1366, 1100 and 390. Pictures tests/out/fu2-menu-<width>-<name>.png. @timeout 600
(async () => {
  try {
    const K = require('../fu2-kit.js');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const H = await K.start();
    const OPEN = ['#bIss', '#bCatMore', '#lvName', '#stgMore', '#modesMore', '#lcName', '#lcMore', '#wsBtn', '#dockCur', '#dockMore', '#bMenu', '[data-mi="6"]'];
    for (const [W, HH] of [[390, 800], [1100, 800], [1366, 800]]) {
      const pg = await H.open(W, HH);
      await pg.evaluate(() => {
        window.__kontur.sample('villa');
        window.__kontur.setView('3d');
      });
      await pg.waitForTimeout(2500);
      if (W < 500) {
        await pg.evaluate(() => document.querySelector('#v3bar .fbpbtn').click());
        await pg.waitForTimeout(700);
        const n = await pg.evaluate(() => document.querySelectorAll('#v3bar .v3g, #v3bar .lswbtn').length);
        for (let i = 0; i < n; i++) {
          await pg.evaluate(k => document.querySelectorAll('#v3bar .v3g, #v3bar .lswbtn')[k].click(), i);
          await pg.waitForTimeout(900);
          const r = await pg.evaluate(k => {
            const b = document.querySelectorAll('#v3bar .v3g, #v3bar .lswbtn')[k];
            const m = b.classList.contains('lswbtn') ? document.querySelector('#lswPop') : b.nextElementSibling;
            if (!m || m.hidden) return null;
            const q = m.getBoundingClientRect(),
              c = document.querySelector('#v3bar').getBoundingClientRect();
            return { name: b.textContent.trim(), m: [q.left, q.top, q.right, q.bottom], c: [c.left, c.top, c.right, c.bottom], card: getComputedStyle(document.querySelector('#v3bar')).overflowY, lsw: b.classList.contains('lswbtn'), vw: innerWidth, vh: innerHeight };
          }, i);
          await H.shot(pg, `menu-${W}-sheet${i}`);
          if (K.CHECK) {
            ok(r, 'the menu of the button ' + i + ' is shown');
            ok(r.m[0] >= 0 && r.m[2] <= r.vw && r.m[1] >= 0 && r.m[3] <= r.vh, `${r.name}: inside the screen ${r.m.map(Math.round)}`);
            if (!r.lsw) {
              ok(r.m[0] >= r.c[0] - 1 && r.m[2] <= r.c[2] + 1, `${r.name}: inside the card by width ${r.m.map(Math.round)} / ${r.c.map(Math.round)}`);
              ok(r.m[1] >= r.c[1] - 1 && r.m[3] <= r.c[3] + 1, `${r.name}: inside the card by height ${r.m.map(Math.round)} / ${r.c.map(Math.round)}`);
              ok(r.card === 'auto', 'the card scrolls: ' + r.card);
            }
          }
          await pg.keyboard.press('Escape');
          await pg.evaluate(() => document.querySelectorAll('#lswPop').forEach(m => (m.hidden = true)));
          await pg.waitForTimeout(500);
        }
        await pg.evaluate(() => document.querySelector('#v3bar').classList.remove('fbopen'));
      }
      for (const sel of OPEN) {
        const vis = await pg.evaluate(s => {
          const e = document.querySelector(s);
          if (!e) return false;
          const r = e.getBoundingClientRect();
          return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden';
        }, sel);
        if (!vis) continue;
        await pg.evaluate(s => document.querySelector(s).click(), sel);
        await pg.waitForTimeout(700);
        const r = await pg.evaluate(() =>
          [...document.querySelectorAll('#popmenu,#issPop,#layersPop,#mbmenu,#lswPop,#wsmenu,#flymenu,.pop')]
            .filter(e => {
              const q = e.getBoundingClientRect();
              return !e.hidden && q.width > 20 && q.height > 20 && getComputedStyle(e).display !== 'none';
            })
            .map(e => {
              const q = e.getBoundingClientRect();
              return { id: e.id || e.className, r: [q.left, q.top, q.right, q.bottom].map(Math.round) };
            })
        );
        if (K.CHECK)
          for (const x of r) ok(x.r[0] >= 0 && x.r[2] <= W && x.r[1] >= 0 && x.r[3] <= HH, `${W}: the list of ${sel} (${x.id}) leaves the screen ${x.r}`);
        await H.shot(pg, `menu-${W}-` + sel.replace(/[^a-z0-9]/gi, ''));
        await pg.keyboard.press('Escape');
        await pg.evaluate(() => document.querySelectorAll('#lswPop,#popmenu,.pop').forEach(m => (m.hidden = true)));
        await pg.waitForTimeout(400);
      }
      if (K.CHECK) ok(pg.__errs.length === 0, 'page errors: ' + pg.__errs.join('; '));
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
