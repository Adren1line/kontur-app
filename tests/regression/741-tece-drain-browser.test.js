// W11: TECE shower drains by the documentation, sections of the floor (slab, screed, siphon, supports, channel, grate) and the plans: pictures tests/out/w11-*.png.
// (from 584: TECE shower drains of the w3 pack in a real browser (playwright): a shower with the channel TECEdrainline 900 (plate II base, standard siphon) and the point drain
// TECEdrainpoint S 150 — the plan (outline of the body, visible slot, the way of the sewer outlet) and the 3D from the models (each model is requested once,
// the units stand with their tops on the level of the floor, the siphons under them, the supports from the slab). Pictures tests/out/w3-drain-*.png.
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
    for (const id of ['tece-600900', 'tece-600972', 'tece-650001', 'tece-670900', 'tece-673002', 'tece-3660003', 'tece-3601500'])
      ok(fs.existsSync(path.join(DIST, 'models', id + '.kmb')), 'dist/models/' + id + '.kmb is not built (npm run build)');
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
    await pg.evaluate(() => window.__kontur.sample('villa'));
    const ids = await pg.evaluate(() => {
      const K = window.__kontur;
      const t = K.S.ents.find(e => e.type === 'text' && /Санузел|Ванная|Гостиная/.test(e.s));
      const pin = t ? t.p : K.P(250, 1150);
      const poly = K.roomPolyAt(pin);
      const fz = K.addFloorZ(poly, 'wet', pin);
      fz.slope = { ...(fz.slope || {}), i: 1.5 };
      const c = K.polyCentroid(fz.pts);
      const mk = (cfg, p) => K.addEnt({ type: 'fix', kind: 'fdrain', p, rot: 0, z: 0, cfg: { ...K.FIXK.fdrain.cfg(), ...cfg }, layer: 'Сантехника' });
      const d = [
        mk({ model: 'tdl', L: 900, low: false, base: true, sd: 0.5 }, K.P(c.x - 900, c.y - 500)),
        mk({ model: 'tdp', L: 900, low: false, fin: 'satin', hair: true }, K.P(c.x + 100, c.y + 300)),
        mk({ model: 'tdpt', size: 150, grate: 'grate', low: false }, K.P(c.x + 900, c.y - 500))
      ];
      // the floor of 150 mm over the slab (the siphons need 95–133 mm): the supports are seen
      fz.ffl = K.floorAt(c).slabTop + 180;
      K.changed();
      return d.map(e => e.id);
    });
    window.__ids = ids;
    await pg.evaluate(ids => (window.__d = ids), ids);
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.setView('plan');
      K.zoomToEnts(window.__d.map(id => K.byId(id)));
    });
    await pg.waitForTimeout(800);
    await pg.screenshot({ path: path.join(OUT, 'w11-plan.png') });
    await pg.evaluate(() => window.__kontur.setView('3d'));
    await pg.waitForFunction(() => window.__kontur.V3.objs && window.__kontur.V3.objs.size > 0, null, { timeout: 60000 });
    await pg.waitForTimeout(25000);
    // a section of the floor in an own scene: the slab and the screed as light boxes, the drain cut through the middle of the siphon (the clone of its 3D object)
    const section = async (id, name, half, clip, az, el) => {
      const url = await pg.evaluate(
        ({ id, half, clip, az, el }) => {
          const K = window.__kontur,
            e = K.byId(id);
          const o = K.V3.objs.get(id);
          const F = K.floorAt(e.p);
          const bb = new THREE.Box3();
          o.obj.children.filter(m => m.userData && !m.userData.edge).forEach(m => bb.expandByObject(m));
          const c = bb.getCenter(new THREE.Vector3());
          const sc = new THREE.Scene();
          sc.background = new THREE.Color(0xf4f2ee);
          sc.add(new THREE.HemisphereLight(0xffffff, 0x888888, 0.9));
          const dl = new THREE.DirectionalLight(0xffffff, 0.6);
          dl.position.set(-300, -600, 900);
          sc.add(dl);
          const cl = o.obj.clone(true);
          cl.traverse(q => {
            if (q.material) [].concat(q.material).forEach(m => (m.side = THREE.DoubleSide));
          });
          sc.add(cl);
          const box = (z0, z1, col) => {
            const m = new THREE.Mesh(
              new THREE.BoxGeometry(2 * half, 2 * half, z1 - z0),
              new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
            );
            m.position.set(c.x, c.y, (z0 + z1) / 2);
            sc.add(m);
          };
          box(F.slabTop - 120, F.slabTop, 0x777777);
          box(F.slabTop, bb.max.z - 8, 0xd9c9a3);
          const cv = document.createElement('canvas');
          const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
          r.setSize(1100, 620, false);
          r.localClippingEnabled = true;
          r.clippingPlanes = clip ? [new THREE.Plane(new THREE.Vector3(0, 1, 0), -c.y)] : [];
          const cam = new THREE.PerspectiveCamera(35, 1100 / 620, 1, 20000);
          cam.up.set(0, 0, 1);
          const tz = (F.slabTop + bb.max.z) / 2;
          const dist = half * 3.4;
          cam.position.set(c.x + Math.sin(az) * Math.cos(el) * dist, c.y - Math.cos(az) * Math.cos(el) * dist, tz + Math.sin(el) * dist);
          cam.lookAt(c.x, c.y, tz);
          r.render(sc, cam);
          return { url: cv.toDataURL('image/png'), slab: F.slabTop, top: bb.max.z, bot: bb.min.z };
        },
        { id, half, clip, az, el }
      );
      fs.writeFileSync(path.join(OUT, name), Buffer.from(url.url.split(',')[1], 'base64'));
      return url;
    };
    const r0 = await section(ids[0], 'w11-drainline-section.png', 450, true, 0, 0.12);
    ok(r0.bot >= r0.slab - 1, 'the channel does not go under the slab: ' + r0.bot + ' vs ' + r0.slab);
    await section(ids[0], 'w11-drainline-3d.png', 450, false, 0.6, 0.6);
    await section(ids[1], 'w11-drainprofile-section.png', 450, true, 0, 0.12);
    await section(ids[1], 'w11-drainprofile-3d.png', 450, false, 0.6, 0.6);
    await section(ids[2], 'w11-drainpoint-section.png', 200, true, 0, 0.12);
    await section(ids[2], 'w11-drainpoint-3d.png', 200, false, 0.6, 0.6);
    ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
