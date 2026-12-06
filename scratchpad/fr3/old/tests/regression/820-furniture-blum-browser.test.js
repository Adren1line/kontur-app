// Blum hardware from the models in 3D (real browser, playwright): a wardrobe with hinged doors gets the hinges (cups in the doors) and the mounting
// plates on the side panels, a chest of drawers with TANDEMBOX antaro gets the boxes; the files dist/models/blum-*.kmb are requested on the first 3D
// build; the old graphics (the bottom and the back of the drawer as LDSP boxes, the two plates of the open drawer) is gone while the model stands.
// Pictures: tests/out/mf1-wardrobe-closed|open|near.png, mf1-tumba-closed|open.png.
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
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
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
        const mk = (pr, x, cfg) => {
          const e = K.cwCreate([{ a: K.P(x, 300), b: K.P(x + 1500, 300) }], pr, e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
          Object.assign(e.cfg, cfg || {});
          return e;
        };
        window.__w = mk('wardrobe', 0, { H: 1400, sec: 0 });
        window.__t = mk('tumba', 2500, { drawer: 'tandembox' });
        K.changed();
        K.setView('3d');
      });
      const idle = () =>
        pg.waitForFunction(() => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        }, null, { timeout: 60000 });
      const parts = id =>
        pg.evaluate(id => {
          const o = window.__kontur.V3.objs.get(window[id].id);
          const s = new Map();
          o.obj.traverse(m => {
            const p = m.userData && m.userData.part;
            if (p) s.set(p, (s.get(p) || 0) + 1);
          });
          return [...s.keys()];
        }, id);
      const cam = (id, zoom, az, el, dx, dz) =>
        pg.evaluate(({ id, zoom, az, el, dx, dz }) => {
          const K = window.__kontur, V3 = K.V3, e = window[id];
          const bx = new THREE.Box3().setFromObject(V3.objs.get(e.id).obj),
            c = bx.getCenter(new THREE.Vector3());
          // dx, dz: offsets from the lower left front corner of the box (−1e4 — use the centre)
          const t = new THREE.Vector3(dx === null ? c.x : bx.min.x + dx, dx === null ? c.y : bx.max.y - 60, dz === null ? c.z : bx.min.z + dz);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, zoom);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        }, { id, zoom, az, el, dx, dz });
      const shot = async name => {
        await pg.waitForTimeout(700);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'mf1-' + name + '.png') });
      };
      await idle();
      // wait for the models: hinges, plates, drawers
      await pg.waitForFunction(() => {
        const o = window.__kontur.V3.objs.get(window.__w.id);
        let n = 0;
        o && o.obj.traverse(m => m.userData && /^Blum .*петля/.test(m.userData.part || '') && n++);
        return n > 0;
      }, null, { timeout: 60000 });
      await pg.waitForTimeout(1500);
      await idle();
      let ps = await parts('__w');
      ok(ps.some(p => /^Blum .* петля/.test(p)), 'hinges: ' + ps.join('|'));
      ok(ps.some(p => /^Blum .* ответная планка/.test(p)), 'plates: ' + ps.join('|'));
      const hingeArts = new Set(ps.filter(p => /петля$/.test(p)).map(p => p.split(' ')[1]));
      ok(hingeArts.size >= 1, 'hinge articles: ' + [...hingeArts]);
      await pg.waitForFunction(() => {
        const o = window.__kontur.V3.objs.get(window.__t.id);
        let n = 0;
        o && o.obj.traverse(m => m.userData && /TANDEMBOX antaro M/.test(m.userData.part || '') && n++);
        return n > 0;
      }, null, { timeout: 60000 });
      const pt = await parts('__t');
      ok(pt.some(p => /TANDEMBOX antaro M/.test(p)), 'drawer boxes: ' + pt.join('|'));
      ok(!pt.some(p => /^Дно ящика|^Задняя стенка ящика/.test(p)), 'no old LDSP drawer bottoms: ' + pt.join('|'));
      await cam('__w', 4200, -0.4, 0.2, null, null);
      await shot('wardrobe-closed');
      await cam('__w', 380, -0.5, 0.15, 30, 330);
      await shot('wardrobe-near');
      await pg.evaluate(() => { window.__w.cfg.showOpen = true; window.__t.cfg.showOpen = true; window.__kontur.changed(); });
      await idle();
      await pg.waitForTimeout(1500);
      await cam('__w', 4200, -0.7, 0.25, null, null);
      await shot('wardrobe-open');
      await cam('__w', 330, -0.9, 0.12, 40, 330);
      await shot('wardrobe-open-near');
      await cam('__t', 2600, -0.6, 0.35, null, null);
      await shot('tumba-open');
      await pg.evaluate(() => { window.__t.cfg.showOpen = false; window.__kontur.changed(); });
      await idle();
      await pg.waitForTimeout(800);
      await cam('__t', 2600, -0.6, 0.35, null, null);
      await shot('tumba-closed');
      ok(new Set(hits).size === hits.length, 'each model is requested once: ' + hits.join(','));
      ok(errs.length === 0, 'no page errors: ' + errs.join('; '));
      console.log('requested:', hits.join(','));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.message);
  }
})();
