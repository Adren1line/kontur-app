// fo2 in a real browser (playwright): the light calculation of a room shown «видно / тускло / нет» on the plan and in the «Чертёж» mode;
// a sheet with two viewports of one plan (the calculation on one, none on the other) as a picture and as a PDF; the popup «Слои» has
// the section «Расчёты и подписи». Pictures tests/out/fo2-*.png, tests/out/fo2-sheet.pdf.
// @timeout 600
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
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
    try {
      const ctx = await b.newContext({ viewport: { width: 1100, height: 760 } });
      const pg = await ctx.newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({
            body: fs.readFileSync(path.join(THREE_DIR, m[1])),
            contentType: 'application/javascript'
          });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      await pg.waitForTimeout(800);
      // a room 5 x 4 m with four spots, the zone of the calculation, a ceiling with its caption
      await pg.evaluate(() => {
        const K = window.__kontur,
          P = K.P;
        K.sample('villa');
        K.S.ents.length = 0;
        delete K.S.x.ovl;
        K.wsView.all = true;
        const w = (a, b) => K.addEnt({ type: 'wall', a, b, th: 120, layer: 'Стены' });
        const c = [P(0, 0), P(5000, 0), P(5000, 4000), P(0, 4000)];
        for (let i = 0; i < 4; i++) w(c[i], c[(i + 1) % 4]);
        for (const [x, y] of [
          [1250, 1000],
          [3750, 1000],
          [1250, 3000],
          [3750, 3000]
        ])
          K.addEnt({ type: 'dev', kind: 'lspot', p: P(x, y), rot: 0, z: 2700, pw: 9, group: 1, layer: 'Электрика' });
        K.addEnt({ type: 'lcalc', pts: c, ...K.lcalcDefaults(), room: 'living', layer: 'Светорасчёт' });
        K.addEnt({
          type: 'ceil',
          kind: 'gkl',
          pts: c,
          z: 2700,
          gap: 300,
          sys: 'П112',
          layers: 1,
          sheet: 'ГКЛ',
          stepB: 1000,
          stepC: 500,
          stepH: 900,
          layer: 'Потолки'
        });
        for (const l of K.S.layers) l.on = true;
        K.view.x = 2500;
        K.view.y = 2000;
        K.view.k = 0.12;
        K.view.a = 0;
        K.changed();
        K.render();
      });
      const shot = async name => {
        await pg.waitForTimeout(500);
        await pg.screenshot({
          path: path.join(OUT, 'fo2-' + name + '.png'),
          clip: { x: 150, y: 60, width: 760, height: 560 }
        });
      };
      const setModel = ovl =>
        pg.evaluate(o => {
          const K = window.__kontur;
          if (o) K.S.x.ovl = o;
          else delete K.S.x.ovl;
          K.changed();
          K.render();
        }, ovl);
      const nonBg = async () =>
        pg.evaluate(() => {
          const cv = document.getElementById('cv'),
            c = cv.getContext('2d');
          const d = c.getImageData(0, 0, cv.width, cv.height).data;
          let n = 0;
          // the heat map is saturated colour (blue / green / yellow / red), the drawing is grey
          for (let i = 0; i < d.length; i += 4)
            if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 60) n++;
          return n;
        });
      await setModel({ marks: 'off' });
      await shot('plan-on');
      const nOn = await nonBg();
      await setModel({ lux: 'dim', marks: 'off' });
      await shot('plan-dim');
      const nDim = await nonBg();
      await setModel({ lux: 'off', ceil: 'dim', marks: 'off' });
      await shot('plan-off');
      const nOff = await nonBg();
      ok(nOn > 20000, 'on: the heat map is drawn: ' + nOn);
      ok(nDim > 0 && nDim < nOn * 0.5, 'dim: fainter than on: ' + nDim + ' vs ' + nOn);
      ok(nOff < nDim && nOff < nOn * 0.1, 'off: the map is gone: ' + nOff);
      // the «Чертёж» mode
      await pg.click('[data-v="cad"]').catch(() => {});
      await setModel({ lux: 'dim' });
      await shot('plan-cad-dim');
      await setModel({ lux: 'off' });
      await shot('plan-cad-off');
      await pg.click('[data-v="cad"]').catch(() => {});
      // the popup «Слои»
      await setModel(null);
      await pg.click('.lswbtn');
      await pg.waitForTimeout(300);
      const rows = await pg.$$eval('#lswPop [data-ovid]', e => e.length);
      ok(rows >= 30, 'popup: three states for every overlay: ' + rows);
      await pg.click('#lswPop [data-ovid="lux"][data-ovs="dim"]');
      ok((await pg.evaluate(() => window.__kontur.S.x.ovl.lux)) === 'dim', 'popup button sets the model state');
      await pg.screenshot({ path: path.join(OUT, 'fo2-popup.png'), clip: { x: 0, y: 40, width: 420, height: 700 } });
      await pg.click('#lswPop [data-lsw="close"]');
      await setModel(null);
      // a sheet with two viewports of one plan: the calculation on the left one, none on the right one
      await pg.evaluate(() => {
        const K = window.__kontur;
        const sh = K.addSheet('Свет');
        const A = K.addPlanVp(sh, { x: 20, y: 40, w: 180, h: 140, scale: 50, title: 'Со светорасчётом' });
        const B = K.addPlanVp(sh, { x: 215, y: 40, w: 180, h: 140, scale: 50, title: 'Без светорасчёта' });
        A.src.cx = B.src.cx = 2500;
        A.src.cy = B.src.cy = 2000;
        A.ovl = { lux: 'on', ceil: 'off' };
        B.ovl = { lux: 'off', ceil: 'dim' };
        K.changed();
        window.__fo2sheet = sh.id;
      });
      const png = await pg.evaluate(() => {
        const K = window.__kontur;
        const sh = K.proj().sheets.find(s => s.id === window.__fo2sheet);
        return K.sheetCanvas(sh, 3).toDataURL('image/png');
      });
      fs.writeFileSync(path.join(OUT, 'fo2-sheet.png'), Buffer.from(png.split(',')[1], 'base64'));
      // the two halves of the picture: colour on the left viewport, none on the right
      const halves = await pg.evaluate(src => {
        return new Promise(res => {
          const im = new Image();
          im.onload = () => {
            const c = document.createElement('canvas');
            c.width = im.width;
            c.height = im.height;
            const x = c.getContext('2d');
            x.drawImage(im, 0, 0);
            const cnt = (x0, x1) => {
              const d = x.getImageData(x0, 0, x1 - x0, c.height).data;
              let n = 0;
              for (let i = 0; i < d.length; i += 4)
                if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 60) n++;
              return n;
            };
            res({ left: cnt(0, Math.round(im.width * 0.52)), right: cnt(Math.round(im.width * 0.52), im.width) });
          };
          im.src = src;
        });
      }, png);
      ok(
        halves.left > 3000 && halves.right < halves.left * 0.05,
        'sheet: map on the left only: ' + JSON.stringify(halves)
      );
      // the PDF of the sheet (the print document of all sheets)
      const html = await pg.evaluate(() => window.__kontur.setHTML(4));
      const pp = await ctx.newPage();
      await pp.setContent(html);
      await pp.waitForTimeout(500);
      const pdf = await pp.pdf({ width: '420mm', height: '297mm', printBackground: true });
      fs.writeFileSync(path.join(OUT, 'fo2-sheet.pdf'), pdf);
      ok(pdf.length > 2000, 'pdf written: ' + pdf.length);
      await pp.screenshot({ path: path.join(OUT, 'fo2-sheet-print.png'), fullPage: false });
      ok(!errs.length, 'page errors: ' + errs.join('; '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
