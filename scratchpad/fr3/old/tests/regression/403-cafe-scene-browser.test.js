// v59.110: a café scene (tests/fixtures/cafe-scene.json: a hall 12 × 9 m, walls, a floor and 75 items — all the models of the
// café set) is built through the catalogue instances and shown on the plan and in 3D: every model is on the stage, the plan
// draws the outlines, the 3D builds every instance (no page errors), and the pictures are not empty. Pictures: tests/out/
// cafe-plan.png, cafe-3d-<view>.png (overview, top, bar, lounge, communal table, corner, terrace, groups close up).
(async () => {
  try {
    const fs = require('fs'), path = require('path'), http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const ROOT = path.join(__dirname, '..', '..'), DIST = path.join(ROOT, 'dist'), OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const sc = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'cafe-scene.json'), 'utf8'));
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const pg = await (await b.newContext({ viewport: { width: 1500, height: 900 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      await pg.waitForTimeout(500);
      const info = await pg.evaluate(sc => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        const [W, H] = sc.room;
        const wall = (ref, a, b) => ({ op: 'wall', ref, a, b, th: 250, kind: 'ext', src: 'text' });
        K.agent.agApply(
          [wall('a', [0, 0], [W, 0]), wall('b', [W, 0], [W, H]), wall('c', [W, H], [0, H]), wall('d', [0, H], [0, 0]),
            { op: 'room', pts: [[125, 125], [W - 125, 125], [W - 125, H - 125], [125, H - 125]], pre: 'wood' }],
          { runId: 't' }
        );
        if (!K.S.layers.some(l => l.name === 'Кафе')) K.S.layers.push({ name: 'Кафе', color: '#e0a458', on: true, lock: false });
        for (const [id, x, y, r] of sc.items) K.addEnt({ type: 'inst', asset: 'b_cf_' + id, p: { x, y }, rot: (r * Math.PI) / 180, z: 0, layer: 'Кафе' });
        K.changed();
        const used = new Set(K.S.ents.filter(e => e.type === 'inst').map(e => e.asset));
        const all = [...K.ASSETS.values()].filter(a => a.cat === 'Кафе').map(a => a.id);
        return { n: K.S.ents.filter(e => e.type === 'inst').length, missing: all.filter(i => !used.has(i)), all: all.length };
      }, sc);
      ok(info.n === sc.items.length && info.n >= 70, 'items ' + info.n);
      ok(info.missing.length === 0 && info.all >= 40, 'all models are on the stage: missing ' + info.missing);
      // the plan with the outlines
      await pg.evaluate(() => { const K = window.__kontur; K.zoomExtents(); K.render(); });
      await pg.waitForTimeout(700);
      await pg.locator('#cv').screenshot({ path: path.join(OUT, 'cafe-plan.png') });
      // 3D
      await pg.click('[data-v="3d"]');
      await pg.waitForFunction(() => { const K = window.__kontur; return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy()); }, null, { timeout: 200000 });
      ok((await pg.evaluate(() => window.__kontur.V3.objs.size)) >= info.n, '3D objects');
      await pg.addStyleTag({ content: '#dock{visibility:hidden!important}' });
      const views = {
        iso: [6000, 4300, 0, 17000, -30, 50],
        top: [6000, 4500, 0, 17500, 0, 89],
        bar: [8800, 7800, 500, 6500, -15, 30],
        lounge: [4600, 1800, 300, 6500, 150, 32],
        communal: [6000, 4300, 450, 5200, -35, 28],
        corner: [1700, 6700, 450, 5200, 55, 28],
        terrace: [10900, 2700, 700, 5600, -40, 26],
        'tables-round': [9000, 5500, 450, 4200, -20, 30],
        'barstools': [10200, 7650, 600, 2800, -12, 20],
        'armchairs': [3900, 2200, 350, 4200, 150, 28],
        coffee: [7300, 2100, 200, 3600, 155, 35],
        window: [9800, 700, 600, 3400, 160, 24]
      };
      for (const [name, v] of Object.entries(views)) {
        await pg.evaluate(([tx, ty, tz, d, az, el]) => {
          const V3 = window.__kontur.V3;
          const A = (az * Math.PI) / 180, E = (el * Math.PI) / 180;
          const c = new THREE.Vector3(tx, ty, tz);
          const dir = new THREE.Vector3(Math.sin(A) * Math.cos(E), -Math.cos(A) * Math.cos(E), Math.sin(E));
          V3.ctl.target.copy(c);
          V3.cam.position.copy(c).addScaledVector(dir, d);
          V3.cam.lookAt(c);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
        }, v);
        await pg.waitForTimeout(1600);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        const f = path.join(OUT, `cafe-3d-${name}.png`);
        await pg.locator('[data-visual3d]').screenshot({ path: f });
        ok(fs.statSync(f).size > 100000, name + ': picture is not empty');
      }
      ok(!errs.length, 'page errors: ' + errs.join(' | '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
