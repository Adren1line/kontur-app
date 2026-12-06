// fo3 in a real browser (playwright): the demo villa with the captions of the engineering, the zones and the room captions shown
// «видно / тускло / нет» by groups; a sheet with two viewports of one plan (room and cable captions hidden on one). Pictures tests/out/fo3-*.png.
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
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        delete K.S.x.ovl;
        K.wsView.all = true;
        for (const l of K.S.layers) l.on = true;
        K.zoomExtents();
        K.changed();
        K.render();
      });
      const view0 = await pg.evaluate(() => {
        const v = window.__kontur.view;
        return { x: v.x, y: v.y, k: v.k };
      });
      // closer: the middle of the plan, so that the captions are drawn (they need a screen scale)
      await pg.evaluate(v => {
        const K = window.__kontur;
        K.view.k = v.k * 1.9;
        K.changed();
        K.render();
      }, view0);
      const setModel = ovl =>
        pg.evaluate(o => {
          const K = window.__kontur;
          if (o) K.S.x.ovl = o;
          else delete K.S.x.ovl;
          K.changed();
          K.render();
        }, ovl);
      const shot = async name => {
        await pg.waitForTimeout(400);
        await pg.screenshot({ path: path.join(OUT, 'fo3-' + name + '.png'), clip: { x: 150, y: 60, width: 760, height: 560 } });
      };
      // the dark pixels of the canvas: text and thin lines (the dim state is paler, off is gone)
      const ink = () =>
        pg.evaluate(() => {
          const cv = document.getElementById('cv'),
            c = cv.getContext('2d');
          const d = c.getImageData(0, 0, cv.width, cv.height).data;
          let n = 0,
            s = 0;
          for (let i = 0; i < d.length; i += 4) {
            const l = d[i] + d[i + 1] + d[i + 2];
            if (Math.abs(l - 3 * d[i]) > 0 || l > 0) {
              n++;
              s += l;
            }
          }
          return s;
        });
      const groups = {
        eng: ['pipe', 'cable', 'duct', 'freon', 'ufh', 'len'],
        zone: ['swing'],
        room: ['ceil', 'roomlbl', 'floor']
      };
      const all = st => Object.fromEntries([].concat(...Object.values(groups)).map(id => [id, st]));
      const res = {};
      for (const [name, o] of Object.entries({
        'all-on': { marks: 'off' },
        'all-dim': { ...all('dim'), marks: 'off' },
        'all-off': { ...all('off'), marks: 'off' },
        'eng-off': { ...Object.fromEntries(groups.eng.map(i => [i, 'off'])), marks: 'off' },
        'room-off': { ...Object.fromEntries(groups.room.map(i => [i, 'off'])), marks: 'off' },
        'zone-off': { swing: 'off', marks: 'off' }
      })) {
        await setModel(o);
        await shot('plan-' + name);
        res[name] = await ink();
      }
      ok(res['all-off'] !== res['all-on'], 'off differs from on: ' + JSON.stringify(res));
      ok(res['all-dim'] !== res['all-on'] && res['all-dim'] !== res['all-off'], 'dim is a third state: ' + JSON.stringify(res));
      ok(res['eng-off'] !== res['all-on'] && res['room-off'] !== res['all-on'] && res['zone-off'] !== res['all-on'], 'each group changes the plan: ' + JSON.stringify(res));
      // the popup «Слои»: the new groups with three states
      await setModel(null);
      await pg.click('.lswbtn');
      await pg.waitForTimeout(300);
      const titles = await pg.$$eval('#lswPop .lswgrp, #lswPop [data-ovgrp]', e => e.map(x => x.textContent.trim()));
      const rows = await pg.$$eval('#lswPop [data-ovid]', e => e.length);
      ok(rows >= 50, 'popup: three states for every overlay: ' + rows);
      const hasId = await pg.$$eval('#lswPop [data-ovid="cable"], #lswPop [data-ovid="swing"], #lswPop [data-ovid="roomlbl"]', e => e.length);
      ok(hasId >= 9, 'popup: cable, swing, roomlbl rows: ' + hasId);
      await pg.screenshot({ path: path.join(OUT, 'fo3-popup.png'), clip: { x: 0, y: 40, width: 420, height: 720 } });
      await pg.click('#lswPop [data-lsw="close"]');
      // a sheet with two viewports of one plan: the room and cable captions shown on the left one, hidden on the right one
      const sheetPng = await pg.evaluate(v => {
        const K = window.__kontur;
        const sh = K.addSheet('Подписи');
        const A = K.addPlanVp(sh, { x: 10, y: 30, w: 200, h: 160, scale: 60, title: 'Подписи видны' });
        const B = K.addPlanVp(sh, { x: 220, y: 30, w: 200, h: 160, scale: 60, title: 'Без подписей помещений и кабеля' });
        A.ovl = { roomlbl: 'on', cable: 'on' };
        B.ovl = { roomlbl: 'off', cable: 'off', ceil: 'off', swing: 'dim' };
        K.changed();
        return K.sheetCanvas(sh, 3).toDataURL('image/png');
      }, view0);
      fs.writeFileSync(path.join(OUT, 'fo3-sheet.png'), Buffer.from(sheetPng.split(',')[1], 'base64'));
      const halves = await pg.evaluate(src => new Promise(res => {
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
            for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 600) n++;
            return n;
          };
          const m = Math.round(im.width * 0.5);
          res({ left: cnt(0, m), right: cnt(m, im.width) });
        };
        im.src = src;
      }), sheetPng);
      ok(halves.left > halves.right, 'sheet: more ink where the captions are shown: ' + JSON.stringify(halves));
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
