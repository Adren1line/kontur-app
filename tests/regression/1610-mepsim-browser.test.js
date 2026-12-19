// The simulation of the sewer in the MEP mode, in the browser (blocks/mep/mepsim-ui.js, mepsim-view.js; the layer of a simulation of view3d/flow-fx.js):
// nothing is shown until the user starts the run; the panel lists the fixtures docked with the assembly; «Запустить» shows the water in the pipes (the level
// by the filling, the bands that run, the colour by the state); a switch of a fixture changes the picture at once; the errors stand at their places and in
// the list (a click turns the camera); «запустить отсюда» shows only the way down; the pause and the speed; the design case by the norm; a back slope shows
// standing water. Pictures and a series of frames: scratchpad/sim1/.
// @timeout 600
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const simScene = require('../fixtures/mepsim-scene.js');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'scratchpad', 'sim1');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    ok(fs.existsSync(path.join(DIST, 'models', 'poloplast-02144.kmb')), 'dist/models is not built (npm run build)');
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        r.statusCode = 404;
        return r.end();
      }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const m = r
        .request()
        .url()
        .match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
        return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    const idle = () =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
    const shot = n => pg.screenshot({ path: path.join(OUT, n + '.png') });
    // --- the scene
    const R = await pg.evaluate(
      async src => {
        const K = window.__kontur,
          A = K.asm;
        K.sample('villa');
        const G = { S: K.S, P: K.P, addEnt: K.addEnt, FIXK: K.FIXK, asmSys: A.asmSys, asmAdd: A.asmAdd, asmLine: A.asmLine, asmBranch: A.asmBranch, asmChain: A.asmChain, asmAim: A.asmAim, asmSetLen: A.asmSetLen, asmPart: A.asmPart, asmPortsW: A.asmPortsW, pkFind: A.pkFind, mepmSetSlope: K.mep.mepmSetSlope, entPorts: A.entPorts };
        const r = new Function('G', 'return (' + src + ')(G)')(G);
        const a = K.byId(r.id);
        for (const pt of a.parts) if (pt.prm && pt.prm.rec) await K.libModelWhen(pt.prm.rec);
        K.changed();
        K.setView('3d');
        // the scene is put together whole: every docking holds, the assembly has no remarks
        r.gaps = A.asmDocks(a).map(d => Math.round(d.gap * 10) / 10);
        r.checks = A.asmChecks(a).map(c => c.msg);
        return r;
      },
      simScene.toString()
    );
    ok(!R.info.msgs.length, 'the assembly is put together: ' + R.info.msgs.join(' '));
    ok(R.gaps.length === 5 && R.gaps.every(g => g < 5) && !R.checks.length, 'every docking holds, no remarks of the assembly: ' + JSON.stringify([R.gaps, R.checks]));
    await idle();
    await pg.evaluate(id => window.__kontur.mep.mepmEnter({ asm: id }), R.id);
    await pg.waitForTimeout(900);
    const cam = (t, off) =>
      pg.evaluate(
        ([t, off]) => {
          const K = window.__kontur,
            V3 = K.V3;
          const c = new THREE.Vector3(...t);
          V3.ctl.target.copy(c);
          V3.cam.position.copy(c).add(new THREE.Vector3(...off));
          V3.cam.lookAt(c);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3();
        },
        [t, off]
      );
    await cam([1900, 850, 150], [-700, -2300, 3600]);
    await pg.waitForTimeout(900);
    const st = () =>
      pg.evaluate(() => {
        const K = window.__kontur,
          M = K.sim.MEPSIM,
          F = K.flowFxState;
        const res = M.res;
        const mesh = F.simGroup && F.simGroup.children.find(o => o.userData.sim);
        return {
          on: M.on,
          open: M.open,
          water: !!F.simGroup,
          tris: mesh ? mesh.geometry.index.count / 3 : 0,
          marks: F.simLabels.length,
          rate: F.simRate,
          total: res ? res.total : null,
          errs: res ? res.errs.map(e => e.code) : [],
          segs: res ? res.segs.filter(s => s.q > 0).length : 0,
          all: res ? res.segs.length : 0,
          from: res ? res.from : null,
          sim: JSON.stringify((K.S.x || {}).sim || null),
          rows: document.querySelectorAll('#mepsim .mepsim-fx').length,
          checked: [...document.querySelectorAll('#mepsim .mepsim-fx input:checked')].length,
          errRows: document.querySelectorAll('#mepsim .mepm-chk').length,
          text: (document.querySelector('#mepsim') || {}).textContent || ''
        };
      });
    const click = async sel => {
      await pg.click(sel);
      await pg.waitForTimeout(350);
    };
    // --- 1. nothing by itself: the button is in the bar, no water, no panel
    let s = await st();
    ok((await pg.locator('#mepmBar #mepsimBtn').count()) === 1, 'the button «Симуляция» is in the bar of the mode');
    ok(!s.on && !s.open && !s.water && s.sim === 'null', 'nothing is counted or shown until the user asks: ' + JSON.stringify(s));
    await shot('00-before');
    // --- 2. the panel: the fixtures docked with the assembly; opening it starts nothing
    await click('#mepsimBtn');
    s = await st();
    ok(s.open && !s.on && !s.water && s.rows === 4 && s.checked === 0, 'the panel lists four fixtures, nothing runs: ' + JSON.stringify([s.open, s.on, s.rows, s.checked]));
    ok(/Унитаз/.test(s.text) && /1,6 л\/с/.test(s.text) && /Умывальник/.test(s.text) && /0,15 л\/с/.test(s.text) && /Ванна/.test(s.text) && /Стиральная машина/.test(s.text), 'the fixtures with their flows');
    ok(/запускается только вручную/.test(s.text), 'the hint: by hand only');
    // the toilet runs — the scenario goes to the project, still no picture
    const fxSel = n => `#mepsim .mepsim-fx:has-text("${n}") input`;
    await click(fxSel('Унитаз'));
    s = await st();
    ok(!s.on && !s.water && new RegExp(`"${R.wc}:k":1`).test(s.sim), 'the switch «льёт» is kept in the project, nothing is shown yet: ' + s.sim);
    // --- 3. the run: the water of the toilet from its outlet to the riser
    await click('#mepsim [data-s="run"]');
    s = await st();
    ok(s.on && s.water && s.tris > 50 && Math.abs(s.total - 1.6) < 1e-9 && s.errs.length === 0, 'the run: 1,6 l/s to the riser, the water is drawn: ' + JSON.stringify([s.on, s.tris, s.total, s.errs]));
    ok(s.segs >= 5 && s.segs < s.all, 'only the pieces of the way of the toilet carry water: ' + s.segs + ' of ' + s.all);
    ok(!/"segs"|"errs"/.test(s.sim), 'the result is not written to the project');
    // a series of frames of the running bands (the time of the effect is set by hand: 0, 0,12 s, 0,24 s)
    const frames = [];
    for (const [i, t] of [0, 0.12, 0.24].entries()) {
      await pg.evaluate(t => window.__kontur.flowFxFreeze(t), t);
      await pg.waitForTimeout(250);
      frames.push(await pg.screenshot({ path: path.join(OUT, `10-wc-frame${i}.png`) }));
    }
    ok(!frames[0].equals(frames[1]) && !frames[1].equals(frames[2]), 'the bands move from frame to frame');
    // close: the level of the water in the DN110 pipe (h/d 0,25)
    await cam([1000, 330, 200], [700, -900, 750]);
    await idle();
    await pg.waitForTimeout(500);
    await shot('11-wc-close');
    await cam([1900, 850, 150], [-700, -2300, 3600]);
    await pg.evaluate(() => window.__kontur.flowFxFreeze(null));
    // --- 4. a switch changes the picture at once
    await click(fxSel('Умывальник'));
    s = await st();
    ok(s.on && Math.abs(s.total - 1.75) < 1e-9 && s.checked === 2, 'the basin is switched on: 1,75 l/s at once: ' + s.total);
    const t1 = s.tris;
    // --- 5. all the fixtures: the DN50 branch of the bath and the washing machine overflows, the bath is backed up
    await click('#mepsim [data-s="all"]');
    s = await st();
    ok(Math.abs(s.total - 3.85) < 1e-9 && s.checked === 4 && s.tris > t1, 'all run: 3,85 l/s: ' + s.total);
    ok(s.errs.join() === 'over,backup' && s.marks === 2 && s.errRows === 2, 'an overflow and a back-up: in the list and at their places: ' + JSON.stringify([s.errs, s.marks, s.errRows]));
    ok(/Переполнение\. Труба DN50: переполнение — расход 2,1 л\/с больше наибольшей пропускной способности 1,79 л\/с/.test(s.text) && /Что менять: увеличьте диаметр до DN90 или уклон до/.test(s.text) && !/DN75/.test(s.text), 'the reason, the numbers and what to change: ' + s.text.slice(s.text.indexOf('Переполнение.'), s.text.indexOf('Переполнение.') + 260));
    await pg.evaluate(() => window.__kontur.flowFxFreeze(0.1));
    await pg.waitForTimeout(300);
    await shot('20-all-errors');
    // a click on the error turns the camera to its place
    const t0 = await pg.evaluate(() => window.__kontur.V3.ctl.target.toArray());
    await click('#mepsim .mepm-chk.bad');
    const tg = await pg.evaluate(() => ({ t: window.__kontur.V3.ctl.target.toArray(), at: window.__kontur.sim.MEPSIM.res.errs[0].at, sel: window.__kontur.mep.MEPM.ed.sel.length }));
    ok(Math.hypot(tg.t[0] - tg.at[0], tg.t[1] - tg.at[1], tg.t[2] - tg.at[2]) < 1 && Math.hypot(tg.t[0] - t0[0], tg.t[1] - t0[1]) > 50 && tg.sel === 1, 'the camera looks at the place of the error, the piece is selected: ' + JSON.stringify(tg));
    await pg.waitForTimeout(400);
    await shot('21-error-close');
    // the pieces with their numbers
    await click('#mepsim [data-s="tab"][data-v="seg"]');
    s = await st();
    ok(/Труба DN110 · i 20/.test(s.text) && /3,85 л\/с · h\/d 0,4 · 1,25 м\/с/.test(s.text), 'the pieces: the flow, the filling, the velocity: ' + s.text.slice(s.text.indexOf('Участки'), s.text.indexOf('Участки') + 300));
    await click('#mepsim [data-s="tab"][data-v="src"]');
    s = await st();
    ok(/K_э для ПП канализации нормой не назван/.test(s.text) && /наибольшее допустимое наполнение/.test(s.text) && /СП 30\.13330\.2020, таблица А\.1/.test(s.text) && /Poloplast/.test(s.text), 'the assumptions, what the norms lack, the sources');
    await shot('22-norms-tab');
    await click('#mepsim [data-s="tab"][data-v="err"]');
    await cam([1900, 850, 150], [-700, -2300, 3600]);
    // --- 6. the pause and the speed
    await click('#mepsim [data-s="rate"][data-v="4"]');
    ok((await st()).rate === 4, '×4');
    await click('#mepsim [data-s="pause"]');
    ok((await st()).rate === 0, 'the pause stops the time of the simulation');
    await click('#mepsim [data-s="pause"]');
    ok((await st()).rate === 4, 'and lets it run again');
    await click('#mepsim [data-s="rate"][data-v="0.5"]');
    ok((await st()).rate === 0.5, '×0,5');
    await click('#mepsim [data-s="rate"][data-v="1"]');
    // --- 7. «запустить отсюда»: the basin alone, only its way down (the elbow at the outlet, the vertical pipe, the elbow, the DN50 piece, the tee, the piece of
    // the main to the riser — 6 parts)
    await click(`#mepsim .mepsim-fx:has-text("Умывальник") [data-s="fromFx"]`);
    s = await st();
    ok(s.from && s.from.fx === R.basin + ':k' && Math.abs(s.total - 0.15) < 1e-9 && s.all === 6 && s.errs.length === 0 && /Запущено с места/.test(s.text), 'from the basin: 0,15 l/s, only the way down: ' + JSON.stringify([s.from, s.total, s.all]));
    await pg.evaluate(() => window.__kontur.flowFxFreeze(0.1));
    await pg.waitForTimeout(300);
    await shot('30-from-basin');
    await pg.evaluate(() => window.__kontur.flowFxFreeze(null));
    // from the selected part: the first piece of the long branch — the bath and the washing machine above it
    await pg.evaluate(id => window.__kontur.mep.MEPED.select([id]), R.info.low);
    await click('#mepsim [data-s="fromSel"]');
    s = await st();
    ok(s.from && /:/.test(s.from.part) && Math.abs(s.total - 2.1) < 1e-9 && s.errs.includes('over'), 'from the selected piece: 2,1 l/s of the two fixtures above it: ' + JSON.stringify([s.from, s.total, s.errs]));
    // the whole system again
    await click('#mepsim [data-s="run"]');
    ok(Math.abs((await st()).total - 3.85) < 1e-9 && !(await st()).from, 'the whole system again');
    // --- 8. the design case by the norm: asks for the residents, then counts
    await click('#mepsim [data-s="mode"][data-v="norm"]');
    s = await st();
    ok(s.total === 0 && /число жителей не задано/.test(JSON.stringify(await pg.evaluate(() => window.__kontur.sim.MEPSIM.res.missing))), 'without the residents the design case gives no flow');
    await pg.fill('#mepsim [data-s="U"]', '4');
    await pg.dispatchEvent('#mepsim [data-s="U"]', 'change');
    await pg.waitForTimeout(350);
    s = await st();
    // by hand: P = 11,6·4 / (0,3·4·3600) = 0,010741; the outlet takes 4 fixtures: NP = 0,042963 → α = 0,26093 → 1,5·0,26093 + 1,6 = 1,9914 l/s
    ok(Math.abs(s.total - 1.9914) < 1e-4 && s.errs.length === 0, 'the design flow of the outlet: 1,99 l/s, no overflow: ' + s.total + ' ' + s.errs);
    await pg.evaluate(() => window.__kontur.flowFxFreeze(0.1));
    await pg.waitForTimeout(300);
    await shot('40-norm-case');
    await pg.evaluate(() => window.__kontur.flowFxFreeze(null));
    await click('#mepsim [data-s="mode"][data-v="man"]');
    // --- 9. a change of the assembly while the run is shown: a back slope — standing water and an error at the place
    await click('#mepsim [data-s="none"]');
    await pg.evaluate(R => {
      const K = window.__kontur,
        A = K.asm;
      const a = K.byId(R.id);
      A.asmDo(a, c => {
        K.mep.mepmSetSlope(A.asmSys('polokal'), c, R.info.basin[0], -0.02);
      });
    }, R);
    await pg.waitForTimeout(700);
    s = await st();
    ok(s.on && s.errs.join() === 'back' && s.water && s.tris > 0 && s.marks === 1 && /Контруклон: вода стоит/.test(s.text) && /контруклон 20 мм\/м/.test(s.text), 'a back slope: standing water though nothing runs: ' + JSON.stringify([s.errs, s.tris, s.marks]));
    await cam([2300, 380, 200], [-500, -1000, 1100]);
    await pg.waitForTimeout(500);
    await shot('50-back-slope');
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(700);
    s = await st();
    ok(s.on && s.errs.length === 0 && s.tris === 0 && s.marks === 0, 'undo: the slope is back, the standing water is gone: ' + JSON.stringify([s.errs, s.tris]));
    // --- 10. the time of a run (the picture is rebuilt on every change): well under a frame of the user's patience
    const ms = await pg.evaluate(() => {
      const K = window.__kontur;
      const t = performance.now();
      for (let i = 0; i < 10; i++) K.sim.mepsimRun();
      return (performance.now() - t) / 10;
    });
    ok(ms < 150, 'a run takes ' + ms.toFixed(1) + ' ms');
    console.log('a run: ' + ms.toFixed(1) + ' ms');
    // --- 11. the stop, the exit
    await click('#mepsim [data-s="all"]');
    await click('#mepsim [data-s="stop"]');
    s = await st();
    ok(!s.on && !s.water && s.open && s.marks === 0, 'the stop removes the water and the marks, the panel stays');
    await click('#mepsim [data-s="run"]');
    ok((await st()).water, 'started again');
    await click('#mepmBar [data-c="exit"]');
    await pg.waitForTimeout(500);
    s = await st();
    ok(!s.on && !s.open && !s.water && (await pg.locator('#mepsim').count()) === 0 && (await pg.locator('#mepsimBtn').count()) === 0, 'leaving the mode ends the simulation');
    ok(/"on":\{[^}]*:k":1/.test(s.sim), 'the scenario stays in the project: ' + s.sim);
    ok(errs.length === 0, 'no page errors: ' + errs.join(' | '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack || err);
    process.exit(1);
  }
})();
