// op2 in a real browser (playwright): routes that pass a wall make real holes in its 3D — a duct at 45° in the plan, a duct climbing
// through the wall, a rectangular duct, a sewer pipe with a slope. A ray of three.js along the axis of every pass meets no triangle of
// the wall (the hole goes through along the real axis), a ray beside it does; the wall is rebuilt when the duct turns. Pictures:
// tests/out/op2-holes-3d.png (the wall alone, the routes hidden: the holes), op2-holes-ducts.png (with the routes: the foam ring flush
// with the face), op2-holes-ghost.png (the engineering view), op2-holes-plan.png (the symbols along the axes); no page errors.
// @timeout 600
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
    try {
      const pg = await (await b.newContext({ viewport: { width: 1100, height: 760 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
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
      // a wall 8 m long; the axes of the passes: [from, to] in 3D
      const AX = await pg.evaluate(() => {
        const K = window.__kontur,
          P = K.P;
        K.sample('villa');
        K.S.ents.length = 0;
        K.S.x.lv = null;
        K.S.x.rl = [];
        K.S.x.top = {};
        K.S.x.clip = null;
        K.S.x.cut = { mode: 'off', h: 400 };
        K.S.ceil = 2700;
        const WHITE = { k: 'paint', ral: 'RAL 9010', col: '#f1efe8' };
        const w = K.addEnt({ type: 'wall', a: P(0, 0), b: P(8000, 0), th: 200, h: 2700, z: 0, wt: 'wt_gb', fa: WHITE, fb: WHITE, layer: 'Стены' });
        window.__w = w.id;
        const pz = (x, y, z) => {
          const p = P(x, y);
          if (z != null) p.z = z;
          return p;
        };
        const ax = [];
        const duct = (a, b, o) => {
          const e = K.addEnt({ type: 'duct', shape: 'round', d: 160, z: 2000, sys: 'П1', mat: 'Оцинкованная сталь', layer: 'Вентиляция', pts: [pz(...a), pz(...b)], ...o });
          ax.push([[a[0], a[1], a[2] == null ? e.z : a[2]], [b[0], b[1], b[2] == null ? e.z : b[2]]]);
          return e;
        };
        window.__d = duct([400, -700], [1800, 700]).id; // 45° in the plan
        duct([3000, -1000, 1500], [3000, 1000, 2500]); // climbing through the wall
        duct([4300, -600], [5500, 600], { shape: 'rect', w: 400, hh: 200 }); // rectangular, 45°
        K.addEnt({ type: 'pipe', sys: 'k', d: 110, mat: 'ПП канализационный', pts: [P(7000, -1200), P(7000, 1200)], z: 500, slope: 0.1, layer: 'Канализация', ins: 0 });
        ax.push([[7000, -1200, 500], [7000, 1200, 260]]);
        for (const l of K.S.layers) l.on = true;
        if (K.wsView) K.wsView.all = true;
        K.changed();
        K.setView('2d');
        K.view.k = 0.13;
        K.view.a = 0;
        K.view.x = 4000;
        K.view.y = 0;
        K.render();
        return ax;
      });
      await pg.waitForTimeout(800);
      const cv = await pg.evaluate(() => {
        const r = document.getElementById('cv').getBoundingClientRect();
        return { x: r.left, y: r.top, width: r.width, height: r.height };
      });
      await pg.screenshot({ path: path.join(OUT, 'op2-holes-plan.png'), clip: cv });
      await pg.evaluate(() => window.__kontur.setView('3d'));
      const ready = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 240000 }
        );
      await ready();
      await pg.waitForTimeout(3000);
      // rays of three.js against the 3D of the wall: along every axis — nothing, beside it — the wall
      const rays = AX =>
        pg.evaluate(AX => {
          const K = window.__kontur;
          const o = K.V3.objs.get(window.__w).obj;
          o.updateMatrixWorld(true);
          const meshes = [];
          o.traverse(m => {
            if (m.isMesh && !(m.userData && m.userData.edge)) meshes.push(m);
          });
          const cast = (a, b) => {
            const A = new THREE.Vector3(...a),
              B = new THREE.Vector3(...b);
            const rc = new THREE.Raycaster(A, B.clone().sub(A).normalize(), 0, A.distanceTo(B));
            for (const m of meshes) if (m.material) m.material.side = THREE.DoubleSide;
            return rc.intersectObjects(meshes, false).length;
          };
          return AX.map(([a, b]) => ({ axis: cast(a, b), beside: cast([a[0] + 350, a[1], a[2]], [b[0] + 350, b[1], b[2]]) }));
        }, AX);
      const R = await rays(AX);
      R.forEach((r, i) => {
        ok(r.axis === 0, `pass ${i}: the hole goes through along the axis of the route (${r.axis} hits)`);
        ok(r.beside >= 2, `pass ${i}: beside the hole the wall is whole (${r.beside} hits)`);
      });
      const cam = (t, c) =>
        pg.evaluate(
          ([t, c]) => {
            const K = window.__kontur;
            K.V3.ctl.target.set(...t);
            K.V3.cam.position.set(...c);
            K.V3.ctl.update && K.V3.ctl.update();
            K.req3();
          },
          [t, c]
        );
      const shot = async name => {
        await pg.waitForTimeout(1500);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, name), timeout: 180000 });
      };
      await cam([4000, 0, 1500], [3200, -5200, 3000]);
      await shot('op2-holes-ducts.png');
      // the routes hidden: the holes themselves
      await pg.evaluate(() => {
        const K = window.__kontur;
        for (const l of K.S.layers) if (['Вентиляция', 'Канализация'].includes(l.name)) l.on = false;
        K.changed();
      });
      await ready();
      await shot('op2-holes-3d.png');
      // turning the duct moves its hole: the old axis is closed, the new one is clear
      const moved = await pg.evaluate(() => {
        const K = window.__kontur;
        for (const l of K.S.layers) l.on = true;
        const d = K.byId(window.__d);
        d.pts = [K.P(1100, -700), K.P(1100, 700)];
        K.changed();
        return [[1100, -700, 2000], [1100, 700, 2000]];
      });
      await ready();
      await pg.waitForTimeout(1500);
      const R2 = await rays([AX[0], moved]);
      ok(R2[0].axis >= 2, 'the old hole is closed after the duct turned: ' + R2[0].axis);
      ok(R2[1].axis === 0, 'the new hole is on the new axis: ' + R2[1].axis);
      await pg.evaluate(() => document.getElementById('bNV').click());
      await ready();
      await pg.waitForTimeout(1500);
      await cam([4000, 0, 1500], [3200, -5200, 3000]);
      await shot('op2-holes-ghost.png');
      ok(!errs.length, 'page errors: ' + errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
