// si1 in a real browser: a loaded picture on a sheet (frame, title, caption), the modes «Вписать / Заполнить / Обрезать», the turn, a render of the 3D
// view of the demo project as a picture («Рендер 3D», «Обновить рендер»), the print document and the sheet canvas carry the picture, the
// panel and the phone. Pictures tests/out/si1-*.png.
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
    const pg = await A.open(1440, 900, { theme: 'mac', scene: 'villa' });
    pg.on('dialog', d => d.accept());
    const K = (f, a) => pg.evaluate(f, a);
    const shot = n => pg.screenshot({ path: path.join(A.OUT, n) });
    await pg.waitForTimeout(800);
    // a test picture: a gradient with a house and a text, 1200×800
    await K(async () => {
      const k = window.__kontur;
      const cv = document.createElement('canvas');
      cv.width = 1200;
      cv.height = 800;
      const c = cv.getContext('2d');
      const g = c.createLinearGradient(0, 0, 1200, 800);
      g.addColorStop(0, '#6fb1fc');
      g.addColorStop(1, '#f6d365');
      c.fillStyle = g;
      c.fillRect(0, 0, 1200, 800);
      c.fillStyle = '#7a3b1d';
      c.fillRect(400, 350, 400, 300);
      c.beginPath();
      c.moveTo(370, 350);
      c.lineTo(600, 160);
      c.lineTo(830, 350);
      c.fill();
      c.fillStyle = '#fff';
      c.font = 'bold 90px sans-serif';
      c.fillText('ВЕРХ-ЛЕВО', 30, 100);
      c.fillText('НИЗ-ПРАВО', 700, 760);
      const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
      window.__file = new File([blob], 'тест.png', { type: 'image/png' });
      const sh = k.addSheet('Лист с картинкой', { fmt: 'A3', orient: 'land' });
      // only the sheets of the test (the demo ones are heavy to print)
      k.proj().sheets = k.proj().sheets.filter(x => x.id === sh.id);
      k.setWS('proj');
      k.goSheet(sh.id);
    });
    await pg.waitForTimeout(500);
    const n = await K(() => window.__kontur.picImportFiles([window.__file]));
    ok(n === 1, 'one picture added: ' + n);
    await pg.waitForTimeout(600);
    let it = await K(() => JSON.parse(JSON.stringify(window.__kontur.shCur().items[0])));
    ok(it.t === 'pic' && it.src.ref && it.title === 'тест', 'the item: ' + JSON.stringify(it).slice(0, 200));
    ok(Math.abs(it.w / it.h - 1.5) < 0.05, 'the aspect of the picture: ' + it.w + '×' + it.h);
    await K(() => {
      const i = window.__kontur.shCur().items[0];
      i.caption = 'Подпись под рамкой';
      window.__kontur.changed();
    });
    await pg.waitForTimeout(400);
    await shot('si1-1-picture.png');
    // the picture is drawn: the canvas of the sheet has colour in the frame (not white)
    const colored = async () =>
      K(() => {
        const k = window.__kontur;
        const sh = k.shCur();
        const i = sh.items[0];
        const cv = k.sheetCanvas(sh, 2);
        const [W, H] = k.shSize(sh);
        const g = cv.getContext('2d');
        const px = (x, y) => [...g.getImageData(Math.round(x * 2), Math.round((H - y) * 2), 1, 1).data];
        return { c: px(i.x + i.w * 0.5, i.y + i.h * 0.5), tl: px(i.x + 2, i.y + i.h - 2), br: px(i.x + i.w - 2, i.y + 2) };
      });
    let px = await colored();
    ok(px.c[0] + px.c[1] + px.c[2] < 740, 'the sheet canvas has the picture: ' + JSON.stringify(px));
    // select the item by a click, the panel shows it
    const scr = (x, y) =>
      K(
        ([x, y]) => {
          const s = window.__kontur.w2s({ x, y });
          const r = document.querySelector('#cv').getBoundingClientRect();
          return { x: r.left + s.x, y: r.top + s.y };
        },
        [x, y]
      );
    const g0 = await K(() => {
      const i = window.__kontur.shCur().items[0];
      return { x: i.x, y: i.y, w: i.w, h: i.h };
    });
    const c0 = await scr(g0.x + g0.w / 2, g0.y + g0.h / 2);
    await pg.mouse.click(c0.x, c0.y);
    await pg.waitForTimeout(300);
    const ptxt = await K(() => (document.querySelector('#secWS') || {}).textContent || '');
    ok(/Изображение/.test(ptxt) && /Вписать/.test(ptxt) && /Заполнить/.test(ptxt) && /Обрезать/.test(ptxt) && /свободно/.test(ptxt), 'the panel: ' + ptxt.slice(0, 300));
    ok(/Рендер 3D/.test(ptxt) && /Изображение…/.test(ptxt), 'the panel of the sheet has the buttons');
    await shot('si1-2-panel.png');
    // aspect: the corner handle keeps the ratio
    const hnd = await scr(g0.x + g0.w, g0.y + g0.h);
    await pg.mouse.move(hnd.x, hnd.y);
    await pg.mouse.down();
    await pg.mouse.move(hnd.x + 60, hnd.y - 15, { steps: 5 });
    await pg.mouse.up();
    await pg.waitForTimeout(200);
    const g1 = await K(() => {
      const i = window.__kontur.shCur().items[0];
      return { x: i.x, y: i.y, w: i.w, h: i.h };
    });
    ok(g1.w > g0.w && Math.abs(g1.w / g1.h - g0.w / g0.h) < 0.03, 'handle resize keeps the aspect: ' + JSON.stringify([g0, g1]));
    // modes
    const clickBtn = async t => {
      await pg.evaluate(t => [...document.querySelectorAll('#secWS button')].find(b => b.dataset.pic === t).click(), t);
      await pg.waitForTimeout(300);
    };
    // make the frame square to see the difference of the modes
    await K(() => {
      const i = window.__kontur.shCur().items[0];
      i.free = true;
      i.w = 120;
      i.h = 120;
      window.__kontur.changed();
    });
    await pg.waitForTimeout(300);
    await clickBtn('fit:fit');
    await shot('si1-3-fit.png');
    await clickBtn('fit:fill');
    await shot('si1-4-fill.png');
    px = await colored();
    ok(px.tl[0] + px.tl[1] + px.tl[2] < 740 && px.br[0] + px.br[1] + px.br[2] < 740, 'fill: the corners are covered: ' + JSON.stringify(px));
    await clickBtn('fit:crop');
    await K(() => {
      const i = window.__kontur.shCur().items[0];
      i.cz = 2;
      i.cu = 0.25;
      i.cv = 0.2;
      window.__kontur.changed();
    });
    await pg.waitForTimeout(300);
    await shot('si1-5-crop.png');
    const L = await K(() => {
      const k = window.__kontur,
        i = k.shCur().items[0];
      return { cz: i.cz, cu: i.cu, fit: i.fit };
    });
    ok(L.fit === 'crop' && L.cz === 2, 'crop mode: ' + JSON.stringify(L));
    await clickBtn('rot:90');
    const rot = await K(() => window.__kontur.shCur().items[0].rot);
    ok(rot === 90, 'turn: ' + rot);
    await shot('si1-6-rot90.png');
    await clickBtn('rot:-90');
    await clickBtn('fit:fit');
    // ---- the render of the 3D view
    await K(() => {
      const k = window.__kontur;
      k.setWS('arch');
      k.setView('3d');
    });
    await pg.waitForTimeout(2500);
    await K(() => window.__kontur.setView('plan'));
    await pg.waitForTimeout(500);
    const sh2 = await K(() => {
      const k = window.__kontur;
      const sh = k.addSheet('Рендер 3D', { fmt: 'A3', orient: 'land' });
      k.setWS('proj');
      k.goSheet(sh.id);
      return sh.id;
    });
    await pg.waitForTimeout(600);
    const cur = await K(() => !!(window.__kontur.V3 && window.__kontur.V3.inited));
    const r1 = await K(async () => {
      const k = window.__kontur;
      const i = await k.pic3dAdd('v:iso');
      return i && { id: i.id, ref: i.src.ref, cam: !!i.src.cam, w: i.w, h: i.h, len: k.picGet(i.src.ref).image.length, pw: k.picGet(i.src.ref).w };
    });
    ok(r1 && r1.cam && r1.len > 5000, 'render of the standard view: ' + JSON.stringify(r1));
    ok(r1.pw >= 1000 && r1.pw <= 5000, 'the resolution follows the frame at 300 dpi: ' + r1.pw + ' px');
    await pg.waitForTimeout(800);
    await shot('si1-7-render3d-iso.png');
    let r2 = null;
    if (cur) {
      r2 = await K(async () => {
        const k = window.__kontur;
        const i = await k.pic3dAdd('cur');
        return i && { ref: i.src.ref, len: k.picGet(i.src.ref).image.length };
      });
      ok(r2 && r2.len > 5000, 'render of the current 3D camera: ' + JSON.stringify(r2));
      await pg.waitForTimeout(800);
      await shot('si1-8-render3d-current.png');
    }
    // the update repeats the camera by the current model: change the model, the picture changes
    const before = r1.ref;
    await K(async () => {
      const k = window.__kontur;
      const i = k.shCur().items.find(x => x.id);
      const it = k.shCur().items[0];
      k.S.ents.forEach(e => {
        if (e.type === 'wall') e.h = (e.h || 2700) + 600;
      });
      k.changed();
      await k.pic3dUpdate(it);
    });
    const after = await K(() => window.__kontur.shCur().items[0].src.ref);
    ok(after && after !== before, 'the update draws the picture again by the model: ' + before + ' → ' + after);
    ok(await K(r => !!window.__kontur.shCur().items[0].src.cam, 0), 'the camera is kept');
    // ---- the print document and the set carry the pictures
    const html = await K(() => window.__kontur.setHTML(3));
    ok((html.match(/<img src="data:image\/png/g) || []).length >= 2, 'the print document has the sheet pictures');
    const pdfPx = await K(() => {
      const k = window.__kontur;
      const sh = k.shCur();
      const i = sh.items[0];
      const cv = k.sheetCanvas(sh, 3);
      const g = cv.getContext('2d');
      const [W, H] = k.shSize(sh);
      const d = g.getImageData(Math.round(i.x * 3), Math.round((H - i.y - i.h) * 3), Math.round(i.w * 3), Math.round(i.h * 3)).data;
      let n = 0;
      for (let q = 0; q < d.length; q += 4 * 17) if (d[q] + d[q + 1] + d[q + 2] < 700) n++;
      return { n, of: d.length / 68, png: cv.toDataURL('image/png') };
    });
    ok(pdfPx.n > pdfPx.of * 0.1, 'the render is in the print canvas: ' + pdfPx.n + '/' + pdfPx.of);
    fs.writeFileSync(path.join(A.OUT, 'si1-9-print-canvas.png'), Buffer.from(pdfPx.png.split(',')[1], 'base64'));
    // ---- the clean-up and the file
    const st = await K(() => {
      const k = window.__kontur;
      return k.picStats();
    });
    ok(st.n >= 3, 'the store has the pictures: ' + JSON.stringify(st));
    // ---- the phone: coarse pointer, the panel
    const pm = await A.open(390, 844, { theme: 'mac', scene: 'villa', touch: true });
    await pm.waitForTimeout(800);
    await pm.evaluate(() => {
      const k = window.__kontur;
      const sh = k.addSheet('Телефон', { fmt: 'A3', orient: 'land' });
      k.setWS('proj');
      k.goSheet(sh.id);
    });
    await pm.waitForTimeout(800);
    const coarse = await pm.evaluate(() => matchMedia('(pointer:coarse)').matches);
    const errs = pg.errs.filter(e => !/WebGL|THREE|favicon/i.test(e));
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    await pm.screenshot({ path: path.join(A.OUT, 'si1-10-phone.png') });
    await A.stop();
    console.log('ALL OK coarse=' + coarse + ' cur3d=' + cur);
  } catch (err) {
    console.log('ERR', err.stack);
    try { await A.stop(); } catch (e) {}
  }
})();
