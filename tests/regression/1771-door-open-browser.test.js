// da1: the opening animation of a door in a real browser (dist/kontur.html): the button «Открыть / Закрыть» of the properties and a tap on the leaf of
// the selected door; the frames of a frozen clock — the leaf turns, the links of the concealed hinge go by their own motion, the model is not
// rebuilt (the same object of the scene, no sync), the document is as it was; the pose at 45° is the door built at 45° by the field;
// closed again — the same whole meshes and draw calls as before; a double door opens both leaves by the button and one by a tap; the state
// outlives a rebuild of the door; the «Рентген» in an open door; a phone (touch). Pictures tests/out/da1-*.png. No page errors.
// @timeout 900
(async () => {
  let env, env2;
  const path = require('path');
  const ok = (c, m) => {
    if (!c) throw new Error(m);
  };
  const setup = require(path.join(__dirname, '..', 'regression', '_fa4-setup.js'));
  const idle = async pg => {
    await pg.waitForFunction(() => {
      const K = window.__kontur;
      return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
    }, null, { timeout: 300000 });
    await pg.waitForTimeout(400);
  };
  const scene = (pg, count, hw) =>
    pg.evaluate(({ count, hw }) => {
      const K = window.__kontur;
      K.S.ents.length = 0;
      const w = K.addEnt({ type: 'wall', a: K.P(0, 0), b: K.P(3000, 0), th: 120, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
      const d = K.addEnt({ type: 'door', host: w.id, t: 1500, w: count === 2 ? 1400 : 900, h: 2100, layer: 'Двери' });
      K.XT.door.panel(d);
      const c = d.cfg;
      c.leaf.count = count;
      if (hw) {
        c.mode = 'hidden';
        c.frame.prof = 'fr_hid';
        c.casing.a = c.casing.b = false;
        c.ext.on = false;
        c.hinges.type = 'hidden';
        c.hinges.count = 3;
      } else c.closer.type = 'arm';
      K.changed();
      K.setView('3d');
      window.__T = 1000;
      K.furnAnim.clock.now = () => window.__T;
      return d.id;
    }, { count, hw });
  const cam = pg =>
    pg.evaluate(() => {
      const K = window.__kontur, V = K.V3, t = new THREE.Vector3(1500, 0, 1050);
      V.ctl.target.copy(t);
      V.cam.position.set(2600, 3600, 1900);
      V.cam.lookAt(t);
      V.cam.updateProjectionMatrix();
      V.ctl.update();
      V.ctl.dispatchEvent({ type: 'change' });
      K.req3();
    });
  // the vertices of the drawn meshes of the door, by the part and by the group
  const read = (pg, id) =>
    pg.evaluate(id => {
      const o = window.__kontur.V3.objs.get(id).obj, r = {};
      o.updateMatrixWorld(true);
      let pieces = 0, whole = 0;
      o.traverse(m => {
        if (!m.isMesh || m.userData.animHide || m.userData.fx) return;
        if (m.userData.runs) whole++;
        else if (m.userData.grp != null) pieces++;
        const a = m.geometry.attributes.position, v = new THREE.Vector3(), k = m.userData.part || '';
        const b = r[k] || (r[k] = { n: 0, s: [0, 0, 0], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
        for (let i = 0; i < a.count; i++) {
          v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld);
          b.n++;
          [v.x, v.y, v.z].forEach((q, j) => {
            b.s[j] += q;
            b.lo[j] = Math.min(b.lo[j], q);
            b.hi[j] = Math.max(b.hi[j], q);
          });
        }
      });
      return { parts: r, pieces, whole, uuid: o.uuid, builds: o.id };
    }, id);
  const same = (A, B, name, tol = 0.02) => {
    ok(Object.keys(A.parts).sort().join() === Object.keys(B.parts).sort().join(), name + ': the parts');
    for (const k of Object.keys(A.parts)) {
      const a = A.parts[k], b = B.parts[k];
      ok(a.n === b.n, name + ', ' + k + ': vertices ' + a.n + ' / ' + b.n);
      for (let j = 0; j < 3; j++)
        for (const q of ['lo', 'hi']) ok(Math.abs(a[q][j] - b[q][j]) < tol, name + ', ' + k + ': ' + q + ' ' + a[q] + ' / ' + b[q]);
      for (let j = 0; j < 3; j++) ok(Math.abs(a.s[j] - b.s[j]) / a.n < tol, name + ', ' + k + ': the middle');
    }
  };
  const at = async (pg, id, t) => {
    await pg.evaluate(([id, t]) => {
      window.__T = t;
      window.__kontur.furnAnim.pose(id, t);
    }, [id, t]);
    await pg.waitForTimeout(150);
  };
  // about a second after the last change the program draws a lighter frame (23 → 18 calls here): both counts are taken at rest
  const calls = async pg => {
    await pg.waitForTimeout(1800);
    return pg.evaluate(() => {
      const K = window.__kontur, r = K.V3.r;
      K.req3();
      return new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => res(r.info.render.calls))));
    });
  };
  const doc = pg => pg.evaluate(() => JSON.stringify(window.__kontur.S.ents));
  const pick = (pg, id) =>
    pg.evaluate(id => {
      const K = window.__kontur;
      K.S.sel.clear();
      K.S.sel.add(id);
      K.selChanged ? K.selChanged() : K.changed();
    }, id);
  const button = async pg => {
    const n = await pg.evaluate(() => {
      const b = document.querySelector('#props [data-xa="oatoggle"]') || document.querySelector('[data-xa="oatoggle"]');
      if (b) b.click();
      return !!b;
    });
    ok(n, 'the button «Открыть / Закрыть» in the properties');
  };
  const tap = (pg, x, y, z, touch) =>
    pg.evaluate(([x, y, z]) => {
      const V = window.__kontur.V3, v = new THREE.Vector3(x, y, z).project(V.cam), b = V.r.domElement.getBoundingClientRect();
      return [b.left + ((v.x + 1) / 2) * b.width, b.top + ((1 - v.y) / 2) * b.height];
    }, [x, y, z]).then(p => (touch ? pg.touchscreen.tap(p[0], p[1]) : pg.mouse.click(p[0], p[1])));
  const open = (pg, id) => pg.evaluate(id => window.__kontur.furnAnim.isOpen(id), id);
  try {
    env = await setup();
    const { pg, errs, OUT } = env;
    const shot = async n => {
      await pg.waitForTimeout(300);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'da1-' + n + '.png'), timeout: 180000 });
    };
    // --- 1. a hidden door on three concealed hinges
    const id = await scene(pg, 1, true);
    await idle(pg);
    await pg.waitForTimeout(5000); // the files of the hardware models
    await idle(pg);
    await cam(pg);
    await pick(pg, id);
    await idle(pg);
    const shut = await read(pg, id), c0 = await calls(pg), d0 = await doc(pg);
    ok(shut.whole > 0 && shut.pieces === 0, 'closed: whole meshes');
    ok(Object.keys(shut.parts).some(k => /Morelli/.test(k)), 'the hinge model is loaded: ' + Object.keys(shut.parts));
    await shot('closed');
    const cost = await pg.evaluate(id => {
      const K = window.__kontur, t = performance.now();
      K.furnAnim.toggle(id);
      K.furnAnim.pose(id, 1001);
      const a = performance.now() - t, t2 = performance.now();
      for (let i = 0; i < 20; i++) K.furnAnim.pose(id, 1002 + i);
      const b = (performance.now() - t2) / 20;
      K.furnAnim.toggle(id);
      window.__T = 5000;
      K.furnAnim.pose(id, 5000);
      return [a, b];
    }, id);
    console.log('the first frame ' + cost[0].toFixed(1) + ' ms, a frame ' + cost[1].toFixed(2) + ' ms');
    ok(cost[1] < 20, 'a frame of the motion is cheap');
    await button(pg);
    ok(await open(pg, id), 'opening');
    await at(pg, id, 5300);
    await shot('t300');
    await at(pg, id, 5500);
    const mid = await read(pg, id);
    ok(mid.uuid === shut.uuid, 'the model is not rebuilt');
    ok(mid.pieces > 0 && mid.whole === 0, 'the groups move');
    await shot('t500');
    await at(pg, id, 6100);
    const wide = await read(pg, id);
    ok(wide.uuid === shut.uuid && wide.parts['Полотно'].hi[1] > 800, 'open by 90°: ' + wide.parts['Полотно'].hi);
    await shot('open');
    ok((await doc(pg)) === d0, 'the document is as it was');
    // the x-ray of an open door
    await pg.evaluate(() => window.__kontur.furnAnim.xray(true));
    const xr = await pg.evaluate(id => {
      let shell = 0, bad = 0;
      window.__kontur.V3.objs.get(id).obj.traverse(m => {
        if (m.isMesh && m.visible && !m.userData.hw) (m.material.opacity < 1 ? shell++ : bad++);
      });
      return [shell, bad];
    }, id);
    ok(xr[0] > 0 && xr[1] === 0, 'the shell is translucent: ' + xr);
    await shot('open-xray');
    await pg.evaluate(() => window.__kontur.furnAnim.xray(false));
    // from afar and near again: the whole meshes stay hidden
    await pg.evaluate(() => {
      const V = window.__kontur.V3;
      const p = V.cam.position.clone();
      V.cam.position.multiplyScalar(20);
      V.ctl.dispatchEvent({ type: 'change' });
      V.cam.position.copy(p);
      V.ctl.dispatchEvent({ type: 'change' });
    });
    ok((await read(pg, id)).whole === 0, 'the level of detail keeps the whole meshes hidden');
    const ghosts = await pg.evaluate(id => {
      let n = 0;
      window.__kontur.V3.objs.get(id).obj.traverse(m => m.userData.animHide && m.visible && n++);
      return n;
    }, id);
    ok(ghosts === 0, 'no closed leaf behind the open one');
    // a rebuild of the open door keeps it open
    await pg.evaluate(id => {
      const K = window.__kontur;
      K.byId(id).cfg.leaf.gapFloor = 9;
      K.changed();
    }, id);
    await idle(pg);
    const re = await read(pg, id);
    ok(re.uuid !== shut.uuid && re.pieces > 0 && re.parts['Полотно'].hi[1] > 800, 'rebuilt open');
    await pg.evaluate(id => {
      const K = window.__kontur;
      K.byId(id).cfg.leaf.gapFloor = 8;
      K.changed();
    }, id);
    await idle(pg);
    await button(pg);
    await at(pg, id, 9000);
    const back = await read(pg, id), c1 = await calls(pg);
    same(shut, back, 'closed again', 1e-6);
    ok(back.pieces === 0 && back.whole === shut.whole && c1 === c0, 'the same meshes and draw calls: ' + c0 + ' / ' + c1);
    // the pose of 45° against the door built at 45° by the field
    await button(pg);
    await at(pg, id, 9500);
    const p45 = await read(pg, id);
    await button(pg);
    await at(pg, id, 12000);
    await pg.evaluate(id => {
      const K = window.__kontur;
      K.byId(id).cfg.open = 45;
      K.changed();
    }, id);
    await idle(pg);
    const b45 = await read(pg, id);
    ok(b45.pieces === 0, 'built open: whole');
    same(b45, p45, 'the frame at 45°');
    // the door built open closes by the button
    await button(pg);
    await at(pg, id, 15000);
    same(shut, await read(pg, id), 'the open one closed');
    // a tap on the leaf
    await pg.evaluate(id => {
      const K = window.__kontur;
      K.byId(id).cfg.open = 0;
      K.changed();
    }, id);
    await idle(pg);
    await cam(pg);
    await pg.waitForTimeout(400);
    ok(!(await open(pg, id)), 'closed by the field');
    await tap(pg, 1500, 60, 1500);
    ok(await open(pg, id), 'a tap on the leaf opens');
    await at(pg, id, 17000);
    // --- 2. a double door with a closer
    const id2 = await scene(pg, 2, false);
    await idle(pg);
    await pg.waitForTimeout(3000);
    await idle(pg);
    await cam(pg);
    await pick(pg, id2);
    await idle(pg);
    await pg.evaluate(() => (window.__T = 20000));
    await button(pg);
    await at(pg, id2, 20450);
    await shot('double-t450');
    await at(pg, id2, 21100);
    await shot('double-open');
    const st = () => pg.evaluate(id => window.__kontur.furnAnim.groups(id).length, id2);
    ok((await st()) === 2, 'two leaves');
    const leaves = await pg.evaluate(id => {
      const r = {};
      const o = window.__kontur.V3.objs.get(id).obj;
      o.updateMatrixWorld(true);
      o.traverse(m => {
        if (!m.isMesh || m.userData.part !== 'Полотно' || !/^d\d$/.test(m.userData.grp || '')) return;
        const b = new THREE.Box3().setFromObject(m);
        r[m.userData.grp] = [b.min.x, b.max.x, Math.max(b.max.y, (r[m.userData.grp] || [0, 0, -1e9])[2])];
      });
      return r;
    }, id2);
    ok(leaves.d0 && leaves.d1 && leaves.d0[2] > 400 && leaves.d1[2] > 400, 'both leaves are open: ' + JSON.stringify(leaves));
    await button(pg);
    await at(pg, id2, 23000);
    await tap(pg, 1250, 60, 1500);
    await at(pg, id2, 25000);
    await shot('double-one');
    const one = await read(pg, id2);
    ok(one.pieces > 0, 'a tap opens one leaf');
    ok(errs.length === 0, 'page errors: ' + errs.join('; '));
    // --- 3. a phone
    env2 = await setup({ ctx: { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' } });
    const ph = env2.pg;
    const id3 = await scene(ph, 1, true);
    await idle(ph);
    await ph.waitForTimeout(4000);
    await idle(ph);
    await cam(ph);
    await pick(ph, id3);
    await idle(ph);
    await cam(ph);
    await ph.waitForTimeout(500);
    await tap(ph, 1500, 60, 1500, true);
    await ph.waitForTimeout(300);
    ok(await open(ph, id3), 'the phone: a touch on the leaf opens');
    await at(ph, id3, 3000);
    await ph.screenshot({ path: path.join(OUT, 'da1-phone.png'), timeout: 180000 });
    ok(env2.errs.length === 0, 'page errors (phone): ' + env2.errs.join('; '));
    console.log('calls ' + c0 + ' / ' + c1);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
  } finally {
    for (const v of [env, env2])
      if (v) {
        await v.b.close();
        v.srv.close();
      }
  }
})();
