// Wall panels in a real browser (playwright): bamboo panels on glue (vertical) on side A and PVC on battens (horizontal) on side B of the wall
// with openings of the flat sample; pictures tests/out/wp1-*.png (wide and close, plan); no page errors.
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
    const BEFORE = false;
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    const PRE = 'wp1-';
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
    try {
      const pg = await (await b.newContext({ viewport: { width: 900, height: 700 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const idle = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 300000 }
        );
      const cam = (x, y, z, dist, az, el) =>
        pg.evaluate(
          ({ x, y, z, dist, az, el }) => {
            const K = window.__kontur,
              V3 = K.V3;
            const t = new THREE.Vector3(x, y, z);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, dist);
            V3.cam.up.set(0, 0, 1);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { x, y, z, dist, az, el }
        );
      const shot = async name => {
        await pg.waitForTimeout(700);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      const tvVis = v =>
        pg.evaluate(v => {
          window.__kontur.V3.scene.traverse(m => {
            const p = m.userData && m.userData.part;
            if (p && /^(Телевизор|Экран|Корпус \(задняя)/.test(p)) m.visible = v;
          });
          window.__kontur.req3();
        }, v);
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('flat');
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(2000);
      // the wall with the most openings: bamboo panels (glue, vertical) on side A, PVC on battens (horizontal) on side B
      const info = await pg.evaluate(() => {
        const K = window.__kontur;
        const ws = K.S.ents.filter(e => e.type === 'wall');
        const ops = w => K.S.ents.filter(e => (e.type === 'window' || e.type === 'door') && e.host === w.id);
        const len = w => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
        // a long wall with openings that leave most of it solid
        const w = ws
          .filter(w => len(w) > 3500 && ops(w).length && ops(w).reduce((a, e) => a + e.w, 0) < len(w) * 0.45)
          .sort((p, q) => len(q) - len(p))[0];
        const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
        const z = (side, x) => Object.assign({ id: 'wp' + side, side, k: 'wpanel', x0: 0, x1: L, z0: 0, z1: w.h, mount: 'surface', col: '#c9a56b', joint: 'none' }, x);
        w.zones = [z(1, { sys: 'bamboo-dr-5', orient: 'v', th: 5 }), z(-1, { sys: 'pvc-fineber', orient: 'h', th: 8, bt: 20, pw: 3000, ph: 250, pg: 0 })];
        K.changed();
        const n = { x: (w.b.y - w.a.y) / L, y: -(w.b.x - w.a.x) / L };
        return { id: w.id, cx: (w.a.x + w.b.x) / 2, cy: (w.a.y + w.b.y) / 2, nx: n.x, ny: n.y, L, h: w.h, ang: Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) };
      });
      await idle();
      await pg.waitForTimeout(2500);
      // camera on the normal of side A (side +1 is along n of the wall frame) and on the other side
      const az = side => Math.atan2(info.nx * side, -info.ny * side) ;
      const look = async (name, side, dist, tx, tz) => {
        const px = info.cx + tx * Math.cos(info.ang),
          py = info.cy + tx * Math.sin(info.ang);
        await cam(px, py, tz, dist, az(-side), 0.25);
        await shot(name);
      };
      await look('bamboo-wide', 1, 3500, 0, 1300);
      await look('bamboo-close', 1, 2500, -1200, 1300);
      await look('pvc-battens-wide', -1, 6000, 0, 1300);
      await look('pvc-battens-close', -1, 2500, 0, 1300);
      // the battens bare: the panel pieces hidden
      const panelsVis = v =>
        pg.evaluate(v => {
          window.__kontur.V3.scene.traverse(m => {
            const p = m.userData && m.userData.part;
            if (p && /^Стеновые панели/.test(p)) m.visible = v;
          });
          window.__kontur.req3();
        }, v);
      await panelsVis(false);
      await look('pvc-battens-bare', -1, 3500, 0, 1300);
      await panelsVis(true);
      // the plan with the zones
      await pg.evaluate(i => {
        const K = window.__kontur;
        K.setView('plan');
        // the end of the wall (a corner, 900 mm) fills the plan: the 5 and 28 mm bands are seen
        const w = K.S.ents.find(e => e.id === i.id);
        const k = 900 / i.L,
          p0 = { x: w.a.x, y: w.a.y },
          p1 = { x: w.a.x + (w.b.x - w.a.x) * k, y: w.a.y + (w.b.y - w.a.y) * k };
        K.view.k = 0.45;
        K.view.x = p1.x;
        K.view.y = p1.y;
        K.view.a = 0;
        K.changed();
      }, info);
      await pg.waitForTimeout(1500);
      await pg.screenshot({ path: path.join(OUT, PRE + 'plan.png') });
      const err0 = errs.filter(e => !/WebGL|swiftshader/i.test(e));
      ok(!err0.length, 'page errors: ' + err0.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
