// fe2 in a real browser (playwright): a two-floor scene — the panel and its route below, the consumer above, the transition between the floors; pictures tests/out/fe2-*.png (3D of all floors: the route is continuous through the slab; the panel before / after the widths: KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: tests/out/fe2-before-*.png); no page errors.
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
    const PRE = BEFORE ? 'fe2-before-' : 'fe2-';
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
      const shot = async name => {
        await pg.waitForTimeout(900);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      // 1. the panel: the widths (the same modules before / after the table of the makers)
      await pg.evaluate(() => {
        window.__kontur.sample('flat');
        window.__kontur.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(3000);
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        K.addEnt({ type: 'wall', a: K.P(-500, 100), b: K.P(6500, 100), th: 200, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
        const P_ = K.S.x.panel;
        P_.auto = true;
        P_.box = 54;
        P_.cover = false;
        P_.door = 'none';
        const row1 = ['main2', 'mcb1n', 'rcbo', 'cont', 'dinsock', 'cont4', 'nbus', 'pebus'];
        let n = 1,
          g = 1;
        P_.mods = [];
        for (const k of row1) P_.mods.push({ id: 'm' + n++, k, r: '', g: /^(mcb|rcbo)/.test(k) ? [g++] : [], label: '', row: 0 });
        K.addEnt({ type: 'dev', kind: 'panel', p: K.P(1500, 0), rot: 0, z: 1700, layer: 'Электрика' });
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(8000);
      await cam(1500, -60, 1700, 1000, 0, 0.0);
      await shot('panel-front');
      if (!BEFORE) {
        // 2. two floors
        await pg.evaluate(() => {
          const K = window.__kontur;
          K.S.ents.length = 0;
          K.S.ceil = 2700;
          delete K.S.x.lv;
          delete K.S.x.rl;
          K.S.elec.eng = true;
          const lv1 = K.LV().list[0];
          const lv2 = K.addLevel({ n: 'Этаж 2' });
          K.switchLevel(lv1.id, true);
          const room = () => {
            for (const [a, b] of [
              [K.P(0, 0), K.P(6000, 0)],
              [K.P(6000, 0), K.P(6000, 4000)],
              [K.P(6000, 4000), K.P(0, 4000)],
              [K.P(0, 4000), K.P(0, 0)]
            ])
              K.addEnt({ type: 'wall', a, b, th: 200, h: 300, z: 0, wt: K.S.curWt, layer: 'Стены' });
          };
          room();
          const pn = K.addEnt({ type: 'dev', kind: 'panel', p: K.P(500, 100), rot: 0, z: 1500, group: null, layer: 'Электрика' });
          K.switchLevel(lv2.id, true);
          room();
          const so = K.addEnt({ type: 'dev', kind: 'sock1', p: K.P(4500, 100), rot: 0, z: 300, group: 2, layer: 'Электрика' });
          K.switchLevel(lv1.id, true);
          const lo = K.addEnt({ type: 'dev', kind: 'crise', p: K.P(3000, 100), rot: 0, layer: 'Электрика' });
          K.addEnt({ type: 'wire', pts: [pn.p, lo.p], group: 2, cable: 'ВВГнг(А)-LS 3×2,5', method: 'ceil', z: K.methodZ('ceil'), from: pn.id, to: lo.id, layer: 'Электрика' });
          K.switchLevel(lv2.id, true);
          const up = K.S.ents.find(e => e.type === 'dev' && e.kind === 'crise');
          K.addEnt({ type: 'wire', pts: [up.p, so.p], group: 2, cable: 'ВВГнг(А)-LS 3×2,5', method: 'ceil', z: K.methodZ('ceil'), from: up.id, to: so.id, layer: 'Электрика' });
          K.V3.lvMode = 'all';
          K.changed();
          K.setView('3d');
        });
        await idle();
        await pg.waitForTimeout(6000);
        await cam(3000, 1500, 3200, 11500, 0.6, 0.3);
        await shot('floors-all');
        await cam(3000, 100, 3300, 5200, 0.8, 0.2);
        await shot('floors-riser');
        await cam(3000, 100, 2900, 1500, 0.9, 0.12);
        await shot('floors-riser-close');
        const st = await pg.evaluate(() => {
          const K = window.__kontur;
          const up = K.S.ents.find(e => e.kind === 'crise');
          return { n: K.S.ents.filter(e => e.kind === 'crise').length, lvl: K.LV().cur, ud: up && up.ud };
        });
        ok(st.n === 1 && st.ud === -1, 'the upper half is on the second floor: ' + JSON.stringify(st));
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
