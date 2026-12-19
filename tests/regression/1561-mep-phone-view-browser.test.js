// The MEP mode on a phone (decision of the owner: view only): the mode opens an assembly for looking — no palette, no commands, no fields in the panel;
// a tap on a part shows its settings as text; the keys and the commands of the editor change nothing. Picture scratchpad/mep3/shots/phone-view.png.
// @timeout 420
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
    const OUT = path.join(ROOT, 'scratchpad', 'mep3', 'shots');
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
    ok((await pg.evaluate(() => document.documentElement.dataset.form)) === 'phone', 'the page is in the phone form');
    const idle = () =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
    // --- the scene: a toilet and a node assembled by the operations of the mode
    const info = await pg.evaluate(async () => {
      const K = window.__kontur,
        A = K.asm,
        M = K.mep;
      K.sample('villa');
      K.S.ents.length = 0;
      const wt = K.S.wtypes[0].id;
      const W = (ax, ay, bx, by) => K.addEnt({ type: 'wall', a: K.P(ax, ay), b: K.P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      W(0, 0, 3600, 0);
      W(3600, 0, 3600, 2400);
      W(3600, 2400, 0, 2400);
      W(0, 2400, 0, 0);
      const wc = K.addEnt({ type: 'fix', kind: 'wcfloor', p: K.P(900, 500), rot: Math.PI, cfg: K.FIXK.wcfloor.cfg(), layer: 'Сантехника' });
      const Y = A.asmSys('polokal');
      const w = A.entPorts(wc).find(q => q.s === 'k');
      const xk = Y.xport(w);
      const xp = { ent: wc.id, port: w.id, n: w.n, pd: w.d, pw: [w.p.x, w.p.y, w.z], dw: xk.dir, conn: xk.conn };
      const m = A.pkFind('elbow', mt => mt.dn.a === 110 && mt.ang === 87.5);
      const r = M.mepmStartAt(Y, null, { kind: 'lib', prm: { rec: m.id }, n: m.name }, xp, 0, 0, 'К1');
      const q = Y.kit.ports(r.part).find(x => x.id === r.next.port);
      A.asmDo(r.e, a => {
        A.asmLine(Y, a, [0, 1, 2].map(i => q.p[i] + q.d[i] * 1500), q.p, 110, { to: r.next });
      });
      await K.libModelWhen(m.id);
      K.changed();
      K.setView('3d');
      return { id: r.e.id, parts: r.e.parts.length };
    });
    await idle();
    await pg.evaluate(id => window.__kontur.mep.mepmEnter({ asm: id }), info.id);
    await pg.waitForTimeout(900);
    await pg.evaluate(() => {
      const K = window.__kontur,
        V3 = K.V3;
      const t = new THREE.Vector3(1700, 450, 150);
      V3.ctl.target.copy(t);
      V3.cam.position.copy(t).add(new THREE.Vector3(600, 3300, 3600));
      V3.cam.lookAt(t);
      V3.ctl.update();
      V3.ctl.dispatchEvent({ type: 'change' });
      K.req3();
    });
    await pg.waitForTimeout(900);
    const ui = await pg.evaluate(() => {
      const M = window.__kontur.mep.MEPM;
      return {
        on: M.on,
        ro: M.ro,
        mep: document.documentElement.dataset.mep,
        pal: !!document.querySelector('#mepmPal'),
        tools: !!document.querySelector('#mepmTools'),
        hint: !!document.querySelector('#mepmHint'),
        side: !!document.querySelector('#mepmSide'),
        fields: document.querySelectorAll('#mepm input, #mepmSide select, #mepmSide button[data-c], #mepmSide button[data-turn]').length,
        exit: !!document.querySelector('#mepmBar [data-c="exit"]'),
        info: (document.querySelector('.mepm-roinfo') || {}).textContent
      };
    });
    ok(ui.on && ui.ro && ui.mep === 'ro', 'the mode is on in the view-only state: ' + JSON.stringify(ui));
    ok(!ui.pal && !ui.tools && !ui.hint && ui.side && ui.fields === 0 && ui.exit && /только просмотр/.test(ui.info), 'no palette, no commands, no fields; the card of the assembly and «Готово»');
    // a tap on the pipe shows its settings as text
    const pm = await pg.evaluate(() => {
      const K = window.__kontur,
        M = K.mep,
        e = M.mepmAsm();
      const pt = e.parts.find(p => p.k === 'run');
      const q = M.mepmProjW(M.mepmW().pt([0, 1, 2].map(i => pt.p[i] + pt.r[2][i] * pt.prm.len * 0.5))),
        r = K.V3.r.domElement.getBoundingClientRect();
      return { x: r.left + q.x, y: r.top + q.y, id: pt.id };
    });
    await pg.touchscreen.tap(pm.x, pm.y);
    await pg.waitForTimeout(600);
    const sel = await pg.evaluate(() => {
      const M = window.__kontur.mep;
      const p = document.querySelector('#mepmPart');
      return { sel: M.MEPM.ed.sel.slice(), text: p ? p.textContent : '', fields: p ? p.querySelectorAll('input, select, button').length : -1 };
    });
    ok(sel.sel.join() === pm.id && /Длина/.test(sel.text) && /Уклон/.test(sel.text) && sel.fields === 0, 'the settings of the tapped pipe are shown as text: ' + JSON.stringify(sel));
    await pg.screenshot({ path: path.join(OUT, 'phone-view.png') });
    // nothing changes the assembly
    const before = await pg.evaluate(() => JSON.stringify(window.__kontur.mep.mepmAsm().parts));
    const depth = await pg.evaluate(() => window.__kontur.mep.MEPUNDO());
    await pg.keyboard.press('Delete');
    await pg.evaluate(() => {
      const M = window.__kontur.mep;
      M.mepmCmd('del');
      M.mepmCmd('clamp');
      M.mepmCmd('line');
      M.mepmArm({ kind: 'run', prm: { d: 110 }, n: 'x' });
      M.mepmPartLen(M.MEPM.ed.sel[0], 700);
      M.mepmPartSlope(M.MEPM.ed.sel[0], 20, 'mm');
      M.mepmPartTurn(M.MEPM.ed.sel[0], 30);
    });
    await pg.touchscreen.tap(pm.x + 30, pm.y);
    await pg.waitForTimeout(400);
    const after = await pg.evaluate(() => ({ parts: JSON.stringify(window.__kontur.mep.mepmAsm().parts), tool: window.__kontur.mep.MEPM.ed.tool, depth: window.__kontur.mep.MEPUNDO() }));
    ok(after.parts === before && after.tool === null && after.depth === depth, 'the keys, the commands and the settings change nothing on a phone');
    await pg.touchscreen.tap(...(await pg.evaluate(() => {
      const r = document.querySelector('#mepmBar [data-c="exit"]').getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    })));
    await pg.waitForTimeout(600);
    ok(!(await pg.evaluate(() => window.__kontur.mep.MEPM.on)), '«Готово» leaves the mode');
    ok(errs.length === 0, 'no page errors: ' + errs.join(' | '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack || err);
    process.exit(1);
  }
})();
