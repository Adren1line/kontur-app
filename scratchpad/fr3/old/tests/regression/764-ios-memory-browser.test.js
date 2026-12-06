// iPhone 11 Pro (Safari, a tab is thrown out near 1–1.5 GB): the demo with ventilation (villa) in 3D must stay light.
// Emulation: 414×896, deviceScaleFactor 3, touch, iPhone user agent → <html data-form="phone"> → the light build
// (meshState.lite: no near-only micro details, TQK 1, ≤ 28 sides, coarse hose ribs, shared equal geometries), pixel ratio
// ≤ 1.5 (lower for a big scene), ONE live WebGL context; the auxiliary renderers (object window …) are released when hidden;
// a lost context shows a message and comes back. Measured on the demo after the fix: 53.6 MB of geometry, 1 context.
// The page is dist/kontur.html in a real browser (playwright). The picture goes to tests/out/ios1-3d-vent.png. @timeout 400
(async () => {
  const fs = require('fs'),
    path = require('path');
  const { chromium } = require('/opt/node-tools/node_modules/playwright');
  const ok = (c, m) => {
    if (!c) throw new Error(m);
  };
  const html = path.join(__dirname, '..', '..', 'dist', 'kontur.html');
  const OUT = path.join(__dirname, '..', 'out');
  fs.mkdirSync(OUT, { recursive: true });
  const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
  const UA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1';
  // thresholds: the measured value + a margin
  const MAX_CTX = 1,
    MAX_GEO_MB = 70,
    MAX_VERT_M = 3.2,
    MAX_TRI_K = 1100,
    MAX_PR = 1.5;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const ctx = await b.newContext({
      viewport: { width: 414, height: 896 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      userAgent: UA
    });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.addInitScript(() => {
      window.__ctxs = [];
      const g = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (t, a) {
        const c = g.call(this, t, a);
        if (c && /webgl/.test(t) && !window.__ctxs.some(x => x === c)) window.__ctxs.push(c);
        return c;
      };
    });
    await pg.route(/^https?:\/\//, r => {
      const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
        return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto('file://' + html);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    await pg.evaluate(() => {
      window.__kontur.sample('villa');
      window.__kontur.changed();
    });
    await pg.waitForTimeout(1200);
    await pg.evaluate(() => window.__kontur.setView('3d'));
    await pg.waitForFunction(
      () => {
        const K = window.__kontur;
        return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
      },
      null,
      { timeout: 400000 }
    );
    await pg.waitForTimeout(1500);
    const live = () => pg.evaluate(() => window.__ctxs.filter(c => !c.isContextLost()).length);
    const M = await pg.evaluate(() => {
      const K = window.__kontur,
        V3 = K.V3;
      const geos = new Set(),
        texs = new Set();
      V3.scene.traverse(o => {
        if (o.geometry) geos.add(o.geometry);
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of ms) for (const k in m) if (m[k] && m[k].isTexture) texs.add(m[k]);
      });
      let gb = 0,
        vtx = 0;
      for (const g of geos) {
        for (const k in g.attributes) gb += g.attributes[k].array.byteLength;
        if (g.index) gb += g.index.array.byteLength;
        if (g.attributes.position) vtx += g.attributes.position.count;
      }
      let tb = 0;
      for (const t of texs) if (t.image && t.image.width) tb += t.image.width * t.image.height * 4 * 1.33;
      return {
        form: document.documentElement.dataset.form,
        lite: K.meshState.lite,
        pr: V3.r.getPixelRatio(),
        geoMB: gb / 1048576,
        texMB: tb / 1048576,
        vtxM: vtx / 1e6,
        triK: V3.r.info.render.triangles / 1000,
        ducts: K.S.ents.filter(e => e.type === 'duct').length,
        pool: K.glStats()
      };
    });
    console.log('measured', JSON.stringify(M));
    ok(M.form === 'phone' && M.lite === true, 'the phone form / light build is not on: ' + JSON.stringify(M));
    ok(M.ducts > 0, 'the demo has no ventilation');
    ok((await live()) <= MAX_CTX, 'live WebGL contexts in 3D: ' + (await live()));
    ok(M.pool.live <= MAX_CTX, 'contexts in the pool: ' + JSON.stringify(M.pool));
    ok(M.pr <= MAX_PR, 'pixel ratio ' + M.pr);
    ok(M.geoMB <= MAX_GEO_MB, 'geometry ' + M.geoMB.toFixed(1) + ' MB > ' + MAX_GEO_MB);
    ok(M.texMB <= 4, 'textures ' + M.texMB + ' MB');
    ok(M.vtxM <= MAX_VERT_M, 'vertices ' + M.vtxM.toFixed(2) + ' M');
    ok(M.triK <= MAX_TRI_K, 'triangles ' + M.triK.toFixed(0) + ' k');

    // fit the model for the picture
    await pg.evaluate(() => {
      const V3 = window.__kontur.V3;
      const box = new THREE.Box3().setFromObject(V3.root);
      const c = box.getCenter(new THREE.Vector3()),
        D = Math.max(...box.getSize(new THREE.Vector3()).toArray()) || 10000;
      V3.ctl.target.copy(c);
      V3.cam.position.copy(c).addScaledVector(new THREE.Vector3(-0.55, -0.75, 0.6).normalize(), D * 1.3);
      V3.cam.lookAt(c);
      V3.ctl.update();
      V3.ctl.dispatchEvent({ type: 'change' });
    });
    await pg.waitForTimeout(1500);
    await pg.screenshot({ path: path.join(OUT, 'ios1-3d-vent.png') });

    // an auxiliary renderer (the object window) is a second context while shown, and goes back when it is hidden
    const od = await pg.evaluate(async () => {
      const K = window.__kontur;
      K.openObj(K.S.ents.find(e => e.type === 'duct'));
      await new Promise(r => setTimeout(r, 1000));
      const open = { live: window.__ctxs.filter(c => !c.isContextLost()).length, pool: K.glStats() };
      K.OD.win.el.hidden = true;
      K.glSweep(Date.now() + 60000);
      await new Promise(r => setTimeout(r, 300));
      return { open, after: { live: window.__ctxs.filter(c => !c.isContextLost()).length, pool: K.glStats(), inited: K.OD.inited } };
    });
    console.log('object window', JSON.stringify(od));
    ok(od.open.pool.kinds.object === 1, 'the object window has no renderer in the pool');
    ok(od.after.live <= MAX_CTX && od.after.pool.live <= MAX_CTX, 'the hidden window kept its context ' + JSON.stringify(od.after));
    ok(od.after.inited === false, 'the owner was not told about the release');
    // the window opens again after the release
    const od2 = await pg.evaluate(async () => {
      const K = window.__kontur;
      K.openObj(K.S.ents.find(e => e.type === 'duct'));
      await new Promise(r => setTimeout(r, 800));
      const r = { inited: K.OD.inited, live: K.glStats().live };
      K.OD.win.el.hidden = true;
      K.glSweep(Date.now() + 60000);
      return r;
    });
    ok(od2.inited && od2.live === 2, 'the window did not open again ' + JSON.stringify(od2));

    // the lost context: the message, then back
    const lost = await pg.evaluate(async () => {
      const K = window.__kontur,
        cv = K.V3.r.domElement,
        gl = K.V3.r.getContext(),
        ext = gl.getExtension('WEBGL_lose_context');
      if (!ext) return { noExt: true };
      ext.loseContext();
      await new Promise(r => setTimeout(r, 400));
      const a = { lost: K.V3.lost, msg: document.querySelector('#v3msg').textContent, cnt: K.glStats().lostCount };
      ext.restoreContext();
      await new Promise(r => setTimeout(r, 800));
      return { ...a, back: K.V3.lost, msg2: document.querySelector('#v3msg').textContent, isLost: gl.isContextLost() };
    });
    console.log('lost', JSON.stringify(lost));
    ok(!lost.noExt, 'no WEBGL_lose_context');
    ok(lost.lost === true && /видеопамять/.test(lost.msg) && lost.cnt >= 1, 'the loss is not handled ' + JSON.stringify(lost));
    ok(lost.back === false && lost.isLost === false && !/видеопамять/.test(lost.msg2), 'the context did not come back ' + JSON.stringify(lost));

    // a rebuild must not leak: the quality factor changes → everything is built again → the same count of geometries and MB
    const leak = await pg.evaluate(async () => {
      const K = window.__kontur,
        V3 = K.V3;
      const count = () => {
        const s = new Set();
        let b = 0;
        V3.scene.traverse(o => {
          if (o.geometry && !s.has(o.geometry)) {
            s.add(o.geometry);
            for (const k in o.geometry.attributes) b += o.geometry.attributes[k].array.byteLength;
          }
        });
        return { n: s.size, mb: b / 1048576, gl: V3.r.info.memory.geometries };
      };
      const a = count();
      for (let i = 0; i < 2; i++) {
        K.meshState.TQK = i ? 1 : 1.6;
        K.sync3D(true);
        K.meshState.TQK = 1;
        K.sync3D(true);
      }
      V3.r.render(V3.scene, V3.cam);
      return { a, b: count(), dd: K.dedupStats && K.dedupStats() };
    });
    console.log('rebuild', JSON.stringify(leak));
    ok(leak.b.mb <= leak.a.mb * 1.03 + 0.5, 'geometry grew on rebuild ' + JSON.stringify(leak));
    ok(leak.b.gl <= leak.a.gl * 1.05 + 20, 'GPU geometries grew on rebuild ' + JSON.stringify(leak));
    ok(!errs.length, 'page errors: ' + errs.slice(0, 3).join(' | '));
    console.log('ALL OK');
  } finally {
    await b.close();
  }
})().catch(e => {
  console.log('FAIL ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' ') : e));
  process.exit(1);
});
