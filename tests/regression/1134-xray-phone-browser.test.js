// fa4: the «Рентген» of the furniture and the opening in the main 3D and on a phone. Main 3D: the switch «Рентген мебели» turns the carcass and the
// fronts translucent (opacity ≈ 0.18, no depth write) and keeps the hardware solid, no rebuild (the same objects), together with the opening
// (a door matrix by the frozen clock). iPhone 13: the buttons of the furniture window fit the screen, a tap on a door opens it, a drag (finger turning
// the view) does not. Pictures tests/out/fa4-3d-*.png, fa4-phone-*.png. No page errors.
// @timeout 600
(async () => {
  let env, env2;
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    env = await require(path.join(__dirname, '..', 'regression', '_fa4-setup.js'))();
    const { pg, errs, OUT } = env;
    const idle = () =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 300000 }
      );
    const shot = async n => {
      await pg.waitForTimeout(900);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'fa4-3d-' + n + '.png'), timeout: 180000 });
    };
    const cam = (x, y, z, dist, az, el) =>
      pg.evaluate(
        ({ x, y, z, dist, az, el }) => {
          const K = window.__kontur,
            V3 = K.V3;
          const t = new THREE.Vector3(x, y, z);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.cam.updateProjectionMatrix();
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { x, y, z, dist, az, el }
      );
    const ids = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const w = K.cwCreate([{ a: K.P(0, 300), b: K.P(1800, 300) }], 'wardrobe', x => ((x.layer = 'Мебель'), K.addEnt(x)));
      const t = K.cwCreate([{ a: K.P(2500, 300), b: K.P(3700, 300) }], 'tumba', x => ((x.layer = 'Мебель'), K.addEnt(x)));
      t.cfg.drawer = 'tandembox';
      const kit = K.addEnt({ type: 'kitchen', runs: [{ a: K.P(4300, 0), b: K.P(6700, 0) }], cfg: K.kit.kitDefaults(), mods: [], layer: 'Кухня' });
      K.kit.kitAutofill(kit);
      const cab = K.addEnt({ type: 'cab', p: K.P(7600, 300), rot: 0, cfg: { ...K.perf.cbDefaults('bedside') }, layer: 'Мебель' });
      K.changed();
      K.setView('3d');
      return { w: w.id, t: t.id, kit: kit.id, cab: cab.id };
    });
    await idle();
    await pg.waitForTimeout(6000);
    await idle();
    // the materials: solid before the x-ray
    const mats = id =>
      pg.evaluate(id => {
        const o = window.__kontur.V3.objs.get(id);
        const r = { shell: [], hw: [], n: 0 };
        o.obj.traverse(m => {
          if (!m.isMesh) return;
          r.n++;
          const mt = m.material;
          (m.userData.hw ? r.hw : r.shell).push([mt.transparent, mt.opacity, mt.depthWrite]);
        });
        r.same = o.obj.uuid;
        return r;
      }, id);
    const before = await mats(ids.w);
    ok(before.hw.length > 0 && before.shell.length > 0, 'hardware and shell meshes: ' + before.hw.length + '/' + before.shell.length);
    ok(before.shell.every(m => m[1] === 1) && before.hw.every(m => m[1] === 1), 'solid before the x-ray');
    await cam(900, 300, 1000, 5200, Math.PI + 0.5, 0.25);
    await shot('before');
    // the switch of «Показ ▾»
    await pg.waitForTimeout(3000);
    await idle();
    const pre = await mats(ids.w);
    await pg.evaluate(() => document.querySelector('#v3gShow [data-a="xray"]').click());
    await pg.waitForTimeout(500);
    for (const id of [ids.w, ids.t, ids.kit, ids.cab]) {
      const a = await mats(id);
      if (id !== ids.cab) ok(a.hw.length > 0, 'hardware in ' + id); // the bedside cabinet has no handle and no loaded hinge model
      ok(a.shell.every(m => m[0] && Math.abs(m[1] - 0.18) < 1e-6 && m[2] === false), 'shell translucent, no depth write: ' + id + ' ' + JSON.stringify(a.shell.slice(0, 2)));
      ok(a.hw.every(m => m[1] === 1 && m[2] === true), 'hardware solid: ' + id);
    }
    ok((await mats(ids.w)).same === pre.same, 'not rebuilt: the same object');
    await shot('xray');
    await cam(900, 300, 1000, 2600, Math.PI + 0.45, 0.2);
    await shot('xray-close');
    // with the opening
    await pg.evaluate(() => {
      const F = window.__kontur.furnAnim;
      F.clock.now = () => (window.__T = window.__T || 1000);
      window.__T = 1000;
    });
    await pg.evaluate(ids => window.__kontur.furnAnim.toggle(ids.w), ids);
    await pg.evaluate(ids => ((window.__T = 1800), window.__kontur.furnAnim.pose(ids.w, 1800)), ids);
    const moved = await pg.evaluate(ids => {
      let n = 0;
      window.__kontur.V3.objs.get(ids.w).obj.traverse(m => m.userData.grp && !m.matrix.equals(new THREE.Matrix4()) && n++);
      return n;
    }, ids);
    ok(moved > 0, 'the groups of the doors have a pose: ' + moved);
    await pg.evaluate(ids => window.__kontur.furnAnim.toggle(ids.t), ids);
    await pg.evaluate(ids => (window.__T = 2700), ids);
    await pg.evaluate(ids => window.__kontur.furnAnim.pose(ids.t, 2700), ids);
    await cam(900, 300, 1000, 5200, Math.PI + 0.5, 0.25);
    await shot('xray-open');
    ok((await mats(ids.w)).shell.every(m => m[1] === 0.18), 'x-ray together with the opening');
    // off: solid again
    await pg.evaluate(() => document.querySelector('#v3gShow [data-a="xray"]').click());
    await pg.waitForTimeout(300);
    ok((await mats(ids.w)).shell.every(m => m[1] === 1), 'solid again');
    await shot('open');
    // the properties of the selected product have the buttons
    await pg.evaluate(id => {
      const K = window.__kontur;
      K.S.sel.clear();
      K.S.sel.add(id);
      K.perf.updateProps && K.perf.updateProps();
    }, ids.w);
    await pg.waitForTimeout(500);
    ok(await pg.evaluate(() => !!document.querySelector('[data-xa="oatoggle"]') && !!document.querySelector('[data-xa="oaxray"]')), 'buttons in the properties');
    ok(errs.length === 0, 'page errors: ' + errs.join('; '));
    // --- the phone
    const { devices } = require('/opt/node-tools/node_modules/playwright');
    env2 = await require(path.join(__dirname, '..', 'regression', '_fa4-setup.js'))({ ctx: { ...devices['iPhone 13'] } });
    const p2 = env2.pg;
    await p2.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const e = K.cwCreate([{ a: K.P(500, 300), b: K.P(2300, 300) }], 'wardrobe', x => ((x.layer = 'Мебель'), K.addEnt(x)));
      K.changed();
      K.openCasework(e.id);
    });
    await p2.waitForTimeout(3000);
    await p2.evaluate(() => document.querySelector('#cwdlg [data-cwm="3d"]').click());
    await p2.waitForTimeout(2500);
    const vw = await p2.evaluate(() => innerWidth);
    const bt = await p2.evaluate(() =>
      [...document.querySelectorAll('#cw3tools [data-cwm]')].map(b => {
        const r = b.getBoundingClientRect();
        return [r.left, r.right, r.top, r.bottom, r.width];
      })
    );
    ok(bt.length === 2 && bt.every(r => r[0] >= 0 && r[1] <= vw && r[4] > 40), 'both buttons are on the screen: ' + JSON.stringify(bt) + ' vw ' + vw);
    await p2.screenshot({ path: path.join(env2.OUT, 'fa4-phone-window.png') });
    const st = () =>
      p2.evaluate(() => {
        const v = window.__kontur.furnView.cw();
        return v.groups().filter(g => v.oa.target(g) >= 0.5).length;
      });
    await p2.evaluate(() => {
      const v = window.__kontur.furnView.cw();
      window.__T = 1000;
      v.nowFn = () => window.__T;
    });
    const cb = await p2.locator('#cw3').boundingBox();
    // a drag with a finger: turns the view, opens nothing
    const drag = (x0, y0, x1, y1) =>
      p2.evaluate(
        ([x0, y0, x1, y1]) => {
          const c = document.getElementById('cw3');
          const ev = (t, x, y) => c.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, button: 0, bubbles: true, isPrimary: true }));
          ev('pointerdown', x0, y0);
          ev('pointermove', (x0 + x1) / 2, (y0 + y1) / 2);
          ev('pointermove', x1, y1);
          ev('pointerup', x1, y1);
        },
        [x0, y0, x1, y1]
      );
    let n0 = 0;
    for (let y = 0.3; y < 0.85; y += 0.1) {
      await drag(cb.x + cb.width * 0.3, cb.y + cb.height * y, cb.x + cb.width * 0.3 + 40, cb.y + cb.height * y + 10);
      n0 += await st();
    }
    ok(n0 === 0, 'dragging a finger does not open a door');
    let hit = 0;
    for (let y = 0.2; y < 0.7 && !hit; y += 0.06)
      for (let x = 0.15; x < 0.85 && !hit; x += 0.07) {
        await p2.touchscreen.tap(cb.x + cb.width * x, cb.y + cb.height * y);
        hit = await st();
      }
    ok(hit === 1, 'a tap opens one door: ' + hit);
    await p2.evaluate(() => window.__kontur.furnView.cw().pose(5000, true));
    await p2.evaluate(() => ((window.__T = 5000), window.__kontur.furnView.cw().pose(5000), window.__kontur.furnView.cw().draw()));
    await p2.screenshot({ path: path.join(env2.OUT, 'fa4-phone-tap.png') });
    // the synthetic touch pointer of the drag has no real id for setPointerCapture: not an error of the page
    const e2 = env2.errs.filter(m => !/setPointerCapture/.test(m));
    ok(e2.length === 0, 'phone page errors: ' + e2.join('; '));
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
