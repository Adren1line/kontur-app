// Batch mi1 in a real browser (playwright): dist/kontur.html over http. Group 1: wall split LG, one-way cassettes LG, wired panel Midea on a wall; every model file is requested once;
// pictures tests/out/mi1-*.png; no page errors. KONTUR_BEFORE=1 + KONTUR_DIST=<old dist> builds the same scene from an old build: pictures tests/out/mi1-before-*.png.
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
    const PRE = BEFORE ? 'mi1-before-' : 'mi1-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const IDS = ['lg-dual-inverter-voice', 'lg-1way-1420', 'lg-1way-1100', 'midea-wall-controller', 'tramontina-94754221', 'flat-421', 'peerless-sf640', 'flat-843'];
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
      await pg.evaluate(() => {
        window.__kontur.sample('flat');
        window.__kontur.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(3000);
      // group 1: air conditioners and the wired panel on a wall
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        K.addEnt({ type: 'wall', a: K.P(-500, 100), b: K.P(6500, 100), th: 200, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
        const lay = 'Кондиционирование';
        const ac = (kind, o) => K.addEnt({ type: 'ac', kind, cap: 3.5, p: K.P(1000, 0), rot: 0, z: null, drain: kind === 'split' ? 'sewer' : 'pump', route: [], layer: lay, ...o });
        ac('split', { p: K.P(1000, 0) });
        ac('split', { p: K.P(2400, 0), cap: 7 });
        const u = ac('cassette', { p: K.P(4300, -1500), cas: '1420', z: 2500 });
        ac('cassette', { p: K.P(4300, -3500), cas: '1100', z: 2500 });
        ac('cassette', { p: K.P(2400, -3500), z: 2500 });
        K.addEnt({ type: 'dev', kind: 'acrc', p: K.P(3200, 0), rot: 0, z: 1500, mdl: 'w120', acu: u.id, layer: lay });
        K.addEnt({ type: 'dev', kind: 'acrc', p: K.P(3700, 0), rot: 0, z: 1500, mdl: 'w86', acu: u.id, layer: lay });
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(8000);
      await cam(1700, -100, 2200, 2600, 0, 0.12);
      await shot('ac-wall');
      await cam(1000, -100, 2200, 1100, 0.5, 0.25);
      await shot('ac-split-front');
      await cam(1000, -100, 2200, 1100, 1.4, 0.2);
      await shot('ac-split-side');
      await cam(3450, -100, 1500, 900, 0, 0.1);
      await shot('ac-panels');
      await cam(4300, -2500, 2500, 3600, 0.4, -0.9);
      await shot('ac-cassettes-below');
      await cam(4300, -2500, 2600, 3600, 0.6, 0.25);
      await shot('ac-cassettes-side');
      // group 2: the kitchen with the hob with the hood; group 3: TVs on the three flat brackets
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        K.addEnt({ type: 'wall', a: K.P(-500, 100), b: K.P(13000, 100), th: 200, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
        const kit = K.addEnt({ type: 'kitchen', runs: [{ a: K.P(0, 0), b: K.P(1800, 0) }], cfg: K.kit.kitDefaults(), mods: [], layer: 'Кухня' });
        kit.mods = [
          { id: 1, kind: 'b_hob', w: 900, run: 0, hobT: 'vent' },
          { id: 2, kind: 'b_hob', w: 900, run: 0, hobT: 'ind' }
        ];
        const tv = (x, diag) => K.addEnt({ type: 'tv', mount: 'wall', bracket: 'fixed', diag, zc: 1300, p: K.P(x, 0), rot: 0, layer: 'Мебель' });
        tv(3200, 32);
        tv(6000, 43);
        tv(9500, 65);
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(8000);
      await cam(450, 300, 880, 1400, 3.4, 0.9);
      await shot('hob-vent');
      await cam(900, -300, 700, 2800, 0, 0.2);
      await shot('hob-vent-side');
      await cam(6300, 0, 1300, 6500, 0, 0.1);
      await shot('tv-front');
      await cam(3200, -20, 1300, 1000, 4.712, 0.02);
      await shot('tv-side-421');
      await cam(6000, -20, 1300, 1200, 4.712, 0.02);
      await shot('tv-side-sf640');
      await cam(9500, -40, 1300, 1500, 4.712, 0.02);
      await shot('tv-side-843');
      if (!BEFORE) {
        for (const id of IDS) ok(hits.filter(h => h === id + '.kmb').length === 1, id + ' is requested once: ' + hits.join());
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
