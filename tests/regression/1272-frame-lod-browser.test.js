// lod2: the frame of the plasterboard (the test project: a room 6 x 4 m, partitions С 112 on the studs, a one-level frame ceiling П113)
// in the engineering view («Состав»: the sheets are off). The frame parts follow the level of detail: the connectors, the hangers and
// the rods (crab, clamp, hanger U, rod with an eye) are drawn only near, the profiles from afar are plain boxes (12 triangles a bar);
// near they are the section of the model. The far view draws a small fraction of the near triangles. Pictures tests/out/lod2-frame-*.png.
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
      k.addEnt({ type: 'ceil', kind: 'gkl', pts: box(70, 70, 5860, 3860), z: 2600, gap: 150, sys: 'П113', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' });
      k.S.x.cats3 = Object.fromEntries(['gkl', 'ins', 'tape', 'struct', 'finish', 'open', 'ceil', 'slab', 'mep', 'furn', 'other'].map(k => [k, 'off']));
      k.S.x.top = {};
      k.changed();
      k.setView('3d');
    });
    // the models of the frame load by the first build: wait for them, then build the drawing again with them
    await pg.waitForFunction(() => ['gp-pp-60x27', 'gp-ps-75x50', 'gp-hanger-u', 'gp-crab-pp', 'gp-pn-75x40', 'gp-pn-28x27'].every(i => window.__kontur.libModelReady(i)), null, { timeout: 240000 });
    await pg.waitForTimeout(3000);
    await K(() => {
      const k = window.__kontur;
      k.S.ents.forEach(e => {
        if (e.type === 'ceil') e.gap += 1;
      });
      k.S.x.cats3 = Object.fromEntries(['gkl', 'ins', 'tape', 'struct', 'finish', 'open', 'ceil', 'slab', 'mep', 'furn', 'other'].map(k => [k, 'off']));
      k.S.x.top = {};
      k.changed();
    });
    await pg.waitForTimeout(8000);
    await K(() => {
      const r = window.__kontur.V3.r,
        ro = r.render.bind(r);
      r.info.autoReset = false;
      r.render = (s, c) => {
        r.info.reset();
        const dl = [];
        s.traverse(m => {
          if (!(m.isMesh || m.isLineSegments)) return;
          for (let p = m; p; p = p.parent) if (!p.visible) return;
          if (!(m.layers.mask & c.layers.mask)) return;
          const g = m.geometry;
          dl.push({ tag: m.userData.part || '', lod: m.userData.lod || '', det: !!m.userData.lodC, n: (g.index ? g.index.count : g.attributes.position.count) / 3, line: !!m.isLineSegments });
        });
        window.__dl = dl;
        const x = ro(s, c);
        window.__ri = { calls: r.info.render.calls, tris: r.info.render.triangles };
        return x;
      };
    });
    const look = async (dist, name) => {
      await K(d => {
        const k = window.__kontur,
          V = k.V3,
          t = new THREE.Vector3(3000, 2000, 1500),
          dir = new THREE.Vector3(Math.sin(0.4) * Math.cos(0.5), -Math.cos(0.4) * Math.cos(0.5), Math.sin(0.5));
        V.ctl.target.copy(t);
        V.cam.position.copy(t).addScaledVector(dir, d);
        V.cam.lookAt(t);
        V.cam.updateProjectionMatrix();
        V.ctl.update();
        V.ctl.dispatchEvent({ type: 'change' });
        window.__dl = null;
        k.req3();
      }, dist);
      await pg.waitForTimeout(2500);
      await pg.screenshot({ path: path.join(A.OUT, 'lod2-frame-' + name + '.png') });
      return K(() => ({ ri: window.__ri, dl: window.__dl }));
    };
    const near = await look(3500, 'near');
    const far = await look(30000, 'far');
    const sum = (r, f) => r.dl.filter(f).reduce((a, d) => a + d.n, 0);
    const conn = d => /краб|Подвес|Тяга|зажим/i.test(d.tag);
    const prof = d => /ПС |ПН |ПП /.test(d.tag) && !d.line;
    console.log('near', near.ri.calls, near.ri.tris, 'far', far.ri.calls, far.ri.tris);
    ok(near.dl.filter(conn).filter(d => !d.line).length >= 3, 'near: the connectors and hangers are drawn');
    ok(near.dl.filter(d => conn(d) && d.det).length >= 1, 'near: they are cells of small details');
    ok(sum(near, d => prof(d) && d.lod === 'n') > 1500, 'near: the profiles are the sections of the models: ' + sum(near, d => prof(d) && d.lod === 'n'));
    ok(near.dl.filter(prof).every(d => d.lod !== 'f'), 'near: no stand-in box of a profile');
    ok(far.dl.filter(conn).filter(d => !d.line).length === 0, 'far: no connector, hanger or rod is drawn');
    ok(far.dl.filter(prof).length >= 3 && far.dl.filter(prof).every(d => d.lod === 'f'), 'far: the profiles are the stand-ins');
    const boxes = far.dl.filter(prof);
    ok(boxes.every(d => d.n % 12 === 0), 'far: a profile is a box of 12 triangles per bar: ' + boxes.map(d => d.n).join(','));
    ok(far.ri.tris * 20 < near.ri.tris, 'far: under 5% of the near triangles (the near view itself is light since ct1): ' + far.ri.tris + ' / ' + near.ri.tris);
    ok(far.ri.calls <= near.ri.calls, 'far: not more draw calls than near: ' + far.ri.calls + ' / ' + near.ri.calls);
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
