// 3D view: selecting a pipe or a cable lights the whole path (the rest is dimmed), the glow (particles) runs along the flow (sewage to the riser, current
// away from the panel), the sinks get labels, the «Течение» button stops the animation, the path goes out with the selection.
// Pictures: tests/out/e364-*.png. The AR picture is test 365.
(async () => {
  try {
    const fs = require('fs'), path = require('path'), http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const ROOT = path.join(__dirname, '..', '..'), DIST = path.join(ROOT, 'dist'), OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
    try {
      const ctx = await b.newContext({ viewport: { width: 900, height: 600 }, permissions: ['camera'] });
      const pg = await ctx.newPage();
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      await pg.evaluate(() => { const K = window.__kontur; K.sample('villa'); K.setView('3d'); });
      // the scene is built in slices: wait for the pipes and cables
      await pg.waitForFunction(() => { const K = window.__kontur; return K.S.ents.filter(e => e.type === 'pipe' || e.type === 'wire').every(e => K.V3.objs.has(e.id)); }, null, { timeout: 120000, polling: 500 });
      // the camera over the path
      const frame = id => pg.evaluate(id => {
        const K = window.__kontur, P = K.flowFxState.path;
        let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
        for (const r of P.runs) for (const p of r.pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
        const c = lo.map((v, i) => (v + hi[i]) / 2), s = Math.max(hi[0] - lo[0], hi[1] - lo[1], 2500);
        K.V3.cam.position.set(c[0] + s * 0.55, c[1] - s * 1.0, c[2] + s * 0.9);
        K.V3.ctl.target.set(c[0], c[1], c[2]);
        K.V3.ctl.update();
      }, id);
      const sel = async id => { await pg.evaluate(id => window.__kontur.selectAndShow(id), id); await pg.waitForTimeout(1200); await frame(id); await pg.waitForTimeout(800); };
      const S1 = () => pg.evaluate(() => {
        const K = window.__kontur, F = K.flowFxState, P = F.path;
        if (!P) return null;
        let sprites = 0;
        F.group.traverse(o => { if (o.isSprite) sprites++; });
        return { kind: P.kind, ids: P.ids.length, m: F.glows.reduce((n, g) => n + g.L.count, 0), sprites, sinks: P.sinks.length, src: P.sources.length, inRoot: F.group.parent === K.V3.root };
      });
      // sewage: the path of one pipe is the whole sewer, the arrows go to the riser
      await sel(289);
      const A = await S1();
      ok(A && A.kind === 'sewer' && A.ids === 8 && A.m > 20 && A.inRoot, 'sewer path in 3D: ' + JSON.stringify(A));
      ok(A.sprites === Math.min(A.sinks, 40) + Math.min(A.src, 6), 'labels at the riser and the fixtures: ' + A.sprites);
      const dim = await pg.evaluate(() => {
        const K = window.__kontur, W = K.S.ents.find(e => e.type === 'wall');
        let wo = 1, po = 0;
        K.V3.objs.get(W.id).obj.traverse(m => { if (m.isMesh && m.material && m.userData.base) wo = Math.min(wo, m.material.opacity); });
        // the pipes of the path are drawn by the glow (their own bodies are ghosts: the opaque marking strips would show through it as dark squares), the selected one too
        const onPath = K.V3.objs.get(291), picked = K.V3.objs.get(289);
        onPath.obj.traverse(m => { if (m.isMesh && m.material && m.userData.base) po = Math.max(po, m.material.opacity); });
        let so = 0;
        picked.obj.traverse(m => { if (m.isMesh && m.material && m.userData.base) so = Math.max(so, m.material.opacity); });
        let flat = true;
        for (const o of [onPath, picked]) o.obj.traverse(m => { if (m.isMesh && m.userData.base && !m.material.isMeshBasicMaterial) flat = false; });
        return { wo, po, so, flat };
      });
      ok(dim.wo < 0.2 && dim.po > 0.5 && dim.so > 0.5 && dim.flat, 'the rest is dimmed, the lines of the path stay solid in a flat colour of the system: ' + JSON.stringify(dim));
      // the flow coordinate of the glow grows toward the riser: the particle nearest to the riser is the last of the flow
      const sAt = (pt, which) => pg.evaluate(([pt, which]) => {
        const F = window.__kontur.flowFxState, P = F.path;
        let best = 1e18, sv = 0, smax = 0;
        for (const g of F.glows) for (let i = 0; i < g.L.count; i++) {
          smax = Math.max(smax, g.L.s[i]);
          const d = Math.hypot(g.L.pos[3 * i] - pt[0], g.L.pos[3 * i + 1] - pt[1], g.L.pos[3 * i + 2] - pt[2]);
          if (d < best) { best = d; sv = g.L.s[i]; }
        }
        return { sv, smax, d: best };
      }, [pt, which]);
      const sk0 = await pg.evaluate(() => window.__kontur.flowFxState.path.sinks[0].p);
      const R1 = await sAt(sk0);
      ok(R1.d < 300 && R1.sv > 0.8 * R1.smax, 'the glow of the sewer ends at the riser: ' + JSON.stringify(R1));
      await pg.screenshot({ path: path.join(OUT, 'e364-sewer-3d.png') });
      // the glow moves (the time of the effect runs); the button stops it
      const pos = () => pg.evaluate(() => window.__kontur.flowFxState.t);
      const moved = (a, c) => Math.abs(c - a) > 0.1;
      const p1 = await pos(); await pg.waitForTimeout(500); const p2 = await pos();
      ok(moved(p1, p2), 'the glow runs');
      ok(await pg.evaluate(() => window.__kontur.flowFxToggle() === false), 'the toggle returns off');
      await pg.waitForTimeout(300);
      const p3 = await pos(); await pg.waitForTimeout(500); const p4 = await pos();
      ok(!moved(p3, p4), 'the animation is off: the glow stands');
      ok(await pg.evaluate(() => !!window.__kontur.flowFxState.path && !!window.__kontur.flowFxState.group), 'the path stays lit with the animation off');
      await pg.evaluate(() => window.__kontur.flowFxToggle());
      await pg.waitForTimeout(500);
      ok(moved(p4, await pos()), 'the animation is on again');
      // water: from the manifold to the fixtures
      await sel(276);
      const W = await S1();
      ok(W.kind === 'water' && W.ids === 8 && W.src === 1 && W.sinks === 8, 'cold water path: ' + JSON.stringify(W));
      await pg.screenshot({ path: path.join(OUT, 'e364-water-3d.png') });
      // the cable: from the panel to the devices, the load in the labels
      await sel(250);
      const E = await S1();
      ok(E.kind === 'power' && E.ids === 18 && E.src === 1 && E.sprites === Math.min(E.sinks, 40) + Math.min(E.src, 6), 'cable path: ' + JSON.stringify(E));
      const p0 = await pg.evaluate(() => window.__kontur.flowFxState.path.sources[0].p);
      const R2 = await sAt(p0);
      ok(R2.d < 300 && R2.sv < 0.1 * R2.smax, 'the glow of the cable starts at the panel: ' + JSON.stringify(R2));
      await pg.screenshot({ path: path.join(OUT, 'e364-wire-3d.png') });
      // the selection of something without a flow (a wall) and the empty selection put the path out
      await pg.evaluate(() => { const K = window.__kontur; K.S.sel = new Set([K.S.ents.find(e => e.type === 'wall').id]); K.flowFxSync(); });
      ok(await pg.evaluate(() => !window.__kontur.flowFxState.path && !window.__kontur.flowFxState.group), 'a wall has no path: the effect is gone');
      const back = await pg.evaluate(() => { const K = window.__kontur, W = K.S.ents.find(e => e.type === 'wall'); let wo = 0; K.V3.objs.get(W.id).obj.traverse(m => { if (m.isMesh && m.userData.base) wo = Math.max(wo, m.material.opacity); }); return wo; });
      ok(back > 0.5, 'the dimming is gone: ' + back);
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
