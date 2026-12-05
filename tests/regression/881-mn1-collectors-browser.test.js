// The collectors and the bushings of the archive (task mn1) in a real browser (playwright): the catalogue of the constructor by categories (pictures
// tests/out/mn1-cat-*.png), a node with the black collector of the boiler room, the brass comb, the PPR collector, the nipples, couplings, reducers, plugs and a tee
// with a plug on the run (pictures tests/out/mn1-node.png, mn1-black.png, mn1-comb.png, mn1-ppr.png, mn1-fittings.png). Each model is requested once, no console
// message about a failed load.
// @timeout 300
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
    const need = ['mfcol-sep-6', 'mfcol-brass-7', 'mfcol-ppr-4', 'mffit-nipple-34-126', 'mffit-coupling-34-90', 'mffit-adapter-100', 'mffit-cap-12-135', 'mffit-tee-12'];
    for (const id of need) ok(fs.existsSync(path.join(DIST, 'models', id + '.kmb')), 'dist/models/' + id + '.kmb is not built (npm run build)');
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
    const pg = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
    const errs = [],
      warns = [],
      hits = [];
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('console', m => {
      if (/Model library/.test(m.text())) warns.push(m.text());
    });
    pg.on('request', q => {
      if (/\.kmb$/.test(q.url())) hits.push(path.basename(q.url()));
    });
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
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
    });
    const ids = await pg.evaluate(() => {
      const K = window.__kontur;
      const cfg = K.mfDefault('water', 'plumber');
      const e = K.addEnt({ type: 'fix', kind: 'manifold', p: K.P(0, 0), rot: 0, host: null, z: 0, cfg, layer: 'Сантехника' });
      window.__e = e;
      K.mfMigrate(e);
      e.cfg.parts = [];
      e.cfg.links = [];
      const mk = (k, p, prm) => {
        const pt = K.mpNew(k, { p, prm: prm || {} });
        e.cfg.parts.push(pt);
        return pt.id;
      };
      const o = {
        black: mk('xcol', [0, 90, 900], { mid: 'mfcol-sep-6' }),
        comb: mk('xcol', [1300, 90, 900], { mid: 'mfcol-brass-7' }),
        ppr: mk('xcol', [2300, 90, 900], { mid: 'mfcol-ppr-4' }),
        nip: mk('nipple', [0, 90, 300], { dn: '3/4″' }),
        cpl: mk('coupling', [120, 90, 300], { dn: '3/4″' }),
        red: mk('reduce', [250, 90, 300], { dn: '3/4″', dn2: '1″' }),
        red2: mk('reduce', [420, 90, 300], { dn: '1″', dn2: '3/4″' }),
        cap: mk('cap', [600, 90, 300], { dn: '1/2″' }),
        tt: mk('teeturn', [800, 90, 300], { dn: '1/2″', run: 'cap' }),
        tg: mk('teeturn', [1000, 90, 300], { dn: '1/2″', run: 'gauge' })
      };
      K.changed();
      K.mfeOpen3D(e.id);
      K.openMEP('coll');
      return o;
    });
    await pg.waitForSelector('#mf3cv', { timeout: 20000 });
    // the catalogue by categories
    await pg.setViewportSize({ width: 1400, height: 1100 });
    for (const [cat, key, re] of [
      ['Коллекторы и гребёнки', 'collectors', /Коллектор чёрный \(котельная\)[\s\S]*Гребёнка латунная[\s\S]*Коллектор ППР с вентилями|Гребёнка латунная|Коллектор чёрный/],
      ['Фитинги и переходы', 'fittings', /Ниппель резьбовой[\s\S]*Муфта резьбовая|Заглушка резьбовая/]
    ]) {
      if ((await pg.evaluate(() => window.__kontur.MFE && window.__kontur.MFE.cat)) !== cat) await pg.locator(`[data-mfcat="${cat}"]`).first().click();
      await pg.waitForTimeout(300);
      const txt = await pg.locator('#mfcat').innerText();
      ok(txt.includes(cat) && re.test(txt), 'the category shows the new cards: ' + cat + ' / ' + txt.slice(0, 200));
      await pg.locator('#mfcat').screenshot({ path: path.join(OUT, `mn1-cat-${key}.png`) });
      ok(fs.statSync(path.join(OUT, `mn1-cat-${key}.png`)).size > 3000, 'catalogue picture: ' + key);
      if (key === 'fittings') ok(!/Ниппель \(бочонок\)|Переход \(редукция резьбы\)/.test(txt), 'no generated nipple / reducer position');
    }
    await pg.waitForTimeout(3500);
    const uniq = [...new Set(hits)];
    ok(hits.length === uniq.length, 'each model is requested once: ' + hits.join(','));
    for (const id of need) ok(uniq.includes(id + '.kmb') || uniq.includes(id), 'requested: ' + id + ' (' + uniq.join(',') + ')');
    const shot = async name => {
      await pg.waitForTimeout(800);
      const f = path.join(OUT, 'mn1-' + name + '.png');
      await pg.locator('.mf3box').screenshot({ path: f });
      ok(fs.statSync(f).size > 4000, 'the picture is not empty: ' + name);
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
    await look([1100, 90, 600], 4200, -0.5, 0.35);
    await shot('node');
    await look([400, 90, 950], 1500, -0.5, 0.3);
    await shot('black');
    await look([1500, 90, 950], 1000, -0.6, 0.3);
    await shot('comb');
    await look([2300, 90, 800], 500, -0.5, 0.3);
    await shot('ppr');
    await look([550, 90, 300], 1300, -0.5, 0.3);
    await shot('fittings');
    const info = await pg.evaluate(() => {
      const K = window.__kontur;
      return K.mfLay(window.__e).items.filter(i => i.kind === 'comp' || i.turn).map(i => i.k.k);
    });
    ok(['nipple', 'coupling', 'reduce', 'cap', 'teeturn'].every(k => info.includes(k)), 'the kinds are in the layout: ' + info);
    ok(!errs.length, 'page errors: ' + errs.join('; '));
    ok(!warns.length, 'no message about a failed load: ' + warns.join('; '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
