// sp1 in a real browser (playwright): the spots as models of the library in a room with a plasterboard ceiling (the frame П113) and a stretch one. Pictures tests/out/sp1-*.png
// (look at them): a recessed spot from below (the rim, the anti-glare cone, the lens in the depth) and from above among the profiles, the crabs and the hangers (the radiator, the
// clamps on the sheet, the lead, the driver), a spot next to a profile turned clear of it, the surface cylinder, the hidden spot in the film and its brackets under the slab.
// Checked: no page errors, three stages by the distance (never two together), the limit of triangles of a spot.
// @timeout 600
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1200, 800, { theme: 'mac', scene: 'villa' });
    const K = (f, a) => pg.evaluate(f, a);
    await K(() => {
      const k = window.__kontur,
        P = k.P;
      k.S.ents.length = 0;
      const W = (ax, ay, bx, by) => k.addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 125, h: 2900, z: 0, wt: 'wt_c112', layer: 'Стены' });
      W(0, 0, 6000, 0);
      W(6000, 0, 6000, 3000);
      W(6000, 3000, 0, 3000);
      W(0, 3000, 0, 0);
      W(3000, 0, 3000, 3000);
      const box = (x, y, w, h) => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)];
      window.__g = k.addEnt({ type: 'ceil', kind: 'gkl', pts: box(70, 70, 2860, 2860), z: 2600, gap: 150, sys: 'П113', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' });
      k.addEnt({ type: 'ceil', kind: 'stretch', str: { col: '#f2f1ec' }, pts: box(3070, 70, 2860, 2860), z: 2600, gap: 120, layer: 'Потолки' });
      const D = (kind, x, y, o) => k.addEnt({ type: 'dev', kind, p: P(x, y), rot: 0, z: 2600, group: 1, layer: 'Электрика', ...(o || {}) });
      // the profiles: bearing x = 320 + 500 n, base y = 570 + 1000 n
      window.__spot = D('lspot', 1070, 1070);
      D('lspotS', 1570, 1070);
      D('lspot', 1220, 2100); // 100 mm from a bearing profile: turned
      D('lspot', 2070, 1070, { lc: { dia: 110, cut: 95, col: '#22262b', refl: 'gold' } });
      D('lspotS', 2070, 2070, { lc: { dia: 60, h: 180, col: '#1c1c1c', refl: 'white' } });
      D('lspotH', 4500, 1500);
      D('lspot', 4000, 1500);
      D('lspotS', 5000, 1500);
      window.__cats = on => {
        k.S.x.cats3 = on ? { tape: 'off', finish: 'off' } : {};
        k.S.x.top = {};
        k.changed();
      };
      k.changed();
      k.setView('3d');
    });
    const ids = ['gp-pp-60x27', 'gp-hanger-u', 'gp-crab-pp', 'gp-pn-28x27', 'gp-fasteners', 'spot-recessed-85', 'spot-surface-80', 'spot-hidden-105'];
    for (let i = 0; i < 40; i++) {
      const left = await K(ids => {
        const k = window.__kontur;
        k.XT.ceil.parts3({ ...window.__g });
        return ids.filter(i => !k.libModelReady(i));
      }, ids);
      if (!left.length) break;
      ok(i < 39, 'models are not loaded: ' + left);
      await pg.waitForTimeout(1000);
    }
    await K(() => window.__kontur.changed());
    await pg.waitForTimeout(5000);
    const look = async (t, az, el, d, name) => {
      await K(
        ([t, az, el, d]) => {
          const k = window.__kontur,
            V = k.V3,
            T = new THREE.Vector3(...t),
            D = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
          V.ctl.target.copy(T);
          V.cam.position.copy(T).addScaledVector(D, d);
          V.cam.near = 5;
          V.cam.lookAt(T);
          V.cam.updateProjectionMatrix();
          V.ctl.update();
          V.ctl.dispatchEvent({ type: 'change' });
          k.req3();
        },
        [t, az, el, d]
      );
      await pg.waitForTimeout(1500);
      if (name) await pg.screenshot({ path: path.join(A.OUT, 'sp1-' + name + '.png'), clip: { x: 64, y: 96, width: 1136, height: 614 } });
    };
    /** The stages of the spot that are on show and their triangles. */
    const stages = () =>
      K(() => {
        const k = window.__kontur,
          o = k.V3.objs.get(window.__spot.id).obj,
          r = { n: 0, m: 0, far: 0 };
        o.traverse(m => {
          if (!m.isMesh || !m.visible || !m.userData.lodQ) return;
          const t = m.geometry.attributes.position.count / 3;
          if (m.userData.lod === 'n') r.n += t;
          else if (/far/.test(m.userData.lodQ.k)) r.far += t;
          else r.m += t;
        });
        return r;
      });
    // from below
    await look([1070, 1070, 2600], 0.5, -1.0, 380, 'lspot-low');
    const near = await stages();
    ok(near.n > 2000 && near.n <= 3000 && !near.m && !near.far, 'near: the model only, up to 3000 triangles: ' + JSON.stringify(near));
    await look([1070, 1070, 2600], 0.5, -0.45, 420, 'lspot-low-side');
    await look([1570, 1070, 2550], 0.5, -0.6, 520, 'lspotS-low');
    await look([4500, 1500, 2600], 0.5, -0.9, 420, 'lspotH-low');
    await look([2070, 1600, 2580], 0.3, -0.5, 1300, 'variants-low');
    await look([1500, 1500, 2600], 0.4, -0.45, 3500, 'room-low');
    await look([1070, 1070, 2600], 0.4, -0.45, 9000);
    const mid = await stages();
    ok(!mid.n && mid.m > 100 && mid.m <= 300 && !mid.far, 'the middle stage alone: ' + JSON.stringify(mid));
    await look([1070, 1070, 2600], 0.4, -0.45, 60000);
    const far = await stages();
    ok(!far.n && !far.m && far.far > 0 && far.far <= 80, 'the far stage alone: ' + JSON.stringify(far));
    // from above, the detailed ceiling: the frame, the sheets
    await K(() => window.__cats(true));
    await pg.waitForTimeout(4000);
    await look([1070, 1070, 2640], 0.5, 0.5, 560, 'lspot-top');
    await look([1070, 1070, 2625], 0.9, 0.35, 260, 'lspot-clamp');
    await look([1150, 1800, 2640], 0.2, 0.75, 1100, 'lspot-profile-top');
    await look([1220, 2100, 2630], 0.1, 0.9, 420, 'lspot-turned');
    await look([4500, 1500, 2640], 0.5, 0.45, 520, 'lspotH-top');
    await look([4000, 1500, 2640], 0.5, 0.45, 520, 'lspot-stretch-top');
    await look([1570, 1070, 2560], 0.5, 0.3, 520, 'lspotS-top');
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
