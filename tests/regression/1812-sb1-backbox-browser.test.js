// Backboxes of the library in a real browser (sb1): blocks of 1, 3 and 5 posts, horizontal and upright, in aerated concrete and in plasterboard, from the back (the joints,
// the conduits in their knock-outs) and the holes in the wall; the files of the models are requested once; pictures tests/out/sb1-*.png.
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
    const PRE = BEFORE ? 'sb1-before-' : 'sb1-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const IDS = ['hegel-ku1103', 'hegel-ku1104', 'hollow-tmp-40'];
    if (!BEFORE) for (const id of IDS) ok(fs.existsSync(path.join(DIST, 'models', id + '.kmb')), id + ' is not built (npm run build)');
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
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, dist);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { x, y, z, dist, az, el }
        );
      const only = re =>
        pg.evaluate(src => {
          const K = window.__kontur,
            re = new RegExp(src);
          for (const [id, o] of K.V3.objs) {
            const e = K.S.ents.find(x => x.id === id || String(x.id) === String(id));
            const g = o.obj || o.g || o;
            if (!g || !g.isObject3D) continue;
            const st = (window.__sb1 = window.__sb1 || new Map());
            if (g.parent) st.set(g, g.parent);
            // out of the scene, not `visible`: the cutaway sets that by itself at every move of the camera
            if (e && re.test(e.type)) st.get(g) && !g.parent && st.get(g).add(g);
            else if (g.parent) g.parent.remove(g);
          }
          K.req3 && K.req3();
        }, re);
      let filt = '.';
      const shot = async name => {
        await pg.waitForTimeout(1500);
        await only(filt);
        await pg.waitForTimeout(700);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      await pg.evaluate(() => {
        window.__kontur.sample('flat');
        window.__kontur.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(3000);
      const scene = wt =>
        pg.evaluate(wt => {
          const K = window.__kontur,
            P = K.P;
          K.S.ents.length = 0;
          for (const t of [
            { id: 'wt_sb1a', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false },
            { id: 'wt_sb1k', kind: 'knauf', sys: 'С111', prof: 100, step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, auto: true }
          ])
            if (!K.S.wtypes.some(x => x.id === t.id)) K.S.wtypes.push(t);
          const th = wt === 'wt_sb1a' ? 200 : 125;
          K.addEnt({ type: 'ceil', kind: 'slab', pts: [P(-500, -3000), P(6500, -3000), P(6500, 500), P(-500, 500)], z: 2700 });
          K.addEnt({ type: 'wall', a: P(-300, th / 2), b: P(5000, th / 2), th, h: 2700, z: 0, wt, layer: 'Стены' });
          const dev = (x, n, orient, box = 'auto') =>
            K.addEnt({ type: 'dev', kind: 'sock1', p: P(x, 0), rot: 0, z: 1000, group: 1, layer: 'Электрика', blk: { posts: n, orient, series: 'Стандарт, белый', frameCol: '#eef0f2', mods: Array(n).fill('s'), box } });
          const D = [dev(300, 1, 'h'), dev(900, 3, 'h'), dev(1700, 5, 'h'), dev(2500, 3, 'v'), dev(3100, 5, 'v'), dev(3700, 1, 'h', wt === 'wt_sb1a' ? 'ku1104' : 'gkld')];
          D.forEach((d, i) => {
            for (let k = 0; k < (i === 0 ? 2 : i === 2 ? 3 : 1); k++) K.addEnt({ type: 'wire', pts: [P(d.p.x, d.p.y), P(d.p.x + 200 + 150 * k, -1500)], from: d.id, to: null, method: 'ceil', cable: k === 1 ? 'ВВГнг(А)-LS 3×1,5' : 'ВВГнг(А)-LS 3×2,5', group: 1, z: 2650, layer: 'Электрика' });
          });
          K.changed();
          K.setView('3d');
        }, wt);
      for (const [wt, n] of [['wt_sb1a', 'aer'], ['wt_sb1k', 'gkl']]) {
        filt = '.';
        await scene(wt);
        await idle();
        await pg.waitForTimeout(6000);
        await cam(1700, 0, 1000, 3300, 0, 0.05);
        await shot(n + '-front');
        filt = '^(dev|wire)$';
        await cam(1900, 60, 1000, 2700, 2.75, 0.2);
        await shot(n + '-back-all');
        await cam(900, 30, 1010, 420, 2.7, 0.35);
        await shot(n + '-back-3h');
        await cam(2500, 30, 1000, 460, 2.6, 0.3);
        await shot(n + '-back-3v');
        if (n === 'aer') {
          await cam(300, 25, 1015, 260, 2.6, 0.4);
          await shot('one-back');
          await cam(1700, 30, 1010, 620, 2.75, 0.35);
          await shot('back-5h');
          await cam(3700, 30, 1010, 300, 2.5, 0.35);
          await shot('ku1104-back');
        }
        if (n === 'aer') {
          // the boxes alone, open side to the camera: the frames and mechanisms are taken off
          await pg.evaluate(() => {
            const K = window.__kontur;
            for (const e of K.S.ents.filter(x => x.type === 'dev')) {
              const o = K.V3.objs.get(e.id), off = [];
              (o.obj || o.g || o).traverse(m => m.isMesh && m.userData.part && !/^Подрозетник/.test(m.userData.part) && off.push(m));
              off.forEach(m => m.parent.remove(m));
            }
          });
          filt = '^dev$';
          await cam(300, 18, 1000, 190, 0.45, 0.45);
          await shot('one-open');
          await cam(900, 18, 1000, 400, 0.4, 0.4);
          await shot('3h-open');
          await cam(2500, 18, 1000, 420, 0.5, 0.25);
          await shot('3v-open');
        }
        filt = '^wall$';
        await cam(900, 20, 1000, 420, 0.35, 0.3);
        await shot(n + '-holes-3h');
      }
      if (!BEFORE) {
        for (const id of IDS) ok(hits.filter(h => h === id + '.kmb').length === 1, id + ' is requested once: ' + hits.join());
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
