// fc6: the holes of the drilling and the confirmats in 3D, in a real browser: a wardrobe (casework) with the confirmats set in the panels (the heads with the hexagonal
// socket in the countersinks of the side panels, the caps over them, the ends of the shelves with the screws inside), the door cups in the round pockets of the doors, the
// eccentric of the shelf in its hole; the x-ray keeps the hardware solid. Pictures tests/out/fc6-*.png. KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: fc6-before-*.png. No page errors.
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
    const PRE = BEFORE ? 'fc6-before-' : 'fc6-';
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
      // the part (tag) names of an entity and the centre of the first cluster of a part by a regexp
      const centre = (id, re, k = 0) =>
        pg.evaluate(
          ({ id, re, k }) => {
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
            if (!P.length) return null;
            // clusters by distance 30
            const C = [];
            for (const v of P) {
              const c = C.find(q => q.c.distanceTo(v) < 30);
              if (c) (c.n++, c.pts.push(v));
              else C.push({ c: v.clone(), n: 1, pts: [v] });
            }
            C.sort((a, b) => a.c.x - b.c.x || a.c.z - b.c.z);
            const q = C[Math.min(k, C.length - 1)],
              bx = new THREE.Box3().setFromPoints(q.pts).getCenter(new THREE.Vector3());
            return { c: [bx.x, bx.y, bx.z], n: C.length };
          },
          { id, re, k }
        );
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.addEnt({ type: 'wall', a: K.P(-500, 500), b: K.P(5000, 500), th: 200, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
        const w = K.cwCreate([{ a: K.P(0, 300), b: K.P(1200, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
        const w2 = K.cwCreate([{ a: K.P(1800, 300), b: K.P(3000, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
        w2.cfg.shelfFix = 'cam';
        w2.cfg.open = 'none';
        window.__ids = { a: w.id, b: w2.id };
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(6000);
      await idle();
      const ids = await pg.evaluate(() => window.__ids);
      await pg.waitForTimeout(8000);
      await idle();
      console.log('parts', JSON.stringify(await names(ids.a)));
      const RE_C = 'Конфирмат \\(сталь',
        RE_CAP = 'Заглушка конфирмата';
      const nc = await centre(ids.a, RE_C),
        ncap = await centre(ids.a, RE_CAP);
      console.log('confirmats', JSON.stringify(nc), 'caps', JSON.stringify(ncap));
      if (!BEFORE) ok(nc && nc.n > 8 && ncap && ncap.n > 8, 'confirmats and caps in 3D: ' + (nc && nc.n));
      const FR = 'Фасад|Дверц|Ящик|Ручк|Цоколь|Штанг';
      await show([ids.a, ids.b], FR);
      await cam(1500, 600, 1100, 5500, Math.PI + 0.5, 0.25);
      await shot('overview');
      // caps over the heads on the side panel (outside), then without caps: the heads with the socket in the countersink
      const back = (c, d, az, el, name) => cam(c[0], c[1], c[2], d, az, el, 8).then(() => pg.waitForTimeout(1500)).then(() => idle()).then(() => shot(name));
      if (ncap) {
        const hideAll = FR + '|^(?!.*(Конфирмат|Заглушка)).*$';
        await show([ids.a], '^(?!.*(Конфирмат|Заглушка|Боковина|Полка|Крыша|Дно)).*$');
        await back(ncap.c, 90, Math.PI + 0.6, 0.35, 'cap-closeup');
        await show([ids.a], FR + '|' + RE_CAP);
        await back(nc.c, 45, Math.PI + 0.5, 0.3, 'head-socket-closeup');
        await show([ids.a], FR + '|' + RE_CAP);
        await back(nc.c, 260, Math.PI + 1.2, 0.5, 'joint-closeup');
        void hideAll;
      }
      // a door with its cup in the pocket, seen from inside (the hinge models must be loaded: the door part, the hinge parts)
      const doorNames = (await names(ids.a)).filter(n => /Фасад|Петля|петл/i.test(n));
      console.log('door parts', JSON.stringify(doorNames));
      await show([ids.a], '^(?!.*(Фасад|Петл|петл)).*$');
      const hc = await centre(ids.a, 'Петля|петл|CLIP');
      if (hc) await back(hc.c, 160, 0.5, 0.25, 'hinge-cup-inside');
      // the same door without the hinge: the round pocket of the cup in the back of the door
      if (hc) {
        await show([ids.a], '^(?!.*Фасады).*$');
        await back([hc.c[0], hc.c[1], hc.c[2]], 110, 0.4, 0.2, 'door-pocket');
      }
      // the eccentric in the shelf: the wardrobe of the second kind
      await show([ids.b], FR);
      const ec = await centre(ids.b, 'Эксцентрик полкодержателя');
      if (ec) await back(ec.c, 120, Math.PI + 0.6, -0.4, 'eccentric-closeup');
      // the constructor window: the x-ray keeps the screws and the caps solid, the panels are glass
      await pg.evaluate(id => {
        const K = window.__kontur;
        K.openCasework(id);
      }, ids.a);
      await pg.waitForTimeout(1500);
      await pg.click('#cwdlg [data-cwm="3d"]');
      await pg.waitForTimeout(3500);
      await pg.click('#cwdlg [data-cwm="xray"]');
      await pg.waitForTimeout(2500);
      await pg.locator('#cwdlg').screenshot({ path: path.join(OUT, PRE + 'window-xray.png') });
      if (!BEFORE) ok(errs.length === 0, 'page errors: ' + errs.join(' | '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
