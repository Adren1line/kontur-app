// Collector node, the scheme mode and the panel of the 3D constructor in a real browser (BUGS-A 3, 9): the table «Состав узла» stays inside the window, the tile
// counts the rows, the outline of the cabinet is the outline of the chosen cabinet, the labels of the scheme do not overlap; the selects, the fields and the
// hints of the right panel of the 3D constructor stay inside the panel, the search field shows its placeholder whole. Pictures tests/out/mf-scheme.png, mf-panel.png.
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
    for (const id of ['tece-77352001', 'tece-77381002'])
      ok(fs.existsSync(path.join(DIST, 'models', id + '.kmb')), 'dist/models/' + id + '.kmb is not built (npm run build)');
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
    const open = async url => {
      const pg = await (await b.newContext({ viewport: { width: 1100, height: 800 } })).newPage();
      pg.__errs = [];
      pg.__warns = [];
      pg.on('pageerror', e => pg.__errs.push(e.message));
      pg.on('console', m => {
        if (/Model library/.test(m.text())) pg.__warns.push(m.text());
      });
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
      await pg.goto(url);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
    await pg.setViewportSize({ width: 1400, height: 900 });
    await pg.evaluate(() => window.__kontur.sample('villa'));
    await pg.evaluate(() => window.__kontur.openMEP('coll'));
    await pg.waitForSelector('#mf3cv', { timeout: 20000 });
    await pg.waitForTimeout(1200);
    // 9. the right panel: nothing is wider than the panel, the list and the fields fill its width
    const panel = async () =>
      pg.evaluate(() => {
        const s = document.getElementById('mf3side');
        const r = s.getBoundingClientRect();
        const over = [...s.querySelectorAll('select, input:not([type=checkbox]), label, p, li, table')]
          .filter(x => x.getBoundingClientRect().right > r.right + 1)
          .map(x => x.tagName + ':' + (x.id || x.className || x.textContent.slice(0, 20)));
        const q = document.getElementById('mfeq');
        return { over, sw: s.scrollWidth, cw: s.clientWidth, selects: [...s.querySelectorAll('select')].map(x => Math.round(x.getBoundingClientRect().width)), q: q.scrollWidth <= q.clientWidth, w: Math.round(r.width) };
      });
    let pn = await panel();
    ok(!pn.over.length && pn.sw <= pn.cw + 1, 'the node panel is inside its width: ' + JSON.stringify(pn));
    ok(pn.selects.length >= 4 && pn.selects.every(w => w > pn.w * 0.8), 'the lists fill the panel: ' + JSON.stringify(pn.selects));
    ok(pn.q, 'the search field shows its placeholder whole');
    await pg.evaluate(() => {
      const K = window.__kontur;
      const e = K.S.ents.find(x => x.id === K.MFE.id);
      K.mfeSelect([e.cfg.parts.find(p => p.k === 'bar').id]);
    });
    pn = await panel();
    ok(!pn.over.length && pn.sw <= pn.cw + 1, 'the panel of a part is inside its width: ' + JSON.stringify(pn));
    await pg.screenshot({ path: path.join(OUT, 'mf-panel.png') });
    // 3. the scheme mode
    await pg.locator('[data-mfmode="scheme"]').click();
    await pg.waitForTimeout(800);
    const sc = await pg.evaluate(() => {
      const K = window.__kontur;
      const e = K.S.ents.find(x => x.id === K.MFE.id);
      const win = document.querySelector('.mepb').getBoundingClientRect();
      const tbl = document.querySelector('.mtbl').getBoundingClientRect();
      const kpi = [...document.querySelectorAll('.kpi')].map(k => k.innerText.replace(/\s+/g, ' '));
      const th = [...document.querySelectorAll('.mtbl th')].map(t => Math.round(t.getBoundingClientRect().right) <= Math.round(win.right));
      const rows = document.querySelectorAll('.mtbl tbody tr').length;
      const cab = e.cfg.parts.find(p => p.k === 'cab');
      const R = document.querySelector('#mfsvg rect');
      const texts = [...document.querySelectorAll('#mfsvg text')].map(t => {
        const b = t.getBBox();
        return { t: t.textContent, x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height };
      });
      let overlap = 0;
      const hit = [];
      for (let i = 0; i < texts.length; i++)
        for (let j = i + 1; j < texts.length; j++) {
          const a = texts[i], b = texts[j];
          if (a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5) {
            overlap++;
            hit.push(a.t + '/' + b.t);
          }
        }
      return {
        tblRight: Math.round(tbl.right), winRight: Math.round(win.right), th, kpi, rows,
        rect: R ? [+R.getAttribute('width'), +R.getAttribute('height')] : null,
        cabArt: cab && cab.prm.art, overlap, hit, nt: texts.length, fs: texts[0] && 1
      };
    });
    ok(sc.tblRight <= sc.winRight && sc.th.every(Boolean), 'the table «Состав узла» is inside the window, the column «Кол-во» too: ' + JSON.stringify(sc));
    ok(sc.rows > 3 && sc.kpi.length === 0, 'the table of the composition has the rows, the tiles that repeat it are gone (' + sc.rows + ')');
    ok(sc.rect && sc.cabArt, 'the cabinet outline is drawn');
    ok(Math.abs(sc.rect[0] / sc.rect[1] - 1.667) < 0.05 || Math.abs(sc.rect[0] / sc.rect[1] - 500 / 618) > 0.05, 'the outline is the chosen cabinet, not 500×618: ' + sc.rect);
    ok(sc.overlap === 0, 'the labels of the scheme do not overlap: ' + sc.hit.join(', '));
    await pg.locator('.mfschem').screenshot({ path: path.join(OUT, 'mf-scheme.png') });
    // the node list in the scheme, other node: the outline follows the chosen cabinet
    await pg.evaluate(() => {
      const K = window.__kontur;
      const e = K.S.ents.find(x => x.id === K.MFE.id);
      K.mpDo(e, c => (c.parts.find(p => p.k === 'cab').prm.art = '77352001'));
    });
    await pg.locator('[data-mfmode="3d"]').click();
    await pg.locator('[data-mfmode="scheme"]').click();
    await pg.waitForTimeout(500);
    const r2 = await pg.evaluate(() => { const R = document.querySelector('#mfsvg rect'); return [+R.getAttribute('width'), +R.getAttribute('height')]; });
    ok(Math.abs(r2[0] / r2[1] - 500 / 618) < 0.02, 'another cabinet — another outline: ' + r2);
    ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '));
    process.exit(0);
  }
})();
