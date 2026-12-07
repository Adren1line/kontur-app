// fa4: the kitchen window — «Открыть / Закрыть» (all fronts of the base and wall units, the drawers come out with their boxes) and «Рентген»
// (the carcass and the fronts translucent with thin edges, the hardware solid), a tap on one front opens it alone; the document is not changed.
// Pictures tests/out/fa4-kit-*.png. No page errors.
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
    const shot = n => pg.locator('#kd3').screenshot({ path: path.join(OUT, 'fa4-kit-' + n + '.png'), timeout: 120000 });
    const T = ms => pg.evaluate(t => ((window.__T = t), window.__kontur.furnView.k().pose(t), window.__kontur.furnView.k().draw()), ms);
    const state = () =>
      pg.evaluate(() => {
        const v = window.__kontur.furnView.k();
        return v.groups().map(g => [g, v.oa.target(g)]);
      });
    const id = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const k = K.addEnt({ type: 'kitchen', runs: [{ a: K.P(0, 0), b: K.P(3000, 0) }], cfg: K.kit.kitDefaults(), mods: [], layer: 'Кухня' });
      K.kit.kitAutofill(k);
      K.changed();
      K.openKitchen(k.id);
      return k.id;
    });
    await pg.waitForTimeout(2500);
    await pg.click('[data-kdm="3d"]');
    await pg.waitForTimeout(2500);
    const doc0 = await pg.evaluate(id => JSON.stringify(window.__kontur.byId(id)), id);
    await pg.evaluate(() => {
      const v = window.__kontur.furnView.k();
      window.__T = 1000;
      v.nowFn = () => window.__T;
    });
    await shot('closed');
    const g0 = await state();
    ok(g0.length >= 6 && g0.every(x => x[1] === 0), 'fronts: ' + g0.length);
    await pg.click('[data-kdm="open"]');
    await T(1300);
    await shot('t300');
    await T(1800);
    await shot('open');
    ok((await state()).every(x => x[1] === 1), 'all fronts open');
    await pg.click('[data-kdm="xray"]');
    await shot('open-xray');
    ok(await pg.evaluate(() => window.__kontur.furnView.k().xray), 'x-ray on');
    ok(await pg.evaluate(() => document.querySelector('[data-kdm="xray"]').classList.contains('pri')), 'x-ray button pressed');
    await pg.click('[data-kdm="open"]');
    await T(1800 + 800);
    await shot('closed-xray');
    ok((await state()).every(x => x[1] === 0), 'closed with the x-ray on');
    await pg.click('[data-kdm="xray"]');
    // a tap opens one front
    const box = await pg.locator('#kd3').boundingBox();
    let hit = null;
    for (let y = 0.3; y < 0.9 && !hit; y += 0.05)
      for (let x = 0.15; x < 0.9 && !hit; x += 0.04) {
        await pg.mouse.click(box.x + box.width * x, box.y + box.height * y);
        const s = await state();
        if (s.some(q => q[1] === 1)) hit = s;
      }
    ok(hit && hit.filter(q => q[1] === 1).length === 1, 'a tap opens one front: ' + JSON.stringify(hit && hit.filter(q => q[1] === 1)));
    await T(5000);
    await T(9000);
    await shot('one');
    const doc1 = await pg.evaluate(id => JSON.stringify(window.__kontur.byId(id)), id);
    ok(doc1 === doc0, 'the document is as it was');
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
