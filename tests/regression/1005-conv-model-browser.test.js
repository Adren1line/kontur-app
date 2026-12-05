// In-floor convector from the models Aquilo FMK in a real browser (playwright): three convectors of different length (1000 / 1500 / 2400 mm) in a floor
// next to the wall, the models are requested once, the old graphics is gone (the scene holds the parts of the model), the points T1 / T2 sit on the
// stubs and the pipes of the project run out through the openings of the end wall. Pictures in tests/out/conv-*.png: the plan view from above, the end
// with the stubs and the pipes in a section, the cross-section of the floor, the lengths side by side (the slats of the grille have one pitch).
// FC1_DIST / FC1_TAG: another build (the old one: pictures «before», the checks of the model are skipped).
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
    const DIST = process.env.FC1_DIST || path.join(ROOT, 'dist');
    const TAG = process.env.FC1_TAG || 'after';
    const OUT = path.join(ROOT, 'tests', 'out');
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
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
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
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const info = await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const W = (a, b) => K.addEnt({ type: 'wall', a, b, th: 200, h: 2700, z: 0, layer: 'Стены' });
        W(K.P(0, 0), K.P(6000, 0));
        W(K.P(6000, 0), K.P(6000, 3500));
        W(K.P(6000, 3500), K.P(0, 3500));
        W(K.P(0, 3500), K.P(0, 0));
        K.changed();
        K.addFloorZ(K.roomPolyAt(K.P(3000, 1500)), 'tile');
        const put = (x, L) => {
          const pl = K.placeOnWall(K.P(x, 150), 'wall');
          return K.addEnt({
            type: 'rad',
            kind: 'conv',
            p: pl.p,
            rot: pl.rot,
            host: pl.host,
            z: null,
            cfg: { kind: 'conv', L, w: 180, d: 90, fan: false },
            layer: 'Отопление'
          });
        };
        window.__c = [put(800, 1000), put(2300, 1500), put(4600, 2400)];
        // the pipes of the project leave the stubs through the openings of the end wall (Т1 / Т2)
        for (const e of window.__c)
          for (const k of K.XT.rad.keys(e).filter(k => k.k === 'end'))
            K.addEnt({
              type: 'pipe',
              sys: 'ot',
              d: 16,
              mat: 'PE-Xc (PEX) сшитый полиэтилен',
              pts: [K.P(k.p.x, k.p.y), K.P(k.p.x + k.dir[0] * 250, k.p.y + k.dir[1] * 250)],
              z: k.z,
              layer: 'Отопление'
            });
        K.changed();
        K.setView('3d');
        return window.__c.map(e => ({
          id: e.id,
          p: e.p,
          ends: K.XT.rad
            .keys(e)
            .filter(k => k.k === 'end')
            .map(k => ({ x: k.p.x, y: k.p.y, z: k.z, dir: k.dir }))
        }));
      });
      const idle = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 60000 }
        );
      const parts = () =>
        pg.evaluate(() => {
          const s = new Set();
          for (const e of window.__c) {
            const o = window.__kontur.V3.objs.get(e.id);
            if (o) o.obj.traverse(m => m.userData && m.userData.part && s.add(m.userData.part));
          }
          return [...s];
        });
      await idle();
      if (TAG === 'after')
        await pg.waitForFunction(
          () => {
            const s = new Set();
            for (const e of window.__c) {
              const o = window.__kontur.V3.objs.get(e.id);
              if (o) o.obj.traverse(m => m.userData && m.userData.part && s.add(m.userData.part));
            }
            return s.has('Решётка конвектора');
          },
          null,
          { timeout: 60000 }
        );
      await pg.waitForTimeout(1500);
      await idle();
      const ps = await parts();
      if (TAG === 'after') {
        ok(
          ps.includes('Конвектор Aquilo FMK') && ps.includes('Решётка конвектора'),
          'the parts of the model are in the scene: ' + ps
        );
        ok(
          hits.filter(h => /^aquilo/.test(h)).length === 1 && hits.includes('aquilo-fmk-180x90.kmb'),
          'the model is requested once: ' + hits
        );
        // the old graphics is gone: the old trough was named by the size of the item, no part is named «Внутрипольный конвектор …»
        ok(!ps.some(p => /^Внутрипольный конвектор/.test(p)), 'no old trough: ' + ps);
        // T1 / T2: 115 mm from the end, on the axes of the openings, out through the end
        for (const [i, L] of [1000, 1500, 2400].entries()) {
          const e = info[i];
          ok(e.ends.length === 2, 'two points');
          ok(
            Math.abs(Math.abs(e.ends[0].x - e.p.x) - (L / 2 - 115)) < 0.5,
            `the point is 115 mm from the end (${L}): ${JSON.stringify(e.ends[0])}`
          );
          ok(Math.abs(e.ends[1].y - e.ends[0].y) === 50, 'the stubs are 50 mm apart');
        }
      }
      const cam = (tx, ty, tz, zoom, az, el) =>
        pg.evaluate(
          ({ tx, ty, tz, zoom, az, el }) => {
            const K = window.__kontur,
              V3 = K.V3;
            const t = new THREE.Vector3(tx, ty, tz);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, zoom);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { tx, ty, tz, zoom, az, el }
        );
      const shot = async name => {
        await pg.waitForTimeout(700);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, `conv-${TAG}-${name}.png`) });
      };
      const clip = async (a, b2, flip) => {
        await pg.evaluate(
          ({ a, b2, flip }) => {
            const K = window.__kontur;
            if (window.__s) K.S.ents.splice(K.S.ents.indexOf(window.__s), 1);
            window.__s = K.addEnt({
              type: 'sect',
              a: K.P(a[0], a[1]),
              b: K.P(b2[0], b2[1]),
              flip,
              name: 'A',
              layer: 'Аннотации'
            });
            K.S.x.clip = window.__s.id;
            K.changed();
          },
          { a, b2, flip }
        );
        await idle();
        await pg.waitForTimeout(800);
      };
      // 1. the floor from above: the three lengths side by side (the pitch of the slats is the same)
      await cam(2900, 330, 0, 5200, 0, 1.3);
      await shot('top');
      await cam(1800, 330, 0, 2300, 0.15, 1.25);
      await shot('lengths');
      // 2. the end with the openings and the stubs (section along the axis of the supply stub, the pipes leave through the openings)
      const e0 = info[0];
      const y0 = e0.ends[0].y;
      await clip([200, y0], [1500, y0], true);
      await cam(e0.ends[0].x - 40, y0, -60, 700, -0.6, 0.5);
      await shot('end');
      await cam(e0.ends[0].x - 40, y0, -60, 380, -1.2, 0.3);
      await shot('end-close');
      await cam(e0.p.x - 350, y0, -60, 1800, 0.5, 0.45);
      await shot('long');
      // 3. the cross-section of the floor: the trough sits in the screed, the top of the grille is flush with the finished floor
      await clip([e0.p.x, 0], [e0.p.x, 600], true);
      await cam(e0.p.x, 300, -50, 1000, 1.2, 0.4);
      await shot('cross');
      ok(errs.length === 0, 'no page errors: ' + errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.message);
  }
})();
