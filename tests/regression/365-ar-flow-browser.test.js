// AR with a fake camera: a selected pipe lights its path in the camera picture, the arrows run (the AR loop drives them), the plaque has the summary of the
// path and the «Течение» button, «Снять» clears the selection and the path, after AR the 3D window drives the animation again. Picture: tests/out/e364-ar-flow.png.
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
      const ctx = await b.newContext({ viewport: { width: 430, height: 860 }, permissions: ['camera'] });
      const pg = await ctx.newPage();
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      await pg.evaluate(() => window.__kontur.sample('villa'));
      const pos = () => pg.evaluate(() => window.__kontur.flowFxState.markers.slice(0, 8).map(k => [k.m.position.x, k.m.position.y, k.m.position.z]));
      const moved = (a, c) => a.some((p, i) => Math.hypot(p[0] - c[i][0], p[1] - c[i][1], p[2] - c[i][2]) > 20);
      // AR: a selected pipe lights its path in the camera picture
      await pg.evaluate(() => {
        const K = window.__kontur;
        for (const [n, x, y] of [['A', 1000, 1000], ['B', 3000, 1000], ['C', 1000, 3000]]) K.addEnt({ type: 'arpt', n, p: K.P(x, y), layer: 'Аннотации' });
        return K.arStart();
      });
      await pg.waitForSelector('#arView');
      await pg.waitForTimeout(1000);
      const aim = async (F, pos) => {
        await pg.evaluate(([F, pos]) => {
          const A = window.__kontur.arState();
          if (pos) A.pos = pos;
          const P = A.pos, d = [F[0] - P[0], F[1] - P[1], F[2] - P[2]];
          window.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha: (Math.atan2(-d[0], -d[2]) * 180 / Math.PI + 360) % 360, beta: 90 + Math.atan2(d[1], Math.hypot(d[0], d[2])) * 180 / Math.PI, gamma: 0, absolute: false }));
        }, [F, pos]);
        await pg.waitForTimeout(600);
      };
      // free view first (no binding): the overview of the flows runs on every network, nothing is dimmed
      const ov = await pg.evaluate(() => { const K = window.__kontur, F = K.flowFxState, A = K.arState(); return { calib: !!A.calib, solved: !!A.solved, markers: F.markers.length, path: !!F.path, all: !!F.allKey }; });
      ok(!ov.calib && !ov.solved, 'AR opens in the free view, the binding is not forced: ' + JSON.stringify(ov));
      ok(ov.all && ov.markers > 20 && !ov.path, 'the overview: arrows on all networks without a selection: ' + JSON.stringify(ov));
      await pg.screenshot({ path: path.join(OUT, 'e365-ar-free-overview.png') });
      await pg.click('[data-ar="flow"]');
      ok(await pg.evaluate(() => !window.__kontur.flowFxState.allKey && !window.__kontur.flowFxState.markers.length), '«Течение» off hides the overview');
      await pg.click('[data-ar="flow"]');
      ok(await pg.evaluate(() => window.__kontur.flowFxState.markers.length > 20), '«Течение» on brings it back');
      // the binding is started by the button and can be cancelled
      await pg.click('[data-ar="calib"]');
      ok(await pg.evaluate(() => !!window.__kontur.arState().calib), '«Привязка» starts the binding');
      await pg.click('[data-ar="calibx"]');
      ok(await pg.evaluate(() => !window.__kontur.arState().calib), '«Отмена» leaves it');
      await pg.click('[data-ar="calib"]');
      for (const F of [[-1, 0, -2], [1, 0, -2], [-1, 0, -4]]) { await aim(F); await pg.click('[data-ar="mark"]'); }
      await pg.waitForFunction(() => window.__kontur.arState().solved, null, { timeout: 5000 });
      await pg.evaluate(() => { const K = window.__kontur; K.S.sel = new Set([281]); K.flowFxSync(); });
      await pg.click('[data-ar="layers"]');
      await pg.click('[data-lall="0.4"]');
      await pg.click('[data-ar="layers"]');
      await aim([1.8 - 2, 0.04, -6.8 - 1], [-1.1, 1.7, -7.2]);
      const AR1 = await pg.evaluate(() => { const K = window.__kontur, F = K.flowFxState; return { path: !!F.path, m: F.markers.length, ext: F.external, loop: F.loop, par: F.group && F.group.parent === K.V3.root, inWorld: K.arState().world.children.includes(K.V3.root) }; });
      ok(AR1.path && AR1.m > 5 && AR1.ext && AR1.inWorld && AR1.par, 'the path is in the AR picture: ' + JSON.stringify(AR1));
      const a1 = await pos(); await pg.waitForTimeout(500); const a2 = await pos();
      ok(moved(a1, a2), 'the arrows run in AR (the AR loop drives them)');
      await pg.screenshot({ path: path.join(OUT, 'e364-ar-flow.png') });
      // nothing under the crosshair: the plaque keeps the selected pipe
      // (an open panel switches the crosshair search off)
      await pg.click('[data-ar="layers"]');
      // the panel is open and the plaque shows the selection (not what the crosshair met before the panel opened)
      await pg.waitForFunction(() => { const A = window.__kontur.arState(), h = document.querySelector('.arhover'); return A.panel && h && /Т3|Горяч/.test(h.innerText); }, null, { timeout: 8000 }).catch(() => {});
      const plaque = await pg.evaluate(() => document.querySelector('.arhover') && document.querySelector('.arhover').innerText);
      ok(/Т3|Горяч/.test(plaque || '') && /Течение/.test(plaque), 'the plaque of the selected pipe has the summary of the path and the button: ' + plaque);
      await pg.click('.arhover [data-ar="flow"]');
      ok(await pg.evaluate(() => window.__kontur.flowFxState.anim === false), 'the AR button stops the animation');
      await pg.click('.arhover [data-ar="unpick"]');
      ok(await pg.evaluate(() => !window.__kontur.flowFxState.path && window.__kontur.S.sel.size === 0), '«Снять» clears the selection and the path');
      await pg.click('[data-ar="layers"]');
      await pg.click('[data-ar="exit"]');
      await pg.waitForTimeout(300);
      ok(await pg.evaluate(() => !window.__kontur.flowFxState.external), 'after AR the 3D window drives the animation again');
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
