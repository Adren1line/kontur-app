// ed1: the steel entry door in a real browser — the stepped leaf 80 in the rabbet of fr_steel (doors.js leafStep): the door closed and open 90°,
// close-ups at the rabbet of the hinge side and horizontal sections (a clipping plane at 1000) through the hinge jamb and the lock jamb.
// Pictures tests/out/ed1-*.png (KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: ed1-before-*.png). No page errors.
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
    const PRE = BEFORE ? 'ed1-before-' : 'ed1-';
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
      const idle = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 300000 }
        );
      const cam = (t, dist, az, el) =>
        pg.evaluate(
          ({ t, dist, az, el }) => {
            const K = window.__kontur,
              V3 = K.V3;
            const T = new THREE.Vector3(t[0], t[1], t[2]);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.minDistance = 1;
            V3.ctl.target.copy(T);
            V3.cam.position.copy(T).addScaledVector(dir, dist);
            V3.cam.lookAt(T);
            V3.cam.near = Math.min(V3.cam.near, 2);
            V3.cam.updateProjectionMatrix();
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { t, dist, az, el }
        );
      const shot = async name => {
        await pg.waitForTimeout(1200);
        await idle();
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      // the entry door in a wall 200, hinges on the left
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        const w = K.addEnt({
          type: 'wall',
          a: K.P(0, 0),
          b: K.P(4000, 0),
          th: 200,
          h: 2700,
          z: 0,
          wt: K.S.curWt,
          layer: 'Стены'
        });
        const d = K.addEnt({ type: 'door', host: w.id, t: 2000, w: 960, h: 2050, layer: 'Двери' });
        K.XT.door.panel(d);
        // applyDoorMode(c, 'entry') (doors.js) — the hooks of the page do not carry it: the same fields
        const c = d.cfg;
        Object.assign(c, { mode: 'entry', flushSide: 'swing' });
        c.entry = c.entry || {
          outFin: 'Порошковое напыление',
          inFin: 'МДФ-панель 10 мм',
          outCol: '#3a3f45',
          inCol: '#e8e2d6',
          insul: 'минвата',
          seal: 2,
          locks: 2,
          peep: true,
          thr: true
        };
        // light colours for the pictures (the frame grey, the leaf ochre): the step and the gaps read against each other
        Object.assign(c.frame, { prof: 'fr_steel', color: '#9aa3ad' });
        Object.assign(c.leaf, { th: 80, color: '#c98a5a', paint: false, glass: 'none', gapFloor: 20 });
        c.entry.outCol = '#d9b48c';
        Object.assign(c.casing, { a: false, b: true });
        c.ext.on = true;
        Object.assign(c.hinges, { type: 'barrel', count: 3 });
        c.handle.type = 'plate';
        c.lock.type = 'cyl';
        c.stop.type = 'none';
        window.__did = d.id;
        K.changed();
        K.setView('3d');
      });
      const mode = await pg.evaluate(() => window.__kontur.S.ents.find(e => e.type === 'door').cfg.mode);
      ok(mode === 'entry', 'entry door: ' + mode + ' (applyDoorMode on the hooks)');
      await idle();
      await pg.waitForTimeout(5000);
      await idle();
      const clip = z =>
        pg.evaluate(z => {
          const r = window.__kontur.V3.r;
          r.clippingPlanes = z == null ? [] : [new THREE.Plane(new THREE.Vector3(0, 0, -1), z)];
          // the cut solids: no back faces (they would fill the cut black), the section reads by the outlines and the faces below
          for (const o of window.__kontur.V3.objs.values())
            o.obj.traverse(m => {
              for (const mt of [].concat(m.material || [])) {
                if (mt.__side == null) mt.__side = mt.side;
                mt.side = z == null ? mt.__side : THREE.FrontSide;
                mt.needsUpdate = true;
              }
            });
          window.__kontur.req3();
        }, z);
      const setOpen = a =>
        pg.evaluate(a => {
          const K = window.__kontur;
          for (const e of K.S.ents) if (e.type === 'door') e.cfg.open = a;
          K.changed();
        }, a);
      // the jamb of the hinges: x = 2000 − 480 + 31 … ; the wall faces y = ±100
      const hx = 2000 - 480 + 45;
      for (const a of [0, 90]) {
        await setOpen(a);
        await idle();
        await pg.waitForTimeout(3000);
        await idle();
        await clip(null);
        await cam([2000, 0, 1100], 3600, 0.5, 0.25);
        await shot('door-' + a);
        await cam([hx, 0, 1900], 420, 0.7, 0.35);
        await shot('rebate-' + a);
        // horizontal sections (a plane at 1000, the walls hidden): the hinge jamb and the lock jamb seen from above
        await pg.evaluate(() => {
          for (const e of window.__kontur.S.ents)
            if (e.type === 'wall') {
              const o = window.__kontur.V3.objs.get(e.id);
              if (o) o.obj.visible = false;
            }
        });
        await clip(1000);
        await cam([hx + 10, 0, 1000], 300, 0, 1.5707);
        await shot('section-hinge-' + a);
        await cam([2000 + 480 - 45, 0, 1000], 300, 0, 1.5707);
        await shot('section-lock-' + a);
        await clip(null);
        await cam([hx + 10, 0, 1000], 650, 0.5, 0.7);
        await shot('jamb-' + a);
        await pg.evaluate(() => {
          for (const o of window.__kontur.V3.objs.values()) o.obj.visible = true;
        });
      }
      ok(!errs.length, 'page errors: ' + errs.join(' | '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('FAIL', err.stack || err);
    process.exitCode = 1;
  }
})();
