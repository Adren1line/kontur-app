// The clips of the pipe bends in a real browser (playwright): dist/kontur.html over http. A pair of PEX-a Ø16 pipes comes down a wall and turns on the floor (like the photo of the owner), a pack
// of six pipes of the pitch 50 comes down and fans out, a pipe with a sloping descent beside them: the fixators 77910010 / 11 are drawn ONLY on the pipes that go through them (tags «TECE 77910010»
// in the scene, none for the sloping descent), the models are requested once, no page errors. Pictures tests/out/e1019-pair.png, e1019-pack.png, e1019-side.png (one clip from the side: the pipe lies
// in the channel), e1019-top.png (the same from above), e1019-slope.png. With KONTUR_DIST=<dist of another build> and SHOT_PREFIX=<name> the same scenes are taken from that build without
// the assertions (the pictures «before»).
// @timeout 400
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
    const PRE = process.env.SHOT_PREFIX || 'e1019';
    const CHECK = !process.env.KONTUR_DIST;
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    for (const id of ['tece-77910010', 'tece-77910011'])
      ok(fs.existsSync(path.join(DIST, 'models', id + '.kmb')), 'dist/models/' + id + '.kmb is not built (npm run build)');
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
      const pg = await (await b.newContext({ viewport: { width: 900, height: 700 } })).newPage();
      pg.__errs = [];
      pg.on('pageerror', e => pg.__errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(url);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    /** The scene: ents of the sample cleared, then the pipes: a pair (x = 0 and 50), a pack (x = 1500 …), a sloping descent (x = 3500). */
    const scene = pg =>
      pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const pipe = (sys, d, pts, extra) =>
          K.addEnt({
            type: 'pipe',
            sys,
            d,
            mat: 'PE-Xc (PEX) сшитый полиэтилен',
            pts: pts.map(p => {
              const q = K.P(p[0], p[1]);
              q.z = p[2];
              return q;
            }),
            z: 1000,
            layer: 'Водоснабжение',
            ins: 0,
            turns: 'auto',
            ...(extra || {})
          });
        // the pair (a cold and a hot pipe come down along a wall to the floor and go away over it with a turn)
        pipe('hvs', 16, [[0, 0, 1500], [0, 0, 40], [0, 1200, 40], [900, 2400, 40]]);
        pipe('gvs', 16, [[50, 0, 1500], [50, 0, 40], [50, 1500, 40], [950, 2700, 40]]);
        // the pack of six at the pitch 50: every pipe comes down and goes its own way
        for (let k = 0; k < 6; k++)
          pipe(k % 2 ? 'gvs' : 'hvs', k % 3 === 2 ? 20 : 16, [[1500 + k * 50, 0, 1500], [1500 + k * 50, 0, 40], [1500 + k * 50, 700 + k * 120, 40], [1500 + k * 50 - 600, 1100 + k * 120, 40]]);
        // a sloping descent: no fixator
        pipe('hvs', 16, [[3500, 0, 1500], [3650, 0, 40], [3650, 1500, 40]]);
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
        { timeout: 240000 }
      );
    /** Tags «TECE 779…» of the drawn parts with their world x of the centre: [[tag, x]]. */
    const tags = pg =>
      pg.evaluate(() => {
        const out = [];
        for (const [, o] of window.__kontur.V3.objs)
          o.obj.traverse(m => {
            if (m.userData && m.userData.part && /^TECE (77910|718005)/.test(m.userData.part) && m.geometry) {
              const bx = new THREE.Box3().setFromObject(m);
              out.push([m.userData.part.replace(/:.*/, ''), (bx.min.x + bx.max.x) / 2]);
            }
          });
        return out;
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
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + '-' + name + '.png'), timeout: 180000 });
    };
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      await scene(pg);
      await idle(pg);
      await pg.waitForTimeout(5000);
      const tg = await tags(pg);
      if (CHECK) {
        const at = (x0, x1) => tg.filter(t => t[1] > x0 && t[1] < x1);
        ok(at(-200, 400).length > 0, 'the pair has its fixators drawn: ' + JSON.stringify(tg));
        ok(at(1300, 1900).length > 0, 'the pack has its fixators drawn');
        ok(at(3400, 3800).length === 0, 'the sloping descent has no fixator: ' + JSON.stringify(at(3400, 3800)));
        ok(new Set(hits).size === hits.length, 'every model is requested once');
      }
      await cam(pg, 100, 300, 250, 1300, 0.9, 0.3);
      await shot(pg, 'pair');
      await cam(pg, 1650, 250, 250, 1000, 0.5, 0.25);
      await shot(pg, 'pack');
      await cam(pg, 3600, 300, 250, 1300, 0.9, 0.3);
      await shot(pg, 'slope');
      // one clip from the side (the pipe lies in the channel) and from above
      await cam(pg, 25, 60, 130, 330, 1.5708, 0.0);
      await shot(pg, 'side');
      await cam(pg, 0, 60, 40, 330, 0, 1.45);
      await shot(pg, 'top');
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
      await pg.context().close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
