// The thermostats of the three series in a real browser (th1): ArtGallery ..38 and ..35 (a glass face, shining signs) in white and carbon, AtlasDesign ..35 (a relief scale) and 138 (a blue
// screen), BTicino 4441 in both ways of installation; the front, an angle, the stand-ins seen from afar, a row of posts. Pictures tests/out/th1-*.png.
// @timeout 900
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
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    const PRE = 'th1-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const ID = 'gal-mono';
    ok(fs.existsSync(path.join(DIST, 'models', ID + '.kmb')), ID + ' is not built (npm run build)');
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
      const pg = await (await b.newContext({ viewport: { width: 1400, height: 960 } })).newPage();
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
      // the scene of the test: its own wall and devices
      await pg.evaluate(() => {
        const K = window.__kontur,
          P = K.P;
        K.V3.batch = false; // no merged copies: the test takes parts of the objects off
        K.sample('flat');
        K.S.ents.length = 0;
        const t = { id: 'wt_th1', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false };
        if (!K.S.wtypes.some(x => x.id === t.id)) K.S.wtypes.push(t);
        K.addEnt({ type: 'wall', a: P(-300, 100), b: P(9000, 100), th: 200, h: 2700, z: 0, wt: 'wt_th1', layer: 'Стены' });
        const dev = (x, z, mods, o = {}) =>
          K.addEnt({ type: 'dev', kind: 'sock1', p: P(x, 0), rot: 0, z, group: 1, layer: 'Электрика', blk: { posts: mods.length, orient: 'h', series: 'Schneider ArtGallery', col: 'белый', mods, box: 'auto', ...o } }).id;
        const AT = { series: 'Schneider AtlasDesign' },
          BT = { series: 'BTicino Living Now', inst: 'round', sup: 1, fin: 'белый', vers: { 0: 'K•4441' } };
        const D = (window.__th1 = {});
        D.g38 = dev(200, 1200, ['therm'], { vers: { 0: '38' } });
        D.g35 = dev(500, 1200, ['therm'], { vers: { 0: '35' } });
        D.a138 = dev(800, 1200, ['therm'], { ...AT, vers: { 0: '38' } });
        D.a35 = dev(1100, 1200, ['therm'], { ...AT, vers: { 0: '35' } });
        D.b = dev(1400, 1200, ['therm'], { ...BT });
        D.g38k = dev(200, 1000, ['therm'], { vers: { 0: '38' }, col: 'карбон' });
        D.g35k = dev(500, 1000, ['therm'], { vers: { 0: '35' }, col: 'карбон' });
        D.a35k = dev(1100, 1000, ['therm'], { ...AT, vers: { 0: '35' }, col: 'карбон' });
        D.bk = dev(1400, 1000, ['blank', 'therm'], { ...BT, inst: 'bt', sup: 3, vers: { 1: 'K•4441' }, col: 'чёрный', fin: 'чёрный' });
        D.row = dev(2000, 1200, ['s', 'therm', 'sw1']);
        D.rowA = dev(2000, 1000, ['s', 'therm', 'sw1'], AT);
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(7000);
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
      // the panels lie over the scene: only the picture itself is taken
      await pg.evaluate(() => {
        const st = document.createElement('style');
        st.id = 'th1only';
        st.textContent = 'body *{visibility:hidden!important}[data-visual3d]{visibility:visible!important}';
        document.head.append(st);
      });
      await show('^(wall|dev)$');
      const X = { g38: 200, g35: 500, a138: 800, a35: 1100, b: 1400 };
      for (const [n, x] of Object.entries(X)) {
        await cam(x, -6, 1200, 210, 0, 0);
        await shot(n + '-front');
        await cam(x, -6, 1200, 230, -0.6, 0.25);
        await shot(n + '-angle');
      }
      for (const n of ['g38', 'g35', 'a35', 'b']) {
        await cam(X[n], -6, 1000, 230, -0.35, 0.12);
        await shot(n + '-dark');
      }
      await cam(2000, -6, 1100, 560, -0.35, 0.15);
      await shot('rows');
      await cam(800, -6, 1100, 1500, 0, 0);
      await shot('all');
      const lod = await pg.evaluate(() => {
        const r = {};
        for (const [n, id] of Object.entries(window.__th1)) {
          r[n] = { n: 0, f: 0, lit: 0 };
          window.__kontur.V3.objs.get(id).obj.traverse(m => {
            if (!m.isMesh || !m.userData.lod) return;
            if (m.visible && !/^Подрозетник/.test(m.userData.part || '')) r[n][m.userData.lod]++;
            if (m.material.emissive && m.material.emissive.r + m.material.emissive.b > 0.1) r[n].lit++;
          });
        }
        return r;
      });
      for (const n of ['g38', 'g35', 'a138', 'b', 'g38k', 'bk']) ok(lod[n].lit > 0, n + ': the signs shine ' + JSON.stringify(lod[n]));
      ok(['gal-mono', 'gal-thermo', 'atlas-mono', 'atlas-thermo', 'bt-thermo'].every(i => hits.includes(i + '.kmb')), 'the models are used: ' + hits.join());
      // the stand-ins alone, as if from afar: the near models are taken off, the plain ones are shown at any distance
      await pg.evaluate(() => {
        for (const id of Object.values(window.__th1)) {
          const off = [];
          window.__kontur.V3.objs.get(id).obj.traverse(m => {
            if (m.userData.lod === 'n') off.push(m);
            else if (m.userData.lod === 'f') m.userData.lod = '';
          });
          off.forEach(m => m.parent.remove(m));
          window.__kontur.V3.objs.get(id).obj.traverse(m => m.isMesh && (m.visible = true));
        }
      });
      await cam(800, -6, 1100, 1500, -0.2, 0.1);
      await shot('far');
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
