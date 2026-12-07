// fa4: the opening animation in the window of the case furniture constructor (real browser, playwright, dist/kontur.html): «Открыть / Закрыть»
// — the frames at 0 / 0.3 / 0.8 s of a frozen clock (a door by the hinge, links and cups), a tap on one door opens only it, a drawer comes out with its
// box, the document is not changed (cfg.showOpen, the bill). Pictures tests/out/fa4-cw-*.png. No page errors.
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
    const shot = n => pg.locator('#cw3').screenshot({ path: path.join(OUT, 'fa4-cw-' + n + '.png'), timeout: 120000 });
    const mk = (prod, x0, x1, extra) =>
      pg.evaluate(
        ({ prod, x0, x1, extra }) => {
          const K = window.__kontur;
          K.sample('villa');
          K.S.ents.length = 0;
          const e = K.cwCreate([{ a: K.P(x0, 300), b: K.P(x1, 300) }], prod, x => ((x.layer = 'Мебель'), K.addEnt(x)));
          Object.assign(e.cfg, extra || {});
          K.changed();
          K.openCasework(e.id);
          return e.id;
        },
        { prod, x0, x1, extra }
      );
    const V = fn => pg.evaluate(fn);
    const T = ms => pg.evaluate(t => ((window.__T = t), window.__kontur.furnView.cw().pose(t), window.__kontur.furnView.cw().draw()), ms);
    const freeze = () =>
      pg.evaluate(() => {
        const v = window.__kontur.furnView.cw();
        window.__T = 1000;
        v.nowFn = () => window.__T;
      });
    const state = () =>
      pg.evaluate(() => {
        const v = window.__kontur.furnView.cw();
        return v.groups().map(g => [g, v.oa.target(g)]);
      });
    // --- 1. the wardrobe: all doors
    const id = await mk('wardrobe', 500, 2300, {});
    await pg.waitForTimeout(3000);
    const bill0 = await pg.evaluate(id => JSON.stringify(window.__kontur.byId(id).cfg), id);
    await pg.click('[data-cwm="3d"]');
    await pg.waitForTimeout(2500);
    await freeze();
    await pg.evaluate(() => window.__kontur.furnView.cw().show(document.getElementById('cw3'), window.__kontur.byId(window.__kontur.furnView.cw().id)));
    await shot('wardrobe-closed');
    const g0 = await state();
    ok(g0.length >= 2 && g0.every(x => x[1] === 0), 'closed: ' + JSON.stringify(g0));
    await pg.click('[data-cwm="open"]');
    await T(1000);
    await shot('wardrobe-t0');
    await T(1300);
    await shot('wardrobe-t300');
    await T(1800);
    await shot('wardrobe-t800');
    const g1 = await state();
    ok(g1.every(x => x[1] === 1), 'all doors open: ' + JSON.stringify(g1));
    const prs = await pg.evaluate(() => document.querySelector('[data-cwm="open"]').classList.contains('pri'));
    ok(prs, 'the button is pressed while open');
    // closes again
    await pg.click('[data-cwm="open"]');
    await T(1800 + 800);
    ok((await state()).every(x => x[1] === 0), 'closed again');
    // --- 2. one door by a tap
    await pg.evaluate(() => (window.__T = 5000));
    const box = await pg.locator('#cw3').boundingBox();
    let hit = null;
    for (let y = 0.25; y < 0.9 && !hit; y += 0.06)
      for (let x = 0.2; x < 0.85 && !hit; x += 0.05) {
        await pg.mouse.click(box.x + box.width * x, box.y + box.height * y);
        const s = await state();
        if (s.some(q => q[1] === 1)) hit = s;
      }
    ok(hit, 'a tap on a door opens a door');
    ok(hit.filter(q => q[1] === 1).length === 1 && hit.length >= 2, 'only one door opened: ' + JSON.stringify(hit));
    await T(5000 + 800);
    await shot('wardrobe-one-door');
    // the document is not changed
    const cfg1 = await pg.evaluate(id => JSON.stringify(window.__kontur.byId(id).cfg), id);
    ok(cfg1 === bill0, 'cfg is as it was (showOpen is not written)');
    // --- 3. the drawers
    const id2 = await mk('tumba', 0, 1200, { drawer: 'tandembox' });
    await pg.waitForTimeout(3000);
    await pg.click('[data-cwm="3d"]');
    await pg.waitForTimeout(2500);
    await freeze();
    await pg.click('[data-cwm="open"]');
    await T(1000 + 800);
    await shot('tumba-open');
    const sd = await state();
    ok(sd.length >= 2 && sd.every(x => x[1] === 1), 'drawers open');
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
