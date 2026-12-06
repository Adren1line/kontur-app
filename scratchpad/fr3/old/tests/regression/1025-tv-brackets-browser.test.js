// TV brackets in a real browser (playwright): dist/kontur.html over http. Every kind of the wall bracket (fixed, tilting, swivel) from the rear side, with and
// without the TV; the swivel bracket in four poses (folded, straight out, turned to the left, turned to the right: the angle is asked beyond the limit and the program holds it
// at the limit) from above and in 3/4. Pictures tests/out/ft1-*.png; the model file is requested once; no page errors. KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: the same
// scene from an old build, pictures tests/out/ft1-before-*.png (the poses of the old build are fixed numbers: its bracket has no limits).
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
    const PRE = BEFORE ? 'ft1-before-' : 'ft1-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const IDS = ['peerless-sf640', 'soporte-swivel']; // the TVs of the scene are 43″: the Peerless bracket and the swivel one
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
      const pg = await (await b.newContext({ viewport: { width: 900, height: 700 } })).newPage();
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
            V3.cam.up.set(0, 0, 1);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { x, y, z, dist, az, el }
        );
      const shot = async name => {
        await pg.waitForTimeout(700);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      const tvVis = v =>
        pg.evaluate(v => {
          window.__kontur.V3.scene.traverse(m => {
            const p = m.userData && m.userData.part;
            if (p && /^(Телевизор|Экран|Корпус \(задняя)/.test(p)) m.visible = v;
          });
          window.__kontur.req3();
        }, v);
      await pg.evaluate(() => {
        window.__kontur.sample('flat');
        window.__kontur.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(3000);
      // wall plane y = 0 (the wall lies at y 0…200), the room towards −y; TVs 43″ with the centre of the screen at 1300
      const POSES = BEFORE
        ? { fold: [60, 0], straight: [420, 0], left: [300, -30], right: [300, 30] }
        : { fold: [0, 0], straight: [450, 0], left: [300, -90], right: [300, 90] };
      await pg.evaluate(poses => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        K.addEnt({ type: 'wall', a: K.P(-500, 100), b: K.P(15000, 100), th: 200, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
        const tv = (x, o) => K.addEnt({ type: 'tv', mount: 'wall', diag: 43, zc: 1300, p: K.P(x, 0), rot: 0, layer: 'Мебель', ...o });
        tv(1000, { bracket: 'fixed' });
        tv(3000, { bracket: 'tilt', tilt: 5 });
        tv(5000, { bracket: 'swivel', ext: poses.fold[0], swa: poses.fold[1] });
        tv(7000, { bracket: 'swivel', ext: poses.straight[0], swa: poses.straight[1] });
        tv(9000, { bracket: 'swivel', ext: poses.left[0], swa: poses.left[1] });
        tv(11000, { bracket: 'swivel', ext: poses.right[0], swa: poses.right[1] });
        K.changed();
        K.setView('3d');
      }, POSES);
      await idle();
      await pg.waitForTimeout(8000);
      await idle();
      // every kind: rear-side view (from the side, slightly towards the wall), with the TV and without it
      for (const [name, x] of [['fixed', 1000], ['tilt', 3000]]) {
        await tvVis(true);
        await cam(x, -150, 1300, 1300, 4.712 + 0.35, 0.18);
        await shot(name + '-side-tv');
        await tvVis(false);
        await shot(name + '-side-notv');
      }
      // the swivel bracket: four poses, from above and in 3/4, with the TV and (from above) without it
      const names = ['fold', 'straight', 'left', 'right'];
      for (let k = 0; k < 4; k++) {
        const x = 5000 + 2000 * k;
        await tvVis(true);
        await cam(x, -300, 1300, 1700, 0, 1.5);
        await shot('swivel-' + names[k] + '-top-tv');
        await cam(x, -250, 1300, 1700, 5.5, 0.4);
        await shot('swivel-' + names[k] + '-34-tv');
        await tvVis(false);
        await cam(x, -250, 1300, 1000, 0, 1.5);
        await shot('swivel-' + names[k] + '-top-notv');
        await cam(x, -250, 1300, 1000, 5.5, 0.4);
        await shot('swivel-' + names[k] + '-34-notv');
      }
      if (!BEFORE) {
        for (const id of IDS) ok(hits.filter(h => h === id + '.kmb').length === 1, id + ' is requested once: ' + hits.join());
        ok(!hits.includes('flat-843.kmb') && !hits.includes('flat-421.kmb'), 'the flat brackets of other sizes are not requested for 43″ TVs');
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
