// Standard sewer fittings in a real browser (playwright): a bathroom (sink, bath, WC, riser DN110) laid by the generator, a 90° turn of 2×45°, a DN50 branch into a DN110 run
// through a 45° tee: plan and 3D close up. Pictures tests/out/w2-*.png. @timeout 400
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
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'w2-' + name + '.png'), timeout: 180000 });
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
      await pg.screenshot({ path: path.join(OUT, 'w2-' + name + '.png') });
    };
    const bath = pg =>
      pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const W = (ax, ay, bx, by) =>
          K.addEnt({
            type: 'wall',
            a: K.P(ax, ay),
            b: K.P(bx, by),
            th: 200,
            h: 2700,
            z: 0,
            wt: K.S.wtypes[0].id,
            layer: 'Стены'
          });
        W(0, 0, 2400, 0);
        W(2400, 0, 2400, 2000);
        W(2400, 2000, 0, 2000);
        W(0, 2000, 0, 0);
        const F = (kind, x, y, rot) =>
          K.addEnt({ type: 'fix', kind, p: K.P(x, y), rot, cfg: K.FIXK[kind].cfg(), layer: 'Сантехника' });
        F('bath', 950, 1900, 0);
        F('wcfloor', 2150, 1900, 0);
        F('riserK', 2200, 100, Math.PI);
        F('sink', 800, 100, Math.PI);
        K.changed();
        const r = K.sewerGenerate();
        for (let i = K.S.ents.length - 1; i >= 0; i--)
          if (K.S.ents[i].type === 'wall' || K.S.ents[i].kind === 'riserK') K.S.ents.splice(i, 1);
        K.changed();
        K.setView('3d');
        const rows = [];
        for (const e of K.S.ents) if (e.type === 'pipe') K.XT.pipe.spec(e, (s_, k, init) => rows.push(init.name));
        return { n: r.pipes.length, rows };
      });
    const manual = (pg, which) =>
      pg.evaluate(w => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        const pipe = (d, pts) =>
          K.addEnt({
            type: 'pipe',
            sys: 'k',
            mat: 'ПП серый (внутренняя)',
            d,
            pts: pts.map(p => K.P(p[0], p[1])),
            z: 300,
            slope: 0.03,
            layer: 'Канализация'
          });
        if (w === 'turn')
          pipe(50, [
            [0, 0],
            [900, 0],
            [900, 900]
          ]);
        else {
          pipe(110, [
            [0, 0],
            [2400, 0]
          ]);
          pipe(50, [
            [1900, 700],
            [1200, 0]
          ]);
        }
        K.changed();
        K.changed();
        K.setView('3d');
        const rows = [];
        for (const e of K.S.ents) if (e.type === 'pipe') K.XT.pipe.spec(e, (s_, k, init) => rows.push(init.name));
        return rows;
      }, which);
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      const r = await bath(pg);
      ok(r.n >= 3, 'sewer laid: ' + r.n);
      ok(
        r.rows.some(x => /^Труба ПП канализационная DN(50|110)×\d+$/.test(x)),
        'pipes by stock lengths: ' + r.rows.join('|')
      );
      ok(
        r.rows.some(x => /^Отвод ПП DN50 45°$/.test(x)),
        'elbows 45: ' + r.rows.join('|')
      );
      ok(
        r.rows.some(x => /^Тройник ПП DN/.test(x)),
        'tees: ' + r.rows.join('|')
      );
      await idle(pg);
      await pg.waitForTimeout(1500);
      await plan(pg, 'bath-plan', 1200, 1000, 0.19);
      await plan(pg, 'bath-plan-riser', 1700, 350, 0.55);
      await cam(pg, 1500, 1000, 300, 2600, 0.5, 0.9);
      await shot3(pg, 'bath-3d');
      await cam(pg, 1900, 400, 200, 1100, 0.9, 0.7);
      await shot3(pg, 'bath-3d-near');
      const r2 = await manual(pg, 'turn');
      ok(r2.filter(x => /Отвод ПП DN50 45°/.test(x)).length === 2, 'turn: 2×45: ' + r2.join('|'));
      await idle(pg);
      await plan(pg, 'turn-plan', 450, 450, 0.3);
      await cam(pg, 800, 150, 250, 900, 0.5, 0.8);
      await shot3(pg, 'turn-3d');
      const r3 = await manual(pg, 'tee');
      ok(
        r3.some(x => /^Тройник ПП DN110×50 45°$/.test(x)),
        'tee: ' + r3.join('|')
      );
      await idle(pg);
      await plan(pg, 'tee-plan', 1300, 300, 0.3);
      await cam(pg, 1250, 250, 250, 1400, 0.5, 0.8);
      await shot3(pg, 'tee-3d');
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
