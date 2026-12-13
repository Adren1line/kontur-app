// lod2: the near zone of the small parts follows their SIZE ON THE SCREEN (view3d/scene.js lodFrame / lodReach, LOD_PX), not a fixed distance.
// In the window 1440x900 with the 45° lens a small fitting (a cell up to 120 mm) is drawn up to about 4 m, a bigger part farther;
// a taller window, a narrower lens and a closer orthographic camera show the cells from farther / always; the density of the screen
// and the pixel ratio of the drawing buffer count; the border has a hysteresis. Pictures tests/out/lod2-size-*.png.
// @timeout 600
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1440, 900, { theme: 'mac', scene: 'villa' });
    const K = (f, a) => pg.evaluate(f, a);
    await K(() => {
      const k = window.__kontur;
      k.S.ents.length = 0;
      const t = k.cwCreate([{ a: k.P(0, 300), b: k.P(1200, 300) }], 'tumba', x => ((x.layer = 'Мебель'), k.addEnt(x)));
      t.cfg.drawer = 'tandembox';
      k.changed();
      k.setView('3d');
    });
    await pg.waitForFunction(() => {
      const k = window.__kontur;
      return k.V3.objs && k.V3.objs.size > 0 && !(k.perf.sync3DBusy && k.perf.sync3DBusy());
    }, null, { timeout: 300000 });
    await pg.waitForTimeout(4000);
    // the cell of hardware that is the smallest class (a sphere up to 120 mm) and the biggest one
    const cells = await K(() => {
      const V = window.__kontur.V3,
        L = [];
      V.scene.traverse(m => {
        if (!m.isMesh || !m.userData.lodC || m.userData.edge || !m.userData.hw) return;
        m.geometry.computeBoundingSphere();
        m.updateWorldMatrix(true, false);
        const c = m.geometry.boundingSphere.center.clone().applyMatrix4(m.matrixWorld);
        L.push({ r: m.geometry.boundingSphere.radius, s: m.userData.lodS || 0, c: [c.x, c.y, c.z], i: L.length });
      });
      window.__cells = [];
      let i = 0;
      V.scene.traverse(m => {
        if (m.isMesh && m.userData.lodC && !m.userData.edge && m.userData.hw) window.__cells[i++] = m;
      });
      return L;
    });
    ok(cells.length > 4, 'the cabinet has cells of hardware: ' + cells.length);
    const small = cells.filter(c => c.s && c.s <= 120).sort((a, b) => a.s - b.s)[0];
    const big = cells.filter(c => c.s >= 300).sort((a, b) => b.s - a.s)[0];
    console.log('cells', cells.length, 'small', small && [small.r, small.s], 'big', big && [big.r, big.s]);
    ok(small, 'a small cell (up to 120 mm) exists: ' + cells.map(c => Math.round(c.s)).sort((a, b) => a - b).join(','));
    const reach = (c, hyst) => K(([r, s, hyst]) => window.__kontur.V3.lodReach(r, window.__kontur.V3.lodFrame(), hyst, s), [c.r, c.s, hyst || 1]);
    const place = async (cell, d) => {
      await K(([cell, d]) => {
        const k = window.__kontur,
          V = k.V3,
          m = window.__cells[cell.i],
          [x, y, z] = cell.c,
          r = cell.r;
        const dir = new THREE.Vector3(-0.6, -0.7, 0.38).normalize();
        V.ctl.target.set(x, y, z);
        V.cam.position.set(x, y, z).addScaledVector(dir, d + r);
        V.cam.lookAt(x, y, z);
        V.cam.updateProjectionMatrix();
        V.ctl.update();
        V.ctl.dispatchEvent({ type: 'change' });
        k.req3();
      }, [cell, d]);
      await pg.waitForTimeout(500);
      return K(i => window.__cells[i].visible, cell.i);
    };
    const r0 = await reach(small);
    console.log('reach of a small cell at 1440x900', r0);
    ok(r0 > 3600 && r0 < 4600, 'a small fitting: about 4 m at 1440x900 and 45°: ' + r0);
    ok((await place(small, r0 * 0.9)) === true, 'small cell drawn at 0.9 of its reach');
    ok((await place(small, r0 * 1.3)) === false, 'small cell hidden at 1.3');
    if (big) {
      const rb = await reach(big);
      ok(rb > r0 * 1.8, 'a bigger part is seen farther: ' + rb + ' > ' + r0);
      ok((await place(big, rb * 0.9)) === true, 'big cell drawn at 0.9 of its reach');
    }
    // a taller window: more pixels for the same size, the cell appears from farther
    await place(small, r0 * 1.4);
    ok((await K(i => window.__cells[i].visible, small.i)) === false, 'at 1.4 of the reach the cell is hidden');
    await pg.setViewportSize({ width: 1440, height: 1800 });
    await pg.waitForTimeout(2500);
    await K(() => window.__kontur.req3());
    await pg.waitForTimeout(800);
    const r1 = await reach(small);
    console.log('reach at 1440x1800', r1);
    ok(r1 > r0 * 1.7 && r1 < r0 * 2.3, 'a window twice as high: twice the reach: ' + r1 + ' / ' + r0);
    ok((await K(i => window.__cells[i].visible, small.i)) === true, 'the taller window shows the cell that was hidden at the same distance');
    await pg.screenshot({ path: path.join(A.OUT, 'lod2-size-tall.png') });
    await pg.setViewportSize({ width: 1440, height: 900 });
    await pg.waitForTimeout(2500);
    // a narrower lens
    await K(() => {
      const V = window.__kontur.V3;
      window.__fov = V.cam.fov;
      V.cam.fov = 22.5;
      V.cam.updateProjectionMatrix();
    });
    const r2 = await reach(small);
    ok(r2 > r0 * 1.8, 'a lens twice as narrow: about twice the reach: ' + r2 + ' / ' + r0);
    await K(() => {
      const V = window.__kontur.V3;
      V.cam.fov = window.__fov;
      V.cam.updateProjectionMatrix();
    });
    // the density of the screen and the pixel ratio of the buffer: both at 2 — the same reach (CSS pixels), only the density — a coarser buffer
    const rr = await K(([r0, s0]) => {
      const V = window.__kontur.V3,
        pr = V.r.getPixelRatio();
      const dp = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
      Object.defineProperty(window, 'devicePixelRatio', { value: 2, configurable: true });
      V.r.setPixelRatio(2);
      const both = V.lodReach(r0, V.lodFrame(), 1, s0);
      V.r.setPixelRatio(1);
      const coarse = V.lodReach(r0, V.lodFrame(), 1, s0);
      V.r.setPixelRatio(pr);
      if (dp) Object.defineProperty(window, 'devicePixelRatio', dp);
      else delete window.devicePixelRatio;
      return { both, coarse, base: V.lodReach(r0, V.lodFrame(), 1, s0) };
    }, [small.r, small.s]);
    ok(Math.abs(rr.both - rr.base) < 0.02 * rr.base, 'screen density 2 and buffer ratio 2: the same reach: ' + JSON.stringify(rr));
    ok(Math.abs(rr.coarse * 2 - rr.base) < 0.02 * rr.base, 'screen density 2, buffer ratio 1: half of the reach: ' + JSON.stringify(rr));
    // an orthographic camera: the size does not depend on the distance, it depends on the zoom
    const ort = async zoom => {
      await K(zoom => {
        const k = window.__kontur,
          V = k.V3;
        if (!window.__persp) window.__persp = V.cam;
        const el = V.r.domElement,
          a = el.clientWidth / el.clientHeight,
          H = 60000;
        const oc = new THREE.OrthographicCamera((-H * a) / 2, (H * a) / 2, H / 2, -H / 2, 1, 800000);
        oc.up.set(0, 0, 1);
        oc.position.copy(window.__persp.position);
        oc.lookAt(V.ctl.target);
        oc.zoom = zoom;
        oc.updateProjectionMatrix();
        V.cam = oc;
        k.req3();
      }, zoom);
      await pg.waitForTimeout(700);
      return K(i => window.__cells[i].visible, small.i);
    };
    ok((await ort(1)) === false, 'orthographic, the whole plan in the window: a small cell is hidden');
    ok((await ort(30)) === true, 'orthographic, closer (zoom 30): the small cell appears');
    await pg.screenshot({ path: path.join(A.OUT, 'lod2-size-ortho.png') });
    ok((await ort(1)) === false, 'orthographic, away again: hidden');
    await K(() => {
      window.__kontur.V3.cam = window.__persp;
      window.__kontur.req3();
    });
    // the hysteresis border still holds
    ok((await place(small, r0 * 0.9)) === true, 'near again');
    ok((await place(small, r0 * 1.05)) === true, 'at 1.05 it stays drawn (hysteresis)');
    ok((await place(small, r0 * 1.25)) === false, 'at 1.25 it is hidden');
    ok((await place(small, r0 * 1.05)) === false, 'at 1.05 coming back it stays hidden');
    ok(pg.errs.length === 0, 'no page errors: ' + pg.errs.join(' | '));
    await A.stop();
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
    try {
      await A.stop();
    } catch (_) {}
  }
})();
