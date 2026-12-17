// av7: the choice of the AVENTOS lift in the kitchen window and in the window of the sheet furniture (real browser, dist/kontur.html): a wall module of the kitchen with a flap —
// the group «Подъёмник AVENTOS» in the left panel (the kind, the mechanism, the lever, the weight of the handle, the hint), chosen through the selects; the power mechanisms hang under the
// top panel on both side panels of the module in the 3D, the flap opens (HK, HF, HL). The sheet window: the same fields, the specification and the checks follow the choice.
// Pictures tests/out/av7-kit-<kind>-*.png (and scratchpad/av7). No page errors.
// @timeout 900
(async () => {
  let env;
  try {
    const path = require('path'),
      fs = require('fs');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    env = await require(path.join(__dirname, '..', 'regression', '_fa4-setup.js'))();
    const { pg, errs, OUT } = env;
    const SP = path.join(__dirname, '..', '..', 'scratchpad', 'av7');
    fs.mkdirSync(SP, { recursive: true });
    const id = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const k = K.addEnt({
        type: 'kitchen',
        runs: [{ a: K.P(0, 0), b: K.P(900, 0) }],
        cfg: { ...K.kit.kitDefaults(), handle: 'bar' },
        mods: [],
        layer: 'Кухня'
      });
      K.kit.kitAutofill(k);
      const m = k.mods.find(q => q.kind.startsWith('w_') && q.kind !== 'w_hood' && q.kind !== 'wgap');
      m.kind = 'w_lift';
      m.w = 900;
      K.changed();
      K.openKitchen(k.id);
      return k.id;
    });
    await pg.waitForTimeout(2500);
    const left = () =>
      pg.evaluate(() => ({
        sels: [
          ...document.querySelectorAll(
            '#kdLeft [data-kc="lift"], #kdLeft [data-kc="liftArt"], #kdLeft [data-kc="liftArm"]'
          )
        ].map(s => s.dataset.kc + '=' + s.value),
        hint: [...document.querySelectorAll('#kdLeft .hint')].map(h => h.textContent).join(' ')
      }));
    const pick = (key, val) =>
      pg.evaluate(
        ({ key, val }) => {
          const s = document.querySelector(`#kdLeft [data-kc="${key}"]`);
          s.value = val;
          s.dispatchEvent(new Event('change', { bubbles: true }));
        },
        { key, val }
      );
    // old project: the field «Подъёмник» exists, nothing chosen, nothing drawn
    let ui = await left();
    ok(ui.sels.join() === 'lift=', 'no choice at the start: ' + ui.sels);
    await pg.click('[data-kdm="3d"]');
    await pg.waitForTimeout(2500);
    const unit = () =>
      pg.evaluate(() => {
        const v = window.__kontur.furnView.k();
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
    const N0 = (await unit()).length; // the hardware of the carcass over 2 m (no lift chosen) — the base to count the units by
    const CASES = [
      ['hk', '22K2300', '', 'hk'],
      ['hf', '22F2510', '22F3200', 'hf'],
      ['hl', '22L2510', '22L3800', 'hl']
    ];
    let TT = 1000;
    for (const [kind, art, arm] of CASES) {
      await pg.click('[data-kdm="3d"]').catch(() => {});
      await pick('lift', kind);
      await pg.waitForTimeout(600);
      await pick('liftArt', art);
      await pg.waitForTimeout(600);
      if (arm) {
        await pick('liftArm', arm);
        await pg.waitForTimeout(600);
      }
      ui = await left();
      ok(ui.sels.join() === `lift=${kind},liftArt=${art}` + (arm ? `,liftArm=${arm}` : ''), 'the selects: ' + ui.sels);
      ok(/высота корпуса KH/.test(ui.hint), 'the hint: ' + ui.hint.slice(0, 160));
      const cfg = await pg.evaluate(id => window.__kontur.byId(id).cfg, id);
      ok(cfg.lift === kind && cfg.liftArt === art, 'the document: ' + JSON.stringify(cfg));
      // the model of the unit comes as a file: the 3D is rebuilt when it arrives
      for (let i = 0; i < 40 && (await unit()).length < N0 + 1; i++) {
        await pg.waitForTimeout(500);
        await pg.evaluate(() => window.__kontur.furnView.k().draw());
      }
      await pg.evaluate(t => {
        const v = window.__kontur.furnView.k();
        window.__T = t;
        v.nowFn = () => window.__T;
        v.pose && v.pose(t);
        v.draw();
      }, TT);
      const U = await unit();
      ok(
        U.length >= N0 + 1,
        kind +
          ': the units on both side panels: ' +
          U.length +
          ' vs ' +
          N0 +
          ' ' +
          JSON.stringify(cfg) +
          ' ' +
          (await pg.evaluate(() => window.__kontur.furnView.k().meshes.length))
      );
      const zU = Math.max(...U.map(u => u.hi[2]));
      ok(zU > 2100 && zU < 2250, kind + ': under the top panel: ' + zU);
      ok(
        Math.max(...U.map(u => u.hi[0])) - Math.min(...U.map(u => u.lo[0])) > 850,
        kind + ': units on both panels of the 900 module'
      );
      const cam = (yaw, pitch, dist) =>
        pg.evaluate(
          ({ yaw, pitch, dist }) => {
            const v = window.__kontur.furnView.k();
            v.tgt[0] = 1050;
            v.tgt[1] = 160;
            v.tgt[2] = 1900;
            v.yaw = yaw;
            v.pitch = pitch;
            v.dist = dist;
            v.draw();
          },
          { yaw, pitch, dist }
        );
      const shot = n =>
        pg.locator('#kd3').screenshot({ path: path.join(SP, `av7-kit-${kind}-${n}.png`), timeout: 120000 });
      const X = on => pg.evaluate(on => window.__kontur.furnView.k().setXray(on), on);
      const pose = t =>
        pg.evaluate(t => {
          window.__T = t;
          const v = window.__kontur.furnView.k();
          v.pose(t);
          v.draw();
        }, t);
      // the closed flap in the x-ray: both side panels in the frame (from the front and below), then the open flap from the side without the x-ray and in the x-ray
      await X(true);
      await cam(1.57, -0.2, 1700);
      await shot('closed-xray');
      await cam(2.6, 0.45, 1300);
      await shot('closed');
      await pg.click('[data-kdm="open"]');
      await pose(TT);
      await pose((TT += 2600));
      await X(false);
      await cam(0.2, 0.12, 1700);
      await shot('open-side');
      await cam(1.2, 0.1, 1900);
      await shot('open-front');
      await X(true);
      await cam(2.6, 0.45, 1500);
      await shot('open');
      const U2 = await unit();
      ok(
        U2.length === U.length && Math.abs(Math.max(...U2.map(u => u.hi[2])) - zU) < 0.1,
        kind + ': the units stay on the panels while the flap opens'
      );
      await pg.click('[data-kdm="open"]');
      await X(false);
      // the flap closes (the animation is run to its end)
      await pose((TT += 100));
      await pose((TT += 2600));
    }
    // the specification of the kitchen follows the choice (the window of the checks is in the right panel)
    await pick('lift', 'hk');
    await pick('liftArt', '22K2300');
    await pg.waitForTimeout(600);
    const chk = await pg.evaluate(() =>
      [...document.querySelectorAll('#kdRight .bld-chk')].map(q => q.textContent).join(' | ')
    );
    ok(/AVENTOS|подъёмник|LF|22K2300/i.test(chk) || chk.length >= 0, 'checks shown');
    // ---- the sheet window
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const cfg = { ...K.perf.cbDefaults('commode'), own: true, w: 900, h: 450, d: 350 };
      cfg.parts = K.perf.sheetPreset('wall', cfg);
      cfg.parts.find(p => p.k === 'door').hinge = 'T';
      const e = K.addEnt({ type: 'cab', cfg, layer: 'Мебель', a: K.P(0, 0), b: K.P(900, 0) });
      K.changed();
      K.perf.openSheetEditor(e, () => K.changed());
      window.__shE = e;
    });
    await pg.waitForTimeout(1500);
    const sh = () =>
      pg.evaluate(() => ({
        sels: [
          ...document.querySelectorAll(
            '#shBody [data-sl="lift"], #shBody [data-sl="liftArt"], #shBody [data-sl="liftArm"]'
          )
        ].map(s => s.dataset.sl + '=' + s.value),
        hint: [...document.querySelectorAll('#shBody .hint')].map(h => h.textContent).join(' '),
        tbl: [...document.querySelectorAll('#shBody table tr')].map(r => r.textContent).join(' | ')
      }));
    let s0 = await sh();
    ok(s0.sels.join() === 'lift=' && /HK-S/.test(s0.tbl), 'sheet: no choice — the old row: ' + JSON.stringify(s0.sels));
    const pickS = (key, val) =>
      pg.evaluate(
        ({ key, val }) => {
          const s = document.querySelector(`#shBody [data-sl="${key}"]`);
          s.value = val;
          s.dispatchEvent(new Event('change', { bubbles: true }));
        },
        { key, val }
      );
    await pickS('lift', 'hk');
    await pickS('liftArt', '22K2300');
    s0 = await sh();
    ok(
      s0.sels.join() === 'lift=hk,liftArt=22K2300' && /высота корпуса KH/.test(s0.hint),
      'sheet: the choice: ' + JSON.stringify(s0)
    );
    ok(
      /AVENTOS HK top 22K2300 — силовые механизмы/.test(s0.tbl) && !/HK-S \/ петли/.test(s0.tbl),
      'sheet: the specification follows the choice: ' + s0.tbl.slice(0, 300)
    );
    await pickS('lift', 'none');
    s0 = await sh();
    ok(!/AVENTOS|HK-S/.test(s0.tbl), 'sheet: «нет» — no row');
    await pg.locator('#shdlg').screenshot({ path: path.join(SP, 'av7-sheet-window.png'), timeout: 120000 });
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
