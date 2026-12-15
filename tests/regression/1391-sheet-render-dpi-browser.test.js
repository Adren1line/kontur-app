// rnd4 in a real browser: the render of a 3D view on an A3 sheet at 150 / 200 / 300 dpi gives the picture of the size of the frame by the dpi (the long side of a frame of
// 280 mm: 1654 / 2205 / 3307 px), the item remembers its dpi, the progress window of the program (uikit/progress.js) is open while the tiles are painted and
// «Отмена» stops the render, the panel has the choice of dpi. Pictures tests/out/rnd4-*.png.
// @timeout 420
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1440, 900, { theme: 'mac', scene: 'villa' });
    pg.on('dialog', d => d.accept());
    const K = (f, a) => pg.evaluate(f, a);
    await pg.waitForTimeout(800);
    await K(() => {
      const k = window.__kontur;
      const sh = k.addSheet('Рендер dpi', { fmt: 'A3', orient: 'land' });
      k.proj().sheets = k.proj().sheets.filter(x => x.id === sh.id);
      k.setWS('proj');
      k.goSheet(sh.id);
    });
    await pg.waitForTimeout(500);
    const r = await K(async () => {
      const k = window.__kontur;
      const out = {};
      k.picDpiPref.v = 150;
      const it = await k.pic3dAdd('v:iso');
      if (!it) return null;
      it.free = true;
      it.w = 280;
      it.h = 190;
      const size = () => {
        const d = k.picGet(it.src.ref);
        return [d.w, d.h];
      };
      out.add150 = { dpi: it.dpi, ...Object.fromEntries([['wh', size()]]) };
      for (const dpi of [200, 300, 150]) {
        it.dpi = dpi;
        // the progress window is open while the render goes (a small tile makes many steps)
        const keep = k.PIC_RENDER.desk.tile;
        k.PIC_RENDER.desk.tile = 512;
        let seen = 0,
          label = '';
        const t = setInterval(() => {
          if (k.progressState.jobs.length) {
            seen++;
            label = k.progressState.jobs[k.progressState.jobs.length - 1].name;
          }
        }, 5);
        const ok2 = await k.pic3dUpdate(it);
        clearInterval(t);
        k.PIC_RENDER.desk.tile = keep;
        out[dpi] = { ok: ok2, wh: size(), dpi: it.dpi, seen, label, open: k.progressState.jobs.length };
      }
      // the cancel: the first tile is painted, the button stops the render
      const keep = k.PIC_RENDER.desk.tile;
      k.PIC_RENDER.desk.tile = 256;
      it.dpi = 300;
      const before = it.src.ref;
      const t2 = setInterval(() => {
        const j = k.progressState.jobs[k.progressState.jobs.length - 1];
        if (j && j.cancel) j.cancel();
      }, 5);
      const res = await k.pic3dUpdate(it);
      clearInterval(t2);
      k.PIC_RENDER.desk.tile = keep;
      out.cancel = { res, same: it.src.ref === before, open: k.progressState.jobs.length };
      return out;
    });
    ok(r, 'the render is made');
    ok(r.add150.dpi === 150 && r.add150.wh[0] > 1000, 'the new render at the preferred 150 dpi: ' + JSON.stringify(r.add150));
    for (const [dpi, w] of [[200, 2205], [300, 3307], [150, 1654]]) {
      const x = r[dpi];
      ok(x.ok && Math.abs(Math.max(...x.wh) - w) <= 1 && x.dpi === dpi, `${dpi} dpi: ${JSON.stringify(x)}`);
      ok(x.seen > 0 && x.label === 'Рендер 3D' && x.open === 0, 'the progress window while it works and gone after: ' + JSON.stringify(x));
    }
    ok(r.cancel.res === false && r.cancel.same && r.cancel.open === 0, 'cancel stops the render and keeps the picture: ' + JSON.stringify(r.cancel));
    // the panel of the item: the choice of dpi
    await K(() => {
      const k = window.__kontur;
      const it = k.shCur().items.find(i => i.t === 'pic');
      it.x = 70;
      it.y = 50;
      it.w = 280;
      it.h = 190;
      k.changed();
    });
    await pg.waitForTimeout(600);
    const c0 = await K(() => {
      const b = document.querySelector('#cv').getBoundingClientRect();
      const s = window.__kontur.w2s({ x: 210, y: 145 });
      return { x: b.left + s.x, y: b.top + s.y };
    });
    await pg.mouse.click(c0.x, c0.y);
    await pg.waitForTimeout(600);
    const html = await K(() => document.body.innerHTML);
    ok(/data-pic="dpi:150"/.test(html) && /data-pic="dpi:200"/.test(html) && /data-pic="dpi:300"/.test(html), 'the panel has the choice of dpi');
    await pg.screenshot({ path: path.join(A.OUT, 'rnd4-1-panel.png') });
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR ' + e.message);
  } finally {
    await A.stop();
  }
})();
