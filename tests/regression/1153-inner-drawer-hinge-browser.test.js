// fd9: a wardrobe like the one in the picture of the owner (real browser, dist/kontur.html): three inner drawers behind a hinged door; the door is open, the drawers are pulled
// out. The fronts stand 10 mm before the hinges, the false strips (36 mm: the swing of the hinge 30.5 mm + 5 mm) carry the runners, the hinges and the drawers do not meet in the
// whole run of the animation (the numbers: test 1152). Pictures tests/out/fd9-*.png: closed, open, X-ray, a close-up of the hinge side from the front and from above.
// No page errors.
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
    const shot = n => pg.locator('#cw3').screenshot({ path: path.join(OUT, 'fd9-' + n + '.png'), timeout: 120000 });
    const id = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const e = K.cwCreate([{ a: K.P(500, 300), b: K.P(1700, 300) }], 'shkaf', x => ((x.layer = 'Мебель'), K.addEnt(x)));
      e.secs[0].zones = [{ k: 'drawers', n: 3, h: 0 }];
      K.changed();
      K.openCasework(e.id);
      return e.id;
    });
    await pg.waitForTimeout(3000);
    await pg.click('[data-cwm="3d"]');
    await pg.waitForTimeout(3500);
    await pg.evaluate(() => {
      const v = window.__kontur.furnView.cw();
      window.__T = 1000;
      v.nowFn = () => window.__T;
      v.show(document.getElementById('cw3'), window.__kontur.byId(v.id));
    });
    const T = ms => pg.evaluate(t => ((window.__T = t), window.__kontur.furnView.cw().pose(t), window.__kontur.furnView.cw().draw()), ms);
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
    const xr = async on => {
      if ((await pg.evaluate(() => !!window.__kontur.furnView.cw().xray)) !== on) await pg.click('[data-cwm="xray"]');
    };
    const info = await pg.evaluate(() => {
      const K = window.__kontur,
        e = K.byId(K.furnView.cw().id);
      const G = K.cwGeom(e),
        S0 = G.secs[0];
      return { sp: S0.sp, yf: S0.yf, nl: G.items.filter(i => i.kind === 'idrawer').map(i => i.NL), dc: G.Dc };
    });
    ok(info.sp.L === 36 && info.nl.length === 3 && info.nl.every(n => n === 450), 'strip and NL in the window: ' + JSON.stringify(info));
    await pg.evaluate(() => window.__kontur.furnView.cw().draw());
    await cam([800, 600, 1250], 1.15, 0.3, 3300);
    await shot('closed');
    await pg.click('[data-cwm="open"]');
    await T(1000);
    await T(1000 + 400);
    await T(1000 + 700);
    await T(1000 + 1500);
    // the door stands edge-on to the camera in front: the section with the drawers, the hinge side on the right of the picture
    await cam([800, 830, 1250], 2.0, 0.25, 2300);
    await shot('open-front');
    await cam([620, 830, 1250], 1.9, 0.3, 950);
    await shot('open-hinge-side');
    await cam([620, 830, 2150], 1.9, 0.5, 950);
    await shot('open-hinge-side-top');
    await xr(true);
    await cam([800, 830, 1250], 2.0, 0.25, 2300);
    await shot('open-xray-front');
    await cam([620, 830, 1250], 1.9, 0.3, 950);
    await shot('open-xray-hinge-side');
    await cam([700, 700, 1250], 2.0, 1.45, 1600);
    await shot('open-xray-plan');
    await xr(false);
    // the drawers come back: the state returns
    await pg.click('[data-cwm="open"]');
    await T(1000 + 1500 + 800);
    ok(
      (await pg.evaluate(() => window.__kontur.furnView.cw().groups().map(g => window.__kontur.furnView.cw().oa.target(g)))).every(x => x === 0),
      'closed again'
    );
    await shot('closed-again');
    ok(errs.length === 0, 'page errors: ' + errs.join(' | '));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  } finally {
    if (env) {
      await env.b.close();
      env.srv.close();
    }
  }
})();
