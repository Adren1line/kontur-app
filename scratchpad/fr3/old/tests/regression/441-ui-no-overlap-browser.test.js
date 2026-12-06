// Nothing of the frame lies over another control at any of the seven window sizes (1440×900, 1280×720, 1024×768, 768×1024, 390×844,
// 360×640, 844×390): the visible boxes of buttons, chips, plaques, strips and widgets (cut by every clipping parent) do not cross.
// Also: no horizontal page scroll, the application is not taller than the window (the «Калька» border), a landscape phone keeps
// more than half of the height for the plan field, the menu bar hides what does not fit behind «⋮», the corner widget of the
// rotation stays clear of the right panel on a tablet, the sheet tab «5. Сантехника» is whole at 1280×720.
// Pictures: tests/out/nooverlap-<size>.png.
(async () => {
  try {
    const path = require('path');
    const A = require(path.join(__dirname, '..', '..', 'tests', 'browser', 'ui-audit.js'));
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    try {
      for (const [w, h, touch] of A.SIZES) {
        const tag = `${w}x${h}`;
        const pg = await A.open(w, h, { touch: !!touch });
        const o = await pg.evaluate(A.pageOverlaps);
        const f = await pg.evaluate(A.pageFrame);
        console.log(tag, f.form, 'overlaps', o.length, 'field', Math.round(f.stage.h), '/', h);
        ok(o.length === 0, `${tag}: controls lie over each other: ${o.slice(0, 6).join(' | ')}`);
        ok(f.sw <= f.iw && f.bsw <= f.iw, `${tag}: horizontal page scroll ${f.sw} > ${f.iw}`);
        ok(f.app.b <= h + 0.5 && f.sh <= h, `${tag}: the application is taller than the window ${f.app.b} / ${f.sh} > ${h}`);
        if (w > h && f.form === 'phone') ok(f.stage.h >= h * 0.55, `${tag}: the field is ${Math.round((f.stage.h / h) * 100)} % of the height, under 55 %`);
        // the menu bar: every item is either seen whole or behind «⋮»
        if (f.form !== 'phone') {
          const mb = await pg.evaluate(() => {
            const m = document.getElementById('mbar'),
              more = m.querySelector('.mbmore');
            const items = [...m.querySelectorAll('[data-mi]')];
            const shown = items.filter(b => !b.hidden);
            const last = shown[shown.length - 1];
            const cut = shown.filter(b => b.getBoundingClientRect().right > m.getBoundingClientRect().right + 0.5).length;
            return { n: items.length, shown: shown.length, more: !!more && !more.hidden, cut, lastR: last ? last.getBoundingClientRect().right : 0, barR: m.getBoundingClientRect().right };
          });
          ok(mb.cut === 0, `${tag}: a menu item runs out of the bar ${JSON.stringify(mb)}`);
          ok(mb.shown === mb.n || mb.more, `${tag}: hidden menu items have no «⋮» ${JSON.stringify(mb)}`);
          if (w === 768) ok(mb.more && mb.shown < mb.n, `${tag}: at 768 the menu bar must fold into «⋮» ${JSON.stringify(mb)}`);
        }
        // the sheet tabs of the dock: «5. Сантехника» whole at the desktop sizes
        if (f.form === 'desk') {
          const t5 = await pg.evaluate(() => {
            const tabs = document.getElementById('tabs'),
              b = [...tabs.querySelectorAll('button')].find(x => /^5\./.test(x.textContent.trim()));
            if (!b) return null;
            const r = b.getBoundingClientRect(),
              q = tabs.getBoundingClientRect();
            return { r: r.right, tr: q.right, ok: b.scrollWidth <= b.clientWidth + 1 };
          });
          ok(t5 && t5.r <= t5.tr - 12 && t5.ok, `${tag}: the tab «5. Сантехника» is cut ${JSON.stringify(t5)}`);
        }
        // the right panel open: on a tablet the rotation widget leaves it the room
        if (f.form === 'tablet') {
          await pg.evaluate(() => {
            if (document.getElementById('app').classList.contains('sidehide')) document.getElementById('sideTog').click();
          });
          await pg.waitForTimeout(500);
          const rw = await pg.evaluate(() => {
            const r = document.getElementById('rotw'),
              s = document.getElementById('side');
            if (!r || r.hidden) return null;
            const a = r.getBoundingClientRect(),
              b = s.getBoundingClientRect();
            return { r: a.right, sl: b.left, over: a.right > b.left + 1 && a.bottom > b.top && a.top < b.bottom };
          });
          ok(rw && !rw.over, `${tag}: the rotation widget is under the right panel ${JSON.stringify(rw)}`);
          const o2 = await pg.evaluate(A.pageOverlaps);
          ok(o2.length === 0, `${tag}: with the right panel open: ${o2.slice(0, 6).join(' | ')}`);
        }
        await pg.screenshot({ path: path.join(A.OUT, `nooverlap-${tag}.png`) });
        ok(pg.errs.length === 0, tag + ': page errors ' + pg.errs.slice(0, 3));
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
