// The first assembly that is not a collector, in a real browser (playwright): a node of the sewer POLO-KAL NG — pipe — tee — elbow — pipe — assembled by the
// operations of the core (blocks/assembly) and put into the project as one element «asm». The models of the library stand in the 3D where the plan shows
// the parts; a click on any part (plan and 3D) picks the whole assembly; a move moves it as one object; the specification is by the articles; no
// intersections. Pictures tests/out/mep2-asm-*.png (plan, 3D, the assembly selected as one object, a close 3D of the route for R14).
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
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    for (const id of ['poloplast-02215', 'poloplast-02122', 'poloplast-02024'])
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
    const port = srv.address().port;
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    const pg = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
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
    await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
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
    const shot3 = async name => {
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await idle();
      await pg.waitForTimeout(900);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'mep2-asm-' + name + '.png'), timeout: 180000 });
    };
    const plan = async (name, x, y, k) => {
      await pg.evaluate(
        ({ x, y, k }) => {
          const K = window.__kontur;
          K.setView('2d');
          K.wsView.all = true;
          K.view.k = k;
          K.view.a = 0;
          K.view.x = x;
          K.view.y = y;
          K.changed();
        },
        { x, y, k }
      );
      await pg.waitForTimeout(700);
      await pg.screenshot({ path: path.join(OUT, 'mep2-asm-' + name + '.png') });
    };
    // --- the scene: a room, and the node assembled by the operations of the core
    const info = await pg.evaluate(async () => {
      const K = window.__kontur,
        A = K.asm;
      K.sample('villa');
      K.S.ents.length = 0;
      const wt = K.S.wtypes[0].id;
      const W = (ax, ay, bx, by) => K.addEnt({ type: 'wall', a: K.P(ax, ay), b: K.P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      W(0, 0, 4000, 0);
      W(4000, 0, 4000, 3000);
      W(4000, 3000, 0, 3000);
      W(0, 3000, 0, 0);
      const Y = A.asmSys('polokal'),
        kit = Y.kit;
      const rec = (fit, test) => A.pkFind(fit, test).id;
      const T45 = rec('tee', mt => mt.dn.a === 50 && mt.dn.b === 50 && mt.ang === 45),
        E45 = rec('elbow', mt => mt.dn.a === 50 && mt.ang === 45);
      const e = A.asmAdd('polokal', {
        name: 'К1 · первая сборка',
        p: K.P(700, 700),
        z: 300,
        fill(a) {
          const r1 = A.asmLine(Y, a, [0, 0, 0], [1504.5, 0, 0], 50);
          const t = A.asmChain(Y, a, 'lib', { part: r1.ids[0], port: 'b' }, 0, { rec: T45 });
          A.asmAim(kit, a, t.part.id, 'a', 'b', [0, 1, 0]);
          const el = A.asmChain(Y, a, 'lib', { part: t.part.id, port: 'b' }, 0, { rec: E45 });
          A.asmAim(kit, a, el.part.id, 'a', 'b', [1, 0, 0]);
          A.asmLine(Y, a, null, null, 50, { from: { part: el.part.id, port: 'b' }, len: 754.5 });
        }
      });
      K.changed();
      // the files of the models the node draws
      const ids = [T45, E45, e.parts[0].prm.sock];
      await Promise.all(ids.map(id => K.libModelWhen(id)));
      K.changed();
      const rows = [];
      K.XT.asm.spec(e, (s_, k, init, f) => {
        const r = { q: 0, ids: [] };
        f(r);
        rows.push(s_ + ' | ' + init.name + ' | ' + r.q + ' ' + init.u);
      });
      return {
        id: e.id,
        ready: ids.map(id => K.libModelReady(id)),
        kinds: e.parts.map(p => p.k).join(),
        links: e.links.length,
        rows,
        // the remarks about the slope of the level pipes (the checks of the series, mep3) are counted in test 1540
        checks: A.asmChecks(e).filter(c => !/уклон/.test(c.msg)).map(c => c.sev + ': ' + c.msg),
        clash: A.asmClash(e).length,
        bodies: K.XT.asm.bodies(e).length,
        sum: A.asmSummary(e),
        tip: A.asmPortsW(e).find(q => q.part === e.parts[3].id && q.id === 'b').tip
      };
    });
    ok(info.ready.every(Boolean), 'the model files are loaded: ' + info.ready);
    ok(info.kinds === 'run,lib,lib,run' && info.links === 3, 'pipe — tee — elbow — pipe, three links');
    ok(info.rows.length === 4 && info.rows.every(r => /^Канализация \| .* \| 1 шт$/.test(r)), 'a specification row for every part: ' + info.rows.join(' ; '));
    for (const art of ['02024', '02215', '02122', '02029']) ok(info.rows.some(r => r.includes('Poloplast POLO-KAL NG ' + art)), 'the article ' + art + ' is in the specification');
    ok(info.clash === 0 && info.checks.every(c => /^warn: .*открыт/.test(c)) && info.checks.length === 3, 'no intersections, only the three open ports: ' + info.checks.join(' ; '));
    ok(info.bodies >= 8 && info.sum.parts === 4 && info.sum.free === 3, 'the bodies and the summary');
    // --- the plan: drawn by the axes of the parts; a click on a pipe picks the whole assembly
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.selSet([]);
      K.changed();
    });
    await plan('plan', 2000, 1500, 0.22);
    const cp = await pg.evaluate(() => {
      const K = window.__kontur;
      const s = K.w2s(K.P(700 + 600, 700));
      const r = document.querySelector('canvas').getBoundingClientRect();
      return { x: r.left + s.x, y: r.top + s.y };
    });
    await pg.mouse.click(cp.x, cp.y);
    await pg.waitForTimeout(400);
    const sel2 = await pg.evaluate(() => [...window.__kontur.S.sel]);
    ok(sel2.length === 1 && sel2[0] === info.id, 'a click on the first pipe in the plan picks the assembly: ' + JSON.stringify(sel2));
    await pg.screenshot({ path: path.join(OUT, 'mep2-asm-plan-selected.png') });
    // --- the 3D: the object of the assembly is one object of the scene and stands where the plan shows it
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.selSet([]);
      K.setView('3d');
      K.changed();
    });
    await idle();
    await pg.waitForTimeout(1200);
    const box = await pg.evaluate(id => {
      const K = window.__kontur;
      const o = K.V3.objs.get(id);
      if (!o) return null;
      // the box of the vertices in the world (the parts of an assembly are placed groups: the box of a geometry turned with its group would be larger)
      o.obj.updateMatrixWorld(true);
      const bb = new THREE.Box3(),
        v = new THREE.Vector3();
      o.obj.traverse(m => {
        const a = m.isMesh && m.geometry && m.geometry.attributes.position;
        if (a) for (let i = 0; i < a.count; i++) bb.expandByPoint(v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld));
      });
      let tris = 0;
      o.obj.traverse(m => {
        if (m.isMesh && m.geometry) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
      });
      return { mn: bb.min.toArray(), mx: bb.max.toArray(), tris };
    }, info.id);
    ok(box, 'the assembly is in the 3D scene as one object');
    ok(box.tris > 1500, 'the models of the library are drawn (not the stand-in): ' + Math.round(box.tris) + ' triangles');
    ok(Math.abs(box.mn[0] - 700) < 2 && Math.abs(box.mx[0] - info.tip[0]) < 2, '3D along x: from the origin to the mouth of the last socket: ' + [box.mn[0], box.mx[0], info.tip[0]].map(Math.round));
    ok(box.mn[1] > 700 - 40 && Math.abs(box.mx[1] - (info.tip[1] + 32)) < 6, '3D along y: the branch goes to the side: ' + [box.mn[1], box.mx[1], info.tip[1]].map(Math.round));
    ok(box.mn[2] > 300 - 40 && box.mx[2] < 300 + 40, '3D height: at z of the assembly: ' + [box.mn[2], box.mx[2]].map(Math.round));
    await cam(1900, 800, 300, 1900, Math.PI - 0.5, 0.6);
    await shot3('3d');
    await cam(2350, 800, 300, 800, Math.PI - 0.35, 0.6);
    await shot3('3d-close');
    // --- a click on a part in the 3D picks the whole assembly
    const sp = await pg.evaluate(id => {
      const K = window.__kontur;
      K.selSet([]);
      K.changed();
      const el = K.V3.ctl.domElement,
        r = el.getBoundingClientRect();
      // a point of the tee: the middle of its run
      const e = K.byId(id);
      const q = K.asm.asmPortsW(e).find(x => x.part === e.parts[1].id && x.id === 't');
      const v = new THREE.Vector3(q.tip[0] - 60, q.tip[1], q.tip[2] + 20).project(K.V3.cam);
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    }, info.id);
    await pg.mouse.click(sp.x, sp.y);
    await pg.waitForTimeout(500);
    const sel3 = await pg.evaluate(() => [...window.__kontur.S.sel]);
    ok(sel3.length === 1 && sel3[0] === info.id, 'a click on the tee in the 3D picks the assembly: ' + JSON.stringify(sel3));
    await shot3('3d-selected');
    const panel = await pg.evaluate(() => {
      window.__kontur.updateProps();
      return document.querySelector('#props').textContent;
    });
    ok(/Сборка: К1 · первая сборка/.test(panel) && /деталей 4: труб 2/.test(panel), 'the properties show the assembly and its composition: ' + panel.slice(0, 300));
    // --- one object: the common move moves it whole (and it is one undo step)
    const mv = await pg.evaluate(id => {
      const K = window.__kontur;
      const e = K.byId(id);
      const before = JSON.stringify(e.parts);
      const t0 = K.asm.asmPortsW(e).map(q => q.tip);
      K.fieldSet(e, 'z', 450);
      const t1 = K.asm.asmPortsW(e).map(q => q.tip);
      return { same: JSON.stringify(e.parts) === before, dz: t1.map((t, i) => t[2] - t0[i][2]), z: e.z };
    }, info.id);
    ok(mv.same && mv.z === 450 && mv.dz.every(d => Math.abs(d - 150) < 0.01), 'the height of the assembly is one field: all the parts rose by 150');
    ok(!errs.length, 'no page errors: ' + errs.join(' | '));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
    process.exit(1);
  }
})();
