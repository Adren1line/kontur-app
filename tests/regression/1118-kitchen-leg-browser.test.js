// fk3: the adjustable kitchen leg in 3D (real browser, playwright, dist/kontur.html over http): the kitchen base units on the model legs — from the front,
// with the fronts and the plinth taken off (the legs under the carcass), from below, the leg close up at the smallest (≈ travel min) and the largest
// (≈ travel max) height, the bedside cabinet on legs and the chest of drawers on legs. Pictures tests/out/fk3-<…>.png; KONTUR_BEFORE=1 + KONTUR_DIST=<old dist> —
// the same scene from the old build: tests/out/fk3-before-*.png. No page errors.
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
    const BEFORE = !!process.env.KONTUR_BEFORE;
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    const PRE = BEFORE ? 'fk3-before-' : 'fk3-';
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
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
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
            V3.cam.lookAt(t);
            V3.cam.near = Math.min(V3.cam.near, 5);
            V3.cam.updateProjectionMatrix();
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { x, y, z, dist, az, el }
        );
      const shot = async name => {
        await pg.waitForTimeout(900);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      // only the entities of ids; hide: a regexp of the parts to take off
      const show = (ids, hide) =>
        pg.evaluate(
          ({ ids, hide }) => {
            const K = window.__kontur,
              V3 = K.V3,
              keep = new Set(),
              re = hide ? new RegExp(hide) : null;
            for (const id of ids) {
              const o = V3.objs.get(id);
              if (!o) continue;
              o.obj.traverse(m => keep.add(m));
              let up = o.obj.parent;
              while (up) (keep.add(up), (up = up.parent));
            }
            V3.scene.traverse(m => {
              if (m.isMesh || m.isLine || m.isPoints || m.isSprite) {
                const p = (m.userData && m.userData.part) || '';
                m.visible = keep.has(m) && !(re && re.test(p));
              }
            });
          },
          { ids, hide }
        );
      const names = id =>
        pg.evaluate(id => {
          const s = new Set();
          window.__kontur.V3.objs.get(id).obj.traverse(m => m.userData && m.userData.part && s.add(m.userData.part));
          return [...s];
        }, id);
      // the bounding box of the leg parts of an entity
      const legBox = id =>
        pg.evaluate(id => {
          const o = window.__kontur.V3.objs.get(id);
          o.obj.updateMatrixWorld(true);
          const bx = new THREE.Box3();
          let n = 0;
          o.obj.traverse(m => {
            const p = m.userData && m.userData.part;
            if (p && /регулируемая 100 мм/.test(p) && m.geometry) {
              bx.expandByObject(m);
              n++;
            }
          });
          return { n, min: bx.min.toArray(), max: bx.max.toArray() };
        }, id);
      // --- scene: a wall, the kitchen of base units, a bedside cabinet and the chest of drawers on legs
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.addEnt({ type: 'wall', a: K.P(-500, -100), b: K.P(9000, -100), th: 200, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
        const kit = K.addEnt({ type: 'kitchen', runs: [{ a: K.P(0, 0), b: K.P(2400, 0) }], cfg: K.kit.kitDefaults(), mods: [], layer: 'Кухня' });
        K.kit.kitAutofill && K.kit.kitAutofill(kit);
        const mono = K.addEnt({ type: 'kitchen', runs: [{ a: K.P(4000, 0), b: K.P(4600, 0) }], cfg: K.kit.kitDefaults(), mods: [], layer: 'Кухня' });
        mono.cfg.legs = 89;
        mono.mods = [{ id: 1, kind: 'b_door', w: 600, run: 0 }];
        const mono2 = K.addEnt({ type: 'kitchen', runs: [{ a: K.P(5400, 0), b: K.P(6000, 0) }], cfg: K.kit.kitDefaults(), mods: [], layer: 'Кухня' });
        mono2.cfg.legs = 131.4;
        mono2.mods = [{ id: 1, kind: 'b_door', w: 600, run: 0 }];
        const mono3 = K.addEnt({ type: 'kitchen', runs: [{ a: K.P(8000, 0), b: K.P(8600, 0) }], cfg: K.kit.kitDefaults(), mods: [], layer: 'Кухня' });
        mono3.cfg.legs = 160;
        mono3.mods = [{ id: 1, kind: 'b_door', w: 600, run: 0 }];
        const cab = K.addEnt({ type: 'cab', p: K.P(7000, 300), rot: 0, cfg: { ...K.perf.cbDefaults('bedside') }, layer: 'Мебель' });
        window.__ids = { kit: kit.id, mono: mono.id, mono2: mono2.id, mono3: mono3.id, cab: cab.id };
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(6000);
      await idle();
      const ids = await pg.evaluate(() => window.__ids);
      console.log('parts', (await names(ids.kit)).join(' | '));
      // 1. the whole kitchen from the front, low
      await show([ids.kit], '');
      await cam(1200, 300, 500, 3200, 0.5, 0.25);
      await shot('kit-front');
      // 2. the fronts, the plinth and the worktop taken off: the legs under the carcass
      const FR = 'Фасад|Дверц|Ящик|Столешн|Цоколь|Ручк|Фартук|Мойк|Смесит|Варочн|Вытяж|Духов|Техник|Полк';
      await show([ids.kit], FR);
      await cam(1200, 300, 150, 2200, 0.55, 0.12);
      await shot('kit-legs');
      // 3. from below (the floor and the wall are not shown)
      await cam(1200, 300, 0, 2400, 0.5, -0.6);
      await shot('kit-below');
      const KB = await legBox(ids.kit);
      console.log('legs of the kitchen', JSON.stringify(KB));
      // 4. the leg close up: the smallest (89), the largest (131.4, the thread end) and above the travel (160: the leg stands at the largest, the gap is open)
      for (const [nm, id] of [['min', ids.mono], ['max', ids.mono2], ['over', ids.mono3]]) {
        await show([id], FR);
        const B = await legBox(id);
        console.log(nm, JSON.stringify(B));
        // the first (back left) leg: the corner of the box of the leg parts is the edge of its plate
        const cx = B.min[0] + 30,
          cy = B.min[1] + 30;
        await cam(cx, cy, 55, 330, 0.7, 0.2);
        await shot('leg-' + nm);
        await cam(cx, cy, 55, 330, 0.7 + Math.PI / 2, 0.0);
        await shot('leg-' + nm + '-side');
        if (!BEFORE) {
          ok(B.n > 0, 'the leg model is in the scene: ' + nm);
          ok(Math.abs(B.min[2]) < 1, 'the sole is on the floor: ' + B.min[2]);
          ok(Math.abs(B.max[2] - (nm === 'min' ? 89.4 : 131.4)) < 1.5, 'the plate of the leg ' + nm + ': ' + B.max[2]);
        }
      }
      // 5. the cabinet on legs
      await show([ids.cab], '');
      await cam(7000, 450, 100, 1400, 0.5, 0.05);
      await shot('cab');
      if (!BEFORE) {
        const cb = await legBox(ids.cab);
        ok(cb.n > 0, 'cabinet legs are the model');
        ok(KB.n > 0, 'kitchen legs are the model');
        ok(hits.includes('kleg-100.kmb'), 'the leg file is requested: ' + hits.join());
        ok(hits.filter(h => h === 'kleg-100.kmb').length === 1, 'and only once');
      }
      if (errs.length) throw new Error('page errors: ' + errs.join('; '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (e) {
    console.log('ERR', e.message);
  }
})();
