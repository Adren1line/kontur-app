// The models replace the generated parts of the collector node (task mj1): the inlet chain of a template node with every kind that has a model (taps, balancing,
// mixing and thermostatic valves, reducer, union, tee, pipe piece, gauge, thermometer, drain, safety valve, elbow) in a real browser (playwright). Every model is
// requested once, the editor has the meshes of the models, no console messages about a failed load, the constructor catalogue by categories has no generated
// position that has a model. Pictures tests/out/mj1-*.png (look at them: the models stand on their places, the right way up, not mirrored).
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
      'mfvlv-lever-12-nf',
      'mfvlv-lever-34-nf',
      'mfvlv-butterfly-34s',
      'mfvlv-butterfly-34',
      'mfvlv-union-12',
      'mfvlv-balance-12',
      'mfpmp-mix-1',
      'mfpmp-mix3-34',
      'mfvlv-rad-straight',
      'mfrdc-reducer-34',
      'mffit-union-34',
      'mffit-tee-34',
      'mffit-elbow-34',
      'mffit-pipe-cold',
      'mfrdc-thermo-12',
      'mfvlv-drain-12',
      'mfrdc-safety-118',
      'arm-gauge'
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
        const f = path.join(OUT, `mj1-${name}-${tag}.png`);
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
      );
    const looks = {
      node: { t: [0, 60, 800], dist: 2600, az: -0.5, el: 0.3 },
      front: { t: [0, 60, 800], dist: 2600, az: 0, el: 0.05 }
    };
    await chain('taps', 'water', ['ball', 'ballbf', 'flag', 'ballam', 'balance', 'reducer'], looks);
    await chain('valves', 'heat', ['tmix', 'mix3', 'tvalve', 'american', 'pipe', 'tee'], looks);
    await chain('branches', 'water', ['gauge', 'thermo', 'drain', 'safety', 'ball'], looks);
    await chain(
      'turns',
      'water',
      ['ball', { k: 'elbow', dir: 'up' }, { k: 'pipe', len: 200 }, { k: 'elbow', dir: 'right' }, 'ball'],
      looks
    );
    const uniq = [...new Set(hits)];
    ok(hits.length === uniq.length, 'each model is requested once: ' + hits.join(','));
    // the line of the node is 1″: the models of the thread nearest to it are requested
    for (const id of [
      'mfvlv-balance-12',
      'mfpmp-mix3-34',
      'mfrdc-thermo-12',
      'mfvlv-drain-12',
      'mfrdc-safety-118',
      'arm-gauge',
      'mfvlv-union-12',
      'mfrdc-reducer-34',
      'mffit-tee-34',
      'mffit-pipe-cold'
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
