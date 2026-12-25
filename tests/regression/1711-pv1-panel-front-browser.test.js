// pv1 in a real browser (playwright): the «Щит» → «Сборка» tab draws the front of the panel like the owner's sample (wires by phase with the marker sleeves,
// the rails with the end stops, the comb strips, the input block) on the demo projects flat and modern, without page errors; a device dragged in the widened
// drawing lands in the row it is dropped on; the drawing on a sheet goes to the print document and to PDF (tests/out/pv1-sheet.pdf → pv1-pdf.png when pdftoppm is there).
// Pictures: tests/out/pv1-asm-flat.png, pv1-asm-modern.png.
// @timeout 600
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http'),
      cp = require('child_process');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    ok(fs.existsSync(path.join(DIST, 'kontur.html')), 'dist/kontur.html is not built (npm run build)');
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
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const pg = await (await b.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const openPanel = () =>
        pg.evaluate(async () => {
          const bt = [...document.querySelectorAll('#mbar [data-mi]')].find(e => /Сервис/.test(e.textContent));
          bt.hidden = false;
          bt.click();
          await new Promise(r => setTimeout(r, 300));
          const it = [...document.querySelectorAll('#mbmenu *')].find(
            e => e.children.length < 3 && /^Щит…/.test(e.textContent.trim())
          );
          it.click();
          await new Promise(r => setTimeout(r, 800));
          return !!document.querySelector('#pnSvg');
        });
      for (const kind of ['flat', 'modern']) {
        await pg.evaluate(k => window.__kontur.sample(k), kind);
        await pg.waitForTimeout(1200);
        ok(await openPanel(), kind + ': the assembly drawing is open');
        // the lines from below by hand (em5): the devices with a comb stand together
        await pg.selectOption('#pnSide', 'b');
        await pg.waitForTimeout(600);
        const st = await pg.evaluate(() => {
          const s = document.querySelector('#pnSvg');
          return {
            tags: s.querySelectorAll('.pftag').length,
            wires: s.querySelectorAll('.pfwire').length,
            stops: s.querySelectorAll('.pnstop').length,
            comb: [...s.querySelectorAll('.pncomb text')].map(t => t.textContent),
            input: !!s.querySelector('.pnin'),
            brand: [...s.querySelectorAll('text')].some(t => t.textContent.startsWith('ЭМ-'))
          };
        });
        ok(st.wires > 5 && st.tags === st.wires * 2, kind + ': two sleeves a wire: ' + JSON.stringify(st));
        ok(
          st.stops >= 2 && st.comb.includes('1P') && st.input && st.brand,
          kind + ': stops, comb, input, maker: ' + JSON.stringify(st)
        );
        await pg.locator('#pnSvg').screenshot({ path: path.join(OUT, `pv1-asm-${kind}.png`) });
      }
      // the drawing of modern (assembled when the tab opened) on a sheet: the print document and PDF
      const html = await pg.evaluate(async () => {
        const k = window.__kontur;
        const sh = k.addSheet('Щит', { fmt: 'A3', orient: 'port' });
        k.proj().sheets = k.proj().sheets.filter(x => x.id === sh.id);
        if (!k.S.x.panel.mods.length) throw new Error('the panel of modern is assembled');
        k.addImg(sh, { k: 'panel' });
        // the print waits for the pictures of the drawings (imgsReady), as «Печать / PDF» does
        await k.imgsReady();
        return k.setHTML(4);
      });
      ok(html.length > 1000, 'the print document of the sheet');
      const p2 = await pg.context().newPage();
      await p2.setContent(html);
      await p2.waitForTimeout(1500);
      const pdf = path.join(OUT, 'pv1-sheet.pdf');
      await p2.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true });
      ok(fs.statSync(pdf).size > 20000, 'the PDF of the sheet: ' + fs.statSync(pdf).size);
      try {
        cp.execFileSync('pdftoppm', [
          '-png',
          '-r',
          '110',
          '-f',
          '1',
          '-l',
          '1',
          '-singlefile',
          pdf,
          path.join(OUT, 'pv1-pdf')
        ]);
      } catch (e) {
        console.log('pdftoppm is not available: ' + e.message);
      }
      // modern: drag the device of row 2 onto row 1 of the widened drawing
      const drag = await pg.evaluate(() => {
        const s = document.querySelector('#pnSvg');
        const P_ = window.__kontur.S.x.panel;
        const m =
          P_.mods.find(x => x.k === 'mcb1' && (x.g || []).length && x.row === 1) ||
          P_.mods.filter(x => x.k === 'mcb1').slice(-1)[0];
        const g = s.querySelector(`[data-mi="${m.id}"]`);
        const r = g.getBoundingClientRect();
        // the rail of row 1: the first rail rect of the drawing (y — the axis − 17.5)
        const rail = [...s.querySelectorAll('rect')].find(e => e.getAttribute('height') === '35');
        const ctm = s.getScreenCTM();
        const y = (+rail.getAttribute('y') + 17.5) * ctm.d + ctm.f;
        return { id: m.id, x0: r.x + r.width / 2, y0: r.y + r.height / 2, y1: y };
      });
      await pg.mouse.move(drag.x0, drag.y0);
      await pg.mouse.down();
      await pg.mouse.move(drag.x0 + 5, drag.y0 - 20, { steps: 3 });
      await pg.mouse.move(drag.x0 + 5, drag.y1, { steps: 6 });
      await pg.mouse.up();
      await pg.waitForTimeout(500);
      const row = await pg.evaluate(id => window.__kontur.S.x.panel.mods.find(m => m.id === id).row, drag.id);
      ok(row === 0, 'the device dropped on row 1 of the widened drawing is in row 1: ' + row);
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
