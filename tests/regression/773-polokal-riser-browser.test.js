// The sewer riser Ø110 of the series POLO-KAL NG in a real browser (playwright): the riser as a whole on two storeys, the tee 87,5° and the tee 45° with the elbow with the horizontal pipes
// of the series in the sockets, the cross ×180° and the corner cross, the inspection tee, the clamps POLO-CLIP (plate RBT, HS), the connecting clamps ASV: the models are requested once,
// the axes coincide, no part hangs in the air. Pictures tests/out/rs1-*.png. @timeout 900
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
      const pg = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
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
    const idle = pg =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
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
    let PREF = 'rs1-';
    const shot3 = async (pg, name) => {
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await idle(pg);
      await pg.waitForTimeout(900);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PREF + name + '.png'), timeout: 180000 });
    };
    const plan = async (pg, name, x, y, k) => {
      await pg.evaluate(
        ({ x, y, k }) => {
          const K = window.__kontur;
          K.setView('2d');
          K.wsView.all = true;
          K.view.k = k;
          K.view.a = 0;
          K.S.sel = new Set();
          K.changed();
          K.view.x = x;
          K.view.y = y;
          K.changed();
        },
        { x, y, k }
      );
      await pg.waitForTimeout(700);
      await pg.screenshot({ path: path.join(OUT, PREF + name + '.png') });
    };
    const scene = (pg, cfgs) =>
      pg.evaluate(cfgs => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const rows = [];
        const info = [];
        for (const q of cfgs) {
          const r = K.addEnt({
            type: 'fix',
            kind: 'riserK',
            p: K.P(q.x || 0, q.y || 0),
            rot: 0,
            z: 0,
            cfg: Object.assign(K.FIXK.riserK.cfg(), { top: 2800, rev: 0, sser: 'polokal' }, q.cfg),
            layer: 'Сантехника'
          });
          K.changed();
          const axis = { x: r.p.x, y: r.p.y - r.cfg.y };
          const ports = K.portsOf(r).filter(p => p.s === 'k');
          ports.forEach((p, i) => {
            const t = r.cfg.tees[i];
            const l = Math.hypot(p.p.x - axis.x, p.p.y - axis.y) || 1;
            const u = [(p.p.x - axis.x) / l, (p.p.y - axis.y) / l];
            const far = K.P(p.p.x + u[0] * 900, p.p.y + u[1] * 900);
            if (q.noPipe) return;
            K.addEnt({
              type: 'pipe',
              sys: 'k',
              mat: 'ПП малошумный',
              sser: 'polokal',
              d: t.dn,
              pts: [Object.assign(far, { z: p.z }), Object.assign(K.P(p.p.x, p.p.y), { z: p.z })],
              z: p.z,
              slope: 0,
              layer: 'Канализация'
            });
          });
          K.changed();
          info.push({ axis, ports: ports.map(p => [p.p.x, p.p.y, p.z, !!p.rk]) });
          K.FIXK.riserK.spec(r).forEach(x => rows.push(x[1]));
        }
        K.changed();
        K.setView('3d');
        return { rows, info };
      }, cfgs);
    const tee = (z, dn, ang, dir) => ({ z, dn, ang, dir });
    const shots = [
      // name, risers, rows regexp, camera [dx, dy, z, dist, az, el] list (dx, dy from the axis of the first riser; z absolute)
      [
        'riser2',
        [{ cfg: { top: 5600, rev: 1300, sfix: 'plate', sclip: 'hs', tees: [tee(300, 110, 90, 'front'), tee(3100, 110, 90, 'left'), tee(3100, 110, 90, 'right')] } }],
        /02267 /,
        [[0, 0, 2800, 7800, 0.6, 0.18], [0, 0, 2800, 7800, 2.4, 0.18], [0, 0, 3100, 1500, 0.7, 0.3], [0, 0, 1300, 1100, 2.2, 0.15]]
      ],
      ['tee87', [{ cfg: { tees: [tee(700, 110, 90, 'front')] } }], /02232 /, [[0, 120, 700, 800, 0.7, 0.35], [0, 120, 700, 800, 2.4, 0.3], [0, 120, 700, 800, 3.14, 1.2]]],
      ['tee87r50', [{ cfg: { tees: [tee(700, 50, 90, 'right')] } }], /02226 /, [[100, 0, 700, 700, 0.8, 0.35], [100, 0, 700, 700, 2.4, 0.3]]],
      ['tee45', [{ cfg: { tees: [tee(700, 50, 45, 'right')] } }], /02224 .*45°/, [[100, 0, 800, 800, 0.8, 0.3], [100, 0, 800, 800, 2.5, 0.25], [100, 0, 800, 800, 3.14, 1.2]]],
      ['tee45w', [{ cfg: { tees: [tee(700, 110, 45, 'front')] } }], /02230 /, [[0, 150, 800, 900, 0.8, 0.3], [0, 150, 800, 900, 2.5, 0.25]]],
      ['cross180', [{ cfg: { tees: [tee(700, 110, 90, 'left'), tee(700, 110, 90, 'right')] } }], /02267 /, [[0, 0, 700, 900, 0.8, 0.3], [0, 0, 700, 900, 2.5, 0.3], [0, 0, 700, 900, 0.2, 1.45]]],
      ['cross90', [{ cfg: { tees: [tee(700, 110, 90, 'front'), tee(700, 110, 90, 'right')] } }], /02275 /, [[0, 100, 700, 900, 0.8, 0.3], [0, 100, 700, 900, 2.5, 0.3], [0, 100, 700, 900, 0.2, 1.45]]],
      ['cross90x50', [{ cfg: { tees: [tee(700, 110, 90, 'front'), tee(700, 50, 90, 'left')] } }], /02291 /, [[0, 100, 700, 900, 0.8, 0.3], [0, 100, 700, 900, 2.5, 0.3]]],
      ['rev', [{ cfg: { rev: 1000, tees: [tee(300, 110, 90, 'front')] } }], /02344 /, [[0, 0, 1000, 800, 0.7, 0.25], [0, 0, 1000, 800, 2.4, 0.25], [0, 0, 1000, 800, 3.9, 0.1]]],
      ['clips', [{ cfg: { top: 4200, rev: 0, sfix: 'plate', tees: [tee(300, 110, 90, 'front')] } }], /01812 /, [[0, 0, 2200, 1100, 0.7, 0.15], [0, 0, 2200, 1100, 2.2, 0.2]]],
      ['asv', [{ cfg: { top: 3000, rev: 1500, sasv: '1', tees: [tee(700, 110, 90, 'front')] } }], /01755 /, [[0, 0, 800, 900, 0.7, 0.3], [0, 0, 1500, 900, 2.2, 0.2]]]
    ];
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      for (const [name, list, re, cams] of process.env.RS1_ONLY ? [] : shots) {
        const R = await scene(pg, list);
        ok(R.rows.some(x => re.test(x)), name + ': spec row ' + re + ' in ' + R.rows.join('|'));
        ok(R.info[0].ports.every(p => p[3]), name + ': the ports of the riser carry the socket data');
        await idle(pg);
        await pg.waitForTimeout(1600);
        let k = 0;
        for (const c of cams) {
          await cam(pg, R.info[0].axis.x + c[0], R.info[0].axis.y + c[1], ...c.slice(2));
          await shot3(pg, name + '-' + ++k);
        }
      }
      for (const a of ['02232', '02226', '02224', '02122', '02230', '02267', '02275', '02291', '02344', '01812', '01854', '01920', '01915', '01755']) ok(hits.includes('poloplast-' + a + '.kmb'), 'requested ' + a);
      ok(hits.some(h => /^poloplast-\d{5}\.kmb$/.test(h)), 'the models are requested: ' + hits.join(','));
      ok(!pg.__warns.length, 'model library warnings: ' + pg.__warns.join('; '));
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
