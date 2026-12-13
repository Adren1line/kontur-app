// lod2: the links of the closed state of a hinge (the arm of the hinge in the group of the door) are hidden while the door is shown open
// (open-anim-3d: userData.animHide); the level of detail (scene.js lodApply, a cell of hardware coming near) must not show them again.
// The kitchen with the fronts open: from far away, then near: no hidden link is drawn, and the arms of the pose are there.
// Pictures tests/out/lod2-anim-*.png.
// @timeout 600
(async () => {
  let env;
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    env = await require(path.join(__dirname, '..', 'regression', '_fa4-setup.js'))();
    const { pg, errs, OUT } = env;
    const kit = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const k = K.addEnt({ type: 'kitchen', runs: [{ a: K.P(4400, 0), b: K.P(6800, 0) }], cfg: K.kit.kitDefaults(), mods: [], layer: 'Кухня' });
      K.kit.kitAutofill(k);
      K.changed();
      K.setView('3d');
      return k.id;
    });
    await pg.waitForFunction(() => {
      const K = window.__kontur;
      return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
    }, null, { timeout: 300000 });
    await pg.waitForTimeout(4000);
    const cam = (d, name) =>
      pg.evaluate(
        ({ d }) => {
          const K = window.__kontur,
            V = K.V3,
            t = new THREE.Vector3(5600, 300, 700),
            dir = new THREE.Vector3(Math.sin(Math.PI + 0.5) * Math.cos(0.3), -Math.cos(Math.PI + 0.5) * Math.cos(0.3), Math.sin(0.3));
          V.ctl.target.copy(t);
          V.cam.position.copy(t).addScaledVector(dir, d);
          V.cam.lookAt(t);
          V.cam.updateProjectionMatrix();
          V.ctl.update();
          V.ctl.dispatchEvent({ type: 'change' });
          K.req3();
        },
        { d }
      );
    await cam(30000);
    await pg.waitForTimeout(1500);
    await pg.evaluate(id => {
      const F = window.__kontur.furnAnim;
      window.__T = 1000;
      F.clock.now = () => window.__T;
      F.toggle(id);
      window.__T = 4000;
      F.pose(id, 4000);
    }, kit);
    await pg.waitForTimeout(500);
    // the cells of hardware come near: the camera goes in
    await cam(1800);
    await pg.waitForTimeout(2500);
    const r = await pg.evaluate(id => {
      const o = window.__kontur.V3.objs.get(id).obj;
      let hid = 0,
        shown = 0,
        dyn = 0,
        cellsNear = 0;
      o.traverse(m => {
        if (m.userData.animHide) {
          hid++;
          for (let p = m; p; p = p.parent) if (!p.visible) return;
          shown++;
        }
        if (m.userData.dyn && m.isMesh) dyn++;
        if (m.userData.lodC && m.userData.lodNear) cellsNear++;
      });
      return { hid, shown, dyn, cellsNear };
    }, kit);
    console.log(JSON.stringify(r));
    await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
    await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'lod2-anim-near.png'), timeout: 120000 });
    ok(r.hid > 0, 'the links of the closed state are marked hidden: ' + r.hid);
    ok(r.shown === 0, 'no hidden link is drawn after the hardware came near: ' + r.shown);
    ok(r.cellsNear > 0, 'the cells of hardware are near: ' + r.cellsNear);
    // closed again: the links of the closed state come back (near)
    await pg.evaluate(id => {
      const F = window.__kontur.furnAnim;
      F.toggle(id);
      window.__T = 8000;
      F.pose(id, 8000);
    }, kit);
    await pg.waitForTimeout(1500);
    const r2 = await pg.evaluate(id => {
      const o = window.__kontur.V3.objs.get(id).obj;
      let hid = 0,
        off = 0;
      o.traverse(m => {
        if (m.userData.animHide) hid++;
        if (m.userData.grp && m.userData.animHide === false && !m.userData.dyn && m.isMesh) off++;
      });
      return { hid, off };
    }, kit);
    console.log(JSON.stringify(r2));
    ok(r2.hid === 0 && r2.off > 0, 'closed: the hide marks are off: ' + JSON.stringify(r2));
    ok(errs.length === 0, 'page errors: ' + errs.join('; '));
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
  } finally {
    if (env) {
      await env.b.close();
      env.srv.close();
    }
  }
})();
