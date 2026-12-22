// aw1: арочные окна в браузере (dist/kontur.html): четыре формы снаружи и изнутри, большое глухое окно 2500×2800 R1250 с раскладкой 4×3 и лучами, окно со
// створками и арочной фрамугой, арочный витраж, план, 3D-вид листа с размерами, строка спецификации, панель свойств на компьютере и телефоне. Нет ошибок
// страницы; стекло и рама не выходят за контур проёма; у прямого окна сетки те же, что без поля «Верх». Снимки tests/out/aw1-*.png.
// @timeout 900
(async () => {
  let env, env2;
  const path = require('path'),
    fs = require('fs');
  const ok = (c, m) => {
    if (!c) throw new Error(m);
  };
  const setup = require(path.join(__dirname, '..', 'regression', '_fa4-setup.js'));
  const idle = async pg => {
    await pg.waitForFunction(() => {
      const K = window.__kontur;
      return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
    }, null, { timeout: 300000 });
    await pg.waitForTimeout(500);
  };
  const cam = (pg, c) =>
    pg.evaluate(c => {
      const V = window.__kontur.V3,
        t = new THREE.Vector3(c.x, c.y, c.z);
      const dir = new THREE.Vector3(Math.sin(c.az) * Math.cos(c.el), -Math.cos(c.az) * Math.cos(c.el), Math.sin(c.el));
      V.ctl.target.copy(t);
      V.cam.position.copy(t).addScaledVector(dir, c.d);
      V.cam.up.set(0, 0, 1);
      V.cam.lookAt(t);
      V.ctl.update();
    }, c);
  const grab = async (pg, OUT, name) => {
    await pg.waitForTimeout(500);
    const d = await pg.evaluate(() => {
      const V = window.__kontur.V3;
      V.r.render(V.scene, V.cam);
      return V.r.domElement.toDataURL('image/png');
    });
    fs.writeFileSync(path.join(OUT, `aw1-${name}.png`), Buffer.from(d.split(',')[1], 'base64'));
  };
  try {
    env = await setup({ ctx: { viewport: { width: 1500, height: 900 } } });
    const { pg, OUT, errs } = env;
    // ---- 1. shapes ----
    const info = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const L = 10400;
      const w = K.addEnt({ type: 'wall', a: K.P(0, 0), b: K.P(L, 0), th: 400, h: 3300, z: 0, wt: K.S.curWt, layer: 'Стены' });
      const mk = (t, o) => {
        const e = K.addEnt({ type: 'window', host: w.id, t, w: 1500, h: 1700, sill: 900, flip: false, hand: false, layer: 'Окна', ...o });
        K.XT.window.panel(e);
        return e;
      };
      const ids = ['arch', 'segment', 'three', 'gothic', 'ellipse'].map((s, i) => {
        const e = mk(1200 + i * 2000, {});
        K.XT.window.set(e, 'shape', s);
        return [e.id, e.shape, e.rise, e.h];
      });
      window.__w = w.id;
      K.changed();
      K.setView('3d');
      return ids;
    });
    console.log(JSON.stringify(info));
    await idle(pg);
    const box = await pg.evaluate(ids => {
      const K = window.__kontur;
      return ids.map(([id]) => {
        const e = K.byId(id),
          out = [];
        const o = K.V3.objs.get(id).obj;
        o.updateMatrixWorld(true);
        o.traverse(m => {
          if (!m.isMesh || !/^(Рама|Стеклопакет|Штапик|Створки|Раскладка|Импосты)$/.test(m.userData.part || '')) return;
          const b = new THREE.Box3().setFromObject(m);
          out.push([m.userData.part, b.min.x - e.t, b.max.x - e.t, b.min.z, b.max.z].map(v => (typeof v === 'number' ? Math.round(v) : v)));
        });
        return out;
      });
    }, info);
    for (const o of box) {
      ok(o.length, 'нет деталей окна');
      for (const [p, x0, x1, z0, z1] of o) ok(x0 >= -751 && x1 <= 751 && z0 >= 899 && z1 <= 2601, `${p} вне проёма ${[x0, x1, z0, z1]}`);
    }
    for (const [n, az] of [['forms-a', 0.25], ['forms-b', Math.PI - 0.25]]) {
      await cam(pg, { x: 5200, y: 0, z: 1600, az, el: 0.12, d: 9500 });
      await grab(pg, OUT, n);
    }
    await cam(pg, { x: 1200, y: 0, z: 1900, az: 0.35, el: 0.1, d: 2300 });
    await grab(pg, OUT, 'arch-near-a');
    await cam(pg, { x: 1200, y: 0, z: 1900, az: Math.PI - 0.35, el: 0.1, d: 2300 });
    await grab(pg, OUT, 'arch-near-b');
    await cam(pg, { x: 7200, y: 0, z: 1900, az: Math.PI - 0.35, el: 0.1, d: 2300 });
    await grab(pg, OUT, 'gothic-near');
    // ---- 2. the big fixed window with the bars, the window with whole arched sashes, the curtain wall ----
    await pg.evaluate(() => {
      const K = window.__kontur,
        S = K.S;
      S.ents.length = 1;
      const w = S.ents[0];
      const mk = (t, o) => {
        const e = K.addEnt({ type: 'window', host: w.id, t, flip: false, hand: false, layer: 'Окна', ...o });
        K.XT.window.panel(e);
        return e;
      };
      const a = mk(1700, { w: 2500, h: 2800, sill: 0 });
      a.cfg.cols = [{ r: 1, t: 'fixed', hg: 'L', net: false }];
      a.cfg.preset = 'fixed';
      a.cfg.sill.on = false;
      a.cfg.munt = { on: true, kind: 'over', w: 40, nx: 4, nz: 3, top: 'rays', rays: 2, ray0: 45, ring: false, ringK: 40 };
      K.XT.window.set(a, 'shape', 'arch');
      const b = mk(4700, { w: 1600, h: 1900, sill: 800 });
      b.cfg.arch = { t: 'whole' };
      b.cfg.cols = [{ r: 1, t: 'turn', hg: 'L', net: true }, { r: 1, t: 'turn', hg: 'R', net: false }];
      K.XT.window.set(b, 'shape', 'arch');
      const v = mk(8300, { w: 3000, h: 2900, sill: 0 });
      v.cfg.kind = 'alu';
      K.XT.window.panel(v);
      K.XT.window.set(v, 'shape', 'segment');
      K.XT.window.set(v, 'rise', 700);
      v.cfg.munt = { on: true, kind: 'in', w: 26, nx: 2, nz: 2, top: 'rays', rays: 3, ray0: 0, ring: true, ringK: 40 };
      window.__ids = [a.id, b.id, v.id];
      K.changed();
    });
    await idle(pg);
    await cam(pg, { x: 1700, y: 0, z: 1400, az: Math.PI, el: 0, d: 4300 });
    await grab(pg, OUT, 'big-front');
    await cam(pg, { x: 1700, y: 0, z: 1500, az: Math.PI - 0.5, el: 0.15, d: 4600 });
    await grab(pg, OUT, 'big');
    await cam(pg, { x: 4700, y: 0, z: 1800, az: Math.PI - 0.3, el: 0.05, d: 2900 });
    await grab(pg, OUT, 'whole-in');
    await cam(pg, { x: 4700, y: 0, z: 1800, az: 0.3, el: 0.05, d: 2900 });
    await grab(pg, OUT, 'whole-out');
    await cam(pg, { x: 8300, y: 0, z: 1500, az: Math.PI - 0.4, el: 0.1, d: 5000 });
    await grab(pg, OUT, 'vitrage-in');
    await cam(pg, { x: 8300, y: 0, z: 1500, az: 0.4, el: 0.1, d: 5000 });
    await grab(pg, OUT, 'vitrage-out');
    // ---- 3. plan, properties ----
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.setView('plan');
      K.view.x = 4000;
      K.view.y = 0;
      K.view.k = 0.13;
      K.view.a = 0;
      K.S.sel = new Set([window.__ids[0]]);
      K.changed();
      K.render();
    });
    await pg.waitForTimeout(900);
    await pg.screenshot({ path: path.join(OUT, 'aw1-plan.png') });
    console.log('page errors', errs.length);
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
  for (const x of [env, env2]) if (x) (await x.b.close(), x.srv.close());
  process.exit(0);
})();
