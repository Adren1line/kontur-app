// The mechanism of a socket from the library in a real browser (so1): one socket from the front, from the back and cut with its box; blocks of 1, 3 and 5 posts across and
// 3 upright with their frames on a wall and without the frames; the view of the networks (the mechanism through the box); the file of the model is requested once;
// from afar — the stand-in instead of the model. Pictures tests/out/so1-*.png.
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
    const PRE = BEFORE ? 'so1-before-' : 'so1-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const ID = 'atlas-socket';
    if (!BEFORE) ok(fs.existsSync(path.join(DIST, 'models', ID + '.kmb')), ID + ' is not built (npm run build)');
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
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 760 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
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
            V3.cam.near = 5;
            V3.cam.updateProjectionMatrix();
            V3.ctl.minDistance = 10;
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, dist);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { x, y, z, dist, az, el }
        );
      // the scene of the test: its own wall and devices, nothing of the samples is looked at
      await pg.evaluate(() => {
        const K = window.__kontur,
          P = K.P;
        K.V3.batch = false; // no merged copies: the test takes parts of the objects off
        K.sample('flat');
        K.S.ents.length = 0;
        const t = { id: 'wt_so1', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false };
        if (!K.S.wtypes.some(x => x.id === t.id)) K.S.wtypes.push(t);
        K.addEnt({ type: 'wall', a: P(-300, 100), b: P(3400, 100), th: 200, h: 2700, z: 0, wt: 'wt_so1', layer: 'Стены' });
        const dev = (x, mods, orient, o = {}) =>
          K.addEnt({ type: 'dev', kind: 'sock1', p: P(x, 0), rot: 0, z: 1000, group: 1, layer: 'Электрика', blk: { posts: mods.length, orient, series: 'Schneider AtlasDesign', col: 'белый', mods, box: 'auto', ...o } });
        window.__so1 = [
          dev(300, ['s'], 'h'),
          dev(800, ['s', 's', 's'], 'h'),
          dev(1400, ['s', 's', 's', 's', 's'], 'h'),
          dev(1900, ['s', 's', 's'], 'v'),
          dev(2300, ['s', 'sw1', 'rj'], 'h', { col: 'антрацит' }),
          dev(2700, ['s', 's'], 'h', { series: 'Schneider ArtGallery' }),
          dev(3000, ['sc', 's32'], 'v')
        ].map(e => e.id);
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(6000);
      // what is shown: types of elements and the parts of the devices by their tags
      let F = ['.', '^~'];
      const show = async (types, hide = '^~') => (F = [types, hide]);
      const apply = () =>
        pg.evaluate(
          ([types, hide]) => {
            const K = window.__kontur,
              T = new RegExp(types),
              H = new RegExp(hide);
            const st = (window.__st = window.__st || new Map());
            for (const [m, p] of window.__off || []) p.add(m);
            window.__off = [];
            for (const [id, o] of K.V3.objs) {
              const e = K.S.ents.find(x => String(x.id) === String(id)),
                g = o.obj;
              if (!g || !g.isObject3D) continue;
              if (g.parent) st.set(g, g.parent);
              if (e && T.test(e.type)) st.get(g) && !g.parent && st.get(g).add(g);
              else if (g.parent) g.parent.remove(g);
              // out of the group, not `visible`: the level of detail and the cutaway set that by themselves
              const off = [];
              g.traverse(m => m.isMesh && H.test(m.userData.part || '') && off.push([m, m.parent]));
              off.forEach(q => (q[1].remove(q[0]), window.__off.push(q)));
            }
            K.req3 && K.req3();
          },
          F
        );
      const shot = async (name, then) => {
        // the curved surfaces are built again by the distance of the camera: the parts are taken off after that
        await pg.waitForTimeout(1500);
        await apply();
        if (then) await then();
        await pg.waitForTimeout(500);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      const views = async (suf, types, hide) => {
        await show(types, hide);
        await cam(300, -6, 1000, 190, -0.45, 0.3);
        await shot('1' + suf);
        await cam(300, -6, 1000, 170, 0, 0);
        await shot('1' + suf + '-front');
        await cam(800, -6, 1000, 420, -0.4, 0.25);
        await shot('3h' + suf);
        await cam(1400, -6, 1000, 620, -0.35, 0.2);
        await shot('5h' + suf);
        await cam(1900, -6, 1000, 440, -0.45, 0.2);
        await shot('3v' + suf);
      };
      await views('-wall', '^(wall|dev)$', '^~');
      await cam(2300, -6, 1000, 420, -0.35, 0.25);
      await shot('mixed');
      await cam(2700, -6, 1000, 330, -0.4, 0.25);
      await shot('gallery');
      await cam(3000, -6, 1000, 330, -0.4, 0.2);
      await shot('ip44-32');
      await cam(1400, -6, 1000, 2600, -0.3, 0.1);
      await shot('all');
      await views('-noframe', '^(wall|dev)$', '^Рамка');
      await show('^dev$', '^Подрозетник');
      await cam(300, 10, 1000, 210, Math.PI - 0.5, 0.4);
      await shot('1-back');
      await cam(1400, 10, 1000, 620, Math.PI - 0.4, 0.3);
      await shot('5h-back');
      // a cut through the middle of the first socket: the upright plane x = 300
      await show('^(wall|dev)$', '^~');
      await cam(300, 14, 1000, 165, -Math.PI / 2 + 0.12, 0.06);
      const cut = () => pg.evaluate(() => {
        const V3 = window.__kontur.V3;
        V3.r.localClippingEnabled = true;
        const pl = new THREE.Plane(new THREE.Vector3(1, 0, 0), -300);
        for (const o of V3.objs.values())
          o.obj.traverse(m => {
            if (!m.isMesh && !m.isLineSegments) return;
            m.material = m.material.clone();
            m.material.side = THREE.DoubleSide;
            m.material.clippingPlanes = [pl];
          });
      });
      await shot('1-section', cut);
      await pg.evaluate(() => {
        for (const o of window.__kontur.V3.objs.values()) o.obj.traverse(m => m.isMesh && (m.material = m.userData.base));
      });
      if (!BEFORE) {
        // near the camera — the model, from afar — the stand-in, never both and never none
        const seen = d =>
          cam(1900, -6, 1000, d, -0.3, 0.1).then(() =>
            pg.evaluate(() => {
              const r = { n: 0, f: 0 };
              window.__kontur.V3.objs.get(window.__so1[3]).obj.traverse(m => m.isMesh && /Розетка:|Механизм: розетка/.test(m.userData.part || '') && m.visible && m.userData.lod && r[m.userData.lod]++);
              return r;
            })
          );
        const near = await seen(500);
        ok(near.n > 5 && !near.f, 'near: the model ' + JSON.stringify(near));
        const far = await seen(16000);
        ok(!far.n && far.f > 0, 'far: the stand-in ' + JSON.stringify(far));
        ok(hits.filter(h => h === ID + '.kmb').length === 1, 'the model is requested once: ' + hits.join());
        // the view of the networks: the mechanism is seen in the box
        await pg.evaluate(() => {
          window.__st = window.__off = null;
          document.querySelector('#bNV').click();
        });
        await idle();
        await pg.waitForTimeout(2500);
        const op = await pg.evaluate(() => {
          let o = 1;
          window.__kontur.V3.objs.get(window.__so1[0]).obj.traverse(m => m.isMesh && /^Подрозетник: корпус/.test(m.userData.part || '') && (o = m.userData.base.opacity));
          return o;
        });
        ok(op < 0.5, 'the box is seen through in the view of the networks: ' + op);
        await cam(800, 15, 1000, 420, Math.PI - 0.5, 0.35);
        await shot('nets-back');
        await cam(800, -6, 1000, 420, -0.6, 0.3);
        await shot('nets-front');
      }
      ok(!errs.length, 'page errors: ' + errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
