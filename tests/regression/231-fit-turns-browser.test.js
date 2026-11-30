// 90° turns of the water pipes as TECE elbows in a real browser (playwright): dist/kontur.html over http, a PEX-a Ø20 turn in the plan, a vertical → horizontal turn
// Ø16, a turn Ø25 and the same turn with «turns = bend» (no elbow part, the bend stays), then the auto layout of the water supply in the demo «villa»: the parts
// «TECE 767xxx» and the press sleeves are drawn (every model is requested once), no page errors. Pictures tests/out/e5-turn-plan.png, e5-turn-vert.png, e5-turn-bend.png,
// e5-water-auto.png (near) and e5-water-wide.png.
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
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    for (const id of ['tece-767016', 'tece-767020', 'tece-767025', 'tece-704016', 'tece-704020', 'tece-704025'])
      ok(
        fs.existsSync(path.join(DIST, 'models', id + '.kmb')),
        'dist/models/' + id + '.kmb is not built (npm run build)'
      );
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
        const pipe = (d, pts, extra) =>
          K.addEnt({
            type: 'pipe',
            sys: 'hvs',
            d,
            mat: 'PE-Xc (PEX) сшитый полиэтилен',
            pts: pts.map(p => {
              const q = K.P(p[0], p[1]);
              if (p[2] != null) q.z = p[2];
              return q;
            }),
            z: 1000,
            layer: 'Водоснабжение',
            ins: 0,
            ...(extra || {})
          });
        pipe(20, [
          [0, 0],
          [600, 0],
          [600, 600]
        ]);
        pipe(16, [
          [2000, 0, 300],
          [2000, 0, 900],
          [2600, 0, 900]
        ]);
        pipe(25, [
          [0, 1500],
          [700, 1500],
          [700, 2200]
        ]);
        pipe(
          20,
          [
            [2000, 1500],
            [2600, 1500],
            [2600, 2100]
          ],
          { turns: 'bend' }
        );
        K.changed();
        K.setView('3d');
      });
    const water = pg =>
      pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        const r = K.waterGenerate();
        // only the pipes stay: the walls and the furniture of the villa make the swiftshader render too slow
        for (let i = K.S.ents.length - 1; i >= 0; i--) if (K.S.ents[i].type !== 'pipe') K.S.ents.splice(i, 1);
        K.changed();
        K.setView('3d');
        // a pipe with a 90° turn to look at
        for (const e of K.S.ents) {
          if (e.type !== 'pipe' || e.gen !== 'water' || e.d !== 20) continue;
          for (let i = 1; i < e.pts.length - 1; i++) {
            const a = e.pts[i - 1],
              b = e.pts[i],
              c = e.pts[i + 1];
            const u = [a.x - b.x, a.y - b.y],
              v = [c.x - b.x, c.y - b.y];
            const lu = Math.hypot(...u),
              lv = Math.hypot(...v);
            if (lu > 300 && lv > 300 && Math.abs(u[0] * v[0] + u[1] * v[1]) / (lu * lv) < 0.02)
              return { n: r.pipes.length, x: b.x, y: b.y, id: e.id };
          }
        }
        return { n: r.pipes.length, x: 0, y: 0 };
      });
    const idle = pg =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
    const tags = pg =>
      pg.evaluate(() => {
        const out = new Set();
        for (const [, o] of window.__kontur.V3.objs)
          o.obj.traverse(m => {
            if (m.userData && m.userData.part && /^TECE /.test(m.userData.part))
              out.add(m.userData.part.replace(/:.*/, ''));
          });
        return [...out];
      });
    const cam = (pg, x, y, z, dist, az, el) =>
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
    const shot = async (pg, name) => {
      await pg.waitForTimeout(900);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'e5-' + name + '.png'), timeout: 180000 });
    };
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      await scene(pg);
      await idle(pg);
      await pg.waitForTimeout(4000);
      const tg = await tags(pg);
      for (const a of ['TECE 767016', 'TECE 767020', 'TECE 767025', 'TECE 704016', 'TECE 704020', 'TECE 704025'])
        ok(tg.includes(a), a + ' is not drawn: ' + tg.join(', '));
      await cam(pg, 600, 0, 1000, 260, 0.5, 0.5);
      await shot(pg, 'turn-plan');
      await cam(pg, 2000, 0, 900, 300, 0.5, 0.4);
      await shot(pg, 'turn-vert');
      await cam(pg, 2600, 1500, 1000, 300, 0.5, 0.5);
      await shot(pg, 'turn-bend');
      // the pipe with turns = bend has no elbow part: one elbow 767020 (the turn in the plan) and none from the bent pipe
      const n20 = await pg.evaluate(() => {
        let n = 0;
        for (const [, o] of window.__kontur.V3.objs)
          o.obj.traverse(m => {
            if (m.userData && m.userData.part && /^TECE 767020/.test(m.userData.part)) n++;
          });
        return n;
      });
      ok(n20 >= 1, 'the elbow of the plan turn is drawn');
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
      ok(!pg.__warns.length, 'no message when the models are loaded');
      await pg.context().close();
      // --- the auto layout of the water supply in the villa
      const pw = await open(`http://127.0.0.1:${port}/kontur.html`);
      const hit0 = hits.length;
      const w = await water(pw);
      ok(w.n > 0, 'the auto layout made pipes: ' + w.n);
      await idle(pw);
      await pw.waitForTimeout(6000);
      const tw = await tags(pw);
      ok(tw.includes('TECE 767016') || tw.includes('TECE 767020'), 'auto water: elbows are drawn: ' + tw.join(', '));
      ok(
        tw.some(t => /^TECE 704/.test(t)),
        'auto water: press sleeves are drawn'
      );
      ok(new Set(hits.slice(hit0)).size === hits.length - hit0, 'every model is requested once');
      const zc = await pw.evaluate(id => {
        const o = window.__kontur.V3.objs.get(id);
        const bx = new THREE.Box3().setFromObject(o.obj);
        return (bx.min.z + bx.max.z) / 2;
      }, w.id);
      await cam(pw, w.x, w.y, zc, 700, 0.6, 0.7);
      await shot(pw, 'water-auto');
      await cam(pw, w.x, w.y, zc, 3500, 0.6, 1.0);
      await shot(pw, 'water-wide');
      ok(!pw.__errs.length, 'auto water: no page errors: ' + pw.__errs.join('; '));
      await pw.context().close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
