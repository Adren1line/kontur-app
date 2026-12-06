// Seat of the connecting angle 9010002 in the grooves of the profile 9000000, close-ups of the joints in a real browser: the lugs of the
// angle stand in the corner grooves of the profile (sections through the lugs with a clipping plane), the body is outside the profile.
// Pictures tests/out/e5-<node>.png (after); the pictures of the old placement (the angle laid on the face, lugs outside) were taken by this
// same script before the change and are kept as e5-before-<node>.png.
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
    const clip = (pg, nx, ny, nz, c) =>
      pg.evaluate(
        ({ nx, ny, nz, c }) => {
          const K = window.__kontur;
          K.V3.r.localClippingEnabled = true;
          const pl = nx || ny || nz ? [new THREE.Plane(new THREE.Vector3(nx, ny, nz), c)] : null;
          K.V3.scene.traverse(m => {
            if (m.material) for (const mt of [].concat(m.material)) ((mt.clippingPlanes = pl), (mt.needsUpdate = true));
          });
          K.req3 && K.req3();
        },
        { nx, ny, nz, c }
      );
    const shot = async (pg, name) => {
      await pg.waitForTimeout(700);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'e5-' + name + '.png') });
    };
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
      await hideWall(pg);
      await idle(pg);
      await pg.waitForTimeout(800);
      const A = Math.PI;
      // T-joint: the rail on the post, the angle above the rail
      await cam(pg, 616, 0, 1010, 260, A + 0.6, 0.35);
      await shot(pg, 'tjoint');
      // section across the rail through the lugs of the angle on the rail (x = face + 25.7): lugs in the grooves of the rail
      await clip(pg, -1, 0, 0, 642.2);
      await cam(pg, 642, 0, 1005, 85, Math.PI / 2, 0.0);
      await shot(pg, 'tjoint-sect-rail');
      // section across the post through the lugs on the post (z = rail top + 28.1)
      await clip(pg, 0, 0, -1, 1044.6);
      await cam(pg, 616, 0, 1044, 85, A, 1.5);
      await shot(pg, 'tjoint-sect-post');
      await clip(pg, 0, 0, 0, 0);
      // console on a post
      await cam(pg, 2000, 20, 900, 260, A + 0.7, 0.35);
      await shot(pg, 'console');
      await clip(pg, 0, -1, 0, 42.2);
      await cam(pg, 2000, 42, 905, 85, 0, 0.0);
      await shot(pg, 'console-sect');
      await clip(pg, 0, 0, 0, 0);
      await pg.evaluate(() => (window.__e ? null : null));
      // installation frame and modules: the nodes
      await cam(pg, 3000, 0, 1000, 1200, A + 0.4, 0.2);
      await shot(pg, 'inst-wide');
      await cam(pg, 4350, 0, 600, 1500, A + 0.45, 0.22);
      await shot(pg, 'modules-wide');
      // the clean section: the profile wall and the sheet of the angle through the lugs (data of the models), before / after
      {
        const zlib = require('zlib');
        const baker = require(path.join(ROOT, 'tools', 'models.js'));
        const bm = baker.buildAll().models;
        const objOf = (type, dir) => {
          const V = [],
            F = [];
          for (const l of zlib
            .gunzipSync(fs.readFileSync(path.join(ROOT, 'models/src/plumbing', type, dir, 'model.obj.gz')))
            .toString()
            .split('\n')) {
            const q = l.trim().split(/\s+/);
            if (q[0] === 'v') V.push(q.slice(1, 4).map(x => +x * 25.4));
            else if (q[0] === 'f') F.push(q.slice(1).map(x => parseInt(x) - 1));
          }
          return { V, F };
        };
        const ang = objOf('bracket', 'tece-9010002'),
          pr = objOf('profile', 'tece-9000000');
        const ports = bm.find(m => m.id === 'tece-9010002').header.ports;
        const face = ports.find(q => q.id === 'faceA').p;
        // outline of the section: the boundary edges of the cap at the start of the bar
        const cap = pr.F.filter(f => f.every(i => Math.abs(pr.V[i][2]) < 1e-3));
        const E = {};
        for (const f of cap)
          for (let k = 0; k < f.length; k++) {
            const a = f[k],
              c = f[(k + 1) % f.length],
              key = a < c ? a + '_' + c : c + '_' + a;
            E[key] = (E[key] || 0) + 1;
          }
        const adj = {};
        for (const [k, n] of Object.entries(E))
          if (n === 1) {
            const [a, c] = k.split('_').map(Number);
            (adj[a] = adj[a] || []).push(c);
            (adj[c] = adj[c] || []).push(a);
          }
        const seen = new Set(),
          loops = [];
        for (const s0 of Object.keys(adj).map(Number)) {
          if (seen.has(s0)) continue;
          const L = [];
          let cur = s0,
            prev = -1;
          while (cur !== undefined && !seen.has(cur)) {
            seen.add(cur);
            L.push(pr.V[cur]);
            const nx = adj[cur].find(n => n !== prev && !seen.has(n));
            prev = cur;
            cur = nx;
          }
          loops.push(L);
        }
        // slice of the angle by the plane y = middle of the lugs of A: segments in (x, z)
        const segs = [];
        for (const f of ang.F)
          for (let k = 1; k < f.length - 1; k++) {
            const t = [f[0], f[k], f[k + 1]].map(i => ang.V[i]),
              d = t.map(v => v[1] - face[1]),
              pts = [];
            for (let i = 0; i < 3; i++) {
              const j = (i + 1) % 3;
              if (d[i] < 0 !== d[j] < 0) {
                const u = d[i] / (d[i] - d[j]);
                pts.push([t[i][0] + u * (t[j][0] - t[i][0]), t[i][2] + u * (t[j][2] - t[i][2])]);
              }
            }
            if (pts.length === 2) segs.push(pts);
          }
        const K = 16,
          X0 = -5,
          draw = (zf, title) => {
            // z up; the profile top (v = +16.5) lies on the plane z = zf, centre x = 12
            const sx = x => (x - X0) * K,
              sz = z => (14 - z) * K;
            // v = 16.5 is the face: z = zf - (16.5 - v)
            const pp = L =>
              'M' + L.map(p => sx(12 + p[0]).toFixed(1) + ',' + sz(zf - (16.5 - p[1])).toFixed(1)).join('L') + 'Z';
            return `<g><text x="10" y="22" font-size="16" font-family="sans-serif">${title}</text>
              <path d="${loops.map(pp).join('')}" fill="#d7dbe0" fill-rule="evenodd" stroke="#555" stroke-width="1"/>
              <line x1="0" x2="${sx(30)}" y1="${sz(zf)}" y2="${sz(zf)}" stroke="#c33" stroke-dasharray="4 3"/>
              ${segs.map(([a, c]) => `<line x1="${sx(a[0])}" y1="${sz(a[1])}" x2="${sx(c[0])}" y2="${sz(c[1])}" stroke="#0a58ca" stroke-width="2"/>`).join('')}</g>`;
          };
        // before: the face of the profile on the flat z = 0 of the model (the lugs outside); after: on the plane of the face port
        const W = 560,
          H = 580;
        const html = `<body style="margin:0;background:#fff"><svg xmlns="http://www.w3.org/2000/svg" width="${2 * W}" height="${H}">
          <g>${draw(0, 'до: профиль на плоскости z = 0 (лапки снаружи)')}</g>
          <g transform="translate(${W},0)">${draw(face[2], 'после: профиль по порту faceA (лапки в пазах)')}</g></svg></body>`;
        const pp2 = await pg.context().newPage();
        await pp2.setViewportSize({ width: 2 * W, height: H });
        await pp2.setContent(html);
        await pp2.screenshot({ path: path.join(OUT, 'e5-seat-section.png') });
        await pp2.close();
      }
      ok(pg.__errs.length === 0, 'page errors: ' + pg.__errs.join('; '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
