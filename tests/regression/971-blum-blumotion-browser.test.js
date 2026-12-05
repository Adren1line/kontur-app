// @timeout 600
// Blum CLIP top BLUMOTION in 3D (real browser): before = the default hinge (71M, the program's choice), after = the BLUMOTION set (73B3580 / 71B9690 / 71B3780
// forced by hwHingeUse: the set is incomplete for 110°, so the program does not choose it itself). The wardrobe with the door closed and open at 0 / 90°:
// oblique, from above (section), from inside, close up. Pictures: tests/out/bm1-<before|after>-a<angle>-<obl|top|in|close>.png. The inset hinge does not
// occur in the layouts of the casework (the door overlay is never negative), it is checked in the Node test 970.
// Blum hinge kinematics in 3D (real browser, playwright): the wardrobe with the door closed and opened at 45 / 90 / 95 degrees: the arm stays on the
// panel, the cup goes with the door, the links bend between them (the whole hinge does not swing away with the door), the pocket of the cup in
// the door. Pictures: tests/out/ua1-a<angle>-<obl|top|in|ins|close|dface|pocket>.png (top: a section, the camera looks down from the cut).
const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const DIST = require('path').join(__dirname, '..', '..', 'dist'), PRE = 'bm1';
const ANG = '0,90'.split(',').map(Number);
const OUT = require('path').join(__dirname, '..', '..', 'tests', 'out');
fs.mkdirSync(OUT, { recursive: true });
const maxY = [];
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
  const pg = await (await b.newContext({ viewport: { width: 1100, height: 900 } })).newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
    const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
    if (m && fs.existsSync(THREE_DIR + '/' + m[1])) return r.fulfill({ body: fs.readFileSync(THREE_DIR + '/' + m[1]), contentType: 'application/javascript' });
    return r.abort();
  });
  await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
  await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
  await pg.evaluate(() => {
    const K = window.__kontur;
    K.sample('villa'); K.S.ents.length = 0;
    const e = K.cwCreate([{ a: K.P(0, 300), b: K.P(1500, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
    Object.assign(e.cfg, { H: 1400, sec: 0, drawer: 'tandembox' });
    window.__w = e; K.changed(); K.setView('3d');
  });
  const idle = () => pg.waitForFunction(() => { const K = window.__kontur; return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy()); }, null, { timeout: 60000 });
  await idle();
  await pg.waitForTimeout(3000); await idle();
  const isolate = () => pg.evaluate(() => {
    const K = window.__kontur, V3 = K.V3, keep = new Set();
    V3.objs.get(window.__w.id).obj.traverse(m => keep.add(m));
    let up = V3.objs.get(window.__w.id).obj.parent; while (up) { keep.add(up); up = up.parent; }
    V3.scene.traverse(m => { if ((m.isMesh || m.isLine || m.isPoints || m.isSprite) && !keep.has(m)) m.visible = false; });
  });
  // world position of hinges: bounding boxes of the meshes of the hinge parts
  const info = () => pg.evaluate(() => {
    const K = window.__kontur, o = K.V3.objs.get(window.__w.id), V = [];
    o.obj.updateMatrixWorld(true);
    o.obj.traverse(m => { const p = m.userData && m.userData.part; if (p && /(71M2580|73B3580) петля$/.test(p) && m.geometry) { const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) V.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld)); } });
    const bx = new THREE.Box3().setFromObject(o.obj);
    if (!V.length) return { n: 0, c: [750, 800, 740], box: [bx.min.toArray(), bx.max.toArray()] };
    const x0 = Math.min(...V.map(v => v.x)), z0 = Math.min(...V.map(v => v.z));
    const S = V.filter(v => v.x < x0 + 90 && v.z < z0 + 60);
    const c = new THREE.Vector3(); S.forEach(v => c.add(v)); c.multiplyScalar(1 / S.length);
    return { n: V.length, c: c.toArray(), box: [bx.min.toArray(), bx.max.toArray()] };
  });
  console.log('hook', await pg.evaluate(() => typeof window.__kontur.hwHingeUse));
  console.log('info', JSON.stringify(await info()));
  const names = await pg.evaluate(() => { const s = new Set(); window.__kontur.V3.objs.get(window.__w.id).obj.traverse(m => m.userData && m.userData.part && s.add(m.userData.part)); return [...s]; });
  console.log(names.join(' | '));
  const cam = (t, dist, az, el) => pg.evaluate(({ t, dist, az, el }) => {
    const K = window.__kontur, V3 = K.V3, T = new THREE.Vector3(...t);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
    V3.ctl.target.copy(T); V3.cam.position.copy(T).addScaledVector(dir, dist); V3.cam.lookAt(T); V3.ctl.update(); V3.ctl.dispatchEvent({ type: 'change' }); K.req3 && K.req3();
  }, { t, dist, az, el });
  const shot = async name => { await pg.waitForTimeout(600); await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', '')); await pg.screenshot({ path: path.join(OUT, PRE + '-' + name + '.png'), clip: { x: 60, y: 100, width: 980, height: 540 } }); };
  const hide = v => pg.evaluate(v => { window.__kontur.V3.objs.get(window.__w.id).obj.traverse(m => { const p = m.userData && m.userData.part; if (p && /^(Крыша|Полка|Перегородка|Ящики|Фронт внутр|Штанги|Blum TANDEMBOX)/.test(p)) m.visible = !v; }); window.__kontur.req3 && window.__kontur.req3(); }, v);
  const set = (deg, open) => pg.evaluate(({ deg, open }) => { const c = window.__w.cfg; c.showOpen = open; if (open) c.openAng = deg; window.__kontur.changed(); }, { deg, open });
  for (const variant of ['before', 'after']) {
  await pg.evaluate(v => window.__kontur.hwHingeUse(v === 'after' ? ['73B3580', '71B9690', '71B3780'] : null), variant); await pg.evaluate(v => { window.__w.cfg.H += v === 'after' ? 1 : 0; window.__kontur.changed(); }, variant); await idle(); await pg.waitForTimeout(2500); await idle();
  for (const deg of ANG) {
    await set(deg, deg > 0); await idle(); await pg.waitForTimeout(1200); await idle(); await isolate();
    const tags = await pg.evaluate(() => { const s = new Set(); window.__kontur.V3.objs.get(window.__w.id).obj.traverse(m => m.userData && m.userData.part && / петля$/.test(m.userData.part) && s.add(m.userData.part)); return [...s]; });
      console.log(variant, tags.join(' | ')); if (variant === 'after' && (!tags.some(t => /73B3580/.test(t)) || !tags.some(t => /71B9690/.test(t)))) throw new Error('after: no BLUMOTION hinge in the scene: ' + tags);
    const I = await info(); const c = I.c;
    console.log('ang', deg, JSON.stringify(I)); if (!(I.n > 0)) throw new Error('no hinge geometry'); if (variant === 'before') maxY.push(I.box[1][1]);
    // the first hinge is the left one: look for the leftmost hinge — use the centre of all (middle of the front); fall back to the centre
    await cam(c, 600, -0.9, 0.5); await shot(variant + '-a' + deg + '-obl');
    await hide(true);
    const c2 = [c[0] + 10, c[1] + 55, c[2]];
    await cam(c2, 420, 0.0, 1.5707); await pg.evaluate(() => { const V3 = window.__kontur.V3; V3.cam.near = 395; V3.cam.updateProjectionMatrix(); window.__kontur.req3(); }); await shot(variant + '-a' + deg + '-top'); await pg.evaluate(() => { const V3 = window.__kontur.V3; V3.cam.near = 1; V3.cam.updateProjectionMatrix(); });
    await cam(c, 380, 0.9, 0.3); await shot(variant + '-a' + deg + '-in');
    await cam([c[0] + 5, c[1] + 25, c[2]], 150, Math.PI - 0.9, 0.35); await shot(variant + '-a' + deg + '-close');
    await hide(false);
  }
  }
  await pg.evaluate(() => window.__kontur.hwHingeUse(null));
  if (errs.length) throw new Error('page errors: ' + errs.join('; '));
  if (!(maxY[1] > maxY[0] + 100)) throw new Error('the door does not open: ' + maxY);
  console.log('ALL OK');
  await b.close(); srv.close();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
