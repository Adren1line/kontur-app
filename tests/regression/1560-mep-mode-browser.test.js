// The MEP mode in a real browser (playwright), by the real mouse and keyboard: the entry by the switch of the header, a node of the sewer POLO-KAL NG
// assembled by hand — the outlet of the toilet → an elbow → a pipe by a line (cut into the pipes of the series) → the slope → a tee → the riser — the
// plug of the branch, the fasteners (offered by the step and confirmed, one set by hand and turned), undo / redo, what is shown and the cut of the view,
// the exit by Esc, the assembly as one object of the project (a click on any part in the 3D picks all of it), the plan with the axes and the captions,
// the entry again by the command «МЕП». Pictures of every step: scratchpad/mep3/shots/*.png (a short series of frames of the assembly: f-*.png).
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
    const OUT = path.join(ROOT, 'scratchpad', 'mep3', 'shots');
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

    // --- the scene: a bathroom with a toilet (the riser is put later, on the axis of the node)
    const wcId = await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const wt = K.S.wtypes[0].id;
      const W = (ax, ay, bx, by) =>
        K.addEnt({ type: 'wall', a: K.P(ax, ay), b: K.P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      W(0, 0, 4600, 0);
      W(4600, 0, 4600, 2400);
      W(4600, 2400, 0, 2400);
      W(0, 2400, 0, 0);
      const f = K.addEnt({
        type: 'fix',
        kind: 'wcfloor',
        p: K.P(900, 500),
        rot: Math.PI,
        cfg: K.FIXK.wcfloor.cfg(),
        layer: 'Сантехника'
      });
      K.changed();
      K.setView('3d');
      return f.id;
    });
    await idle();
    await cam(2450, 450, 100, 5600, Math.PI - 0.2, 0.85);
    await shot('arch-before');
    // --- 1. the entry: «Режимы» → «Инженерия (MEP)»
    await pg.click('#bModes');
    await pg.click('#bMepMode');
    await pg.waitForTimeout(800);
    await idle();
    let s = await st();
    ok(s.on && s.asm === null, 'the mode is on, no assembly yet');
    ok(
      (await pg.evaluate(() =>
        [
          !!document.querySelector('#mepmPal'),
          !!document.querySelector('#mepmTools'),
          document.documentElement.dataset.mep,
          document.querySelector('#bNV').classList.contains('on')
        ].join()
      )) === 'true,true,1,true',
      'the palette, the commands; the house is dimmed by the network view'
    );
    ok(
      (await pg.evaluate(() => JSON.stringify(window.__kontur.S.x.mep || null))) === 'null',
      'the state of the mode is not written to the document'
    );
    await shot('mode-entered');
    ok(
      (await pg.evaluate(() => getComputedStyle(document.querySelector('#v3msg')).display)) === 'none',
      'the navigation hint of the 3D window is put away in the mode'
    );
    // --- 2. the palette: DN110, an elbow 87,5° on the outlet of the toilet
    await pg.click('#mepmPal [data-dn="110"]');
    await pg.click('#mepmPal [data-fam="elbow"]');
    await pg.click('#mepmPal .mepm-it:has-text("87,5")');
    ok((await st()).tool === 'ins', 'the insert is armed');
    const wcPort = await pg.evaluate(id => {
      const K = window.__kontur;
      const w = K.asm.entPorts(K.byId(id)).find(q => q.s === 'k');
      return [w.p.x, w.p.y, w.z];
    }, wcId);
    const pw = await posW(wcPort);
    await pg.mouse.move(pw.x, pw.y);
    await shot('elbow-ghost');
    const u0 = await undoN();
    await click3(pw);
    s = await st();
    ok(
      s.asm != null && s.parts.join() === 'lib:poloplast-02144' && s.ext.join() === wcId + ':k',
      'the elbow stands on the outlet and is docked: ' + JSON.stringify(s)
    );
    ok((await undoN()) === u0 + 1, 'one undo step');
    ok(s.port && s.sel.length === 1, 'the free end of the elbow is the active port');
    await frame();
    // --- 3. «Труба» by a line from the active port: the length is typed
    await pg.click('#mepmTools [data-c="line"]');
    const m1 = await posA(await active(500));
    await pg.mouse.move(m1.x - 4, m1.y);
    await pg.mouse.move(m1.x, m1.y);
    await pg.waitForTimeout(250);
    await shot('line-preview');
    await pg.keyboard.type('2200');
    await pg.waitForTimeout(200);
    ok(await pg.evaluate(() => !document.querySelector('#mepmDynW').hidden), 'the field of the typed length is open');
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(600);
    s = await st();
    const runs = s.parts.filter(p => /^run:/.test(p));
    ok(
      runs.length === 2 && s.links === 2 && s.free === 1,
      'the line of 2200 mm is cut into two pipes of the series and joined: ' + s.parts
    );
    await frame();
    await pg.keyboard.press('Escape');
    await pg.keyboard.press('Escape');
    ok((await st()).on && (await st()).tool === null, 'Esc ends the command, the mode stays');
    // --- 4. the slope of the pipes: a click selects a pipe, the slope is typed in the panel
    const pipeIds = s.ids.filter((id, i) => /^run:/.test(s.parts[i]));
    for (const id of [pipeIds[pipeIds.length - 1], pipeIds[0]]) {
      await click3(await posA(await midOf(id)));
      ok((await st()).sel.join() === id, 'a click on a pipe selects it: ' + id + ' / ' + JSON.stringify(await st()));
      await pg.fill('#mepmSide [data-f="slope"]', '20');
      await pg.keyboard.press('Tab');
      await pg.waitForTimeout(450);
    }
    s = await st();
    ok(
      !s.checks.some(c => /уклон/.test(c)) && s.links === 2,
      'the slope 20 mm/m: no remarks about it, the chain holds: ' + s.checks.join(' ; ')
    );
    ok(
      /Уклон/.test(await pg.textContent('#mepmPart')) && /Поток/.test(await pg.textContent('#mepmPart')),
      'the panel of a pipe: the slope and the flow'
    );
    await shot('pipe-settings');
    // --- 5. a tee into the free end (a click on the free port makes it active)
    const freeP = await pg.evaluate(() => window.__kontur.mep.MEPM.ed.ports.find(x => x.state === 'free').p);
    await click3(await posA(freeP));
    ok((await st()).port, 'a click on a free port makes it active');
    await pg.click('#mepmPal [data-fam="tee"]');
    await pg.click('#mepmPal .mepm-it:has-text("110×110×45")');
    const pt5 = await posA(await active(260));
    await pg.mouse.move(pt5.x - 3, pt5.y);
    await pg.mouse.move(pt5.x, pt5.y);
    await pg.waitForTimeout(500);
    ok(
      await pg.evaluate(() => {
        const V = window.__kontur.mep.MEPV;
        let n = 0;
        if (V.g3)
          V.g3.traverse(m => {
            if (m.isMesh && m.material.transparent) n += m.geometry.attributes.position.count / 3;
          });
        return n > 300;
      }),
      'the ghost of the tee is a translucent model of the library in the scene'
    );
    await shot('tee-ghost-model');
    await click3(pt5);
    ok(await pg.evaluate(() => !window.__kontur.mep.MEPV.g3), 'the ghost is removed after the part is put');
    s = await st();
    ok(s.parts.includes('lib:poloplast-02230') && s.links === 3, 'the tee is put into the active port: ' + s.parts);
    await frame();
    // --- 6. the riser stands on the axis of the node (the scene), a pipe by a line to its tee
    const rz = await pg.evaluate(() => {
      const K = window.__kontur,
        M = K.mep,
        W = M.mepmW();
      const q = M.MEPM.ed.ports.find(x => x.part === M.MEPM.port.part && x.port === M.MEPM.port.port);
      const t = W.pt([0, 1, 2].map(i => q.p[i] + q.d[i] * 420)),
        d = W.vec(q.d);
      const f = K.addEnt({
        type: 'fix',
        kind: 'riserK',
        p: K.P(t[0], t[1]),
        rot: Math.atan2(-d[0], d[1]) + Math.PI,
        cfg: {
          ...K.FIXK.riserK.cfg(),
          sser: 'polokal',
          tees: [{ z: Math.round(t[2]), dn: 110, ang: 45, dir: 'front' }]
        },
        layer: 'Сантехника'
      });
      let w = K.asm.entPorts(f).find(x => x.s === 'k');
      f.p = K.P(f.p.x + t[0] - w.p.x, f.p.y + t[1] - w.p.y);
      K.changed();
      w = K.asm.entPorts(f).find(x => x.s === 'k');
      return { id: f.id, port: [w.p.x, w.p.y, w.z] };
    });
    await idle();
    await pg.waitForTimeout(700);
    await pg.click('#mepmTools [data-c="line"]');
    await click3(await posW(rz.port));
    s = await st();
    ok(
      s.ext.includes(rz.id + ':k') && s.ext.length === 2,
      'the pipe reached the tee of the riser and is docked with it: ' + s.ext
    );
    ok(
      s.checks.length === 1 && /порт «b» открыт/.test(s.checks[0]),
      'only the branch of the tee is open: ' + s.checks.join(' ; ')
    );
    await pg.keyboard.press('Escape');
    await pg.keyboard.press('Escape');
    await frame();
    // --- 7. a plug into the branch of the tee
    await pg.click('#mepmPal [data-fam="cap"]');
    await pg.click('#mepmPal .mepm-it >> nth=0');
    const brP = await pg.evaluate(() => window.__kontur.mep.MEPM.ed.ports.find(x => x.state === 'free').p);
    await click3(await posA(brP));
    s = await st();
    ok(s.free === 0 && s.checks.length === 0, 'the node is closed: no open ports, no remarks: ' + s.checks.join(' ; '));
    await pg.keyboard.press('Escape');
    await pg.keyboard.press('Escape');
    await frame();
    await shot('node-assembled');
    // --- 8. the fasteners: offered by the step (ghosts), confirmed; one set by hand and turned
    // the block of the assembly is folded (TASK-mui1): its line unfolds it, then «Предложить по шагу»
    ok(!(await pg.isVisible('#mepmSide [data-c="offer"]')), 'the block of the assembly is folded by default');
    await pg.click('#mepmAsm > summary');
    await pg.click('#mepmSide [data-c="offer"]');
    await pg.waitForTimeout(350);
    const offer = await pg.evaluate(() => {
      const o = window.__kontur.mep.MEPM.offer;
      return o ? { n: o.parts.length, steps: o.steps } : null;
    });
    ok(
      offer && offer.n >= 1 && offer.steps[0].step === 1650,
      'the clamps are offered by the step of the manual (DN110: 1650 mm): ' + JSON.stringify(offer)
    );
    ok(
      !(await st()).parts.some(p => /^clamp/.test(p)) && /Poloplast, 7\.2\.1/.test(await pg.textContent('#mepmAsm')),
      'they are ghosts until confirmed; the source of the step is named'
    );
    await shot('clamps-offered');
    const u1 = await undoN();
    await pg.click('#mepmSide [data-c="offerOk"]');
    await pg.waitForTimeout(450);
    s = await st();
    ok(
      s.parts.filter(p => /^clamp/.test(p)).length === offer.n && (await undoN()) === u1 + 1,
      'confirmed: the clamps are parts of the assembly, one undo step'
    );
    await pg.click('#mepmTools [data-c="clamp"]');
    const cp = await pg.evaluate(
      id => {
        const e = window.__kontur.mep.mepmAsm();
        const pt = e.parts.find(p => p.id === id);
        return [0, 1, 2].map(i => pt.p[i] + pt.r[2][i] * 220);
      },
      pipeIds[pipeIds.length - 1]
    );
    await click3(await posA(cp));
    const cl = await pg.evaluate(() => {
      const M = window.__kontur.mep,
        e = M.mepmAsm();
      const pt = e.parts.find(p => p.id === M.MEPM.ed.sel[0]);
      return pt && { k: pt.k, prm: pt.prm, dir: pt.r[1] };
    });
    ok(
      cl && cl.k === 'clamp' && (cl.prm.kind === 'wall' || cl.prm.kind === 'ceil') && cl.prm.t > 50,
      'a clamp set by a click on the pipe reaches the nearest surface: ' + JSON.stringify(cl && cl.prm)
    );
    await pg.keyboard.press('Escape');
    ok(
      /Хомут DN110 → (стена|плита)/.test(await pg.textContent('#mepmPart')),
      'the panel of the fastener: its two points and the surface'
    );
    // the turn of the fastener — on the panel at the part (TASK-mui1)
    await pg.click('#mepmFloat [data-turn="15"]');
    await pg.click('#mepmFloat [data-turn="15"]');
    await pg.waitForTimeout(350);
    const cl2 = await pg.evaluate(() => {
      const M = window.__kontur.mep,
        e = M.mepmAsm();
      const pt = e.parts.find(p => p.id === M.MEPM.ed.sel[0]);
      return pt && { prm: pt.prm, dir: pt.r[1] };
    });
    ok(
      cl2 &&
        cl2.prm.man &&
        Math.abs(cl.dir[0] * cl2.dir[0] + cl.dir[1] * cl2.dir[1] + cl.dir[2] * cl2.dir[2] - Math.cos(Math.PI / 6)) <
          1e-3,
      'turned about the pipe by 30°'
    );
    await shot('clamp-manual');
    // --- 9. undo / redo are the steps of the document
    const before = await st();
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(500);
    const mid = await pg.evaluate(() => {
      const M = window.__kontur.mep,
        e = M.mepmAsm();
      return e.parts.filter(p => p.k === 'clamp').map(p => !!p.prm.man);
    });
    ok(
      mid.filter(Boolean).length === 0 || mid.length === before.parts.filter(p => /^clamp/.test(p)).length,
      'Ctrl+Z takes one step back: ' + mid
    );
    await pg.keyboard.press('Control+z');
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(500);
    s = await st();
    ok(
      s.on && s.parts.filter(p => /^clamp/.test(p)).length === offer.n,
      'three steps back: the clamp set by hand is gone, the mode goes on: ' + s.parts
    );
    await pg.keyboard.press('Control+y');
    await pg.keyboard.press('Control+y');
    await pg.keyboard.press('Control+y');
    await pg.waitForTimeout(500);
    ok((await st()).parts.length === before.parts.length, 'redo brings it back');
    // --- 10. what is shown and the cut of the view
    await pg.selectOption('#mepmShow', 'str');
    await pg.waitForTimeout(500);
    await shot('show-structures');
    await pg.selectOption('#mepmShow', 'sys');
    await pg.selectOption('#mepmScope', 'room');
    await pg.waitForTimeout(600);
    ok((await pg.evaluate(() => window.__kontur.V3.r.clippingPlanes.length)) === 4, 'the cut by the room: four planes');
    await shot('show-system-room');
    await pg.selectOption('#mepmShow', 'fix');
    await pg.selectOption('#mepmScope', 'level');
    await pg.waitForTimeout(400);
    // --- 11. the exit by Esc without an active command: one assembly of the project
    await click3({ x: 1150, y: 560 });
    ok((await st()).sel.length === 0, 'a click on an empty place clears the selection');
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(900);
    await idle();
    const out = await pg.evaluate(() => {
      const K = window.__kontur;
      const a = K.S.ents.filter(e => e.type === 'asm');
      return {
        on: K.mep.MEPM.on,
        nv: document.querySelector('#bNV').classList.contains('on'),
        mep: document.documentElement.dataset.mep || '',
        ui: !!document.querySelector('#mepm'),
        asm: a.length,
        id: a[0] && a[0].id,
        sel: [...K.S.sel],
        clip: K.V3.r.clippingPlanes.length,
        obj: !!K.V3.objs.get(a[0].id),
        checks: K.asm.asmChecks(a[0]).filter(c => c.sev !== 'info').length,
        rows: K.asm.asmSpecRows(a[0]).map(r => r.name)
      };
    });
    ok(
      !out.on && !out.nv && !out.mep && !out.ui && out.clip === 0,
      'the mode is left: the view is as before: ' + JSON.stringify(out)
    );
    ok(
      out.asm === 1 && out.sel.join() === String(out.id) && out.obj && out.checks === 0,
      'the project has one assembly, it is selected as one object'
    );
    for (const art of ['02144', '02230', '01812'])
      ok(
        out.rows.some(r => r.includes(art)),
        'the article ' + art + ' is in the specification of the assembly'
      );
    await cam(2300, 900, 0, 5200, Math.PI, 1.22);
    await pg.waitForTimeout(900);
    await shot('arch-assembly-selected');
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.selSet([]);
      K.changed();
    });
    await pg.waitForTimeout(500);
    const pm = await pg.evaluate(id => {
      const K = window.__kontur;
      const e = K.byId(id);
      const pt = e.parts.find(p => p.k === 'run');
      const w = K.asm.asmW(e).pt([0, 1, 2].map(i => pt.p[i] + pt.r[2][i] * pt.prm.len * 0.5));
      const q = K.mep.mepmProjW(w),
        r = K.V3.r.domElement.getBoundingClientRect();
      return { x: r.left + q.x, y: r.top + q.y };
    }, out.id);
    await pg.mouse.click(pm.x, pm.y);
    await pg.waitForTimeout(500);
    ok(
      (await pg.evaluate(() => [...window.__kontur.S.sel].join())) === String(out.id),
      'a click on a pipe in the 3D of the project picks the whole assembly'
    );
    // --- 12. the plan: the axes, the symbols of the fittings, the captions
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.selSet([]);
      K.setView('plan');
      K.wsView.all = true;
      K.view.k = 0.3;
      K.view.a = 0;
      K.view.x = 2300;
      K.view.y = 900;
      K.changed();
    });
    await pg.waitForTimeout(800);
    const caps = await pg.evaluate(id => {
      const K = window.__kontur;
      return K.XT.asm.labelBox(K.byId(id)).length;
    }, out.id);
    ok(caps >= 1, 'the pipes are captioned on the plan (Ø and the slope): ' + caps);
    await shot('plan');
    // --- 13. the entry again by the command: the only assembly of the level is opened; the exit by «Готово»
    await pg.evaluate(() => window.__kontur.setView('3d'));
    await idle();
    await pg.click('#cin');
    await pg.keyboard.type('МЕП');
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(900);
    s = await st();
    ok(
      s.on && s.asm === out.id && s.parts.length === before.parts.length,
      'the command «МЕП» opens the assembly of the level'
    );
    await pg.click('#mepmBar [data-c="exit"]');
    await pg.waitForTimeout(600);
    ok(!(await st()).on, '«Готово» leaves the mode');
    ok(errs.length === 0, 'no page errors: ' + errs.join(' | '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack || err);
    process.exit(1);
  }
})();
