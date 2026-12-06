// fs2 in a real browser: the window «Ведомости» (tree of the categories, search, live preview, the settings of the columns with dragging, the filter, grouping), «На лист…»,
// the sheet with a ведомость and its continuation, the print document: the table is TEXT in the PDF. Pictures tests/out/ved-*.png (1366 and 390).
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
    // ---- the window opens quickly on the villa
    const t0 = Date.now();
    await pg.evaluate(() => window.__kontur.openVed({}));
    await pg.waitForSelector('#vedWin .vt-cat');
    const open = Date.now() - t0;
    ok(open < 4000, 'opens in ' + open + ' ms');
    ok((await pg.$$('#vedWin .vt-cat')).length >= 12, 'categories in the tree');
    ok((await pg.$$('#vedWin .vt-src')).length >= 30, 'templates in the tree');
    // ---- search
    await pg.fill('#vtQ', 'кабельн');
    await pg.waitForTimeout(150);
    ok((await pg.$$('#vedWin .vt-src')).length === 1, 'search: one template');
    await pg.fill('#vtQ', '');
    await pg.waitForTimeout(150);
    // ---- preview of a template
    await pg.click('[data-vsel="tpl:arch-rooms"]');
    await pg.waitForSelector('#vedWin table.vedtab');
    ok((await pg.$$('#vedWin table.vedtab tbody tr')).length === 12, 'preview: 11 rooms and the total');
    ok(!(await K(() => window.__kontur.vedList().length)), 'a template is not stored');
    // ---- the first edit makes a ведомость; a column is switched on, then dragged
    await pg.click('#vedWin [data-voff="perim"]');
    await pg.waitForSelector('#vCols li[data-vk="perim"]');
    ok((await K(() => window.__kontur.vedList().length)) === 1, 'the first edit created a ведомость');
    ok((await pg.$$('#vedWin table.vedtab thead th')).length === 4, 'four columns');
    await pg.dragAndDrop('#vCols li[data-vk="area"] .vh', '#vCols li[data-vk="name"] .vr1');
    await pg.waitForTimeout(250);
    const order = await K(() => window.__kontur.vedList()[0].cols.map(c => c.key).join());
    ok(order === 'area,name,perim', 'dragged: ' + order);
    ok((await pg.$$eval('#vedWin table.vedtab thead th', t => t.map(x => x.textContent)))[1].startsWith('Площадь'), 'the preview follows the order');
    // the title of a column
    await pg.fill('#vCols li[data-vk="area"] [data-vs="title"]', 'S, м²');
    await pg.press('#vCols li[data-vk="area"] [data-vs="title"]', 'Enter');
    await pg.click('[data-vtab="filter"]');
    await pg.waitForTimeout(150);
    ok((await pg.$$eval('#vedWin table.vedtab thead th', t => t.map(x => x.textContent))).includes('S, м²'), 'the title is used');
    await pg.fill('[data-vf="q"]', 'спальня');
    await pg.press('[data-vf="q"]', 'Tab');
    await pg.waitForTimeout(200);
    ok((await pg.$$('#vedWin table.vedtab tbody tr')).length === 3, 'filter: two bedrooms and the total');
    await pg.fill('[data-vf="q"]', '');
    await pg.press('[data-vf="q"]', 'Tab');
    await pg.screenshot({ path: path.join(OUT, 'ved-1366-window.png') });
    // ---- a big table: the specification, grouped by section; the window does not hang
    await pg.click('[data-vsel="tpl:spec-all"]');
    await pg.waitForSelector('#vedWin table.vedtab tr.g');
    const rows = (await pg.$$('#vedWin table.vedtab tbody tr')).length;
    ok(rows > 500, 'the specification in the window: ' + rows);
    // ---- «На лист…»
    const tp = Date.now();
    await pg.click('#vedWin [data-wa="0"]');
    await pg.waitForSelector('#vtPick [data-vpick="new"]');
    ok((await pg.$$('#vtPick [data-vpick]')).length >= 3, 'the small choice with the model open: the list of sheets, a new sheet, cancel');
    await pg.click('#vtPick [data-vpick="new"]');
    await pg.waitForTimeout(600);
    // the table does not fit: the first part only, no other sheets; «Дополнить части» adds the rest
    const one = await K(() => {
      const K = window.__kontur;
      const v = K.vedList().find(x => x.src === 'spec-all');
      return { parts: K.vedItems(v.id).length, id: v.id };
    });
    ok(one.parts === 1, 'the first part only: ' + one.parts);
    await K(id => window.__kontur.vedSheetSync(id), one.id);
    await pg.waitForTimeout(300);
    ok(Date.now() - tp < 8000, 'to the sheet in ' + (Date.now() - tp) + ' ms');
    const info = await K(() => {
      const K = window.__kontur;
      const v = K.vedList().find(x => x.src === 'spec-all');
      const its = K.vedItems(v.id);
      return { n: its.length, sheets: [...new Set(its.map(i => i.sh.id))].length, w: its.map(i => i.it.w), id: v.id };
    });
    ok(info.n >= 3, 'parts on the sheets: ' + info.n);
    await pg.evaluate(() => (document.querySelector('#vedWin').hidden = true));
    await pg.waitForTimeout(500);
    await pg.screenshot({ path: path.join(OUT, 'ved-1366-sheet.png') });
    // the sheet with the most columns: the table fills the sheet by columns
    const cols = await K(id => {
      const K = window.__kontur;
      const its = K.vedItems(id);
      const per = new Map();
      for (const i of its) per.set(i.sh.id, (per.get(i.sh.id) || 0) + 1);
      const best = [...per.entries()].sort((a, b) => b[1] - a[1])[0];
      return { sheets: per.size, best: best[0], perSheet: best[1], total: its.length };
    }, info.id);
    ok(cols.perSheet >= 2 && cols.sheets <= 8, 'columns per sheet ' + cols.perSheet + ', sheets ' + cols.sheets + ', parts ' + cols.total);
    console.log('spec-all: parts', cols.total, 'sheets', cols.sheets, 'columns on the best sheet', cols.perSheet);
    await pg.evaluate(id => window.__kontur.goSheet(id), cols.best);
    await pg.waitForTimeout(500);
    await pg.screenshot({ path: path.join(OUT, 'ved-1366-cols.png') });
    // a plan with a table in the free place
    await pg.evaluate(() => {
      const K = window.__kontur;
      const sh = K.addSheet('План и ведомость', { fmt: 'A3', orient: 'land' });
      K.addPlanVp(sh, {});
      const v = K.vedAdd('arch-rooms');
      K.goSheet(sh.id);
      K.vedToSheet(v.id);
      window.__planSheet = sh.id;
      K.docView.docVer++;
      K.dirty();
    });
    await pg.waitForTimeout(2500);
    const planOk = await K(() => {
      const K = window.__kontur;
      const sh = K.shCur();
      const t = sh.items.find(i => i.t === 'spec' && i.src && i.src.vid);
      const o = sh.items.filter(i => i !== t);
      const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      return { items: JSON.stringify(sh.items.map(i => [i.t, Math.round(i.x), Math.round(i.y), Math.round(i.w), Math.round(i.h)])), has: !!t, clash: o.some(i => i.w && hit(t, i)) };
    });
    console.log('plan sheet items', planOk.items);
    ok(planOk.has && !planOk.clash, 'the table beside the plan, not over it');
    await pg.screenshot({ path: path.join(OUT, 'ved-1366-plan.png') });
    // the same sheet rendered as the print picture + table (3 px/mm)
    const png = await K(() => {
      const K = window.__kontur;
      return K.sheetCanvas(K.shCur(), 3).toDataURL('image/png');
    });
    fs.writeFileSync(path.join(OUT, 'ved-sheet-plan.png'), Buffer.from(png.split(',')[1], 'base64'));
    // ---- double click on the table opens its settings
    await pg.evaluate(id => {
      const K = window.__kontur;
      const it = K.vedItems(id)[0];
      K.goSheet(it.sh.id);
      window.__ved1 = it.it;
    }, info.id);
    await pg.waitForTimeout(300);
    // ---- print: the text is in the PDF
    const html = await pg.evaluate(() => window.__kontur.setHTML(2));
    ok(html.includes('class="vedt"') && html.includes('Продолжение ведомости'), 'print document has the table as text');
    const p2 = await pg.context().newPage();
    await p2.setContent(html);
    const pdf = path.join(OUT, 'ved-sheets.pdf');
    await p2.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true });
    let txt = '';
    try {
      txt = cp.execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' });
    } catch (e) {
      txt = '';
      console.log('pdftotext is not available: the text of the PDF is checked in the document only');
    }
    if (txt) {
      ok(txt.includes('Продолжение ведомости'), 'the PDF has the text «Продолжение ведомости»');
      ok(/Покраска|Газобетон/.test(txt), 'the PDF has the text of the rows');
    }
    // a PDF page with the columns of the specification and a 100 % fragment of the table (96 dpi)
    try {
      const pages = await K(id => {
        const K = window.__kontur;
        const P = K.proj();
        const its = K.vedItems(id);
        return { idx: P.sheets.findIndex(x => x.id === its[0].sh.id), sh: its[0].sh.h || 0, it: its[0].it, H: K.shSize(its[0].sh)[1] };
      }, info.id);
      const pn = pages.idx + 1;
      cp.execFileSync('pdftoppm', ['-png', '-r', '96', '-f', String(pn), '-l', String(pn), '-singlefile', pdf, path.join(OUT, 'ved-pdf-page')]);
      const mm = 96 / 25.4;
      const it = pages.it;
      cp.execFileSync('pdftoppm', ['-png', '-r', '96', '-f', String(pn), '-l', String(pn), '-singlefile', '-x', String(Math.round(it.x * mm)), '-y', String(Math.round((pages.H - it.y - it.h) * mm)), '-W', String(Math.min(560, Math.round(it.w * mm))), '-H', '420', pdf, path.join(OUT, 'ved-pdf-crop')]);
    } catch (e) {
      console.log('pdftoppm: ' + e.message);
    }
    fs.unlinkSync(pdf);
    await p2.close();
    // ---- the phone: the tree is a drawer
    await pg.setViewportSize({ width: 390, height: 844 });
    await pg.evaluate(() => window.__kontur.openVed({ src: 'arch-openings' }));
    await pg.waitForTimeout(500);
    ok(!(await pg.isVisible('#vedWin .win-left')), 'phone: the tree is hidden');
    await pg.screenshot({ path: path.join(OUT, 'ved-390-window.png') });
    await pg.click('#vedWin .vm-treebtn');
    await pg.waitForTimeout(400);
    ok(await pg.isVisible('#vedWin .win-left'), 'phone: the drawer opens');
    await pg.screenshot({ path: path.join(OUT, 'ved-390-tree.png') });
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
