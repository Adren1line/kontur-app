// @timeout 900
// Blum TIP-ON / BLUMOTION / TIP-ON BLUMOTION / SERVO-DRIVE in 3D (real browser): four scenes of the casework with the fronts and the box models hidden,
// the camera on the part. Checks: the parts are in the scene, the TIP-ON BLUMOTION sets and the SERVO-DRIVE parts lie inside the carcass (not outside the
// back wall / the front), the profile of the drive does not rise above the drawers. Pictures: tests/out/fm3-<door-tipon|door-973|drawer-tipbm|drawer-servo>.png.
const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const DIST = path.join(__dirname, '..', '..', 'dist');
const OUT = path.join(__dirname, '..', '..', 'tests', 'out');
fs.mkdirSync(OUT, { recursive: true });
const SCENES = [
  { name: 'door-tipon', product: 'wallcab', w: 900, cfg: { handle: 'push', tip: 'adapter' }, parts: /956A1004|956A1201/, hide: 'Фасады|Крыша', dist: 1300, az: -0.4, el: 0.7 },
  { name: 'door-973', product: 'wallcab', w: 900, cfg: { dmp: 'a973' }, parts: /973A0600/, hide: 'Фасады|Крыша', dist: 1100, az: -0.3, el: 0.8 },
  { name: 'drawer-tipbm', product: 'tumba', w: 600, cfg: { drawer: 'tandembox', dopen: 'tipbm' }, parts: /T60L7/, hide: 'Фасады|TANDEMBOX|Крыша|Боковина|Перегородка', dist: 1300, az: -1.2, el: 0.45 },
  { name: 'drawer-servo', product: 'tumba', w: 600, cfg: { drawer: 'tandembox', dopen: 'servo' }, parts: /Z10NE04UG/, hide: 'Фасады|TANDEMBOX|Крыша|Боковина|Перегородка', dist: 1300, az: 0.4, el: 0.25 }
];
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
  const pg = await (await b.newContext({ viewport: { width: 900, height: 700 } })).newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
    const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
    if (m && fs.existsSync(THREE_DIR + '/' + m[1])) return r.fulfill({ body: fs.readFileSync(THREE_DIR + '/' + m[1]), contentType: 'application/javascript' });
    return r.abort();
  });
  await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
  await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
  const idle = () => pg.waitForFunction(() => { const K = window.__kontur; return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy()); }, null, { timeout: 60000 });
  let bad = null;
  for (const sc of SCENES) {
    await pg.evaluate(a => {
      const K = window.__kontur;
      K.sample('villa'); K.S.ents.length = 0;
      const e = K.cwCreate([{ a: K.P(0, 300), b: K.P(a.w, 300) }], a.product, e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
      Object.assign(e.cfg, a.cfg);
      window.__w = e; K.changed(); K.setView('3d');
    }, sc);
    await idle(); await pg.waitForTimeout(3000); await idle();
    await pg.evaluate(() => { const K = window.__kontur, V3 = K.V3, keep = new Set(); V3.objs.get(window.__w.id).obj.traverse(m => keep.add(m)); let up = V3.objs.get(window.__w.id).obj.parent; while (up) { keep.add(up); up = up.parent; } V3.scene.traverse(m => { if ((m.isMesh || m.isLine || m.isPoints || m.isSprite) && !keep.has(m)) m.visible = false; }); });
    const info = await pg.evaluate(({ parts, hide }) => {
      const o = window.__kontur.V3.objs.get(window.__w.id).obj, re = new RegExp(parts), hr = new RegExp(hide);
      o.updateMatrixWorld(true);
      const all = new THREE.Box3(), mine = new THREE.Box3(); let n = 0;
      o.traverse(m => { const p = m.userData && m.userData.part; if (!p || !m.isMesh) return; if (/Боковина|Задняя стенка|Дно|Крыша/.test(p)) all.expandByObject(m); if (re.test(p)) { mine.expandByObject(m); n++; } m.visible = !hr.test(p); });
      const c = (n ? mine : all).getCenter(new THREE.Vector3());
      return { n, all: [all.min.toArray(), all.max.toArray()], mine: n ? [mine.min.toArray(), mine.max.toArray()] : null, c: c.toArray() };
    }, sc);
    console.log(sc.name, JSON.stringify(info));
    if (!info.n) bad = bad || `${sc.name}: no parts ${sc.parts}`;
    else if (/drawer/.test(sc.name)) {
      const [a0, a1] = info.all, [m0, m1] = info.mine;
      if (m0[1] < a0[1] - 5 || m1[1] > a1[1] + 5 || m1[2] > a1[2] + 5 || m0[2] < a0[2] - 5) bad = bad || `${sc.name}: the parts lie outside the carcass ${JSON.stringify(info)}`;
    }
    await pg.evaluate(({ c, dist, az, el }) => { const K = window.__kontur, V3 = K.V3, T = new THREE.Vector3(...c); const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)); V3.ctl.target.copy(T); V3.cam.position.copy(T).addScaledVector(dir, dist); V3.cam.near = 1; V3.cam.updateProjectionMatrix(); V3.cam.lookAt(T); V3.ctl.update(); V3.ctl.dispatchEvent({ type: 'change' }); K.req3 && K.req3(); }, { c: info.c, dist: sc.dist, az: sc.az, el: sc.el });
    await pg.waitForTimeout(800);
    await pg.screenshot({ path: path.join(OUT, 'fm3-' + sc.name + '.png') });
  }
  await b.close(); srv.close();
  if (errs.length) { console.log('ERR page errors:', errs.join(' | ')); return; }
  if (bad) { console.log('ERR ' + bad); return; }
  console.log('ALL OK');
})().catch(e => console.log('ERR', e.message));
