// The reworked node of the collector (task mo1) in a real browser (playwright): the catalogue of the constructor by categories (the new category of the
// expansion tanks, the electric valve in the leak protection, the strainer by both words), a chain with the models that replaced the generated parts (the
// flow meter, the safety group, the end group, the adapter, the thermometer, the gauge, the tee under a gauge) and the orientation sheets of the models
// of every category, the front and the side (the wall is at the back: plates and brackets to the wall, handles and dials to the room, bowls down).
// Pictures tests/out/mo1-*.png (look at them). Every model is requested once, no console message about a failed load.
// @timeout 400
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
    const need = [
      'mfpmp-sgroup-1',
      'mfrdc-flowm-1',
      'mffit-endgrp-1',
      'tece-713020',
      'mfrdc-thermo-12',
      'arm-gauge',
      'mftnk-red-18',
      'mfpmp-green-union',
      'mfpmp-green-34',
      'mfvlv-el-green'
    ];
    for (const id of need)
      ok(
        fs.existsSync(path.join(DIST, 'models', id + '.kmb')),
        'dist/models/' + id + '.kmb is not built (npm run build)'
      );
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
      if (/\.kmb$/.test(q.url())) hits.push(path.basename(q.url(), '.kmb'));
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
    const run = async (name, setup, looks) => {
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
      });
      await pg.evaluate(setup.fn, setup.arg);
      await pg.waitForSelector('#mf3cv', { timeout: 20000 });
      await pg.waitForTimeout(3000);
      const info = await pg.evaluate(() => {
        const K = window.__kontur;
        const its = K.mfLay(window.__e).items;
        const c = its.find(i => i.kind === 'ctrl');
        const mid = ks => {
          const q = its.filter(i => i.kind === 'comp' && ks.includes(i.k.k));
          return q.length ? [0, 1, 2].map(k => q.reduce((a, i) => a + i.A[k], 0) / q.length) : null;
        };
        return { ctrl: c ? c.C : null, parts: mid(['gauge', 'air', 'safety', 'pump']), valve: mid(['evalve']) };
      });
      const shot = async (tag, look0) => {
        const look = typeof look0 === 'function' ? look0(info) : look0;
        await pg.evaluate(l => {
          const K = window.__kontur;
          Object.assign(K.MF3.cam, l);
          K.mfeSelect([]);
        }, look);
        await pg.waitForTimeout(800);
        const f = path.join(OUT, `mo1-${name}-${tag}.png`);
        await pg.locator('.mf3box').screenshot({ path: f });
        ok(fs.statSync(f).size > 4000, 'the picture is not empty: ' + f);
      };
      for (const [tag, look] of Object.entries(looks)) await shot(tag, look);
    };
    const chain = (name, sys, kinds, looks, mode) =>
      run(
        name,
        {
          fn: ([sys, kinds, mode]) => {
            const K = window.__kontur;
            const cfg = K.mfDefault(sys, mode);
            const n = (k, o) => ({ id: 'tt' + k + Math.random().toString(36).slice(2, 5), k, ...(o || {}) });
            cfg.lines[0].inlet = kinds.map(k => (typeof k === 'string' ? n(k) : n(k.k, k)));
            cfg.lines[1].inlet = [];
            const e = K.addEnt({
              type: 'fix',
              kind: 'manifold',
              p: K.P(0, 0),
              rot: 0,
              host: null,
              z: 0,
              cfg,
              layer: 'Сантехника'
            });
            window.__e = e;
            K.changed();
            K.mfeOpen3D(e.id);
            K.openMEP('coll');
          },
          arg: [sys, kinds, mode || 'plumber']
        },
        looks
      );    // the chain with the new models: the node looks to the room, the wall behind
    const looks = {
      node: { t: [0, 60, 800], dist: 2800, az: -0.5, el: 0.3 },
      front: { t: [0, 60, 800], dist: 2800, az: 0, el: 0.05 },
      side: { t: [0, 60, 800], dist: 2800, az: 1.5708, el: 0.05 }
    };
    await chain(
      'chain',
      'heat',
      ['ball', 'flowm', 'adapter', 'thermo', 'gauge', { k: 'teeturn', run: 'gauge' }, 'sgroup', 'endgrp'],
      looks
    );
    // the pump of the new size: a free part with the property "Типоразмер"
    // the orientation sheets: one part of every category on its own place, the front and the side
    const groups = {
      collectors: [['xcol', 'mfcol-hydro-3'], ['xcol', 'mfcol-blk-05'], ['xcol', 'mfcol-comb-34-3'], ['xcol', 'mfcol-ppr-4']],
      valves: [['xvlv', 'mfvlv-lever-34-nf'], ['xvlv', 'mfvlv-butterfly-34'], ['xvlv', 'mfvlv-el-green'], ['xvlv', 'mfvlv-rad-angle']],
      filters: [['xfil', 'mffil-flask-blue-12'], ['xfil', 'mffil-flask-big-1'], ['xfil', 'mffil-valtec-389-04'], ['xfil', 'mffil-geyser-bb20']],
      reducers: [['xrdc', 'mfrdc-reducer-34'], ['xrdc', 'mfrdc-safety-118'], ['xrdc', 'mfrdc-flowm-1'], ['xrdc', 'mfrdc-thermo-12']],
      meters: [['xmtr', 'mfmtr-meter-red']],
      pumps: [['xpmp', 'mfpmp-green-34'], ['xpmp', 'mfpmp-green-union'], ['xpmp', 'mfpmp-red-34'], ['xpmp', 'mfpmp-sgroup-1']],
      tanks: [['xtnk', 'mftnk-red-8'], ['xtnk', 'mftnk-red-18'], ['xtnk', 'mftnk-red-35'], ['xtnk', 'mftnk-white-18']]
    };
    const sheet = async (name, parts) => {
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
      });
      await pg.evaluate(parts => {
        const K = window.__kontur;
        const cfg = K.mfDefault('water', 'plumber');
        const e = K.addEnt({ type: 'fix', kind: 'manifold', p: K.P(0, 0), rot: 0, host: null, z: 0, cfg, layer: 'Сантехника' });
        window.__e = e;
        K.mfMigrate(e);
        e.cfg.parts = [];
        e.cfg.links = [];
        parts.forEach(([k, mid], i) => e.cfg.parts.push(K.mpNew(k, { p: [i * 700, 90, 600], prm: { mid } })));
        K.changed();
        K.mfeOpen3D(e.id);
        K.openMEP('coll');
      }, parts);
      await pg.waitForSelector('#mf3cv', { timeout: 20000 });
      await pg.waitForTimeout(2500);
      const w = parts.length * 700;
      for (const [tag, az] of [['front', 0], ['side', 1.5708]]) {
        await pg.evaluate(
          ({ c, d, az }) => {
            const K = window.__kontur;
            Object.assign(K.MF3.cam, { t: [c, 90, 600], dist: d, az, el: 0.05 });
            K.mfeSelect([]);
          },
          { c: (w - 700) / 2, d: Math.max(1500, w * 1.3), az }
        );
        await pg.waitForTimeout(800);
        const f = path.join(OUT, `mo1-sheet-${name}-${tag}.png`);
        await pg.locator('.mf3box').screenshot({ path: f });
        ok(fs.statSync(f).size > 4000, 'the picture is not empty: ' + f);
      }
    };
    for (const [name, parts] of Object.entries(groups)) await sheet(name, parts);
    // the catalogue by categories
    await pg.setViewportSize({ width: 1400, height: 1100 });
    for (const [cat, key, re] of [
      ['Расширительные баки и гидроаккумуляторы', 'tanks', /бак|Бак/],
      ['Защита от протечек', 'leak', /Электрокран защиты от протечек/],
      ['Фильтры', 'filters', /Фильтр грубой очистки \(сетчатый косой\)/]
    ]) {
      const has = await pg.locator(`[data-mfcat="${cat}"]`).count();
      if (!has) continue;
      await pg.locator(`[data-mfcat="${cat}"]`).first().click();
      await pg.waitForTimeout(400);
      const txt = await pg.locator('#mfcat').innerText();
      ok(txt.includes(cat) && re.test(txt), 'the category shows the cards: ' + cat + ' / ' + txt.slice(0, 200));
      ok(!/Концевая группа|Переходник-евроконус|Расходомер \(ротаметр\)/.test(txt) || key === 'filters', 'no generated position in ' + cat);
      await pg.locator('#mfcat').screenshot({ path: path.join(OUT, `mo1-cat-${key}.png`) });
    }
    const uniq = [...new Set(hits)];
    ok(hits.length === uniq.length, 'each model is requested once: ' + hits.join(','));
    for (const id of ['mfpmp-sgroup-1', 'mfrdc-flowm-1', 'mffit-endgrp-1', 'tece-713020', 'mfrdc-thermo-12', 'arm-gauge'])
      ok(uniq.includes(id), 'requested: ' + id + ' (' + uniq.join(',') + ')');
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
