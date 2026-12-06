// Supports of the TECE drains from the models in a real browser (playwright): the channel, the profile and the point drain stand on the supports of the manufacturer (sole on the slab,
// clip at the seat of the body, the rod of the height of the floor); each model of a leg is requested once; pictures tests/out/dl1-*.png (the channel from below and from the side like
// the photo of the owner, the profile, the point drain, a section of the floor).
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
    for (const id of [
      'tece-600900',
      'tece-600972',
      'tece-650001',
      'tece-670900',
      'tece-673002',
      'tece-3660003',
      'tece-3601500',
      'tece-660003',
      'tece-674000',
      'tece-3690007'
    ])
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
      const mk = (cfg, p) =>
        K.addEnt({
          type: 'fix',
          kind: 'fdrain',
          p,
          rot: 0,
          z: 0,
          cfg: { ...K.FIXK.fdrain.cfg(), ...cfg },
          layer: 'Сантехника'
        });
      // the places inside the zone of the floor (the floor level is known only there)
      const at = (dx, dy) => {
        for (const k of [1, 0.7, 0.5, 0.3, 0.15, 0]) {
          const p = K.P(c.x + dx * k, c.y + dy * k);
          if (K.floorAt(p).zone) return p;
        }
        return c;
      };
      const d = [
        mk({ model: 'tdl', L: 900, low: false, base: true, sd: 0 }, at(-700, -400)),
        mk({ model: 'tdp', L: 900, low: false, fin: 'satin', hair: false }, at(0, 400)),
        mk({ model: 'tdpt', size: 150, grate: 'grate', low: false }, at(700, -400))
      ];
      // the top of the slab 135 mm under the finished floor (0): inside the travel of the supports of all three sets (channel 120–139, profile 95–194, point drain from 133)
      const L = K.LV();
      (L.list.find(l => l.id === L.cur) || L.list[0]).top = -135;
      K.changed();
      return d.map(e => e.id);
    });
    await pg.evaluate(ids => (window.__d = ids), ids);
    await pg.evaluate(() => window.__kontur.setView('3d'));
    await pg.waitForFunction(() => window.__kontur.V3.objs && window.__kontur.V3.objs.size > 0, null, {
      timeout: 60000
    });
    for (
      let i = 0;
      i < 120 && !['tece-660003.kmb', 'tece-674000.kmb', 'tece-3690007.kmb'].every(f => hits.includes(f));
      i++
    )
      await pg.waitForTimeout(1000);
    await pg.waitForTimeout(6000);
    await pg.evaluate(() => {
      window.__kontur.changed();
      window.__kontur.req3 && window.__kontur.req3();
    });
    await pg.waitForTimeout(6000);
    ok(
      ['tece-660003.kmb', 'tece-674000.kmb', 'tece-3690007.kmb'].every(f => hits.filter(h => h === f).length === 1),
      'each model of a leg is requested once: ' + hits.join(',')
    );
    // the legs in the scene: parts of the models of the supports, the sole on the slab, the number of the soles
    const info = await pg.evaluate(() => {
      const K = window.__kontur;
      return window.__d.map(id => {
        const e = K.byId(id),
          F = K.floorAt(e.p);
        const o = K.V3.objs.get(id);
        const legs = o.obj.children.filter(
          m => m.userData && !m.userData.edge && /TECE (660003|674000|3690007):/.test(m.userData.part || '')
        );
        const b = new THREE.Box3();
        legs.forEach(m => b.expandByObject(m));
        const stand = o.obj.children.filter(
          m => m.userData && !m.userData.edge && /Монтажные ножки/.test(m.userData.part || '')
        );
        return {
          parts: [...new Set(o.obj.children.map(m => m.userData && m.userData.part))].slice(0, 12),
          n: legs.length,
          lo: b.min.z - F.slabTop,
          hi: b.max.z - F.ffl,
          avail: F.ffl - F.slabTop,
          stand: stand.length
        };
      });
    });
    info.forEach((x, i) => {
      ok(x.n > 0, 'drain ' + i + ': the legs of the models are in the scene ' + JSON.stringify(x.parts));
      ok(Math.abs(x.lo) < 0.6, 'drain ' + i + ': the bottom of the soles is on the slab ' + x.lo);
      ok(x.stand === 0, 'drain ' + i + ': no stand-in legs');
      ok(
        x.avail > 120 && x.avail < 139,
        'drain ' + i + ': the floor ' + x.avail + ' mm is inside the travel of the supports'
      );
    });
    // own scene: the slab as a dark plane at the level of the slab (the screed is not drawn: the channel stands on its legs over the slab, as on the photo of the owner)
    const shot = async (id, name, o) => {
      const url = await pg.evaluate(
        ({ id, o }) => {
          const K = window.__kontur,
            e = K.byId(id);
          const ob = K.V3.objs.get(id);
          const F = K.floorAt(e.p);
          const bb = new THREE.Box3();
          ob.obj.children.filter(m => m.userData && !m.userData.edge).forEach(m => bb.expandByObject(m));
          const c = bb.getCenter(new THREE.Vector3());
          const t = new THREE.Vector3(c.x + (o.dx || 0), c.y + (o.dy || 0), F.slabTop + (o.dz != null ? o.dz : 40));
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
          gp.position.set(c.x, c.y, F.slabTop - 0.3);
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
    await shot(ids[0], 'dl1-channel-legs.png', { dx: -300, dist: 520, az: 0.75, el: 0.16, dz: 50 });
    await shot(ids[0], 'dl1-channel-end.png', { dx: 300, dist: 900, az: -0.55, el: 0.2, dz: 40 });
    await shot(ids[1], 'dl1-profile-legs.png', { dx: 250, dist: 700, az: 0.7, el: 0.2, dz: 60 });
    await shot(ids[2], 'dl1-point-legs.png', { dist: 520, az: 0.7, el: 0.22, dz: 70 });
    await shot(ids[0], 'dl1-channel-section.png', { dist: 1100, az: 0, el: 0.1, dz: 70, clip: true });
    ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
    ok(!pg.__warns.length, 'no message when the models are loaded');
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
