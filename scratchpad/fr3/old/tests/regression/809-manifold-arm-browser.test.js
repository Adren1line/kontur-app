// Armature models of the collector node in a real browser (playwright): the leak variant of the water node (owner mode) with the Neptun electric valves, the Neptun
// Base module on the wall and the sensor on the floor, the meter, the check valve, the filters, and a node with the gauge, the air vent, the safety valve and the pump
// of the inlet chain. Every model is requested once, the editor has the meshes of the models, no console messages about a failed load. Pictures tests/out/arm-*.png
// (look at them: the models stand on their places, the drive is on top, the module is on the wall, the sensor is on the floor).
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
    const need = [
      'neptun-profi-12',
      'neptun-profi-34',
      'neptun-base-ctrl',
      'neptun-base-sens',
      'arm-meter-12',
      'arm-check-1',
      'arm-check-34',
      'arm-filter-34',
      'arm-filter-1',
      'arm-flush-34',
      'arm-pump-1',
      'arm-gauge',
      'arm-air-12',
      'mfrdc-safety-118'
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
    const variant = process.env.ARM_VARIANT || 'both';
    const run = async (name, setup, looks) => {
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
      });
      await pg.evaluate(setup);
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
        const f = path.join(OUT, `arm-${name}-${tag}.png`);
        await pg.locator('.mf3box').screenshot({ path: f });
        ok(fs.statSync(f).size > 4000, 'the picture is not empty: ' + f);
      };
      for (const [tag, look] of Object.entries(looks)) await shot(tag, look);
    };
    await run(
      'leak',
      () => {
        const K = window.__kontur;
        const cfg = K.mfDefault('water', 'owner');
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
      {
        node: { t: [0, 60, 800], dist: 1900, az: -0.5, el: 0.3 },
        front: { t: [0, 60, 800], dist: 1900, az: 0, el: 0.05 },
        low: { t: [0, 60, 100], dist: 1500, az: -0.6, el: 0.4 },
        ctrl: info => ({ t: info.ctrl, dist: 450, az: -0.5, el: 0.2 })
      }
    );
    await run(
      'chain',
      () => {
        const K = window.__kontur;
        const cfg = K.mfDefault('water', 'plumber');
        const n = (k, o) => ({ id: 'tt' + k + Math.random().toString(36).slice(2, 5), k, ...(o || {}) });
        cfg.lines[0].inlet = [n('ball'), n('filter'), n('gauge'), n('air'), n('safety'), n('pump'), n('check')];
        cfg.lines[1].inlet = [n('ball'), n('flush'), n('meter'), n('evalve')];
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
      {
        node: { t: [0, 60, 800], dist: 2200, az: -0.5, el: 0.3 },
        front: { t: [0, 60, 800], dist: 2200, az: 0, el: 0.05 },
        parts: info => ({ t: info.parts, dist: 650, az: -0.5, el: 0.3 }),
        valves: info => ({ t: info.valve, dist: 500, az: -0.7, el: 0.25 })
      }
    );
    const uniq = [...new Set(hits)];
    ok(hits.length === uniq.length, 'each model is requested once: ' + hits.join(','));
    for (const id of [
      'neptun-profi-34',
      'neptun-base-ctrl',
      'neptun-base-sens',
      'arm-meter-12',
      'arm-pump-1',
      'arm-gauge',
      'arm-air-12',
      'mfrdc-safety-118',
      'arm-flush-34',
      'arm-filter-1'
    ])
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
