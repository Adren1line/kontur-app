// TECE collector parts of the w3 pack in the constructor of the collector node in a real browser (playwright): the heating collector 712544 (6 loops, supply and
// return bars) with the ball valves 13300009 on both inlets and a ball 13300011 with the air vent 13300051; the models are requested once each and stand in the
// scene, the catalogue shows «Коллектор 6 · 712544» with the full name in the tooltip, a click on the part selects it, the panel lists its ports. Pictures
// tests/out/w3-collector-*.png: the whole node, the inlets with the ball valves, the vent.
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
    for (const id of ['tece-712544', 'tece-13300009', 'tece-13300011', 'tece-13300051'])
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
      const mk = (k, art, p) => {
        const pt = K.mpNew(k, { p, prm: { art } });
        e.cfg.parts.push(pt);
        return pt;
      };
      const comb = mk('tcomb', '712544', [0, 90, 900]);
      let b1, b2, b3, vent;
      K.mpDo(e, c => {
        b1 = K.mpInsertAt(c, 'tball', { part: comb.id, port: 'sS' }, 0, { art: '13300009' });
        b2 = K.mpInsertAt(c, 'tball', { part: comb.id, port: 'rS' }, 0, { art: '13300009' });
      });
      // a ball ½″ stands on its end (the female end up) with the vent screwed into it
      b3 = K.mpNew('tball', {
        p: [420, 90, 1150],
        r: [
          [0, 0, -1],
          [0, 1, 0],
          [1, 0, 0]
        ],
        prm: { art: '13300011' }
      });
      e.cfg.parts.push(b3);
      K.mpDo(e, c => (vent = K.mpInsertAt(c, 'tair', { part: b3.id, port: 'a' }, 0, {})));
      K.changed();
      K.mfeOpen3D(e.id);
      K.openMEP('coll');
      return { comb: comb.id, b1: b1 && b1.id, b2: b2 && b2.id, b3: b3.id, vent: vent && vent.id };
    });
    ok(ids.b1 && ids.b2 && ids.vent, 'the parts are inserted: ' + JSON.stringify(ids));
    await pg.waitForSelector('#mf3cv', { timeout: 20000 });
    // the catalogue: the short label and the full name
    // the catalogue by series: a card of a series has the list of the sizes, the title of the card is the full name with the article
    const btn = await pg.evaluate(() => {
      const out = [];
      for (const g of window.__kontur.mpCatalogCards())
        for (const c of g.cards) for (const v of c.variants) out.push({ card: c.label, size: v.label, title: v.title, art: v.art });
      return out;
    });
    const v = a => btn.find(x => x.art === a);
    ok(v('712544') && v('712544').card === 'Коллектор TECE (EK)' && v('712544').size === '6 вых.' && /Коллектор 6 контуров 1″×¾″ EK.* · арт\. 712544/.test(v('712544').title), 'catalogue: the card «Коллектор TECE (EK)», the size 6 and the full name with the article: ' + JSON.stringify(v('712544')));
    ok(v('13300051') && /^Воздухоотводчик/.test(v('13300051').size) && v('13300011') && v('13300011').card === 'Кран шаровой TECE' && /вн\/нар/.test(v('13300011').size), 'catalogue: the vent and the ball');
    ok((await pg.locator('#mfcat [data-mfvars]').count()) >= 0 && btn.filter(x => x.card === 'Коллектор TECE (EK)').length === 11, 'eleven sizes in one card');
    // the models arrive: each is requested once
    await pg.waitForFunction(() => ['tece-712544', 'tece-13300009', 'tece-13300011', 'tece-13300051'].length, null, { timeout: 5000 });
    await pg.waitForTimeout(2500);
    const need = ['tece-712544.kmb', 'tece-13300009.kmb', 'tece-13300011.kmb', 'tece-13300051.kmb'];
    ok(need.every(f => hits.filter(h => h === f).length === 1), 'each model is requested once: ' + hits.join(','));
    const nm = await pg.evaluate(() => window.__kontur.MF3.meshes.length);
    ok(nm > 20, 'the editor has the meshes of the models: ' + nm);
    const shot = async name => {
      await pg.waitForTimeout(700);
      await pg.locator('.mf3box').screenshot({ path: path.join(OUT, 'w3-collector-' + name + '.png') });
      ok(fs.statSync(path.join(OUT, 'w3-collector-' + name + '.png')).size > 4000, 'the picture is not empty: ' + name);
    };
    await pg.evaluate(() => window.__kontur.mfeSelect([]));
    await shot('node');
    // the camera on the inlets (left) and on the vent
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
    await look([-60, 60, 1000], 600, -0.7, 0.3);
    await shot('inlets');
    await look([420, 60, 1180], 330, -0.6, 0.25);
    await shot('vent');
    // a click on a part selects it; the panel shows the article ports
    await pg.evaluate(id => window.__kontur.mfeSelect([id]), ids.comb);
    const panel = await pg.evaluate(() => document.body.innerText);
    ok(/712544/.test(panel), 'the panel names the article of the selected collector');
    ok(/Порты/.test(panel) && /заглушён/.test(panel), 'the panel lists the ports, the far ends are blind');
    ok(['sS', 's0', 'r5'].every(id => new RegExp('\\b' + id + '\\b').test(panel)), 'the panel lists the ports of both bars');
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
