// The overflow tube of the bath siphon Viega Multiplex in a real browser (playwright), mx1: built-in baths of three shapes (rectangular, corner, asymmetric) in the room, the siphon under the drain,
// the cover on the wall of the bowl, the sleeve of the model and the corrugated hose between them; the pictures in the X-ray (the bowl is transparent) from the side and from below, before (the kit of the
// old version: no sleeve, no hose) and after: tests/out/mx1-*.png. @timeout 500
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
    const IDS = ['viega-multiplex'];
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
        add('bath', { type: 'built', w: 1700, d: 750, h: 600 }, at(600, -400)),
        add('bath', { type: 'built', shape: 'corner', w: 1500, d: 1500, h: 600 }, at(-600, 300)),
        add('bath', { type: 'built', shape: 'asymL', w: 1700, d: 800, h: 600 }, at(600, 500))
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
    // the sample has a bath of its own (it asks for the model): wait for the three baths of the test
    for (let i = 0; i < 180 && !(await pg.evaluate(() => window.__d.every(id => window.__kontur.V3.objs.has(id)))); i++)
      await pg.waitForTimeout(1000);
    await pg.waitForTimeout(5000);
    await pg.evaluate(() => {
      window.__kontur.changed();
      window.__kontur.req3 && window.__kontur.req3();
    });
    await pg.waitForTimeout(6000);
    ok(hits.filter(h => h === 'viega-multiplex.kmb').length === 1, 'the model is requested once: ' + hits.join(','));
    const parts = await pg.evaluate(() =>
      window.__d.map(id =>
        !window.__kontur.V3.objs.get(id)
          ? ['no object ' + id]
          : [...new Set(window.__kontur.V3.objs.get(id).obj.children.map(m => m.userData && m.userData.part))]
      )
    );
    for (const [i, nm] of ['rectangular', 'corner', 'asymmetric'].entries())
      ok(
        parts[i].some(p => /Multiplex: корпус/.test(p)) &&
          parts[i].some(p => /Multiplex: труба перелива/.test(p)) &&
          parts[i].some(p => /^Труба перелива/.test(p)) &&
          parts[i].some(p => /накладка перелива/.test(p)),
        nm + ': siphon, sleeve, hose and cover in the scene ' + parts[i].join(',')
      );
    // own scene: the object cloned, the bowl transparent (X-ray), `old` hides the sleeve and the hose (the kit of the old version), the camera at the kit by the angles
    const shot = async (id, name, o) => {
      const url = await pg.evaluate(
        ({ id, o }) => {
          const K = window.__kontur;
          const ob = K.V3.objs.get(id);
          const kit = q => q.userData && /Multiplex|^Труба перелива/.test(q.userData.part || '');
          const bb = new THREE.Box3();
          ob.obj.children.filter(kit).forEach(m => bb.expandByObject(m));
          const c = bb.getCenter(new THREE.Vector3());
          const t = new THREE.Vector3(c.x + (o.dx || 0), c.y + (o.dy || 0), c.z + (o.dz || 0));
          const sc = new THREE.Scene();
          sc.background = new THREE.Color(0x2f3033);
          sc.add(new THREE.HemisphereLight(0xffffff, 0x666666, 0.95));
          const dl = new THREE.DirectionalLight(0xffffff, 0.7);
          dl.position.set(-400, -700, 900);
          sc.add(dl);
          const cl = ob.obj.clone(true);
          cl.traverse(q => {
            if (!q.material) return;
            const pt = (q.userData && q.userData.part) || '';
            [].concat(q.material).forEach(m => (m.side = THREE.DoubleSide));
            if (o.old && /^Труба перелива|Multiplex: труба перелива/.test(pt)) q.visible = false;
            if (q.userData && q.userData.edge && !kit(q)) q.visible = false;
            if (!kit(q) && !/Смеситель/.test(pt)) {
              [].concat(q.material).forEach(m => {
                m.transparent = true;
                m.opacity = 0.13;
                m.depthWrite = false;
              });
            }
          });
          sc.add(cl);
          const cv = document.createElement('canvas');
          const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
          r.setSize(1100, 700, false);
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
    const SIDE = { dist: 1700, az: 0, el: 0.02, dz: 0 },
      BELOW = { dist: 1700, az: 0, el: -1.2, dz: 0 },
      END = { dist: 1300, az: -Math.PI / 2, el: 0.12, dz: 0 };
    await shot(ids[0], 'mx1-rect-side-before.png', { ...SIDE, old: true });
    await shot(ids[0], 'mx1-rect-below-before.png', { ...BELOW, old: true });
    for (const [i, nm] of ['rect', 'corner', 'asym'].entries()) {
      await shot(ids[i], `mx1-${nm}-side-after.png`, SIDE);
      await shot(ids[i], `mx1-${nm}-below-after.png`, BELOW);
      await shot(ids[i], `mx1-${nm}-end-after.png`, END);
    }
    ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
