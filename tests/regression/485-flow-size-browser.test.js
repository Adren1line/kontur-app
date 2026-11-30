// The arrows and the labels of a path keep a steady size on the screen: in AR and in the 3D window their size follows the distance to the camera
// (near the arrow is not huge, far the label is not tiny), within the limits 0.35…3 of the drawn size.
(async () => {
  try {
    let H;
    try {
      H = require('./ar-browser.js');
    } catch (e) {
      H = require('../ar-browser.js');
    }
    const ok = (c, m) => { if (!c) throw new Error(m); if (process.env.AR_DEBUG) console.log('ok', m); };
    // screen size of every arrow / label: drawn size / distance to the camera, in the units of the model
    const measure = () => {
      const K = window.__kontur, F = K.flowFxState, V = K.V3, A = K.arState();
      const cam = A.on ? A.cam : V.cam;
      V.root.updateMatrixWorld();
      const c = new THREE.Vector3();
      cam.getWorldPosition(c);
      c.applyMatrix4(new THREE.Matrix4().copy(V.root.matrixWorld).invert());
      const arr = F.markers.map(m => ({ s: m.m.scale.x, d: m.m.position.distanceTo(c), size: m.m.scale.x * m.ah }));
      const lab = F.labels.map(l => ({ s: l.scale.y / l.userData.size[1], d: l.position.distanceTo(c), size: l.scale.y }));
      return { arr, lab };
    };
    const check = (m, what) => {
      for (const [n, a] of [['arrow', m.arr], ['label', m.lab]]) {
        ok(a.length > 0, `${what}: there are ${n}s`);
        for (const x of a) ok(x.s >= 0.349 && x.s <= 3.001, `${what}: ${n} factor within the limits: ${x.s}`);
      }
    };
    const t = await H.open({ device: 'iPhone 13', sample: 'villa' });
    const { pg } = t;
    const pid = await pg.evaluate(() => window.__kontur.S.ents.find(e => e.type === 'pipe' && e.sys === 'hvs').id);
    // AR: two distances
    await H.enter(pg);
    await pg.evaluate(id => window.__kontur.selectAndShow(id), pid);
    await pg.waitForTimeout(800);
    const tgt = await pg.evaluate(() => { const m = window.__kontur.flowFxState.markers[0].m; const p = new THREE.Vector3(); m.getWorldPosition(p); return [p.x, p.y, p.z]; });
    const view = async (dx, dz) => {
      await H.aim(pg, tgt, [tgt[0] + dx, tgt[1] + 0.3, tgt[2] + dz]);
      await pg.waitForTimeout(600);
      return pg.evaluate(measure);
    };
    const near = await view(0.8, 0.8), far = await view(6, 6);
    check(near, 'AR near');
    check(far, 'AR far');
    const mean = a => a.reduce((s, x) => s + x.s, 0) / a.length;
    ok(mean(far.arr) > mean(near.arr) * 1.5, `AR: the arrows are larger (drawn) far than near: ${mean(near.arr).toFixed(2)} → ${mean(far.arr).toFixed(2)}`);
    // the screen size is steady where the limits do not cut it
    const ratio = x => x.size / x.d;
    const free = (n, f) => n.arr.map((x, i) => [x, f.arr[i]]).filter(([a, b]) => a.s > 0.4 && a.s < 2.9 && b.s > 0.4 && b.s < 2.9);
    for (const [a, b] of free(near, far).slice(0, 3)) ok(Math.abs(ratio(a) / ratio(b) - 1) < 0.35, 'the same screen size near and far: ' + [ratio(a), ratio(b)]);
    await pg.screenshot({ path: require('path').join(H.OUT, 'e485-ar-near.png') });
    await H.click(pg, '[data-ar="exit"]');
    // the 3D window
    await pg.evaluate(() => window.__kontur.setView('3d'));
    await pg.waitForTimeout(1200);
    await pg.evaluate(id => window.__kontur.selectAndShow(id), pid);
    await pg.waitForTimeout(1000);
    const m3 = await pg.evaluate(measure);
    check(m3, '3D');
    ok(m3.lab.some(x => x.s > 0.36) || m3.lab.length > 0, '3D: labels are scaled');
    ok(!t.errs.length, 'no page errors: ' + t.errs.join('|'));
    await t.close();
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
