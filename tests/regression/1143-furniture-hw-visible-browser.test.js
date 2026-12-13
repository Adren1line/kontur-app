// fh6: the hardware of the furniture stays on show. Main 3D: with the «Рентген мебели», with the shell hidden by the categories of «Состав» («Всё скрыто» except the
// hardware), at any distance (LOD of the small parts) the meshes of the hardware are drawn (counted at the draw call of the renderer); the switch «Фурнитура» of
// «Показ ▾» turns them off and on; the drawers of the chest (Tandem 563): the carriage goes with the drawer, the middle rail half the way (3 frames of the
// opening); a cab module and the kitchen window in the x-ray with the doors open (the hinges of the library). Pictures tests/out/fh6-*.png. No page errors.
// @timeout 900
(async () => {
  let env;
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
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'fh6-3d-' + n + '.png'), timeout: 180000 });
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
      const t = K.cwCreate([{ a: K.P(0, 300), b: K.P(1200, 300) }], 'tumba', x => ((x.layer = 'Мебель'), K.addEnt(x)));
      t.cfg.drawer = 'tandembox';
      const w = K.cwCreate([{ a: K.P(2000, 300), b: K.P(3800, 300) }], 'wardrobe', x => ((x.layer = 'Мебель'), K.addEnt(x)));
      const kit = K.addEnt({ type: 'kitchen', runs: [{ a: K.P(4400, 0), b: K.P(6800, 0) }], cfg: K.kit.kitDefaults(), mods: [], layer: 'Кухня' });
      K.kit.kitAutofill(kit);
      const cab = K.addEnt({ type: 'cab', p: K.P(7600, 300), rot: 0, cfg: { ...K.perf.cbDefaults('commode') }, layer: 'Мебель' });
      K.changed();
      K.setView('3d');
      return { t: t.id, w: w.id, kit: kit.id, cab: cab.id };
    });
    await idle();
    await pg.waitForTimeout(6000);
    await idle();
    // the draw calls: the hardware meshes that are drawn (visible with all their parents) at the last render
    await pg.evaluate(() => {
      const K = window.__kontur,
        r = K.V3.r,
        o = r.render.bind(r);
      window.__hwDrawn = 0;
      window.__hwTags = new Set();
      r.render = (sc, c) => {
        let n = 0;
        const tags = new Set();
        sc.traverse(m => {
          if (!m.isMesh || !m.userData.hw) return;
          for (let p = m; p; p = p.parent) if (!p.visible) return;
          n++;
          tags.add(m.userData.part || '');
        });
        window.__hwDrawn = n;
        window.__hwTags = tags;
        return o(sc, c);
      };
    });
    const drawn = async () => {
      await pg.evaluate(() => window.__kontur.req3());
      await pg.waitForTimeout(700);
      return pg.evaluate(() => [window.__hwDrawn, [...window.__hwTags]]);
    };
    // lod2: the hardware is drawn only near (the size on the screen: about 4 m to its cell for small parts), so the solid view is looked at from 3.5 m
    await cam(3000, 300, 700, 3500, Math.PI + 0.5, 0.35);
    const n0 = (await drawn())[0];
    ok(n0 > 20, 'hardware drawn in the solid view: ' + n0);
    await shot('solid');
    // x-ray
    await pg.evaluate(() => document.querySelector('#v3gShow [data-a="xray"]').click());
    const [n1, tags1] = await drawn();
    ok(n1 >= n0, 'x-ray: hardware drawn ' + n1);
    ok(tags1.some(t => /Tandem 563/.test(t)), 'the Blum runners are among them');
    ok(tags1.some(t => /Подпятник|регулируемая/.test(t)), 'the legs are among them');
    await cam(600, 300, 400, 3000, Math.PI + 0.5, 0.3);
    await shot('xray-tumba');
    // the shell hidden: all the categories of «Состав» off
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.S.x.cats3 = Object.fromEntries(['gkl', 'frame', 'ins', 'fix', 'tape', 'struct', 'finish', 'reinf', 'open', 'ceil', 'slab', 'mep', 'furn', 'other'].map(k => [k, 'off']));
      K.req3();
    });
    const [n2] = await drawn();
    ok(n2 >= n0, 'the shell is hidden: the hardware stays ' + n2);
    await cam(3000, 300, 700, 3500, Math.PI + 0.5, 0.35);
    await shot('shell-hidden');
    // the switch «Фурнитура»
    await pg.evaluate(() => document.querySelector('#v3gShow [data-a="hw"]').click());
    const [n3] = await drawn();
    ok(n3 === 0, 'the switch «Фурнитура» is off: ' + n3);
    await pg.evaluate(() => document.querySelector('#v3gShow [data-a="hw"]').click());
    ok((await drawn())[0] === n2, 'on again');
    await pg.evaluate(() => {
      window.__kontur.S.x.cats3 = {};
      window.__kontur.req3();
    });
    // the far view: the small details of the hardware are not dropped by the distance in the x-ray
    await cam(3000, 300, 700, 30000, Math.PI + 0.5, 0.35);
    ok((await drawn())[0] >= n0, 'far: the hardware stays in the x-ray');
    // --- the chest: three frames of the opening
    await cam(600, 300, 400, 2600, Math.PI + 0.5, 0.3);
    await pg.evaluate(() => {
      const F = window.__kontur.furnAnim;
      F.clock.now = () => (window.__T = window.__T || 1000);
      window.__T = 1000;
    });
    await pg.evaluate(id => window.__kontur.furnAnim.toggle(id), ids.t);
    const trans = async t => {
      await pg.evaluate(({ id, t }) => ((window.__T = t), window.__kontur.furnAnim.pose(id, t)), { id: ids.t, t });
      return pg.evaluate(id => {
        const o = window.__kontur.V3.objs.get(id).obj;
        const r = {};
        o.traverse(m => {
          if (!m.isMesh || !m.userData.grp) return;
          const g = m.userData.grp;
          if (g === 'f0' || g === 'f0M') r[g] = Math.hypot(m.matrix.elements[12], m.matrix.elements[13], m.matrix.elements[14]);
        });
        return r;
      }, ids.t);
    };
    const f0 = await trans(1000);
    await shot('tumba-open-0');
    const f1 = await trans(1350);
    await shot('tumba-open-1');
    const f2 = await trans(1900);
    await shot('tumba-open-2');
    ok(!f0.f0 || f0.f0 < 1e-6, 'closed at the start');
    ok(f2.f0 > 100 && f2.f0M !== undefined, 'open: the drawer ' + JSON.stringify(f2));
    ok(Math.abs(f2.f0M * 2 - f2.f0) < 0.5, 'the middle rail is at half of the travel: ' + JSON.stringify(f2));
    ok(f1.f0 > 0 && f1.f0 < f2.f0 && Math.abs(f1.f0M * 2 - f1.f0) < 0.5, 'in the middle of the opening it is half too: ' + JSON.stringify(f1));
    // --- the cab module: the runners from the model with the drawers
    const cabMesh = await pg.evaluate(id => {
      const o = window.__kontur.V3.objs.get(id).obj;
      const r = { rail: 0, mid: 0, drw: 0 };
      o.traverse(m => {
        if (!m.isMesh) return;
        const p = m.userData.part || '';
        if (/Tandem 563/.test(p) && m.userData.hw) {
          if (/средняя/.test(p) && /M$/.test(m.userData.grp || '')) r.mid++;
          else if (/кареточная/.test(p) && m.userData.grp) r.drw++;
          else if (/корпусная/.test(p) && !m.userData.grp) r.rail++;
        }
      });
      return r;
    }, ids.cab);
    ok(cabMesh.rail && cabMesh.mid && cabMesh.drw, 'cab module: rail / middle / carriage ' + JSON.stringify(cabMesh));
    await cam(7600, 300, 450, 2600, Math.PI + 0.5, 0.3);
    await shot('cab-xray');
    // --- the kitchen window in the x-ray with the doors and drawers open
    await pg.evaluate(id => {
      const K = window.__kontur;
      K.openKitchen(id);
    }, ids.kit);
    await pg.waitForTimeout(2500);
    await pg.click('[data-kdm="3d"]');
    await pg.waitForTimeout(2500);
    await pg.evaluate(() => {
      const v = window.__kontur.furnView.k();
      window.__T = 1000;
      v.nowFn = () => window.__T;
    });
    await pg.click('[data-kdm="xray"]');
    await pg.click('[data-kdm="open"]');
    await pg.evaluate(() => ((window.__T = 1900), window.__kontur.furnView.k().pose(1900), window.__kontur.furnView.k().draw()));
    const kn = await pg.evaluate(() => {
      const v = window.__kontur.furnView.k();
      const c = {};
      for (const m of v.meshes) c[(m.hw ? 'hw' : 'shell') + (m.grp ? '+g' : '')] = (c[(m.hw ? 'hw' : 'shell') + (m.grp ? '+g' : '')] || 0) + 1;
      return c;
    });
    ok(kn['hw+g'] > 6 && kn.hw > 3, 'kitchen: hardware in groups and on the carcass ' + JSON.stringify(kn));
    await pg.locator('#kd3').screenshot({ path: path.join(OUT, 'fh6-kitchen-xray-open.png'), timeout: 120000 });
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
