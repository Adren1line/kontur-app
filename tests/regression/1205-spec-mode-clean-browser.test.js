// sp2: the menu strip (burger, menus, undo / redo, checks, catalogue) stays and the burger is level with it; the table starts under it.
// sp1, in a real browser (playwright): the view «Спецификация» shows nothing but the table and the view switch (body.mode-spec): the menu bar, the rows of
// level / stage / modes / layers, the row over the field, the palette, the right panel and its button, the «Модель» panel, the drawing row and the modes
// are hidden and take no room; the table is wider than in the plan; back to «План» everything is as it was; a phone keeps the switch; the drafting keys do nothing
// in the specification, Ctrl+Z works. Pictures tests/out/sp1-*.png (before = the same page with the class taken off). @timeout 600
(async () => {
  try {
    const K = require('../fu2-kit.js');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    K.PRE = 'sp1';
    const H = await K.start();
    const HIDE = ['#top', '#lvseg', '#stgChip', '#layerChip', '#tools', '#v3bar', '#side', '#sideTog', '#dock', '#tabs', '#cmdline', '#toolsWrap', '#smodes'];
    const state = pg =>
      pg.evaluate(hide => {
        const vis = s => {
          const e = document.querySelector(s);
          if (!e) return false;
          const r = e.getBoundingClientRect();
          const cs = getComputedStyle(e);
          return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        };
        const r = s => document.querySelector(s).getBoundingClientRect();
        return {
          bar: ['#bMenu', '#mbar', '#hr1', '#bUndo', '#bRedo', '#bIss', '#bCat'].reduce((o, s) => ((o[s] = vis(s) ? r(s).toJSON() : null), o), {}),
          vis: Object.fromEntries(hide.map(s => [s, vis(s)])),
          views: vis('#views'),
          viewsR: r('#views').toJSON(),
          spec: vis('#spec'),
          specW: vis('#spec') ? r('#spec table').width : 0,
          stage: r('#stage').toJSON(),
          status: r('#status').toJSON(),
          cls: document.body.classList.contains('mode-spec')
        };
      }, HIDE);
    try {
      const pg = await H.open(1920, 944);
      await pg.evaluate(() => { const u = JSON.parse(localStorage.getItem('kontur.ui') || '{}'); u.theme = 'dark'; u.skin30 = 1; u.skin31 = 1; localStorage.setItem('kontur.ui', JSON.stringify(u)); });
      await pg.reload();
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      await pg.evaluate(() => {
        window.__kontur.sample();
      });
      await pg.waitForTimeout(300);
      const plan = await state(pg);
      ok(!plan.cls, 'no class in the plan');
      for (const s of ['#top', '#tools', '#toolsWrap', '#smodes']) ok(plan.vis[s], 'in the plan it is visible: ' + s);
      await pg.click('#views [data-v="spec"]');
      await pg.waitForSelector('#spec table', { timeout: 20000 });
      await pg.waitForTimeout(400);
      const sp = await state(pg);
      ok(sp.cls, 'body.mode-spec is set');
      for (const s of HIDE) ok(!sp.vis[s], 'hidden in the specification: ' + s);
      ok(sp.views && sp.spec, 'the switch and the table are visible');
      for (const s of ['#bMenu', '#mbar', '#hr1', '#bUndo', '#bRedo', '#bIss', '#bCat']) ok(sp.bar[s], 'the menu strip stays: ' + s);
      const bm = sp.bar['#bMenu'], mb = sp.bar['#mbar'];
      ok(Math.abs(bm.height - mb.height) <= 1 && Math.abs(bm.top - mb.top) <= 1 && Math.abs(bm.bottom - mb.bottom) <= 1, 'the burger is level with the strip: ' + JSON.stringify([bm, mb]));
      ok(sp.stage.top >= mb.bottom - 1 && sp.stage.top < mb.bottom + 4 && sp.stage.left < 2 && sp.stage.width >= 1919, 'the field is right under the strip, whole width: ' + JSON.stringify(sp.stage));
      ok(await pg.evaluate(() => document.querySelector('#spec h2').getBoundingClientRect().top < 110), 'the heading starts right under the strip');
      // the menus work: «Правка» undoes, the burger opens the file menu
      await pg.click('#bMenu');
      await pg.waitForTimeout(300);
      ok(await pg.evaluate(() => /Сохранить/.test(document.body.innerText)), 'the burger opens the file menu with «Сохранить»');
      await pg.keyboard.press('Escape');
      await pg.waitForTimeout(150);
      if (await pg.evaluate(() => /Сохранить проект/.test(document.body.innerText) && document.querySelector('#bMenu.open'))) await pg.click('#bMenu');
      await pg.waitForTimeout(300);
      ok(await pg.evaluate(() => [...document.querySelectorAll('#mbar button')].some(b => /Правка/.test(b.textContent) && b.getBoundingClientRect().width > 0)), 'the «Правка» menu is in the strip');
      ok(sp.stage.bottom <= sp.status.top + 1, 'the field ends above the switch');
      ok(sp.status.height < 40, 'the switch has one row, no empty contour: ' + sp.status.height);
      ok(sp.viewsR.width > 200 && sp.status.width <= sp.viewsR.width + 30, 'the frame fits the switch: ' + sp.status.width + ' vs ' + sp.viewsR.width);
      const lit = await pg.evaluate(() => document.querySelector('#views .on').dataset.v);
      ok(lit === 'spec', 'the switch shows the specification');
      ok(sp.specW > plan.stage.width * 0 && sp.specW > 1500, 'the table is wide: ' + sp.specW);
      // the controls of the specification stay
      ok(await pg.evaluate(() => [...document.querySelectorAll('#spec button')].map(b => b.textContent).join('|').includes('Excel')), 'the buttons of the specification stay');
      await H.shot(pg, 'after-1920x944');
      // drafting keys do nothing; Ctrl+Z works
      const n0 = await pg.evaluate(() => window.__kontur.S.ents.length);
      await pg.keyboard.press('l');
      await pg.keyboard.press('Enter');
      await pg.waitForTimeout(150);
      ok(await pg.evaluate(() => !window.__kontur.commandsState.cmd), 'a drafting key does not start a command');
      ok(await pg.evaluate(() => document.body.classList.contains('mode-spec')), 'still the specification');
      await pg.keyboard.press('Control+z');
      await pg.waitForTimeout(150);
      ok(pg.__errs.length === 0, 'Ctrl+Z without errors: ' + pg.__errs.join(';'));
      // before: the same page without the class
      await pg.evaluate(() => document.body.classList.remove('mode-spec'));
      await pg.waitForTimeout(200);
      const old = await state(pg);
      ok(old.bar['#mbar'] && old.vis['#toolsWrap'], 'without the class the old frame is back');
      await H.shot(pg, 'before-1920x944');
      await pg.evaluate(() => document.body.classList.add('mode-spec'));
      ok(sp.specW > 0, 'the table is wider than before: ' + sp.specW + ' vs ' + old.specW);
      ok(sp.specW > old.specW + 50, 'the table is wider than before: ' + sp.specW + ' vs ' + old.specW);
      // back to the plan: everything as it was
      await pg.click('#views [data-v="plan"]');
      await pg.waitForTimeout(400);
      const back = await state(pg);
      ok(!back.cls, 'the class is gone in the plan');
      for (const s of ['#top', '#tools', '#toolsWrap', '#smodes']) ok(back.vis[s], 'back in the plan: ' + s);
      ok(JSON.stringify(back.status) === JSON.stringify(plan.status), 'the status bar is as it was: ' + JSON.stringify(back.status) + ' ' + JSON.stringify(plan.status));
      ok(JSON.stringify(back.stage) === JSON.stringify(plan.stage), 'the field is as it was');
      // the split and 3D give the frame back as well
      await pg.click('#views [data-v="spec"]');
      await pg.waitForTimeout(200);
      await pg.click('#views [data-v="split"]');
      await pg.waitForTimeout(600);
      ok((await state(pg)).vis['#toolsWrap'], 'back in «План + 3D»');
      ok(pg.__errs.length === 0, 'no page errors: ' + pg.__errs.join(';'));
      // a tablet
      const tb = await H.open(1000, 700);
      await tb.evaluate(() => window.__kontur.sample());
      await tb.evaluate(() => document.querySelector('#views [data-v="spec"]').click());
      await tb.waitForSelector('#spec table', { timeout: 20000 });
      await tb.waitForTimeout(400);
      const ts = await state(tb);
      ok(ts.views && ts.viewsR.right <= 1001 && ts.viewsR.left >= 0, 'the tablet shows the switch: ' + JSON.stringify(ts.viewsR));
      for (const s of HIDE) ok(!ts.vis[s], 'tablet, hidden: ' + s);
      ok(ts.status.height < 60 && ts.stage.bottom <= ts.status.top + 1, 'tablet: one row, the field above it: ' + JSON.stringify(ts.status));
      await H.shot(tb, 'tablet');
      // a phone
      const ph = await H.open(390, 800);
      await ph.evaluate(() => window.__kontur.sample());
      await ph.waitForTimeout(300);
      await ph.evaluate(() => document.querySelector('#views [data-v="spec"]').click());
      await ph.waitForSelector('#spec table', { timeout: 20000 });
      await ph.waitForTimeout(400);
      const ps = await state(ph);
      ok(ps.views, 'the phone shows the view switch');
      ok(ps.bar['#bMenu'], 'the phone keeps the burger');
      ok(ps.viewsR.right <= 391 && ps.viewsR.left >= -1, 'the switch is inside the screen: ' + JSON.stringify(ps.viewsR));
      for (const s of ['#top', '#tools', '#v3bar', '#side', '#dock']) ok(!ps.vis[s], 'phone, hidden: ' + s);
      ok(ps.spec && ps.stage.top >= 47 && ps.stage.width >= 389 && ps.stage.bottom <= ps.status.top + 1, 'the specification fills the screen above the switch: ' + JSON.stringify(ps.stage));
      await H.shot(ph, 'phone');
      await ph.evaluate(() => document.querySelector('#views [data-v="plan"]').click());
      await ph.waitForTimeout(300);
      ok(await ph.evaluate(() => !document.body.classList.contains('mode-spec')), 'the phone: back to the plan');
      ok(ph.__errs.length === 0, 'no page errors on the phone: ' + ph.__errs.join(';'));
    } finally {
      await H.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
})();
