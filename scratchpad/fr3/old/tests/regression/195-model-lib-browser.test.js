// Library of manufacturer models in a real browser (playwright): dist/kontur.html is opened over http (the models are separate files next to
// the page: dist/models/<id>.kmb), the TECE 9300000 installation gets its model on the first 3D build — a mesh of the model appears in the
// scene and is drawn at every distance, near and far (there is no far factory graphics); the model is requested once.
// The feet of the model stand on the top of the screed of the floor (seat 400 and 480: the frame goes up, the feet stay), the procedural
// installation (GROHE Rapid SL 0,82 m, the 1,13 m record has its model since 2026-12-05) has its feet there too.
// Opened as a file (file://, the offline build) the model cannot be loaded: the factory graphics stays, one console message, no page errors.
// Writes the pictures tests/out/b-*.png: near and far, drain down / left / right, inlet left / right; tests/out/c-*.png: the feet on the screed.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    ok(
      fs.existsSync(path.join(DIST, 'models', 'tece-9300000.kmb')),
      'dist/models/tece-9300000.kmb is not built (npm run build)'
    );
    const hits = [];
    let noKmb = false; // host that serves only text types: the .kmb is not there, the base64 copy .kmb.txt is
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (/tece-9300000\.kmb$/.test(f)) hits.push(q.url); // the plate model of the GROHE 0,82 m scene is a file of its own
      if ((noKmb && /\.kmb$/.test(f)) || !f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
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
      const pg = await (await b.newContext({ viewport: { width: 1100, height: 800 } })).newPage();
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
    const scene = (pg, cfg, pan, floor) =>
      pg.evaluate(
        ({ cfg, pan, floor }) => {
          const K = window.__kontur;
          K.sample('villa');
          // the port balls of an earlier picture belong to the old scene
          if (K.V3.scene) for (const o of K.V3.scene.children.filter(o => o.userData.portMark)) K.V3.scene.remove(o);
          K.S.ents.length = 0;
          const wt = K.S.wtypes.find(t => t.kind === 'knauf') || K.S.wtypes[0];
          K.addEnt({ type: 'wall', a: K.P(0, 0), b: K.P(3000, 0), th: 150, h: 2700, z: 0, wt: wt.id, layer: 'Стены' });
          const pl = K.placeOnWall(K.P(1500, 0), 'wall');
          const c = Object.assign(
            K.FIXK.wcinst.cfg(),
            { inst: 'tece-9300000', mount: 'wall', box: false, reinf: 'off' },
            cfg
          );
          if (pan === null) c.pan = '';
          const e = K.addEnt({
            type: 'fix',
            kind: 'wcinst',
            p: pl.host ? pl.p : K.P(1500, 0),
            rot: pl.host ? pl.rot : 0,
            host: pl.host || null,
            z: 0,
            cfg: c,
            layer: 'Сантехника'
          });
          window.__e = e;
          // a floor build-up (screed 50 + glue 5 + tile 10) around the item: a rectangle in the frame of the item, hx to both sides,
          // from 300 mm behind the wall face up to fy in front of it
          if (floor) {
            if (!K.S.layers.some(l => l.name === 'Полы'))
              K.S.layers.push({ name: 'Полы', color: '#999999', on: true, lock: false });
            const sx = Math.cos(e.rot),
              sy = Math.sin(e.rot),
              fx = Math.sin(e.rot),
              fy = -Math.cos(e.rot);
            const W = (x, y) => K.P(e.p.x + sx * x + fx * y, e.p.y + sy * x + fy * y);
            window.__z = K.addEnt({
              type: 'floorz',
              pts: [W(-floor.hx, -300), W(floor.hx, -300), W(floor.hx, floor.fy), W(-floor.hx, floor.fy)],
              pre: 'tile',
              name: 'Пол',
              ffl: 0,
              layers: [
                { k: 'screed', th: 50 },
                { k: 'glue', th: 5 },
                { k: 'tile', th: 10 }
              ],
              slope: { mode: 'none' },
              layer: 'Полы'
            });
          }
          K.changed();
          K.setView('3d');
        },
        { cfg, pan, floor }
      );
    const idle = pg =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 60000 }
      );
    const parts = pg =>
      pg.evaluate(() => {
        const o = window.__kontur.V3.objs.get(window.__e.id);
        return o.obj.children
          .filter(m => m.userData && m.userData.part && !m.userData.edge)
          .map(m => ({ part: m.userData.part, lod: m.userData.lod || '', vis: m.visible }));
      });
    const cam = (pg, dist, az, el, tz) =>
      pg.evaluate(
        ({ dist, az, el, tz }) => {
          const K = window.__kontur,
            V3 = K.V3;
          const o = V3.objs.get(window.__e.id);
          const c = new THREE.Box3().setFromObject(o.obj).getCenter(new THREE.Vector3());
          const t = new THREE.Vector3(c.x, c.y, tz);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { dist, az, el, tz }
      );
    // magenta / blue balls on the connection points of the item (the sewer and the water ones): they must lie on the pipes of the model
    const marks = pg =>
      pg.evaluate(() => {
        const K = window.__kontur,
          e = window.__e;
        const s = { x: Math.cos(e.rot), y: Math.sin(e.rot) },
          f = { x: Math.sin(e.rot), y: -Math.cos(e.rot) };
        if (K.V3.scene) for (const o of K.V3.scene.children.filter(o => o.userData.portMark)) K.V3.scene.remove(o);
        for (const q of K.FIXK.wcinst.ports(e)) {
          const m = new THREE.Mesh(
            new THREE.SphereGeometry(16, 12, 8),
            new THREE.MeshBasicMaterial({ color: q.s === 'k' ? 0xff00ff : 0x0066ff, depthTest: false })
          );
          m.renderOrder = 99;
          m.userData.portMark = true;
          m.position.set(e.p.x + s.x * q.x + f.x * q.y, e.p.y + s.y * q.x + f.y * q.y, (e.z || 0) + q.z);
          K.V3.scene.add(m);
        }
        K.req3();
      });
    // the lowest z of every part of the item in the scene (mm); the floor build-up of the picture is made transparent when asked
    const lows = pg =>
      pg.evaluate(() => {
        const o = window.__kontur.V3.objs.get(window.__e.id),
          r = {};
        for (const m of o.obj.children) {
          if (!m.userData || !m.userData.part || m.userData.edge) continue;
          const z = new THREE.Box3().setFromObject(m).min.z;
          r[m.userData.part] = Math.min(r[m.userData.part] === undefined ? 1e9 : r[m.userData.part], z);
        }
        return r;
      });
    const glass = pg =>
      pg.evaluate(() => {
        const z = window.__kontur.V3.objs.get(window.__z.id);
        if (!z) return;
        z.obj.traverse(m => {
          if (!m.material) return;
          m.material = m.material.clone();
          m.material.transparent = true;
          m.material.opacity = 0.22;
          m.material.depthWrite = false;
        });
        window.__kontur.req3();
      });
    const shot = async (pg, name, pre = 'b') => {
      await pg.waitForTimeout(700);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, pre + '-' + name + '.png') });
    };
    try {
      // --- over http: the model is loaded and drawn
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      await scene(pg, { drainDir: 'down', inSide: 'left' });
      await idle(pg);
      await pg.waitForFunction(
        () => {
          const o = window.__kontur.V3.objs.get(window.__e.id);
          return o && o.obj.children.some(m => m.userData && m.userData.part === 'Рама TECEprofil');
        },
        null,
        { timeout: 60000 }
      );
      let ps = await parts(pg);
      ok(
        ps.some(p => p.part === 'Рама TECEprofil' && !p.lod),
        'a mesh of the model is in the scene'
      );
      ok(
        !ps.some(p => p.part === 'Рама инсталляции' || p.lod),
        'the model is the only graphics: no far factory graphics, no LOD parts'
      );
      ok(hits.length === 1, 'the model is requested once: ' + hits.join(','));
      // near: model visible, factory hidden
      await cam(pg, 1500, 0.5, 0.2, 650);
      await pg.waitForTimeout(500);
      ps = await parts(pg);
      ok(
        ps.find(p => p.part === 'Рама TECEprofil').vis && !ps.some(p => p.part === 'Рама инсталляции'),
        'near: the model is shown, there is no factory graphics'
      );
      await shot(pg, 'near-down-left');
      await cam(pg, 1100, 0.7, 0.1, 250);
      await shot(pg, 'near-down-feet');
      // far
      await cam(pg, 9000, 0.5, 0.35, 650);
      await pg.waitForTimeout(500);
      ps = await parts(pg);
      ok(
        ps.find(p => p.part === 'Рама TECEprofil').vis && !ps.some(p => p.part === 'Рама инсталляции'),
        'far (9000 mm): the model is still shown'
      );
      await cam(pg, 5200, 0.5, 0.3, 650);
      await shot(pg, 'far');
      await cam(pg, 20000, 0.5, 0.35, 650);
      await pg.waitForTimeout(500);
      ps = await parts(pg);
      ok(
        ps.find(p => p.part === 'Рама TECEprofil').vis && !ps.some(p => p.part === 'Рама инсталляции'),
        'very far (20 m): the model is still shown'
      );
      // the other variants (same page: the model is cached, no new requests)
      for (const [n, cfg, pan, az, tz] of [
        ['ports-left-inlet-right', { drainDir: 'left', inSide: 'right' }, null, -0.55, 560],
        ['ports-right-inlet-left', { drainDir: 'right', inSide: 'left' }, null, 0.55, 560],
        ['ports-down-inlet-left', { drainDir: 'down', inSide: 'left' }, null, 0.5, 300],
        ['near-left-inlet-right', { drainDir: 'left', inSide: 'right' }, undefined, -0.6, 500]
      ]) {
        await scene(pg, cfg, pan);
        await idle(pg);
        await cam(pg, n.startsWith('ports') ? 2300 : 1500, az, n.startsWith('ports') ? 0.2 : 0.2, tz);
        if (n.startsWith('ports')) await marks(pg);
        await shot(pg, n);
        ps = await parts(pg);
        ok(
          ps.some(p => p.part === 'Рама TECEprofil'),
          n + ': the model is drawn at once (cached)'
        );
      }
      // the feet stand on the top of the screed (floor: screed 50 + glue 5 + tile 10 under the finished floor 0 → the screed top is −15);
      // the frame goes up with the seat height, the feet stay; GROHE (procedural) has its feet there too; pictures c-*.png
      const fl = { hx: 700, fy: 300 };
      const lowsOf = {};
      for (const [n, cfg, az] of [
        ['tece-seat400', { drainDir: 'down', seat: 400 }, 0.95],
        ['tece-seat480', { drainDir: 'down', seat: 480 }, 0.95],
        ['grohe', { inst: 'grohe-rapid-sl-082', drainDir: 'down', seat: 400 }, 0.95]
      ]) {
        await scene(pg, cfg, null, fl);
        await idle(pg);
        await cam(pg, 800, az, 0.1, 30);
        await glass(pg);
        lowsOf[n] = await lows(pg);
        await shot(pg, n, 'c');
        await cam(pg, 1500, 0.4, 0.45, 150);
        await glass(pg);
        await shot(pg, n + '-wide', 'c');
      }
      const T4 = lowsOf['tece-seat400'],
        T8 = lowsOf['tece-seat480'],
        G = lowsOf['grohe'];
      near(T4['Опоры и шпильки M12'], -15, 0.6, 'TECE 400: the feet on the screed');
      near(T8['Опоры и шпильки M12'], -15, 0.6, 'TECE 480: the feet on the screed too');
      near(T8['Рама TECEprofil'] - T4['Рама TECEprofil'], 80, 0.6, 'TECE: the frame goes up by 80, the feet stay');
      ok(
        T8['Ножки: добор трубки'] > -15 && T4['Ножки: добор трубки'] === undefined,
        'TECE 480 has the added tube, 400 has not'
      );
      near(G['Регулируемые ножки'], -15, 0.6, 'GROHE: the feet on the screed');
      ok(!G['Рама TECEprofil'], 'GROHE has no model');
      ok(hits.length === 1, 'the cache: still one request');
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
      ok(!pg.__warns.length, 'no message when the model is loaded');
      await pg.context().close();
      // --- text-only host: the .kmb gives 404, the model comes from <id>.kmb.txt (base64)
      noKmb = true;
      const pt = await open(`http://127.0.0.1:${port}/kontur.html`);
      await scene(pt, { drainDir: 'down' });
      await idle(pt);
      await pt.waitForFunction(
        () =>
          window.__kontur.V3.objs
            .get(window.__e.id)
            .obj.children.some(m => m.userData && m.userData.part === 'Рама TECEprofil'),
        null,
        { timeout: 30000 }
      );
      ok(!pt.__warns.length && !pt.__errs.length, 'text-only host: the model comes from .kmb.txt without messages');
      await pt.context().close();
      noKmb = false;
      // --- as a file: no model, the factory graphics, one message
      const pf = await open('file://' + path.join(DIST, 'kontur.html'));
      await scene(pf, { drainDir: 'down' });
      await idle(pf);
      await pf.waitForTimeout(1500);
      ps = await parts(pf);
      ok(
        !ps.some(p => p.part === 'Рама TECEprofil') && ps.some(p => p.part === 'Рама инсталляции' && !p.lod),
        'file://: the factory graphics only'
      );
      ok(pf.__warns.length === 1, 'file://: one console message, got ' + pf.__warns.length);
      ok(!pf.__errs.length, 'file://: no page errors: ' + pf.__errs.join('; '));
      await pf.context().close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
