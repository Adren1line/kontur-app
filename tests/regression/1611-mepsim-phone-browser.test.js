// The simulation of the sewer on a phone (decision of the owner: no editing, but the simulation may be started and watched): the mode is view only, the
// button «Симуляция» is there, the panel is a sheet at the bottom; the fixtures are switched, the run is started, the water and the errors are shown,
// «отсюда» works — and the project is not changed (the scenarios live for the session, no undo step). Picture scratchpad/sim1/60-phone.png.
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
    const pg = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage();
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
    ok((await pg.evaluate(() => document.documentElement.dataset.form)) === 'phone', 'the page is in the phone form');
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
    await cam([1900, 850, 150], [-900, -3300, 4900]);
    await pg.waitForTimeout(900);
    const st = () =>
      pg.evaluate(() => {
        const K = window.__kontur,
          M = K.sim.MEPSIM,
          F = K.flowFxState;
        const res = M.res;
        const mesh = F.simGroup && F.simGroup.children.find(o => o.userData.sim);
        const box = document.querySelector('#mepsim') ? document.querySelector('#mepsim').getBoundingClientRect() : null;
        return {
          ro: K.mep.MEPM.ro,
          on: M.on,
          open: M.open,
          tris: mesh ? mesh.geometry.index.count / 3 : 0,
          marks: F.simLabels.length,
          total: res ? res.total : null,
          errs: res ? res.errs.map(e => e.code) : [],
          from: res ? res.from : null,
          sim: JSON.stringify((K.S.x || {}).sim || null),
          depth: K.mep.MEPUNDO(),
          parts: JSON.stringify(K.mep.mepmAsm().parts),
          rows: document.querySelectorAll('#mepsim .mepsim-fx').length,
          box: box ? [Math.round(box.left), Math.round(box.top), Math.round(box.width), Math.round(box.height)] : null,
          pal: !!document.querySelector('#mepmPal'),
          text: (document.querySelector('#mepsim') || {}).textContent || ''
        };
      });
    const tap = async sel => {
      await pg.locator(sel).first().scrollIntoViewIfNeeded();
      await pg.tap(sel);
      await pg.waitForTimeout(400);
    };
    const fxSel = n => `#mepsim .mepsim-fx:has-text("${n}") input`;
    // --- 1. view only, the button is there, nothing runs
    const s0 = await st();
    ok(s0.ro && !s0.pal && !s0.on && !s0.open && (await pg.locator('#mepmBar #mepsimBtn').count()) === 1, 'view only, the button «Симуляция» is in the bar: ' + JSON.stringify([s0.ro, s0.pal, s0.on]));
    // --- 2. the panel: a sheet at the bottom of the screen
    await tap('#mepsimBtn');
    let s = await st();
    ok(s.open && s.rows === 4 && s.box && s.box[2] > 340 && s.box[1] > 300 && s.box[1] + s.box[3] <= 844, 'the panel is a sheet at the bottom: ' + JSON.stringify(s.box));
    // --- 3. the fixtures are switched and the run is started: the project is not touched
    await tap(fxSel('Унитаз'));
    await tap(fxSel('Ванна'));
    await tap(fxSel('Стиральная машина'));
    await tap('#mepsim [data-s="run"]');
    s = await st();
    ok(s.on && s.tris > 50 && Math.abs(s.total - 3.7) < 1e-9, 'the run on a phone: 1,6 + 1,1 + 1,0 = 3,7 l/s, the water is drawn: ' + JSON.stringify([s.on, s.tris, s.total]));
    ok(s.errs.join() === 'over,backup' && s.marks === 2, 'the errors are shown: ' + s.errs);
    ok(s.sim === 'null' && s.depth === s0.depth && s.parts === s0.parts, 'the project is not changed: no scenario written, no undo step, the assembly as it was');
    await pg.evaluate(() => window.__kontur.flowFxFreeze(0.1));
    await pg.waitForTimeout(400);
    await shot('60-phone');
    await pg.evaluate(() => window.__kontur.flowFxFreeze(null));
    // --- 4. «отсюда» and the stop
    await tap(`#mepsim .mepsim-fx:has-text("Унитаз") [data-s="fromFx"]`);
    s = await st();
    ok(s.from && s.from.fx === R.wc + ':k' && Math.abs(s.total - 1.6) < 1e-9 && s.errs.length === 0, 'from the toilet: 1,6 l/s, no errors: ' + JSON.stringify([s.from, s.total, s.errs]));
    await tap('#mepsim [data-s="stop"]');
    s = await st();
    ok(!s.on && s.tris === 0 && s.sim === 'null' && s.depth === s0.depth, 'the stop; the project is still untouched');
    await tap('#mepsim [data-s="close"]');
    ok(!(await st()).open, 'the panel is closed');
    ok(errs.length === 0, 'no page errors: ' + errs.join(' | '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack || err);
    process.exit(1);
  }
})();
