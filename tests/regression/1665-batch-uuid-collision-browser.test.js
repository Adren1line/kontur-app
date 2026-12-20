// The 3D merge of small meshes (view3d/batch.js) groups the pieces by the MATERIAL OBJECT, not by its `uuid`: with a weak or seeded
// Math.random (tools/visual.js) two different materials can get one uuid, and the pieces of one colour were merged under the material of
// another — the colour of some ducts changed from run to run (snapshot 3d-modern). Here every material of the merged items is replaced
// by a copy with ONE common uuid, the merge is built again, and for every colour the triangles of the merged meshes must equal the
// triangles of the single meshes of that colour. Demo project «modern» (ducts of two systems).
// @timeout 600
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1440, 900, { theme: 'mac', scene: 'modern' });
    const K = (f, a) => pg.evaluate(f, a);
    await K(() => {
      const k = window.__kontur;
      k.setView('3d');
      k.sync3D(true);
      k.zoomExtents();
    });
    await pg.waitForTimeout(8000);
    let nobj = '';
    for (let i = 0; i < 40; i++) {
      const n = await K(() => window.__kontur.V3.objs.size + ':' + window.__kontur.V3.r.info.memory.geometries);
      if (n === nobj) break;
      nobj = n;
      await pg.waitForTimeout(2500);
    }
    const wait = async min => {
      let info = null;
      for (let i = 0; i < 30; i++) {
        await K(() => window.__kontur.req3());
        await pg.waitForTimeout(1500);
        info = await K(() => window.__kontur.V3.batchInfo());
        if (info.applied > min) break;
      }
      return info;
    };
    const first = await wait(50);
    ok(first.applied > 50, 'the merge is built: ' + JSON.stringify(first));
    console.log('first', JSON.stringify(first), await K(() => [...window.__kontur.V3.batchItems()].filter(m => m.isMesh).length));
    // the same uuid for all the materials of the merged pieces (copies: the chunks see a new material and are built again)
    const n = await K(() => {
      const V = window.__kontur.V3;
      let c = 0;
      const copy = new Map();
      for (const m of V.batchItems()) {
        if (!copy.has(m.material)) {
          const k = m.material.clone();
          k.uuid = 'THE-SAME-UUID';
          copy.set(m.material, k);
        }
        const was = m.material;
        m.material = copy.get(was);
        if (m.userData.base === was) m.userData.base = m.material;
        c++;
      }
      window.__kontur.req3();
      return c;
    });
    ok(n > 50, 'pieces to check: ' + n);
    let second = null;
    for (let i = 0; i < 30; i++) {
      second = await wait(50);
      const same = await K(() => [...window.__kontur.V3.batchItems()].filter(m => m.material.uuid === 'THE-SAME-UUID').length);
      console.log('rebuild', same, JSON.stringify(second));
      if (same > 50 && second.applied > 50) break;
    }
    ok(second.applied > 50, 'the merge is built again: ' + JSON.stringify(first) + ' -> ' + JSON.stringify(second));
    const r = await K(() => {
      const V = window.__kontur.V3,
        tris = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
      const single = {},
        merged = {};
      for (const m of V.batchItems()) if (m.isMesh) single[m.material.color.getHexString()] = (single[m.material.color.getHexString()] || 0) + tris(m.geometry);
      V.scene.traverse(m => {
        if (m.isMesh && m.userData.batch) merged[m.material.color.getHexString()] = (merged[m.material.color.getHexString()] || 0) + tris(m.geometry);
      });
      const bad = [];
      for (const c of new Set([...Object.keys(single), ...Object.keys(merged)]))
        if ((single[c] || 0) !== (merged[c] || 0)) bad.push(c + ' ' + (single[c] || 0) + ' / ' + (merged[c] || 0));
      return { colours: Object.keys(single).length, bad };
    });
    console.log(JSON.stringify(r));
    ok(r.colours > 5, 'there are several colours: ' + r.colours);
    ok(r.bad.length === 0, 'a colour keeps its own material in the merge: ' + r.bad.join('; '));
    ok(pg.errs.length === 0, 'no page errors: ' + pg.errs.join(' | '));
    await A.stop();
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
    try {
      await A.stop();
    } catch (_) {}
    process.exit(1);
  }
})();
