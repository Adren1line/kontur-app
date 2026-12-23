// The sewer riser edited in the MEP mode by the real mouse and keyboard (mep/mepm-riser.js) on a scene of its own (1870): a click takes the whole riser, a second one — its tee; the ring dragged turns the
// riser on both levels and one tee, the keys, the buttons and the field; a branch that cannot follow and «Вернуть»; «+ Тройник» by a click, its height by the handle, Delete, a tee of the palette;
// the square on the floor dragged to another wall, the arrows. The pictures — tests/out/re1/*.png.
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
    const OUT = path.join(ROOT, 'tests', 'out', 're1');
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

    // --- 0. the scene: two rooms, two levels, the riser through them, the toilet with a branch by a sketch, the washbasin with a branch by hand
    const sc = await pg.evaluate(() => {
      const K = window.__kontur,
        S = K.S,
        P = (x, y) => ({ x, y });
      window.__legacySample = false;
      S.ents.length = 0;
      S.x.lv = null;
      S.x.rl = [];
      S.x.mepSk = null;
      const L = K.LV(),
        lo = L.cur,
        wt = S.wtypes[0].id;
      const box = () => {
        const cur = L.list.find(l => l.id === K.LV().cur);
        const pts = [P(-100, -100), P(6100, -100), P(6100, 4100), P(-100, 4100)];
        K.addEnt({ type: 'slab', pts, th: 200, z: cur.top, layer: K.ensureLayer('Перекрытия') });
        const w = (a, b) => K.addEnt({ type: 'wall', a, b, th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
        w(P(0, 0), P(6000, 0));
        w(P(6000, 0), P(6000, 4000));
        w(P(6000, 4000), P(0, 4000));
        w(P(0, 4000), P(0, 0));
        w(P(4400, 0), P(4400, 4000));
      };
      box();
      const up = K.addLevel({}).id;
      box();
      K.switchLevel(lo, true);
      const fix = (kind, x) => {
        const pl = K.placeOnWall(P(x, 150), 'wall');
        return K.addEnt({
          type: 'fix',
          kind,
          p: pl.p,
          rot: pl.rot,
          host: pl.host,
          z: 0,
          cfg: K.FIXK[kind].cfg(),
          layer: 'Сантехника'
        });
      };
      const wc = fix('wcinst', 900),
        basin = fix('sink', 3700);
      const Y = K.asm.asmSys('polokal'),
        M = K.mep,
        A = M.mepmRiserAt([2300, 210]);
      Y.riser.add({
        a: lo,
        b: up,
        p: A.p,
        wall: { p: A.p, rot: A.rot, y: A.y },
        foot: '87',
        rev: 1000,
        tees: [{ z: 300, dn: 110, ang: 45, dir: 'front' }]
      });
      K.changed();
      const rs = S.ents.find(e => e.view === 'riser');
      const draw = (f, z) => {
        const q = [...M.skPorts(Y).values()].find(v => v.ent === f.id);
        M.skAddLine(M.skOf('polokal', true), [
          { p: q.seat, at: { ent: q.ent, port: q.port } },
          { p: [q.seat[0], 700, q.seat[2] - 30] },
          { p: [2300, 700, z + 20] },
          { p: [2300, 210, z], at: { ent: rs.id, ax: 1 } }
        ]);
        return M.skBuild('polokal').asm;
      };
      const hand = draw(basin, 420),
        h = S.ents.find(e => e.id === hand);
      h.name = 'Мойка';
      for (const p of h.parts) delete p.sk;
      S.x.mepSk = null;
      K.changed();
      const made = draw(wc, 200);
      K.changed();
      K.setView('3d');
      return { lo, up, rs: rs.id, hand, made };
    });
    await idle();
    await pg.evaluate(o => {
      window.__kontur.mep.mepmEnter({ sys: 'polokal', asm: o.made });
    }, sc);
    await idle();
    const st = () =>
      pg.evaluate(o => {
        const K = window.__kontur,
          M = K.mep,
          R = K.S.ents.find(e => e.id === o.rs),
          U = K.LV().ents[o.up].find(e => e.view === 'riser');
        const docks = id => {
          const a = K.S.ents.find(e => e.id === id);
          return a ? K.asm.asmDocks(a).filter(d => d.gap < 1).length : -1;
        };
        return {
          asm: M.MEPM.asm,
          whole: M.MEPR.whole,
          sel: M.MEPM.ed.sel,
          tees: R.cfg.tees,
          up: U.cfg.tees,
          turn: R.cfg.turn || 0,
          ax: K.asm.asmW(R).pt([0, R.cfg.y, 0]),
          axU: K.asm.asmW(U).pt([0, U.cfg.y, 0]),
          hand: docks(o.hand),
          made: docks(o.made),
          torn: M.mepmRiserTorn().length,
          undo: M.MEPUNDO()
        };
      }, sc);
    /** The level point of a handle: the knob of the ring turned by d degrees, the square of the floor, the height. */
    const handle = (k, d = 0) =>
      pg.evaluate(
        ({ k, d }) => {
          const K = window.__kontur,
            H = K.mep.mepmRiserHandles();
          if (k !== 'ring') return k === 'up' ? H.up.at : H.floor;
          const a = ((H.ring.a + d) * Math.PI) / 180,
            W = K.asm.asmW(H.e);
          return W.pt([-Math.sin(a) * H.ring.r, H.e.cfg.y + Math.cos(a) * H.ring.r, H.ring.z]);
        },
        { k, d }
      );
    /** Drags the mouse from the level point a to b by steps; mid — the name of the picture taken before it is let go. */
    const drag = async (a, b, mid) => {
      const p = await posW(a),
        q = await posW(b);
      await pg.mouse.move(p.x, p.y);
      await pg.mouse.down();
      const n = 12;
      const times = [];
      for (let i = 1; i <= n; i++) {
        const t0 = Date.now();
        await pg.mouse.move(p.x + ((q.x - p.x) * i) / n, p.y + ((q.y - p.y) * i) / n);
        await pg.evaluate(() => new Promise(r => requestAnimationFrame(r)));
        times.push(Date.now() - t0);
      }
      if (mid) {
        await pg.waitForTimeout(300);
        await pg.screenshot({ path: path.join(OUT, mid + '.png') });
      }
      await pg.mouse.up();
      await pg.waitForTimeout(400);
      return Math.max(...times);
    };
    // --- 1. a click on the riser while a branch is edited takes the whole riser
    await cam(2100, 500, 700, 3600, Math.PI * 0.86, 0.5);
    await pg.waitForTimeout(500);
    ok((await st()).asm === sc.made, 'the branch is edited');
    await click3(await posW([2300, 210, 1700]));
    let s = await st();
    ok(s.asm === sc.rs && s.whole, 'the whole riser is taken: ' + JSON.stringify(s));
    ok(/Стояк «Ст К1-1»/.test(await pg.textContent('#mepmRs')), 'its card');
    ok(await pg.isVisible('#mepmFloat [data-turn="45"]'), 'the panel at it with the turns');
    await shot('01-riser-taken');
    // --- 2. the ring dragged: the whole riser on both levels
    let h = await handle('ring');
    const ms = await drag(h, await handle('ring', 40), '02-ring-dragged');
    s = await st();
    ok(
      s.turn === 45 && s.tees.concat(s.up).every(t => t.a === 45),
      'turned by 45° (the step is 15°): ' + JSON.stringify(s)
    );
    ok(s.hand === 2 && s.made === 2, 'both branches follow: ' + JSON.stringify(s));
    console.log('the longest frame of the drag, ms:', ms);
    await shot('03-riser-turned');
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(500);
    ok((await st()).turn === 0, 'Ctrl+Z');
    // the button and the field
    await pg.click('#mepmFloat [data-turn="-15"]');
    ok((await st()).turn === 15, '↺ 15°');
    await pg.fill('#mepmRs [data-rsf="turn"]', '0');
    await pg.press('#mepmRs [data-rsf="turn"]', 'Enter');
    await pg.waitForTimeout(400);
    ok((await st()).turn === 0, 'the field «Поворот»');
    // --- 3. a second click — a tee; the keys and its own ring
    const teeOf = id =>
      pg.evaluate(
        ({ id, rs }) => {
          const K = window.__kontur;
          const x = K.S.ents.find(e => e.id === id).ext.find(x => x.to.ent === rs);
          return +/^T(\d+)/.exec(x.to.port)[1];
        },
        { id, rs: sc.rs }
      );
    const tM = await teeOf(sc.made),
      tH = await teeOf(sc.hand);
    const tp = await pg.evaluate(
      ({ rs, t }) => {
        const K = window.__kontur,
          e = K.S.ents.find(x => x.id === rs),
          p = e.parts.find(x => x.id === 'T' + t),
          q = K.asm
            .asmSys('polokal')
            .kit.ports(p)
            .filter(x => Math.abs(x.d[2]) > 0.9);
        return K.asm.asmW(e).pt([0, e.cfg.y, (q[0].p[2] + q[1].p[2]) / 2]);
      },
      { rs: sc.rs, t: tM }
    );
    await cam(2250, 300, 250, 2300, Math.PI * 0.12, 0.35);
    await pg.waitForTimeout(400);
    await click3(await posW(tp));
    s = await st();
    ok(!s.whole && s.sel[0] === 'T' + tM, 'the tee is selected: ' + s.sel);
    await shot('04-tee-taken');
    await drag(await handle('ring'), await handle('ring', -58), '05-tee-ring-dragged');
    s = await st();
    const tee = (q, id) => q.tees.find(t => t.id === id);
    ok(tee(s, tM).a === -60, 'the tee at −60°: ' + JSON.stringify(s.tees));
    ok(s.made === 2 && s.hand === 2, 'the branch of the sketch is assembled again');
    await shot('06-tee-turned');
    await pg.keyboard.press('q');
    await pg.waitForTimeout(600);
    ok(tee(await st(), tM).a === -105, 'Q — 45° more');
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(400);
    // --- 4. a branch that cannot follow: it stays, «Вернуть»
    await pg.click('#mepmRs [data-rs="whole"]');
    const th = await pg.evaluate(
      ({ rs, t }) => {
        const K = window.__kontur,
          e = K.S.ents.find(x => x.id === rs),
          p = e.parts.find(x => x.id === 'T' + t),
          q = K.asm
            .asmSys('polokal')
            .kit.ports(p)
            .filter(x => Math.abs(x.d[2]) > 0.9);
        return K.asm.asmW(e).pt([0, e.cfg.y, (q[0].p[2] + q[1].p[2]) / 2]);
      },
      { rs: sc.rs, t: tH }
    );
    await click3(await posW(th));
    ok((await st()).sel[0] === 'T' + tH, 'the tee of the washbasin');
    await pg.keyboard.press('f');
    await pg.waitForTimeout(2500);
    s = await st();
    ok(s.torn === 1 && s.hand === 1, 'the branch stays with its end open: ' + JSON.stringify(s));
    ok(/Мойка.*отстыкована/.test(await pg.textContent('#mepmTorn')), 'the card says it');
    await shot('07-branch-parted');
    await pg.click('#mepmTorn [data-rs="back"]');
    await pg.waitForTimeout(500);
    s = await st();
    ok(s.torn === 0 && s.hand === 2, '«Вернуть»');
    // --- 5. «+ Тройник» by a click on the pipe, then its height by the handle
    await cam(2100, 500, 1100, 3600, Math.PI * 0.86, 0.3);
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(200);
    if (!(await st()).whole) await click3(await posW([2300, 210, 1900]));
    await pg.click('#mepmRs [data-c="rstee"]');
    const n0 = (await st()).tees.length;
    await click3(await posW([2300, 210, 1700]));
    s = await st();
    const nt = s.tees[s.tees.length - 1];
    ok(
      s.tees.length === n0 + 1 && Math.abs(nt.z - 1700) <= 30 && s.sel[0] === 'T' + nt.id,
      'a tee by a click: ' + JSON.stringify(s.tees)
    );
    ok(s.made === 2 && s.hand === 2, 'the branches hold');
    await shot('08-tee-added');
    const u = await handle('up');
    await drag(u, [u[0], u[1], u[2] - 200]);
    s = await st();
    ok(
      Math.abs(s.tees.find(t => t.id === nt.id).z - nt.z + 200) <= 10,
      'its height by the handle: ' + JSON.stringify(s.tees)
    );
    await pg.keyboard.press('Delete');
    await pg.waitForTimeout(400);
    ok((await st()).tees.length === n0, 'Delete takes it away');
    // a tee of the palette put on a pipe of the riser becomes a tee of the riser
    await pg.evaluate(() => {
      const K = window.__kontur,
        it = K.asm
          .asmSys('polokal')
          .palette()
          .find(x => x.fit === 'tee' && x.dn.a === 110 && x.dn.b === 110);
      K.mep.mepmArm(it);
    });
    await click3(await posW([2300, 210, 1700]));
    s = await st();
    ok(s.tees.length === n0 + 1, 'the tee of the palette is a tee of the riser');
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(400);
    // --- 6. the move: the square on the floor dragged to the partition
    await cam(2700, 1100, 300, 6200, Math.PI * 0.95, 0.95);
    await pg.waitForTimeout(400);
    for (let i = 0; i < 3 && (await st()).asm === sc.rs; i++) await pg.keyboard.press('Escape');
    await click3(await posW([2300, 210, 1350]));
    s = await st();
    await shot('09-before-move');
    ok(s.whole, 'the riser is taken again: ' + JSON.stringify(s));
    await shot('09-before-move');
    h = await handle('floor');
    await drag(h, [4220, 1500, h[2]], '10-move-dragged');
    await pg.waitForTimeout(1500);
    s = await st();
    ok(s.ax[0] > 4100 && s.ax[0] < 4300 && Math.abs(s.ax[1] - 1500) < 40, 'at the partition: ' + s.ax);
    ok(Math.hypot(s.ax[0] - s.axU[0], s.ax[1] - s.axU[1]) < 0.01, 'both levels');
    console.log('moved', JSON.stringify([s.hand, s.made, s.torn]));
    await shot('11-moved');
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(600);
    s = await st();
    ok(Math.abs(s.ax[0] - 2300) < 1 && s.hand === 2 && s.made === 2, 'one step back');
    // the arrows
    await pg.keyboard.press('ArrowRight');
    await pg.waitForTimeout(1500);
    s = await st();
    ok(Math.abs(Math.abs(s.ax[0] - 2300) - 50) < 1, 'the arrow — 50 mm: ' + s.ax);
    await shot('12-arrow');
    ok(!errs.length, 'no errors on the page: ' + errs.join(' / '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
    process.exit(1);
  }
})();
