// @timeout 420
// TASK-fx1: снимки в браузере — ниша у монолитной стены, облицовка С625 (каркас ПС 50 без крепления к стене, зазор 160 мм до бетона), за ней труба
// К1 Ø110 (на объекте ось в 135 мм от бетона — заходит в каркас на 30 мм) и усиление 60×40×2. План, вид вдоль стены и общий вид каркаса
// (K.gklFrame3D, листы скрыты), план; тексты проверок — в JSON. tests/out/fx1-<метка>-*.png; метка и папка сборки — из FX1_TAG / KONTUR_DIST (по умолчанию
// after и dist): так же снимается сборка до правки.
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
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const TAG = process.env.FX1_TAG || 'after';
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    ok(fs.existsSync(path.join(DIST, 'models')), 'dist/models is not built');
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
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
    const port = srv.address().port;
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const pg = await (await b.newContext({ viewport: { width: 1100, height: 820 } })).newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
        return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    const info = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      const S = K.S;
      S.ents.length = 0;
      const GAP = 160,
        T = GAP + 50 + 12.5,
        DEP = T + 620;
      for (const t of [
        { id: 'wt_fx1rc', kind: 'layers', layers: [{ m: 'Железобетон', th: 220 }], name: 'ЖБ 220', auto: false },
        { id: 'wt_fx1c625', kind: 'knauf', sys: 'С625', prof: 50, step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, gap: GAP, auto: true }
      ])
        if (!S.wtypes.some(x => x.id === t.id)) S.wtypes.push(t);
      const W = (a, b, th, wt) => K.addEnt({ type: 'wall', a: K.P(a[0], a[1]), b: K.P(b[0], b[1]), th, h: 2700, z: 0, wt, layer: 'Стены' });
      const rc = [W([-220, -110], [2620, -110], 220, 'wt_fx1rc'), W([-110, -220], [-110, DEP], 220, 'wt_fx1rc'), W([2510, -220], [2510, DEP], 220, 'wt_fx1rc')].map(w => w.id);
      const z = W([0, T / 2], [2400, T / 2], T, 'wt_fx1c625');
      const pipe = K.addEnt({ type: 'pipe', sys: 'k', mat: 'ПП серый (внутренняя)', d: 110, sser: 'polokal', pts: [K.P(2350, 135), K.P(60, 135)], z: 1000, slope: 0, ins: 0, layer: 'Сантехника' });
      const rf = K.addEnt({ type: 'reinf', host: z.id, kind: 'tube', layer: K.ensureLayer('Усиления'), side: 1, size: '60x40x2', orient: 'v', t: 1010, z0: 0, z1: 2700, fix: 'slab' });
      K.changed();
      window.__fx1 = { z: z.id, pipe: pipe.id, rf: rf.id, rc };
      const pick = () => K.validate().filter(v => [z.id, pipe.id, rf.id].includes(v.id)).map(v => [v.lvl, v.msg]);
      const at135 = pick();
      pipe.pts.forEach(p => (p.y = 60));
      K.changed();
      const at60 = pick();
      pipe.pts.forEach(p => (p.y = 135));
      K.changed();
      K.setView('plan');
      K.view.x = 1000;
      K.view.y = 150;
      K.view.k = 0.85;
      K.view.a = 0;
      K.changed();
      K.render();
      return { at135, at60 };
    });
    // the plan: the concrete, the gap, the layers of the lining, the pipe and the tube
    await pg.waitForTimeout(1200);
    await pg.locator('#cv').screenshot({ path: path.join(OUT, `fx1-${TAG}-plan.png`) });
    await pg.evaluate(() => window.__kontur.setView('3d'));
    fs.writeFileSync(path.join(OUT, `fx1-${TAG}-checks.json`), JSON.stringify(info, null, 1));
    console.log(JSON.stringify(info));
    await pg.waitForFunction(() => { const K = window.__kontur; return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy()); }, null, { timeout: 300000 });
    await pg.waitForTimeout(2500);
    // the frame of the lining as parts (studs, tracks), the boards hidden; the lining wall object hidden
    const parts = await pg.evaluate(process_env_debug => {
      const K = window.__kontur,
        V = K.V3,
        I = window.__fx1;
      V.scene.background = new THREE.Color('#FAF9F6');
      if (V.grid) V.grid.visible = false;
      const fr = K.gklFrame3D(K.byId(I.z));
      fr.name = 'FX1FR';
      V.scene.add(fr);
      V.objs.get(I.z).obj.visible = false;
      const p = {};
      fr.traverse(m => {
        if (m.isMesh) {
          const k = m.userData.part || '-';
          p[k] = (p[k] || 0) + 1;
          if (/Лист|Лента/.test(k)) m.visible = false;
        }
      });
      // only the concrete walls, the frame, the pipe and the tube: the boards, the finishes, the joints of the lining and the rest are hidden
      const keep = new Set([fr, ...[...I.rc, I.pipe, I.rf].map(id => V.objs.get(id) && V.objs.get(id).obj).filter(Boolean)]);
      const hid = [];
      V.scene.traverse(m => {
        if (!(m.isMesh || m.isLine || m.isLineSegments) || !m.visible) return;
        let k = false;
        for (let q = m; q; q = q.parent) if (keep.has(q)) k = true;
        if (k && !/Лист|Лента|Серпянка|Головки шурупов/.test(m.userData.part || '')) return;
        m.visible = false;
        hid.push(m.userData.part || m.name || '?');
      });
      p.hidden = [...new Set(hid)];
      if (process_env_debug) {
        p.objs = [];
        V.scene.children.forEach(o => {
          if (!o.visible) return;
          const bb = new THREE.Box3().setFromObject(o);
          if (bb.isEmpty()) return;
          const parts = new Set();
          o.traverse(m => m.isMesh && m.visible && parts.add(m.userData.part || m.name || '?'));
          p.objs.push([o.name || o.type, [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(Math.round), [...parts].slice(0, 6)]);
        });
      }
      const rb = new THREE.Box3().setFromObject(V.objs.get(I.rf).obj);
      return { p, rf: [rb.min.y, rb.max.y].map(v => Math.round(v * 10) / 10) };
    }, !!process.env.FX1_DEBUG);
    console.log(JSON.stringify(parts));
    fs.writeFileSync(path.join(OUT, `fx1-${TAG}-reinf-y.json`), JSON.stringify(parts.rf));
    const cam = c =>
      pg.evaluate(c => {
        const V = window.__kontur.V3;
        const t = new THREE.Vector3(c.x, c.y, c.z);
        const dir = new THREE.Vector3(Math.sin(c.az) * Math.cos(c.el), -Math.cos(c.az) * Math.cos(c.el), Math.sin(c.el));
        V.ctl.target.copy(t);
        V.cam.position.copy(t).addScaledVector(dir, c.d);
        V.cam.up.set(0, 0, 1);
        V.cam.lookAt(t);
        V.ctl.update();
      }, c);
    const grab = async name => {
      await pg.waitForTimeout(600);
      const d = await pg.evaluate(() => {
        const V = window.__kontur.V3;
        V.r.render(V.scene, V.cam);
        return V.r.domElement.toDataURL('image/png');
      });
      fs.writeFileSync(path.join(OUT, `fx1-${TAG}-${name}.png`), Buffer.from(d.split(',')[1], 'base64'));
    };
    // a close look along the wall at the pipe, the studs and the tube
    await cam({ x: 600, y: 150, z: 1000, az: Math.PI - 0.6, el: 0.55, d: 1700 });
    await grab('close');
    await cam({ x: 1200, y: 150, z: 1200, az: Math.PI + 0.35, el: 0.35, d: 4200 });
    await grab('general');
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    await b.close();
    srv.close();
    console.log('ALL OK');
    process.exit(0);
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(0);
  }
})();
