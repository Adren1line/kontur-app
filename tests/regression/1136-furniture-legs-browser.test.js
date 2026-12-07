// fk4: the adjustable legs of the cabinet generator (real browser): the window «Конструктор корпусной мебели» (3D) with the wardrobe on legs — the default view
// and from below / from the side (a drag), the general 3D of the same wardrobe without the fronts and the plinth, the cab module on legs; the box plinth has no legs.
// Pictures tests/out/fk4-*.png. KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: fk4-before-*.png. No page errors.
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
    const PRE = BEFORE ? 'fk4-before-' : 'fk4-';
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
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.addEnt({ type: 'wall', a: K.P(-500, 500), b: K.P(5000, 500), th: 200, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
        const w = K.cwCreate([{ a: K.P(0, 300), b: K.P(2400, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
        w.cfg.base = 'legs';
        w.cfg.plH = 100;
        const pl = K.cwCreate([{ a: K.P(2800, 300), b: K.P(3800, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
        pl.cfg.base = 'plinth';
        pl.cfg.plH = 80;
        const cab = K.addEnt({ type: 'cab', p: K.P(4300, 300), rot: 0, cfg: { ...K.perf.cbDefaults('bedside') }, layer: 'Мебель' });
        window.__ids = { w: w.id, pl: pl.id, cab: cab.id };
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(6000);
      await idle();
      const ids = await pg.evaluate(() => window.__ids);
      console.log('parts', (await names(ids.w)).join(' | '));
      const FR = 'Фасад|Дверц|Ящик|Ручк|Цоколь|Полк|Штанг';
      await show([ids.w], '');
      await cam(1200, 300, 900, 4200, 0.5, 0.2);
      await shot('wardrobe');
      await show([ids.w], FR);
      await cam(1200, 600, 150, 2800, 0.55, 0.12);
      await shot('wardrobe-legs');
      await cam(1200, 600, 0, 2800, 0.5, -0.6);
      await shot('wardrobe-below');
      const LB = await legBox(ids.w);
      console.log('legs of the wardrobe', JSON.stringify(LB));
      const PB = await legBox(ids.pl);
      // the plinth box: the conventional levelling feet inside (the plinth and the fronts taken off), from the front and from below
      const footBox = id =>
        pg.evaluate(id => {
          const o = window.__kontur.V3.objs.get(id);
          o.obj.updateMatrixWorld(true);
          const bx = new THREE.Box3();
          let n = 0;
          o.obj.traverse(m => {
            if (m.userData && m.userData.part === 'Подпятник (условная графика)' && m.geometry) (bx.expandByObject(m), n++);
          });
          return { n, min: bx.min.toArray(), max: bx.max.toArray() };
        }, id);
      await show([ids.pl], FR);
      await cam(3300, 600, 100, 1800, 0.5, 0.12);
      await shot('plinth-feet');
      await cam(3300, 600, 0, 1800, 0.5, -0.6);
      await shot('plinth-feet-below');
      const FB = await footBox(ids.pl);
      console.log('feet of the plinth box', JSON.stringify(FB));
      await show([ids.cab], '');
      await cam(4300, 450, 100, 1400, 0.5, 0.05);
      await shot('cab');
      const CB = await legBox(ids.cab);
      if (!BEFORE) {
        ok(LB.n > 0, 'wardrobe legs are the model: ' + LB.n);
        ok(Math.abs(LB.min[2]) < 1 && Math.abs(LB.max[2] - 100) < 1.5, 'legs from the floor to the bottom: ' + LB.min[2] + '..' + LB.max[2]);
        ok(CB.n > 0, 'cab legs');
        ok(PB.n === 0, 'the plinth box has no leg models');
        ok(FB.n > 0 && Math.abs(FB.min[2]) < 1 && Math.abs(FB.max[2] - 80) < 1, 'the feet of the plinth box: ' + JSON.stringify(FB));
      }
      // the constructor window: the 3D with the legs without rebuilding by hand (the model has arrived while the window is open)
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        const e = K.cwCreate([{ a: K.P(0, 300), b: K.P(2400, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
        e.cfg.base = 'legs';
        K.changed();
        K.openCasework(e.id);
      });
      await pg.waitForTimeout(1500);
      await pg.click('#cwdlg [data-cwm="3d"]');
      await pg.waitForTimeout(2500);
      const win = pg.locator('#cwdlg');
      await win.screenshot({ path: path.join(OUT, PRE + 'window-front.png') });
      const cv = pg.locator('#cw3');
      const bb = await cv.boundingBox();
      // drag up: the view from below / lower
      await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await pg.mouse.down();
      await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2 - 140, { steps: 8 });
      await pg.mouse.up();
      await pg.waitForTimeout(800);
      await win.screenshot({ path: path.join(OUT, PRE + 'window-low.png') });
      await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await pg.mouse.down();
      await pg.mouse.move(bb.x + bb.width / 2 + 220, bb.y + bb.height / 2 - 40, { steps: 8 });
      await pg.mouse.up();
      await pg.waitForTimeout(800);
      await win.screenshot({ path: path.join(OUT, PRE + 'window-side.png') });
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
