// The model of the concealed thermostat GROHE Grohtherm SmartControl (3 outputs) in a real browser (playwright): dist/kontur.html over http, the set
// variant 'smartcontrol-3' of 'grohe-smartbox-sets' on a tiled wall gets its model (dist/models/grohe-smartcontrol-3.kmb) on the first 3D build — the plate,
// the buttons, the knob and the hidden body appear in the scene (the model is requested once, there is no piece of wall), the model is drawn at every distance;
// the 3D key changes when the model arrives; as a file (offline) the procedural graphics stays with one console message.
// Pictures tests/out/d-*.png: the wall with the tiles and the set near, the plate, the cut of the wall (the hidden body), far.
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
    const ID = 'grohe-smartcontrol-3';
    ok(
      fs.existsSync(path.join(DIST, 'models', ID + '.kmb')),
      'dist/models/' + ID + '.kmb is not built (npm run build)'
    );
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
    // a wall 200 mm with a tile zone on both sides and the set (the finished face of the wall under the plate)
    const scene = (pg, cfg) =>
      pg.evaluate(cfg => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const w = K.addEnt({ type: 'wall', a: K.P(0, 0), b: K.P(3000, 0), th: 200, h: 2700, z: 0, layer: 'Стены' });
        for (const side of [1, -1])
          (w.zones = w.zones || []).push({
            id: 'zt' + side,
            side,
            x0: 500,
            x1: 2500,
            z0: 0,
            z1: 2400,
            k: 'tile',
            col: '#d9d4c8',
            th: 12,
            mount: 'surface',
            joint: 'tile',
            tile: {}
          });
        const pl = K.placeOnWall(K.P(1500, -100), 'wall');
        const e = K.addEnt({
          type: 'fix',
          kind: 'shsys',
          p: pl.host ? pl.p : K.P(1500, -100),
          rot: pl.host ? pl.rot : 0,
          host: pl.host || null,
          z: 0,
          cfg: {
            ...K.FIXK.shsys.cfg(),
            model: 'grohe-smartbox-sets',
            v: 'smartcontrol-3',
            z: 1100,
            headZ: 2150,
            outX: 260,
            ...cfg
          },
          layer: 'Сантехника'
        });
        window.__e = e;
        window.__w = w;
        K.changed();
        K.setView('3d');
      }, cfg);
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
    // target: the point of the plate (the face of the wall under the set, the axis of the mixer), az — azimuth, 0 looks along +y
    const cam = (pg, dist, az, el, dz = 0) =>
      pg.evaluate(
        ({ dist, az, el, dz }) => {
          const K = window.__kontur,
            V3 = K.V3,
            e = window.__e;
          const t = new THREE.Vector3(e.p.x, e.p.y, 1100 + dz);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { dist, az, el, dz }
      );
    // the cut: everything but the set is clipped by the plane x = the axis of the set (the half of the wall nearer to the camera disappears)
    const cut = (pg, on) =>
      pg.evaluate(on => {
        const K = window.__kontur,
          V3 = K.V3,
          e = window.__e;
        V3.r.localClippingEnabled = true;
        const pl = on ? [new THREE.Plane(new THREE.Vector3(-1, 0, 0), e.p.x)] : [];
        for (const [id, o] of V3.objs)
          if (id !== e.id)
            o.obj.traverse(m => {
              if (!m.material) return;
              for (const mt of [].concat(m.material)) {
                mt.clippingPlanes = pl;
                mt.needsUpdate = true;
              }
            });
        K.req3();
      }, on);
    const shot = async (pg, name) => {
      await pg.waitForTimeout(700);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'd-' + name + '.png') });
    };
    try {
      // --- the file is a separate request, the model appears in the scene
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      await scene(pg, {});
      await idle(pg);
      await pg.waitForFunction(
        () => {
          const o = window.__kontur.V3.objs.get(window.__e.id);
          return o && o.obj.children.some(m => m.userData && m.userData.part === 'Накладная термостата');
        },
        null,
        { timeout: 60000 }
      );
      const ps = await parts(pg);
      for (const t of [
        'Накладная термостата',
        'Кнопки SmartControl',
        'Ручка температуры',
        'Rapido SmartBox (скрытая часть)'
      ])
        ok(
          ps.some(p => p.part === t && !p.lod),
          'the model part is in the scene: ' + t
        );
      ok(!ps.some(p => p.part === 'Термостат SmartControl (накладка)' || p.lod), 'no procedural plate, no LOD parts');
      ok(hits.length === 1 && hits[0] === ID + '.kmb', 'the model is requested once: ' + hits.join(','));
      // sizes in the scene: the plate 158 × 158 on the finished face of the wall (tile 12 mm), the box goes into the wall, no piece of wall
      const dims = await pg.evaluate(() => {
        const e = window.__e,
          o = window.__kontur.V3.objs.get(e.id);
        const box = part => {
          const b = new THREE.Box3();
          o.obj.children
            .filter(m => m.userData && m.userData.part === part && !m.userData.edge)
            .forEach(m => b.expandByObject(m));
          return { min: b.min.toArray(), max: b.max.toArray() };
        };
        return {
          plate: box('Накладная термостата'),
          body: box('Rapido SmartBox (скрытая часть)'),
          e: { x: e.p.x, y: e.p.y, rot: e.rot }
        };
      });
      const sz = d => [d.max[0] - d.min[0], d.max[1] - d.min[1], d.max[2] - d.min[2]].map(v => Math.round(v * 10) / 10);
      const sp = sz(dims.plate).sort((a, c) => c - a);
      near(sp[0], 158, 1, 'plate: the long side');
      near(sp[1], 158, 1, 'plate: the second side');
      const sb = sz(dims.body).sort((a, c) => c - a);
      near(sb[0], 146, 1, 'body: width');
      near(sb[2], 91.5, 1, 'body: depth into the wall (the box from the frame to the back)');
      // every vertex of the item stays inside 1.5 m: no 400 × 400 piece
      const wide = await pg.evaluate(() => {
        const o = window.__kontur.V3.objs.get(window.__e.id);
        let n = 0;
        for (const m of o.obj.children)
          if (m.userData && ['Накладная термостата', 'Rapido SmartBox (скрытая часть)'].includes(m.userData.part)) {
            const b = new THREE.Box3().setFromObject(m);
            if (b.max.z - b.min.z > 170 && b.max.x - b.min.x > 170 && b.max.y - b.min.y > 170) n++;
          }
        return n;
      });
      ok(wide === 0, 'no 400 mm piece of wall in the item');
      // near, the plate, the cut, far — the model is shown at every distance
      await cam(pg, 1900, 0.5, 0.12, 300);
      await shot(pg, 'wall-near');
      await cam(pg, 650, 0.45, 0.15, 0);
      await shot(pg, 'plate');
      await cam(pg, 420, 0.25, 0.1, 0);
      await shot(pg, 'plate-front');
      await cut(pg, true);
      await cam(pg, 700, 1.4, 0.1, -110);
      await shot(pg, 'cut-side');
      await cam(pg, 1100, 1.05, 0.2, -50);
      await shot(pg, 'cut-wide');
      await cut(pg, false);
      for (const [dist, n] of [
        [9000, 'far'],
        [20000, 'very-far']
      ]) {
        await cam(pg, dist, 0.5, 0.3, 300);
        await pg.waitForTimeout(400);
        const pf = await parts(pg);
        ok(
          pf.find(p => p.part === 'Накладная термостата').vis && !pf.some(p => p.lod),
          n + ': the model is still shown, no far graphics'
        );
      }
      await cam(pg, 5200, 0.5, 0.3, 300);
      await shot(pg, 'far');
      ok(hits.length === 1, 'the cache: still one request');
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
      ok(!pg.__warns.length, 'no message when the model is loaded');
      await pg.context().close();
      // --- as a file: no model, the procedural graphics, one message
      const pf = await open('file://' + path.join(DIST, 'kontur.html'));
      await scene(pf, {});
      await idle(pf);
      await pf.waitForTimeout(1500);
      const pp = await parts(pf);
      ok(
        !pp.some(p => p.part === 'Накладная термостата') && pp.some(p => p.part === 'Кнопки SmartControl'),
        'file://: the procedural graphics only'
      );
      ok(pf.__warns.length === 1, 'file://: one console message, got ' + pf.__warns.length);
      ok(!pf.__errs.length, 'file://: no page errors: ' + pf.__errs.join('; '));
      await cam(pf, 650, 0.45, 0.15, 0);
      await shot(pf, 'procedural');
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
