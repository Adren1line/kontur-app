// The fixing of the sewer in a real browser (playwright): the clamps hang on threaded rods under the slab (compare with REF-clamps-rods.jpg), along a wall the nut socket looks to the wall, the riser
// is fixed to its wall, the clamps are switched off. Pictures tests/out/cl1-*.png (ceiling, wall, riser, off). @timeout 900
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
    let PREF = 'pk1-';
    const shot3 = async (pg, name) => {
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await idle(pg);
      await pg.waitForTimeout(900);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PREF + name + '.png'), timeout: 180000 });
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
      await pg.screenshot({ path: path.join(OUT, PREF + name + '.png') });
    };

    const scene = (pg, fn) =>
      pg.evaluate(fn => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const W = (x0, y0, x1, y1) =>
          K.addEnt({
            type: 'wall',
            a: K.P(x0, y0),
            b: K.P(x1, y1),
            th: 200,
            h: 2700,
            z: 0,
            wt: K.S.wtypes[0].id,
            layer: 'Стены'
          });
        const PI = (d, pts, x) =>
          K.addEnt({
            type: 'pipe',
            sys: 'k',
            mat: 'ПП малошумный',
            sser: 'polokal',
            d,
            pts: pts.map(p => K.P(p[0], p[1])),
            z: 300,
            slope: 0,
            layer: 'Канализация',
            ...(x || {})
          });
        delete K.S.x.clamps;
        // eslint-disable-next-line no-new-func
        new Function('K', 'W', 'PI', fn)(K, W, PI);
        K.changed();
        K.changed();
        K.setView('3d');
        const rows = [];
        for (const e of K.S.ents) if (e.type === 'pipe') K.XT.pipe.spec(e, (s_, k, init) => rows.push(init.name));
        return rows;
      }, fn);
    const CEIL = `
      W(-600, -600, 4600, -600); W(4600, -600, 4600, 3600); W(4600, 3600, -600, 3600); W(-600, 3600, -600, -600);
      K.addEnt({ type: 'slab', role: 'ceil', name: 'Плита потолка', th: 200, z: 2800, pts: [K.P(-700,-700), K.P(4700,-700), K.P(4700,3700), K.P(-700,3700)], layer: 'Перекрытия' });
      PI(110, [[200, 1200], [3200, 1200], [3200, 2600]], { z: 2250 });
      PI(50, [[1600, 1200], [1600, 200]], { z: 2250 });
    `;
    const shots = [
      [
        'ceiling',
        CEIL,
        /Шпилька резьбовая M8.*хлыст 1 м/,
        [
          [1700, 1300, 2300, 1500, 0.5, -0.3],
          [1700, 1300, 2300, 1100, 2.4, -0.2]
        ]
      ],
      [
        'wall',
        'W(-600, 0, 4600, 0); PI(110, [[200, 250], [3200, 250]], { z: 1200 }); PI(50, [[500, 480], [1300, 480]], { z: 700, sat: "wall" });',
        /Шпилька-шуруп/,
        [
          [1700, 250, 1200, 1200, 2.3, 0.35],
          [1700, 250, 1200, 600, 3.5, 0.1]
        ]
      ],
      [
        'riser',
        'W(-600, 100, 4600, 100); K.addEnt({ type: "fix", kind: "riserK", p: K.P(1000, 0), rot: 0, z: 0, cfg: Object.assign(K.FIXK.riserK.cfg(), { top: 2700, rev: 0, sser: "polokal", y: 140, tees: [{ z: 1500, dn: 110, ang: 90, dir: "front" }] }), layer: "Сантехника" });',
        null,
        [
          [1000, -140, 1500, 1400, 0.7, 0.15],
          [1000, -140, 1500, 700, 5.6, 0.1]
        ]
      ],
      [
        'off',
        CEIL.replace('PI(110', 'K.S.x.clamps = { on: false }; PI(110'),
        null,
        [[1700, 1300, 2300, 1500, 0.5, -0.3]]
      ]
    ];
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      PREF = 'cl1-';
      for (const [name, fn, re, cams] of shots) {
        const rows = await scene(pg, fn);
        if (re)
          ok(
            rows.some(x => re.test(x)),
            name + ': spec row ' + re + ' in ' + rows.join('|')
          );
        if (name === 'off')
          ok(!rows.some(x => /Шпилька|Анкер|POLO-CLIP|Хомут/.test(x)), 'off: no clamp rows: ' + rows.join('|'));
        await idle(pg);
        await pg.waitForTimeout(1200);
        let k = 0;
        for (const c of cams) {
          await cam(pg, ...c);
          await shot3(pg, name + '-' + ++k);
        }
      }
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
