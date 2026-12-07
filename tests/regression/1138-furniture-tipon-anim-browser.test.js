// ft5: TIP-ON in the window of the case furniture (real browser, dist/kontur.html): a wall cabinet without handles with the pusher (cfg.handle push, cfg.tip adapter),
// the open animation by a frozen clock: closed (the plunger is pressed into the housing, the plate on the door touches it), 0.1 s (the plunger comes out and pushes the door),
// open (the plunger stays out), closed again (the door presses it in); the «Рентген» view keeps the pusher solid. Close-ups of the unit.
// Pictures tests/out/ft5-tipon-*.png. No page errors.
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
    const shot = n =>
      pg.locator('#cw3').screenshot({ path: path.join(OUT, 'ft5-tipon-' + n + '.png'), timeout: 120000 });
    const id = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const e = K.cwCreate([{ a: K.P(0, 300), b: K.P(900, 300) }], 'wallcab', x => ((x.layer = 'Мебель'), K.addEnt(x)));
      Object.assign(e.cfg, { handle: 'push', tip: 'adapter' });
      K.changed();
      K.openCasework(e.id);
      return e.id;
    });
    await pg.waitForTimeout(3000);
    await pg.click('[data-cwm="3d"]');
    await pg.waitForTimeout(2500);
    await pg.evaluate(() => {
      const v = window.__kontur.furnView.cw();
      window.__T = 1000;
      v.nowFn = () => window.__T;
      v.show(document.getElementById('cw3'), window.__kontur.byId(v.id));
    });
    const T = ms =>
      pg.evaluate(
        t => ((window.__T = t), window.__kontur.furnView.cw().pose(t), window.__kontur.furnView.cw().draw()),
        ms
      );
    // the camera on the pusher: the centre of the plunger from the meshes of the animated build
    const pos = await pg.evaluate(() => {
      // the entities of the window in the groups of the links (hinge links and the plunger): the one farthest from the hinge side is the plunger
      const v = window.__kontur.furnView.cw();
      const ls = (v.meshes || []).filter(en => /L$/.test(en.grp || '') && en.hw);
      const cs = ls.map(en => {
        const lo = [1e9, 1e9, 1e9],
          hi = [-1e9, -1e9, -1e9];
        for (let i = 0; i < en.pos0.length; i += 3)
          for (let k = 0; k < 3; k++)
            ((lo[k] = Math.min(lo[k], en.pos0[i + k])), (hi[k] = Math.max(hi[k], en.pos0[i + k])));
        return { c: lo.map((x, k) => (x + hi[k]) / 2), n: en.n, s: hi.map((x, k) => x - lo[k]) };
      });
      const pl = cs.filter(q => q.s[1] > 30 && q.s[1] < 45 && q.s[0] < 20); // the plunger: 38 mm long (the stroke), a thin rod
      return { n: pl.length, c: pl.length ? pl[0].c : null, ys: pl.map(q => q.c[1]) };
    });
    ok(pos.n >= 1 && pos.c, 'the plunger is in the window: ' + JSON.stringify(pos));
    const near = (yaw, pitch, dist) =>
      pg.evaluate(
        ({ c, yaw, pitch, dist }) => {
          const v = window.__kontur.furnView.cw();
          v.tgt[0] = c[0];
          v.tgt[1] = c[1];
          v.tgt[2] = c[2];
          v.yaw = yaw;
          v.pitch = pitch;
          v.dist = dist;
          v.draw();
        },
        { c: pos.c, yaw, pitch, dist }
      );
    await pg.evaluate(() => window.__kontur.furnView.cw().draw());
    await shot('closed-overview');
    await pg.click('[data-cwm="xray"]');
    ok(await pg.evaluate(() => window.__kontur.furnView.cw().xray), 'x-ray on');
    await near(-1.57, 1.3, 260);
    await shot('closed-unit');
    const open = pg.click('[data-cwm="open"]');
    await open;
    await T(1000);
    await T(1000 + 100); // 0.1 s: the plunger comes out, the door is pushed
    await shot('push-unit');
    await T(1000 + 800);
    await near(-1.57, 1.3, 260);
    await shot('open-unit');
    await near(-2.3, 0.42, 2600);
    await shot('open-overview-xray');
    // the same without the x-ray: the unit is hidden behind the doors (the doors are open here, it is seen from the side)
    await pg.click('[data-cwm="xray"]');
    ok(!(await pg.evaluate(() => window.__kontur.furnView.cw().xray)), 'x-ray off');
    await near(-1.57, 1.3, 260);
    await shot('open-solid-unit');
    await pg.click('[data-cwm="xray"]');
    // closes: the door presses the plunger in
    await pg.click('[data-cwm="open"]');
    await T(1900 + 0);
    await T(1900 + 560);
    await shot('closing-unit');
    await T(1900 + 800);
    await shot('closed-again-unit');
    ok(
      (
        await pg.evaluate(() =>
          window.__kontur.furnView
            .cw()
            .groups()
            .map(g => window.__kontur.furnView.cw().oa.target(g))
        )
      ).every(x => x === 0),
      'closed again'
    );
    // --- ft5b: a wardrobe of three doors with the pusher (the window): the plates ride with the doors, the pushers keep off the hinges, horizontal places, inner drawers
    const wid = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const e = K.cwCreate(
        [{ a: K.P(500, 300), b: K.P(2300, 300) }],
        'wardrobe',
        x => ((x.layer = 'Мебель'), K.addEnt(x))
      );
      Object.assign(e.cfg, { handle: 'push', tip: 'adapter' });
      K.changed();
      K.openCasework(e.id);
      return e.id;
    });
    await pg.waitForTimeout(3000);
    await pg.click('[data-cwm="3d"]');
    await pg.waitForTimeout(3500);
    const frozen = () =>
      pg.evaluate(() => {
        const v = window.__kontur.furnView.cw();
        window.__T = 1000;
        v.nowFn = () => window.__T;
        v.show(document.getElementById('cw3'), window.__kontur.byId(v.id));
      });
    await frozen();
    const xr = async on => {
      if ((await pg.evaluate(() => !!window.__kontur.furnView.cw().xray)) !== on) await pg.click('[data-cwm="xray"]');
    };
    const cam = (t, yaw, pitch, dist) =>
      pg.evaluate(
        ({ t, yaw, pitch, dist }) => {
          const v = window.__kontur.furnView.cw();
          v.tgt[0] = t[0];
          v.tgt[1] = t[1];
          v.tgt[2] = t[2];
          v.yaw = yaw;
          v.pitch = pitch;
          v.dist = dist;
          v.draw();
        },
        { t, yaw, pitch, dist }
      );
    const ents = () =>
      pg.evaluate(() => {
        const v = window.__kontur.furnView.cw();
        const bb = en => {
          const lo = [1e9, 1e9, 1e9],
            hi = [-1e9, -1e9, -1e9];
          for (let i = 0; i < en.pos.length; i += 3)
            for (let k = 0; k < 3; k++)
              ((lo[k] = Math.min(lo[k], en.pos[i + k])), (hi[k] = Math.max(hi[k], en.pos[i + k])));
          return [lo, hi];
        };
        return (v.meshes || []).filter(en => en.grp).map(en => ({ grp: en.grp, hw: en.hw, n: en.n, bb: bb(en) }));
      });
    await pg.evaluate(() => window.__kontur.furnView.cw().draw());
    await cam([1400, 600, 1150], 1.15, 0.35, 4300);
    await shot('wardrobe-closed');
    await pg.click('[data-cwm="open"]');
    await T(1000);
    await T(1000 + 400);
    await T(1000 + 700); // the doors are open, the drawers start
    await T(1000 + 1500);
    await cam([1400, 800, 1150], 1.15, 0.45, 4300);
    await shot('wardrobe-open');
    const es = await ents();
    // the plate of every door lies in the box of its door (the plate is a small hw entity of the group of the door; the door is the biggest non-hw entity of it)
    for (const g of [...new Set(es.map(q => q.grp))].filter(x => /^f\d+$/.test(x))) {
      const door = es.filter(q => q.grp === g && !q.hw).sort((a, b) => b.n - a.n)[0];
      const plates = es.filter(q => q.grp === g && q.hw && q.n === 1128);
      ok(door && plates.length >= 1, 'door and plates of ' + g);
      for (const pl of plates)
        for (let k = 0; k < 3; k++)
          ok(
            pl.bb[0][k] >= door.bb[0][k] - 2 && pl.bb[1][k] <= door.bb[1][k] + 2,
            `${g}: the plate is on the open door (axis ${k})`
          );
    }
    // the inner drawers came out: the groups «i…» moved (their fronts are at the front of the carcass line)
    const ig = [...new Set(es.map(q => q.grp))].filter(x => /^i\d+$/.test(x));
    ok(ig.length >= 1, 'inner drawers have groups: ' + ig.join(','));
    await T(1000 + 1500);
    // the drawer closes first: on the way back (all closed) the state returns
    await pg.click('[data-cwm="open"]');
    await T(1000 + 1500 + 800);
    ok(
      (
        await pg.evaluate(() =>
          window.__kontur.furnView
            .cw()
            .groups()
            .map(g => window.__kontur.furnView.cw().oa.target(g))
        )
      ).every(x => x === 0),
      'the wardrobe is closed again'
    );
    await shot('wardrobe-closed-again');
    // the pushers on the partition between the doors, x-ray close-up from the front
    await xr(true);
    await cam([1700, 860, 250], 1.3, 0.3, 500);
    await shot('partition-hinge-tipon');
    await xr(false);
    // horizontal places: under the top and on the bottom (the door at the right edge)
    for (const pos of ['top', 'bottom']) {
      await pg.evaluate(
        ({ id, pos }) => {
          const K = window.__kontur;
          K.byId(id).cfg.tipPos = pos;
          K.changed();
        },
        { id: wid, pos }
      );
      await pg.waitForTimeout(2500);
      await frozen();
      await xr(true);
      await cam([992, 860, pos === 'top' ? 2330 : 110], 1.3, pos === 'top' ? -0.15 : 0.4, 450);
      await shot('horizontal-' + pos + '-closed');
      await pg.click('[data-cwm="open"]');
      await T(1000);
      await T(1000 + 130);
      await shot('horizontal-' + pos + '-push');
      await T(1000 + 1500);
      await pg.click('[data-cwm="open"]');
      await T(1000 + 1500 + 800);
      await xr(false);
    }
    // --- the corpus (cabinets.js) in the main 3D view: doors with the pusher open by the same law, no errors
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.S.ents.length = 0;
      const c = { ...K.cbDefaults('custom'), w: 900, tip: 'adapter' };
      const e = { type: 'cab', layer: 'Мебель', p: K.P(450, 300), rot: 0, z: 0, cfg: c };
      K.addEnt(e);
      window.__cab = e;
      K.changed();
      K.setView('3d');
    });
    await pg.waitForFunction(
      () => {
        const K = window.__kontur;
        return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
      },
      null,
      { timeout: 60000 }
    );
    await pg.waitForTimeout(2500);
    const cabParts = await pg.evaluate(() => {
      const o = window.__kontur.V3.objs.get(window.__cab.id).obj;
      let n = 0,
        hw = 0;
      o.traverse(m => {
        if (m.isMesh) {
          n++;
          if (m.userData && m.userData.hw) hw++;
        }
      });
      return { n, hw, groups: window.__kontur.furnAnim.groups(window.__cab.id) };
    });
    ok(cabParts.n > 10 && cabParts.groups.length >= 1, 'corpus built: ' + JSON.stringify(cabParts));
    await pg.evaluate(() => {
      window.__kontur.furnAnim.toggle(window.__cab.id);
    });
    await pg.waitForTimeout(1500);
    // the plate of the corpus door in the main 3D lies in the box of the open door (it rides with the door)
    const onDoor = await pg.evaluate(() => {
      const o = window.__kontur.V3.objs.get(window.__cab.id).obj;
      o.updateMatrixWorld(true);
      let door = null,
        plate = null;
      o.traverse(m => {
        if (!m.isMesh) return;
        const p = m.userData.part || '';
        if (/^Фасады/.test(p) && m.userData.grp === 'c0') (door = door || new THREE.Box3()).expandByObject(m);
        if (/пластина на саморезы/.test(p) && m.userData.grp === 'c0')
          (plate = plate || new THREE.Box3()).expandByObject(m);
      });
      return door && plate ? door.expandByScalar(2).containsBox(plate) : null;
    });
    ok(onDoor === true, 'the plate of the corpus door is on the open door: ' + onDoor);
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(500);
    await pg.screenshot({ path: path.join(OUT, 'ft5-tipon-cab-open.png') });
    ok(errs.length === 0, 'page errors: ' + errs.join(' | '));
    await env.b.close();
    env.srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.message);
    try {
      env && (await env.b.close(), env.srv.close());
    } catch (e) {}
  }
})();
