// The models of the owner instead of the generated graphics, in a real browser (playwright): the Viega Advantix Vario channel on its legs (two depths of the slab), a basin with the open siphon
// (Grohe) and in a vanity (McAlpine), the washing machine with the built-in siphon Alca APS6, the built-in bath with the siphon Viega Multiplex; each model is requested once; the pictures
// tests/out/mb1-*.png. @timeout 400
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
    const IDS = [
      'viega-vario-70',
      'viega-vario-70-leg',
      'grohe-siphon-open',
      'mcalpine-siphon-closed',
      'alca-aps6',
      'viega-multiplex'
    ];
    for (const id of IDS)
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
    const hits = [];
    const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
    await pg.setViewportSize({ width: 1300, height: 850 });
    pg.on('request', q => {
      if (/\.kmb$/.test(q.url())) hits.push(path.basename(q.url()));
    });
    await pg.evaluate(() => window.__kontur.sample('villa'));

    const ids = await pg.evaluate(() => {
      const K = window.__kontur;
      const t = K.S.ents.find(e => e.type === 'text' && /Санузел|Ванная|Гостиная/.test(e.s));
      const pin = t ? t.p : K.P(250, 1150);
      const poly = K.roomPolyAt(pin);
      const fz = K.addFloorZ(poly, 'wet', pin);
      const c = K.polyCentroid(fz.pts);
      const add = (kind, cfg, p) =>
        K.addEnt({ type: 'fix', kind, p, rot: 0, z: 0, cfg: { ...K.FIXK[kind].cfg(), ...cfg }, layer: 'Сантехника' });
      const at = (dx, dy) => {
        for (const k of [1, 0.7, 0.5, 0.3, 0.15, 0]) {
          const p = K.P(c.x + dx * k, c.y + dy * k);
          if (K.floorAt(p).zone) return p;
        }
        return c;
      };
      const d = [
        add('fdrain', { model: 'vario', L: 800 }, at(0, 0)),
        add('sink', { type: 'wall', w: 600, d: 460, h: 850 }, at(-600, 300)),
        add('sink', { type: 'cab', w: 600, d: 460, h: 850 }, at(600, 300)),
        add('washer', { type: 'front', water: 'c', sup: 'in' }, at(-600, -400)),
        add('bath', { type: 'built', w: 1700, d: 750, h: 600 }, at(600, -400))
      ];
      const L = K.LV();
      (L.list.find(l => l.id === L.cur) || L.list[0]).top = -220;
      K.changed();
      return d.map(e => e.id);
    });
    await pg.evaluate(ids => (window.__d = ids), ids);
    await pg.evaluate(() => window.__kontur.setView('3d'));
    await pg.waitForFunction(() => window.__kontur.V3.objs && window.__kontur.V3.objs.size > 0, null, {
      timeout: 60000
    });
    for (let i = 0; i < 120 && !IDS.every(f => hits.includes(f + '.kmb')); i++) await pg.waitForTimeout(1000);
    await pg.waitForTimeout(6000);
    await pg.evaluate(() => {
      window.__kontur.changed();
      window.__kontur.req3 && window.__kontur.req3();
    });
    await pg.waitForTimeout(6000);
    ok(
      IDS.every(f => hits.filter(h => h === f + '.kmb').length === 1),
      'each model is requested once: ' + hits.join(',')
    );
    const parts = await pg.evaluate(() =>
      window.__d.map(id => [
        ...new Set(window.__kontur.V3.objs.get(id).obj.children.map(m => m.userData && m.userData.part))
      ])
    );
    ok(
      parts[0].some(p => /Vario: профиль/.test(p)) && parts[0].some(p => /Опора Viega Vario/.test(p)),
      'Vario: the models in the scene ' + parts[0].join(',')
    );
    ok(!parts[0].some(p => /Корпус лотка|Монтажные ножки/.test(p)), 'Vario: no old graphics');
    ok(
      parts[1].some(p => /Grohe/.test(p)) && parts[2].some(p => /McAlpine/.test(p)),
      'basins: Grohe open, McAlpine in the vanity'
    );
    ok(
      parts[3].some(p => /Alca APS6/.test(p)),
      'washer: Alca APS6'
    );
    ok(
      parts[4].some(p => /Multiplex/.test(p)),
      'bath: Multiplex'
    );
    // own scene: a ground plane at the height g, the object cloned, the camera by the angles
    const shot = async (id, name, o) => {
      const url = await pg.evaluate(
        ({ id, o }) => {
          const K = window.__kontur,
            e = K.byId(id);
          const ob = K.V3.objs.get(id);
          const F = K.floorAt(e.p);
          const g = o.ground === 'slab' ? F.slabTop : F.ffl;
          const bb = new THREE.Box3();
          ob.obj.children.filter(m => m.userData && !m.userData.edge).forEach(m => bb.expandByObject(m));
          const c = bb.getCenter(new THREE.Vector3());
          const t = new THREE.Vector3(c.x + (o.dx || 0), c.y + (o.dy || 0), g + (o.dz != null ? o.dz : 40));
          const sc = new THREE.Scene();
          sc.background = new THREE.Color(0x2f3033);
          sc.add(new THREE.HemisphereLight(0xffffff, 0x666666, 0.95));
          const dl = new THREE.DirectionalLight(0xffffff, 0.7);
          dl.position.set(-400, -700, 900);
          sc.add(dl);
          const cl = ob.obj.clone(true);
          cl.traverse(q => {
            if (q.material) [].concat(q.material).forEach(m => (m.side = THREE.DoubleSide));
          });
          sc.add(cl);
          const gp = new THREE.Mesh(
            new THREE.PlaneGeometry(6000, 6000),
            new THREE.MeshStandardMaterial({ color: 0x4a4b4f, roughness: 0.95 })
          );
          gp.position.set(c.x, c.y, g - 0.3);
          sc.add(gp);
          const cv = document.createElement('canvas');
          const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
          r.setSize(1100, 700, false);
          r.localClippingEnabled = true;
          r.clippingPlanes = o.clip ? [new THREE.Plane(new THREE.Vector3(0, 1, 0), -c.y)] : [];
          const cam = new THREE.PerspectiveCamera(o.fov || 38, 1100 / 700, 1, 20000);
          cam.up.set(0, 0, 1);
          cam.position.set(
            t.x + Math.sin(o.az) * Math.cos(o.el) * o.dist,
            t.y - Math.cos(o.az) * Math.cos(o.el) * o.dist,
            t.z + Math.sin(o.el) * o.dist
          );
          cam.lookAt(t);
          r.render(sc, cam);
          return cv.toDataURL('image/png');
        },
        { id, o }
      );
      fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
    };
    await shot(ids[0], 'mb1-vario-slab220.png', { ground: 'slab', dist: 1500, az: 0.6, el: 0.3, dz: 90 });
    await shot(ids[0], 'mb1-vario-slab220-close.png', { ground: 'slab', dist: 700, az: 0.9, el: 0.2, dz: 100 });
    await shot(ids[0], 'mb1-vario-section220.png', { ground: 'slab', dist: 1400, az: 0, el: 0.08, dz: 90, clip: true });
    await shot(ids[1], 'mb1-sink-open.png', { ground: 'ffl', dist: 1500, az: 0.5, el: 0.15, dz: 450 });
    await shot(ids[2], 'mb1-sink-closed.png', { ground: 'ffl', dist: 1500, az: 0.5, el: 0.15, dz: 450 });
    await shot(ids[3], 'mb1-washer-siphon.png', { ground: 'ffl', dist: 1300, az: 0.4, el: 0.12, dz: 550 });
    await shot(ids[4], 'mb1-bath-siphon.png', { ground: 'ffl', dist: 3000, az: 0.9, el: 0.45, dz: 300 });
    await shot(ids[2], 'mb1-sink-closed-section.png', { ground: 'ffl', dist: 1500, az: 0, el: 0.1, dz: 450, clip: true });
    await shot(ids[4], 'mb1-bath-overflow.png', { ground: 'ffl', dist: 2200, az: 2.3, el: 0.5, dz: 350 });
    await shot(ids[4], 'mb1-bath-section.png', { ground: 'ffl', dist: 2800, az: 0, el: 0.1, dz: 300, clip: true });
    await pg.evaluate(() => {
      const K = window.__kontur,
        L = K.LV();
      (L.list.find(l => l.id === L.cur) || L.list[0]).top = -135;
      K.changed();
    });
    await pg.waitForTimeout(4000);
    await shot(ids[0], 'mb1-vario-slab135.png', { ground: 'slab', dist: 1500, az: 0.6, el: 0.3, dz: 90 });
    ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
