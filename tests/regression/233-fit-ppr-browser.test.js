// PPR fittings of the owner's models in a real browser (playwright): dist/kontur.html over http. Two systems (ХВС blue, ГВС red): a 90° turn Ø20, a 45° turn Ø25, a tee Ø20
// with a branch, a reducer 25 → 20, a PPR pipe at the water port of a sink (the elbow with the thread) and a long pipe with a coupling at the joint of the stock lengths.
// The parts «PPR» are drawn (every model is requested once), no page errors, no message about a model. Pictures tests/out/f1-<part>-<sys>.png (turn90, turn45, tee, reducer, port, stick).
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
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    for (const id of ['ppr-elbow-20', 'ppr-elbow45-25', 'ppr-tee-20', 'ppr-reducer-25x20', 'ppr-elbowf-20', 'ppr-coupling-20'])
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
        const pipe = (sys, d, pts, extra) =>
          K.addEnt({
            type: 'pipe',
            sys,
            d,
            mat: 'PPR PN20 армированный',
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
        const where = {};
        [
          ['hvs', 0],
          ['gvs', 5000]
        ].forEach(([sys, y0]) => {
          const w = (where[sys] = {});
          pipe(sys, 20, [[0, y0], [600, y0], [600, y0 + 600]]);
          w.turn90 = [600, y0, 1000];
          pipe(sys, 25, [[1500, y0], [2100, y0], [2600, y0 + 500]]);
          w.turn45 = [2100, y0, 1000];
          pipe(sys, 20, [[3500, y0], [4200, y0]]);
          pipe(sys, 20, [[4200, y0], [4900, y0]]);
          pipe(sys, 20, [[4200, y0], [4200, y0 + 700]]);
          w.tee = [4200, y0, 1000];
          pipe(sys, 25, [[5800, y0], [6500, y0]]);
          pipe(sys, 20, [[6500, y0], [7200, y0]]);
          w.reducer = [6500, y0, 1000];
          // a sink: its water port at an angle to the pipe that comes to it
          const f = K.addEnt({ type: 'fix', kind: 'sink', p: K.P(9000, y0 + 400), rot: 0, host: null, z: 0, cfg: K.FIXK.sink.cfg(), layer: 'Сантехника' });
          const q = K.portsOf(f).find(x => x.s === sys && x.dir);
          if (q) {
            const vertical = Math.abs(q.dir[2]) < 0.5;
            pipe(
              sys,
              20,
              vertical
                ? [[q.p.x, q.p.y, q.z - 400], [q.p.x, q.p.y, q.z]]
                : [[q.p.x, q.p.y - 500, q.z], [q.p.x, q.p.y, q.z]]
            );
            w.port = [q.p.x, q.p.y, q.z];
          }
          pipe(sys, 20, [[10500, y0], [14800, y0]]);
          w.stick = [10500 + 4000, y0, 1000];
        });
        K.changed();
        K.setView('3d');
        return where;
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
        const out = {};
        for (const [, o] of window.__kontur.V3.objs)
          o.obj.traverse(m => {
            if (m.userData && m.userData.part && /^(PPR|Резьбовая вставка)/.test(m.userData.part)) {
              const k = m.userData.part.replace(/:.*/, '');
              out[k] = (out[k] || 0) + 1;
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
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'f1-' + name + '.png'), timeout: 180000 });
    };
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      const where = await scene(pg);
      await idle(pg);
      await pg.waitForTimeout(5000);
      const tg = await tags(pg);
      ok(tg.PPR >= 12, 'the PPR parts are drawn: ' + JSON.stringify(tg));
      ok(tg['Резьбовая вставка, латунь'] > 0, 'the brass thread insert of the port elbow is drawn: ' + JSON.stringify(tg));
      for (const sys of ['hvs', 'gvs'])
        for (const [part, dist, el] of [
          ['turn90', 300, 0.5],
          ['turn45', 330, 0.5],
          ['tee', 330, 0.5],
          ['reducer', 330, 0.5],
          ['port', 420, 0.45],
          ['stick', 330, 0.4]
        ]) {
          const c = where[sys][part];
          if (!c) continue;
          await cam(pg, c[0], c[1], c[2], dist, 0.6, el);
          await shot(pg, part + '-' + sys);
        }
      ok(new Set(hits).size === hits.length, 'every model is requested once: ' + hits.join(', '));
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
      ok(!pg.__warns.length, 'no message when the models are loaded: ' + pg.__warns.join('; '));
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
