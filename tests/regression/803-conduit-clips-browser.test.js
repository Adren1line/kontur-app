// Snap-in holders of the conduit in a real browser (playwright): a row of holders dovetail to dovetail on the ceiling, a hop (the holders before and after the bend,
// none on it), a close-up of one holder and a sheet of the four sizes (floor and wall variants of the model); pictures tests/out/gh1-*.png; no page errors.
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
      const pg = await (await b.newContext({ viewport: { width: 1100, height: 800 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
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
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });

      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.S.x.lv = null;
        K.S.x.rl = [];
        K.S.ceil = 2700;
        const wall = (a, b) =>
          K.addEnt({ type: 'wall', a: K.P(...a), b: K.P(...b), th: 200, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены' });
        wall([0, 0], [8000, 0]);
        wall([8000, 0], [8000, 6000]);
        wall([8000, 6000], [0, 6000]);
        wall([0, 6000], [0, 0]);
        const lv = K.LV().list[0];
        K.addEnt({
          type: 'slab',
          pts: [K.P(-300, -300), K.P(8300, -300), K.P(8300, 6300), K.P(-300, 6300)],
          th: lv.slab,
          z: lv.top,
          layer: 'Перекрытия'
        });
        const lay = 'Электрика';
        const mk = (x0, y0, x1, y1, cable) =>
          K.addEnt({
            type: 'wire',
            pts: [K.P(x0, y0), K.P(x1, y1)],
            group: 1,
            cable: cable || 'ВВГнг(А)-LS 3×1,5',
            method: 'ceil',
            layer: lay
          });
        // a row of five conduits side by side (Ø16, 16, 20, 16, 20), a row of three that turns, and a conduit that hops over a free one
        for (const c of [0, 0, 'ВВГнг(А)-LS 3×2,5', 0, 'ВВГнг(А)-LS 3×2,5']) mk(1000, 1000, 6500, 1000, c);
        for (let i = 0; i < 3; i++) mk(4500, 1800, 6800, 3000);
        mk(1000, 3500, 6500, 3500);
        mk(3000, 3000, 3000, 4000);
        K.changed();
        K.S.layers.forEach(l => (l.on = l.name === 'Электрика' || l.name === 'Перекрытия'));
        K.changed();
      });
      await pg.evaluate(() => {
        const K = window.__kontur;
        document.getElementById('bNV').click();
        K.V3.lvMode = 'all';
        K.setView('3d');
      });
      await pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
      await pg.waitForTimeout(4000);
      const info = await pg.evaluate(() => {
        const K = window.__kontur;
        const ws = K.S.ents.filter(e => e.type === 'wire').map(e => [e, K.wireRoute(e)]);
        return ws.map(([e, R]) => ({
          id: e.id,
          gof: R.gof,
          y: Math.round(R.pts3[0][1]),
          hops: (R.hops || []).length,
          n: K.clipStations(R).length
        }));
      });
      ok(info.length === 10 && info.every(w => w.n > 0), 'holders on every conduit ' + JSON.stringify(info));
      ok(info.filter(w => w.hops).length === 1, 'one conduit hops ' + JSON.stringify(info));
      const cam = (x, y, z, dist, az, el) =>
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
      const shot = async name => {
        await pg.waitForTimeout(1500);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg
          .locator('[data-visual3d]')
          .screenshot({ path: path.join(OUT, 'gh1-' + name + '.png'), timeout: 180000 });
      };
      // the row on the ceiling, from below at a slant, and close up: a ruler of holders, base to base
      await cam(2300, 1000, 2685, 520, -0.5, -0.5);
      await shot('row');
      await cam(2400, 1000, 2690, 190, -0.55, -0.6);
      await shot('row-close');
      // the turn of a row
      await cam(6600, 1900, 2685, 480, -0.6, -0.65);
      await shot('row-turn');
      // the hop from the side
      await cam(3000, 3500, 2640, 650, 0.0, 0.05);
      await shot('hop-side');
      await cam(3000, 3500, 2660, 700, -0.4, -0.7);
      await shot('hop-below');
      // the sheet of the model: Ø16/20/25/32 and a row of three on the floor of the yard (x = 20000), and one on a wall
      await pg.evaluate(() => {
        const K = window.__kontur;
        const grp = new THREE.Group();
        const add = (c, g, up, opt) => {
          const mb = K.MB();
          K.clipModel(mb, c, [1, 0], g, up, Object.assign({ full: true }, opt || {}));
          for (const m of mb.meshes()) {
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
            geo.computeVertexNormals();
            const mat = new THREE.MeshStandardMaterial({
              color: new THREE.Color(m.color[0], m.color[1], m.color[2]),
              side: THREE.DoubleSide,
              roughness: 0.55
            });
            grp.add(new THREE.Mesh(geo, mat));
          }
          // the conduit in the seat (a plain pipe)
          const cg = new THREE.CylinderGeometry(g / 2, g / 2, 16, 32);
          cg.rotateZ(Math.PI / 2);
          cg.translate(c[0], c[1], c[2]);
          grp.add(new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.7 })));
        };
        // the four sizes side by side along y (x = 20000), a row of three of Ø20 docked (x = 20200), one on a wall (x = 20400, the wall is y = 300)
        let y = 0;
        for (const g of [16, 20, 25, 32]) {
          add([20000, y, 60], g, -1);
          y += 60;
        }
        for (let i = 0; i < 3; i++) add([20200, i * 26, 60], 20, -1);
        add([20400, 300 - 20.5, 140], 20, 1, { wall: [0, -1] });
        K.V3.root.add(grp);
        K.V3.sheet = grp;
      });
      await cam(20000, 90, 70, 330, -0.9, 0.5);
      await shot('model-sizes');
      await cam(20000, 60, 60, 120, Math.PI / 2, 0);
      await shot('model-front');
      await cam(20000, 30, 62, 95, -0.75, 0.38);
      await shot('model-clip');
      await cam(20200, 26, 62, 130, -0.6, 0.45);
      await shot('model-row');
      await cam(20400, 255, 150, 110, -0.45, 0.15);
      await shot('model-wall');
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
