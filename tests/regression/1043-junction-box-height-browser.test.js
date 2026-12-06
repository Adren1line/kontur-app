// fa1 in a real browser (playwright): «Отметка потолка» of the junction box in the ceiling (room 3650, a ceiling slab over it, underside 3400) and of the lights.
// Pictures from the owner's angle and from the side: the box on the slab by default, at the typed 2600, a height above the slab held under it.
// Pictures tests/out/fa1-*.png; no page errors. KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: the same scene from an old build (fa1-before-*.png).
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
    const BEFORE = !!process.env.KONTUR_BEFORE;
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    const PRE = BEFORE ? 'fa1-before-' : 'fa1-';
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    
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
    try {
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 760 } })).newPage();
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
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { x, y, z, dist, az, el }
        );
      const shot = async name => {
        await pg.waitForTimeout(900);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      await pg.evaluate(() => {
        window.__kontur.sample('flat');
        window.__kontur.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(2000);
      // the room: ceiling 3650, a ceiling slab over it (underside 3400); a panel, a socket, a junction box in the ceiling with two cables, two spots
      await pg.evaluate(() => {
        const K = window.__kontur,
          P = K.P;
        K.S.ents.length = 0;
        K.S.ceil = 3650;
        for (const [a, b] of [
          [P(0, 0), P(6000, 0)],
          [P(6000, 0), P(6000, 4000)],
          [P(6000, 4000), P(0, 4000)],
          [P(0, 4000), P(0, 0)]
        ])
          K.addEnt({ type: 'wall', a, b, th: 200, h: 3650, z: 0, wt: K.S.curWt, layer: 'Стены' });
        const room = [P(0, 0), P(6000, 0), P(6000, 4000), P(0, 4000)];
        K.addEnt({ type: 'slab', pts: room.map(p => P(p.x, p.y)), th: 200, z: 3600, role: 'ceil', name: 'Плита потолка', layer: 'Перекрытия' });
        const pn = K.addEnt({ type: 'dev', kind: 'panel', p: P(500, 100), rot: 0, z: 1500, group: null, layer: 'Электрика' });
        const so = K.addEnt({ type: 'dev', kind: 'sock1', p: P(4500, 100), rot: 0, z: 300, group: 3, layer: 'Электрика' });
        const jb = K.addEnt({ type: 'dev', kind: 'jboxc', p: P(3000, 2000), rot: 0, z: 3650, group: 3, layer: 'Электрика' });
        const cab = 'ВВГнг(А)-LS 3×2,5';
        K.addEnt({ type: 'wire', pts: [pn.p, P(500, 2000), jb.p], manual: 1, group: 3, cable: cab, method: 'ceil', z: K.methodZ('ceil'), from: pn.id, to: jb.id, layer: 'Электрика' });
        K.addEnt({ type: 'wire', pts: [so.p, P(4500, 2000), jb.p], manual: 1, group: 3, cable: cab, method: 'ceil', z: K.methodZ('ceil'), from: so.id, to: jb.id, layer: 'Электрика' });
        K.addEnt({ type: 'dev', kind: 'lspot', p: P(1500, 3200), rot: 0, z: 3650, group: 1, layer: 'Электрика' });
        K.addEnt({ type: 'dev', kind: 'lspot', p: P(4500, 3200), rot: 0, z: 3650, group: 1, layer: 'Электрика' });
        K.changed();
      });
      await idle();
      await pg.waitForTimeout(3000);
      const ids = await pg.evaluate(() => {
        const S = window.__kontur.S;
        return { jb: S.ents.find(e => e.kind === 'jboxc').id, sp: S.ents.filter(e => e.kind === 'lspot').map(e => e.id) };
      });
      const state = () =>
        pg.evaluate(ids => {
          const K = window.__kontur,
            jb = K.S.ents.find(e => e.id === ids.jb);
          const ext = id => {
            const o = K.V3.objs.get(id);
            if (!o) return null;
            (o.obj || o).updateMatrixWorld(true);
            const b = new THREE.Box3().setFromObject(o.obj || o);
            return [Math.round(b.min.z), Math.round(b.max.z)];
          };
          return { jbz: jb.z, jb: ext(ids.jb), spots: ids.sp.map(ext) };
        }, ids);
      // the walls and the ceiling are hidden (the layers) to see the box; the slab only for the side views
      const layers = async slab => {
        await pg.evaluate(slab => {
          for (const l of window.__kontur.S.layers) l.on = !(l.name === 'Стены' || l.name === 'Потолки' || (l.name === 'Перекрытия' && !slab));
          window.__kontur.changed();
        }, slab);
        await idle();
        await pg.waitForTimeout(2500);
      };
      /** Types a height the way the panel does (the type's own rule when it has one, else the plain field). */
      const setZ = async (id, v) => {
        await pg.evaluate(
          ({ id, v }) => {
            const K = window.__kontur;
            const e = K.S.ents.find(x => x.id === id);
            const X = K.XT[e.type];
            if (!(X && X.set && X.set(e, 'z', v))) e.z = +v;
            K.changed();
          },
          { id, v }
        );
        await idle();
        await pg.waitForTimeout(2500);
      };
      await layers(false);
      await cam(3000, 2000, 2700, 7500, 0.6, 0.55);
      const s0 = await state();
      await shot('1-default-top');
      await setZ(ids.jb, '2600');
      const s1 = await state();
      await shot('2-box-2600-top');
      await layers(true);
      await cam(3000, 2000, 2800, 7500, 0.0, 0.08);
      await shot('3-box-2600-side');
      for (const id of ids.sp) await setZ(id, '3900');
      const s2 = await state();
      await shot('4-spots-3900-side');
      await setZ(ids.jb, '3300');
      const s3 = await state();
      await shot('5-box-3300-side');
      console.log('STATE', JSON.stringify({ s0, s1, s2, s3 }));
      if (!BEFORE) {
        ok(s0.jb[1] <= 3400, 'by default the box is under the slab: ' + s0.jb);
        ok(s1.jbz === 2600 && s1.jb[1] <= 2600, 'the typed 2600 puts the box there: ' + JSON.stringify(s1));
        ok(s2.spots.every(z => z[1] <= 3400 + 80), 'the spots typed above the slab are held under it: ' + JSON.stringify(s2.spots));
        ok(s3.jbz <= 3400 && s3.jb[1] <= 3400, 'the box typed above the slab is held under it: ' + JSON.stringify(s3));
      }
      ok(!errs.length, 'page errors: ' + errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
