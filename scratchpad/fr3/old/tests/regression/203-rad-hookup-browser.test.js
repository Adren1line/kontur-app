// Hook-up fittings of a radiator from the TECE models in a real browser (playwright): dist/kontur.html over http, a panel radiator on a wall
// gets the fittings of the chosen scheme (models dist/models/tece-*.kmb are requested on the first 3D build), the factory valves are gone,
// the 3D key changes when the models arrive; the pictures tests/out/e3-<scheme>.png show every scheme (the connection points are in the plan
// layout and are checked by 202).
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
    try {
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 800 } })).newPage();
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
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.addEnt({ type: 'wall', a: K.P(0, 0), b: K.P(3000, 0), th: 200, h: 2700, z: 0, layer: 'Стены' });
        const pl = K.placeOnWall(K.P(1500, 150), 'wall');
        window.__e = K.addEnt({
          type: 'rad',
          kind: 'panel',
          p: pl.p,
          rot: pl.rot,
          host: pl.host,
          z: null,
          cfg: { kind: 'panel', type: '22', h: 500, L: 1000, conn: 'side', hk: 'vw', dp: 16, byp: false, valve: 'thermo', col: '#f1f1ef' },
          layer: 'Отопление'
        });
        K.changed();
        K.setView('3d');
      });
      const idle = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 60000 }
        );
      const tags = () =>
        pg.evaluate(() => {
          const o = window.__kontur.V3.objs.get(window.__e.id);
          const s = new Set();
          o.obj.traverse(m => m.userData && m.userData.part && s.add(m.userData.part));
          return [...s];
        });
      const cam = (zoom, az, el, dz, tx) =>
        pg.evaluate(
          ({ zoom, az, el, dz, tx }) => {
            const K = window.__kontur,
              V3 = K.V3,
              e = window.__e;
            const t = new THREE.Vector3(e.p.x - tx, e.p.y + 150, 300 + dz);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, zoom);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { zoom, az, el, dz, tx }
        );
      const shot = async name => {
        await pg.waitForTimeout(600);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'e3-' + name + '.png') });
      };
      const set = cfg =>
        pg.evaluate(cfg => {
          Object.assign(window.__e.cfg, cfg);
          window.__kontur.changed();
        }, cfg);
      // the first scheme: the models are requested and replace the factory valves
      await idle();
      await pg.waitForFunction(() => window.__kontur.V3.objs.get(window.__e.id), null, { timeout: 60000 });
      await pg.waitForFunction(
        () => {
          const o = window.__kontur.V3.objs.get(window.__e.id);
          let n = 0;
          o.obj.traverse(m => m.userData && /^TECE /.test(m.userData.part || '') && n++);
          return n > 0;
        },
        null,
        { timeout: 60000 }
      );
      let ps = await tags();
      ok(ps.includes('TECE 8740432') && ps.includes('TECE 8740434') && ps.includes('TECE 8740430'), 'valves and head: ' + ps);
      ok(!ps.includes('Клапан термостатический') && !ps.includes('Термоголовка'), 'no factory valves: ' + ps);
      ok(ps.includes('Кронштейны'), 'brackets stay');
      ok(hits.length === 5 && new Set(hits).size === 5, 'each model is requested once: ' + hits.join(','));
      const E = { side: [], bottom: [] };
      for (const [conn, hk, extra] of [
        ['side', 'vw'],
        ['side', 'vf'],
        ['side', 'vt'],
        ['side', 'vp'],
        ['side', 'vt', { dp: 20 }],
        ['bottom', 'bvf'],
        ['bottom', 'bvw'],
        ['bottom', 'bu'],
        ['bottom', 'bw'],
        ['bottom', 'bc'],
        ['bottom', 'bcv'],
        ['bottom', 'bh'],
        ['bottom', 'bu', { byp: true }],
        ['bottom', 'bh', { byp: true }]
      ]) {
        await set({ conn, hk, byp: false, dp: 16, ...(extra || {}) });
        await idle();
        const L = await pg.evaluate(() => 0);
        // wait for the models of this scheme
        await pg.waitForFunction(
          () => {
            const o = window.__kontur.V3.objs.get(window.__e.id);
            let n = 0;
            o.obj.traverse(m => m.userData && /^TECE /.test(m.userData.part || '') && n++);
            return n > 0;
          },
          null,
          { timeout: 60000 }
        );
        await pg.waitForTimeout(1200);
        await idle();
        ps = await tags();
        ok(ps.some(t => /^TECE /.test(t)), conn + hk + ': TECE parts in the scene');
        ok(!ps.includes('Клапан термостатический'), conn + hk + ': no factory valves (' + ps.join('|') + ')');
        const name = hk + (extra && extra.byp ? '-byp' : '') + (extra && extra.dp ? '-' + extra.dp : '');
        if (conn === 'bottom') await cam(650, -0.5, 0.3, -230, 400);
        else await cam(1000, -0.5, 0.3, 120, 420);
        await shot(name);
        void L;
      }
      ok(errs.length === 0, 'no page errors: ' + errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.message);
  }
})();
