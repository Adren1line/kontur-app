// fq7: the kitchen in 3D with the drilling, in a real browser: the confirmats and the caps stand in the panels of the base and wall cabinets, the x-ray («Показ ▾ → Рентген мебели»)
// shows them through the translucent carcass, the holes are cut into the panels (bored near the camera). Pictures tests/out/fq7-kit-*.png. No page errors.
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
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'fq7-kit-' + n + '.png'), timeout: 180000 });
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
    const id = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const k = K.addEnt({ type: 'kitchen', runs: [{ a: K.P(0, 0), b: K.P(3000, 0) }], cfg: K.kit.kitDefaults(), mods: [], layer: 'Кухня' });
      K.kit.kitAutofill(k);
      K.changed();
      K.setView('3d');
      return k.id;
    });
    await idle();
    await pg.waitForTimeout(9000);
    await idle();
    await pg.waitForTimeout(6000);
    await idle();
    const RE = 'Конфирмат \\(сталь',
      RE_CAP = 'Заглушка конфирмата';
    const sc = await count(id, RE),
      cp = await count(id, RE_CAP);
    console.log('confirmats', JSON.stringify(sc), 'caps', JSON.stringify(cp));
    ok(sc.n > 0 && sc.hw === sc.n && cp.n > 0, 'the confirmats and the caps in the 3D of the kitchen, as hardware');
    const bored = await pg.evaluate(id => {
      let near = 0,
        far = 0;
      window.__kontur.V3.objs.get(id).obj.traverse(m => {
        const p = m.userData && m.userData.part;
        if (m.isMesh && /Корпус (нижний|навесной)|Пенал/.test(p || '')) m.userData.lod === 'n' ? near++ : m.userData.lod === 'f' ? far++ : 0;
      });
      return { near, far };
    }, id);
    console.log('lod', JSON.stringify(bored));
    await cam(1500, 300, 1100, 5600, Math.PI + 0.35, 0.22);
    await shot('before-xray');
    await show(id, 'Фасад|Ручк|Дверц|Ящик|Столешниц|Фартук|Мойка|Смесит|Вытяж|Варочн');
    await cam(1500, 300, 1100, 5200, Math.PI + 0.35, 0.25);
    await shot('carcass');
    await show(id, null);
    await pg.evaluate(() => document.querySelector('#v3gShow [data-a="xray"]').click());
    await pg.waitForTimeout(800);
    await idle();
    await cam(1500, 300, 1100, 5200, Math.PI + 0.35, 0.22);
    await shot('xray');
    await cam(900, 300, 500, 1800, Math.PI + 0.55, 0.28);
    await shot('xray-close-base');
    await cam(1200, 150, 1900, 2000, Math.PI + 0.4, -0.1);
    await shot('xray-close-wall');
    // without the x-ray, the fronts off: a base module from the inside
    await pg.evaluate(() => document.querySelector('#v3gShow [data-a="xray"]').click());
    await pg.waitForTimeout(500);
    await show(id, 'Фасад|Ручк|Дверц|Ящик|Столешниц|Фартук|Заглушка');
    await cam(1200, 300, 450, 1500, Math.PI + 0.7, 0.35);
    await shot('bores-inside');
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
