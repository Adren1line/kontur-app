// lod2: the static merge of the small meshes (view3d/batch.js) in a real browser (villa): the general view draws less than 60% of the
// objects it drew without the merge, the same triangles and (nearly) the same picture; outside the frame the scene is as usual
// (the merged copies hidden, every mesh on the layer of the camera); a selected, hidden, x-rayed or cut part falls back to the single
// meshes; the demo house: the merged picture equals the plain one and the closed fronts show from afar; the animated groups of the facades are never merged; the chunk is built again after the change. Pictures tests/out/lod2-batch-*.png.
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
    pg.on('dialog', d => d.accept());
    const K = (f, a) => pg.evaluate(f, a);
    await K(() => {
      const k = window.__kontur;
      k.setView('3d');
      k.sync3D(true);
      k.zoomExtents();
    });
    await pg.waitForTimeout(15000);
    let nobj = -1;
    for (let i = 0; i < 40; i++) {
      const n = await K(() => window.__kontur.V3.objs.size + ':' + window.__kontur.V3.r.info.memory.geometries);
      if (n === nobj) break;
      nobj = n;
      await pg.waitForTimeout(2500);
    }
    // the draw list of the next frame: what the camera really draws (visible with every parent, on the camera layer) and the renderer's numbers
    await K(() => {
      const V = window.__kontur.V3,
        r = V.r,
        ro = r.render.bind(r);
      r.info.autoReset = false;
      window.__fr = null;
      r.render = (s, c) => {
        if (!window.__fr || window.__fr.done) {
          r.info.reset();
          const list = [];
          s.traverse(m => {
            if (!(m.isMesh || m.isLineSegments)) return;
            for (let p = m; p; p = p.parent) if (!p.visible) return;
            if (!(m.layers.mask & c.layers.mask)) return;
            list.push(m);
          });
          window.__list = list;
          window.__fr = { n: list.length, batch: list.filter(m => m.userData.batch).length, done: false };
        }
        const x = ro(s, c);
        window.__fr.tris = r.info.render.triangles;
        return x;
      };
    });
    const frame = async () => {
      await K(() => {
        window.__fr = null;
        window.__kontur.req3();
      });
      await pg.waitForTimeout(1500);
      return K(() => Object.assign({}, window.__fr, { info: window.__kontur.V3.batchInfo() }));
    };
    // wait for the merge: it is built from a timer when the scene is quiet
    let on = null;
    for (let i = 0; i < 30; i++) {
      on = await frame();
      if (on.batch > 0 && on.info.applied > 500) break;
      await pg.waitForTimeout(1500);
    }
    console.log('on', JSON.stringify(on));
    ok(on.batch > 0 && on.info.applied > 500, 'the merge is built and used: ' + JSON.stringify(on.info));
    await K(() => (window.__kontur.V3.batch = false));
    const off = await frame();
    await pg.screenshot({ path: path.join(A.OUT, 'lod2-batch-off.png') });
    await K(() => (window.__kontur.V3.batch = true));
    const on2 = await frame();
    await pg.screenshot({ path: path.join(A.OUT, 'lod2-batch-on.png') });
    console.log('off', JSON.stringify(off));
    ok(off.batch === 0, 'switched off: no merged mesh is drawn');
    ok(on2.n < 0.6 * off.n, 'the general view draws less than 60% of the objects: ' + on2.n + ' of ' + off.n);
    ok(on2.n < 1500, 'under 1500 draws of the villa: ' + on2.n);
    ok(Math.abs(on2.tris - off.tris) < 0.002 * off.tris, 'the same triangles: ' + on2.tris + ' / ' + off.tris);
    // the same picture
    const fs = require('fs'),
      zlib = require('zlib');
    const png = f => {
      const b = fs.readFileSync(path.join(A.OUT, f));
      let o = 8,
        w = 0,
        h = 0,
        ct = 0,
        idat = [];
      while (o < b.length) {
        const L = b.readUInt32BE(o),
          t = b.toString('ascii', o + 4, o + 8);
        if (t === 'IHDR') {
          w = b.readUInt32BE(o + 8);
          h = b.readUInt32BE(o + 12);
          ct = b[o + 21];
        }
        if (t === 'IDAT') idat.push(b.slice(o + 8, o + 8 + L));
        o += 12 + L;
      }
      const raw = zlib.inflateSync(Buffer.concat(idat)),
        bpp = ct === 6 ? 4 : 3,
        st = w * bpp,
        px = Buffer.alloc(h * st);
      for (let y = 0; y < h; y++) {
        const f = raw[y * (st + 1)];
        for (let x = 0; x < st; x++) {
          const v = raw[y * (st + 1) + 1 + x],
            a = x >= bpp ? px[y * st + x - bpp] : 0,
            u = y ? px[(y - 1) * st + x] : 0,
            c = x >= bpp && y ? px[(y - 1) * st + x - bpp] : 0;
          let p = 0;
          if (f === 1) p = a;
          else if (f === 2) p = u;
          else if (f === 3) p = (a + u) >> 1;
          else if (f === 4) {
            const q = a + u - c,
              pa = Math.abs(q - a),
              pb = Math.abs(q - u),
              pc = Math.abs(q - c);
            p = pa <= pb && pa <= pc ? a : pb <= pc ? u : c;
          }
          px[y * st + x] = (v + p) & 255;
        }
      }
      return { w, h, bpp, px };
    };
    const P0 = png('lod2-batch-off.png'),
      P1 = png('lod2-batch-on.png');
    let nd = 0;
    for (let i = 0; i < P0.px.length; i += P0.bpp) {
      const d = Math.max(Math.abs(P0.px[i] - P1.px[i]), Math.abs(P0.px[i + 1] - P1.px[i + 1]), Math.abs(P0.px[i + 2] - P1.px[i + 2]));
      if (d > 32) nd++;
    }
    console.log('pixels differing by more than 32:', nd, 'of', P0.w * P0.h);
    ok(nd < 0.002 * P0.w * P0.h, 'the picture with the merge is the same: ' + nd + ' pixels differ');
    // outside the frame the scene is as usual
    const out = await K(() => {
      const V = window.__kontur.V3;
      let bad = 0,
        grp = 0,
        grpOn = 0,
        n = 0;
      V.scene.traverse(m => {
        if (m.userData.batchGroup && m.visible) bad++;
        if (m.userData.batch && m.visible) bad++;
        if ((m.isMesh || m.isLineSegments) && !m.userData.batch) {
          n++;
          if (m.layers.mask !== 1) bad++;
        }
      });
      return { bad, n };
    });
    ok(out.bad === 0 && out.n > 1000, 'outside the frame: merged copies hidden, every mesh on the camera layer: ' + JSON.stringify(out));
    // the facade animation groups are drawn single
    const grp = await K(() => {
      const l = window.__list;
      return { grp: l.filter(m => m.userData.grp).length, merged: l.filter(m => m.userData.batch && m.userData.grp).length };
    });
    ok(grp.grp > 0 && grp.merged === 0, 'animated groups stay single meshes: ' + JSON.stringify(grp));
    // a part that changes falls back: hidden object, selected element
    const target = await K(() => {
      const V = window.__kontur.V3,
        K = window.__kontur;
      // the object that owns most of the merged meshes
      const cnt = new Map();
      for (const m of window.__list) {
        if (m.userData.batch) continue;
      }
      const inB = V.batchItems();
      for (const [id, o] of V.objs) {
        let n = 0;
        o.obj.traverse(m => inB.has(m) && n++);
        cnt.set(id, n);
      }
      const best = [...cnt].sort((a, b) => b[1] - a[1])[0];
      return { id: best[0], n: best[1], type: K.S.ents.find(e => e.id === best[0]).type };
    });
    console.log('target', JSON.stringify(target));
    ok(target.n >= 5, 'an element with merged meshes found');
    const full = on2.info.applied;
    await K(id => {
      window.__kontur.V3.objs.get(id).obj.visible = false;
    }, target.id);
    const hid = await frame();
    const drawnOfIt = await K(id => {
      const o = window.__kontur.V3.objs.get(id).obj;
      const s = new Set();
      o.traverse(m => s.add(m));
      return window.__list.filter(m => s.has(m)).length;
    }, target.id);
    ok(drawnOfIt === 0, 'a hidden element is not drawn by the merge either: ' + drawnOfIt);
    ok(hid.info.applied < full, 'its chunk went back to single meshes: ' + hid.info.applied + ' < ' + full);
    await K(id => {
      window.__kontur.V3.objs.get(id).obj.visible = true;
    }, target.id);
    // selected: the highlight is on its meshes, drawn single
    await K(id => {
      const k = window.__kontur;
      k.selSet([id]);
      k.changed(); // the 3D takes the selection after the pass of the sync (applySel3D)
    }, target.id);
    await pg.waitForTimeout(4000);
    const sel = await frame();
    const selDrawn = await K(id => {
      const o = window.__kontur.V3.objs.get(id).obj;
      const s = new Set();
      o.traverse(m => s.add(m));
      const l = window.__list.filter(m => s.has(m) && m.isMesh);
      return { n: l.length, hl: l.filter(m => m.userData.base && m.material !== m.userData.base).length };
    }, target.id);
    console.log('selected', JSON.stringify(selDrawn), sel.info.applied);
    ok(selDrawn.n > 0 && selDrawn.hl > 0, 'the selected element is drawn single and highlighted: ' + JSON.stringify(selDrawn));
    await K(() => {
      const k = window.__kontur;
      k.selSet([]);
      k.changed();
    });
    // quiet again: the merge is built again and used
    let back = null;
    for (let i = 0; i < 20; i++) {
      await pg.waitForTimeout(1500);
      back = await frame();
      if (back.info.applied >= 0.9 * full) break;
    }
    ok(back.info.applied >= 0.9 * full, 'after the change the merge is built again: ' + back.info.applied + ' / ' + full);
    // x-ray and the cutaway: nothing merged
    await K(() => (window.__kontur.V3.xray = true));
    const xr = await frame();
    ok(xr.batch === 0, 'the x-ray draws no merged mesh: ' + xr.batch);
    await K(() => (window.__kontur.V3.xray = false));
    await K(() => {
      window.__kontur.S.x.cut = { mode: 'low', h: 400 };
      window.__kontur.req3();
    });
    const cu = await frame();
    ok(cu.batch === 0, 'the cutaway draws no merged mesh: ' + cu.batch);
    await K(() => {
      window.__kontur.S.x.cut = { mode: 'off', h: 400 };
      window.__kontur.req3();
    });
    ok(pg.errs.length === 0, 'no page errors: ' + pg.errs.join(' | '));
    // the demo house from the general view (the camera of tools/visual.js): the picture with the merge is the one without it
    // (window with curtains and glass: the translucent edge lines and the glass keep their order), and the closed fronts of the
    // kitchen unit are drawn from afar (A: mb.lod(undefined) of a mesh without a level used to leave the previous level on)
    await A.stop();
    await A.start();
    const hp = await A.open(1440, 900, { theme: 'mac', scene: 'house' });
    const H = (f, a) => hp.evaluate(f, a);
    await H(() => {
      const k = window.__kontur;
      k.setView('3d');
      k.sync3D(true);
    });
    await hp.waitForTimeout(12000);
    let hn = '';
    for (let i = 0; i < 40; i++) {
      const n = await H(() => window.__kontur.V3.objs.size + ':' + window.__kontur.V3.r.info.memory.geometries);
      if (n === hn) break;
      hn = n;
      await hp.waitForTimeout(2500);
    }
    await H(() => {
      const V3 = window.__kontur.V3;
      const box = new THREE.Box3().setFromObject(V3.root),
        c = box.getCenter(new THREE.Vector3()),
        sz = box.getSize(new THREE.Vector3());
      const D = Math.max(sz.x, sz.y, sz.z) || 10000,
        dir = new THREE.Vector3(-0.55, -0.75, 0.6).normalize();
      V3.ctl.target.copy(c);
      V3.cam.position.copy(c).addScaledVector(dir, D * 1.3);
      V3.cam.lookAt(c);
      V3.ctl.update();
      V3.ctl.dispatchEvent({ type: 'change' });
    });
    let hon = null;
    for (let i = 0; i < 30; i++) {
      await H(() => window.__kontur.req3());
      await hp.waitForTimeout(1500);
      hon = await H(() => window.__kontur.V3.batchInfo());
      if (hon.applied > 20) break;
    }
    ok(hon.applied > 20, 'the house merge is built: ' + JSON.stringify(hon));
    await H(() => window.__kontur.req3());
    await hp.waitForTimeout(1500);
    await hp.screenshot({ path: path.join(A.OUT, 'lod2-house-on.png') });
    await H(() => (window.__kontur.V3.batch = false));
    await H(() => window.__kontur.req3());
    await hp.waitForTimeout(1500);
    await hp.screenshot({ path: path.join(A.OUT, 'lod2-house-off.png') });
    const fronts = await H(() => {
      let grp = 0,
        shown = 0,
        lodGrp = 0;
      for (const [, o] of window.__kontur.V3.objs) {
        if (!o.obj.visible) continue; // an object hidden by the view (the roof, another storey)
        o.obj.traverse(m => {
          if (!m.isMesh || !m.userData.grp || m.userData.dyn || m.userData.hw || m.userData.det) return; // fronts and carcass parts, not the hinges
          grp++;
          if (m.userData.lod) lodGrp++;
          for (let p = m, v = true; p && v; p = p.parent) if (!p.visible) return;
          shown++;
        });
      }
      return { grp, shown, lodGrp };
    });
    console.log('fronts', JSON.stringify(fronts));
    ok(fronts.grp >= 20, 'the house has animated fronts: ' + JSON.stringify(fronts));
    ok(fronts.lodGrp === 0, 'closed fronts have no level of detail (no «near only» fronts): ' + JSON.stringify(fronts));
    ok(fronts.shown === fronts.grp, 'every closed front is drawn from the general view: ' + JSON.stringify(fronts));
    const Q0 = png('lod2-house-off.png'),
      Q1 = png('lod2-house-on.png');
    let hd = 0;
    for (let i = 0; i < Q0.px.length; i += Q0.bpp) {
      const d = Math.max(Math.abs(Q0.px[i] - Q1.px[i]), Math.abs(Q0.px[i + 1] - Q1.px[i + 1]), Math.abs(Q0.px[i + 2] - Q1.px[i + 2]));
      if (d > 24) hd++;
    }
    console.log('house: pixels differing by more than 24:', hd, 'of', Q0.w * Q0.h);
    ok(hd < 0.0005 * Q0.w * Q0.h, 'the house picture with the merge is the same (windows, curtains, glass): ' + hd);
    ok(hp.errs.length === 0, 'no page errors in the house: ' + hp.errs.join(' | '));
    await A.stop();
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
    try {
      await A.stop();
    } catch (_) {}
  }
})();
