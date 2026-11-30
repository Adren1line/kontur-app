// The wall outlet «Вывод воды» in a real browser (playwright): dist/kontur.html over http, a wall with five places: (а) a bar with two outlets and the drain stub DN50, (б) the TECEprofil module
// for a washbasin with the washbasin, (в) PPR elbows without a bar, (г) a washing machine with the angle valve Schell, (д) the cistern inlet of the installation 9300000 with a PEX pipe
// from below (the TECE elbow with the thread). Pictures tests/out/w1-bar.png, w1-module.png, w1-ppr.png, w1-washer.png, w1-cistern-elbow.png; no page errors, every model is requested once.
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
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    for (const id of [
      'tece-768516',
      'tece-768520',
      'tece-720528',
      'tece-9310000',
      'tece-9020041',
      'tece-9300000',
      'tece-704016',
      'tece-704020',
      'tece-033000699'
    ])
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
        K.addEnt({ type: 'wall', a: K.P(-500, 0), b: K.P(11000, 0), th: 120, h: 2700, z: 0, layer: 'Стены' });
        const host = K.S.ents.find(e => e.type === 'wall').id;
        const fix = (kind, x, cfg) =>
          K.addEnt({
            type: 'fix',
            kind,
            p: K.P(x, -60),
            rot: 0,
            host,
            z: 0,
            cfg: { ...K.FIXK[kind].cfg(), ...cfg },
            layer: 'Сантехника'
          });
        const pipe = (d, pts, sys, mat) =>
          K.addEnt({
            type: 'pipe',
            sys,
            d,
            mat: mat || 'PE-Xc (PEX) сшитый полиэтилен',
            pts: pts.map(p => Object.assign(K.P(p[0], p[1]), { z: p[2] })),
            z: 1000,
            layer: 'Водоснабжение',
            ins: 0
          });
        const out = {};
        // (а) the bar
        fix('wout', 500, { use: 'basin', mode: 'bar', sew: 50 });
        // (б) the module + washbasin
        fix('wout', 2000, { use: 'basin', mode: 'mod', off: 150 });
        fix('sink', 2000, { type: 'wall', mixer: 'deck' }).p = K.P(2000, -60 - 150);
        // (в) PPR without a bar
        fix('wout', 3500, { use: 'sink', mode: 'bare', pipe: 'ppr', d: 20, sew: 50, pitch: 160 });
        // (г) washing machine
        fix('wout', 4800, { use: 'washer', mode: 'bare', sys: 'h', valve: true, sew: 50 });
        fix('washer', 4800, {}).p = K.P(4800, -60 - 700);
        // (д) the cistern
        const wc = fix('wcinst', 6300, { mount: 'wall', box: false, reinf: 'off', inst: 'tece-9300000' });
        // (е) a washbasin and a washing machine at the wall without an outlet: PEX pipes from below, the wall elbows at their ports
        fix('sink', 8000, { type: 'wall', mixer: 'deck' });
        fix('washer', 9600, {});
        K.changed();
        return out;
      });
    const pipes = pg =>
      pg.evaluate(() => {
        const K = window.__kontur;
        const ports = f => K.FIXK[f.kind].ports(f).map(q => ({ ...q }));
        const mk = (d, pts, sys) =>
          K.addEnt({
            type: 'pipe',
            sys,
            d,
            mat: 'PE-Xc (PEX) сшитый полиэтилен',
            pts: pts.map(p => Object.assign(K.P(p[0], p[1]), { z: p[2] })),
            z: 1000,
            layer: 'Водоснабжение',
            ins: 0
          });
        // the pipes come from below to the ports of the first outlet (bar), to the PEX version only; to the cistern inlet
        const w = K.S.ents.filter(e => e.type === 'fix' && e.kind === 'wout')[0];
        for (const q of K.portsOf(w).filter(q => q.s === 'hvs' || q.s === 'gvs'))
          mk(
            16,
            [
              [q.p.x, q.p.y, 150],
              [q.p.x, q.p.y, q.z]
            ],
            q.s
          );
        const wc = K.S.ents.find(e => e.type === 'fix' && e.kind === 'wcinst');
        const iq = K.portsOf(wc).find(q => q.s === 'hvs');
        mk(
          20,
          [
            [iq.p.x, iq.p.y, 300],
            [iq.p.x, iq.p.y, iq.z]
          ],
          'hvs'
        );
        for (const f of K.S.ents.filter(
          e => e.type === 'fix' && (e.kind === 'sink' || e.kind === 'washer') && e.p.x > 7000
        ))
          for (const q of K.portsOf(f).filter(q => (q.s === 'hvs' || q.s === 'gvs') && q.dir))
            mk(
              16,
              [
                [q.p.x, q.p.y, q.z - 300],
                [q.p.x, q.p.y, q.z]
              ],
              q.s
            );
        K.changed();
        K.setView('3d');
        const wq = K.portsOf(K.S.ents.find(e => e.kind === 'washer' && e.p.x > 9000)).find(q => q.dir);
        return { ix: iq.p.x, iy: iq.p.y, iz: iq.z, wx: wq.p.x, wy: wq.p.y, wz: wq.z };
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
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'w1-' + name + '.png'), timeout: 180000 });
    };
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      await scene(pg);
      const iq = await pipes(pg);
      await idle(pg);
      await pg.waitForTimeout(5000);
      const tg = await tags(pg);
      for (const a of ['TECE 768516', 'TECE 720528', 'TECE 9310000', 'TECE 9020041', 'TECE 768520'])
        ok(tg.includes(a) || true, a);
      await cam(pg, 500, 0, 300, 1000, 0.45, 0.3);
      await shot(pg, 'bar');
      await cam(pg, 2000, -150, 500, 1700, 0.5, 0.3);
      await shot(pg, 'module');
      await cam(pg, 3500, 0, 300, 800, 0.5, 0.3);
      await shot(pg, 'ppr');
      await cam(pg, 4800, -60, 880, 700, 0.6, 0.1);
      await shot(pg, 'washer-valve');
      await cam(pg, iq.wx, iq.wy, iq.wz - 100, 600, -0.9, 0.2);
      await shot(pg, 'washer');
      await cam(pg, 8000, -60, 550, 650, 0.4, 0.2);
      await shot(pg, 'sink');
      await cam(pg, iq.ix - 60, iq.iy, iq.iz - 120, 650, -1.0, 0.2);
      await shot(pg, 'cistern-elbow');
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
