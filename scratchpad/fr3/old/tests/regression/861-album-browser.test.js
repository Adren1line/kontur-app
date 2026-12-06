// Album design in a real browser (task mm1): the editor «Оформление альбома…» (fields, pictures by the file input and downscaled, templates), the title page with a
// background picture, a plan sheet in the template «Альбом» (bands, stamp, numbering inside the album), the album of one block (title, contents, sheets) and the
// specification album (A4 portrait, table with prices, empty prices stay empty). Pictures tests/out/al1-*.png.
// @timeout 300
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1500, 950, { theme: 'mac', scene: 'villa' });
    pg.on('dialog', d => (d.type() === 'prompt' ? d.accept('Золотой') : d.accept()));
    const OUT = A.OUT;
    // pictures to load: a big «cloudy» background and a logo with an alpha channel
    const mkImg = (kind, w, h) =>
      pg.evaluate(
        ([kind, w, h]) => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const x = c.getContext('2d');
          if (kind === 'bg') {
            const g = x.createRadialGradient(w * 0.5, h * 0.4, 10, w * 0.5, h * 0.5, w * 0.7);
            g.addColorStop(0, '#fff3d6');
            g.addColorStop(0.5, '#b88a55');
            g.addColorStop(1, '#2a1a0c');
            x.fillStyle = g;
            x.fillRect(0, 0, w, h);
            for (let i = 0; i < 60; i++) {
              x.fillStyle = `rgba(255,${200 + (i % 50)},150,.12)`;
              x.beginPath();
              x.arc((i * 977) % w, (i * 613) % h, 80 + (i % 7) * 40, 0, 7);
              x.fill();
            }
          } else {
            x.fillStyle = '#fff';
            x.beginPath();
            x.arc(w / 2, h / 2, h / 2 - 4, 0, 7);
            x.fill();
            x.fillStyle = '#7a6239';
            x.font = `bold ${h * 0.5}px sans-serif`;
            x.textAlign = 'center';
            x.fillText('K', w / 2, h * 0.68);
          }
          return c.toDataURL(kind === 'bg' ? 'image/jpeg' : 'image/png', 0.9);
        },
        [kind, w, h]
      );
    const save = (n, u) => {
      const f = path.join(OUT, n);
      fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64'));
      return f;
    };
    const bgF = save('al1-bg-src.jpg', await mkImg('bg', 3600, 2400));
    const logoF = save('al1-logo-src.png', await mkImg('logo', 400, 200));

    // a plan sheet of the block «Дизайн» in the template «Альбом» (A3, landscape)
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.setWS('proj');
      const P = K.proj();
      if (!P.sheets.length) K.addStarterSet();
      P.tpl.fmt = 'A3';
      P.tpl.orient = 'land';
      P.tpl.stamp = 'album';
      P.sheets.forEach((s, i) => (s.album = i % 2 ? 'Электрика' : 'Дизайн'));
      K.goSheet(P.sheets[0].id);
    });
    await pg.waitForTimeout(800);
    if (await pg.evaluate(() => document.querySelector('#app').classList.contains('sidehide'))) await pg.click('#sideTog');
    await pg.waitForTimeout(500);
    // the editor
    await pg.click('[data-sa="albumEd"]');
    await pg.waitForSelector('#albEdDlg:not([hidden]) [data-af="studio"]');
    await pg.fill('[data-af="studio"]', 'OMNI DSG');
    await pg.fill('[data-af="object"]', 'HOUSE/370');
    await pg.fill('[data-af="title"]', 'Drawing album');
    await pg.fill('[data-af="dev"]', 'Фролов Р.О.');
    await pg.fill('[data-af="soft"]', 'AutoCAD, Excel, Figma');
    await pg.fill('[data-af="rev"]', '1.02');
    await pg.setInputFiles('[data-file="bg"]', bgF);
    await pg.waitForFunction(() => window.__kontur.S.x.proj.album && window.__kontur.S.x.proj.album.bg.image, null, { timeout: 15000 });
    await pg.waitForSelector('#albEdDlg [data-file="logo"]', { state: 'attached' });
    await pg.setInputFiles('[data-file="logo"]', logoF);
    await pg.waitForFunction(() => window.__kontur.S.x.proj.album.logo.image, null, { timeout: 15000 });
    await pg.waitForTimeout(600);
    const im = await pg.evaluate(async () => {
      const a = window.__kontur.S.x.proj.album;
      const dim = u =>
        new Promise(r => {
          const i = new Image();
          i.onload = () => r([i.naturalWidth, i.naturalHeight]);
          i.src = u;
        });
      return { bg: a.bg.image.slice(0, 22), bgLen: a.bg.image.length, bgDim: await dim(a.bg.image), logo: a.logo.image.slice(0, 22), logoDim: await dim(a.logo.image) };
    });
    ok(im.bg === 'data:image/jpeg;base64' && Math.max(...im.bgDim) === 2000 && im.bgLen < 3000000, 'the background is a JPEG of 2000 px: ' + JSON.stringify(im));
    ok(im.logo === 'data:image/png;base64,' || im.logo.startsWith('data:image/png'), 'the logo stays PNG: ' + im.logo);
    ok((await pg.locator('#albPrevBox .albpv').count()) === 3, 'three preview pages');
    ok((await pg.locator('#albPrevBox img').count()) >= 2, 'the pictures are in the preview');
    await pg.locator('#albEdDlg .dlg').screenshot({ path: path.join(OUT, 'al1-editor.png') });
    // the format of the preview and the colours follow
    await pg.selectOption('#albFmt', 'A3');
    await pg.evaluate(() => {
      const i = document.querySelector('[data-af="bandCol"]');
      i.value = '#5a4a8a';
      i.dispatchEvent(new Event('input', { bubbles: true }));
      i.dispatchEvent(new Event('change', { bubbles: true }));
    });
    ok((await pg.evaluate(() => window.__kontur.S.x.proj.album.bandCol)) === '#5a4a8a', 'colour of the bands');
    await pg.locator('#albEdDlg .dlg').screenshot({ path: path.join(OUT, 'al1-editor-violet.png') });
    // a template: save, change, apply, the file
    await pg.click('#albTplSave');
    await pg.waitForTimeout(300);
    const stored = await pg.evaluate(() => localStorage.getItem('kontur.albumTpl'));
    ok(stored && /Золотой/.test(stored) && /5a4a8a/.test(stored), 'the template is in the browser storage');
    await pg.evaluate(() => {
      const i = document.querySelector('[data-af="bandCol"]');
      i.value = '#7a6239';
      i.dispatchEvent(new Event('input', { bubbles: true }));
      i.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await pg.click('#albTplApply');
    await pg.waitForTimeout(400);
    ok((await pg.evaluate(() => window.__kontur.S.x.proj.album.bandCol)) === '#5a4a8a', 'template applied');
    await pg.evaluate(() => {
      const i = document.querySelector('[data-af="bandCol"]');
      i.value = '#7a6239';
      i.dispatchEvent(new Event('input', { bubbles: true }));
      i.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await pg.click('#albEdOk');
    await pg.waitForTimeout(500);

    // the sheet on the screen and in the print canvas
    await pg.evaluate(() => window.__kontur.goSheet(window.__kontur.proj().sheets[0].id));
    await pg.waitForTimeout(1500);
    await pg.screenshot({ path: path.join(OUT, 'al1-sheet-screen.png') });
    const sc = await pg.evaluate(async () => {
      const K = window.__kontur;
      await new Promise(r => setTimeout(r, 800));
      const sh = K.proj().sheets[0];
      const cv = K.sheetCanvas(sh, 4);
      const x = cv.getContext('2d');
      const px = (fx, fy) => [...x.getImageData(Math.round(cv.width * fx), Math.round(cv.height * fy), 1, 1).data].slice(0, 3);
      return { w: cv.width, h: cv.height, top: px(0.5, 0.01), bottom: px(0.5, 0.99), mid: px(0.5, 0.5), url: cv.toDataURL('image/png'), album: sh.album };
    });
    save('al1-sheet-print.png', sc.url);
    ok(sc.top.join() === '122,98,57' && sc.bottom.join() === '122,98,57', 'the bands have the colour of the design: ' + sc.top + ' / ' + sc.bottom);
    ok(sc.mid.every(v => v > 200), 'the field of the sheet is white: ' + sc.mid);

    // the album of one block
    const docH = await pg.evaluate(async () => {
      const K = window.__kontur;
      return K.albumSheetsDoc('Дизайн', K.sheetCanvas, { px: 3 });
    });
    ok(docH && /@page p420_297/.test(docH), 'the album document of the block');
    const pg2 = await (await pg.context().newPage());
    await pg2.setViewportSize({ width: 1700, height: 1300 });
    await pg2.setContent(docH);
    await pg2.waitForTimeout(500);
    const nPages = await pg2.evaluate(() => document.querySelectorAll('.alb-page, body > img').length);
    const nd = await pg.evaluate(() => window.__kontur.proj().sheets.filter(s => s.album === 'Дизайн').length);
    ok(nPages === nd + 2, `title + contents + sheets of the block: ${nPages} vs ${nd}`);
    await pg2.locator('.alb-page').nth(0).screenshot({ path: path.join(OUT, 'al1-title.png') });
    await pg2.locator('.alb-page').nth(1).screenshot({ path: path.join(OUT, 'al1-toc.png') });
    await pg2.locator('body > img').nth(0).screenshot({ path: path.join(OUT, 'al1-sheet-album.png') });

    // the specification album, A4 portrait
    const mkThumb = () =>
      pg.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = c.height = 80;
        const x = c.getContext('2d');
        x.fillStyle = '#e8e2d6';
        x.fillRect(0, 0, 80, 80);
        x.fillStyle = '#7a6239';
        x.fillRect(20, 20, 40, 40);
        return c.toDataURL('image/png');
      });
    const th = await mkThumb();
    const spec = await pg.evaluate(async th => {
      const K = window.__kontur;
      const rows = [];
      for (let i = 1; i <= 46; i++)
        rows.push({ sec: i <= 30 ? 'Электрика' : 'Сантехника', name: `Позиция ${i} — длинное название изделия для проверки переноса строк`, art: 'ART-' + i, unit: i % 3 ? 'шт' : 'м', q: i % 3 ? i : i * 1.5, price: i % 5 === 0 ? null : 1500 * i, sum: i % 5 === 0 ? null : 1500 * i * (i % 3 ? i : i * 1.5), cur: i % 5 === 0 ? '' : '₸', thumb: i % 2 ? th : null, ids: [] });
      const d = K.specAlbumDoc(rows);
      const real = K.specAlbumDoc();
      return { html: d.html, n: d.n, W: d.W, H: d.H, realN: real.n, realHtml: real.html };
    }, th);
    ok(spec.W === 210 && spec.H === 297 && /@page p210_297\{size:210mm 297mm/.test(spec.html), 'A4 portrait');
    ok(spec.n >= 5, 'title, contents and several table pages: ' + spec.n);
    ok(spec.realN >= 3, 'the real specification of the sample gives a document: ' + spec.realN);
    const pg3 = await pg.context().newPage();
    await pg3.setViewportSize({ width: 900, height: 1200 });
    await pg3.setContent(spec.html);
    await pg3.waitForTimeout(500);
    const pc = await pg3.locator('.alb-page').count();
    ok(pc === spec.n, 'pages in the document ' + pc);
    for (const [i, n] of [[0, 'title'], [1, 'toc'], [2, 'table'], [3, 'table2']]) await pg3.locator('.alb-page').nth(i).screenshot({ path: path.join(OUT, `al1-spec-${n}.png`) });
    const geo = await pg3.evaluate(() => {
      const p = document.querySelectorAll('.alb-page');
      const r = p[2].getBoundingClientRect();
      const t = p[2].querySelector('table').getBoundingClientRect();
      const out = [...p].map(e => e.querySelector('table') && e.querySelector('table').getBoundingClientRect().bottom - e.getBoundingClientRect().top);
      const cells = [...p[2].querySelectorAll('tbody tr')].map(tr => [...tr.children].map(td => td.textContent.trim()));
      return { w: r.width, h: r.height, tableInside: t.bottom <= r.bottom, bottoms: out, cells, th: p[2].querySelectorAll('thead').length, imgs: p[2].querySelectorAll('tbody img').length };
    });
    ok(Math.abs(geo.w / geo.h - 210 / 297) < 0.01, 'the page is A4 portrait ' + geo.w + 'x' + geo.h);
    ok(geo.th === 1 && geo.imgs > 0, 'the table head and the thumbnails');
    ok(geo.bottoms.filter(Boolean).every(b => b < geo.h * (297 - 13 - 7) / 297), 'the tables stay above the stamp: ' + geo.bottoms);
    ok(geo.cells.some(r => r.includes('') && r.slice(-2).join('') === ''), 'a row without a price has empty price and sum: ' + JSON.stringify(geo.cells.slice(0, 6)));
    ok(!geo.cells.some(r => r.slice(-2).some(c => c.trim() === '0' || /^0 ?₸/.test(c))), 'no zero price');
    const total = await pg3.evaluate(() => [...document.querySelectorAll('.alb-page')].map(p => p.textContent).join(' '));
    ok(/Итого по спецификации/.test(total) && /Итого по разделу/.test(total), 'section and grand totals');
    // the button in the specification tab
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.setWS('model');
      K.setView('spec');
    });
    await pg.waitForSelector('#specAlbumBtn');
    await pg.click('#specAlbumBtn');
    await pg.waitForSelector('#albSpecDlg:not([hidden]) .albpv');
    await pg.locator('#albSpecDlg .dlg').screenshot({ path: path.join(OUT, 'al1-spec-window.png') });
    ok(pg.errs.length === 0, 'no page errors: ' + pg.errs.join(' | '));
    await A.stop();
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
    try {
      await A.stop();
    } catch (e) {}
  }
})();
