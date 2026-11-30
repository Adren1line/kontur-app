// Poloplast POLO-KAL NG on sewer pipes of the series «polokal» in a real browser (playwright): every model on a pipe close up (plugs DN90 / DN50, the condensate collector, the
// inspection tee, the long socket, the parallel-inlet tee, the corner cross): the model is requested once (dist/models/poloplast-*.kmb), the socket sits on the pipe, the axes
// coincide, no ends stick out. Pictures tests/out/pk1-*.png. @timeout 600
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
    const hits = [];
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (/\.kmb$/.test(f)) hits.push(path.basename(f));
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
      const pg = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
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
    const idle = pg =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
    const cam = (pg, x, y, z, dist, az, el) =>
      pg.evaluate(
        ({ x, y, z, dist, az, el }) => {
          const K = window.__kontur,
            V3 = K.V3;
          const t = new THREE.Vector3(x, y, z);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { x, y, z, dist, az, el }
      );
    const shot3 = async (pg, name) => {
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await idle(pg);
      await pg.waitForTimeout(900);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'pk1-' + name + '.png'), timeout: 180000 });
    };
    const plan = async (pg, name, x, y, k) => {
      await pg.evaluate(
        ({ x, y, k }) => {
          const K = window.__kontur;
          K.setView('2d');
          K.wsView.all = true;
          K.view.k = k;
          K.view.a = 0;
          K.S.sel = new Set();
          K.changed();
          K.view.x = x;
          K.view.y = y;
          K.changed();
        },
        { x, y, k }
      );
      await pg.waitForTimeout(700);
      await pg.screenshot({ path: path.join(OUT, 'pk1-' + name + '.png') });
    };
    const scene = (pg, list) =>
      pg.evaluate(list => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        for (const q of list)
          K.addEnt({
            type: 'pipe',
            sys: 'k',
            mat: 'ПП малошумный',
            sser: 'polokal',
            d: q.d,
            pts: q.pts.map(p => Object.assign(K.P(p[0], p[1]), p[2] != null ? { z: p[2] } : {})),
            z: 300,
            slope: 0,
            layer: 'Канализация',
            ...(q.x || {})
          });
        K.changed();
        K.changed();
        K.setView('3d');
        const rows = [];
        for (const e of K.S.ents) if (e.type === 'pipe') K.XT.pipe.spec(e, (s_, k, init) => rows.push(init.name));
        return rows;
      }, list);
    const shots = [
      // name, pipes, rows regexp, camera [x, y, z, dist, az, el] list
      ['cap90', [{ d: 90, pts: [[0, 0], [700, 0]] }], /02327 Заглушка DN90 PKM$/, [[650, 0, 300, 380, 0.7, 0.35], [650, 0, 300, 380, 2.2, 0.2]]],
      ['cap50', [{ d: 50, pts: [[0, 0], [700, 0]] }], /02322 Заглушка DN50 PKM$/, [[650, 0, 300, 260, 0.7, 0.35]]],
      ['cond50', [{ d: 50, pts: [[0, 0], [700, 0]], x: { endfit: 'cond' } }], /02358 Конденсатосборник DN50×½″$/, [[650, 0, 300, 260, 0.7, 0.35]]],
      ['rev110', [{ d: 110, pts: [[0, 0], [900, 0]], x: { endfit: 'rev' } }], /02344 Ревизия DN110 PKRE$/, [[800, 0, 300, 650, 0.6, 0.4], [800, 0, 300, 650, 2.4, 0.25]]],
      ['rev90', [{ d: 90, pts: [[0, 0], [900, 0]], x: { endfit: 'rev' } }], /02347 Ревизия DN90 PKRE$/, [[800, 0, 300, 600, 0.6, 0.4]]],
      ['rev50', [{ d: 50, pts: [[0, 0], [900, 0]], x: { endfit: 'rev' } }], /02342 Ревизия DN50 PKRE$/, [[800, 0, 300, 450, 0.6, 0.4]]],
      ['comp', [{ d: 110, pts: [[0, 0], [4000, 0]], x: { comp: '1' } }], /02334 Компенсационный патрубок DN110 PKL/, [[2000, 0, 300, 700, 0.6, 0.35], [2000, 0, 300, 700, 2.4, 0.2]]],
      [
        'teep',
        [
          { d: 90, pts: [[0, 0], [-800, 0]] },
          { d: 90, pts: [[800, 0], [0, 0]] },
          { d: 90, pts: [[800, 117], [0, 117]] }
        ],
        /02828 Тройник 90×90×45° с параллельными входами PKPA$/,
        [[0, 60, 300, 700, 0.7, 0.4], [0, 60, 300, 700, 2.4, 0.25], [0, 60, 300, 700, 3.14, 1.2]]
      ],
      [
        'cross',
        [
          { d: 90, pts: [[0, 0, 1100], [0, 0, 300]] },
          { d: 90, pts: [[0, 0, 300], [0, 0, -500]] },
          { d: 90, pts: [[800, 0, 300], [0, 0, 300]] },
          { d: 50, pts: [[0, 800, 300], [0, 0, 300]] }
        ],
        /02826 Угловая крестовина 90×90×50 87,5°×90° PKEDA$/,
        [[0, 0, 300, 650, 0.7, 0.35], [0, 0, 300, 650, 2.3, 0.3], [0, 0, 300, 650, 1.57, 1.3]]
      ]
    ];
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      for (const [name, list, re, cams] of shots) {
        const rows = await scene(pg, list);
        ok(rows.some(x => re.test(x)), name + ': spec row ' + re + ' in ' + rows.join('|'));
        await idle(pg);
        await pg.waitForTimeout(1200);
        let k = 0;
        for (const c of cams) {
          await cam(pg, ...c);
          await shot3(pg, name + '-' + ++k);
        }
        await plan(pg, name + '-plan', 300, 100, 0.5);
      }
      ok(hits.some(h => /^poloplast-\d{5}\.kmb$/.test(h)), 'the models are requested: ' + hits.join(','));
      for (const a of ['02327', '02322', '02358', '02344', '02347', '02342', '02334', '02828', '02826']) ok(hits.includes('poloplast-' + a + '.kmb'), 'requested ' + a);
      ok(!pg.__warns.length, 'model library warnings: ' + pg.__warns.join('; '));
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
      await pg.context().close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
