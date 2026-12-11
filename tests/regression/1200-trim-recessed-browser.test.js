// tm1: a recessed hidden plinth in a GKL wall with a plaster zone, in a real browser: 3D close-up, the clipped section and the plan, overlay vs recessed.
// Pictures tests/out/tm1-{overlay,rec}-{3d,section,plan}.png. @timeout 600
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
    const PRE = 'tm1';
        const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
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
    const open = async (w, h) => {
      const pg = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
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
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    const scene = (pg, rec) =>
      pg.evaluate(isRec => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.S.x.top = {};
        K.S.x.clip = null;
        K.S.ceil = 2700;
        const wt = (K.S.wtypes.find(t => t.kind === 'knauf') || K.S.wtypes[0]).id;
        const pts = [K.P(0, 0), K.P(7000, 0), K.P(7000, 4000), K.P(0, 4000)];
        const ids = [];
        for (let i = 0; i < 4; i++) ids.push(K.addEnt({ type: 'wall', a: pts[i], b: pts[(i + 1) % 4], th: 125, h: 2700, z: 0, wt, layer: 'Стены' }).id);
        K.addEnt({ type: 'slab', pts: pts.map(p => K.P(p.x, p.y)), th: 200, z: -60, layer: 'Перекрытия' });
        const w = K.byId(ids[0]);
        w.zones = [{ id: 'zt', side: 1, k: 'plaster', x0: 0, x1: 1e6, z0: 0, z1: 1500, mount: 'surface', joint: 'none', col: '#d9cfc0' }];
        const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
        K.addEnt({ type: 'trim', kind: 'hplinth', prof: 'tr_hplinth', zone: 'floor', z: 0, side: 'L', closed: false, color: '#c3c8ce', rec: isRec,
          wall: { id: w.id, side: 1, s0: 0, s1: Math.round(L), w0: false, w1: false }, pts: [], layer: 'Переходные элементы' });
        K.changed();
        K.setView('3d');
        return { th: w.th, n: window.__kontur.XT.trim.wallNiches ? 1 : 0 };
      }, !!rec);
    const idle = pg =>
      pg.waitForFunction(() => window.__kontur.V3.inited && window.__kontur.V3.objs.size > 3, null, { timeout: 90000 }).then(() => pg.waitForTimeout(2500));
    const camera = (pg, t, c) =>
      pg
        .evaluate(
          ([t, c]) => {
            const K = window.__kontur;
            K.V3.ctl.target.set(...t);
            K.V3.cam.position.set(...c);
            K.V3.ctl.update && K.V3.ctl.update();
            K.req3();
          },
          [t, c]
        )
        .then(() => pg.waitForTimeout(2500));
    for (const rec of [false, true]) {
      const pg = await open(1366, 800);
      const info = await scene(pg, rec);
      await idle(pg);
      const tag = rec ? 'rec' : 'overlay';
      // close-up in the room (z up, the wall on y = 0, the room on y > 0): the end of the run at x = 0
      await camera(pg, [300, 0, 60], [1500, 1100, 420]);
      await pg.screenshot({ path: path.join(OUT, `tm1-${tag}-3d.png`) });
      // the section across the wall at x = 3000: a section line, the clipped 3D view looking along the wall
      await pg.evaluate(() => {
        const K = window.__kontur;
        const s = K.addEnt({ type: 'sect', a: K.P(3000, -1500), b: K.P(3000, 1500), flip: false, name: 'А', layer: 'Аннотации' });
        K.S.x.clip = s.id;
        K.changed();
        K.req3();
      });
      await pg.waitForTimeout(3000);
      await camera(pg, [3000, 0, 60], [3000 + 900, 300, 200]);
      await pg.screenshot({ path: path.join(OUT, `tm1-${tag}-section.png`) });
      await pg.evaluate(() => { window.__kontur.S.x.clip = null; window.__kontur.setView('plan'); });
      await pg.waitForTimeout(1500);
      await pg.screenshot({ path: path.join(OUT, `tm1-${tag}-plan.png`) });
      const nn = await pg.evaluate(() => ({ n: 1 }));
      ok(pg.__errs.length === 0, 'page errors: ' + pg.__errs.join('; '));
      await pg.context().close();
    }
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
    process.exit(1);
  }
})();
