// fr1: the drawer on the runner in the browser (the pair of 1164): the chest of drawers (TANDEMBOX), the inner drawers behind a door, the cab module and the kitchen — closed (x-ray) and open,
// close up, low and from the side: the box stands on the carriage, the runner is under it and not seen inside; while the drawer opens the carriage and the middle rail do not rise
// (they go along y only). Pictures tests/out/fr1-<name>-<tag>.png (tag «after»; FR1_TAG=before for the old build: the pictures only, no checks). No page errors.
// @timeout 900
(async () => {
  let env;
  try {
    const path = require('path');
    const TAG = process.env.FR1_TAG || 'after';
    const ok = (c, m) => {
      if (!c && TAG === 'after') throw new Error(m);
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
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'fr1-' + n + '-' + TAG + '.png'), timeout: 180000 });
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
      const w = K.cwCreate([{ a: K.P(2000, 300), b: K.P(3200, 300) }], 'shkaf', x => ((x.layer = 'Мебель'), K.addEnt(x)));
      w.secs[0].zones = [{ k: 'drawers', n: 3, h: 0 }];
      const cab = K.addEnt({ type: 'cab', p: K.P(4000, 300), rot: 0, cfg: { ...K.perf.cbDefaults('commode'), drawer: 'legrabox' }, layer: 'Мебель' });
      const kit = K.addEnt({ type: 'kitchen', runs: [{ a: K.P(5000, 0), b: K.P(7400, 0) }], cfg: K.kit.kitDefaults(), mods: [], layer: 'Кухня' });
      K.kit.kitAutofill(kit);
      K.changed();
      K.setView('3d');
      return { t: t.id, w: w.id, cab: cab.id, kit: kit.id };
    });
    await idle();
    await pg.waitForTimeout(6000);
    await idle();
    await pg.evaluate(() => document.querySelector('#v3gShow [data-a="xray"]').click());
    await pg.evaluate(() => {
      const F = window.__kontur.furnAnim;
      F.clock.now = () => (window.__T = window.__T || 1000);
      window.__T = 1000;
    });
    // the chest: the box and the runner through the shell, closed, then open
    await cam(600, 100, 330, 1500, Math.PI + 0.9, 0.06);
    await shot('tumba-closed');
    await pg.evaluate(() => document.querySelector('#v3gShow [data-a="xray"]').click());
    await pg.evaluate(id => window.__kontur.furnAnim.toggle(id), ids.t);
    const pose = (id, t) =>
      pg.evaluate(
        ({ id, t }) => {
          window.__T = t;
          window.__kontur.furnAnim.pose(id, t);
          const o = window.__kontur.V3.objs.get(id).obj;
          const r = [];
          o.traverse(m => {
            if (m.isMesh && m.userData.grp && /\d/.test(m.userData.grp)) r.push([m.userData.grp, m.matrix.elements[12], m.matrix.elements[13], m.matrix.elements[14]]);
          });
          return r;
        },
        { id, t }
      );
    const p1 = await pose(ids.t, 1900);
    // the drawers go along y only (the carriage and the middle rail do not rise)
    ok(p1.length && p1.every(r => Math.abs(r[1]) < 1e-6 && Math.abs(r[3]) < 1e-6), 'the drawers go along y only: ' + JSON.stringify(p1.slice(0, 3)));
    ok(p1.some(r => /M$/.test(r[0]) && Math.abs(r[2]) > 50), 'the middle rail goes: ' + JSON.stringify(p1.filter(r => /M$/.test(r[0])).slice(0, 2)));
    await shot('tumba-open');
    await cam(600, 500, 250, 1700, Math.PI + 1.0, 0.1);
    await shot('tumba-open-low');
    // the inner drawers behind the doors
    await pg.evaluate(id => window.__kontur.furnAnim.toggle(id), ids.t);
    await pose(ids.t, 5000);
    await cam(2600, 600, 600, 3000, Math.PI + 0.3, 0.15);
    await shot('inner-closed');
    await pg.evaluate(id => window.__kontur.furnAnim.toggle(id), ids.w);
    const pw = await pose(ids.w, 7000);
    ok(pw.some(r => /^i\d+$/.test(r[0]) && Math.abs(r[2]) > 100), 'the inner drawers come out: ' + JSON.stringify(pw.filter(r => /^i/.test(r[0])).slice(0, 2)));
    ok(pw.filter(r => /^i/.test(r[0])).every(r => Math.abs(r[3]) < 1e-6), 'the inner drawers go along y only');
    await shot('inner-open');
    await cam(2600, 600, 450, 2400, Math.PI + 0.35, 0.3);
    await shot('inner-open-low');
    // the cab module (LEGRABOX: the graphics box on the same carriage)
    await pg.evaluate(id => window.__kontur.furnAnim.toggle(id), ids.w);
    await pose(ids.w, 9000);
    await pg.evaluate(id => window.__kontur.furnAnim.toggle(id), ids.cab);
    const pc = await pose(ids.cab, 11000);
    ok(pc.length && pc.every(r => Math.abs(r[3]) < 1e-6), 'cab: the drawers go along y only');
    await cam(4000, 0, 350, 2000, 0.45, 0.2);
    await shot('cab-open');
    // the kitchen window: the drawers open, x-ray
    await pg.evaluate(id => window.__kontur.openKitchen(id), ids.kit);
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
    await pg.locator('#kd3').screenshot({ path: path.join(OUT, 'fr1-kitchen-open-' + TAG + '.png'), timeout: 120000 });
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
