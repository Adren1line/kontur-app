// @timeout 400
// Hinges off the shelves in 3D (real browser, playwright): the wardrobe whose second-from-top hinge of the left door stood on the fixed shelf (before: hwHingeAvoid(false),
// after: the hinge moved up off the shelf). Pictures from inside the carcass (the doors are hidden): tests/out/hs-<before|after>-<in|close|front>.png.
// The heights of the plates of the left panel are read from the scene: before — a plate at the height of the shelf, after — 10 mm of free space above it.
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
    const e = K.cwCreate([{ a: K.P(500, 300), b: K.P(2100, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
    window.__w = e; K.changed(); K.setView('3d');
  });
  const idle = () => pg.waitForFunction(() => { const K = window.__kontur; return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy()); }, null, { timeout: 60000 });
  await idle(); await pg.waitForTimeout(3500); await idle();
  const cam = (t, dist, az, el) => pg.evaluate(({ t, dist, az, el }) => {
    const K = window.__kontur, V3 = K.V3, T = new THREE.Vector3(...t);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
    V3.ctl.target.copy(T); V3.cam.position.copy(T).addScaledVector(dir, dist); V3.cam.lookAt(T); V3.ctl.update(); V3.ctl.dispatchEvent({ type: 'change' }); K.req3 && K.req3();
  }, { t, dist, az, el });
  const shot = async name => { await pg.waitForTimeout(700); await pg.screenshot({ path: path.join(OUT, 'hs-' + name + '.png'), clip: { x: 60, y: 100, width: 980, height: 540 } }); };
  const res = {};
  for (const variant of ['before', 'after']) {
    await pg.evaluate(v => { const K = window.__kontur; K.hwHingeAvoid(v === 'after'); window.__w.cfg.H += 1; K.changed(); }, variant);
    await idle(); await pg.waitForTimeout(2500); await idle();
    const hide = () => pg.evaluate(() => {
      const K = window.__kontur, keep = new Set();
      K.V3.objs.get(window.__w.id).obj.traverse(m => keep.add(m));
      let up = K.V3.objs.get(window.__w.id).obj.parent; while (up) { keep.add(up); up = up.parent; }
      K.V3.scene.traverse(m => { if ((m.isMesh || m.isLine || m.isPoints || m.isSprite) && !keep.has(m)) m.visible = false; });
      K.V3.objs.get(window.__w.id).obj.traverse(m => { const p = m.userData && m.userData.part; if (p && /^(Фасады|Ручки|Крыша|Задняя|Проставка|Фронт|Дно ящика|Ящики|Blum TANDEMBOX)/.test(p)) m.visible = false; });
    });
    await hide();
    const I = await pg.evaluate(() => {
      const o = window.__kontur.V3.objs.get(window.__w.id); o.obj.updateMatrixWorld(true);
      const P = [], S = [];
      o.obj.traverse(m => {
        const p = m.userData && m.userData.part; if (!p || !m.geometry) return;
        const a = m.geometry.attributes.position, L = /ответная планка$/.test(p) ? P : /^Полка/.test(p) ? S : null; if (!L) return;
        for (let i = 0; i < a.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); L.push([v.x, v.z]); }
      });
      // clusters in z (gap > 3 mm) with their x range; for the plates also in x (gap > 4 mm: the other face of a panel)
      const clus = (L, gz, byX) => {
        const out = [];
        for (const [x, z] of L.slice().sort((p, q) => p[1] - q[1])) {
          const c = out.find(c => z - c.z1 <= gz && (!byX || (x >= c.x0 - 4 && x <= c.x1 + 4)));
          if (c) { c.z1 = Math.max(c.z1, z); c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); } else out.push({ z0: z, z1: z, x0: x, x1: x });
        }
        return out;
      };
      const pc = clus(P, 20, true), sc = clus(S, 3, false);
      const clash = pc.filter(q => sc.some(s => s.x0 <= q.x1 + 3 && s.x1 >= q.x0 - 3 && q.z1 + 9.5 > s.z0 && q.z0 - 9.5 < s.z1));
      const cz = clash.length ? (clash[0].z0 + clash[0].z1) / 2 : 1700; return { dbg: JSON.stringify({ pc: pc.map(q => [q.x0, q.x1, q.z0, q.z1].map(Math.round)), sc: sc.map(q => [q.x0, q.x1, q.z0, q.z1].map(Math.round)) }), cz, x0: Math.min(...P.map(q => q[0])), n: pc.length, clash: clash.length, zs: pc.map(q => Math.round((q.z0 + q.z1) / 2)).sort((a, b) => a - b), shelves: sc.length };
    });
    console.log(variant, JSON.stringify({ n: I.n, clash: I.clash, zs: I.zs }));
    res[variant] = I;
    await pg.waitForTimeout(1500); await idle(); await hide();
    if (variant === 'before') res.cz = I.cz;
    const tz = res.cz, T = [I.x0 + 10, 300 + 60, tz];
    { const a = [[I.x0 + 10, 340, tz], 1500, Math.PI - 0.6, 0.12]; await cam(...a); await pg.waitForTimeout(1200); await cam(...a); await hide(); await shot(variant + '-in'); }
    { const a = [[I.x0 + 10, 340, tz], 650, Math.PI - 0.8, 0.1]; await cam(...a); await pg.waitForTimeout(1200); await cam(...a); await hide(); await shot(variant + '-close'); }
    { const a = [[I.x0 + 400, 300 + 60, tz], 1500, Math.PI, 0.05]; await cam(...a); await pg.waitForTimeout(1200); await cam(...a); await hide(); await shot(variant + '-front'); }
  }
  // before: some plate meets a shelf; after: none, same number of plates, and something really moved
  if (!res.before.clash) throw new Error('before: no plate meets a shelf ' + JSON.stringify(res.before));
  if (res.after.clash) throw new Error('after: a plate is closer than 10 mm to a shelf ' + JSON.stringify(res.after));
  if (res.after.n !== res.before.n) throw new Error('the number of plates changed');
  if (res.after.zs.join() === res.before.zs.join()) throw new Error('nothing moved');
  if (errs.length) throw new Error('page errors: ' + errs.join('; '));
  console.log('ALL OK');
  await b.close(); srv.close();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
