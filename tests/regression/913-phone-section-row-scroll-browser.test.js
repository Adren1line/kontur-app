// A phone (360, 400, 430 px): the row of the section tools (the plaque of the section stays pinned at the left, the tools go on
// to the right) scrolls sideways with a finger in EVERY section: the row is wider than its box, scrolls natively (overflow-x auto,
// touch-action pan-x), nothing cancels the touch gesture (touchstart/touchmove keep defaultPrevented false), a real swipe moves
// it, the edge shadow marks where there is more, and after scrollLeft = max the last tool lies inside the screen and is not
// covered. Pictures: tests/out/ub1-row-<width>-<section>-end.png.
// @timeout 300
(async () => {
  try {
    const path = require('path');
    const A = require(path.join(__dirname, '..', '..', 'tests', 'browser', 'ui-audit.js'));
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    try {
      for (const [w, h] of [[360, 740], [400, 800], [430, 900]]) {
        const pg = await A.open(w, h, { touch: true, fullDock: true });
        const cdp = await pg.context().newCDPSession(pg);
        for (const ws of ['draft', 'arch', 'gkl', 'int', 'elec', 'plumb', 'hvac', 'views', 'proj']) {
          const tag = `${w} ${ws}`;
          await pg.evaluate(id => window.__kontur.setWS(id), ws);
          await pg.waitForTimeout(250);
          await pg.evaluate(() => { document.getElementById('tools').scrollLeft = 0; });
          await pg.waitForTimeout(200);
          const r = await pg.evaluate(() => {
            const t = document.getElementById('tools');
            const cs = getComputedStyle(t);
            const pq = document.getElementById('wsBtn');
            const plaque = pq.getBoundingClientRect();
            const row = t.getBoundingClientRect();
            const one = { nowrap: getComputedStyle(pq).whiteSpace === 'nowrap', cut: pq.scrollWidth > pq.clientWidth + 1, h: plaque.height, right: plaque.right, rowLeft: row.left };
            // a touch that nobody cancels
            const tool = t.querySelector('.tool');
            let canceled = false;
            for (const type of ['touchstart', 'touchmove', 'touchend']) {
              const ev = new Event(type, { bubbles: true, cancelable: true });
              ev.touches = []; ev.changedTouches = [];
              tool.dispatchEvent(ev);
              if (ev.defaultPrevented) canceled = true;
            }
            return { one, over: t.scrollWidth > t.clientWidth + 1, ox: cs.overflowX, ta: cs.touchAction, can: document.getElementById('toolsHs').classList.contains('can-r'), canceled, plaque: [plaque.left, plaque.right], vw: innerWidth, sw: t.scrollWidth, cw: t.clientWidth };
          });
          ok(/(auto|scroll)/.test(r.ox) && /pan-x/.test(r.ta), `${tag}: the row does not scroll ${JSON.stringify(r)}`);
          if (r.over) ok(r.can, `${tag}: no «more» shadow at the start of the row`);
          else console.log(tag, 'the row fits', r.sw, r.cw);
          ok(r.one.nowrap && !r.one.cut, `${tag}: the section name does not stand in one line ${JSON.stringify(r.one)}`);
          ok(r.one.rowLeft >= r.one.right - 0.5, `${tag}: the row starts under the plaque ${JSON.stringify(r.one)}`);
          ok(!r.canceled, `${tag}: a touch event of the row is cancelled`);
          ok(r.plaque[0] >= 0 && r.plaque[1] < 130, `${tag}: the section plaque is not pinned at the left ${JSON.stringify(r.plaque)}`);
          // a real swipe (CDP touch): the row moves (a row that fits has nothing to move)
          if (r.over) {
          const box = await pg.evaluate(() => { const b = document.getElementById('tools').getBoundingClientRect(); return { x: b.right - 40, y: b.top + b.height / 2 }; });
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] });
          for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x - i * 20, y: box.y }] });
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await pg.waitForTimeout(500);
          const [moved, mx] = await pg.evaluate(() => { const t = document.getElementById('tools'); return [t.scrollLeft, t.scrollWidth - t.clientWidth]; });
          ok(moved > 20 || moved >= mx - 1, `${tag}: a swipe did not move the row (${moved})`);
          }
          // the end of the row
          const e = await pg.evaluate(() => {
            const t = document.getElementById('tools');
            t.scrollLeft = 99999;
            const all = [...t.querySelectorAll('.tool')].filter(x => x.getBoundingClientRect().width > 0);
            const last = all[all.length - 1];
            const b = last.getBoundingClientRect();
            const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            const rowL = t.getBoundingClientRect().left;
            const left = all.filter(x => { const b = x.getBoundingClientRect(); return b.right > 0 && b.left < rowL - 1 && b.right > 0 && document.elementFromPoint(Math.max(b.left, 1) + 1, b.top + b.height / 2) === x; }).length;
            return { left, n: all.length, inside: b.left >= 0 && b.right <= innerWidth + 0.5, hit: !!top && (top === last || last.contains(top)), can: document.getElementById('toolsHs').classList.contains('can-l'), r: b.right };
          });
          ok(e.n > 0 && e.inside && e.hit, `${tag}: the last tool is not reachable ${JSON.stringify(e)}`);
          ok(e.left === 0, `${tag}: a tool shows left of the row (under or beside the plaque) ${JSON.stringify(e)}`);
          await pg.waitForTimeout(150);
          if (r.over) ok(await pg.evaluate(() => document.getElementById('toolsHs').classList.contains('can-l')), `${tag}: no «more» shadow at the left after scrolling`);
          if (ws === 'draft' || ws === 'plumb') await pg.screenshot({ path: path.join(A.OUT, `ub1-row-${w}-${ws}-end.png`) });
        }
        // the arrow of the tool row of the collapsed dock: at the end of the row, in the middle of its height, over no tool
        await pg.evaluate(() => { if (!document.getElementById('dock').classList.contains('collapsed')) document.getElementById('dockTog').click(); });
        await pg.waitForTimeout(400);
        const ar = await pg.evaluate(() => {
          const sc = document.getElementById('sceneTools');
          sc.scrollLeft = 0;
          return new Promise(res => setTimeout(() => {
            const a = document.querySelector('#toolsWrap > .hs-a.r');
            const sb = sc.getBoundingClientRect(), ab = a.getBoundingClientRect();
            const hit = [...sc.querySelectorAll('.tool')].some(x => { const b = x.getBoundingClientRect(); return b.left < sb.right && b.right > sb.left && b.left < ab.right && b.right > ab.left && b.top < ab.bottom && b.bottom > ab.top; });
            res({ shown: ab.width > 0, dy: Math.abs(ab.top + ab.height / 2 - (sb.top + sb.height / 2)), afterRow: ab.left >= sb.right - 1, hit });
          }, 300));
        });
        ok(ar.shown && ar.dy <= 4 && ar.afterRow && !ar.hit, `${w}: the arrow of the tool row is misplaced ${JSON.stringify(ar)}`);
        await pg.screenshot({ path: path.join(A.OUT, `ub1-row-${w}-dock-arrow.png`) });
        ok(pg.errs.length === 0, 'page errors ' + pg.errs.join(' | '));
        await pg.context().close();
      }
    } finally {
      await A.stop();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
