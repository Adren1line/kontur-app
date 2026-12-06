// Links of the ventilation risers of two floors in a real browser (playwright): the risers in line (joined at once), a round riser off the axis with the
// transition under the ceiling of the lower floor, a floor duct tapped into the transition; 3D of both floors, a close-up of the transition, the plans of both
// floors with the marks of the links; pictures tests/out/vr1-3d.png, vr1-offset.png, vr1-tap.png, vr1-plan1.png, vr1-plan2.png; no page errors.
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
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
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
    try {
      const pg = await (await b.newContext({ viewport: { width: 1100, height: 800 } })).newPage();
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
        K.S.x.lv = null;
        K.S.x.rl = [];
        K.S.ceil = 2700;
        const lo = K.LV().cur;
        const wall = (a, b) =>
          K.addEnt({ type: 'wall', a: K.P(...a), b: K.P(...b), th: 200, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены' });
        wall([0, 0], [8000, 0]);
        wall([8000, 0], [8000, 6000]);
        wall([8000, 6000], [0, 6000]);
        wall([0, 6000], [0, 0]);
        const D = {
          mat: 'Оцинкованная сталь',
          ins: 0,
          flow: 0,
          sys: 'П1',
          layer: 'Вентиляция',
          from: null,
          to: null,
          shape: 'round',
          d: 200,
          w: 200,
          hh: 200
        };
        const vert = (x, y, z0, z1) => ({
          type: 'duct',
          ...D,
          z: z0,
          pts: [Object.assign(K.P(x, y), { z: z0 }), Object.assign(K.P(x + 1, y), { z: z1 })]
        });
        const r1 = K.addEnt(vert(2000, 2000, 300, 2500));
        const r2 = K.addEnt(vert(5000, 2000, 300, 2300));
        const up = K.addLevel({ copyFrom: lo });
        const u1 = K.addEnt(vert(2010, 2010, 300, 2500));
        const u2 = K.addEnt(vert(5600, 3000, 300, 2500));
        const L = K.ventLinkMake(
          { lv: lo, id: r2.id, end: 'top' },
          { lv: up.id, id: u2.id, end: 'bottom' },
          { mode: 'under' }
        );
        // upper floor: a duct from the riser to a grille
        K.addEnt({ type: 'duct', ...D, z: 2500, pts: [K.P(5601, 3000), K.P(7400, 3000)] });
        K.switchLevel(lo, true);
        const tr = L.link.made.map(m => K.lvFind(m.lv, m.id)).find(e => e.type === 'duct');
        const mid = K.P((tr.pts[1].x + tr.pts[2].x) / 2, (tr.pts[1].y + tr.pts[2].y) / 2);
        K.addEnt({
          type: 'duct',
          ...D,
          d: 100,
          w: 100,
          hh: 100,
          tap: true,
          z: tr.pts[1].z,
          pts: [K.P(2800, mid.y), mid]
        });
        K.S.x.lvm = null;
        K.changed();
        return {
          lo,
          up: up.id,
          links: K.rlinkList().length,
          ok: L.ok,
          err: L.err,
          mid,
          zh: tr.pts[1].z,
          off: L.link.off
        };
      });
      ok(info.ok && info.links === 2, 'links ' + JSON.stringify(info));
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.V3.lvMode = 'all';
        // only the ventilation and the holes in the slab are shown: the walls and the slabs do not hide the transition
        for (const l of K.S.layers) if (!['Вентиляция', 'Отверстия и проходки'].includes(l.name)) l.on = false;
        K.changed();
        K.setView('3d');
      });
      await pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
      await pg.waitForTimeout(5000);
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
        await pg.waitForTimeout(1200);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg
          .locator('[data-visual3d]')
          .screenshot({ path: path.join(OUT, 'vr1-' + name + '.png'), timeout: 180000 });
      };
      await cam(4000, 2500, 1800, 9000, -0.7, 0.3);
      await shot('3d');
      await cam(5300, 2500, 2300, 3200, -0.8, 0.2);
      await shot('offset');
      await cam(4200, 2500, 2570, 4200, -0.3, 0.4);
      await shot('tap');
      await pg.evaluate(() => window.__kontur.setView('2d'));
      await pg.waitForTimeout(1500);
      await pg.screenshot({ path: path.join(OUT, 'vr1-plan1.png') });
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.switchLevel(K.LV().list.find(l => l.id !== K.LV().cur).id, true);
      });
      await pg.waitForTimeout(1500);
      await pg.screenshot({ path: path.join(OUT, 'vr1-plan2.png') });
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
