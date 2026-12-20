// TASK mrs1 in a real browser (playwright), by the real mouse and keyboard; the pictures — scratchpad/mrs1/*.png:
// 1. the command «СТОЯК» typed in the command line enters the MEP mode with the command «Стояк»; a click on the floor at a wall, then «1 2» and
//    Enter: the riser through the two levels (one assembly a level, the tees, the inspection tees, the clamps, the elbow of the outlet), linked through
//    the slab; the riser is an object of its own — the assembly being edited is not changed;
// 2. the working plane: the key П, a click on a wall — the vertical plane of the wall; «По нормали» — the camera looks across it; a pipe drawn by
//    two clicks in that plane goes up the wall (a vertical piece in the plane of the wall);
// 3. a branch from the tee of the riser (the port of another element): the new assembly is docked with the riser;
// 4. back in the architectural mode the riser is one object: a click on it selects the whole assembly, its panel is the panel of the riser.
// @timeout 900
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
    const OUT = path.join(ROOT, 'scratchpad', 'mrs1');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    for (const id of ['poloplast-02144', 'poloplast-02230', 'poloplast-02344'])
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
    const pg = await (await b.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('dialog', d => d.accept());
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
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 90000 });
    const idle = () =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 300000 }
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
          V3.cam.up.set(0, 0, 1);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { x, y, z, dist, az, el }
      );
    const shot = async name => {
      await idle();
      await pg.waitForTimeout(700);
      await pg.screenshot({ path: path.join(OUT, name + '.png'), timeout: 300000 });
    };
    // the screen point of a level point
    const posW = w =>
      pg.evaluate(w => {
        const K = window.__kontur,
          M = K.mep;
        const q = M.mepmProjW(w),
          r = K.V3.r.domElement.getBoundingClientRect();
        return { x: r.left + q.x, y: r.top + q.y, ok: q.ok };
      }, w);
    const click3 = async (p, o) => {
      const on = await pg.evaluate(p => {
        const el = document.elementFromPoint(p.x, p.y);
        return el ? el.tagName : '';
      }, p);
      ok(on === 'CANVAS', 'the point of the click is on the 3D window: ' + on + ' ' + JSON.stringify(p));
      await pg.mouse.move(p.x - 3, p.y - 2);
      await pg.mouse.move(p.x, p.y);
      await pg.waitForTimeout(200);
      await pg.mouse.click(p.x, p.y, o || {});
      await pg.waitForTimeout(500);
    };

    // --- 0. the scene: two levels, a slab and a wall on each (the wall along x, its face at y = 100)
    const sc = await pg.evaluate(() => {
      const K = window.__kontur;
      window.__legacySample = false;
      K.sample('house');
      const S = K.S;
      S.ents.length = 0;
      S.x.lv = null;
      S.x.rl = [];
      const big = () => [
        { x: -3000, y: -3000 },
        { x: 7000, y: -3000 },
        { x: 7000, y: 4000 },
        { x: -3000, y: 4000 }
      ];
      const lv = K.LV();
      const lo = lv.cur;
      const wt = S.wtypes[0].id;
      const put = () => {
        K.addEnt({
          type: 'slab',
          pts: big(),
          th: 200,
          z: lv.list.find(l => l.id === lv.cur).top,
          layer: K.ensureLayer('Перекрытия')
        });
        K.addEnt({ type: 'wall', a: { x: 0, y: 0 }, b: { x: 6000, y: 0 }, th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      };
      put();
      const up = K.addLevel({});
      put();
      K.switchLevel(lo, true);
      K.changed();
      K.setView('3d');
      return { lo, up: up.id };
    });
    await idle();
    await cam(2000, 600, 900, 6500, Math.PI * 0.9, 0.35);
    // --- 1. the command «СТОЯК» by the keyboard: the MEP mode with the command «Стояк»
    await pg.click('#cin');
    await pg.keyboard.type('СТОЯК');
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(800);
    let s = await pg.evaluate(() => {
      const M = window.__kontur.mep;
      return { on: M.MEPM.on, tool: M.MEPM.ed.tool && M.MEPM.ed.tool.k, asm: M.MEPM.asm };
    });
    ok(s.on && s.tool === 'riser', 'the command «СТОЯК»: the mode with the command «Стояк»: ' + JSON.stringify(s));
    await idle();
    await cam(2000, 600, 900, 6500, Math.PI * 0.9, 0.35);
    await pg.waitForTimeout(400);
    // a click on the floor 190 mm off the wall axis (90 mm off the face): the riser stands at the wall
    const fp = await posW([2000, 190, 0]);
    await click3(fp);
    await shot('01-riser-point');
    // «1 2» and Enter: the levels 1 … 2
    await pg.keyboard.type('1 2');
    await pg.waitForTimeout(200);
    ok(await pg.evaluate(() => !document.querySelector('#mepmDynW').hidden), 'the field of the typed numbers is open');
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(1500);
    const r1 = await pg.evaluate(sc => {
      const K = window.__kontur;
      const all = [];
      for (const l of K.LV().list)
        for (const e of l.id === K.LV().cur ? K.S.ents : K.LV().ents[l.id] || [])
          if (e.type === 'asm' && e.view === 'riser')
            all.push({
              lv: l.id,
              id: e.id,
              name: e.name,
              tees: e.parts.filter(p => /^T\d+$/.test(p.id)).length,
              rev: e.parts.some(p => p.id === 'RV'),
              clamps: e.parts.filter(p => p.k === 'clamp').length,
              foot: e.parts.some(p => p.id === 'FT'),
              ax: K.asm.asmW(e).pt([0, e.cfg.y, 0])
            });
      return { all, rl: (K.S.x.rl || []).filter(l => l.sys === 'asm').length, asm: K.mep.MEPM.asm };
    }, sc);
    ok(
      r1.all.length === 2 && r1.all.every(x => x.name === r1.all[0].name),
      'the riser through the two levels: ' + JSON.stringify(r1)
    );
    ok(
      r1.all.every(x => x.tees === 1 && x.rev && x.clamps === 2),
      'a tee, an inspection tee and two clamps a level: ' + JSON.stringify(r1.all)
    );
    ok(Math.hypot(r1.all[0].ax[0] - 2000, r1.all[0].ax[1] - 190) < 6, 'the axis at the point: ' + r1.all[0].ax);
    ok(r1.rl === 1, 'the levels linked through the slab: ' + r1.rl);
    ok(r1.asm == null, 'the riser is an object of its own: the assembly being edited is not changed');
    const rsId = r1.all.find(x => x.lv === sc.lo).id;
    await cam(2000, 190, 1400, 3200, Math.PI * 0.85, 0.25);
    await shot('02-riser-two-levels');
    await cam(2000, 190, 300, 1300, Math.PI * 0.8, 0.3);
    await shot('03-riser-tee-close');
    // --- 2. the working plane of the wall: the key П (floor → wall), a click on the wall
    await cam(2600, 900, 900, 5200, Math.PI * 0.95, 0.3);
    await pg.mouse.move(640, 400);
    await pg.keyboard.press('p');
    await pg.waitForTimeout(300);
    s = await pg.evaluate(() => window.__kontur.mep.MEPM.wpPick);
    ok(s === 'wall', 'П: the plane of a wall is being picked: ' + s);
    await click3(await posW([3500, 100, 1300]));
    const wp = await pg.evaluate(() => window.__kontur.mep.MEPM.wp);
    ok(
      wp && wp.k === 'wall' && Math.abs(Math.abs(wp.n[1]) - 1) < 1e-6 && Math.abs(wp.o[1] - 100) < 1,
      'the plane of the wall face: ' + JSON.stringify(wp)
    );
    await pg.click('#mepmTools [data-c="wpview"]');
    await pg.waitForTimeout(600);
    const look = await pg.evaluate(() => {
      const V3 = window.__kontur.V3;
      const d = V3.cam.position.clone().sub(V3.ctl.target).normalize();
      return [d.x, d.y, d.z];
    });
    ok(Math.abs(look[1]) > 0.99, 'the camera looks across the wall: ' + look);
    await shot('04-plane-wall-normal');
    // a pipe by two clicks in the plane of the wall: from 1000 to 1800 over the floor
    await pg.click('#mepmTools [data-c="line"]');
    await click3(await posW([3500, 100, 1000]));
    const pB = await posW([3500, 100, 1800]);
    await pg.mouse.move(pB.x, pB.y + 4);
    await pg.mouse.move(pB.x, pB.y);
    await pg.waitForTimeout(300);
    await shot('05-plane-line-preview');
    await click3(pB);
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(400);
    const r2 = await pg.evaluate(() => {
      const K = window.__kontur,
        M = K.mep;
      const e = M.mepmAsm();
      if (!e) return null;
      const W = K.asm.asmW(e);
      return e.parts
        .filter(p => p.k === 'run')
        .map(p => ({
          a: W.pt(p.p),
          d: W.vec(p.r[2]),
          len: p.prm.len,
          down: K.asm.asmChecks(e).some(c => /раструб смотрит вниз/.test(c.msg))
        }));
    });
    ok(r2 && r2.length >= 1, 'a pipe is drawn: ' + JSON.stringify(r2));
    const vert = r2.filter(p => Math.abs(p.d[2]) > 0.999);
    ok(
      vert.length >= 1 && vert.every(p => Math.abs(p.a[1] - 100) < 1),
      'the pipe goes up in the plane of the wall: ' + JSON.stringify(r2)
    );
    ok(!r2[0].down, 'the socket of a vertical line looks up (against the flow)');
    await cam(3500, 400, 900, 2600, Math.PI * 0.9, 0.2);
    await shot('06-plane-pipe-on-wall');
    // --- 3. a branch from the tee of the riser: the floor plane again, the line from the port of the riser (another element)
    await pg.selectOption('#mepmWp', 'floor');
    await pg.keyboard.press('Escape');
    await pg.evaluate(() => {
      window.__kontur.mep.MEPM.asm = null;
      window.__kontur.mep.MEPM.port = null;
      window.__kontur.mep.mepmCmd('sel');
    });
    await cam(2000, 600, 300, 2400, Math.PI * 0.95, 0.55);
    await pg.waitForTimeout(500);
    const tee = await pg.evaluate(id => {
      const K = window.__kontur;
      const e = K.S.ents.find(x => x.id === id);
      const q = K.asm.entPorts(e).find(w => /^T\d+e?:/.test(w.id));
      return q ? [q.p.x, q.p.y, q.z] : null;
    }, rsId);
    ok(tee, 'the port of the tee of the riser');
    await pg.click('#mepmTools [data-c="line"]');
    await click3(await posW(tee));
    await click3(await posW([tee[0] + 900, tee[1], tee[2]]));
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(400);
    const r3d = await pg.evaluate(id => {
      const K = window.__kontur;
      const a = K.S.ents.filter(
        e => e.type === 'asm' && e.view !== 'riser' && (e.ext || []).some(x => x.to.ent === id)
      );
      const all = K.S.ents
        .filter(e => e.type === 'asm' && e.view !== 'riser')
        .map(e => ({ id: e.id, n: e.parts.length, ext: e.ext, p0: e.parts[0] && K.asm.asmW(e).pt(e.parts[0].p) }));
      return {
        n: a.length,
        all,
        xp: K.mep.MEPV.xports.filter(x => x.ent === id).map(x => x.port + '@' + x.pw.map(Math.round))
      };
    }, rsId);
    console.log('branch', JSON.stringify(r3d), JSON.stringify(tee));
    if (r3d.n !== 1) await shot('07-branch-fail');
    const r3 = r3d.n;
    const up = await pg.evaluate(id => {
      const K = window.__kontur;
      const a = K.S.ents.find(e => e.type === 'asm' && e.view !== 'riser' && (e.ext || []).some(x => x.to.ent === id));
      return a ? K.asm.asmChecks(a).filter(c => /контруклон/i.test(c.msg)).length : -1;
    }, rsId);
    ok(up === 0, 'the branch rises from the tee (the flow goes into the riser): ' + up);
    ok(r3 === 1, 'the branch is docked with the tee of the riser: ' + r3);
    await cam(2300, 400, 300, 1900, Math.PI * 0.85, 0.45);
    await shot('07-branch-to-tee');
    // --- 4. the architectural mode: the riser is one object
    // Esc: the command, then the selection, then the mode
    for (let i = 0; i < 4 && (await pg.evaluate(() => window.__kontur.mep.MEPM.on)); i++) {
      await pg.keyboard.press('Escape');
      await pg.waitForTimeout(300);
    }
    ok(!(await pg.evaluate(() => window.__kontur.mep.MEPM.on)), 'Esc leaves the mode');
    await pg.waitForTimeout(800);
    await idle();
    const sel = await pg.evaluate(id => {
      const K = window.__kontur;
      K.S.sel.clear();
      K.S.sel.add(id);
      K.changed();
      const e = K.S.ents.find(x => x.id === id);
      return { name: K.XT.asm.name(e), panel: /Тройник 1/.test(K.XT.asm.panel(e)) };
    }, rsId);
    ok(/^Стояк: Ст К1-1/.test(sel.name) && sel.panel, 'the riser is one object with its panel: ' + JSON.stringify(sel));
    // the plan: the sign of the riser and its caption «Ст К1-1, Ø110»
    await pg.evaluate(id => {
      const K = window.__kontur;
      K.setView('plan');
      K.changed();
      K.zoomToEnts([K.S.ents.find(x => x.id === id)]);
    }, rsId);
    await pg.waitForTimeout(1500);
    await pg.evaluate(id => window.__kontur.zoomToEnts([window.__kontur.S.ents.find(x => x.id === id)]), rsId);
    await pg.waitForTimeout(800);
    await pg.screenshot({ path: path.join(OUT, '08-plan-riser-sign.png') });
    ok(!errs.length, 'no errors on the page: ' + errs.join(' / '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
    process.exit(1);
  }
})();
