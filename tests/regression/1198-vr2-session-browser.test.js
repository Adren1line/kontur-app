// VR in a headset (Quest 3), the WebXR emulated by a stub: the «Войти в VR» button is shown only where immersive-vr is supported,
// the session asks for the local-floor space, the teleport lands on the floor only (a wall, a ceiling, the floor of another level are refused),
// the snap turn is 30°, the panel buttons work, the exit gives the model back; the AR of a phone is not touched.
// @timeout 240
(async () => {
  try {
    let H;
    try { H = require('./ar-browser.js'); } catch (e) { H = require('../ar-browser.js'); }
    const ok = (c, m) => { if (!c) throw new Error(m); if (process.env.AR_DEBUG) console.log('ok', m); };
    const stub = sup => `(() => {
      window.__xrReq = []; window.__xrOpts = null; window.__xrEnded = 0;
      const xr = {
        isSessionSupported: async m => ${sup} && m === 'immersive-vr',
        requestSession: async (m, o) => {
          window.__xrOpts = { m, o };
          const s = new EventTarget();
          s.inputSources = []; s.renderState = {};
          s.updateRenderState = () => {};
          s.requestReferenceSpace = async t => { window.__xrReq.push(t); return {}; };
          s.requestAnimationFrame = cb => setTimeout(() => cb(performance.now(), { getViewerPose: () => null, getPose: () => null }), 16);
          s.cancelAnimationFrame = () => {};
          s.end = async () => { window.__xrEnded++; s.dispatchEvent(new Event('end')); };
          return s;
        }
      };
      Object.defineProperty(navigator, 'xr', { value: xr, configurable: true });
      for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (C) C.prototype.makeXRCompatible = async function () {};
      window.XRWebGLLayer = class { constructor() { this.framebuffer = null; this.framebufferWidth = 64; this.framebufferHeight = 64; } };
    })()`;
    // 1) no VR in the browser: the button is hidden
    {
      const t = await H.open({ viewport: { width: 1200, height: 800 }, sample: 'villa', init: stub(false) });
      const { pg } = t;
      await pg.waitForTimeout(500);
      const v = await pg.evaluate(async () => { await window.__kontur.vrRefreshButton(); const b = document.getElementById('bVR'); return !b || b.hidden || b.offsetParent === null; });
      ok(v, 'the button is hidden without immersive-vr');
      await pg.evaluate(() => window.__kontur.vrStart());
      ok(await pg.evaluate(() => !window.__kontur.vrState().on && !window.__xrOpts), 'no session is asked for');
      await t.close();
    }
    // 2) VR supported: the button, the session, the teleport, the turn, the panel, the exit
    {
      const t = await H.open({ viewport: { width: 1200, height: 800 }, sample: 'villa', init: stub(true) });
      const { pg } = t;
      await pg.waitForTimeout(500);
      ok(await pg.evaluate(async () => { await window.__kontur.vrRefreshButton(); const b = document.getElementById('bVR'); return !!b && !b.hidden; }), 'the button exists and is not hidden');
      const parent0 = 'Scene';
      await pg.evaluate(() => document.getElementById('bVR').click());
      await pg.waitForFunction(() => window.__kontur.vrState().on, null, { timeout: 120000 });
      const s = await pg.evaluate(() => ({ req: window.__xrReq, o: window.__xrOpts, ref: window.__kontur.vrState().refType, card: !!document.getElementById('vrView'), lite: window.__kontur.meshState.lite, fy: window.__kontur.vrState().floorY, dp: window.__kontur.vrState().dolly.position.toArray() }));
      ok(s.o.m === 'immersive-vr' && s.o.o.requiredFeatures.includes('local-floor'), 'immersive-vr with local-floor: ' + JSON.stringify(s.o));
      ok(s.req.includes('local-floor') && s.ref === 'local-floor', 'the reference space is local-floor: ' + JSON.stringify(s.req));
      ok(s.card && s.lite === true, 'the page card and the light mesh mode');
      ok(Math.abs(s.dp[1] - s.fy) < 1e-6, 'the user stands on the floor mark of the level: ' + JSON.stringify(s));
      // the arc: synthetic scene (floor, wall, ceiling, floor of the level above) — deterministic
      const r = await pg.evaluate(() => {
        const K = window.__kontur, fy = K.vrState().floorY;
        const mk = (g, x, y, z) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); m.position.set(x, y, z); m.updateMatrixWorld(true); return m; };
        const floor = mk(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), 0, fy, 0);
        const ceil = mk(new THREE.PlaneGeometry(40, 40).rotateX(Math.PI / 2), 0, fy + 2.7, 0);
        const wall = mk(new THREE.PlaneGeometry(40, 10), 0, fy + 1, -3);
        const up = mk(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), 0, fy + 3.0, 0);
        const o = [0, fy + 1.4, 0];
        const aF = K.vrAim(o, [0, -0.2, 1], { pick: [floor, wall, ceil] });
        const aW = K.vrAim(o, [0, 0.05, -1], { pick: [floor, wall, ceil] });
        const aC = K.vrAim(o, [0, 1, 0.1], { pick: [floor, wall, ceil] });
        const aL = K.vrAim([0, fy + 4, 0], [0, -1, 0.1], { pick: [up] });
        const aE = K.vrAim(o, [0, -0.1, 1], { pick: [] });
        return { aF: [aF.ok, aF.p, aF.why], aW: [aW.ok, aW.why], aC: [aC.ok, aC.why], aL: [aL.ok, aL.why], aE: [aE.ok, aE.p] };
      });
      ok(r.aF[0] && Math.abs(r.aF[1][1]) < 5 && r.aF[1][2] > 0, 'the arc lands on the floor: ' + JSON.stringify(r.aF));
      ok(!r.aW[0] && r.aW[1] === 'wall', 'a wall does not take the teleport: ' + JSON.stringify(r.aW));
      ok(!r.aC[0] && r.aC[1] === 'ceiling', 'a ceiling does not take the teleport: ' + JSON.stringify(r.aC));
      ok(!r.aL[0] && r.aL[1] === 'level', 'the floor of another level does not take it: ' + JSON.stringify(r.aL));
      ok(r.aE[0], 'no slab: the level mark is the floor: ' + JSON.stringify(r.aE));
      // the teleport moves the dolly (the reference space) to the point; the turn is 30°
      const m = await pg.evaluate(() => {
        const K = window.__kontur, st = K.vrState();
        const p = [st.dolly.position.x + 2, st.floorY, st.dolly.position.z - 1];
        K.vrTeleport(p);
        const a = st.dolly.position.toArray();
        const y0 = st.dolly.rotation.y;
        K.vrTurn(30);
        return { a, p, dy: ((st.dolly.rotation.y - y0) * 180) / Math.PI };
      });
      ok(Math.hypot(m.a[0] - m.p[0], m.a[2] - m.p[2]) < 0.02 && Math.abs(m.a[1] - m.p[1]) < 1e-6, 'teleported to the point: ' + JSON.stringify(m));
      ok(Math.abs(m.dy - 30) < 1e-6, 'the snap turn is 30°: ' + m.dy);
      // the panel: levels, modes, the exit
      const pn = await pg.evaluate(() => {
        const K = window.__kontur, rows = K.vrPanelModel().rows;
        const ids = rows.filter(r => r.id).map(r => r.id);
        const x0 = K.V3.xray;
        K.vrPress('xray');
        const x1 = K.V3.xray;
        K.vrPress('xray');
        return { ids, toggled: x0 !== x1 };
      });
      ok(pn.ids.some(i => i.startsWith('lv:')) && pn.ids.includes('xray') && pn.ids.includes('nets') && pn.ids.includes('exit') && pn.ids.some(i => i.startsWith('grp:')), 'panel buttons: ' + pn.ids.join());
      ok(pn.toggled, 'the x-ray button works');
      // AR cannot start over VR
      await pg.evaluate(() => window.__kontur.arStart());
      ok(await pg.evaluate(() => !window.__kontur.arState().on && !document.getElementById('arView')), 'AR does not start during VR');
      await pg.screenshot({ path: H.OUT + '/vr-session.png' });
      await pg.evaluate(() => window.__kontur.vrPress('exit'));
      await pg.waitForTimeout(300);
      const e = await pg.evaluate(() => ({ on: window.__kontur.vrState().on, ended: window.__xrEnded, card: !!document.getElementById('vrView'), par: window.__kontur.V3.root.parent && window.__kontur.V3.root.parent.type, lite: window.__kontur.meshState.lite }));
      ok(!e.on && e.ended === 1 && !e.card && e.par === parent0, 'the exit ends the session and gives the model back: ' + JSON.stringify(e));
      ok(!t.errs.length, 'no page errors: ' + t.errs.join('|'));
      await t.close();
    }
    console.log('ALL OK');
  } catch (e) { console.log('ERR ' + (e.stack || e)); process.exit(1); }
})();
