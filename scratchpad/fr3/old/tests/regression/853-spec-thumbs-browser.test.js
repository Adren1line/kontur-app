// Miniatures of the specification rows taken from the models, in a real browser (playwright): the table of the villa with the pictures in the sections of plumbing, electrics and heating
// (lazy: only the visible rows), the pictures are objects, not empty squares and not black spots (checked by the pixels), the album (PDF) waits for the pictures (192 px) and the page of
// the album carries them, «без картинок» makes the album at once, the pictures are cached (the second batch draws nothing). No page errors.
// Pictures tests/out/th1-plumbing.png, th1-electric.png, th1-heating.png, th1-album.png, th1-album-page.png. @timeout 600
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
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    try {
      const pg = await ctx.newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      await pg.evaluate(() => {
        window.__kontur.sample('villa');
        window.__kontur.changed();
      });
      await pg.click('#views button[data-v="spec"]');
      await pg.waitForSelector('#spec table.sp tbody tr[data-ri]', { timeout: 60000 });
      // the pictures of a section are drawn when it comes to the screen; the quality of a picture is checked by the pixels
      const quality = () =>
        pg.evaluate(async () => {
          const out = [];
          for (const im of [...document.querySelectorAll('#spec .spimg img')]) {
            const c = document.createElement('canvas');
            c.width = c.height = 96;
            const x = c.getContext('2d');
            await new Promise(r => {
              const i = new Image();
              i.onload = () => {
                x.drawImage(i, 0, 0, 96, 96);
                r();
              };
              i.onerror = r;
              i.src = im.src;
            });
            const d = x.getImageData(0, 0, 96, 96).data;
            let op = 0,
              dark = 0;
            for (let k = 0; k < d.length; k += 4)
              if (d[k + 3] > 40) {
                op++;
                if (d[k] + d[k + 1] + d[k + 2] < 90) dark++;
              }
            out.push({ op: op / 9216, dark: op ? dark / op : 1 });
          }
          return out;
        });
      const section = async (title, name, min) => {
        await pg.evaluate(t => {
          const h = [...document.querySelectorAll('#spec .spsec')].find(s => s.dataset.sec === t);
          if (!h) throw new Error('no section ' + t);
          h.scrollIntoView({ block: 'start' });
        }, title);
        await pg.waitForFunction(
          ([t, n]) => {
            const h = [...document.querySelectorAll('#spec .spsec')].find(s => s.dataset.sec === t);
            return h && h.nextElementSibling.querySelectorAll('.spimg img').length >= n;
          },
          [title, min],
          { timeout: 90000 }
        );
        const st = await pg.evaluate(t => {
          const h = [...document.querySelectorAll('#spec .spsec')].find(s => s.dataset.sec === t);
          const w = h.nextElementSibling;
          return { rows: w.querySelectorAll('tbody tr[data-ri]').length, imgs: w.querySelectorAll('.spimg img').length };
        }, title);
        console.log(title, JSON.stringify(st));
        await pg
          .locator('#spec .spsec[data-sec="' + title + '"] + .tblwrap')
          .screenshot({ path: path.join(OUT, 'th1-' + name + '.png'), timeout: 120000 });
        return st;
      };
      const p = await section('Сантехника: чистовая', 'plumbing', 4);
      ok(p.imgs >= 4 && p.imgs < p.rows, 'plumbing: the appliances have pictures, their mixers and siphons do not: ' + JSON.stringify(p));
      const e = await section('Электрика', 'electric', 6);
      ok(e.imgs >= 6, 'electrics: ' + JSON.stringify(e));
      const h = await section('Отопление: приборы', 'heating', 6);
      ok(h.imgs >= 6, 'heating: ' + JSON.stringify(h));
      await section('Водоснабжение', 'water', 10);
      const q = await quality();
      ok(q.length >= 30, 'pictures on the screen: ' + q.length);
      const empty = q.filter(x => x.op < 0.02),
        black = q.filter(x => x.dark > 0.6);
      ok(!empty.length, 'empty squares: ' + empty.length + ' of ' + q.length);
      ok(!black.length, 'black spots: ' + black.length + ' of ' + q.length);
      // rows outside the screen are not drawn: the far sections have no pictures yet
      const far = await pg.evaluate(() => {
        const h = [...document.querySelectorAll('#spec .spsec')].find(s => s.dataset.sec === 'Кондиционирование');
        return h ? h.nextElementSibling.querySelectorAll('.spimg img').length : -1;
      });
      ok(far === 0, 'a section far from the screen is not drawn: ' + far);

      // ---- the batch for the album: the time of the villa, the cache
      const bt = await pg.evaluate(async () => {
        const K = window.__kontur;
        K.specThumbsForget();
        const rows = K.specRowsPriced({ thumbs: false });
        const t0 = performance.now();
        const r = await K.specThumbsBatch(rows, { size: 192, ms: 300000 });
        const t1 = performance.now();
        const r2 = await K.specThumbsBatch(K.specRowsPriced({ thumbs: false }), { size: 192, ms: 300000 });
        return { rows: rows.length, withPicture: rows.filter(x => x.thumb).length, r, ms: Math.round(t1 - t0), again: r2, ms2: Math.round(performance.now() - t1) };
      });
      console.log('batch villa', JSON.stringify(bt));
      ok(bt.withPicture >= 120, 'rows with a picture: ' + bt.withPicture + ' of ' + bt.rows);
      ok(bt.r.drawn >= 100 && bt.again.drawn === 0, 'the cache: the second batch draws nothing: ' + JSON.stringify(bt.again));
      ok(bt.ms < 240000, 'the time of the batch: ' + bt.ms);
      const big = await pg.evaluate(async () => {
        const K = window.__kontur;
        const r = K.specRowsPriced({ thumbs: false }).find(x => /^Дверь распашная/.test(x.name));
        const u = K.specThumb(r, 192);
        const i = new Image();
        await new Promise(res => {
          i.onload = res;
          i.src = u;
        });
        return [i.width, i.height];
      });
      ok(big[0] === 192 && big[1] === 192, 'the picture for the print is 192×192: ' + big);

      // ---- the album: waits for the pictures, then the page carries them
      await pg.evaluate(() => {
        window.__kontur.specThumbsForget();
        window.__albumP = window.__kontur.openSpecAlbum();
      });
      await pg.waitForSelector('#albSpecDlg', { timeout: 280000 });
      const alb = await pg.evaluate(() => {
        const K = window.__kontur;
        const html = K.specAlbumDoc(K.specRowsPriced()).html;
        return { dlg: document.querySelector('#albSpecDlg').textContent.slice(0, 80), imgs: (document.querySelector('#albSpecPrev').innerHTML.match(/<img/g) || []).length };
      });
      console.log('album', JSON.stringify(alb));
      ok(alb.imgs >= 100, 'the pages of the album carry the pictures: ' + alb.imgs);
      await pg.locator('#albSpecDlg').screenshot({ path: path.join(OUT, 'th1-album.png'), timeout: 120000 });
      // one page of the album at full size
      const doc = await pg.evaluate(async () => {
        const K = window.__kontur;
        const rows = K.specRowsPriced({ thumbs: false });
        await K.specThumbsBatch(rows, { size: 192, ms: 300000 });
        const d = K.specAlbumDoc(rows.map(r => ({ ...r })));
        return { html: d.html, n: d.n };
      });
      ok((doc.html.match(/<img/g) || []).length >= 100, 'the HTML of the album has the pictures');
      const pg2 = await ctx.newPage();
      await pg2.setContent(doc.html);
      await pg2.setViewportSize({ width: 794, height: 1123 });
      await pg2.waitForTimeout(500);
      const pageIdx = await pg2.evaluate(() => {
        const ps = [...document.querySelectorAll('.alb-page, .albpage, section, .pg')];
        return ps.length;
      });
      await pg2.evaluate(() => {
        const im = [...document.querySelectorAll('img')][20];
        if (im) im.scrollIntoView({ block: 'center' });
      });
      await pg2.screenshot({ path: path.join(OUT, 'th1-album-page.png') });
      await pg2.close();
      await pg.click('#albSpecOk');
      // «без картинок»: the album at once, no pictures
      const none = await pg.evaluate(async () => {
        const K = window.__kontur;
        const t0 = performance.now();
        const w = await K.openSpecAlbum({ thumbs: false });
        const imgs = (document.querySelector('#albSpecPrev').innerHTML.match(/<img/g) || []).length;
        const ms = performance.now() - t0;
        document.querySelector('#albSpecOk').click();
        return { imgs, ms };
      });
      ok(none.imgs === 0, 'no pictures when asked: ' + none.imgs);
      ok(none.ms < 8000, 'no pictures: at once: ' + none.ms);
      ok(!errs.length, 'page errors: ' + errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
