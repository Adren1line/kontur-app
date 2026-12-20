// TASK-mlk1 in a real browser (playwright), by the real mouse and keyboard, the scenario of the owner: «Труба» from the outlet of an installation
// (the length typed), a tee on its free end (turned while inserted by the keys W / Q / F), a branch DN50 from it; the length of the first pipe is
// changed in the panel both ways — the outlet stays, the tee and the branch move along the pipe; «Закрепить» by the menu of the right button, the
// length is then refused with the reason; F on the locked tee is refused, L unlocks, F turns it by 180°. Pictures: scratchpad/mlk1/*.png.
// @timeout 600
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'scratchpad', 'mlk1');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    for (const id of ['poloplast-02144', 'poloplast-02230', 'poloplast-01812'])
      ok(
        fs.existsSync(path.join(DIST, 'models', id + '.kmb')),
        'dist/models/' + id + '.kmb is not built (npm run build)'
      );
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
    const pg = await (await b.newContext({ viewport: { width: 1500, height: 900 } })).newPage();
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
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { x, y, z, dist, az, el }
      );
    let nShot = 0,
      nFrame = 0;
    const shot = async name => {
      await pg.waitForTimeout(350);
      await pg.screenshot({ path: path.join(OUT, String(++nShot).padStart(2, '0') + '-' + name + '.png') });
    };
    const frame = async () => {
      await pg.waitForTimeout(250);
      await pg.screenshot({
        path: path.join(OUT, 'f-' + String(++nFrame).padStart(2, '0') + '.png'),
        clip: { x: 370, y: 150, width: 840, height: 540 }
      });
    };
    // the screen point of a level point / of a point in the axes of the assembly
    const posW = w =>
      pg.evaluate(w => {
        const K = window.__kontur;
        const q = K.mep.mepmProjW(w),
          r = K.V3.r.domElement.getBoundingClientRect();
        return { x: r.left + q.x, y: r.top + q.y };
      }, w);
    const posA = p =>
      pg.evaluate(p => {
        const K = window.__kontur,
          M = K.mep;
        const q = M.mepmProjW(M.mepmW().pt(p)),
          r = K.V3.r.domElement.getBoundingClientRect();
        return { x: r.left + q.x, y: r.top + q.y };
      }, p);
    // a real click on the 3D window (the point must be on the canvas, not under a panel)
    const click3 = async (p, o) => {
      const on = await pg.evaluate(p => {
        const el = document.elementFromPoint(p.x, p.y);
        return el ? el.tagName + '#' + el.id : '';
      }, p);
      ok(
        /^CANVAS/.test(on),
        'the point of the click is on the 3D window, not under a panel: ' + on + ' ' + JSON.stringify(p)
      );
      await pg.mouse.move(p.x - 3, p.y - 2);
      await pg.mouse.move(p.x, p.y);
      await pg.waitForTimeout(180);
      await pg.mouse.click(p.x, p.y, o || {});
      await pg.waitForTimeout(450);
    };
    const st = () =>
      pg.evaluate(() => {
        const K = window.__kontur,
          M = K.mep,
          e = M.mepmAsm();
        return {
          on: M.MEPM.on,
          asm: M.MEPM.asm,
          tool: M.MEPM.ed.tool && M.MEPM.ed.tool.k,
          sel: M.MEPM.ed.sel.slice(),
          port: M.MEPM.port,
          parts: e ? e.parts.map(p => p.k + ':' + (p.prm.rec || Math.round(p.prm.len))) : [],
          ids: e ? e.parts.map(p => p.id) : [],
          links: e ? e.links.length : 0,
          ext: e ? e.ext.map(x => x.to.ent + ':' + x.to.port) : [],
          undo: K.asm.undoDepth ? K.asm.undoDepth() : -1,
          checks: M.MEPC.list.filter(c => c.sev !== 'info').map(c => c.sev + ': ' + c.msg),
          free: M.MEPM.ed.ports.filter(q => q.state === 'free').length
        };
      });
    const undoN = () => pg.evaluate(() => window.__kontur.mep.MEPUNDO());
    const active = (k = 300) =>
      pg.evaluate(k => {
        const M = window.__kontur.mep;
        const q = M.MEPM.ed.ports.find(x => x.part === M.MEPM.port.part && x.port === M.MEPM.port.port);
        return [0, 1, 2].map(i => q.p[i] + q.d[i] * k);
      }, k);
    const midOf = id =>
      pg.evaluate(id => {
        const e = window.__kontur.mep.mepmAsm();
        const pt = e.parts.find(p => p.id === id);
        return [0, 1, 2].map(i => pt.p[i] + pt.r[2][i] * pt.prm.len * 0.5);
      }, id);


    const hist = () => pg.evaluate(() => document.querySelector('#hist').textContent);
    const partW = id =>
      pg.evaluate(id => {
        const M = window.__kontur.mep,
          e = M.mepmAsm();
        const pt = e.parts.find(p => p.id === id);
        return M.mepmW().pt(pt.p);
      }, id);
    const docGap = () => pg.evaluate(() => window.__kontur.asm.asmDocks(window.__kontur.mep.mepmAsm())[0].gap);
    // a close picture of the node (the part of the window over the pipes)
    const close = async name => {
      await pg.waitForTimeout(400);
      await pg.screenshot({ path: path.join(OUT, name + '.png') });
    };
    // --- the scene of the owner: an installation with its outlet into the room
    const sc = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const wt = K.S.wtypes[0].id;
      const W = (ax, ay, bx, by) =>
        K.addEnt({ type: 'wall', a: K.P(ax, ay), b: K.P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      W(0, 0, 3600, 0);
      W(3600, 0, 3600, 2400);
      W(3600, 2400, 0, 2400);
      W(0, 2400, 0, 0);
      const f = K.addEnt({ type: 'fix', kind: 'wcinst', p: K.P(2600, 200), rot: 0, cfg: K.FIXK.wcinst.cfg(), layer: 'Сантехника' });
      K.changed();
      K.setView('3d');
      const w = K.asm.entPorts(f).find(q => q.s === 'k');
      return { id: f.id, port: [w.p.x, w.p.y, w.z] };
    });
    await idle();
    await cam(1900, 300, 250, 2600, Math.PI + 0.35, 0.55);
    await pg.click('#bModes');
    await pg.click('#bMepMode');
    await pg.waitForTimeout(800);
    await idle();
    ok((await st()).on, 'the mode is on');
    // --- 1. «Труба» DN110 from the outlet of the installation, the length typed: 750
    await pg.click('#mepmPal [data-dn="110"]');
    await pg.click('#mepmTools [data-c="line"]');
    await click3(await posW(sc.port));
    const m1 = await posW([sc.port[0] - 500, sc.port[1], sc.port[2]]);
    await pg.mouse.move(m1.x + 4, m1.y);
    await pg.mouse.move(m1.x, m1.y);
    await pg.waitForTimeout(250);
    await pg.keyboard.type('750');
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(600);
    let s = await st();
    ok(s.parts.length === 1 && /^run:/.test(s.parts[0]) && s.ext.join() === sc.id + ':k', 'the pipe from the outlet, docked: ' + JSON.stringify(s));
    const pipe = s.ids[0];
    await pg.keyboard.press('Escape');
    await pg.keyboard.press('Escape');
    // --- 2. a tee on the free end of the pipe; while it is inserted W turns it by 90° about the axis of the port
    const freeP = await pg.evaluate(() => window.__kontur.mep.MEPM.ed.ports.find(x => x.state === 'free').p);
    await click3(await posA(freeP));
    ok((await st()).port, 'the free end is the active port');
    await pg.click('#mepmPal [data-fam="tee"]');
    await pg.click('#mepmPal .mepm-it:has-text("110×50×87,5")');
    const pt2 = await posA(await active(260));
    await pg.mouse.move(pt2.x - 3, pt2.y);
    await pg.mouse.move(pt2.x, pt2.y);
    await pg.waitForTimeout(300);
    for (const k of ['w', 'q', 'q']) await pg.keyboard.press(k);
    ok((await pg.evaluate(() => window.__kontur.mep.MEPM.ang)) === 180, 'W + Q + Q: the insert is turned by 180°');
    const insTxt = (await pg.textContent('#mepmIns')).replace(/\s+/g, '');
    ok(/Поворотвокругосипорта180°/.test(insTxt), 'the card of the insert shows the angle: ' + insTxt);
    await pg.keyboard.press('f');
    ok((await pg.evaluate(() => window.__kontur.mep.MEPM.ang)) === 0, 'F: 180° more');
    // Shift+W: − 90° — the branch looks into the room (to the sink), not into the wall
    await pg.keyboard.press('Shift+W');
    await pg.waitForTimeout(300);
    ok((await pg.evaluate(() => window.__kontur.mep.MEPM.ang)) === 270, 'Shift+W: − 90°');
    await close('01-tee-ghost-turned-90');
    await click3(pt2);
    s = await st();
    const tee = s.ids.find((id, i) => /02230|lib:/.test(s.parts[i]) && id !== pipe);
    ok(tee && s.links === 1, 'the tee is put: ' + JSON.stringify(s.parts));
    // the insert stays armed for the next part: Esc ends it
    await pg.keyboard.press('Escape');
    // --- 3. the branch to the sink: «Труба» DN50 from the branch of the tee, 400 mm
    const brQ = await pg.evaluate(tee => {
      const M = window.__kontur.mep;
      const q = M.MEPM.ed.ports.find(x => x.part === tee && x.state === 'free' && x.q.pd === 50);
      return q ? { p: q.p, d: q.d } : null;
    }, tee);
    ok(brQ, 'the branch DN50 of the tee is free');
    // closer to the tee: its ports lie apart on the screen
    const teeW = await partW(tee);
    await cam(teeW[0] + 150, teeW[1], teeW[2], 1300, Math.PI + 0.35, 0.55);
    await pg.waitForTimeout(400);
    await click3(await posA(brQ.p));
    ok(JSON.stringify((await st()).port) === JSON.stringify({ part: tee, port: 'b' }), 'the branch is the active port');
    await pg.click('#mepmTools [data-c="line"]');
    const m3 = await posA([0, 1, 2].map(i => brQ.p[i] + brQ.d[i] * 300));
    await pg.mouse.move(m3.x - 4, m3.y);
    await pg.mouse.move(m3.x, m3.y);
    await pg.waitForTimeout(250);
    await pg.keyboard.type('400');
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(600);
    await pg.keyboard.press('Escape');
    await pg.keyboard.press('Escape');
    s = await st();
    const branch = s.ids.find(id => id !== pipe && id !== tee);
    ok(branch && s.links === 2, 'the branch is laid: ' + JSON.stringify(s.parts));
    const nLinks = s.links;
    // --- 4. the length of the pipe from the installation: 600, then 900 — typed in the panel of the pipe
    await cam(1900, 300, 250, 2600, Math.PI + 0.35, 0.55);
    await pg.waitForTimeout(400);
    await close('02-before-length');
    for (const [L, sign] of [
      [600, 1],
      [900, -1]
    ]) {
      await click3(await posA(await midOf(pipe)));
      ok((await st()).sel.join() === pipe, 'a click selects the pipe');
      ok(/Неподвижен.*конец.*выпуск/.test(await pg.textContent('#mepmPart')), 'the panel says which end stays: ' + (await pg.textContent('#mepmPart')));
      const t0 = await partW(tee),
        b0 = await partW(branch),
        u0 = await undoN();
      await pg.fill('#mepmSide [data-f="len"]', String(L));
      await pg.keyboard.press('Tab');
      await pg.waitForTimeout(500);
      const t1 = await partW(tee),
        b1 = await partW(branch);
      ok((await undoN()) === u0 + 1, `length ${L}: one undo step`);
      ok((await docGap()) < 1, `length ${L}: the outlet of the installation did not move`);
      // the axis of the pipe in the level (the line is laid with the slope of the mode, so not quite along X)
      const u = await pg.evaluate(id => {
        const M = window.__kontur.mep,
          pt = M.mepmAsm().parts.find(p => p.id === id);
        return M.mepmW().vec(pt.r[2]);
      }, pipe);
      const dv = [0, 1, 2].map(i => t1[i] - t0[i]);
      const al = dv[0] * u[0] + dv[1] * u[1] + dv[2] * u[2];
      const ac = Math.hypot(...dv.map((v, i) => v - u[i] * al));
      const dx = dv[0];
      ok(Math.sign(dx) === sign && Math.abs(Math.abs(al) - (L === 600 ? 150 : 300)) < 20, `length ${L}: the tee moved along the pipe: ${al.toFixed(1)} (x ${dx.toFixed(1)})`);
      ok(ac < 0.5, 'only along the pipe: ' + ac.toFixed(3));
      ok(Math.hypot(...[0, 1, 2].map(i => b1[i] - b0[i] - dv[i])) < 0.5, 'the branch moved with the tee');
      ok((await st()).links === nLinks, 'the links hold');
      await close(L === 600 ? '03-after-600' : '04-after-900');
    }
    // --- 5. the lock by the menu of the right button on the tee
    await pg.keyboard.press('Escape');
    const tp = await posA(
      await pg.evaluate(tee => {
        const e = window.__kontur.mep.mepmAsm(),
          pt = e.parts.find(p => p.id === tee);
        return pt.p;
      }, tee)
    );
    await click3(tp, { button: 'right' });
    ok(await pg.isVisible('#ctxmenu [data-x="mep:lock"]'), 'the menu of the tee has «Закрепить»');
    await close('05-context-menu');
    const u5 = await undoN();
    await pg.click('#ctxmenu [data-x="mep:lock"]');
    await pg.waitForTimeout(400);
    ok(
      (await pg.evaluate(tee => !!window.__kontur.mep.mepmAsm().parts.find(p => p.id === tee).lock, tee)) && (await undoN()) === u5 + 1,
      'the tee is locked by one undo step'
    );
    // the lock is on the panel at the part (TASK-mui1): pressed, «Открепить»; the card of the part says it is locked
    ok(
      (await pg.getAttribute('#mepmFloat [data-c="unlock"]', 'aria-label')) === 'Открепить деталь (L)' &&
        /Закреплена/.test(await pg.textContent('#mepmPart')),
      'the panel of the locked tee: «Открепить»'
    );
    await cam(...(await partW(tee)), 900, Math.PI + 0.35, 0.55);
    await pg.waitForTimeout(400);
    await close('06-tee-locked-icon');
    // --- 6. the length of the pipe between the outlet and the locked tee: refused with the reason
    await cam(1900, 300, 250, 2600, Math.PI + 0.35, 0.55);
    await pg.waitForTimeout(300);
    await click3(await posA(await midOf(pipe)));
    const t6 = await partW(tee),
      u6 = await undoN();
    await pg.fill('#mepmSide [data-f="len"]', '700');
    await pg.keyboard.press('Tab');
    await pg.waitForTimeout(500);
    ok(JSON.stringify(await partW(tee)) === JSON.stringify(t6) && (await undoN()) === u6, 'the locked tee stays, no undo step');
    ok(/неподвижны/.test(await hist()), 'the reason is told: ' + (await hist()));
    // --- 7. the keys on the locked tee: F is refused, L unlocks, F turns it by 180°
    await click3(tp);
    ok((await st()).sel.join() === tee, 'the tee is selected');
    const brDir = () =>
      pg.evaluate(tee => {
        const M = window.__kontur.mep;
        return M.MEPM.ed.ports.find(x => x.part === tee && x.q.pd === 50).d;
      }, tee);
    const d0 = await brDir();
    await pg.keyboard.press('f');
    await pg.waitForTimeout(400);
    ok(JSON.stringify(await brDir()) === JSON.stringify(d0) && /закреплена/.test(await hist()), 'F on the locked tee: refused');
    await pg.keyboard.press('l');
    await pg.waitForTimeout(400);
    ok(!(await pg.evaluate(tee => window.__kontur.mep.mepmAsm().parts.find(p => p.id === tee).lock, tee)), 'L unlocks');
    await pg.keyboard.press('f');
    await pg.waitForTimeout(400);
    const d1 = await brDir();
    // a tee of 87,5°: by 180° about the run its branch looks the other way (into the wall)
    ok(d0[0] * d1[0] + d0[1] * d1[1] + d0[2] * d1[2] < -0.9, 'F turned the tee by 180°: ' + JSON.stringify([d0, d1]));
    await close('07-tee-turned-180');
    ok(!errs.length, 'no errors on the page: ' + errs.join(' / '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
    process.exit(1);
  }
})();
