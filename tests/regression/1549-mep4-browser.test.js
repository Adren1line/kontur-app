// TASK mep4 in a real browser (playwright): pictures of the three new actions of the MEP mode, scratchpad/mep4/*.png.
// 1. «Открыть автотрассу в MEP» on the demo flat: the route of the old series «ПП» is laid again of POLO-KAL NG after the question (the dialog is
//    accepted) and opened as an assembly — one undo step, no open port, no intersection (blocks/mep/mepm-mode.js: mepmFromAuto).
// 2. The replacement of an elbow DN50 by the elbow DN40 of the series: the reducer is put by itself, the chain is not torn (mepmPartSwap → asmSwap).
// 3. An assembly through the slab: a riser by a vertical line through the slab of a two-level scene, the hole in the slab of the upper level, the
//    riser of the upper level linked with it (S.x.rl, mepmLevelLinks); a horizontal pipe through a wall makes a hole in it.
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
    const OUT = path.join(ROOT, 'scratchpad', 'mep4');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    for (const id of ['poloplast-02144', 'poloplast-02230'])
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
    const pg = await (await b.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    const asked = [];
    pg.on('dialog', d => {
      asked.push(d.message());
      d.accept();
    });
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
    const shot = async name => {
      await idle();
      await pg.waitForTimeout(600);
      // the hint of the mode lies over the middle of the 3D window: hidden for the pictures
      await pg.evaluate(() => {
        for (const el of document.querySelectorAll('div'))
          if (/^Щелчок по детали/.test(el.textContent || '') && el.children.length < 4) el.style.visibility = 'hidden';
      });
      await pg.screenshot({ path: path.join(OUT, name + '.png'), timeout: 240000 });
    };
    // the box of the sewer of the open level: the auto route (pipes) or the open assembly (its parts in the level axes)
    const box = () =>
      pg.evaluate(() => {
        const K = window.__kontur,
          M = K.mep;
        const pts = [];
        const e = M.MEPM.on ? M.mepmAsm() : null;
        if (e) for (const pt of e.parts) pts.push(M.mepmW().pt(pt.p));
        else
          for (const p of K.S.ents.filter(x => x.type === 'pipe' && x.gen === 'sewer'))
            for (const q of p.pts) pts.push([q.x, q.y, q.z || 0]);
        if (!pts.length) return null;
        const lo = [0, 1, 2].map(i => Math.min(...pts.map(p => p[i]))),
          hi = [0, 1, 2].map(i => Math.max(...pts.map(p => p[i])));
        return { c: lo.map((v, i) => (v + hi[i]) / 2), s: Math.max(hi[0] - lo[0], hi[1] - lo[1], 800) };
      });

    // --- 1. the demo flat: the auto route of the series «ПП», then opened in MEP with the conversion
    await pg.evaluate(() => {
      const K = window.__kontur;
      window.__legacySample = false;
      K.sample('flat');
      // the demo flat keeps no route: it is laid by the generator (the series of the generator)
      K.sewerGenerate();
      K.changed();
      K.setView('3d');
    });
    await idle();
    let bx = await box();
    ok(bx, 'the demo flat has an auto route of the sewer');
    await cam(bx.c[0], bx.c[1], 300, bx.s * 1.6, Math.PI * 0.8, 0.75);
    await shot('01-flat-auto-pp');
    const r1 = await pg.evaluate(() => {
      const K = window.__kontur,
        M = K.mep;
      M.mepmEnter({ sys: 'polokal' });
      const u0 = M.MEPUNDO();
      const st = M.mepmFromAuto();
      const e = M.mepmAsm();
      return {
        st,
        steps: M.MEPUNDO() - u0,
        free: e ? K.asm.asmPortsW(e).filter(q => q.free).length : -1,
        clash: e ? K.asm.asmChecks(e).filter(c => /Пересечение/.test(c.msg)).length : -1
      };
    });
    ok(r1.st && r1.st.converted && r1.steps === 1, 'converted and opened by one undo step: ' + JSON.stringify(r1));
    ok(r1.free === 0 && r1.clash === 0, 'no open port, no intersection: ' + JSON.stringify(r1));
    bx = await box();
    await cam(bx.c[0], bx.c[1], 300, bx.s * 1.6, Math.PI * 0.8, 0.75);
    await shot('02-flat-opened-polokal');

    // --- 1b. the demo house keeps the route of the old series «ПП»: the question, the conversion, the opening
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.mep.mepmExit();
      K.sample('modern');
      K.changed();
    });
    await idle();
    bx = await box();
    await cam(bx.c[0], bx.c[1], 300, bx.s * 1.4, Math.PI * 0.8, 0.75);
    await shot('02b-modern-auto-pp');
    const r1b = await pg.evaluate(() => {
      const K = window.__kontur,
        M = K.mep;
      M.mepmEnter({ sys: 'polokal' });
      const u0 = M.MEPUNDO();
      const st = M.mepmFromAuto();
      const e = M.mepmAsm();
      return {
        st,
        steps: M.MEPUNDO() - u0,
        free: e ? K.asm.asmPortsW(e).filter(q => q.free).length : -1,
        clash: e ? K.asm.asmChecks(e).filter(c => /Пересечение/.test(c.msg)).length : -1
      };
    });
    ok(
      asked.length === 2 && asked.every(q => /ПП/.test(q) && /POLO-KAL NG/.test(q)),
      'the question: ' + asked.join(' / ')
    );
    ok(r1b.st && r1b.st.converted && r1b.steps === 1, 'converted and opened by one undo step: ' + JSON.stringify(r1b));
    ok(r1b.free === 0 && r1b.clash === 0, 'modern: no open port, no intersection: ' + JSON.stringify(r1b));
    bx = await box();
    await cam(bx.c[0], bx.c[1], 300, bx.s * 1.4, Math.PI * 0.8, 0.75);
    await shot('02c-modern-converted-polokal');
    // --- 2. the replacement of an elbow DN50 by DN40 of the series
    // 2a. inside the chain of the opened flat: the plain end DN50 of the pipe above would go into the socket DN40 — the line would narrow along the
    //     flow; refused with the reason, nothing changes
    // (step by step, the 3D settles between the steps: the page of the test holds one project at a time)
    await pg.evaluate(() => window.__kontur.mep.mepmExit());
    await idle();
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.sample('flat');
      K.changed();
    });
    await idle();
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.sewerGenerate();
      K.changed();
      K.mep.mepmEnter({ sys: 'polokal' });
    });
    await idle();
    const r2a = await pg.evaluate(() => {
      const K = window.__kontur,
        M = K.mep;
      M.mepmFromAuto();
      const e = M.mepmAsm(),
        Y = K.asm.asmSys('polokal');
      const pt = e.parts.find(x => /^Отвод DN50 45/.test(Y.kit.name(e, x)));
      const to = Y.family(pt).find(f => f.other && /Отвод DN40 45/.test(f.n));
      const keep = JSON.stringify([e.parts, e.links]),
        u0 = M.MEPUNDO();
      M.mepmPartSwap(pt.id, { kind: to.kind, prm: to.prm });
      return { same: JSON.stringify([M.mepmAsm().parts, M.mepmAsm().links]) === keep, steps: M.MEPUNDO() - u0 };
    });
    ok(
      r2a.same && r2a.steps === 0,
      'inside the chain the narrowing is refused, nothing changes: ' + JSON.stringify(r2a)
    );
    // 2b. the last elbow of a line (its socket free): the reducer DN50×DN40 of the series comes by itself between the elbow and the pipe
    const pick = await pg.evaluate(() => {
      const K = window.__kontur,
        M = K.mep,
        A = K.asm;
      M.mepmExit();
      K.S.ents.length = 0;
      K.S.x.rl = [];
      if (K.S.x.asmVar) delete K.S.x.asmVar;
      const Y = A.asmSys('polokal');
      M.MEPM.sysId = 'polokal';
      const e = A.asmAdd('polokal', { name: 'Замена с переходом', p: K.P(0, 0), z: 0 });
      const el50 = Y.palette().find(f => /^Отвод DN50 45/.test(f.n));
      let id = null;
      A.asmDo(e, a => {
        A.asmLine(Y, a, [-1200, 0, 330], [0, 0, 300], 50);
        const q = A.asmPortsW(a).find(x => x.free && x.port.conn === 'sock');
        const r = M.mepmInsert(Y, a, { kind: el50.kind, prm: el50.prm }, { part: q.part, port: q.id }, 0, 0);
        id = r.part && r.part.id;
      });
      K.changed();
      M.mepmEnter({ asm: e.id });
      const pt = M.mepmAsm().parts.find(x => x.id === id);
      const to = Y.family(pt).find(f => f.other && /Отвод DN40 45/.test(f.n));
      return id && to ? { id, to: { kind: to.kind, prm: to.prm }, w: M.mepmW().pt(pt.p) } : null;
    });
    ok(pick, 'the line with the elbow DN50 at its end, the elbow DN40 in its family');
    await cam(pick.w[0], pick.w[1], pick.w[2], 800, Math.PI * 0.75, 0.45);
    await shot('03-swap-before');
    const r2 = await pg.evaluate(p => {
      const K = window.__kontur,
        M = K.mep,
        Y = K.asm.asmSys('polokal');
      const u0 = M.MEPUNDO();
      M.mepmPartSwap(p.id, p.to);
      const e = M.mepmAsm();
      const names = e.parts.map(pt => Y.kit.name(e, pt));
      const ins = K.asm.asmPortsW(e).filter(q => q.free).length;
      return {
        steps: M.MEPUNDO() - u0,
        names,
        el: Y.kit.name(
          e,
          e.parts.find(pt => pt.id === p.id)
        ),
        links: e.links.length,
        free: ins
      };
    }, pick);
    ok(r2.steps === 1 && /DN40/.test(r2.el), 'the elbow is replaced by one undo step: ' + JSON.stringify(r2));
    ok(
      r2.names.some(n => /Переход/i.test(n)),
      'a reducer of the series: ' + JSON.stringify(r2)
    );
    await shot('04-swap-after-reducer');
    await pg.evaluate(() => window.__kontur.mep.mepmExit());

    // --- 3. an assembly through the slab: two levels, a riser by a line through the slab, the link of the levels
    const r3 = await pg.evaluate(() => {
      const K = window.__kontur,
        M = K.mep,
        A = K.asm;
      K.S.ents.length = 0;
      K.S.ceil = 2700;
      K.S.x.lv = null;
      K.S.x.rl = [];
      if (K.S.x.asmVar) delete K.S.x.asmVar;
      const Y = A.asmSys('polokal');
      const sq = (x0, y0, x1, y1) => [K.P(x0, y0), K.P(x1, y0), K.P(x1, y1), K.P(x0, y1)];
      const lo = K.LV().cur;
      K.addEnt({
        type: 'slab',
        pts: sq(-2500, -1500, 3500, 3000),
        th: 200,
        z: K.lvCur().top,
        layer: K.ensureLayer('Перекрытия')
      });
      const wt = K.S.wtypes[0].id;
      K.addEnt({ type: 'wall', a: K.P(3000, -1500), b: K.P(3000, 3000), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      const up = K.addLevel({});
      K.addEnt({
        type: 'slab',
        pts: sq(-2500, -1500, 3500, 3000),
        th: 200,
        z: K.lvCur().top,
        layer: K.ensureLayer('Перекрытия')
      });
      K.switchLevel(lo, true);
      const H = up.z - K.LV().list.find(l => l.id === lo).z;
      const e1 = A.asmAdd('polokal', { name: 'К1 этаж 1', p: K.P(1000, 1000), z: 0 });
      M.MEPM.sysId = 'polokal';
      A.asmDo(e1, a => {
        A.asmLine(Y, a, [2500, 0, 300], [0, 0, 300], 110);
        A.asmLine(Y, a, [-500, 0, 300], [-500, 0, H + 400], 110);
      });
      K.changed();
      const freeUp = A.asmPortsW(e1)
        .filter(q => q.free && q.d[2] > 0.999)
        .sort((x, y) => y.tip[2] - x.tip[2])[0];
      K.switchLevel(up.id, true);
      const e2 = A.asmAdd('polokal', { name: 'К1 этаж 2', p: K.P(500, 1000), z: 0 });
      let made = [];
      A.asmDo(e2, a => {
        const z0 = freeUp.p[2] - H;
        A.asmLine(Y, a, [0, 0, z0], [0, 0, z0 + 1200], 110, freeUp.port.conn === 'sock' ? {} : { rev: true });
        made = M.mepmLevelLinks(a);
      });
      K.changed();
      K.switchLevel(lo, true);
      K.changed();
      return { H, links: made.length, rl: K.S.x.rl.filter(l => l.sys === 'asm').length, up: up.id, lo };
    });
    ok(r3.links === 1 && r3.rl === 1, 'the two risers are linked through the slab: ' + JSON.stringify(r3));
    await idle();
    await cam(800, 1000, 1600, 6500, Math.PI * 0.85, 0.35);
    await shot('05-slab-riser-lower');
    await pg.evaluate(up => {
      const K = window.__kontur;
      K.switchLevel(up, true);
      K.changed();
    }, r3.up);
    await idle();
    await cam(500, 1000, r3.H + 300, 2600, Math.PI * 0.85, 0.7);
    await shot('06-slab-upper-level');
    await cam(500, 1000, r3.H, 520, Math.PI * 0.85, 1.0);
    await shot('07-slab-hole-close');
    ok(!errs.length, 'no errors on the page: ' + errs.join(' / '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
    process.exit(1);
  }
})();
