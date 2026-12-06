// ef1: the glow of a line is even (no beads, no squares) and does not whiten the screen. Measured on the pixels of the frame: the light of the glow along the projected axis of a pipe
// (3D window, three distances, the running wave off): the neighbouring samples differ by at most 10 %; the share of the frame lit strongly stays small (3D and AR, the camera 0.3 m from
// the line included); the sprites never exceed the point size of the device; the light of AR follows the mode without a rebuild (a uniform); the axis is rebuilt when a model is loaded.
// Pictures: tests/out/e999-*.png
// @timeout 900
(async () => {
  let cur = null;
  try {
    let H;
    try {
      H = require('./ar-browser.js');
    } catch (e) {
      H = require('../ar-browser.js');
    }
    const path = require('path');
    const fails = [];
    const ok = (c, m) => { if (!c) fails.push(m); if (process.env.AR_DEBUG) console.log(c ? 'ok' : 'NOT OK', m); };
    // page function: the glow alone (everything else hidden, black behind) is drawn twice: with its own light — the share of the frame that is lit strongly or at all;
    // and a quarter of the light, only the longest chain of the neighbouring particles of one run — the light on the ridge along the projected axis, at the particles and between them
    const MEASURE = ([ar]) => {
      const K = window.__kontur, F = K.flowFxState, V = K.V3, A = K.arState();
      const r = ar ? A.r : V.r, scene = ar ? A.scene : V.scene, cam = ar ? A.cam : V.cam;
      const hid = [];
      scene.traverse(o => { if ((o.isMesh || o.isLine || o.isLineSegments || o.isSprite) && !(o.userData && o.userData.fx) && o.visible) { o.visible = false; hid.push(o); } });
      const keepBg = scene.background; scene.background = null;
      const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
      r.setClearColor(0x000000, ar ? 0 : 1);
      const W = r.domElement.width, Hh = r.domElement.height;
      const grab = () => {
        r.render(scene, cam);
        const c = document.createElement('canvas');
        c.width = W; c.height = Hh;
        const x = c.getContext('2d');
        x.drawImage(r.domElement, 0, 0);
        return x.getImageData(0, 0, W, Hh).data;
      };
      // the light of a pixel over black: the brightest channel (0…255), times the alpha where the frame has one
      const lit = (d, i) => Math.max(d[i], d[i + 1], d[i + 2]) * d[i + 3] / 255;
      const d1 = grab();
      let strong = 0, any = 0;
      for (let i = 0; i < d1.length; i += 4) { const l = lit(d1, i); if (l > 150) strong++; if (l > 8) any++; }
      // the longest chain of the neighbouring particles of a run that is on the screen
      let best = null;
      for (const g of F.glows) {
        g.step = g.pts.material.uniforms.uStep.value;
        const pos = g.pts.geometry.attributes.position, sA = g.pts.geometry.attributes.aS, n = pos.count;
        const P = [], X3 = [];
        for (let i = 0; i < n; i++) {
          const v = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
          g.pts.localToWorld(v);
          X3.push(v);
          const w = v.clone().project(cam);
          P.push({ x: (w.x + 1) / 2 * W, y: (1 - w.y) / 2 * Hh, z: w.z, s: sA.getX(i) });
        }
        // a particle that lies on another piece of the line (cables run together in a chase: their light adds up, by design) does not belong to a chain
        const lim2 = Math.pow(0.7 * g.step * (X3.length > 1 ? X3[0].distanceTo(X3[1]) / Math.max(1e-9, Math.abs(P[1].s - P[0].s)) : 1) * 1, 2);
        const share = new Array(n).fill(false);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (Math.abs(i - j) > 6 && Math.abs(P[i].s - P[j].s) > 3 * g.step && X3[i].distanceToSquared(X3[j]) < lim2) { share[i] = true; break; }
        let i0 = 0;
        const okp = p => p.z > -1 && p.z < 1 && p.x > 12 && p.y > 12 && p.x < W - 12 && p.y < Hh - 12;
        for (let i = 1; i <= n; i++) {
          const dd = i < n ? Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y) : 0, pd = i > 1 ? Math.hypot(P[i - 1].x - P[i - 2].x, P[i - 1].y - P[i - 2].y) : dd;
          // one chain: neighbours on the screen, the arc grows by a step, the pipe does not turn towards the camera (the spacing on the screen changes slowly)
          const cont = i < n && !share[i] && !share[i - 1] && okp(P[i]) && okp(P[i - 1]) && P[i].s - P[i - 1].s > 0 && P[i].s - P[i - 1].s < 2.2 * g.step && dd > 1 && dd < pd * 1.3 + 0.5 && dd > pd / 1.3 - 0.5;
          if (!cont) {
            if (!best || i - i0 > best.len) best = { len: i - i0, i0, g, P: P.slice(i0, i) };
            i0 = i;
          }
        }
      }
      const v = [];
      if (best && best.len > 22) {
        const u = best.g.pts.material.uniforms, gain = u.uGain.value;
        F.glows.forEach(g => { if (g !== best.g) g.pts.visible = false; });
        u.uGain.value = gain * 0.25;
        best.g.pts.geometry.setDrawRange(best.i0, best.len);
        const d2 = grab();
        best.g.pts.geometry.setDrawRange(0, Infinity);
        u.uGain.value = gain;
        F.glows.forEach(g => (g.pts.visible = true));
        // the ridge of the glow: the brightest pixel within 2 px of the point of the axis (the line is a few pixels wide, the point is not on a pixel centre)
        const at = (px, py) => { let m = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = Math.round(px) + i, Y = Math.round(py) + j; if (X < 0 || Y < 0 || X >= W || Y >= Hh) continue; m = Math.max(m, lit(d2, (Y * W + X) * 4)); } return m; };
        const P = best.P.slice(7, best.len - 7);
        window.__dbgP = P.map(q => [Math.round(q.x), Math.round(q.y), Math.round(q.s)]);
        for (let i = 0; i + 1 < P.length; i++) { v.push(at(P[i].x, P[i].y)); v.push(at((P[i].x + P[i + 1].x) / 2, (P[i].y + P[i + 1].y) / 2)); }
      }
      r.setClearColor(cc, ca); scene.background = keepBg;
      hid.forEach(o => (o.visible = true));
      r.render(scene, cam);
      return { W, Hh, strong: strong / (W * Hh), any: any / (W * Hh), v, chain: best ? best.len : 0 };
    };
    // page function: the SELECTED line in AR — against three backdrops (light, dark, the green of the stub camera) the colour on the axis differs from the colour beside it (3.5 widths of the line aside)
    // by `min` at least in 90 % of the samples; the body alone (everything else hidden) covers the axis and has no dark marks along it
    const BODY = ([id, wmm, bgs]) => {
      const K = window.__kontur, V = K.V3, A = K.arState(), F = K.flowFxState, r = A.r, cam = A.cam;
      const W = r.domElement.width, Hh = r.domElement.height, Kf = Hh / (2 * Math.tan((cam.fov * Math.PI) / 360));
      const e = K.S.ents.find(x => x.id === id), runs = F.path.runs.filter(q => q.id === id);
      const pts = [];
      for (const run of runs) for (let i = 0; i + 1 < run.pts.length; i++) {
        const a = run.pts[i], b = run.pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.floor(L / 15));
        for (let k = 0; k <= n; k++) { const t = k / n; pts.push([0, 1, 2].map(j => a[j] + (b[j] - a[j]) * t)); }
      }
      const proj = p => { const v = new THREE.Vector3(p[0] / 1000, p[2] / 1000, -p[1] / 1000); const d = v.distanceTo(cam.position); const q = v.clone().project(cam); return { x: (q.x + 1) / 2 * W, y: (1 - q.y) / 2 * Hh, z: q.z, d }; };
      const S = [];
      for (let i = 0; i < pts.length; i++) {
        const q = proj(pts[i]);
        if (q.z <= -1 || q.z >= 1 || q.x < 40 || q.y < 40 || q.x > W - 40 || q.y > Hh - 40) continue;
        const n = proj(pts[Math.min(pts.length - 1, i + 1)]), m = proj(pts[Math.max(0, i - 1)]);
        let dx = n.x - m.x, dy = n.y - m.y; const l = Math.hypot(dx, dy) || 1;
        S.push({ x: q.x, y: q.y, nx: -dy / l, ny: dx / l, w: Math.max(4, wmm / 1000 * Kf / q.d) });
      }
      const grab = bg => {
        r.render(A.scene, cam);
        const c = document.createElement('canvas'); c.width = W; c.height = Hh;
        const x = c.getContext('2d');
        if (bg) { x.fillStyle = bg; x.fillRect(0, 0, W, Hh); }
        x.drawImage(r.domElement, 0, 0);
        return x.getImageData(0, 0, W, Hh).data;
      };
      const px = (d, X, Y) => { X = Math.max(0, Math.min(W - 1, Math.round(X))); Y = Math.max(0, Math.min(Hh - 1, Math.round(Y))); const i = (Y * W + X) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
      // the tags of the sinks and the sources are labels over the line (they are meant to cover it): not part of the measure
      const tags = [];
      A.scene.traverse(o => { if (o.isSprite && o.visible) { o.visible = false; tags.push(o); } });
      const out = { n: S.length, contrast: {} };
      for (const bg of bgs) {
        const d = grab(bg);
        // the backdrop beside the line: the same frame without the effect (glow, tags) and without the body of the selected line
        const off = [];
        V.root.children.forEach(o => { if ((o === V.objs.get(id).obj || (o.userData && o.userData.fx)) && o.visible) { o.visible = false; off.push(o); } });
        const db = grab(bg);
        off.forEach(o => (o.visible = true));
        let good = 0;
        for (const s of S) {
          const c = px(d, s.x, s.y);
          const sd = [1, -1].map(sg => px(db, s.x + sg * s.nx * 3.5 * s.w, s.y + sg * s.ny * 3.5 * s.w));
          const mean = [0, 1, 2].map(j => (sd[0][j] + sd[1][j]) / 2);
          const diff = Math.max(Math.abs(c[0] - mean[0]), Math.abs(c[1] - mean[1]), Math.abs(c[2] - mean[2]));
          if (diff >= 45) good++;
          (out.dif = out.dif || {})[bg] = (out.dif[bg] || []).concat([[Math.round(s.x), Math.round(s.y), Math.round(diff), Math.round(s.w)]]);
        }
        out.contrast[bg] = S.length ? good / S.length : 0;
      }
      // the body alone
      const hid = [];
      V.root.children.forEach(o => { if (o !== V.objs.get(id).obj && o.visible) { o.visible = false; hid.push(o); } });
      const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
      r.setClearColor(0x000000, 0);
      const d = grab(null);
      r.setClearColor(cc, ca);
      hid.forEach(o => (o.visible = true));
      const lum = [];
      let cov = 0;
      for (const s of S) {
        let best = null;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = px(d, s.x + i, s.y + j); if (!best || c[3] > best[3]) best = c; }
        if (best[3] > 128) { cov++; lum.push(0.3 * best[0] + 0.59 * best[1] + 0.11 * best[2]); }
      }
      lum.sort((p, q) => p - q);
      const med = lum.length ? lum[lum.length >> 1] : 0;
      out.cover = S.length ? cov / S.length : 0;
      out.darkest = lum.length ? lum[0] / Math.max(med, 1) : 0;
      tags.forEach(o => (o.visible = true));
      r.render(A.scene, cam);
      return out;
    };
    // the unevenness: how far a sample is from the median of the seven around it, relative to the mean light (the slow change with the distance to the camera and the steps of the
    // size of a sprite in whole pixels are not an unevenness; a bead — the light that rises and falls with every particle — is)
    const rough = v => {
      let m = 0, mean = 0;
      for (const a of v) mean += a / v.length;
      for (let i = 3; i + 3 < v.length; i++) {
        const w = v.slice(i - 3, i + 4).sort((p, q) => p - q);
        m = Math.max(m, Math.abs(v[i] - w[3]) / Math.max(mean, 1));
      }
      return { rough: m, mean };
    };
    const reading = [];
    // ---- 3D window, three distances -------------------------------------------------------------------------------------------------------------
    {
      const t = await H.open({ viewport: { width: 900, height: 600 }, sample: 'villa', noCam: true });
      cur = t;
      const { pg } = t;
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await pg.waitForFunction(() => { const K = window.__kontur; return K.S.ents.filter(e => e.type === 'pipe' || e.type === 'wire').every(e => K.V3.objs.has(e.id)); }, null, { timeout: 300000, polling: 500 });
      await pg.evaluate(() => window.__kontur.selectAndShow(288));
      await pg.waitForTimeout(2500);
      await pg.evaluate(() => {
        const F = window.__kontur.flowFxState;
        window.__kontur.flowFxFreeze(1.0, null);
        F.glows.forEach(g => { g.step = g.pts.material.uniforms.uStep.value; });
      });
      const bb = await pg.evaluate(() => { const K = window.__kontur, e = K.S.ents.find(x => x.id === 288); let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of e.pts) { const z = p.z || 0; lo[0] = Math.min(lo[0], p.x); lo[1] = Math.min(lo[1], p.y); hi[0] = Math.max(hi[0], p.x); hi[1] = Math.max(hi[1], p.y); lo[2] = Math.min(lo[2], z); hi[2] = Math.max(hi[2], z); } return { c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], s: Math.max(hi[0] - lo[0], hi[1] - lo[1], 800) }; });
      const frame = (c, s, d) => pg.evaluate(([c, s, d]) => { const K = window.__kontur; K.V3.cam.position.set(c[0] + s * d[0], c[1] + s * d[1], c[2] + s * d[2]); K.V3.ctl.target.set(c[0], c[1], c[2]); K.V3.ctl.update(); }, [c, s, d]);
      // the running wave of the bands is off: it is a designed variation of the light, not an unevenness
      await pg.evaluate(() => window.__kontur.flowFxState.glows.forEach(g => (g.pts.material.uniforms.uBand.value = 0)));
      for (const [tag, k] of [['near', 0.9], ['mid', 2.2], ['far', 3.6]]) {
        await frame(bb.c, bb.s * k, [0.2, -0.55, 1.25]);
        await pg.waitForTimeout(900);
        const M = await pg.evaluate(MEASURE, [false]);
        const R = rough(M.v);
        if (process.env.AR_DEBUG) console.log('V', tag, M.v.slice(0, 60).map(a => Math.round(a)).join(' '));
        reading.push(`3D ${tag}: chain ${M.chain}, samples ${M.v.length}, mean light ${R.mean.toFixed(1)}, neighbour jump ${(R.rough * 100).toFixed(1)} %, lit>150 ${(M.strong * 100).toFixed(2)} %`);
        if (tag !== 'near') ok(M.chain > 8 && M.v.length >= 16, `3D ${tag}: a chain of particles is measured: ${M.chain}`);
        if (M.v.length >= 16) ok(R.rough <= 0.1, `3D ${tag}: the light along the axis is even, the neighbours differ by ${(R.rough * 100).toFixed(1)} % (limit 10 %)`);
        ok(M.strong < 0.06, `3D ${tag}: the glow does not whiten the frame: ${(M.strong * 100).toFixed(2)} % of the pixels are strong`);
        // the sprites are below the point size of the device
        const lim = await pg.evaluate(() => { const gl = window.__kontur.V3.r.getContext(); const m = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1]; const u = window.__kontur.flowFxState.glows[0].pts.material.uniforms; return { m, u: u.uMaxPx.value }; });
        ok(lim.u <= lim.m + 1e-6, `3D ${tag}: the largest sprite ${lim.u.toFixed(0)} px (the flash included) is within the device limit ${lim.m}`);
        await pg.screenshot({ path: path.join(H.OUT, `e999-3d-${tag}.png`) });
      }
      // the cable (wire, the flash) at the middle distance: the steady glow along the axis is even too
      await pg.evaluate(() => { window.__kontur.selectAndShow(270); });
      await pg.waitForTimeout(2500);
      const wb = await pg.evaluate(() => { const K = window.__kontur, P = K.flowFxState.path; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const r of P.runs) for (const p of r.pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } K.flowFxFreeze(1.0, 1e6); K.flowFxState.glows.forEach(g => { g.step = g.pts.material.uniforms.uStep.value; }); return { c: lo.map((v, i) => (v + hi[i]) / 2), s: Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1500) }; });
      await frame(wb.c, wb.s * 1.4, [0.5, -0.85, 0.85]);
      await pg.waitForTimeout(900);
      {
        const M = await pg.evaluate(MEASURE, [false]);
        const R = rough(M.v);
        if (process.env.AR_DEBUG) console.log('DBGP', JSON.stringify(await pg.evaluate(() => window.__dbgP.slice(40, 90))));
        console.log('V cable', M.v.slice(80, 180).map(a => Math.round(a)).join(' '));
        reading.push(`3D cable: chain ${M.chain}, mean light ${R.mean.toFixed(1)}, neighbour jump ${(R.rough * 100).toFixed(1)} %, lit>150 ${(M.strong * 100).toFixed(2)} %`);
        ok(M.chain > 8, `3D cable: a chain of particles is measured: ${M.chain}`);
        ok(R.rough <= 0.1, `3D cable: the steady glow is even, the neighbours differ by ${(R.rough * 100).toFixed(1)} %`);
        ok(M.strong < 0.06, `3D cable: no whiteout: ${(M.strong * 100).toFixed(2)} %`);
        await pg.screenshot({ path: path.join(H.OUT, 'e999-3d-cable.png') });
      }
      // the axis is rebuilt when the models are loaded (the path memory is dropped by the event, not only by the version of the document)
      const re = await pg.evaluate(() => {
        const K = window.__kontur;
        const e = K.S.ents.find(x => x.id === 288);
        const a = K.flowPathOf(e);
        const b = K.flowPathOf(e);
        K.flowPathsDrop && K.flowPathsDrop();
        const c = K.flowPathOf(e);
        return { same: a === b, fresh: c !== a, has: !!K.flowPathsDrop };
      });
      ok(re.has && re.same && re.fresh, 'the path memory is dropped on demand (a model came): ' + JSON.stringify(re));
      await t.close();
      cur = null;
    }
    // ---- AR ------------------------------------------------------------------------------------------------------------------------------------
    {
      const t = await H.open({ viewport: { width: 430, height: 860 }, sample: 'villa' });
      cur = t;
      const { pg } = t;
      await H.enter(pg);
      const pid = await pg.evaluate(() => window.__kontur.S.ents.find(e => e.type === 'pipe' && e.sys === 'hvs').id);
      await pg.evaluate(id => { const K = window.__kontur; K.selectAndShow(id); K.arState().panel = 'hold'; K.arState().focusT = 0; }, pid);
      await pg.waitForTimeout(1500);
      await pg.evaluate(() => window.__kontur.flowFxFreeze(1.0, null));
      const view = async (dist, up, only) => {
        const A = await pg.evaluate(([dist, up, only]) => {
          const P = window.__kontur.flowFxState.path;
          let best = null, bl = 0;
          for (const r of P.runs.filter(q => only == null || q.id === only)) for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > bl && Math.abs(b[2] - a[2]) < 50) { bl = l; best = [a, b]; } }
          const [a, b] = best, mid = a.map((v, i) => (v + b[i]) / 2), L = bl || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
          const w = p => [p[0] / 1000, p[2] / 1000, -p[1] / 1000];
          return { tgt: w(mid), cam: w([mid[0] + nx * dist, mid[1] + ny * dist, mid[2] + up]) };
        }, [dist, up, only]);
        await H.aim(pg, A.tgt, A.cam);
        await pg.waitForTimeout(900);
      };
      // the light follows the mode without a rebuild: the shared uniform, the same materials
      const u0 = await pg.evaluate(() => { const m = window.__kontur.flowFxState.glows[0].pts.material; return { ar: m.uniforms.uAR.value, minPx: m.uniforms.uMinPx.value, near: m.uniforms.uNear.value }; });
      ok(u0.ar >= 1 && u0.minPx >= 5 && u0.near < 80, 'in AR the light is stronger and fades earlier: ' + JSON.stringify(u0));
      await pg.evaluate(() => window.__kontur.flowFxState.glows.forEach(g => (g.pts.material.uniforms.uBand.value = 0)));
      for (const [tag, dist, up] of [['mid', 1800, 500], ['close', 300, 60], ['far', 4500, 1200]]) {
        await view(dist, up);
        const M = await pg.evaluate(MEASURE, [true]);
        const R = rough(M.v);
        if (process.env.AR_DEBUG) console.log('V AR', tag, M.v.slice(0, 80).map(a => Math.round(a)).join(' '));
        reading.push(`AR ${tag}: chain ${M.chain}, samples ${M.v.length}, mean light ${R.mean.toFixed(1)}, neighbour jump ${(R.rough * 100).toFixed(1)} %, lit>150 ${(M.strong * 100).toFixed(2)} %, covered ${(M.any * 100).toFixed(1)} %`);
        if (M.v.length >= 16 && tag !== 'close') ok(R.rough <= 0.1, `AR ${tag}: the light along the axis is even, the neighbours differ by ${(R.rough * 100).toFixed(1)} %`);
        ok(M.strong < 0.04, `AR ${tag}: the glow does not whiten the frame: ${(M.strong * 100).toFixed(2)} % of the pixels are strong`);
        ok(tag !== 'close' || M.any < 0.5, `AR close: the glow does not cover the frame: ${(M.any * 100).toFixed(1)} %`);
        await pg.screenshot({ path: path.join(H.OUT, `e999-ar-${tag}.png`) });
      }
      // the selected line stays on the screen as a solid body in the colour of the system: cold water, hot water, a cable; at 1.8 m and at 0.3 m; light, dark and green backdrops
      const lines = await pg.evaluate(() => { const E = window.__kontur.S.ents; return [['hvs', E.find(e => e.type === 'pipe' && e.sys === 'hvs').id, 16], ['gvs', E.find(e => e.type === 'pipe' && e.sys === 'gvs').id, 20], ['wire', E.find(e => e.type === 'wire').id, 10]]; });
      for (const [nm, lid, wmm] of lines) {
        await pg.evaluate(id => { const K = window.__kontur; K.selectAndShow(id); K.arState().panel = 'hold'; K.arState().focusT = 0; }, lid);
        await pg.waitForTimeout(1200);
        await pg.evaluate(() => window.__kontur.flowFxFreeze(1.0, 1e6));
        for (const [tag, dist, up] of [['mid', 1800, 500], ['close', 300, 60]]) {
          await view(dist, up, lid);
          const B = await pg.evaluate(BODY, [lid, wmm, ['#ebebe6', '#181a1c', '#3c9a46']]);
          reading.push(`AR ${nm} ${tag}: samples ${B.n}, contrast>=45 on light/dark/green ${Object.values(B.contrast).map(v => (v * 100).toFixed(0) + '%').join('/')}, body covers ${(B.cover * 100).toFixed(0)} %, darkest/median ${(B.darkest * 100).toFixed(0)} %`);
          if (process.env.AR_DEBUG && nm === 'wire') console.log('DIF', tag, JSON.stringify(B.dif['#ebebe6']));
          ok(B.n >= 5, `AR ${nm} ${tag}: the axis of the selected line is on the screen: ${B.n} samples`);
          for (const [bg, v] of Object.entries(B.contrast)) ok(v >= 0.9, `AR ${nm} ${tag}: the line reads against ${bg}: ${(v * 100).toFixed(0)} % of the samples (need 90 %)`);
          ok(B.cover >= 0.9, `AR ${nm} ${tag}: the body covers the axis: ${(B.cover * 100).toFixed(0)} %`);
          ok(B.darkest >= 0.85, `AR ${nm} ${tag}: no dark marks along the axis: the darkest sample is ${(B.darkest * 100).toFixed(0)} % of the median`);
          await pg.screenshot({ path: path.join(H.OUT, `e999-ar-${nm}-${tag}.png`) });
        }
        // the selected line is lighter than the rest of its path
        if (nm !== 'wire') {
          const sc = await pg.evaluate(id => { const K = window.__kontur, P = K.flowFxState.path, o = P.ids.find(x => x !== id); const lum = i => { let r = 0; K.V3.objs.get(i).obj.traverse(m => { if (m.isMesh && m.userData.base && m.material.color) r = 0.3 * m.material.color.r + 0.59 * m.material.color.g + 0.11 * m.material.color.b; }); return r; }; return [lum(id), o ? lum(o) : 0]; }, lid);
          ok(sc[0] > sc[1] * 1.2, `AR ${nm}: the selected line is lighter than the rest of the path: ${sc.map(v => v.toFixed(2))}`);
        }
      }
      await pg.evaluate(() => { const K = window.__kontur; K.S.sel = new Set(); K.flowFxSync(); });
      // the overview of all networks from where the person stands
      await pg.evaluate(() => { const A = window.__kontur.arState(); A.focusT = 0; });
      await H.aim(pg, [2.2, 1.0, -2.0], [0.4, 1.5, 1.2]);
      await pg.waitForTimeout(900);
      {
        const M = await pg.evaluate(MEASURE, [true]);
        reading.push(`AR overview: lit>150 ${(M.strong * 100).toFixed(2)} %, covered ${(M.any * 100).toFixed(1)} %`);
        ok(M.strong < 0.04, `AR overview: no whiteout: ${(M.strong * 100).toFixed(2)} %`);
        await pg.screenshot({ path: path.join(H.OUT, 'e999-ar-overview.png') });
      }
      // the mode switches the light without a rebuild: the same materials, only the shared uniforms change when the renderer draws
      const sw = await pg.evaluate(() => {
        const K = window.__kontur, F = K.flowFxState, A = K.arState(), m = F.glows[0].pts.material, u = m.uniforms, a = u.uAR.value;
        F.external = false;
        A.r.render(A.scene, A.cam);
        const off = { ar: u.uAR.value, minPx: u.uMinPx.value, near: u.uNear.value, same: F.glows[0].pts.material === m };
        F.external = true;
        A.r.render(A.scene, A.cam);
        return { a, off, back: u.uAR.value };
      });
      ok(sw.off.ar === 1 && sw.off.minPx < 5 && sw.off.near > 60 && sw.off.same && sw.back === sw.a && sw.a > 1, 'the light of AR is a uniform: ' + JSON.stringify(sw));
      // leaving AR gives the 3D light back (the same materials, the uniform is set by the renderer that draws)
      await pg.evaluate(() => document.querySelector('[data-ar="exit"]').click());
      await pg.waitForTimeout(1200);
      await t.close();
      cur = null;
    }
    console.log(reading.join('\n'));
    if (fails.length) throw new Error(fails.join(' | '));
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL 999-flow-glow-smooth-browser');
    console.log('ERR', e && e.message);
    if (cur) try { await cur.close(); } catch (e2) {}
    process.exitCode = 1;
  }
})();
