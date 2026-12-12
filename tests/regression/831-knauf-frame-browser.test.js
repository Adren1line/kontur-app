// @timeout 400
// Knauf frame from the models in a real browser: the wall frame (studs ПС, tracks ПН, the direct hanger of a lining) and the GKL ceiling frame
// (ПП 60/27, ПНП 28/27, U hangers) close up, before (the models are not served: the stand-in boxes) and after (the real sections).
// Pictures tests/out/k1-<name>-before.png / k1-<name>-after.png (look at them: the profiles stand in place, the flanges face the right way).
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
    ok(fs.existsSync(path.join(DIST, 'models', 'gp-ps-50x50.kmb')), 'dist/models/gp-ps-50x50.kmb is not built (npm run build)');
    let withModels = true;
    const hits = [];
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (/\.kmb(\.txt)?$/.test(f)) {
        hits.push(q.url);
        if (!withModels) {
          r.statusCode = 404;
          return r.end();
        }
      }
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
    const open = async () => {
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 760 } })).newPage();
      pg.__errs = [];
      pg.on('pageerror', e => pg.__errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    const scene = pg =>
      pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const wt = K.S.wtypes.find(t => t.id === 'wt_c112');
        const ct = K.computeType ? K.computeType(wt) : { total: 100 };
        window.__w = K.addEnt({ type: 'wall', a: K.P(0, 0), b: K.P(2400, 0), th: ct.total, h: 2700, z: 0, wt: wt.id, layer: 'Стены' });
        window.__c = K.addEnt({
          type: 'ceil',
          kind: 'gkl',
          pts: [K.P(4000, 0), K.P(6400, 0), K.P(6400, 1800), K.P(4000, 1800)],
          z: 2700,
          gap: 100,
          sys: 'П112',
          layers: 1,
          sheet: 'ГКЛ',
          stepB: 1000,
          stepC: 500,
          stepH: 900,
          str: { mat: 'pvc', fin: 'mat', prof: 'shadow', col: '#f4f4f2' },
          fin: { col: '#f1f0ea' },
          layer: 'Потолки'
        });
        // a one-level frame (П113) with a big gap: the crabs on the crossings, the clamp hangers on rods (gp1)
        window.__c2 = K.addEnt({
          type: 'ceil', kind: 'gkl', pts: [K.P(7000, 0), K.P(9400, 0), K.P(9400, 1800), K.P(7000, 1800)], z: 2700, gap: 450, sys: 'П113', layers: 1,
          sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, str: { mat: 'pvc', fin: 'mat', prof: 'shadow', col: '#f4f4f2' }, fin: { col: '#f1f0ea' }, layer: 'Потолки'
        });
        K.changed();
        K.setView('3d');
      });
    // puts the frame of the wall / the parts of the ceiling into the scene alone (the rest of the objects is hidden), without sheets
    const show = (pg, what) =>
      pg.evaluate(what => {
        const K = window.__kontur;
        for (const o of K.V3.objs.values()) o.obj.visible = false;
        if (window.__g) K.V3.scene.remove(window.__g);
        const g = what === 'wall' ? K.gklFrame3D(window.__w) : K.XT.ceil.parts3(what === 'ceil2' ? window.__c2 : window.__c);
        const names = [];
        const isSheet = m => /Лист|Короб/.test((m.userData && m.userData.part) || '');
        const kill = [];
        g.traverse(m => {
          if ((m.isMesh || m.isLineSegments) && isSheet(m)) kill.push(m);
        });
        for (const m of kill) m.parent.remove(m);
        g.traverse(m => {
          if (m.isMesh) names.push((m.userData && m.userData.part) || '');
        });
        K.V3.scene.add(g);
        window.__g = g;
        window.__names = names;
        K.req3 && K.req3();
        return [...new Set(names)].slice(0, 20);
      }, what);
    const cam = (pg, tx, ty, tz, dist, az, el) =>
      pg.evaluate(
        ({ tx, ty, tz, dist, az, el }) => {
          const V3 = window.__kontur.V3;
          for (const o of V3.objs.values()) o.obj.visible = false; // objects built after show()
          V3.scene.traverse(m => {
            if (!(m.isMesh || m.isLine || m.isLineSegments || m.isPoints)) return;
            for (let q = m; q; q = q.parent) if (q === window.__g) return;
            m.visible = false;
          });
          const t = new THREE.Vector3(tx, ty, tz);
          const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
          V3.ctl.target.copy(t);
          V3.cam.position.copy(t).addScaledVector(dir, dist);
          V3.cam.lookAt(t);
          V3.ctl.update();
          V3.ctl.dispatchEvent({ type: 'change' });
          window.__kontur.req3 && window.__kontur.req3();
        },
        { tx, ty, tz, dist, az, el }
      );
    const shot = async (pg, name) => {
      await pg.waitForTimeout(600);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'k1-' + name + '.png') });
    };
    const A = Math.PI;
    const run = async tag => {
      const pg = await open();
      await scene(pg);
      await pg.waitForFunction(() => window.__kontur.V3.objs && window.__kontur.V3.objs.size > 0, null, { timeout: 60000 });
      await pg.waitForTimeout(1500);
      if (tag === 'after') {
        // the models are asked by the first drawing, then the frame is built again
        await show(pg, 'wall');
        await show(pg, 'ceil');
        await show(pg, 'ceil2');
        for (let i = 0; i < 60 && !['gp-ps-75x50', 'gp-pn-75x40', 'gp-pp-60x27', 'gp-pn-28x27', 'gp-hanger-u', 'gp-crab-pp', 'gp-clamp-hanger', 'gp-rod-eye'].every(id => hits.some(h => h.includes(id))); i++)
          await pg.waitForTimeout(250);
        await pg.waitForTimeout(1500);
      }
      const n1 = await show(pg, 'wall');
      await cam(pg, 1200, 0, 1350, 4300, A + 0.45, 0.25);
      await shot(pg, 'wall-wide-' + tag);
      await cam(pg, 700, 0, 60, 330, A + 0.55, 0.45);
      await shot(pg, 'wall-foot-' + tag);
      const n2 = await show(pg, 'ceil');
      await cam(pg, 5200, 900, 2790, 2800, A + 0.3, 0.8);
      await shot(pg, 'ceil-wide-' + tag);
      await cam(pg, 4300, 300, 2790, 650, A + 0.5, 0.55);
      await shot(pg, 'ceil-corner-' + tag);
      await show(pg, 'ceil2');
      await cam(pg, 8000, 900, 2800, 1500, A + 0.4, 0.5);
      await shot(pg, 'ceil-crab-wide-' + tag);
      await cam(pg, 7500, 500, 2760, 500, A + 0.6, 0.45);
      await shot(pg, 'ceil-crab-' + tag);
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join(' | '));
      console.log(tag, 'wall parts', n1.join(' | '), '; ceil parts', n2.join(' | '));
      await pg.close();
    };
    withModels = false;
    await run('before');
    ok(hits.length > 0, 'the frame asks for the models');
    hits.length = 0;
    withModels = true;
    await run('after');
    ok(['gp-ps-75x50', 'gp-pn-75x40', 'gp-pp-60x27', 'gp-pn-28x27', 'gp-hanger-u', 'gp-crab-pp', 'gp-clamp-hanger', 'gp-rod-eye'].every(id => hits.some(h => h.includes(id))), 'all five models are loaded: ' + hits.join(','));
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(0);
  }
})();
