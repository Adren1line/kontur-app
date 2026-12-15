// fe5: eccentric shelf supports in a real browser: the window «Конструктор корпусной мебели» (3D) with a wardrobe whose loose shelves stand on the supports of view A
// (plastic housing + pin 20) and of view B (eccentric Ø15 + rod 44), the x-ray view, a close-up of one support from below; the default (pins) draws none. The select
// «Крепление полки» of the window switches the views. Pictures tests/out/fe5-*.png. KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: fe5-before-*.png. No page errors.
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
    const PRE = BEFORE ? 'fe5-before-' : 'fe5-';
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
      const cam = (x, y, z, dist, az, el, zoom) =>
        pg.evaluate(
          ({ x, y, z, dist, az, el, zoom }) => {
            const K = window.__kontur,
              V3 = K.V3;
            const t = new THREE.Vector3(x, y, z);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.minDistance = 1;
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, dist);
            V3.cam.lookAt(t);
            if (V3.cam.isOrthographicCamera) V3.cam.zoom = zoom || 1;
            V3.cam.near = Math.min(V3.cam.near, 5);
            V3.cam.updateProjectionMatrix();
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { x, y, z, dist, az, el, zoom }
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
        const w = K.cwCreate([{ a: K.P(0, 300), b: K.P(1200, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
        w.cfg.shelfFix = 'housing';
        w.cfg.open = 'none';
        const w2 = K.cwCreate([{ a: K.P(1800, 300), b: K.P(3000, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
        w2.cfg.shelfFix = 'cam';
        w2.cfg.open = 'none';
        const w3 = K.cwCreate([{ a: K.P(3600, 300), b: K.P(4800, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
        window.__ids = { a: w.id, b: w2.id, d: w3.id };
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(6000);
      await idle();
      const ids = await pg.evaluate(() => window.__ids);
      const supBox = (id, re) =>
        pg.evaluate(
          ({ id, re }) => {
            const o = window.__kontur.V3.objs.get(id);
            o.obj.updateMatrixWorld(true);
            const bx = new THREE.Box3();
            let n = 0;
            const R = new RegExp(re);
            o.obj.traverse(m => {
              const p = m.userData && m.userData.part;
              if (p && R.test(p) && m.geometry) (bx.expandByObject(m), n++);
            });
            return { n, min: bx.min.toArray(), max: bx.max.toArray() };
          },
          { id, re }
        );
      const RE_A = 'корпус \\(пластик\\)|Штифт-винт',
        RE_B = 'Эксцентрик полкодержателя|Шток стяжки';
      const FR = 'Фасад|Дверц|Ящик|Ручк|Цоколь|Штанг';
      await show([ids.a, ids.b, ids.d], FR);
      await cam(2400, 600, 1100, 6500, Math.PI + 0.4, 0.2);
      await shot('three-wardrobes');
      // the front support of the lowest shelf at the left end: the lowest plane of the housing / eccentric (the underside of the rim / the top face of the eccentric)
      const anchor = (id, re, top) =>
        pg.evaluate(
          ({ id, re, top }) => {
            const o = window.__kontur.V3.objs.get(id);
            o.obj.updateMatrixWorld(true);
            const R = new RegExp(re),
              P = [];
            o.obj.traverse(m => {
              const p = m.userData && m.userData.part;
              if (!(p && R.test(p) && m.geometry && m.geometry.attributes.position)) return;
              const a = m.geometry.attributes.position;
              for (let i = 0; i < a.count; i++) P.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld));
            });
            const z0 = P.reduce((m, v) => Math.min(m, v.z), Infinity); // a loop, not Math.min(...P): the spread of 100k+ vertices overflows the stack
            const L = P.filter(v => Math.abs(v.z - z0) < 0.05);
            const y1 = L.reduce((m, v) => Math.max(m, v.y), -Infinity);
            const F = L.filter(v => v.y > y1 - 30);
            const x0 = F.reduce((m, v) => Math.min(m, v.x), Infinity);
            const C = F.filter(v => v.x < x0 + 30);
            const c0 = new THREE.Vector3(C.reduce((s, v) => s + v.x, 0) / C.length, C.reduce((s, v) => s + v.y, 0) / C.length, z0);
            const N = P.filter(v => v.distanceTo(c0) < 28),
              bx = new THREE.Box3().setFromPoints(N),
              c = bx.getCenter(new THREE.Vector3());
            return [c.x, c.y, c.z];
          },
          { id, re, top }
        );
      const ONLY = '^(?!.*(корпус \\(пластик\\)|Эксцентрик полкодержателя|Штифт-винт|Шток стяжки)).*$';
      const ca = await anchor(ids.a, RE_A.split('|')[0], false),
        cb = await anchor(ids.b, 'Эксцентрик полкодержателя', false);
      console.log('anchors', JSON.stringify(ca), JSON.stringify(cb));
      const closeup = async (id, c, dist, az, el, name) => {
        await show([id], ONLY);
        await cam(c[0], c[1], c[2], dist, az, el, 8);
        await pg.waitForTimeout(1500);
        await idle();
        await show([id], ONLY); // the scene may have been rebuilt meanwhile: hide the rest again
        await cam(c[0], c[1], c[2], dist, az, el, 8);
        await shot(name);
      };
      await closeup(ids.a, ca, 170, Math.PI + 0.6, 0.35, 'closeup-a');
      await closeup(ids.a, ca, 85, Math.PI + 0.9, 0.45, 'closeup-a-near');
      await closeup(ids.b, cb, 120, Math.PI + 0.6, -0.35, 'closeup-b');
      await closeup(ids.b, cb, 50, Math.PI + 0.8, -0.5, 'closeup-b-near');
      const BA = await supBox(ids.a, RE_A),
        BB = await supBox(ids.b, RE_B),
        BD = await supBox(ids.d, RE_A + '|' + RE_B);
      console.log('A', JSON.stringify(BA), 'B', JSON.stringify(BB), 'default', JSON.stringify(BD));
      if (!BEFORE) {
        ok(BA.n > 0 && BB.n > 0, 'supports of both views are drawn: ' + BA.n + ' ' + BB.n);
        ok(BD.n === 0, 'the default draws no supports: ' + BD.n);
      }
      // the constructor window: the select, the 3D, the x-ray
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        const e = K.cwCreate([{ a: K.P(0, 300), b: K.P(1800, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
        K.changed();
        K.openCasework(e.id);
        window.__wid = e.id;
      });
      await pg.waitForTimeout(1500);
      await pg.evaluate(() => document.querySelectorAll('#cwdlg details.bld-det').forEach(d => (d.open = true)));
      const sel = pg.locator('#cwdlg select[data-cw="shelfFix"]');
      ok((await sel.count()) === 1 || BEFORE, 'the select «Крепление полки» is in the window');
      if (!BEFORE) {
        const opts = await sel.evaluate(s => [...s.options].map(o => o.value + ':' + o.textContent));
        ok(opts.length === 3 && opts[0].startsWith(':') && /housing/.test(opts[1]) && /cam/.test(opts[2]), 'options ' + opts.join(' | '));
        await sel.selectOption('housing');
        await pg.waitForTimeout(500);
        ok((await pg.evaluate(() => window.__kontur.byId(window.__wid).cfg.shelfFix)) === 'housing', 'the choice is stored in cfg');
      }
      await pg.click('#cwdlg [data-cwm="3d"]');
      await pg.waitForTimeout(3500);
      const win = pg.locator('#cwdlg');
      await win.screenshot({ path: path.join(OUT, PRE + 'window-a.png') });
      const cv = pg.locator('#cw3');
      const bb = await cv.boundingBox();
      const drag = async (dx, dy) => {
        await pg.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
        await pg.mouse.down();
        await pg.mouse.move(bb.x + bb.width / 2 + dx, bb.y + bb.height / 2 + dy, { steps: 8 });
        await pg.mouse.up();
        await pg.waitForTimeout(800);
      };
      await pg.click('#cwdlg [data-cwm="xray"]');
      await pg.waitForTimeout(1500);
      await win.screenshot({ path: path.join(OUT, PRE + 'window-a-xray.png') });
      await drag(0, -170);
      await win.screenshot({ path: path.join(OUT, PRE + 'window-a-xray-below.png') });
      await pg.mouse.move(bb.x + bb.width * 0.5, bb.y + bb.height * 0.5);
      for (let i = 0; i < 3; i++) await pg.mouse.wheel(0, -200);
      await pg.waitForTimeout(800);
      await win.screenshot({ path: path.join(OUT, PRE + 'window-a-xray-closer.png') });
      if (!BEFORE) {
        await pg.evaluate(() => {
          const s = document.querySelector('#cwdlg select[data-cw="shelfFix"]');
          s.value = 'cam';
          s.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await pg.waitForTimeout(2000);
        await win.screenshot({ path: path.join(OUT, PRE + 'window-b-xray-closer.png') });
        ok((await pg.evaluate(() => window.__kontur.byId(window.__wid).cfg.shelfFix)) === 'cam', 'view B chosen');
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
