// av1: the AVENTOS lift chosen by hand in the window of the case furniture (real browser, dist/kontur.html): a wardrobe with the antresol «подъёмник Blum AVENTOS» —
// HK top (22K2300), HL top (22L2510 + lever 22L3800), HF top (22F2510 + lever 22F3200); the power mechanisms hang under the top panel on both side panels; the flap opens up (open animation);
// the selects of the kind / mechanism / lever and the hint are in the window. Pictures tests/out/av1-<kind>-*.png. No page errors.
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
    const CASES = [
      ['hk', '22K2300', '', 450],
      ['hl', '22L2510', '22L3800', 450],
      ['hf', '22F2510', '22F3200', 500]
    ];
    for (const [kind, art, arm, antH] of CASES) {
      await pg.evaluate(
        ({ kind, art, arm, antH }) => {
          const K = window.__kontur;
          K.sample('villa');
          K.S.ents.length = 0;
          const e = K.cwCreate([{ a: K.P(0, 300), b: K.P(900, 300) }], 'wardrobe', x => ((x.layer = 'Мебель'), K.addEnt(x)));
          Object.assign(e.cfg, { topFill: 'ant', antH, antOpen: 'lift', lift: kind, liftArt: art, liftArm: arm });
          K.changed();
          K.openCasework(e.id);
        },
        { kind, art, arm, antH }
      );
      await pg.waitForTimeout(3000);
      // the selects of the choice and the hint are in the left panel
      const ui = await pg.evaluate(() => ({
        sels: [...document.querySelectorAll('#cwLeft [data-cw="lift"], #cwLeft [data-cw="liftArt"], #cwLeft [data-cw="liftArm"]')].map(s => s.dataset.cw + '=' + s.value),
        hint: [...document.querySelectorAll('#cwLeft .hint')].map(h => h.textContent).join(' ')
      }));
      ok(ui.sels.join() === `lift=${kind},liftArt=${art}` + (arm ? `,liftArm=${arm}` : ''), 'the selects: ' + ui.sels);
      ok(/высота корпуса KH/.test(ui.hint), 'the hint of the kind: ' + ui.hint.slice(0, 120));
      await pg.click('[data-cwm="3d"]');
      await pg.waitForTimeout(3500);
      await pg.evaluate(() => {
        const v = window.__kontur.furnView.cw();
        window.__T = 1000;
        v.nowFn = () => window.__T;
        v.show(document.getElementById('cw3'), window.__kontur.byId(v.id));
      });
      const unit = () =>
        pg.evaluate(() => {
          const v = window.__kontur.furnView.cw();
          const r = [];
          for (const en of v.meshes || [])
            if (en.hw && !en.grp && en.n > 1000) {
              const lo = [1e9, 1e9, 1e9],
                hi = [-1e9, -1e9, -1e9];
              for (let i = 0; i < en.pos0.length; i += 3)
                for (let k = 0; k < 3; k++) {
                  lo[k] = Math.min(lo[k], en.pos0[i + k]);
                  hi[k] = Math.max(hi[k], en.pos0[i + k]);
                }
              if (hi[2] > 2000 && hi[2] - lo[2] < 400) r.push({ lo, hi });
            }
          return r;
        });
      const U = await unit();
      // av5: the top of the unit under the top panel (2384) by the instruction of Blum (aventos.js AV_MOUNT): HK top 3 mm, HL 4 mm, HF 66.5 mm (KH < 520)
      const zU = Math.max(...U.map(u => u.hi[2]));
      const zW = { hk: [2381], hl: [2380], hf: [2384 - 66.5, 2384 - 89] }[kind]; // HF: 66.5 for KH < 520, else 89 (KH — the cabinet of the antresol)
      ok(U.length > 0 && zW.some(z => Math.abs(zU - z) < 0.6), kind + ': the unit hangs under the top panel by the instruction (' + zW + '): ' + JSON.stringify(U.map(u => u.hi[2])));
      ok(Math.min(...U.map(u => u.lo[0])) < 20 && Math.max(...U.map(u => u.hi[0])) > 880, kind + ': units on the outer panels of both sections');
      const cam = (yaw, pitch, dist) =>
        pg.evaluate(
          ({ yaw, pitch, dist }) => {
            const v = window.__kontur.furnView.cw();
            v.tgt[0] = 30;
            v.tgt[1] = 600;
            v.tgt[2] = 2280;
            v.yaw = yaw;
            v.pitch = pitch;
            v.dist = dist;
            v.draw();
          },
          { yaw, pitch, dist }
        );
      const shot = n => pg.locator('#cw3').screenshot({ path: path.join(OUT, `av1-${kind}-${n}.png`), timeout: 120000 });
      await pg.click('[data-cwm="xray"]');
      await cam(2.6, 0.5, 1000);
      await shot('closed-unit');
      await pg.click('[data-cwm="open"]');
      await pg.evaluate(() => {
        window.__T = 1000;
        const v = window.__kontur.furnView.cw();
        v.pose(1000);
        v.draw();
      });
      await pg.evaluate(() => {
        window.__T = 3400;
        const v = window.__kontur.furnView.cw();
        v.pose(3400);
        v.draw();
      });
      await cam(2.6, 0.5, 1300);
      await shot('open-unit');
      await pg.click('[data-cwm="xray"]');
      await cam(2.3, 0.25, 2600);
      await shot('open');
      const U2 = await unit();
      ok(U2.length === U.length && Math.abs(U2[0].hi[2] - U[0].hi[2]) < 0.1, kind + ': the units stay on the panels while the flap opens');
      await pg.click('[data-cwm="open"]');
    }
    ok(errs.length === 0, 'page errors: ' + errs.join(' | '));
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: ' + e.message);
    process.exitCode = 1;
  } finally {
    if (env) {
      await env.b.close();
      env.srv.close();
    }
  }
})();
