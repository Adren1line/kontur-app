// @timeout 500
// fm2 in a real browser (playwright). (1) The recessed magnetic track in a GKL ceiling in section: the niche from the model (body 26.3 × 46.9, flanges 72.3; the cut in the GKL,
// framing profiles beside the flanges) against the former numbers of the program (30 × 60, frame 42; set into meta.dim of the record for the «before» picture). (2) The hinge with
// its plate beside a shelf (the plate is the same 173H7100 for all hinge types; the gap 10 mm stays the owner's rule).
// Pictures: tests/out/fm2-track-<before|after>-<wide|section>.png, tests/out/fm2-hinge-<before|after>-<in|close|front>.png.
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
  const idle = () => pg.waitForFunction(() => { const K = window.__kontur; return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy()); }, null, { timeout: 60000 });
  const cam = (t, dist, az, el) => pg.evaluate(({ t, dist, az, el }) => {
    const K = window.__kontur, V3 = K.V3, T = new THREE.Vector3(...t);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
    V3.ctl.target.copy(T); V3.cam.position.copy(T).addScaledVector(dir, dist); V3.cam.lookAt(T); V3.ctl.update(); V3.ctl.dispatchEvent({ type: 'change' }); K.req3 && K.req3();
  }, { t, dist, az, el });
  // ---------- 1. the track in the ceiling
  await pg.evaluate(() => {
    const K = window.__kontur;
    K.sample('villa'); K.S.ents.length = 0;
    const room = [K.P(0, 0), K.P(4000, 0), K.P(4000, 3000), K.P(0, 3000)];
    window.__c = K.addEnt({ type: 'ceil', kind: 'gkl', pts: room, z: 2700, gap: 120, sys: 'П112', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' });
    window.__t = K.addEnt({ type: 'track', kind: 'mag48', mount: 'recessed', col: 'black', z: 2700, drop: 400, stocks: [3000, 2000], pts: [K.P(500, 1500), K.P(3500, 1500)], layer: 'Освещение' });
    K.changed(); K.setView('3d');
  });
  await idle();
  await pg.evaluate(() => window.__kontur.libModelInfo('track-gs-inmag-25') && null);
  // wait for the model of the track
  await pg.waitForTimeout(2500);
  const sizes = {};
  const show = tag => pg.evaluate(tag => {
    const K = window.__kontur, rec = K.libModelInfo('track-gs-inmag-25');
    if (!window.__dim) window.__dim = rec.meta.dim;
    rec.meta.dim = tag === 'before' ? { w: 30, h: 60, fl: 42, flOff: 12.5 } : window.__dim;
    for (const o of K.V3.objs.values()) o.obj.visible = false;
    if (window.__g) K.V3.scene.remove(window.__g);
    const g = new THREE.Group();
    g.add(K.XT.track.build3(window.__t));
    g.add(K.XT.ceil.parts3(window.__c));
    g.traverse(m => { const p = m.userData && m.userData.part; if (p && m.isMesh && !/^(Шинопровод|Вырез|Обрамление|Ввод)/.test(p)) m.visible = false; });
    K.V3.scene.add(g); window.__g = g;
    // widths of the things in the section plane x = 2000 (read from the meshes by their names)
    const r = {};
    g.traverse(m => {
      const p = m.userData && m.userData.part; if (!m.geometry || !m.geometry.attributes.position) return;
      const tag2 = p || m.name || ''; const a = m.geometry.attributes.position;
      let lo = 1e9, hi = -1e9;
      for (let i = 0; i < a.count; i++) { { lo = Math.min(lo, a.getY(i)); hi = Math.max(hi, a.getY(i)); } }
      if (hi > lo) r[tag2] = [Math.round(lo * 10) / 10, Math.round(hi * 10) / 10];
    });
    K.req3 && K.req3();
    return r;
  }, tag);
  const hideOthers = () => pg.evaluate(() => {
    const V3 = window.__kontur.V3;
    for (const o of V3.objs.values()) o.obj.visible = false;
    V3.scene.traverse(m => {
      if (!(m.isMesh || m.isLine || m.isLineSegments || m.isPoints)) return;
      for (let q = m; q; q = q.parent) if (q === window.__g) return;
      m.visible = false;
    });
  });
  const shot = async (name, clip) => { await pg.waitForTimeout(700); await pg.screenshot({ path: path.join(OUT, 'fm2-' + name + '.png'), clip: clip || { x: 60, y: 100, width: 980, height: 540 } }); };
  const A = Math.PI;
  for (const tag of ['before', 'after']) {
    sizes[tag] = await show(tag);
    await hideOthers();
    const w = [[700, 1500, 2725], 900, -A / 2 + 0.9, -0.8];
    await cam(...w); await pg.waitForTimeout(800); await cam(...w); await hideOthers(); await shot('track-' + tag + '-wide');
    // section: looking along the track from its end at the height of the ceiling
    const s = [[500, 1500, 2725], 420, -A / 2 + 0.55, -0.35];
    await cam(...s); await pg.waitForTimeout(800); await cam(...s); await hideOthers(); await shot('track-' + tag + '-section');
  }
  console.log('sizes', JSON.stringify(sizes));
  const cutOf = t => Object.entries(sizes[t]).find(([k]) => /Вырез в ГКЛ/.test(k));
  const frameOf = t => Object.entries(sizes[t]).find(([k]) => /Обрамление ниши/.test(k));
  if (!cutOf('after') || !frameOf('after')) throw new Error('niche parts are not in the picture: ' + JSON.stringify(Object.keys(sizes.after)));
  const wcut = t => cutOf(t)[1][1] - cutOf(t)[1][0];
  if (Math.abs(wcut('after') - 28.3) > 0.2 || Math.abs(wcut('before') - 32) > 0.2) throw new Error('cut widths ' + wcut('before') + ' / ' + wcut('after'));
  await pg.evaluate(() => { window.__kontur.libModelInfo('track-gs-inmag-25').meta.dim = window.__dim; if (window.__g) window.__kontur.V3.scene.remove(window.__g); window.__g = null; });
  // ---------- 2. the hinge with the plate beside a shelf
  await pg.evaluate(() => {
    const K = window.__kontur;
    K.sample('villa'); K.S.ents.length = 0;
    const e = K.cwCreate([{ a: K.P(500, 300), b: K.P(2100, 300) }], 'wardrobe', e => ((e.id = K.S.nextId++), K.S.ents.push(e), e));
    window.__w = e; K.changed(); K.setView('3d');
  });
  await idle(); await pg.waitForTimeout(3500); await idle();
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
  if (!res.before.clash) throw new Error('before: no plate meets a shelf ' + JSON.stringify(res.before));
  if (res.after.clash) throw new Error('after: a plate is closer than 10 mm to a shelf ' + JSON.stringify(res.after));
  if (errs.length) throw new Error('page errors: ' + errs.join('; '));
  console.log('ALL OK');
  await b.close(); srv.close();
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
