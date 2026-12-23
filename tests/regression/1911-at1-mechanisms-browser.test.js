// The mechanisms and frames AtlasDesign in a real browser (at1): blocks of 1–5 posts with mixed mechanisms across and upright on a wall, every series of the frames, the faces of all the
// mechanisms, the back of a block, the same project opened from the old data (no versions, no series of the frame), the plan symbols; the files of the models are requested once, from afar —
// the stand-ins. Pictures tests/out/at1-*.png.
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
    const PRE = 'at1-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const ID = 'atlas-frame';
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
      // the scene of the test: its own wall and devices, nothing of the samples is looked at
      await pg.evaluate(() => {
        const K = window.__kontur,
          P = K.P;
        K.V3.batch = false; // no merged copies: the test takes parts of the objects off
        K.sample('flat');
        K.S.ents.length = 0;
        const t = { id: 'wt_at1', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false };
        if (!K.S.wtypes.some(x => x.id === t.id)) K.S.wtypes.push(t);
        K.addEnt({ type: 'wall', a: P(-300, 100), b: P(9000, 100), th: 200, h: 2700, z: 0, wt: 'wt_at1', layer: 'Стены' });
        const dev = (x, z, mods, o = {}, kind = 'sock1') =>
          K.addEnt({ type: 'dev', kind, p: P(x, 0), rot: 0, z, group: 1, layer: 'Электрика', blk: { posts: mods.length, orient: 'h', series: 'Schneider AtlasDesign', col: 'белый', mods, box: 'auto', ...o } }).id;
        const all = ['sw1', 'sw2', 'sw3', 'shut', 'card', 'dim', 'therm', 'rj', 'rj2', 'tel', 'ks1', 'tv', 'tvrj', 'hdmi', 'rjh', 'usb', 'su', 'audio', 'cable', 'adap'];
        const D = (window.__at1 = { grid: [], frames: [] });
        for (let i = 0; i < 4; i++) D.grid.push(dev(400, 1300 - i * 110, all.slice(i * 5, i * 5 + 5), i === 0 ? { vers: { 0: '13' } } : i === 3 ? { vers: { 0: '29' } } : {}));
        ['std', 'art', 'aqua', 'nature', 'antique', 'air'].forEach((f, i) => {
          const c = { nature: { fcol: 'дерево бамбук' }, antique: { col: 'песочный' }, air: { col: 'аквамарин' } }[f] || {};
          const own = f === 'aqua';
          D.frames.push(dev(1200 + (i % 3) * 320, i < 3 ? 1200 : 1000, own ? ['sc', 'swp', 'sw2'] : f === 'art' ? ['s', 'sw1'] : ['s', 'sw1', 's'], { frame: f, ...c }));
        });
        D.v = dev(2500, 1000, ['s', 'sw2', 'rj', 'hdmi', 'usb'], { orient: 'v' });
        D.one = dev(2900, 1000, ['sw1']);
        D.dark = dev(3300, 1000, ['s', 'dim', 'usb', 'tv'], { col: 'карбон', vers: { 2: '27' } });
        D.old = K.addEnt({ type: 'dev', kind: 'sock1', p: P(4000, 0), rot: 0, z: 1000, group: 1, layer: 'Электрика', blk: { posts: 3, orient: 'h', series: 'Стандарт, антрацит', mods: ['s', 'sw2', 'rj'], box: 'brick' } }).id;
        D.gal = dev(4500, 1000, ['s', 'sw1', 'rj'], { series: 'Schneider ArtGallery' });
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
        st.id = 'at1only';
        st.textContent = 'body *{visibility:hidden!important}[data-visual3d]{visibility:visible!important}';
        document.head.append(st);
      });
      await show('^(wall|dev)$');
      await cam(400, -6, 1135, 640, 0, 0);
      await shot('all-front');
      await cam(400, -6, 1135, 700, -0.5, 0.25);
      await shot('all');
      await cam(400, -6, 1190, 330, -0.45, 0.25);
      await shot('switches');
      await cam(400, -6, 970, 330, -0.4, 0.35);
      await shot('usb-hdmi');
      await cam(1520, -6, 1100, 780, -0.35, 0.2);
      await shot('frames');
      await cam(1520, -6, 1100, 700, 0, 0);
      await shot('frames-front');
      await cam(2500, -6, 1000, 640, -0.5, 0.15);
      await shot('vertical');
      await cam(2900, -6, 1000, 190, -0.5, 0.3);
      await shot('switch');
      await cam(3300, -6, 1000, 480, -0.4, 0.25);
      await shot('carbon');
      await cam(4000, -6, 1000, 420, -0.4, 0.25);
      await shot('old-project');
      await cam(4500, -6, 1000, 420, -0.4, 0.25);
      await shot('gallery');
      await show('^dev$', '^Подрозетник');
      await cam(400, 10, 1135, 760, Math.PI - 0.5, 0.35);
      await shot('all-back');
      await show('^dev$');
      await cam(2500, 10, 1000, 640, Math.PI - 0.5, 0.3);
      await shot('vertical-back');
      // near — the models, from afar — the stand-ins, never both and never none
      const seen = d =>
        cam(3300, -6, 1000, d, -0.3, 0.1)
          .then(() => pg.waitForTimeout(2500))
          .then(() => pg.evaluate(() => {
            const r = { n: 0, f: 0 };
            window.__kontur.V3.objs.get(window.__at1.dark).obj.traverse(m => m.isMesh && m.visible && !/^Подрозетник/.test(m.userData.part || '') && m.userData.lod && r[m.userData.lod]++);
            return r;
          })
        );
      const near = await seen(500);
      ok(near.n > 15 && !near.f, 'near: the models ' + JSON.stringify(near));
      const far = await seen(16000);
      ok(!far.n && far.f > 2, 'far: the stand-ins ' + JSON.stringify(far));
      const twice = hits.filter((h, i) => hits.indexOf(h) !== i);
      ok(!twice.length, 'every model is requested once: ' + twice.join());
      ok(['atlas-frame', 'atlas-frame-air', 'atlas-chassis', 'atlas-ears', 'atlas-hdmi', 'atlas-usbpd'].every(i => hits.includes(i + '.kmb')), 'the models are used: ' + hits.join());
      // the project saved and opened again, and the same one without the new fields (as it was before)
      const back = await pg.evaluate(() => {
        const K = window.__kontur,
          D = window.__at1;
        const J = JSON.parse(JSON.stringify(K.S.ents.filter(e => e.type === 'dev')));
        for (const e of J) delete e.blk.vers, delete e.blk.frame;
        for (const e of J) Object.assign(K.S.ents.find(x => x.id === e.id), { blk: e.blk });
        K.changed();
        const b = K.S.ents.find(x => x.id === D.frames[3]).blk;
        return { n: K.V3.objs.size, frame: b.frame || '', issues: K.perf.validate ? 1 : 0 };
      });
      ok(back.n > 10 && !back.frame, JSON.stringify(back));
      await idle();
      await pg.waitForTimeout(3000);
      await show('^(wall|dev)$');
      await cam(1520, -6, 1100, 780, -0.35, 0.2);
      await shot('frames-old-data');
      // the plan: the symbols of the posts, in the electrical set of layers
      await pg.evaluate(() => {
        const K = window.__kontur;
        for (const e of K.S.ents) if (e.type === 'dev' && window.__at1.grid.includes(e.id)) e.p.x = 300 + window.__at1.grid.indexOf(e.id) * 800;
        for (const id of [...window.__at1.frames, window.__at1.v, window.__at1.one, window.__at1.dark, window.__at1.old, window.__at1.gal]) K.S.ents.splice(K.S.ents.findIndex(e => e.id === id), 1);
        K.changed();
        document.querySelector('#at1only').remove();
        K.setView('2d');
        document.querySelector('#wsbar button[data-ws=elec]').click();
        K.view.k = 0.36;
        K.view.x = 110;
        K.view.y = 300;
        K.render && K.render();
      });
      await pg.waitForTimeout(1500);
      await pg.screenshot({ path: path.join(OUT, PRE + 'plan.png') });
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
