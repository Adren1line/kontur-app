// TASK mw1 in a real browser (playwright): the water supply in the MEP mode, pictures scratchpad/mw1/*.png.
// 1. A kitchen (a water manifold on the wall, a sink): the auto route of the water (TECEflex) before, «Открыть автотрассу воды в MEP» — the assemblies
//    ХВС and ГВС by one undo step, the models of the TECE fittings in their places (the demo houses — the test 1641, without the 3D).
// 2. The choice of the system in the bar of the mode (the select «Система»): ХВС TECEflex.
// 3. The manual assembly «коллектор → тройник → водорозетка у раковины → кран» in the manual variant: the eurocone connector on the outlet of the
//    manifold, the pipe of the coil down, the elbows 767016, the tee 760016 in a cut, the wall elbow 768516 docked with the port of the sink, the angle
//    valve Schell in it, the last pipe linked with the wall elbow; a holder on the floor run. No open joint inside the chain, no intersection.
// @timeout 1500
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
    const OUT = path.join(ROOT, 'scratchpad', 'mw1');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    for (const id of ['tece-760016', 'tece-768516', 'tece-052170699'])
      ok(
        fs.existsSync(path.join(DIST, 'models', id + '.kmb')) || fs.readdirSync(path.join(DIST, 'models')).length > 50,
        'dist/models is not built (npm run build)'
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
    const pg = await (await b.newContext({ viewport: { width: 1100, height: 720 } })).newPage();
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
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    const idle = () =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 540000 }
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
      await pg.waitForTimeout(900);
      await pg.evaluate(() => {
        for (const el of document.querySelectorAll('div'))
          if (/^Щелчок по детали/.test(el.textContent || '') && el.children.length < 4) el.style.visibility = 'hidden';
      });
      // the panels of the mode are hidden for the pictures: the 3D of the route is the subject
      await pg.evaluate(() => {
        for (const id of ['mepmPal', 'mepmSide', 'mepmTools']) {
          const el = document.getElementById(id);
          if (el) el.style.visibility = 'hidden';
        }
      });
      await pg.screenshot({ path: path.join(OUT, name + '.png'), timeout: 240000 });
      await pg.evaluate(() => {
        for (const id of ['mepmPal', 'mepmSide', 'mepmTools']) {
          const el = document.getElementById(id);
          if (el) el.style.visibility = '';
        }
      });
    };

    // --- 1. a kitchen: a water manifold on the wall, a sink; the auto route of the water (a light scene: the demo houses are opened by the test 1641)
    await pg.evaluate(() => {
      const K = window.__kontur,
        S = K.S,
        P = K.P;
      window.__legacySample = false;
      S.ents.length = 0;
      if (S.x) delete S.x.asmVar;
      const wt = S.wtypes[0].id;
      const W = (ax, ay, bx, by) =>
        K.addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      W(0, 0, 3600, 0);
      W(3600, 0, 3600, 2400);
      W(3600, 2400, 0, 2400);
      W(0, 2400, 0, 0);
      K.addEnt({
        type: 'slab',
        pts: [P(-100, -100), P(3700, -100), P(3700, 2500), P(-100, 2500)],
        z: 0,
        th: 200,
        layer: 'Перекрытия'
      });
      const pl = K.placeOnWall(P(900, 0), 'wall');
      K.addEnt({
        type: 'fix',
        kind: 'manifold',
        p: pl.p,
        rot: pl.rot,
        host: pl.host,
        z: 0,
        cfg: K.mfDefault('water', 'plumber'),
        layer: K.ensureLayer('Сантехника')
      });
      K.addEnt({ type: 'fix', kind: 'sink', p: P(2600, 2300), rot: 0, cfg: K.FIXK.sink.cfg(), layer: 'Сантехника' });
      K.changed();
      window.__wg = K.waterGenerate();
      K.changed();
      K.setView('3d');
    });
    await idle();
    await pg.evaluate(() => {
      const M = window.__kontur.mep;
      M.mepmEnter({ sys: 'teceflex' });
      M.mepmShow('all');
    });
    await idle();
    await cam(1800, 1200, 200, 4200, -Math.PI * 0.25, 0.8);
    await shot('01-kitchen-water-auto');
    const r1 = await pg.evaluate(() => {
      const K = window.__kontur,
        M = K.mep,
        A = K.asm;
      const u0 = M.MEPUNDO();
      const st = M.mepmFromAuto();
      M.mepmShow('fix');
      const as = K.S.ents.filter(e => e.type === 'asm');
      return {
        st: st && { parts: st.parts, docks: st.docks, clamps: st.clamps },
        steps: M.MEPUNDO() - u0,
        sys: as.map(a => a.sys),
        lib: as.reduce((s, a) => s + a.parts.filter(p => p.k === 'lib').length, 0),
        inner: as.reduce((s, a) => s + A.asmClash(a).length, 0)
      };
    });
    ok(
      r1.st && r1.steps === 1 && r1.sys.length === 2,
      'the auto route of the water opened by one undo step: ' + JSON.stringify(r1)
    );
    ok(r1.lib >= 4 && r1.inner === 0, 'the fittings are parts, the parts do not intersect: ' + JSON.stringify(r1));
    await cam(1800, 1200, 200, 4200, -Math.PI * 0.25, 0.8);
    await shot('02-kitchen-water-opened');
    await cam(900, 300, 500, 1300, -Math.PI * 0.85, 0.35);
    await shot('03-kitchen-water-opened-manifold');

    // --- 2, 3. back to the auto route (undo), the manual variant; the choice of the system in the bar; the chain from the manifold to the sink
    await pg.evaluate(() => {
      const M = window.__kontur.mep;
      M.mepmCmd('undo');
      M.mepmVariant('man');
      M.mepmSystem('polokal');
    });
    await idle();
    await pg.selectOption('#mepmSysSel', 'teceflex');
    const r2 = await pg.evaluate(() => {
      const K = window.__kontur,
        M = K.mep,
        A = K.asm;
      const Y = A.asmSys('teceflex'),
        kit = Y.kit;
      const out = { sys: M.MEPM.sysId, msgs: [] };
      const pal = Y.palette();
      const item = id => pal.find(i => i.prm.rec === id);
      const xps = M.mepmXPorts(null, Y).map(x => ({ ...x, ...(k => ({ conn: k.conn, dw: k.dir }))(Y.xport(x.raw)) }));
      const xm = xps.find(x => x.port === 'hvs3');
      const xs = xps.find(x => K.S.ents.find(e => e.id === x.ent && e.kind === 'sink'));
      out.have = !!(xm && xs);
      if (!out.have) return out;
      // the eurocone connector on the outlet of the manifold starts the assembly
      const r0 = M.mepmStartAt(Y, null, item('tece-763616'), xm, 0, 0, 'ХВС · кухня');
      const e = r0.e;
      M.MEPM.asm = e.id;
      const P = ref => kit.ports(A.asmPart(e, ref.part)).find(q => q.id === ref.port);
      let next = r0.next;
      // the wall elbow at the sink: its thread on the port of the sink, its press end down (the turn that brings it down)
      let wl = null;
      for (const ang of [0, 90, 180, 270]) {
        const c2 = JSON.parse(JSON.stringify(e));
        const r = M.mepmStartAt(Y, c2, item('tece-768516'), xs, 0, ang);
        const qa = r.part && kit.ports(r.part).find(q => q.id === 'a');
        if (qa && qa.d[2] < -0.99) {
          wl = ang;
          break;
        }
      }
      out.wlAng = wl;
      let rw = null;
      A.asmDo(e, a => {
        rw = M.mepmStartAt(Y, a, item('tece-768516'), xs, 0, wl || 0);
      });
      // the angle valve into the wall elbow
      let rv = null;
      A.asmDo(e, a => {
        rv = M.mepmInsert(Y, a, item('tece-052170699'), { part: rw.part.id, port: 'b' }, 0, 0);
      });
      out.valve = !!(rv && rv.part);
      const T = kit.ports(A.asmPart(e, rw.part.id)).find(q => q.id === 'a').p;
      const off = 22.8; // the elbow 767016: from the end of the pipe in its port to the axis of its other port (the model)
      const leg = (dir, len) => {
        let r = null;
        A.asmDo(e, a => {
          r = A.asmLine(Y, a, null, null, 16, { from: next, len });
        });
        if (!r.ok) out.msgs.push(r.msgs.join(' '));
        const pid = r.ids[r.ids.length - 1];
        next = { part: pid, port: 'b' };
        return pid;
      };
      const elbow = dir => {
        let r = null;
        A.asmDo(e, a => {
          r = M.mepmInsert(Y, a, item('tece-767016'), next, 0, 0);
          if (r.part) {
            const pv = kit.ports(r.part).find(q => A.asmLinkOf(a, { part: r.part.id, port: q.id }));
            A.asmAim(kit, a, r.part.id, pv.id, r.next.port, dir);
          }
        });
        if (!r.part) out.msgs.push(r.msg);
        next = r.next;
        return r.part;
      };
      // down to the floor run (its axis 40 mm over the floor), along y to the line of the sink, along x under the wall elbow, up to it
      let q = P(next);
      leg([0, 0, -1], q.p[2] - (40 - (e.z || 0)) - off);
      const sy = Math.sign(T[1] - P(next).p[1]) || 1;
      elbow([0, sy, 0]);
      q = P(next);
      const runY = leg([0, sy, 0], Math.abs(T[1] - q.p[1]) - off);
      const sx = Math.sign(T[0] - P(next).p[0]) || 1;
      elbow([sx, 0, 0]);
      q = P(next);
      leg([sx, 0, 0], Math.abs(T[0] - q.p[0]) - off);
      elbow([0, 0, 1]);
      q = P(next);
      let rl = null;
      A.asmDo(e, a => {
        rl = A.asmLine(Y, a, null, null, 16, { from: next, len: T[2] - q.p[2], to: { part: rw.part.id, port: 'a' } });
      });
      out.last = rl.ok;
      out.lastMsgs = rl.msgs;
      out.linkedWall = !!A.asmLinkOf(e, { part: rw.part.id, port: 'a' });
      // the tee in the cut of the run along −y, its branch up (to a fixture of the next room, left open)
      let rt = null;
      A.asmDo(e, a => {
        const p = A.asmPart(a, runY);
        rt = A.asmBranch(Y, a, runY, p.prm.len / 2, { kind: 'lib', prm: { rec: 'tece-760016' } }, { side: [0, 0, 1] });
      });
      out.tee = rt.ok;
      // a holder on the floor run
      const host = e.parts.find(p => p.k === 'run' && Math.abs(p.r[2][1]) > 0.99 && p.prm.len > 200);
      const hc = Y.clampAt(e, host.id, 100, {});
      if (hc.part) A.asmDo(e, a => a.parts.push(hc.part));
      out.clamp = hc.part ? hc.part.prm.kind : hc.err;
      M.mepmRefresh();
      const ch = A.asmChecks(e);
      out.checks = ch.map(c => c.msg);
      out.free = A.asmPortsW(e)
        .filter(x => x.free)
        .map(x => x.part + ':' + x.id);
      out.parts = e.parts.length;
      out.box = (() => {
        const W = M.mepmW();
        const ps = e.parts.map(p => W.pt(p.p));
        const lo = [0, 1, 2].map(i => Math.min(...ps.map(p => p[i]))),
          hi = [0, 1, 2].map(i => Math.max(...ps.map(p => p[i])));
        return {
          c: lo.map((v, i) => (v + hi[i]) / 2),
          s: Math.max(hi[0] - lo[0], hi[1] - lo[1], 800),
          T: W.pt(T),
          tee: rt.tee ? W.pt(rt.tee.p) : null,
          hold: hc.part ? W.pt(hc.part.p) : null
        };
      })();
      return out;
    });
    ok(r2.sys === 'teceflex', 'the select of the bar switched the system: ' + r2.sys);
    ok(r2.have && r2.valve && r2.last && r2.linkedWall && r2.tee, 'the chain is assembled: ' + JSON.stringify(r2));
    ok(!r2.msgs.length, 'no refusal: ' + r2.msgs.join(' | '));
    ok(r2.clamp === 'slab', 'the holder of the floor run stands on the floor: ' + r2.clamp);
    // the only open port: the branch of the tee (left for the next fixture)
    ok(
      r2.free.length === 1,
      'one open port — the branch of the tee: ' + JSON.stringify(r2.free) + ' ' + r2.checks.join(' | ')
    );
    ok(
      !r2.checks.some(c => /Пересечение|нужен переход|не соединяются|не совпадают/.test(c)),
      'no intersection, no bad joint: ' + r2.checks.join(' | ')
    );
    await cam(r2.box.c[0], r2.box.c[1], 300, r2.box.s * 1.5, -Math.PI * 0.25, 0.6);
    await shot('04-manual-chain');
    // the close pictures: only the system (the cabinet of the sink stands in front of the wall elbow)
    await pg.evaluate(() => window.__kontur.mep.mepmShow('sys'));
    await cam(r2.box.T[0], r2.box.T[1], r2.box.T[2] - 60, 600, 0, 0.35);
    await shot('05-manual-sink-valve');
    await cam(r2.box.tee[0], r2.box.tee[1], r2.box.tee[2], 700, -Math.PI * 0.2, 0.6);
    await shot('06-manual-tee');
    await cam(r2.box.hold[0], r2.box.hold[1], r2.box.hold[2], 350, -Math.PI * 0.3, 0.45);
    await shot('07-manual-holder');
    ok(!errs.length, 'no page errors: ' + errs.join(' | '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
    process.exit(1);
  }
})();
