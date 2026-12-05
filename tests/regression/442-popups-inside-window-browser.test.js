// Every drop-down and menu of the frame opens INSIDE the window at the seven sizes: the burger menu and the menu-bar items, the
// «⋮» of the menu bar, the checks list, the layers list and the list of layers, the lists of the chips (catalogue, stage, modes),
// the modes list, the bottom-panel lists (⋮ and the sheet list) and the section menu. A list that is taller than the free room
// scrolls inside itself (overflow-y auto, max-height), a list that is wider shrinks (max-width). Esc closes every one of them.
// Pictures: tests/out/popups-<size>.png (the last list opened).
(async () => {
  try {
    const path = require('path');
    const A = require(path.join(__dirname, '..', '..', 'tests', 'browser', 'ui-audit.js'));
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const OPEN = {
      burger: '#bMenu',
      'menu-1': '#mbar>button[data-mi="1"]',
      'menu-3': '#mbar>button[data-mi="3"]',
      'menu-4': '#mbar>button[data-mi="4"]',
      'menu-5': '#mbar>button[data-mi="5"]',
      'menu-6': '#mbar>button[data-mi="6"]',
      'menu-7': '#mbar>button[data-mi="7"]',
      'menu-more': '#mbar .mbmore',
      checks: '#bIss',
      layers: '#lcMore',
      'layer-name': '#lcName',
      'catalogue-more': '#bCatMore',
      'stage-more': '#stgMore',
      'modes-more': '#modesMore',
      modes: '#bModes',
      'dock-more': '#dockMore',
      'dock-list': '#dockCur',
      section: '#wsPlaque .wsbtn'
    };
    const POPS = 'html.mopen #mbar,#popmenu,#issPop,#layersPop,#mbmenu,#wsmenu,.hgrp-pop,#ctxmenu,#snapmenu';
    await A.start();
    try {
      let n = 0;
      for (const [w, h, touch] of A.SIZES) {
        const tag = `${w}x${h}`;
        const pg = await A.open(w, h, { touch: !!touch });
        for (const [k, sel] of Object.entries(OPEN)) {
          const vis = await pg.evaluate(s => {
            const e = document.querySelector(s);
            if (!e || e.hidden) return false;
            const r = e.getBoundingClientRect();
            return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden';
          }, sel);
          if (!vis) continue;
          await pg.click(sel, { force: true, timeout: 3000 }).catch(() => {});
          await pg.waitForTimeout(250);
          const lists = await pg.evaluate(s => {
            return [...document.querySelectorAll(s)]
              .filter(e => !e.hidden && e.getBoundingClientRect().width > 1 && getComputedStyle(e).display !== 'none')
              .map(e => {
                const r = e.getBoundingClientRect(),
                  c = getComputedStyle(e);
                return { id: e.id || e.className, l: r.left, t: r.top, r: r.right, b: r.bottom, sh: e.scrollHeight, ch: e.clientHeight, oy: c.overflowY, iw: innerWidth, ih: innerHeight };
              });
          }, POPS);
          ok(lists.length > 0, `${tag} ${k}: nothing opened`);
          for (const x of lists) {
            n++;
            ok(x.l >= -0.5 && x.t >= -0.5 && x.r <= x.iw + 0.5 && x.b <= x.ih + 0.5, `${tag} ${k}: «${x.id}» leaves the window ${JSON.stringify(x)}`);
            ok(!(x.sh > x.ch + 1) || /auto|scroll/.test(x.oy), `${tag} ${k}: «${x.id}» is cut and does not scroll ${JSON.stringify(x)}`);
          }
          if (k === 'dock-more') await pg.screenshot({ path: path.join(A.OUT, `popups-${tag}.png`) });
          await pg.keyboard.press('Escape');
          // the menu of the burger and the phone drawer shrink as a circle for 340 ms (ue1), the lists hide at once
          await pg.waitForTimeout(450);
          const left = await pg.evaluate(s => [...document.querySelectorAll(s)].filter(e => !e.hidden && e.getBoundingClientRect().width > 1 && getComputedStyle(e).display !== 'none').map(e => e.id || e.className), POPS);
          if (left.length) {
            // the phone drawer is closed by its own toggle, the lists by Esc
            ok(w < 768 && k === 'burger', `${tag} ${k}: Esc does not close ${left}`);
            await pg.evaluate(() => document.documentElement.classList.remove('mopen'));
          }
          await pg.mouse.click(2, Math.round(h / 2));
          await pg.waitForTimeout(100);
          await pg.evaluate(() => document.querySelectorAll('.pop,.hgrp-pop').forEach(x => (x.hidden = true)));
        }
        ok(pg.errs.length === 0, tag + ': page errors ' + pg.errs.slice(0, 3));
        await pg.context().close();
      }
      console.log('lists checked', n);
      ok(n > 60, 'too few lists opened: ' + n);
    } finally {
      await A.stop();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
