// TASK mpf1 (the MEP mode hangs) in a real browser (playwright): the house of two levels, a node of the sewer POLO-KAL NG on the first one.
// The actions of the mode rebuild only what changed, and stay within generous times (the bench of the times: tools/mep-perf.js):
// 1. the entry and the cut of the view (house / level / room) build nothing: the levels are only shown or hidden (lvShow3D), no forced build;
// 2. a change of the length of a pipe rebuilds the assembly only — the walls of the level and the objects of the other level stay the same objects;
//    the parts of the assembly that did not change keep their geometries (meshGroup opts.key);
// 3. undo and redo do not rebuild the other level (its signature is the same: lvSig3);
// 4. a zoom to the node keeps the quality of the surfaces while the mode is on (uiHooks.tqHold): nothing is rebuilt;
// 5. the hover of a port answers within a frame or two.
// Picture: tests/out/mpf1/mep-mode-node.png. The limits are wide (a software renderer, a busy machine): the test guards the kind of the work, not ms.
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
    const OUT = path.join(ROOT, 'tests', 'out', 'mpf1');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    for (const id of ['poloplast-02144'])
      ok(fs.existsSync(path.join(DIST, 'models', id + '.kmb')), 'dist/models/' + id + '.kmb is not built (npm run build)');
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
    const pg = await (await b.newContext({ viewport: { width: 1100, height: 700 } })).newPage();
    const errs = [];
    // the model files the page asks for (a level built before a file came is built again with it: the test waits for the files first)
    const kmb = [];
    pg.on('requestfinished', q => /\.(kmb|pak\.txt)(\?|$)/.test(q.url()) && kmb.push([Date.now(), q.url().split('/').pop()]));
    const filesQuiet = async () => {
      for (let i = 0; i < 60 && kmb.length && Date.now() - kmb[kmb.length - 1][0] < 2500; i++) await pg.waitForTimeout(500);
    };
    pg.on('pageerror', e => errs.push(e.message));
    // a 3D build that fails (an element skipped) or an error of the console is a fault of the incremental build
    pg.on('console', m => /^3D: element|lv build|mep (operation|checks)/.test(m.text()) && errs.push(m.text()));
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
        { timeout: 400000 }
      );
    // the objects of the scene by id (marked, to see later which of them were built again)
    const mark = () =>
      pg.evaluate(() => {
        const K = window.__kontur;
        let n = 0;
        for (const o of K.V3.objs.values()) o.obj.userData.mpf1 = ++n;
        return n;
      });
    // which marked objects are not the same any more: { other (of the other level), wall (walls of the level), asm, all }
    const rebuilt = () =>
      pg.evaluate(() => {
        const K = window.__kontur,
          L = K.S.x.lv;
        const out = { other: 0, wall: 0, asm: 0, all: 0 };
        const oth = new Set();
        for (const l of L.list) if (l.id !== L.cur) for (const e of L.ents[l.id]) oth.add(e.id);
        for (const [id, o] of K.V3.objs) {
          if (o.obj.userData.mpf1) continue;
          out.all++;
          const e = K.byId(id);
          if (oth.has(id)) out.other++;
          else if (e && e.type === 'wall') out.wall++;
          else if (e && e.type === 'asm') out.asm++;
        }
        return out;
      });
    const timed = async (fn, a) => {
      const t = await pg.evaluate(
        ([src, a]) => {
          const t0 = performance.now();
          new Function('a', 'return (' + src + ')(a)')(a);
          return { t0, sync: performance.now() - t0 };
        },
        [fn.toString(), a]
      );
      // the build starts by a timer after the change (sync3DSoon); a frame of the software renderer may hold the timer back for seconds, so the
      // pass is started here (it builds the same: the elements whose key changed) and its end is waited for
      await pg.waitForTimeout(300);
      await pg.evaluate(() => window.__kontur.perf.sync3D());
      await idle();
      const t1 = await pg.evaluate(() => performance.now());
      return { sync: Math.round(t.sync), total: Math.round(t1 - t.t0) };
    };

    // --- the scene: the house, a node of the sewer DN110 (a pipe, an elbow, a pipe) in its first level
    const info = await pg.evaluate(async () => {
      const K = window.__kontur,
        A = K.asm,
        M = K.mep;
      window.__legacySample = false;
      K.sample('house');
      const Y = A.asmSys('polokal');
      M.MEPM.sysId = 'polokal';
      const el = Y.palette().find(f => /^Отвод DN110 45/.test(f.n));
      const e = A.asmAdd('polokal', { name: 'Узел mpf1', p: K.P(2000, 3000), z: 300 });
      A.asmDo(e, a => {
        A.asmLine(Y, a, [0, 0, 0], [1500, 0, -30], 110);
        const q = A.asmPortsW(a).find(x => x.free && x.port.conn === 'sock');
        M.mepmInsert(Y, a, { kind: el.kind, prm: el.prm }, { part: q.part, port: q.id }, 0, 0);
      });
      for (const pt of e.parts) if (pt.prm && pt.prm.rec) await K.libModelWhen(pt.prm.rec);
      K.changed();
      K.setView('3d');
      return { id: e.id, lv: K.S.x.lv.list.length, parts: e.parts.length };
    });
    ok(info.lv === 2 && info.parts >= 2, 'the house of two levels, the node: ' + JSON.stringify(info));
    await idle();
    await pg.waitForTimeout(1500);
    // the camera: far from the node (the band of the surface quality of the start), then the mode
    await pg.evaluate(id => {
      const K = window.__kontur,
        V3 = K.V3;
      const e = K.byId(id);
      const t = new THREE.Vector3(e.p.x + 700, e.p.y, 300);
      V3.ctl.target.copy(t);
      V3.cam.position.copy(t).add(new THREE.Vector3(-0.5, -1, 1).setLength(9000));
      V3.cam.lookAt(t);
      V3.ctl.update();
      V3.ctl.dispatchEvent({ type: 'change' });
      K.req3();
    }, info.id);
    await pg.waitForTimeout(800);
    await idle();
    // --- 1. the entry: nothing of the levels is built again
    await filesQuiet();
    await mark();
    const tEnter = await timed(id => window.__kontur.mep.mepmEnter({ asm: id }), info.id);
    let r = await rebuilt();
    ok(r.other === 0 && r.wall === 0, 'the entry builds no level again: ' + JSON.stringify(r));
    ok(tEnter.sync < 4000, 'the entry: ' + JSON.stringify(tEnter));
    // the cut of the view: house → level → room, only shown or hidden
    await mark();
    for (const v of ['house', 'level', 'room']) await timed(v => window.__kontur.mep.mepmScope(v), v);
    r = await rebuilt();
    ok(r.all === 0, 'the cut of the view rebuilds nothing: ' + JSON.stringify(r));
    const vis = await pg.evaluate(() => {
      const K = window.__kontur,
        L = K.S.x.lv;
      const other = L.list.find(l => l.id !== L.cur);
      return L.ents[other.id].filter(e => K.V3.objs.has(e.id)).some(e => K.V3.objs.get(e.id).obj.visible);
    });
    ok(!vis, 'the cut «room» (as «level») hides the other level');
    await timed(() => window.__kontur.mep.mepmScope('level'));
    // --- 2. the length of the pipe: only the assembly is built again
    const pipe = await pg.evaluate(() => {
      const e = window.__kontur.mep.mepmAsm();
      const p = e.parts.filter(x => x.k === 'run').sort((a, b) => b.prm.len - a.prm.len)[0];
      return { id: p.id, len: p.prm.len };
    });
    const geo0 = await pg.evaluate(id => {
      const K = window.__kontur;
      const s = new Set();
      K.V3.objs.get(id).obj.traverse(m => m.geometry && s.add(m.geometry.uuid));
      window.__geo0 = s;
      return s.size;
    }, info.id);
    await mark();
    const tLen = await timed(a => window.__kontur.mep.mepmPartLen(a.id, Math.round(a.len - 60)), pipe);
    r = await rebuilt();
    const dbg = await pg.evaluate(
      a => {
        const K = window.__kontur,
          e = K.mep.mepmAsm();
        const o = K.V3.objs.get(e.id);
        return { len: e.parts.find(p => p.id === a.id).prm.len, has: !!o, mark: o && o.obj.userData.mpf1, busy: K.perf.sync3DBusy() };
      },
      pipe
    );
    ok(r.other === 0 && r.wall === 0 && r.asm === 1, 'the length rebuilds the assembly only: ' + JSON.stringify([r, dbg, pipe, errs]));
    const kept = await pg.evaluate(id => {
      const K = window.__kontur;
      let same = 0,
        all = 0;
      K.V3.objs.get(id).obj.traverse(m => {
        if (!m.geometry) return;
        all++;
        if (window.__geo0.has(m.geometry.uuid)) same++;
      });
      return { same, all };
    }, info.id);
    ok(kept.same > 0 && kept.same < kept.all && geo0 > 0, 'the parts that did not change keep their geometries: ' + JSON.stringify(kept));
    ok(tLen.sync < 3000 && tLen.total < 120000, 'the length: ' + JSON.stringify(tLen));
    const len1 = await pg.evaluate(id => window.__kontur.mep.mepmAsm().parts.find(p => p.id === id).prm.len, pipe.id);
    ok(Math.abs(len1 - (pipe.len - 60)) < 1, 'the length is set: ' + len1);
    // --- 3. undo / redo: the other level stays. The camera of the setup changed the surface quality before the mode (the other level was built at the
    // quality of the start): the first undo builds it again at the quality of now — once; the next undo and redo do not
    const nk = kmb.length;
    await filesQuiet();
    await timed(() => window.__kontur.mep.mepmCmd('undo'));
    await timed(() => window.__kontur.mep.mepmCmd('redo'));
    await mark();
    const tUndo = await timed(() => window.__kontur.mep.mepmCmd('undo'));
    r = await rebuilt();
    ok(r.other === 0 && r.wall === 0, 'undo does not rebuild the levels: ' + JSON.stringify([r, kmb.slice(nk - 3)]));
    await mark();
    const tRedo = await timed(() => window.__kontur.mep.mepmCmd('redo'));
    r = await rebuilt();
    ok(r.other === 0 && r.wall === 0, 'redo does not rebuild the levels: ' + JSON.stringify(r));
    ok(tUndo.total < 120000 && tRedo.total < 120000, 'undo / redo: ' + JSON.stringify([tUndo, tRedo]));
    // --- 4. the zoom to the node: the quality of the surfaces stays, nothing is built
    await mark();
    await pg.evaluate(() => {
      const K = window.__kontur,
        V3 = K.V3;
      V3.cam.position.copy(V3.ctl.target).add(V3.cam.position.clone().sub(V3.ctl.target).setLength(1500));
      V3.ctl.update();
      V3.ctl.dispatchEvent({ type: 'change' });
      K.req3();
    });
    await pg.waitForTimeout(1200);
    await idle();
    r = await rebuilt();
    ok(r.all === 0, 'the zoom in the mode rebuilds nothing: ' + JSON.stringify(r));
    // the picture: the node close, the parts in their places (each part is a placed group of the geometry of its kind)
    await pg.evaluate(() => {
      const K = window.__kontur,
        V3 = K.V3,
        M = K.mep;
      const W = M.mepmW(),
        e = M.mepmAsm();
      const pts = e.parts.map(p => W.pt(p.p));
      const c = [0, 1, 2].map(i => pts.reduce((a, p) => a + p[i], 0) / pts.length);
      const t = new THREE.Vector3(c[0] + 300, c[1], c[2]);
      V3.ctl.target.copy(t);
      V3.cam.position.copy(t).add(new THREE.Vector3(-0.35, -1, 0.55).setLength(2100));
      V3.cam.lookAt(t);
      V3.ctl.update();
      V3.ctl.dispatchEvent({ type: 'change' });
      K.req3();
    });
    await pg.waitForTimeout(1500);
    await idle();
    await pg.screenshot({ path: path.join(OUT, 'mep-mode-node.png'), clip: { x: 330, y: 230, width: 480, height: 380 } });
    // --- 5. the hover of a port: the next frame comes soon
    const hv = await pg.evaluate(async () => {
      const K = window.__kontur,
        M = K.mep;
      const c = K.V3.r.domElement,
        rc = c.getBoundingClientRect();
      const q = M.MEPM.ed.ports[0];
      const s = M.mepmProjW(M.mepmW().pt(q.p));
      const out = [];
      for (let i = 0; i < 12; i++) {
        const t = performance.now();
        c.dispatchEvent(
          new PointerEvent('pointermove', { clientX: rc.left + s.x + (i % 3), clientY: rc.top + s.y, bubbles: true, pointerType: 'mouse' })
        );
        await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
        out.push(performance.now() - t);
      }
      out.sort((a, b) => a - b);
      return Math.round(out[6]);
    });
    ok(hv < 1500, 'the hover answers by the next frame: ' + hv + ' ms (median)');
    console.log('times: ' + JSON.stringify({ enter: tEnter, length: tLen, undo: tUndo, redo: tRedo, hover: hv }));
    await pg.evaluate(() => window.__kontur.mep.mepmExit());
    ok(!errs.length, 'no errors of the page: ' + errs.join(' | '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
    process.exit(1);
  }
})();
