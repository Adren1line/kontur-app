// TECE collector models in a real browser (playwright): dist/kontur.html over http, a ufh collector node with the cabinet (77352001), the angle connection
// group on both inlets (77381002), a loop splitter on one outlet (77220035) and the euro-cone ends (713516 Ø16 PE-Xc, 713020 Ø20 PE-Xc) — the models are requested
// once each and appear in the scene (the procedural box of the cabinet and the procedural stub of the outlets disappear), at every distance; as a file (offline)
// the procedural graphics stays with one console message per model. Pictures tests/out/e4-*.png: the cabinet from the front, the group, the splitter, far.
(async () => {
  try {
    const fs = require('fs'),
      path = require('path'),
      http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const IDS = ['tece-77352001', 'tece-77381002', 'tece-77220035', 'tece-713516', 'tece-713020'];
    for (const id of IDS)
      ok(
        fs.existsSync(path.join(DIST, 'models', id + '.kmb')),
        'dist/models/' + id + '.kmb is not built (npm run build)'
      );
    const hits = [];
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (/\.kmb$/.test(f)) hits.push(path.basename(f));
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
    const open = async url => {
      const pg = await (await b.newContext({ viewport: { width: 1100, height: 800 } })).newPage();
      pg.__errs = [];
      pg.__warns = [];
      pg.on('pageerror', e => pg.__errs.push(e.message));
      pg.on('console', m => {
        if (/Model library/.test(m.text())) pg.__warns.push(m.text());
      });
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({
            body: fs.readFileSync(path.join(THREE_DIR, m[1])),
            contentType: 'application/javascript'
          });
        return r.abort();
      });
      await pg.goto(url);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    const scene = pg =>
      pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const cfg = K.mfDefault('ufh', 'plumber');
        cfg.cab = 'cab';
        cfg.lines[0].y = 85; // the bars one over the other: the node stands inside the cabinet (the depth of the model 125)
        cfg.lines[1].y = 40;
        for (const L of cfg.lines) {
          L.inlet[0] = { id: 'g' + L.sys, k: 'tgrp', v: '77381002' };
          L.outs.length = 4;
        }
        cfg.lines[0].outs[1].sp = true;
        cfg.lines[0].outs[2].d = 20;
        const e = K.addEnt({
          type: 'fix',
          kind: 'manifold',
          p: K.P(0, 0),
          rot: 0,
          host: null,
          z: 0,
          cfg,
          layer: 'Сантехника'
        });
        window.__e = e;
        K.changed();
        K.setView('3d');
      });
    const idle = pg =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 60000 }
      );
    const tagsOf = pg =>
      pg.evaluate(() => {
        const o = window.__kontur.V3.objs.get(window.__e.id);
        return o.obj.children.filter(m => m.userData && m.userData.part && !m.userData.edge).map(m => m.userData.part);
      });
    // target: a point of the node (x, z), az — azimuth: 0 looks from the room (−y) at the wall
    const cam = (pg, dist, az, el, tx = 0, tz = 800) =>
      pg.evaluate(
        ({ dist, az, el, tx, tz }) => {
          const K = window.__kontur,
            V3 = K.V3;
          const t = new THREE.Vector3(tx, -60, tz);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3 && K.req3();
        },
        { dist, az, el, tx, tz }
      );
    const shot = async (pg, name) => {
      await pg.waitForTimeout(700);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'e4-' + name + '.png') });
    };
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      await scene(pg);
      await idle(pg);
      await pg.waitForFunction(
        () => {
          const o = window.__kontur.V3.objs.get(window.__e.id);
          return o && o.obj.children.some(m => m.userData && m.userData.part === 'Шкаф коллекторный TECEfloor');
        },
        null,
        { timeout: 60000 }
      );
      await pg.waitForTimeout(1500);
      const tags = await tagsOf(pg);
      for (const t of [
        'Шкаф коллекторный TECEfloor',
        'Кран угловой, подача',
        'Кран угловой, обратка',
        'Разветвитель: корпус',
        'Концовка: накидная гайка'
      ])
        ok(
          tags.some(x => x.startsWith(t)),
          'the model part is in the scene: ' + t
        );
      ok(
        // the armature models of the chain (arm-* / neptun-* and the models of the owner's archive mf*-) are not TECE: they are counted apart
        hits.filter(h => !/^(arm|neptun|mf[a-z]+)-/.test(h)).length === IDS.length &&
          IDS.every(id => hits.includes(id + '.kmb')),
        'each model is requested once: ' + hits.join(',')
      );
      // the cabinet 500 × 618 × ~130 and the procedural translucent box is gone
      const dims = await pg.evaluate(() => {
        const o = window.__kontur.V3.objs.get(window.__e.id);
        const b = new THREE.Box3();
        o.obj.children
          .filter(m => m.userData && m.userData.part === 'Шкаф коллекторный TECEfloor' && !m.userData.edge)
          .forEach(m => b.expandByObject(m));
        return { min: b.min.toArray(), max: b.max.toArray() };
      });
      near(dims.max[0] - dims.min[0], 498, 1.5, 'cabinet width');
      near(dims.max[2] - dims.min[2], 620, 1.5, 'cabinet height');
      near(dims.max[1], 0, 0.5, 'the back of the cabinet is on the wall');
      near(dims.max[1] - dims.min[1], 126.2, 0.5, 'cabinet depth without the door');
      // the groups: the corner of the angle valve of each inlet (the nut axis under the arm)
      const gp = await pg.evaluate(() =>
        window.__kontur
          .mfLay(window.__e)
          .items.filter(i => i.k && i.k.k === 'tgrp')
          .map(i => ({ A: i.A, d: i.d, sys: i.sys }))
      );
      ok(gp.length === 2, 'two angle groups in the layout');
      await cam(pg, 330, 0.6, 0.3, gp[0].A[0], gp[0].A[2] + 40);
      await shot(pg, 'group');
      await cam(pg, 330, 0.6, 0.3, gp[1].A[0], gp[1].A[2] + 40);
      await shot(pg, 'group2');
      await cam(pg, 1900, 0.35, 0.18);
      await shot(pg, 'cabinet');
      await cam(pg, 900, 0.5, 0.35, -150, 800);
      await shot(pg, 'bars');
      await cam(pg, 420, 0.7, 0.4, -60, 700);
      await shot(pg, 'ends');
      await cam(pg, 15000, 0.4, 0.3);
      await pg.waitForTimeout(400);
      ok(
        (await tagsOf(pg)).some(x => x.startsWith('Шкаф коллекторный TECEfloor')),
        'far: the model is still shown'
      );
      await cam(pg, 6000, 0.4, 0.3);
      await shot(pg, 'far');
      ok(hits.filter(h => !/^(arm|neptun|mf[a-z]+)-/.test(h)).length === IDS.length, 'the cache: still one request per model');
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
      ok(!pg.__warns.length, 'no message when the models are loaded');
      await pg.context().close();
      const pf = await open('file://' + path.join(DIST, 'kontur.html'));
      await scene(pf);
      await idle(pf);
      await pf.waitForTimeout(1500);
      const tf = await tagsOf(pf);
      ok(
        !tf.some(x => x.startsWith('Шкаф коллекторный TECEfloor')) && tf.some(x => x.startsWith('Шкаф коллекторный')),
        'file://: the procedural cabinet box'
      );
      ok(pf.__warns.length >= 1, 'file://: a console message');
      ok(!pf.__errs.length, 'file://: no page errors: ' + pf.__errs.join('; '));
      await cam(pf, 1900, 0.35, 0.18);
      await shot(pf, 'procedural');
      await pf.context().close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
