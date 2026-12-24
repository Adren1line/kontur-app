// ct1: the frame of a plasterboard ceiling in the engineering view of a room 6 x 4 m with partitions (the scene of the test 1272), П113 and П112, the gaps 100 and 450. The limit of the owner
// (2026-12-24): the room near — up to 90 thousand triangles sent to the video card (it was 1.0 million); three stages of the small parts by the distance: the models near, the silhouettes from
// 9 m, nothing from 30 m, never two stages of one part together; the window of the ceiling («Каркас») shows the near stage only. Pictures tests/out/ct1-*.png (look at them).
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
      const k = window.__kontur,
        P = k.P;
      k.S.ents.length = 0;
      const W = (ax, ay, bx, by) => k.addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 125, h: 2700, z: 0, wt: 'wt_c112', layer: 'Стены' });
      W(0, 0, 6000, 0);
      W(6000, 0, 6000, 4000);
      W(6000, 4000, 0, 4000);
      W(0, 4000, 0, 0);
      W(2500, 0, 2500, 2400);
      W(2500, 2400, 4200, 2400);
      const box = (x, y, w, h) => [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)];
      window.__c = k.addEnt({ type: 'ceil', kind: 'gkl', pts: box(70, 70, 5860, 3860), z: 2600, gap: 100, sys: 'П113', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' });
      window.__set = (sys, gap) => {
        Object.assign(window.__c, { sys, gap });
        k.S.x.cats3 = Object.fromEntries(['gkl', 'ins', 'tape', 'struct', 'finish', 'open', 'ceil', 'slab', 'mep', 'furn', 'other'].map(k => [k, 'off']));
        k.S.x.top = {};
        k.changed();
      };
      window.__set('П113', 100);
      k.setView('3d');
    });
    const ids = ['gp-pp-60x27', 'gp-ps-75x50', 'gp-hanger-u', 'gp-crab-pp', 'gp-pn-75x40', 'gp-pn-28x27', 'gp-clamp-hanger', 'gp-rod-eye', 'gp-cross-2l', 'gp-fasteners'];
    for (let i = 0; i < 40; i++) {
      const left = await K(ids => {
        const k = window.__kontur;
        for (const [sys, gap] of [['П113', 100], ['П112', 450]]) k.XT.ceil.parts3({ ...window.__c, sys, gap });
        return ids.filter(i => !k.libModelReady(i));
      }, ids);
      if (!left.length) break;
      ok(i < 39, 'models are not loaded: ' + left);
      await pg.waitForTimeout(1000);
    }
    await K(() => {
      const r = window.__kontur.V3.r,
        ro = r.render.bind(r);
      r.info.autoReset = false;
      r.render = (s, c) => {
        r.info.reset();
        const by = {};
        s.traverse(m => {
          if (!m.isMesh || !m.userData.lodQ) return;
          for (let p = m; p; p = p.parent) if (!p.visible) return;
          const k = m.userData.lodQ.k.replace(',h', '') + '|' + m.userData.part;
          (by[k] = by[k] || new Set()).add(m.userData.lod);
        });
        const x = ro(s, c);
        window.__ri = { tris: r.info.render.triangles, calls: r.info.render.calls, n: 0, m: 0, both: [] };
        for (const [k, v] of Object.entries(by)) {
          if (v.has('n')) window.__ri.n++;
          if (v.has('m')) window.__ri.m++;
          if (v.size > 1) window.__ri.both.push(k);
        }
        return x;
      };
    });
    const look = async (t, az, el, d, name) => {
      await K(
        ([t, az, el, d]) => {
          const k = window.__kontur,
            V = k.V3,
            T = new THREE.Vector3(...t),
            D = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
          V.ctl.target.copy(T);
          V.cam.position.copy(T).addScaledVector(D, d);
          V.cam.lookAt(T);
          V.cam.updateProjectionMatrix();
          V.ctl.update();
          V.ctl.dispatchEvent({ type: 'change' });
          k.req3();
        },
        [t, az, el, d]
      );
      await pg.waitForTimeout(1500);
      if (name) await pg.screenshot({ path: path.join(A.OUT, 'ct1-' + name + '.png') });
      return K(() => window.__ri);
    };
    const C = [3000, 2000, 1500];
    for (const [sys, gap, tag] of [['П113', 100, 'p113-100'], ['П112', 100, 'p112-100'], ['П113', 450, 'p113-450'], ['П112', 450, 'p112-450']]) {
      await K(([s, g]) => window.__set(s, g), [sys, gap]);
      await pg.waitForTimeout(3500);
      const near = await look(C, 0.4, 0.5, 3500, 'room-' + tag);
      const node = await look([1320, 1570, 2630], 0.5, 0.6, 520, 'node-top-' + tag);
      await look([1320, 1570, 2630], 0.5, -0.5, 520, 'node-low-' + tag);
      const mid = await look(C, 0.4, 0.5, 9000);
      const far = await look(C, 0.4, 0.5, 30000);
      console.log(tag, 'near', near.tris, near.calls, 'node', node.tris, 'middle', mid.tris, mid.n, mid.m, 'far', far.tris);
      ok(near.tris < 90000 && near.n > 5, tag + ': the room near: ' + near.tris);
      ok(mid.m > 5 && mid.tris < 40000, tag + ': the silhouettes in the middle zone: ' + JSON.stringify(mid));
      ok(far.n === 0 && far.m === 0, tag + ': nothing small from afar');
      for (const r of [near, node, mid]) ok(!r.both.length, tag + ': two stages of one part together: ' + r.both.slice(0, 3));
    }
    // ct2: the hanger that fell on a connector (3750 from the edge) stands beside it — look at the pictures ct1-hang-*.png
    for (const [sys, gap, tag] of [['П113', 100, 'p113-100'], ['П112', 450, 'p112-450']]) {
      await K(([s, g]) => window.__set(s, g), [sys, gap]);
      await pg.waitForTimeout(3500);
      await look([3780, 1570, 2650], 0.5, 0.6, 620, 'hang-' + tag);
    }
    // the preview of the ceiling (the exploded window): the group as it is built shows no middle stage
    const pv = await K(() => {
      const g = window.__kontur.XT.ceil.parts3(window.__c);
      let m = 0,
        n = 0;
      g.traverse(o => (o.isMesh || o.isLineSegments) && o.visible && (o.userData.lod === 'm' ? m++ : n++));
      return { m, n };
    });
    ok(pv.m === 0 && pv.n > 10, 'a preview shows the near stage only: ' + JSON.stringify(pv));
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
