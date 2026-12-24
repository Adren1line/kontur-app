// ArtGallery in a real browser (ag1): all the mechanisms of the series in blocks of 1–5 posts across and upright on a wall, the three frames (universal, Aqua IP44, Pure), mechanisms of
// AtlasDesign in the adapter, the thermostat without a frame, the back of a block, an old project (a glass frame, no versions); every file of a model is requested once, from
// afar — the stand-ins. Pictures tests/out/ag1-*.png.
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
    const PRE = 'ag1-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const ID = 'gal-frame';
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
        const t = { id: 'wt_ag1', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false };
        if (!K.S.wtypes.some(x => x.id === t.id)) K.S.wtypes.push(t);
        K.addEnt({ type: 'wall', a: P(-300, 100), b: P(9000, 100), th: 200, h: 2700, z: 0, wt: 'wt_ag1', layer: 'Стены' });
        const dev = (x, z, mods, o = {}, kind = 'sock1') =>
          K.addEnt({ type: 'dev', kind, p: P(x, 0), rot: 0, z, group: 1, layer: 'Электрика', blk: { posts: mods.length, orient: 'h', series: 'Schneider ArtGallery', col: 'белый', mods, box: 'auto', ...o } }).id;
        const D = (window.__ag1 = { grid: [], frames: [] });
        [
          [['sw1', 'sw2', 'shut', 'card', 'dim'], { vers: { 0: '13' } }],
          [['s', 'sc', 'su', 'usb', 'therm'], {}],
          [['rj', 'rj2', 'tv', 'tvrj', 'hdmi'], {}],
          [['ks1', 'cable', 'blank', 'usb', 'sw2'], { vers: { 3: '27', 4: '53' } }],
          [['sw3', 'usb', 'tel', 'audio', 'rjh'], { vers: { 1: '39' } }]
        ].forEach(([m, o], i) => D.grid.push(dev(400, 1300 - i * 115, m, o)));
        [
          ['std', 1200, 1200, ['s', 'sw1', 's'], { fcol: 'золото' }],
          ['aqua', 1550, 1200, ['sc', 'swp'], { col: 'алюминий' }],
          ['pure', 1850, 1200, ['sw2', 's'], { col: 'сталь', fcol: 'камень графит', orient: 'v' }],
          ['pure', 1200, 1000, ['sw1', 'dim', 's'], { col: 'карбон', fcol: 'оргстекло шампань' }],
          ['pure', 1550, 1000, ['shut', 's'], { col: 'карбон', fcol: 'металл медь' }]
        ].forEach(([frame, x, z, m, o]) => D.frames.push(dev(x, z, m, { frame, ...o })));
        D.v = dev(2500, 1000, ['s', 'sw2', 'rj', 'hdmi', 'usb'], { orient: 'v', col: 'шампань' });
        D.one = dev(2900, 1000, ['sw1']);
        D.dark = dev(3300, 1000, ['sw1', 'dim', 's', 'tvrj'], { col: 'карбон' });
        D.old = K.addEnt({ type: 'dev', kind: 'sock1', p: P(4000, 0), rot: 0, z: 1000, group: 1, layer: 'Электрика', blk: { posts: 3, orient: 'h', series: 'Дизайн: стекло', mods: ['s', 'sw2', 'rj'], box: 'brick' } }).id;
        D.mono = dev(4400, 1000, ['therm'], { vers: { 0: '38' } });
        D.atlas = dev(4800, 1000, ['s', 'sw1', 'usb'], { series: 'Schneider AtlasDesign' });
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
        st.id = 'ag1only';
        st.textContent = 'body *{visibility:hidden!important}[data-visual3d]{visibility:visible!important}';
        document.head.append(st);
      });
      await show('^(wall|dev)$');
      await cam(400, -6, 1070, 700, 0, 0);
      await shot('all-front');
      await cam(400, -6, 1070, 760, -0.5, 0.25);
      await shot('all');
      await cam(400, -6, 1240, 350, -0.45, 0.25);
      await shot('switches-sockets');
      await cam(400, -6, 1010, 350, -0.4, 0.3);
      await shot('signal');
      await cam(1500, -6, 1100, 800, -0.35, 0.2);
      await shot('frames');
      await cam(1500, -6, 1100, 780, 0, 0);
      await shot('frames-front');
      await cam(2500, -6, 1000, 640, -0.5, 0.15);
      await shot('vertical');
      await cam(2900, -6, 1000, 190, -0.5, 0.3);
      await shot('switch');
      await cam(2900, -6, 1000, 230, -1.45, 0.03);
      await shot('switch-side');
      await cam(3300, -6, 1000, 480, -0.4, 0.25);
      await shot('carbon');
      await cam(3335, -6, 1000, 110, -0.3, 0.2);
      await shot('socket-dark');
      await cam(4000, -6, 1000, 420, -0.4, 0.25);
      await shot('old-project');
      await cam(4600, -6, 1000, 560, -0.4, 0.25);
      await shot('mono-atlas');
      await show('^dev$', '^Подрозетник');
      await cam(400, 10, 1070, 820, Math.PI - 0.5, 0.35);
      await shot('all-back');
      await show('^dev$');
      // near — the models, from afar — the stand-ins, never both and never none
      const seen = d =>
        cam(3300, -6, 1000, d, -0.3, 0.1)
          .then(() => pg.waitForTimeout(2500))
          .then(() => pg.evaluate(() => {
            const r = { n: 0, f: 0 };
            window.__kontur.V3.objs.get(window.__ag1.dark).obj.traverse(m => m.isMesh && m.visible && !/^Подрозетник/.test(m.userData.part || '') && m.userData.lod && r[m.userData.lod]++);
            return r;
          })
        );
      const near = await seen(500);
      ok(near.n > 15 && !near.f, 'near: the models ' + JSON.stringify(near));
      const far = await seen(16000);
      ok(!far.n && far.f > 2, 'far: the stand-ins ' + JSON.stringify(far));
      const twice = hits.filter((h, i) => hits.indexOf(h) !== i);
      ok(!twice.length, 'every model is requested once: ' + twice.join());
      ok(['gal-frame', 'gal-frame-aqua', 'gal-frame-pure', 'gal-socket', 'gal-adapter', 'gal-mono', 'atlas-chassis', 'atlas-socket'].every(i => hits.includes(i + '.kmb')), 'the models are used: ' + hits.join());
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
