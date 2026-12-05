// Parts of the owner's archive in the constructor of the collector node in a real browser (playwright): the catalogue by categories (the pictures of every category that
// got new items: tests/out/mfx-cat-*.png), a size of the card chosen in the list arms the insertion and a click in the 3D puts the part, a collector block 8 outlets
// with a comb 1″×¾″, a valve and a flask 1″ on it, a Гейзер filter, a tank, a pump and a hydraulic collector stand in the scene (each model is requested once, the
// pictures tests/out/mfx-node.png, mfx-block.png, mfx-chain.png, mfx-tank-pump.png).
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
    for (const id of ['mfcol-blk-08', 'mfcol-comb-1-4', 'mfvlv-butterfly-1', 'mffil-flask-big-1', 'mffil-geyser-bb20', 'mftnk-red-18', 'mfpmp-blue-1', 'mfcol-hydro-3'])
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
    const hits = [];
    const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
    pg.on('request', q => {
      if (/\.kmb$/.test(q.url())) hits.push(path.basename(q.url()));
    });
    await pg.setViewportSize({ width: 1400, height: 900 });
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
    });
    const ids = await pg.evaluate(() => {
      const K = window.__kontur;
      const cfg = K.mfDefault('ufh', 'plumber');
      cfg.cab = 'none';
      const e = K.addEnt({ type: 'fix', kind: 'manifold', p: K.P(0, 0), rot: 0, host: null, z: 0, cfg, layer: 'Сантехника' });
      window.__e = e;
      K.mfMigrate(e);
      e.cfg.parts = [];
      e.cfg.links = [];
      const mk = (k, mid, p) => {
        const pt = K.mpNew(k, { p, prm: { mid } });
        e.cfg.parts.push(pt);
        return pt;
      };
      const blk = mk('xcol', 'mfcol-blk-08', [0, 90, 900]);
      const comb = mk('xcol', 'mfcol-comb-1-4', [900, 90, 1000]);
      let v, f;
      K.mpDo(e, c => {
        v = K.mpInsertAt(c, 'xvlv', { part: comb.id, port: 'S' }, 0, { mid: 'mfvlv-butterfly-1' });
      });
      K.mpDo(e, c => {
        const used = c.links.flatMap(l => [l.a, l.b]).filter(x => x.part === v.id).map(x => x.port);
        const q = K.mpPorts(v).find(x => !used.includes(x.id));
        f = K.mpInsertAt(c, 'xfil', { part: v.id, port: q.id }, 0, { mid: 'mffil-flask-big-1' });
      });
      const gey = mk('xfil', 'mffil-geyser-bb20', [-1100, 90, 1000]);
      const tank = mk('xtnk', 'mftnk-red-18', [-1700, 90, 700]);
      const pump = mk('xpmp', 'mfpmp-blue-1', [-600, 90, 300]);
      const hyd = mk('xcol', 'mfcol-hydro-3', [1500, 90, 300]);
      K.changed();
      K.mfeOpen3D(e.id);
      K.openMEP('coll');
      return { blk: blk.id, comb: comb.id, v: v && v.id, f: f && f.id, gey: gey.id, tank: tank.id, pump: pump.id, hyd: hyd.id };
    });
    ok(ids.v && ids.f, 'the parts are inserted: ' + JSON.stringify(ids));
    await pg.waitForSelector('#mf3cv', { timeout: 20000 });
    // the catalogue by categories: every category that got items is opened and photographed
    const cats = [
      ['Коллекторы и гребёнки', 'collectors'],
      ['Краны и вентили', 'valves'],
      ['Фильтры и водоподготовка', 'filters'],
      ['Редукторы, манометры, термометры', 'reducers'],
      ['Счётчики', 'meters'],
      ['Насосы и смесительные узлы', 'pumps-tanks'],
      ['Фитинги и переходы', 'fittings']
    ];
    await pg.setViewportSize({ width: 1400, height: 1100 });
    for (const [cat, key] of cats) {
      if ((await pg.evaluate(() => window.__kontur.MFE && window.__kontur.MFE.cat)) !== cat) await pg.locator(`[data-mfcat="${cat}"]`).first().click();
      await pg.waitForTimeout(300);
      const txt = await pg.locator('#mfcat').innerText();
      ok(txt.includes(cat), 'the category is listed: ' + cat);
      await pg.locator('#mfcat').screenshot({ path: path.join(OUT, `mfx-cat-${key}.png`) });
      ok(fs.statSync(path.join(OUT, `mfx-cat-${key}.png`)).size > 3000, 'catalogue picture: ' + key);
      if (key === 'collectors') {
        ok(/Коллектор блочный с расходомерами/.test(txt) && /Гребёнка с вентилями/.test(txt) && /Коллектор гидравлический/.test(txt), 'collectors: the cards of the archive');
        ok(await pg.locator('[data-mfvars]').filter({ has: pg.locator('option', { hasText: '12 вых.' }) }).count(), 'the card of the blocks lists 2…12');
      }
      if (key === 'filters') ok(/Фильтр-колба/.test(txt) && /Фильтр промывной/.test(txt) && /Фильтр магистральный/.test(txt), 'filters: flasks, flushing, mains');
      if (key === 'pumps-tanks') ok(/Насос циркуляционный/.test(txt), 'pumps (the tanks have their own category since v59.142)');
    }
    // a size chosen in the list arms the insertion; a click in the 3D puts the part with the model id
    if (!(await pg.locator('[data-mfvars]').count()) || (await pg.evaluate(() => window.__kontur.MFE.cat)) !== 'Коллекторы и гребёнки') await pg.locator(`[data-mfcat="Коллекторы и гребёнки"]`).first().click();
    const before = await pg.evaluate(() => window.__e.cfg.parts.length);
    const sel = pg.locator('[aria-label="Типоразмер: Коллектор блочный с расходомерами"]');
    await sel.selectOption({ label: '3 вых.' });
    await pg.locator('.mfx-cat .mfx-card, .mfx-cat button').filter({ hasText: /^Коллектор блочный с расходомерами$/ }).first().click().catch(() => {});
    await pg.waitForTimeout(200);
    const box = await pg.locator('#mf3cv').boundingBox();
    await pg.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.85);
    await pg.waitForTimeout(500);
    const added = await pg.evaluate(() => window.__e.cfg.parts.slice(-1)[0]);
    ok((await pg.evaluate(() => window.__e.cfg.parts.length)) === before + 1 && added.k === 'xcol' && added.prm.mid === 'mfcol-blk-03', 'the size from the list is inserted by a click: ' + JSON.stringify(added && added.prm));
    await pg.evaluate(id => { const c = window.__e.cfg; c.parts = c.parts.filter(x => x.id !== id); window.__kontur.changed(); }, added.id);
    await pg.keyboard.press('Escape');
    // the models arrive: each is requested once
    await pg.waitForTimeout(3500);
    const need = ['mfcol-blk-08', 'mfcol-comb-1-4', 'mfvlv-butterfly-1', 'mffil-flask-big-1', 'mffil-geyser-bb20', 'mftnk-red-18', 'mfpmp-blue-1', 'mfcol-hydro-3'].map(x => x + '.kmb');
    ok(need.every(f => hits.filter(h => h === f).length === 1), 'each model is requested once: ' + hits.join(','));
    const shot = async name => {
      await pg.waitForTimeout(700);
      await pg.locator('.mf3box').screenshot({ path: path.join(OUT, 'mfx-' + name + '.png') });
      ok(fs.statSync(path.join(OUT, 'mfx-' + name + '.png')).size > 4000, 'the picture is not empty: ' + name);
    };
    const look = async (t, dist, az, el) => {
      await pg.evaluate(
        ({ t, dist, az, el }) => {
          const K = window.__kontur;
          Object.assign(K.MF3.cam, { t, dist, az, el });
          K.mfeSelect([]);
        },
        { t, dist, az, el }
      );
    };
    await look([100, 90, 700], 2600, -0.5, 0.35);
    await shot('node');
    await look([200, 60, 800], 900, -0.6, 0.25);
    await shot('block');
    await look([1100, 60, 1000], 800, -0.7, 0.3);
    await shot('chain');
    await look([-1400, 60, 800], 1700, -0.5, 0.3);
    await shot('tank-pump');
    await look([-600, 60, 380], 700, -0.5, 0.3);
    await shot('pump');
    await look([1500, 60, 380], 900, -0.5, 0.3);
    await shot('hydro');
    await pg.evaluate(id => window.__kontur.mfeSelect([id]), ids.blk);
    await pg.waitForTimeout(400);
    const panel = await pg.evaluate(() => document.body.innerText);
    fs.writeFileSync('/tmp/panel.txt', panel);
    ok(/Коллектор блочный 8 выходов/.test(panel) || /Коллектор 8 вых/.test(panel), 'the panel names the selected block');
    ok(/Порты/.test(panel) && ['sS', 's0', 'r7'].every(id => new RegExp('\\b' + id + '\\b').test(panel)), 'the panel lists the ports of both bars');
    ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
    ok(!pg.__warns.length, 'no message when the models are loaded');
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
