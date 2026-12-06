// Parametric TECEprofil profile in a real browser (playwright): over http the section model 9000000 and the angle 9010002 are loaded once
// each and drawn extruded — reinforcement in a wall (posts + rail + angles), installation reinforcement (pipe «TECEprofil»), modules for a
// washbasin and a mixer; the pictures are tests/out/e1-*.png (the profile with its grooves and the angles in the joints). Without the files
// (file://) the procedural stand-in stays, no page errors.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    ok(
      fs.existsSync(path.join(DIST, 'models', 'tece-9000000.kmb')),
      'dist/models/tece-9000000.kmb is not built (npm run build)'
    );
    const hits = [];
    let noKmb = false; // host that serves only text types: the .kmb is not there, the base64 copy .kmb.txt is
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (/\.kmb$/.test(f)) hits.push(q.url);
      if ((noKmb && /\.kmb$/.test(f)) || !f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        r.statusCode = 404;
        return r.end();
      }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const port = srv.address().port;
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const open = async url => {
      const pg = await (await b.newContext({ viewport: { width: 1100, height: 800 } })).newPage();
      pg.__errs = [];
      pg.__warns = [];
      pg.on('pageerror', e => pg.__errs.push(e.message));
      pg.on('console', m => {
        if (/Model library/.test(m.text())) pg.__warns.push(m.text());
      });
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({
            body: fs.readFileSync(path.join(THREE_DIR, m[1])),
            contentType: 'application/javascript'
          });
        return r.abort();
      });
      await pg.goto(url);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    const scene = pg =>
      pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        if (!K.S.layers.some(l => l.name === 'Усиления'))
          K.S.layers.push({ name: 'Усиления', color: '#999999', on: true, lock: false });
        const wt = K.S.wtypes.find(t => t.kind === 'knauf') || K.S.wtypes[0];
        const w = K.addEnt({
          type: 'wall',
          a: K.P(0, 0),
          b: K.P(5000, 0),
          th: 150,
          h: 2700,
          z: 0,
          wt: wt.id,
          layer: 'Стены'
        });
        const R = o =>
          K.addEnt({
            type: 'reinf',
            kind: 'tube',
            size: 'TECE',
            host: w.id,
            side: 1,
            fix: 'slab',
            layer: 'Усиления',
            ...o
          });
        R({ orient: 'v', t: 600, z0: 0, z1: 2000 });
        R({ orient: 'v', t: 1500, z0: 0, z1: 2000 });
        R({ orient: 'h', t0: 600, t1: 1500, z: 1000 });
        R({ orient: 'c', t: 2000, z: 900, out: 500, fix: 'post', z0: 0, z1: 2000 });
        const pl = K.placeOnWall(K.P(3000, 0), 'wall');
        const mk = (kind, x, cfg) =>
          K.addEnt({
            type: 'fix',
            kind,
            p: K.P(x, 0),
            rot: pl.host ? pl.rot : 0,
            host: pl.host || null,
            z: 0,
            cfg,
            layer: 'Сантехника'
          });
        window.__e = mk(
          'wcinst',
          3000,
          Object.assign(K.FIXK.wcinst.cfg(), {
            inst: 'tece-9300000',
            mount: 'wall',
            box: false,
            reinf: 'on',
            pipe: 'tece'
          })
        );
        mk('tecemod', 4000, K.FIXK.tecemod.cfg());
        mk('tecemod', 4700, Object.assign(K.FIXK.tecemod.cfg(), { type: 'mixer' }));
        window.__w = w;
        K.changed();
        K.setView('3d');
      });
    const idle = pg =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 60000 }
      );
    const cam = (pg, tx, ty, tz, dist, az, el) =>
      pg.evaluate(
        ({ tx, ty, tz, dist, az, el }) => {
          const V3 = window.__kontur.V3;
          const t = new THREE.Vector3(tx, ty, tz);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          window.__kontur.req3 && window.__kontur.req3();
        },
        { tx, ty, tz, dist, az, el }
      );
    // the wall hides what stands inside it: it is made invisible for the pictures
    const hideWall = pg =>
      pg.evaluate(() => {
        const K = window.__kontur;
        K.S.x.cut = { mode: 'low', h: 40 };
        K.changed();
      });
    const shot = async (pg, name) => {
      await pg.waitForTimeout(700);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'e1-' + name + '.png') });
    };
    // the number of meshes tagged with the model parts in the whole scene
    const tagged = pg =>
      pg.evaluate(() => {
        const r = {};
        window.__kontur.V3.scene.traverse(m => {
          const t = m.userData && m.userData.tag;
          if (t) r[t] = (r[t] || 0) + 1;
        });
        return r;
      });
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      await scene(pg);
      await idle(pg);
      for (
        let i = 0;
        i < 40 && !(hits.some(h => /tece-9000000/.test(h)) && hits.some(h => /tece-9010002/.test(h)));
        i++
      )
        await pg.waitForTimeout(250);
      await idle(pg);
      await pg.waitForTimeout(1500);
      ok(hits.filter(h => /tece-9000000\.kmb/.test(h)).length === 1, 'the profile is requested once: ' + hits);
      ok(hits.filter(h => /tece-9010002\.kmb/.test(h)).length === 1, 'the angle is requested once');
      await hideWall(pg);
      await idle(pg);
      await pg.waitForTimeout(800);
      await cam(pg, 1000, 0, 1000, 3200, Math.PI + 0.35, 0.18);
      await shot(pg, 'reinf-wall');
      await cam(pg, 1000, 0, 1000, 700, Math.PI + 0.55, 0.28);
      await shot(pg, 'reinf-joint');
      await cam(pg, 3000, 0, 1000, 3000, Math.PI + 0.4, 0.2);
      await shot(pg, 'inst-reinf');
      await cam(pg, 4350, 0, 600, 2400, Math.PI + 0.45, 0.22);
      await shot(pg, 'modules');
      ok(pg.__errs.length === 0, 'page errors: ' + pg.__errs.join('; '));
      ok(!pg.__warns.length, 'model library warnings: ' + pg.__warns.join('; '));
      // the same page offline (file://): the stand-in, no errors
      const pf = await open('file://' + path.join(DIST, 'kontur.html'));
      await scene(pf);
      await idle(pf);
      await pf.waitForTimeout(800);
      ok(pf.__errs.length === 0, 'file://: page errors: ' + pf.__errs.join('; '));
      await cam(pf, 4350, 0, 600, 2400, Math.PI + 0.45, 0.22);
      await shot(pf, 'modules-offline');
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
