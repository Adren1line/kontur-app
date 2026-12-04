// Models as variants of existing items in a real browser (playwright): dist/kontur.html over http. The kitchen sink + mixer of Omoikiri (fixture ksink and the sink of the kitchen of the sample
// «flat»), Hansgrohe Tecturis basin mixers (two deck, one wall), the freestanding bath Carezza; every model file is requested once; pictures tests/out/md1-*.png; no page errors.
// KONTUR_BEFORE=1 builds the same scene from an old build (KONTUR_DIST=<dist folder>) with the old variants (default mixer, oval bath): the pictures «before» tests/out/md1-before-*.png.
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
    const PRE = BEFORE ? 'md1-before-' : 'md1-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const IDS = [
      'omoikiri-ksink-540x440',
      'omoikiri-kmix',
      'hansgrohe-tecturis-deck-1',
      'hansgrohe-tecturis-deck-2',
      'hansgrohe-tecturis-wall',
      'carezza-free'
    ];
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
      const shot = async name => {
        await pg.waitForTimeout(900);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      // 1. the kitchen of the sample «flat»: an old project shows the new sink and mixer
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('flat');
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(8000);
      const sinkAt = () =>
        pg.evaluate(before => {
          const K = window.__kontur,
            bb = new THREE.Box3();
          for (const [, o] of K.V3.objs)
            o.obj.traverse(m => {
              if (!bb.isEmpty() || !m.isMesh || !m.userData || !(before ? /^Мойка/ : /^Мойка, нерж/).test(m.userData.part || '')) return;
              m.geometry.computeBoundingBox();
              bb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
            });
          return bb.isEmpty() ? null : { x: (bb.min.x + bb.max.x) / 2, y: (bb.min.y + bb.max.y) / 2, z: (bb.min.z + bb.max.z) / 2 };
        }, BEFORE);
      const ks = await sinkAt();
      ok(ks, 'the sink of the kitchen is in the 3D scene');
      console.log('sink at', JSON.stringify(ks));
      await cam(ks.x, ks.y, ks.z, 1100, 0.6, 0.9);
      await shot('kitchen-sink');
      await cam(ks.x, ks.y, ks.z, 1100, 3.8, 0.9);
      await shot('kitchen-sink-b');
      // 2. fixtures on an empty plan
      await pg.evaluate(
        ({ before }) => {
          const K = window.__kontur;
          K.S.ents.length = 0;
          const fix = (kind, x, y, cfg, rot = 0) =>
            K.addEnt({ type: 'fix', kind, p: K.P(x, y), rot, z: 0, cfg: { ...K.FIXK[kind].cfg(), ...cfg }, layer: 'Сантехника' });
          fix('ksink', 600, 0, {});
          fix('mixer', 2000, 0, before ? {} : { model: 'hansgrohe-tecturis-deck-1' });
          fix('mixer', 2600, 0, before ? {} : { model: 'hansgrohe-tecturis-deck-2' });
          fix('mixer', 3200, 0, before ? { model: 'grohe-eurocube-wall' } : { model: 'hansgrohe-tecturis-wall' });
          fix('bath', 5500, 400, { type: 'free', mat: 'acryl', shape: before ? 'oval' : 'carezza', w: before ? 1800 : 1800, d: 850, h: before ? 520 : 520 });
          K.changed();
          K.setView('3d');
        },
        { before: BEFORE }
      );
      await idle();
      await pg.waitForTimeout(8000);
      await cam(600, 250, 700, 1900, 3.55, 0.45);
      await shot('ksink-front');
      await cam(600, 250, 700, 1900, 0.6, 0.45);
      await shot('ksink-back');
      await cam(2300, 100, 1000, 1500, 3.6, 0.3);
      await shot('mixers-deck');
      await cam(3200, 100, 1050, 1000, 3.6, 0.25);
      await shot('mixer-wall');
      await cam(5500, 825, 300, 3600, 3.75, 0.55);
      await shot('bath');
      await cam(5500, 825, 300, 3600, 0.6, 0.55);
      await shot('bath-b');
      if (!BEFORE) {
        for (const id of IDS) ok(hits.filter(h => h === id + '.kmb').length === 1, id + ' is requested once: ' + hits.join());
        const drawn = await pg.evaluate(() => {
          const out = new Set();
          for (const [, o] of window.__kontur.V3.objs)
            o.obj.traverse(m => {
              if (m.userData && m.userData.part) out.add(m.userData.part.replace(/:.*/, ''));
            });
          return [...out];
        });
        for (const t of [/Мойка, нержавеющая сталь/, /Смеситель, корпус/, /Tecturis/, /Vasca Free Carezza/])
          ok(drawn.some(x => t.test(x)), 'drawn: ' + t + ' in ' + drawn.join('|').slice(0, 300));
        ok(!drawn.some(x => /Корзинчатый вентиль/.test(x)), 'the generated basket valve of the old sink is gone');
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
