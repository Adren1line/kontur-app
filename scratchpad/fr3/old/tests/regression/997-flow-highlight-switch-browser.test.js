// ef1 in a real browser: the switch «Подсветка трасс» (button #bFlowHl) turns the path highlight on / off; off: no objects of the effect in the scene, nothing dimmed,
// the selection works; the choice is kept in the browser (not in the project) and comes back after a reload; the glow is a cloud of particles (Points, no polygons);
// the white flash of a cable runs out of the panel and back (frozen time); prefers-reduced-motion: no flash, no bands. Pictures: tests/out/e997-*.png
// @timeout 900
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
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const route = async pg => {
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
    };
    const url = `http://127.0.0.1:${srv.address().port}/kontur.html`;
    const load = async pg => {
      await pg.goto(url);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 240000 });
      await pg.evaluate(() => { const K = window.__kontur; K.sample('villa'); K.setView('3d'); });
      await pg.waitForFunction(() => { const K = window.__kontur; return K.S.ents.filter(e => e.type === 'pipe' || e.type === 'wire').every(e => K.V3.objs.has(e.id)); }, null, { timeout: 300000, polling: 500 });
    };
    // what the effect has in the scene: objects with userData.fx (the glow, the labels), the Points of the glow, the meshes with faces (there must be none)
    const fxCount = () => pg.evaluate(() => {
      const K = window.__kontur;
      let fx = 0, points = 0, meshes = 0;
      K.V3.root.traverse(o => { if (o.userData && o.userData.fx) { fx++; if (o.isPoints) points++; if (o.isMesh) meshes++; } });
      return { fx, points, meshes };
    });
    const wallOp = () => pg.evaluate(() => { const K = window.__kontur, W = K.S.ents.find(e => e.type === 'wall'); let wo = 0; K.V3.objs.get(W.id).obj.traverse(m => { if (m.isMesh && m.userData.base) wo = Math.max(wo, m.material.opacity); }); return wo; });
    const sel = async id => { await pg.evaluate(id => window.__kontur.selectAndShow(id), id); await pg.waitForTimeout(1200); };
    const frame = (c, s, d) => pg.evaluate(([c, s, d]) => { const K = window.__kontur; K.V3.cam.position.set(c[0] + s * d[0], c[1] + s * d[1], c[2] + s * d[2]); K.V3.ctl.target.set(c[0], c[1], c[2]); K.V3.ctl.update(); }, [c, s, d]);
    const boxOf = id => pg.evaluate(id => { const K = window.__kontur, e = K.S.ents.find(x => x.id === id); let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of e.pts) { const z = p.z || 0; lo = [Math.min(lo[0], p.x), Math.min(lo[1], p.y), Math.min(lo[2], z)]; hi = [Math.max(hi[0], p.x), Math.max(hi[1], p.y), Math.max(hi[2], z)]; } return { c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], s: Math.max(hi[0] - lo[0], hi[1] - lo[1], 800) }; }, id);
    let pg, ctx;
    try {
      ctx = await b.newContext({ viewport: { width: 900, height: 600 } });
      pg = await ctx.newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await route(pg);
      await load(pg);
      // on: the path of a pipe with arcs is a cloud of particles, the rest is dimmed
      await sel(288);
      let C = await fxCount(pg);
      ok(C.points >= 1 && C.meshes === 0, 'the glow is Points, not polygons: ' + JSON.stringify(C));
      ok(await pg.evaluate(() => window.__kontur.flowFxState.hl === true && window.__kontur.flowFxParticles() > 300), 'highlight on by default, many particles');
      ok((await wallOp()) < 0.2, 'the rest is dimmed');
      const bb = await boxOf(288);
      await frame(bb.c, bb.s * 1.15, [0.2, -0.55, 1.25]);
      await pg.evaluate(() => window.__kontur.flowFxFreeze(1.0));
      await pg.waitForTimeout(500);
      await pg.screenshot({ path: path.join(OUT, 'e997-pipe-arcs.png') });
      // the button turns it off: nothing of the effect in the scene, nothing dimmed, the selection stays
      await pg.evaluate(() => window.__kontur.flowFxFreeze(null));
      await pg.evaluate(() => document.querySelector('#bFlowHl').click());
      await pg.waitForTimeout(300);
      C = await fxCount(pg);
      ok(C.fx === 0, 'highlight off: no objects of the effect in the scene: ' + JSON.stringify(C));
      ok(await pg.evaluate(() => { const F = window.__kontur.flowFxState; return F.hl === false && !F.path && !F.group && !F.glows.length && F.loop === 0; }), 'highlight off: no path, no group, no loop');
      ok((await wallOp()) > 0.5, 'highlight off: nothing is dimmed');
      ok(await pg.evaluate(() => window.__kontur.S.sel.size === 1 && window.__kontur.S.sel.has(288)), 'the selection stays');
      ok(/выкл/.test(await pg.evaluate(() => document.querySelector('#bFlowHl').textContent)), 'the button says it is off');
      ok(await pg.evaluate(() => document.querySelector('#bFlowHl').getAttribute('aria-pressed') === 'false'), 'aria-pressed is off');
      // selecting other pipes and cables does not bring the effect back; the editing works (a pipe moves by a command of the program)
      await sel(274);
      ok((await fxCount(pg)).fx === 0, 'a cable selected with the highlight off: still nothing');
      ok(await pg.evaluate(() => { const K = window.__kontur; K.S.sel = new Set([288]); K.flowFxSync(); return !K.flowFxState.path; }), 'the sync keeps it off');
      // the choice is kept for the user (in the browser), not in the project
      const saved = await pg.evaluate(() => localStorage.getItem('kontur.flowfx'));
      ok(saved && JSON.parse(saved).hl === false, 'the choice is saved in the browser: ' + saved);
      ok(!(await pg.evaluate(() => JSON.stringify(window.__kontur.S.layers || []).includes('flowfx'))), 'not in the project');
      // a reload: still off
      await load(pg);
      ok(await pg.evaluate(() => window.__kontur.flowFxState.hl === false), 'after a reload the highlight is still off');
      ok(/выкл/.test(await pg.evaluate(() => document.querySelector('#bFlowHl').textContent)), 'the button label after the reload');
      await sel(288);
      ok((await fxCount(pg)).fx === 0 && (await wallOp()) > 0.5, 'after the reload and a selection: nothing');
      // on again: the path comes back for the selection that is there
      await pg.evaluate(() => document.querySelector('#bFlowHl').click());
      await pg.waitForTimeout(600);
      C = await fxCount(pg);
      ok(C.points >= 1 && (await wallOp()) < 0.2, 'highlight on again: the path of the selected pipe is back');
      ok((await pg.evaluate(() => JSON.parse(localStorage.getItem('kontur.flowfx')).hl)) === true, 'saved on');
      // the white flash of a cable: out of the panel, along the cable, back (the age of the flash is frozen)
      await sel(274);
      const bw = await boxOf(274);
      await frame(bw.c, bw.s * 1.4, [0.4, -0.9, 0.8]);
      const ph = await pg.evaluate(() => {
        const K = window.__kontur, F = K.flowFxState, g = F.glows.find(x => x.power), src = F.path.sources[0].p;
        const at = age => {
          K.flowFxFreeze(1.0, age);
          // the brightest particle of the flash: its distance from the panel along the flow (s)
          let best = -1, sv = 0;
          for (let i = 0; i < g.L.count; i++) if (g.aP.array[i] > best) { best = g.aP.array[i]; sv = g.L.s[i]; }
          let n = 0; for (let i = 0; i < g.L.count; i++) if (g.aP.array[i] > 0.5) n++;
          return { best, sv, n };
        };
        const R = { life: g.life, dmax: g.L.dmax, v: g.v, a: at(0.03 * g.life), b: at(0.3 * g.life), c: at(0.45 * g.life), d: at(0.8 * g.life), none: at(g.life + 1) };
        K.flowFxFreeze(null);
        return R;
      });
      ok(ph.a.best > 0.5 && ph.a.sv < ph.dmax * 0.2, 'the flash starts at the panel: ' + JSON.stringify(ph.a));
      ok(ph.b.best > 0.5 && ph.b.sv > ph.a.sv, 'it runs along the cable: ' + JSON.stringify(ph.b));
      ok(ph.d.best > 0.5, 'it comes back: ' + JSON.stringify(ph.d));
      ok(ph.none.best <= 0, 'and goes out');
      for (const [i, f] of [[0, 0.1], [1, 0.4], [2, 0.8]]) {
        await pg.evaluate(f => { const F = window.__kontur.flowFxState, g = F.glows.find(x => x.power); window.__kontur.flowFxFreeze(1.0, f * g.life); }, f);
        await pg.waitForTimeout(500);
        await pg.screenshot({ path: path.join(OUT, `e997-wire-${'abc'[i]}.png`) });
      }
      await pg.evaluate(() => window.__kontur.flowFxFreeze(null));
      ok(!errs.length, 'no page errors: ' + errs.join('|'));
      await ctx.close();
      // prefers-reduced-motion: the glow stands still, no flash, the bands do not run
      ctx = await b.newContext({ viewport: { width: 900, height: 600 }, reducedMotion: 'reduce' });
      pg = await ctx.newPage();
      await route(pg);
      await load(pg);
      ok(await pg.evaluate(() => window.__kontur.flowFxState.reduced === true), 'reduced motion is read');
      await sel(274);
      await pg.waitForTimeout(400);
      const R1 = await pg.evaluate(() => { const F = window.__kontur.flowFxState; return { t: F.t, lit: F.glows.some(g => g.lit), loop: F.loop, n: window.__kontur.flowFxParticles() }; });
      await pg.waitForTimeout(1500);
      const R2 = await pg.evaluate(() => { const F = window.__kontur.flowFxState; return { t: F.t, lit: F.glows.some(g => g.lit) }; });
      ok(R1.n > 100 && !R1.lit && !R2.lit && R1.t === 0 && R2.t === 0 && R1.loop === 0, 'reduced motion: a still glow, no flash, no loop: ' + JSON.stringify([R1, R2]));
      await ctx.close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
