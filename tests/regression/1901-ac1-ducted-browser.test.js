// Ducted units by the drawings of the makers in a real browser (playwright, dist/kontur.html over http): an own scene with the ducts, the chambers, the lines and the rods; a project
// saved by v59.259 (tests/fixtures/ac1-old-ducted.json) opened by the new build — its ducts stay at the unit. Pictures tests/out/ac1-*.png.
// KONTUR_SAVE_OLD=<file> + KONTUR_DIST=<dist of v59.259> — writes that project again.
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
    const SAVE = process.env.KONTUR_SAVE_OLD || '';
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    const FIX = path.join(ROOT, 'tests', 'fixtures', 'ac1-old-ducted.json');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    if (!SAVE) ok(fs.existsSync(path.join(DIST, 'models', 'midea-mtiu-fnxd0-18.kmb')), 'the models are not built (npm run build)');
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
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const pg = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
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
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.addEnt, null, { timeout: 60000 });
      const idle = async () => {
        await pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 300000 }
        );
        await pg.waitForTimeout(6000);
      };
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
        await pg.waitForTimeout(1200);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'ac1-' + name + '.png'), timeout: 180000 });
      };
      const plan = async name => {
        await pg.evaluate(() => {
          const K = window.__kontur;
          K.setView('plan');
        });
        await pg.getByText('Все разделы', { exact: true }).first().click();
        await pg.evaluate(() => window.__kontur.zoomExtents());
        await pg.waitForTimeout(1500);
        await pg.screenshot({ path: path.join(OUT, 'ac1-' + name + '.png') });
      };
      if (SAVE) {
        // the project of the old version: Midea MTIU-18 with rectangular ducts from both flanges, the lines apart, an outdoor unit
        const js = await pg.evaluate(() => {
          const K = window.__kontur;
          K.S.ents.length = 0;
          const lay = K.ensureLayer('Кондиционирование');
          const ac = K.addEnt({ type: 'ac', kind: 'duct', model: 'midea-mtiu18', cap: 5.28, flow: 911, p: K.P(3000, 3000), rot: 0, z: 2350, drain: 'sewer', route: [], name: 'К1', layer: lay });
          const sp = K.vent.acSpigots(ac);
          const duct = (q, to) => K.addEnt({ type: 'duct', shape: 'rect', w: q.w, hh: q.hh, d: q.d, pts: [K.P(q.p[0], q.p[1]), to], z: q.p[2], sys: q.sys, mat: 'Оцинкованная сталь', ins: 0, layer: lay });
          duct(sp.find(q => q.role === 'sup'), K.P(3000, 800));
          duct(sp.find(q => q.role === 'ret'), K.P(3000, 4600));
          K.changed();
          return JSON.stringify({ ents: K.S.ents, vent: K.S.vent, ceil: K.S.ceil });
        });
        fs.writeFileSync(SAVE, js + '\n');
        await pg.evaluate(() => window.__kontur.setView('3d'));
        await idle();
        await cam(3000, 2700, 2450, 3600, 0.7, 0.55);
        await shot('old-before');
        console.log('ALL OK');
        return;
      }
      // --- the own scene
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        const lay = K.ensureLayer('Кондиционирование');
        const ac = o => K.addEnt({ type: 'ac', kind: 'duct', cx: '1', rot: 0, z: 2300, drain: 'sewer', route: [], layer: lay, ...o });
        const duct = (q, to, o) => K.addEnt({ type: 'duct', shape: 'rect', w: q.w, hh: q.hh, d: q.d, pts: [K.P(q.p[0], q.p[1]), to], z: q.p[2], sys: q.sys, mat: 'Оцинкованная сталь', ins: 0, layer: lay, ...o });
        const a = ac({ model: 'midea-mtiu18', flow: 911, p: K.P(1500, 3000), name: 'К1', svc: '1' });
        const sp = K.vent.acSpigots(a),
          s = sp.find(q => q.role === 'sup'),
          r = sp.find(q => q.role === 'ret');
        duct(s, K.P(s.p[0], 900));
        duct(r, K.P(r.p[0], 4300));
        // the figures of the drawing: W1 / H1, W2 / H2 of the 18K, 60 mm in front of the unions; the outlet of the condensate Ø25
        const pt = { freon: { p: K.P(1500 + 551.5, 3000 - 540), z: 2300 + 113 }, drain: { p: K.P(1500 + 474, 3000 - 472), z: 2300 + 25 } };
        K.addEnt({ type: 'acl', kind: 'freon', ac: a.id, pts: [K.P(pt.freon.p.x, pt.freon.p.y), K.P(pt.freon.p.x + 500, pt.freon.p.y)], z: pt.freon.z, ins: 9, cable: true, layer: lay });
        K.addEnt({ type: 'acl', kind: 'drain', ac: a.id, pts: [K.P(pt.drain.p.x, pt.drain.p.y), K.P(pt.drain.p.x + 530, pt.drain.p.y)], z: pt.drain.z, slope: 0.02, mat: 'pvc25', dest: 'sewer', layer: lay });
        ac({ model: 'aux-h48', flow: 2400, p: K.P(4300, 3000), name: 'К2', supply: 'cam', cn: 4, cd: 200, ret: 'free', drain: 'pump' });
        ac({ model: 'haier-ad35p', p: K.P(6700, 3000), name: 'К3', ret: 'free' });
        ac({ model: 'midea-mtiu12', flow: 600, p: K.P(8500, 3000), name: 'К4', rin: 'bot', fresh: '1', svc: '1' });
        K.changed();
        K.setView('3d');
      });
      await idle();
      await cam(4800, 2700, 2400, 8200, 0.35, 0.6);
      await shot('scene-top');
      await cam(4800, 2700, 2400, 8200, 0.35, -0.6);
      await shot('scene-below');
      await cam(1500, 2700, 2400, 2500, 1.0, 0.45);
      await shot('midea18-ducts');
      await cam(1960, 2550, 2400, 900, 1.45, 0.25);
      await shot('midea18-pipes');
      await cam(1500, 2700, 2400, 2300, 0.9, -0.6);
      await shot('midea18-below');
      await cam(4300, 2700, 2400, 2700, 2.5, 0.35);
      await shot('aux48-intake');
      await cam(4300, 2700, 2400, 2700, 0.7, -0.6);
      await shot('aux48-below');
      await cam(6700, 2800, 2400, 1700, 0.5, 0.35);
      await shot('haier35-front');
      await cam(6700, 2800, 2400, 1700, 2.7, 0.15);
      await shot('haier35-intake');
      await cam(8500, 2800, 2400, 1700, 2.4, -0.6);
      await shot('midea12-bottom-intake');
      await cam(8500, 2800, 2400, 1500, -1.2, 0.3);
      await shot('midea12-fresh');
      await plan('plan');
      // --- the project of v59.259: the ducts stay at the spigots
      const old = JSON.parse(fs.readFileSync(FIX, 'utf8'));
      const gap = await pg.evaluate(o => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        K.ensureLayer('Кондиционирование');
        K.S.vent = o.vent;
        K.S.ceil = o.ceil;
        for (const e of o.ents) K.S.ents.push(e);
        K.changed();
        const ac = K.S.ents.find(e => e.type === 'ac');
        K.setView('3d');
        return K.vent.acSpigots(ac).map(q => ({
          n: q.role,
          w: q.w,
          hh: q.hh,
          d: Math.min(...K.S.ents.filter(e => e.type === 'duct').map(e => Math.hypot(e.pts[0].x - q.p[0], e.pts[0].y - q.p[1], e.z - q.p[2])))
        }));
      }, old);
      ok(gap.length === 2 && gap.every(g => g.d < 0.5), 'the ducts of the old project are at the unit: ' + JSON.stringify(gap));
      ok(gap.find(g => g.n === 'sup').w === 700 && gap.find(g => g.n === 'sup').hh === 150, 'with the old section');
      await idle();
      await cam(3000, 2700, 2450, 3600, 0.7, 0.55);
      await shot('old-after');
      ok(!errs.length, 'page errors: ' + errs.join(' | '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
