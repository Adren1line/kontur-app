// Specification with prices in a real browser (playwright): the table without prices (the price and sum cells are empty), the window of the price files, a loaded .csv
// (prices, totals by section and in total, source of the price), the miniatures of the catalogue items, folding of a section, the downloads (.xlsx, .csv, the template),
// the price list kept after a reload, the snapshot of the prices in the project. No page errors. Pictures tests/out/sp1-noprice.png, sp1-prices-window.png, sp1-priced.png, sp1-folded.png, sp1-thumbs.png. @timeout 600
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http'),
      zlib = require('zlib');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        r.statusCode = 404;
        return r.end();
      }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    const open = async () => {
      const pg = await ctx.newPage();
      pg.__errs = [];
      // the name of the file the page asks for (headless Chromium reports «download» for names with Cyrillic letters)
      await pg.addInitScript(() => {
        const o = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () {
          (window.__dl = window.__dl || []).push(this.download);
          return o.apply(this, arguments);
        };
      });
      pg.on('pageerror', e => pg.__errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    const shot = (pg, name, sel) => pg.locator(sel || '#spec').screenshot({ path: path.join(OUT, 'sp1-' + name + '.png'), timeout: 120000 });
    const download = async (pg, sel, name) => {
      const [d] = await Promise.all([pg.waitForEvent('download', { timeout: 60000 }), pg.click(sel)]);
      const f = path.join(OUT, 'sp1-dl-' + name);
      await d.saveAs(f);
      return { name: await pg.evaluate(() => window.__dl[window.__dl.length - 1]), buf: fs.readFileSync(f) };
    };
    try {
      let pg = await open();
      await pg.evaluate(() => {
        window.__kontur.sample('flat');
        window.__kontur.changed();
      });
      await pg.click('#views button[data-v="spec"]');
      await pg.waitForSelector('#spec table.sp tbody tr[data-ri]', { timeout: 60000 });
      // ---- no prices
      const st0 = await pg.evaluate(() => {
        const rows = [...document.querySelectorAll('#spec table.sp tbody tr[data-ri]')];
        const tds = rows.map(r => [...r.children]);
        return {
          n: rows.length,
          cols: [...document.querySelectorAll('#spec table.sp')[0].querySelectorAll('th')].map(t => t.textContent.trim()),
          priced: tds.filter(t => t[5].textContent.trim() !== '').length,
          sumsFilled: tds.filter(t => t[6].textContent.trim() !== '').length,
          zero: tds.filter(t => /^0(\s|$)/.test(t[5].textContent.trim()) || /^0(\s|$)/.test(t[6].textContent.trim())).length,
          sections: document.querySelectorAll('#spec .spsec').length,
          sum: (document.querySelector('#spec .spsum') || {}).textContent
        };
      });
      ok(st0.n > 50, 'rows: ' + st0.n);
      ok(st0.cols.join('|') === '|Наименование|Артикул|Кол-во|Ед.|Цена|Сумма', 'columns: ' + st0.cols.join('|'));
      ok(st0.zero === 0, 'no zero prices');
      ok(st0.priced === st0.sumsFilled, 'price and sum together');
      ok(/Цены не заданы|без цены/.test(st0.sum || ''), 'the bar tells about prices: ' + st0.sum);
      await shot(pg, 'noprice');
      // ---- miniatures of the catalogue items
      await pg.locator('#spec .spimg').first().scrollIntoViewIfNeeded();
      await pg.waitForTimeout(4000);
      const th0 = await pg.evaluate(() => ({
        slots: document.querySelectorAll('#spec .spimg').length,
        imgs: document.querySelectorAll('#spec .spimg img').length,
        cells: document.querySelectorAll('#spec td.spth').length
      }));
      console.log('miniatures', JSON.stringify(th0));
      await shot(pg, 'thumbs');
      ok(th0.cells > th0.slots, 'rows without a model have an empty miniature cell');
      ok(th0.imgs >= 1, 'the miniature of a catalogue item is drawn: ' + JSON.stringify(th0));
      // ---- the price file (a .csv made of the names of the table: three positions, one the program does not know, one with another currency)
      const names = await pg.evaluate(() => [...document.querySelectorAll('#spec table.sp tbody tr[data-ri]')].map(r => r.children[1].textContent));
      const pick = [names[1], names[5], names[9], names[14]];
      const csv = '﻿Артикул;Название;Ед.;Цена;Валюта;Поставщик;Дата\r\n' + pick.map((n, i) => `;${n};шт;${(i + 1) * 12345},5;${i === 3 ? 'USD' : 'KZT'};Тест;2026-12-05`).join('\r\n') + '\r\nXXX-1;Нет такой позиции;шт;100;KZT;Тест;\r\n';
      await pg.setInputFiles('#spPriceIn', { name: 'prices.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });
      await pg.waitForSelector('#spPrices:not([hidden]) table.spprices', { timeout: 30000 });
      const win = await pg.evaluate(() => document.querySelector('#spPrices').textContent);
      ok(/prices\.csv/.test(win) && /Нет такой позиции/.test(win), 'the window lists the file and the unmatched row');
      ok(/без цены/.test(win), 'the window lists the positions without a price');
      await pg.evaluate(() => document.querySelectorAll('#spPrices details').forEach(d => (d.open = true)));
      await shot(pg, 'prices-window', '#spPrices .dlg');
      await pg.click('#spPrices [data-win="close"]');
      await pg.waitForTimeout(800);
      const st1 = await pg.evaluate(() => {
        const rows = [...document.querySelectorAll('#spec table.sp tbody tr[data-ri]')];
        return {
          priced: rows.filter(r => r.children[5].textContent.trim() !== '').length,
          srcs: [...new Set(rows.filter(r => r.children[5].title).map(r => r.children[5].title))],
          tot: document.querySelectorAll('#spec tr.tot').length,
          bar: document.querySelector('#spec .spsum').textContent,
          grand: (document.querySelector('#spec .sptot') || {}).textContent
        };
      });
      console.log('after the load', JSON.stringify(st1));
      ok(st1.priced >= 4, 'the four positions got their prices: ' + st1.priced);
      ok(st1.srcs.some(s => /prices\.csv/.test(s)), 'source of the price is the file: ' + st1.srcs);
      ok(st1.tot >= 1 && /Итого/.test(st1.bar) && /\$/.test(st1.bar) && /₸/.test(st1.bar), 'totals by currency: ' + st1.bar);
      ok(/Общий итог/.test(st1.grand || '') && /без цены/.test(st1.grand), 'grand total with the unpriced note: ' + st1.grand);
      await shot(pg, 'priced');
      // ---- folding of a section
      const h3 = pg.locator('#spec .spsec').first();
      await h3.click();
      ok(await pg.evaluate(() => document.querySelector('#spec .spsec').classList.contains('fold') && document.querySelector('#spec .spsec + .tblwrap').hidden), 'section folded');
      await shot(pg, 'folded');
      await h3.click();
      // ---- search
      await pg.fill('#spFind', names[5].slice(0, 12));
      const vis = await pg.evaluate(() => [...document.querySelectorAll('#spec table.sp tbody tr[data-ri]')].filter(r => !r.hidden).length);
      ok(vis >= 1 && vis < st0.n, 'search filters the rows: ' + vis);
      await pg.fill('#spFind', '');
      // ---- the click on a row still selects the elements on the plan
      await pg.locator('#spec table.sp tbody tr[data-ids]:not([data-ids=""])').first().click();
      ok(await pg.evaluate(() => document.querySelector('#stage').className === 'v-plan'), 'a click on a row goes to the plan with the elements selected');
      await pg.click('#views button[data-v="spec"]');
      await pg.waitForSelector('#spec table.sp tbody tr[data-ri]');
      // ---- the files
      const xl = await download(pg, '#spec [data-spa="xlsx"]', 'spec.xlsx');
      ok(/^спецификация_\d{4}-\d\d-\d\d\.xlsx$/.test(xl.name) && xl.buf[0] === 0x50 && xl.buf[1] === 0x4b, 'xlsx download: ' + xl.name);
      const xt = xl.buf.toString('utf8');
      ok(/Итого по разделу/.test(xt) && /<v>12345\.5<\/v>/.test(xt) && /<cols>/.test(xt), 'the xlsx has the totals, the price as a number and the widths');
      const cv = await download(pg, '#spec [data-spa="csv"]', 'spec.csv');
      const ct = cv.buf.toString('utf8');
      ok(/\.csv$/.test(cv.name) && ct.startsWith('﻿Раздел;Наименование;Артикул') && /12345,5/.test(ct), 'csv download');
      const tp = await download(pg, '#spec [data-spa="template"]', 'template.xlsx');
      ok(/^шаблон-цен_/.test(tp.name) && tp.buf.toString('utf8').includes('Количество (справочно)'), 'template download: ' + tp.name);
      // ---- reload: the prices stay in the browser
      pg.__errs.length && ok(false, 'page errors: ' + pg.__errs.join('; '));
      await pg.close();
      pg = await open();
      await pg.evaluate(() => {
        window.__kontur.sample('flat');
        window.__kontur.changed();
      });
      await pg.click('#views button[data-v="spec"]');
      await pg.waitForSelector('#spec table.sp tbody tr[data-ri]', { timeout: 60000 });
      await pg.waitForFunction(() => [...document.querySelectorAll('#spec table.sp tbody tr[data-ri]')].some(r => r.children[5].textContent.trim()), null, { timeout: 15000 });
      ok(true, 'the saved price list is applied after the reload');
      // ---- the snapshot in the project, then the file is deleted: the project keeps the prices
      await pg.click('#spec [data-spa="prices"]');
      await pg.click('#spPrices [data-pa="save"]');
      const snap = await pg.evaluate(() => Object.keys((window.__kontur.S.x.prices || {}).items || {}).length);
      ok(snap >= 4, 'snapshot in the project: ' + snap);
      await pg.click('#spPrices [data-pa="del"]');
      await pg.waitForTimeout(500);
      const left = await pg.evaluate(() => ({
        files: document.querySelectorAll('#spPrices table.spprices').length,
        titles: [...new Set([...document.querySelectorAll('#spec table.sp tbody td[title]')].map(t => t.title))]
      }));
      ok(left.files === 0, 'the file is deleted');
      ok(left.titles.some(t => /снимок в проекте/.test(t)), 'prices come from the snapshot: ' + left.titles);
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
