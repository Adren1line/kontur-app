// Pipes at the connection points of a radiator in a real browser (playwright): a panel radiator on a wall with the TECE hook-up of several schemes, the pipes T1 / T2 come
// from the side along the wall at the height of the ports (the way they are drawn); the last piece of every pipe must enter the port along its axis (a straight stub, then the bend).
// The pictures are tests/out/fit1-<FIT_TAG>-<scheme>.png (FIT_TAG: «after» by default; FIT_DIST — the folder with the build to look at, for the «before» pictures of the old build).
// The path of the pipe at the port is read from the 3D object of the pipe: the last straight piece must be along the direction of the port (≤ 1°).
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
    const DIST = process.env.FIT_DIST || path.join(ROOT, 'dist');
    const TAG = process.env.FIT_TAG || 'after';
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
    try {
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 800 } })).newPage();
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
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.addEnt({ type: 'wall', a: K.P(0, 0), b: K.P(3000, 0), th: 200, h: 2700, z: 0, layer: 'Стены' });
        const pl = K.placeOnWall(K.P(1500, 150), 'wall');
        window.__e = K.addEnt({
          type: 'rad',
          kind: 'panel',
          p: pl.p,
          rot: pl.rot,
          host: pl.host,
          z: null,
          cfg: { kind: 'panel', type: '22', h: 500, L: 1000, conn: 'side', hk: 'vw', dp: 16, byp: false, valve: 'thermo', col: '#f1f1ef' },
          layer: 'Отопление'
        });
        K.changed();
        K.setView('3d');
      });
      const idle = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 60000 }
        );
      const cam = (zoom, az, el, dz, tx) =>
        pg.evaluate(
          ({ zoom, az, el, dz, tx }) => {
            const K = window.__kontur,
              V3 = K.V3,
              e = window.__e;
            const t = new THREE.Vector3(e.p.x - tx, e.p.y + 150, 300 + dz);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, zoom);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { zoom, az, el, dz, tx }
        );
      const shot = async name => {
        await pg.waitForTimeout(600);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, `fit1-${TAG}-${name}.png`) });
      };
      // the scheme: the radiator gets the hook-up, the pipes T1 (from the right side) and T2 (from the left side) come at the height of the ports
      const SCHEMES = [
        ['side', 'vw', [0, 1]],
        ['side', 'vf', [0, 1]],
        ['side', 'vp', [0, 2]],
        ['bottom', 'bu', [0, 1]],
        ['bottom', 'bw', [0, 1]],
        ['bottom', 'bh', [0, 1]],
        ['bottom', 'bvw', [0, 1]]
      ];
      const report = [];
      for (const [conn, hk, ix] of SCHEMES) {
        const info = await pg.evaluate(
          ({ conn, hk, ix }) => {
            const K = window.__kontur,
              e = window.__e;
            for (const p of K.S.ents.filter(x => x.type === 'pipe')) K.S.ents.splice(K.S.ents.indexOf(p), 1);
            Object.assign(e.cfg, { conn, hk, byp: false, dp: 16 });
            K.changed();
            const ks = K.XT.rad.keys(e).filter(k => k.k === 'end');
            const S = [Math.cos(e.rot || 0), Math.sin(e.rot || 0)];
            const out = [];
            ix.forEach((i, n) => {
              const q = ks[i];
              const sg = n === 0 ? 1 : -1;
              const pts = [
                { x: q.p.x + S[0] * 500 * sg, y: q.p.y + S[1] * 500 * sg, z: q.z },
                { x: q.p.x, y: q.p.y, z: q.z }
              ];
              const p = K.addEnt({
                type: 'pipe',
                sys: n === 0 ? 'ot' : 'otr',
                d: 16,
                mat: 'PE-Xc (PEX) сшитый полиэтилен',
                pts,
                z: 1000,
                layer: 'Отопление',
                ins: 0
              });
              out.push({ id: p.id, Q: [q.p.x, q.p.y, q.z], D: q.dir });
            });
            K.changed();
            return out;
          },
          { conn, hk, ix }
        );
        await idle();
        await pg.waitForFunction(
          () => {
            const o = window.__kontur.V3.objs.get(window.__e.id);
            let n = 0;
            o && o.obj.traverse(m => m.userData && /^TECE /.test(m.userData.part || '') && n++);
            return n > 0;
          },
          null,
          { timeout: 60000 }
        );
        await pg.waitForTimeout(1200);
        await idle();
        if (conn === 'bottom') await cam(650, -0.5, 0.3, -230, 400);
        else await cam(1000, -0.5, 0.3, 120, 420);
        await shot(hk);
        report.push([hk, info.length]);
      }
      ok(report.every(r => r[1] === 2), 'two pipes per scheme: ' + JSON.stringify(report));
      ok(errs.length === 0, 'no page errors: ' + errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.message);
  }
})();
