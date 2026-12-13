// lod1 in a real browser (villa): from the general view the hardware and the small model details (screws, legs, hinges, fittings,
// end pieces, clips) are not drawn - a fraction of the triangles and of the draw calls; near a cabinet its screws are drawn in full;
// the border of the near zone (the size on the screen, lod2: view3d/scene.js lodReach) has a hysteresis (no flicker). Pictures tests/out/lod1-*.png.
// @timeout 420
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1440, 900, { theme: 'mac', scene: 'villa' });
    pg.on('dialog', d => d.accept());
    const K = (f, a) => pg.evaluate(f, a);
    await K(() => {
      const k = window.__kontur;
      k.setView('3d');
      k.sync3D(true);
      k.zoomExtents();
    });
    await pg.waitForTimeout(15000);
    const tick = () =>
      K(() => {
        const k = window.__kontur;
        k.V3.ctl.dispatchEvent({ type: 'change' });
        k.req3();
      });
    // the build goes in slices on a software renderer: wait until the number of the objects stands still
    let nobj = -1;
    for (let i = 0; i < 40; i++) {
      const n = await K(() => window.__kontur.V3.objs.size + ':' + window.__kontur.V3.r.info.memory.geometries);
      if (n === nobj) break;
      nobj = n;
      await pg.waitForTimeout(2500);
    }
    await tick();
    await pg.waitForTimeout(2500);
    // the numbers of the frame: visible triangles / meshes, and what the scene would draw with everything near
    const stat = () =>
      K(() => {
        const V = window.__kontur.V3;
        const vis = o => {
          for (let p = o; p; p = p.parent) if (!p.visible) return false;
          return true;
        };
        const tri = m => {
          const g = m.geometry;
          return g.index ? g.index.count / 3 : g.attributes.position ? g.attributes.position.count / 3 : 0;
        };
        let all = 0,
          T = 0,
          C = 0,
          cells = 0,
          cellsOn = 0;
        V.scene.traverse(m => {
          if (!m.isMesh) return;
          const t = tri(m);
          if (!m.userData.edge && V.objs.size) all += t;
          if (vis(m)) {
            T += t;
            C++;
          }
          if (m.userData.lodC) {
            cells++;
            if (vis(m)) cellsOn++;
          }
        });
        return { all, T, C, cells, cellsOn };
      });
    const far = await stat();
    console.log('far', JSON.stringify(far));
    ok(far.cells > 200, 'hardware and details are cut into cells: ' + far.cells);
    ok(far.cellsOn === 0, 'from the general view no hardware cell is drawn: ' + far.cellsOn);
    ok(far.T < 0.45 * far.all, 'the general view draws less than 45% of all triangles: ' + far.T + ' of ' + far.all);
    ok(far.T < 2400000, 'the general view of the villa: under 2.4 M triangles: ' + far.T);
    const shot = f => pg.screenshot({ path: path.join(A.OUT, f) });
    await shot('lod1-far.png');
    // near a cabinet: its own screws and legs are drawn, the others far away are not
    const near = await K(() => {
      const k = window.__kontur,
        V = k.V3;
      let best = null;
      V.scene.traverse(m => {
        if (!m.isMesh || !m.userData.lodC || m.userData.edge || !m.userData.hw) return;
        m.geometry.computeBoundingSphere();
        const n = m.geometry.attributes.position.count;
        if (!best || n > best.n) best = { m, n };
      });
      const m = best.m;
      m.updateWorldMatrix(true, false);
      const c = m.geometry.boundingSphere.center.clone().applyMatrix4(m.matrixWorld);
      const r = m.geometry.boundingSphere.radius;
      window.__lodM = m;
      window.__lodC = [c.x, c.y, c.z, r, m.userData.lodS];
      return { c: [c.x, c.y, c.z], r, tag: m.userData.part };
    });
    const place = d =>
      K(d => {
        const k = window.__kontur,
          V = k.V3,
          [x, y, z, r] = window.__lodC;
        V.cam.position.set(x - (d + r) * 0.6, y - (d + r) * 0.7, z + (d + r) * 0.38);
        // a point at the distance d + r from the centre
        const p = V.cam.position,
          L = Math.hypot(p.x - x, p.y - y, p.z - z),
          s = (d + r) / L;
        p.set(x + (p.x - x) * s, y + (p.y - y) * s, z + (p.z - z) * s);
        V.ctl.target.set(x, y, z);
        V.cam.lookAt(x, y, z);
        V.ctl.update();
        V.ctl.dispatchEvent({ type: 'change' });
        return window.__lodM.visible;
      }, d);
    // the near border of this cell: where its size on the screen falls to LOD_PX (lod2), measured to the surface of its sphere
    const dist = await K(() => {
      const V = window.__kontur.V3;
      return V.lodReach(window.__lodC[3], V.lodFrame(), 1, window.__lodC[4]);
    });
    console.log('reach', dist);
    ok(dist > 3000 && dist < 12000, 'the border of a small cell at 1440x900 is a few metres: ' + dist);
    ok((await place(dist * 0.9)) === true, 'at 0.9 of the near border the cell is drawn');
    await pg.waitForTimeout(300);
    const nearStat = await stat();
    console.log('near', JSON.stringify(nearStat), near.tag);
    ok(nearStat.cellsOn >= 1 && nearStat.cellsOn < nearStat.cells / 2, 'near the cabinet only the cells around it are drawn: ' + nearStat.cellsOn + ' of ' + nearStat.cells);
    await K(() => window.__kontur.req3());
    await pg.waitForTimeout(500);
    await shot('lod1-near.png');
    // hysteresis: out to 1.05 - still drawn (it was near); out to 1.25 - gone; back to 1.05 - still gone; in to 0.95 - drawn again
    ok((await place(dist * 1.05)) === true, 'at 1.05 the cell that was near stays drawn (hysteresis)');
    ok((await place(dist * 1.25)) === false, 'at 1.25 the cell is hidden');
    ok((await place(dist * 1.05)) === false, 'at 1.05 coming back the hidden cell stays hidden (hysteresis)');
    ok((await place(dist * 0.9)) === true, 'at 0.9 the cell is drawn again');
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
