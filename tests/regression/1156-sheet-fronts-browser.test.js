// fb10: an item of sheets (a cab with own parts) and the fronts with their handles in 3D, in a real browser: the confirmats stand in the panels of the item, the pin holes of the shelves and the handle
// holes of the fronts are cut near the camera, the handle stands on the axes of its holes (the INSERTA holes and the cups of the doors too). Pictures tests/out/fb10-*.png. No page errors.
// @timeout 600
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
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'fb10-' + n + '.png'), timeout: 180000 });
    };
    const cam = (x, y, z, dist, az, el) =>
      pg.evaluate(
        ({ x, y, z, dist, az, el }) => {
          const K = window.__kontur,
            V3 = K.V3;
          const t = new THREE.Vector3(x, y, z);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.minDistance = 1;
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.cam.near = Math.min(V3.cam.near, 5);
          V3.cam.updateProjectionMatrix();
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { x, y, z, dist, az, el }
      );
    // only the entity, the parts by a regexp hidden
    const show = (id, hide) =>
      pg.evaluate(
        ({ id, hide }) => {
          const K = window.__kontur,
            V3 = K.V3,
            keep = new Set(),
            re = hide ? new RegExp(hide) : null;
          const o = V3.objs.get(id);
          o.obj.traverse(m => keep.add(m));
          let up = o.obj.parent;
          while (up) (keep.add(up), (up = up.parent));
          V3.scene.traverse(m => {
            if (m.isMesh || m.isLine || m.isPoints || m.isSprite) {
              const p = (m.userData && m.userData.part) || '';
              m.visible = keep.has(m) && !(re && re.test(p));
            }
          });
        },
        { id, hide }
      );
    const count = (id, re) =>
      pg.evaluate(
        ({ id, re }) => {
          const R = new RegExp(re);
          let n = 0,
            hw = 0;
          window.__kontur.V3.objs.get(id).obj.traverse(m => {
            const p = m.userData && m.userData.part;
            if (m.isMesh && p && R.test(p)) (n++, m.userData.hw && hw++);
          });
          return { n, hw };
        },
        { id, re }
      );
    const ids = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const mk = (kind, x, extra) => {
        const cfg = { ...K.perf.cbDefaults('commode'), own: true, w: 900, h: kind === 'wall' ? 800 : 700, d: 400, handle: 'bar', ...extra };
        cfg.parts = K.perf.sheetPreset(kind, cfg);
        return K.addEnt({ type: 'cab', p: K.P(x, 300), rot: 0, cfg, layer: 'Мебель' }).id;
      };
      const a = mk('drawers', 0),
        b = mk('wall', 1100, {}),
        c = mk('wall', 2200, { handle: 'knob' });
      const kit = K.addEnt({ type: 'kitchen', runs: [{ a: K.P(3600, 300), b: K.P(5400, 300) }], cfg: { ...K.kit.kitDefaults(), handle: 'bar' }, mods: [], layer: 'Кухня' });
      K.kit.kitAutofill(kit);
      K.changed();
      K.setView('3d');
      return { a, b, c, kit: kit.id };
    });
    await idle();
    await pg.waitForTimeout(9000);
    await idle();
    await pg.waitForTimeout(5000);
    await idle();
    const stat = pg.evaluate(
      ({ ids }) => {
        const out = {};
        for (const [nm, id] of Object.entries(ids)) {
          const r = { conf: 0, hdl: 0, near: 0, far: 0 };
          window.__kontur.V3.objs.get(id).obj.traverse(m => {
            const p = (m.userData && m.userData.part) || '';
            if (!m.isMesh) return;
            if (/Конфирмат \(сталь/.test(p)) r.conf++;
            if (/^Ручки/.test(p)) r.hdl++;
            if (/Дверь|Фасад/.test(p)) m.userData.lod === 'n' ? r.near++ : m.userData.lod === 'f' ? r.far++ : 0;
          });
          out[nm] = r;
        }
        return out;
      },
      { ids }
    );
    const st = await stat;
    console.log('stat', JSON.stringify(st));
    ok(st.a.conf > 0 && st.b.conf > 0, 'the confirmats stand in the items of sheets');
    ok(st.a.hdl > 0 && st.b.hdl > 0 && st.c.hdl > 0, 'the handles are drawn on the items of sheets');
    ok(st.kit.hdl > 0, 'the handles are drawn on the kitchen fronts');
    await cam(1800, 300, 400, 4200, -0.3, 0.2);
    await shot('sheet-front');
    await cam(450, 300, 350, 1500, -0.25, 0.12);
    await shot('sheet-drawers-close');
    await cam(1550, 300, 400, 1400, -0.3, 0.12);
    await shot('sheet-door-close');
    await show(ids.b, 'Дверь|Фасад|Ручк');
    await cam(1550, 300, 400, 1800, -0.55, 0.35);
    await shot('sheet-wall-open');
    await show(ids.b, null);
    await show(ids.a, 'Фасад|Ручк');
    await cam(450, 300, 330, 1500, -0.6, 0.45);
    await shot('sheet-drawers-open');
    await show(ids.a, null);
    await cam(4500, 500, 800, 2600, Math.PI + 0.3, 0.18);
    await shot('kit-fronts');
    await cam(4100, 600, 500, 1100, Math.PI + 0.2, 0.1);
    await shot('kit-front-close');
    ok(errs.length === 0, 'page errors: ' + errs.join(' | '));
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
