// @timeout 400
// Clothes rod from the model in 3D (real browser, playwright): the wardrobe before (the files closetmaid-rod*.kmb are blocked: the old graphics — a tube and two
// boxes) and after (the model: a round tube with a flange on each side panel). Pictures: tests/out/cm-<before|after>-<obl|close>.png.
const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const DIST = path.join(__dirname, '..', '..', 'dist'), OUT = path.join(__dirname, '..', '..', 'tests', 'out');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
    r.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const errs = [];
  for (const variant of ['before', 'after']) {
    const pg = await (await b.newContext({ viewport: { width: 1100, height: 900 } })).newPage();
    pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(THREE_DIR + '/' + m[1])) return r.fulfill({ body: fs.readFileSync(THREE_DIR + '/' + m[1]), contentType: 'application/javascript' });
      return r.abort();
    });
    if (variant === 'before') await pg.route(/closetmaid-rod/, r => r.abort());
    await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa'); K.S.ents.length = 0;
      const e = K.cwCreate([{ a: K.P(0, 300), b: K.P(1500, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
      Object.assign(e.cfg, { H: 1400, sec: 0 });
      window.__w = e; K.changed(); K.setView('3d');
    });
    const idle = () => pg.waitForFunction(() => { const K = window.__kontur; return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy()); }, null, { timeout: 60000 });
    await idle(); await pg.waitForTimeout(3500); await idle();
    await pg.evaluate(() => {
      const K = window.__kontur, keep = new Set();
      K.V3.objs.get(window.__w.id).obj.traverse(m => keep.add(m));
      let up = K.V3.objs.get(window.__w.id).obj.parent; while (up) { keep.add(up); up = up.parent; }
      K.V3.scene.traverse(m => { if ((m.isMesh || m.isLine || m.isPoints || m.isSprite) && !keep.has(m)) m.visible = false; });
      // doors and fronts are hidden: the inside is seen
      K.V3.objs.get(window.__w.id).obj.traverse(m => { const p = m.userData && m.userData.part; if (p && /^(Фасады|Ручки|Крыша|Ящики|Полка|Проставка|Дно|Фронт)/.test(p)) m.visible = false; });
    });
    const R = await pg.evaluate(() => {
      const o = window.__kontur.V3.objs.get(window.__w.id); o.obj.updateMatrixWorld(true);
      const V = [];
      o.obj.traverse(m => { const p = m.userData && m.userData.part; if (p === 'Штанги' && m.geometry) { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) V.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld)); } });
      if (!V.length) return null;
      const x0 = Math.min(...V.map(v => v.x)), x1 = Math.max(...V.map(v => v.x));
      const L = V.filter(v => v.x < x0 + 40), c = new THREE.Vector3(); L.forEach(v => c.add(v)); c.multiplyScalar(1 / L.length);
      const wide = Math.max(...V.map(v => v.y)) - Math.min(...V.map(v => v.y));
      return { n: V.length, x0, x1, left: c.toArray(), acrossY: wide };
    });
    console.log(variant, JSON.stringify(R));
    if (!R) throw new Error('no rod in the scene');
    // after: the flange is 50.8 across (round); before: the old boxes are 30 mm
    if (variant === 'after' && !(R.n > 300)) throw new Error('the model rod has too few vertices: ' + R.n);
    const cam = (t, dist, az, el) => pg.evaluate(({ t, dist, az, el }) => {
      const K = window.__kontur, V3 = K.V3, T = new THREE.Vector3(...t);
      const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
      V3.ctl.target.copy(T); V3.cam.position.copy(T).addScaledVector(dir, dist); V3.cam.lookAt(T); V3.ctl.update(); V3.ctl.dispatchEvent({ type: 'change' }); K.req3 && K.req3();
    }, { t, dist, az, el });
    const shot = async name => { await pg.waitForTimeout(700); await pg.screenshot({ path: path.join(OUT, 'cm-' + variant + '-' + name + '.png'), clip: { x: 60, y: 100, width: 980, height: 540 } }); };
    const mid = [(R.x0 + R.x1) / 2, R.left[1], R.left[2]];
    await cam(mid, 1700, Math.PI - 0.5, 0.15); await shot("obl");
    await cam([R.left[0] + 30, R.left[1], R.left[2]], 260, Math.PI - 0.9, 0.12); await shot("close");
    await pg.context().close();
  }
  if (errs.length) throw new Error('page errors: ' + errs.join('; '));
  console.log('ALL OK');
  await b.close(); srv.close();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
