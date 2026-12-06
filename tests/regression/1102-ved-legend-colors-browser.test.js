// fs2 in a real browser: the legend column of a ведомость (the same symbols as on the plan) in the window, on the sheet and in the PDF;
// the sheet with the plan and the legend; the LED ведомость; «Группы…» with the wire colours; the plan and the 3D with the coloured groups.
// Pictures tests/out/ved2-*.png.
// @timeout 300
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const fs = require('fs'),
      path = require('path'),
      cp = require('child_process');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1366, 800, { theme: 'mac', scene: 'villa' });
    pg.on('dialog', d => d.accept());
    const OUT = A.OUT;
    const K = (f, a) => pg.evaluate(f, a);
    const shot = n => pg.screenshot({ path: path.join(OUT, n) });
    // ---- lights: the window with the symbols, no height column
    await K(() => window.__kontur.openVed({ src: 'el-lights' }));
    await pg.waitForSelector('#vedWin table.vedtab');
    await pg.waitForTimeout(300);
    const head = await pg.$$eval('#vedWin table.vedtab thead th', t => t.map(x => x.textContent.trim()));
    ok(head.includes('Обозн.') && !head.some(h => /Высот|Z/.test(h)), 'lights: the legend column, no height: ' + head);
    const svgs = await pg.$$eval('#vedWin table.vedtab tbody td svg', t => t.length);
    ok(svgs >= 3, 'symbols drawn in the window: ' + svgs);
    await shot('ved2-lights-window.png');
    // ---- the legend template in the window
    await K(() => window.__kontur.openVed({ src: 'legend-el' }));
    await pg.waitForTimeout(400);
    ok((await pg.$$('#vedWin table.vedtab tbody td svg')).length >= 3, 'legend: symbols');
    await shot('ved2-legend-window.png');
    // ---- the sheet: the plan, the lights table and the legend
    const sh = await K(() => {
      const K = window.__kontur;
      const s = K.addSheet('Свет и обозначения', { fmt: 'A3', orient: 'land' });
      K.addPlanVp(s, {});
      K.goSheet(s.id);
      K.vedToSheet(K.vedAdd('el-lights').id);
      K.vedToSheet(K.vedAdd('legend-el').id);
      return s.id;
    });
    await pg.waitForTimeout(1500);
    const items = await K(() => window.__kontur.shCur().items.map(i => [i.t, Math.round(i.x), Math.round(i.y), Math.round(i.w), Math.round(i.h)]));
    console.log('sheet items', JSON.stringify(items));
    ok(items.filter(i => i[0] === 'spec').length >= 2, 'both tables on the sheet');
    await shot('ved2-sheet-screen.png');
    // the context menu of the table: the continuation commands
    const cm = await K(() => {
      const K = window.__kontur;
      const it = K.shCur().items.find(i => i.t === 'spec' && i.src && i.src.vid);
      const c = K.w2s({ x: it.x + it.w / 2, y: it.y + it.h / 2 });
      const cv = document.querySelector('#cv') || document.querySelector('canvas');
      const r = cv.getBoundingClientRect();
      cv.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + c.x, clientY: r.top + c.y }));
      return [...document.querySelectorAll('.vt-ctx button')].map(b => b.textContent);
    });
    ok(cm.length === 7 && cm.some(t => /Копировать/.test(t)) && cm.some(t => /колонкой/.test(t)) && cm.some(t => /новом листе/.test(t)), 'context menu: ' + cm);
    await K(() => document.querySelectorAll('.vt-ctx').forEach(m => m.remove()));
    const png = await K(() => window.__kontur.sheetCanvas(window.__kontur.shCur(), 3).toDataURL('image/png'));
    fs.writeFileSync(path.join(OUT, 'ved2-sheet-print.png'), Buffer.from(png.split(',')[1], 'base64'));
    // the PDF
    const html = await K(() => window.__kontur.setHTML(2));
    const pageNo = await K(() => window.__kontur.proj().sheets.findIndex(s => s.id === window.__kontur.shCur().id) + 1);
    if (html) {
      const p2 = await pg.context().newPage();
      await p2.setContent(html);
      const pdf = path.join(OUT, 'ved2.pdf');
      await p2.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true });
      await p2.close();
      try {
        const n = cp.execFileSync('pdfinfo', [pdf], { encoding: 'utf8' }).match(/Pages:\s+(\d+)/);
        cp.execFileSync('pdftoppm', ['-png', '-r', '80', '-f', String(pageNo), '-l', String(pageNo), '-singlefile', pdf, path.join(OUT, 'ved2-pdf')]);
        console.log('pdf pages', n && n[1]);
      } catch (e) {
        console.log('pdftoppm: ' + e.message);
      }
      fs.unlinkSync(pdf);
    }
    // ---- the LED ведомость
    await K(() => {
      const K = window.__kontur;
      const r0 = K.S.ents.find(e => e.type === 'floorz');
      const cx = r0.pts.reduce((q, p) => q + p.x / r0.pts.length, 0),
        cy = r0.pts.reduce((q, p) => q + p.y / r0.pts.length, 0);
      K.S.ents.push({ id: 90001, type: 'ledline', segs: [[[cx - 1000, cy, 2200], [cx + 1500, cy, 2200]]], wpm: 9.6, volt: 24, prof: 'surf', ct: 3000, psu: 'local', ctl: 'sw', layer: 'Освещение' });
      K.changed();
    });
    await K(() => window.__kontur.openVed({ src: 'el-led' }));
    await pg.waitForSelector('#vedWin table.vedtab');
    await pg.waitForTimeout(400);
    await shot('ved2-led-window.png');
    // ---- «Группы…»: colours
    await K(() => window.__kontur.openMEP('el'));
    await pg.waitForSelector('#mepdlg [data-wc]');
    const sels = await pg.$$('#mepdlg tr[data-g] [data-wc]');
    ok(sels.length >= 3, 'groups with the wire colour field: ' + sels.length);
    const pal = ['#d32f2f', '#2e9d4a', '#f57c00'];
    for (let i = 0; i < 3; i++) {
      await K(a => {
        const el = document.querySelectorAll('#mepdlg tr[data-g] [data-wc]')[a[0]];
        el.value = a[1];
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, [i, pal[i]]);
      await pg.waitForTimeout(300);
    }
    await pg.waitForTimeout(300);
    const cb = await K(() => window.__kontur.S.elec.colorBy);
    ok(cb === 'assigned', 'colour mode follows: ' + cb);
    await shot('ved2-groups-window.png');
    const gs = await K(() => window.__kontur.S.elec.groups.filter(g => g.wc).map(g => g.n + ':' + g.wc).join());
    ok(gs.split(',').length >= 3, 'group colours stored: ' + gs);
        // ---- the plan with the coloured groups
    await K(() => {
      document.querySelectorAll('[data-win="close"]').forEach(c => c.offsetParent && c.click());
      const K = window.__kontur;
      K.setWS('elec');
      K.setView('plan');
      K.zoomExtents();
    });
    await pg.waitForTimeout(1200);
    await shot('ved2-plan-groups.png');
    // ---- 3D
    await K(() => window.__kontur.setView('3d'));
    await pg.waitForTimeout(2000);
    for (let i = 0; i < 2; i++) {
      await pg.click('text=/^Стены: /');
      await pg.waitForTimeout(300);
    }
    await pg.click('text=Потолок').catch(() => {});
    await pg.waitForTimeout(400);
    await pg.click('text=Крыша');
    await pg.keyboard.press('Escape');
    await pg.mouse.click(700, 330);
    await pg.waitForTimeout(2000);
    await shot('ved2-3d-groups.png');
    ok(!pg.errs.length, 'no page errors: ' + pg.errs.join(' | '));
    await A.stop();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    try {
      await A.stop();
    } catch (e) {}
  }
})();
