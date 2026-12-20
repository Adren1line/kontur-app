// TASK-mui1 in a real browser (playwright): the simple layout of the MEP mode (blocks/mep/mepm-ui.js). One row of the mode at the top; the commands
// as icons with their names as tips, the rare ones in «⋯»; the palette compact by default (the families closed, the search on the top), folded by
// the key B (P is the working plane) and by its button; the settings on the right only while a part is selected, the assembly as a folded block; the panel of the actions at
// the selected pipe (the length, the turn, the lock, delete) does not cover the pipe and works (one undo step); the hint is one short line, the whole
// help by «?»; the hint of the navigation of the 3D is not shown in the mode and goes away after the first action of the mouse in the plain 3D.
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
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const simScene = require('../fixtures/mepsim-scene.js');
    ok(fs.existsSync(path.join(DIST, 'kontur.html')), 'dist/kontur.html is not built (npm run build)');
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
    const R = await pg.evaluate(async src => {
      const K = window.__kontur,
        A = K.asm;
      K.sample('villa');
      const G = { S: K.S, P: K.P, addEnt: K.addEnt, FIXK: K.FIXK, asmSys: A.asmSys, asmAdd: A.asmAdd, asmLine: A.asmLine, asmBranch: A.asmBranch, asmChain: A.asmChain, asmAim: A.asmAim, asmSetLen: A.asmSetLen, asmPart: A.asmPart, asmPortsW: A.asmPortsW, pkFind: A.pkFind, mepmSetSlope: K.mep.mepmSetSlope, entPorts: A.entPorts };
      const r = new Function('G', 'return (' + src + ')(G)')(G);
      const a = K.byId(r.id);
      for (const pt of a.parts) if (pt.prm && pt.prm.rec) await K.libModelWhen(pt.prm.rec);
      K.changed();
      K.setView('3d');
      return r;
    }, simScene.toString());
    await idle();
    await pg.waitForTimeout(500);
    // --- 0. the plain 3D: the hint of the navigation is a line in the corner, gone after the first action of the mouse
    const nav = () =>
      pg.evaluate(() => {
        const m = document.querySelector('#v3msg');
        const r = m.getBoundingClientRect();
        return { shown: getComputedStyle(m).display !== 'none' && r.width > 0, x: r.left, y: r.top, w: r.width, txt: m.textContent };
      });
    let n0 = await nav();
    ok(n0.shown && /вращать/.test(n0.txt), 'the hint of the navigation is shown in the plain 3D: ' + JSON.stringify(n0));
    ok(n0.x < 1440 / 3 && n0.y < 900 / 3, 'the hint is in the corner, not in the middle: ' + JSON.stringify(n0));
    await pg.mouse.move(900, 450);
    await pg.mouse.wheel(0, 40);
    await pg.waitForTimeout(300);
    ok(!(await nav()).shown, 'the hint of the navigation is gone after the first action of the mouse in 3D');
    // --- 1. the mode
    await pg.evaluate(id => window.__kontur.mep.mepmEnter({ asm: id }), R.id);
    await pg.waitForTimeout(900);
    await pg.evaluate(() => {
      const K = window.__kontur,
        V3 = K.V3;
      const c = new THREE.Vector3(1900, 850, 150);
      V3.ctl.target.copy(c);
      V3.cam.position.copy(c).add(new THREE.Vector3(-700, -2300, 3600));
      V3.cam.lookAt(c);
      V3.ctl.update();
      V3.ctl.dispatchEvent({ type: 'change' });
      K.req3();
    });
    await pg.waitForTimeout(700);
    const L = await pg.evaluate(() => {
      const q = s => document.querySelector(s);
      const bar = q('#mepmBar').getBoundingClientRect();
      const kids = [...q('#mepmBar').children].filter(x => x.getBoundingClientRect().width > 0);
      const tops = kids.map(x => Math.round(x.getBoundingClientRect().top + x.getBoundingClientRect().height / 2));
      const vis = s => [...document.querySelectorAll(s)].filter(x => x.getBoundingClientRect().width > 0).map(x => x.dataset.c);
      const hint = q('#mepmHint').getBoundingClientRect();
      return {
        barH: bar.height,
        rows: Math.max(...tops) - Math.min(...tops),
        shown: vis('#mepmTools .mepm-tb[data-c]'),
        rare: [...document.querySelectorAll('#mepmMore [data-c]')].map(x => x.dataset.c),
        moreOpen: !q('#mepmMore').hidden,
        tips: [...document.querySelectorAll('#mepmToolG .mepm-tb')].every(x => x.getAttribute('aria-label') && x.dataset.tip),
        famsOpen: document.querySelectorAll('#mepmPal .mepm-fam.open').length,
        fams: document.querySelectorAll('#mepmPal .mepm-fam').length,
        searchFirst: !!q('#mepmPal').firstElementChild.querySelector('#mepmQ'),
        part: !!q('#mepmPart'),
        asm: !!q('#mepmAsm'),
        asmOpen: q('#mepmAsm').open,
        float: !q('#mepmFloat').hidden,
        hintH: hint.height,
        hintTxt: q('#mepmHintT').textContent,
        nav: getComputedStyle(q('#v3msg')).display,
        wp: !!q('#mepmBarSlot #mepmWp') && !!q('#mepmBarSlot [data-c="wpview"]'),
        riserInTools: !!q('#mepmToolG [data-c="riser"]')
      };
    });
    ok(L.barH < 46 && L.rows < 6, 'the bar of the mode is one row: ' + JSON.stringify([L.barH, L.rows]));
    ok(
      ['sel', 'line', 'conn', 'move', 'riser', 'clamp', 'del', 'undo', 'redo'].every(c => L.shown.includes(c)) && L.tips,
      'the frequent commands are seen as icons with their names: ' + L.shown
    );
    ok(['disc', 'copy', 'dock', 'group'].every(c => L.rare.includes(c)) && !L.moreOpen, 'the rare commands are in «⋯», closed: ' + L.rare);
    ok(L.wp && L.riserInTools, 'the working plane and «По нормали» are in the row of the mode, «Стояк» in the group «Инструменты»');
    ok(L.fams > 3 && L.famsOpen === 0 && L.searchFirst, 'the palette is compact: the families closed, the search on the top');
    ok(!L.part && L.asm && !L.asmOpen && !L.float, 'nothing selected: no settings of a part, the assembly folded, no panel at a part');
    ok(L.hintH < 34 && L.hintTxt.length < 110, 'the hint is one short line: ' + JSON.stringify([L.hintH, L.hintTxt]));
    ok(L.nav === 'none', 'the hint of the navigation is not shown in the mode');
    // the whole help by «?»
    await pg.click('#mepmHelpB');
    ok(
      (await pg.isVisible('#mepmHelp')) && /Shift — добавить/.test(await pg.textContent('#mepmHelp')),
      'the whole help is shown by «?»'
    );
    await pg.click('#mepmHelp [data-help]');
    ok(!(await pg.isVisible('#mepmHelp')), 'the help closes');
    // «⋯»: a rare command is on, «⋯» shows it
    await pg.click('#mepmMoreB');
    ok(await pg.isVisible('#mepmMore [data-c="copy"]'), '«⋯» opens its menu');
    await pg.click('#mepmMore [data-c="copy"]');
    await pg.waitForTimeout(200);
    ok(
      !(await pg.isVisible('#mepmMore')) &&
        (await pg.evaluate(() => document.querySelector('#mepmMoreB').classList.contains('on'))) &&
        (await pg.evaluate(() => (window.__kontur.mep.MEPM.ed.tool || {}).k)) === 'copy',
      'the command of «⋯» is on, the menu is closed, «⋯» is marked'
    );
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(200);
    // --- 2. the palette: P folds it, its button unfolds it; a family opens and closes by its line
    await pg.keyboard.press('b');
    await pg.waitForTimeout(200);
    ok(
      (await pg.isVisible('#mepmPal .mepm-palopen')) && !(await pg.$('#mepmQ')) && (await pg.evaluate(() => window.__kontur.mep.MEPM.on)),
      'B folds the palette (the mode stays)'
    );
    await pg.click('#mepmPal .mepm-palopen');
    ok(await pg.isVisible('#mepmQ'), 'its button unfolds it');
    await pg.click('#mepmPal [data-fam="tee"]');
    ok((await pg.locator('#mepmPal .mepm-fam.open').count()) === 1, 'a family opens');
    await pg.click('#mepmPal [data-fam="tee"]');
    ok((await pg.locator('#mepmPal .mepm-fam.open').count()) === 0, 'a click on the open family closes it');
    // --- 3. a pipe selected: its settings on the right, the panel of the actions at it
    const pipe = R.info.main[0];
    await pg.evaluate(id => window.__kontur.mep.MEPED.select([id]), pipe);
    await pg.waitForTimeout(500);
    const F = await pg.evaluate(id => {
      const K = window.__kontur,
        M = K.mep;
      const f = document.querySelector('#mepmFloat');
      const r = f.getBoundingClientRect(),
        c = K.V3.r.domElement.getBoundingClientRect();
      const e = M.mepmAsm(),
        pt = e.parts.find(p => p.id === id);
      const mid = M.mepmProjW(M.mepmW().pt([0, 1, 2].map(i => pt.p[i] + pt.r[2][i] * pt.prm.len * 0.5)));
      const mx = c.left + mid.x,
        my = c.top + mid.y;
      return {
        shown: !f.hidden && r.width > 0,
        len: (f.querySelector('[data-f="len"]') || {}).value,
        turns: [...f.querySelectorAll('[data-turn]')].map(x => x.dataset.turn),
        lock: !!f.querySelector('[data-c="lock"]'),
        del: !!f.querySelector('[data-c="del"]'),
        covers: mx > r.left && mx < r.right && my > r.top && my < r.bottom,
        near: Math.hypot(mx - (r.left + r.right) / 2, my - (r.top + r.bottom) / 2),
        part: !!document.querySelector('#mepmPart'),
        sideBtns: document.querySelectorAll('#mepmSide [data-turn], #mepmSide [data-c="del"], #mepmSide [data-c="lock"]').length
      };
    }, pipe);
    ok(F.shown && F.part, 'the pipe selected: the panel at it and its settings on the right');
    ok(
      +F.len > 0 && ['-15', '15', '45', '90', '180'].every(t => F.turns.includes(t)) && F.lock && F.del,
      'the panel at the pipe: the length, the turn 15 / 45 / 90 / 180°, the lock, delete: ' + JSON.stringify(F)
    );
    ok(!F.covers && F.near < 420, 'the panel stands by the pipe and does not cover it: ' + JSON.stringify([F.covers, F.near]));
    ok(F.sideBtns === 0, 'the actions are not repeated as rows of buttons on the right');
    // the length from the panel at the pipe: one undo step
    const len0 = await pg.evaluate(id => window.__kontur.mep.mepmAsm().parts.find(p => p.id === id).prm.len, pipe);
    let u0 = await pg.evaluate(() => window.__kontur.mep.MEPUNDO());
    await pg.fill('#mepmFloat [data-f="len"]', String(Math.round(len0) + 50));
    await pg.keyboard.press('Tab');
    await pg.waitForTimeout(500);
    const len1 = await pg.evaluate(id => window.__kontur.mep.mepmAsm().parts.find(p => p.id === id).prm.len, pipe);
    ok(Math.abs(len1 - len0 - 50) < 1 && (await pg.evaluate(() => window.__kontur.mep.MEPUNDO())) === u0 + 1, `the length from the panel at the pipe: ${len0} → ${len1}, one undo step`);
    // the lock from the panel: pressed, the card says so; again — unlocked
    u0 = await pg.evaluate(() => window.__kontur.mep.MEPUNDO());
    await pg.click('#mepmFloat [data-c="lock"]');
    await pg.waitForTimeout(300);
    ok(
      (await pg.evaluate(id => !!window.__kontur.mep.mepmAsm().parts.find(p => p.id === id).lock, pipe)) &&
        (await pg.evaluate(() => window.__kontur.mep.MEPUNDO())) === u0 + 1 &&
        (await pg.isVisible('#mepmFloat [data-c="unlock"].on')) &&
        /Закреплена/.test(await pg.textContent('#mepmPart')),
      'the lock from the panel at the pipe: one undo step, the button pressed'
    );
    await pg.click('#mepmFloat [data-c="unlock"]');
    await pg.waitForTimeout(300);
    ok(!(await pg.evaluate(id => window.__kontur.mep.mepmAsm().parts.find(p => p.id === id).lock, pipe)), 'unlocked again');
    // the panel follows the camera
    const p0 = await pg.evaluate(() => document.querySelector('#mepmFloat').style.left + ',' + document.querySelector('#mepmFloat').style.top);
    await pg.evaluate(() => {
      const K = window.__kontur,
        V3 = K.V3;
      V3.cam.position.add(new THREE.Vector3(600, 0, 0));
      V3.cam.lookAt(V3.ctl.target);
      V3.ctl.update();
      V3.ctl.dispatchEvent({ type: 'change' });
      K.req3();
    });
    await pg.waitForTimeout(400);
    const p1 = await pg.evaluate(() => document.querySelector('#mepmFloat').style.left + ',' + document.querySelector('#mepmFloat').style.top);
    ok(p0 !== p1, 'the panel at the part follows the camera: ' + p0 + ' → ' + p1);
    // --- 4. nothing selected: the settings go away, the panel at the part too
    await pg.evaluate(() => window.__kontur.mep.MEPED.select([]));
    await pg.waitForTimeout(300);
    ok(!(await pg.$('#mepmPart')) && !(await pg.isVisible('#mepmFloat')), 'nothing selected: no settings, no panel at a part');
    // the block of the assembly unfolds by its line and keeps it
    await pg.click('#mepmAsm > summary');
    await pg.evaluate(id => window.__kontur.mep.MEPED.select([id]), pipe);
    await pg.waitForTimeout(300);
    ok(await pg.evaluate(() => document.querySelector('#mepmAsm').open), 'the block of the assembly stays unfolded over the redraws');
    ok(!errs.length, 'no errors on the page: ' + errs.join(' / '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
    process.exit(1);
  }
})();
