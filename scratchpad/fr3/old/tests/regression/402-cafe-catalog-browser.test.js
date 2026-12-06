// v59.110: the catalogue window shows the category «Кафе» with its nine subcategories (a filter under the category button),
// the search finds café models by name, tag and property, every café card gets a thumbnail drawn by the program (at twice the
// size and reduced: no moiré), a double click starts the insertion and a click places the model on the plan.
// Pictures: tests/out/cafe-catalog.png, cafe-catalog-sub.png, cafe-catalog-search.png.
(async () => {
  try {
    const fs = require('fs'), path = require('path'), http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const ROOT = path.join(__dirname, '..', '..'), DIST = path.join(ROOT, 'dist'), OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const pg = await (await b.newContext({ viewport: { width: 1500, height: 950 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      await pg.waitForTimeout(600);
      await pg.evaluate(() => window.__kontur.openCatalog());
      await pg.waitForSelector('#catlist button[data-c="Кафе"]');
      const cnt = async sel => pg.evaluate(s => document.querySelectorAll(s).length, sel);
      // the category and its subcategories
      const catCount = await pg.evaluate(() => +document.querySelector('#catlist button[data-c="Кафе"] .cnt').textContent);
      ok(catCount >= 40, 'category count ' + catCount);
      await pg.click('#catlist button[data-c="Кафе"]');
      const subs = await pg.evaluate(() => [...document.querySelectorAll('#catlist button.sub')].map(b => [b.dataset.s, +b.querySelector('.cnt').textContent]));
      ok(subs.length === 9 && subs.reduce((t, s) => t + s[1], 0) === catCount, 'subcategories ' + JSON.stringify(subs));
      ok(['Стулья', 'Барные стулья', 'Кресла', 'Пуфы', 'Диваны и банкетки', 'Столы'].every(n => subs.some(s => s[0] === n)), 'names');
      ok((await cnt('#catgrid .card')) === catCount, 'all cards of the category');
      // thumbnails: drawn by the program for every card
      await pg.waitForFunction(n => document.querySelectorAll('#catgrid .card .th img').length >= n, catCount, { timeout: 120000 });
      await pg.waitForTimeout(500);
      await pg.screenshot({ path: path.join(OUT, 'cafe-catalog.png') });
      // the filter by subcategory
      await pg.click('#catlist button[data-s="Барные стулья"]');
      ok((await cnt('#catgrid .card')) === subs.find(s => s[0] === 'Барные стулья')[1], 'subcategory filter');
      await pg.screenshot({ path: path.join(OUT, 'cafe-catalog-sub.png') });
      await pg.click('#catlist button[data-s="Столы"]');
      ok((await cnt('#catgrid .card')) === subs.find(s => s[0] === 'Столы')[1], 'tables filter');
      // another category resets the filter
      await pg.click('#catlist button[data-c="Мебель"]');
      ok((await cnt('#catlist button.sub')) === 0 || !(await pg.evaluate(() => document.querySelector('#catlist button.sub.on'))), 'filter reset');
      // search
      await pg.click('#catlist button[data-c="Кафе"]');
      await pg.fill('#catq', 'складной');
      ok((await cnt('#catgrid .card')) === 1, 'search «складной»');
      await pg.screenshot({ path: path.join(OUT, 'cafe-catalog-search.png') });
      await pg.fill('#catq', 'IfcFurniture.TABLE');
      ok((await cnt('#catgrid .card')) >= 12, 'search by IFC class');
      await pg.fill('#catq', 'Барные и высокие');
      ok((await cnt('#catgrid .card')) === 3, 'search by subcategory');
      await pg.fill('#catq', '');
      // thumbnails are real pictures and small (a PNG data URL of 320×240)
      const th = await pg.evaluate(() => [...window.__kontur.ASSETS.values()].filter(a => a.cat === 'Кафе').map(a => [a.id, (a.thumb || '').length]));
      ok(th.every(t => t[1] > 2000 && t[1] < 200000), 'thumbnail sizes ' + JSON.stringify(th.filter(t => !(t[1] > 2000 && t[1] < 200000))));
      // details: the card of a model
      await pg.click('#catgrid .card');
      const det = await pg.evaluate(() => document.querySelector('#catdet').innerText);
      ok(/Габариты [\d\s.,]+ × [\d\s.,]+ × [\d\s.,]+ мм/.test(det) && det.includes('Кафе'), 'details ' + (det.match(/Габариты.*/) || ['?'])[0]);
      // insertion: double click, then a click on the plan
      await pg.dblclick('#catgrid .card');
      await pg.waitForTimeout(300);
      const before = await pg.evaluate(() => window.__kontur.S.ents.filter(e => e.type === 'inst').length);
      const box = await pg.locator('#cv').boundingBox();
      await pg.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await pg.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await pg.waitForTimeout(300);
      const after = await pg.evaluate(() => window.__kontur.S.ents.filter(e => e.type === 'inst' && e.layer === 'Кафе').length);
      ok(after >= 1 && after > 0 && (await pg.evaluate(() => window.__kontur.S.ents.filter(e => e.type === 'inst').length)) === before + 1, 'inserted by click');
      ok(!errs.length, 'page errors: ' + errs.join(' | '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
