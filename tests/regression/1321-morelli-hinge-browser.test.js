// mh3: the concealed hinge Morelli HH in a hidden door in a real browser: the links of the four-bar drawn and folding with the leaf
// (from above, cut over the upper link: 0 / 10 / 15 / 30 / 45 / 60 / 75 / 90 / 110° — the frames of the animation), the hinge in perspective
// at 0 / 10 / 15 / 30 / 45 / 60 / 90°; mz5: the links are in the scene from 10° on (`meta.kin.showFrom`), not below; the section through the hinge (the jamb thickened to the pocket + 3, the bodies in their pockets), and the sheet
// of the nodes of the technical task (tests/out/mh3-tz-nodes.svg of the test 1320). Pictures tests/out/mh3-*.png
// (KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: mh3-before-*.png). No page errors.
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
    const BEFORE = !!process.env.KONTUR_BEFORE;
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    const PRE = BEFORE ? 'mh3-before-' : 'mh3-';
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
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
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
      const centre = (id, re, k = 0) =>
        pg.evaluate(
          ({ id, re, k }) => {
            const o = window.__kontur.V3.objs.get(id);
            if (!o) return null;
            o.obj.updateMatrixWorld(true);
            const R = new RegExp(re),
              P = [];
            o.obj.traverse(m => {
              const p = m.userData && m.userData.part;
              if (!(p && R.test(p) && m.geometry && m.geometry.attributes.position)) return;
              const a = m.geometry.attributes.position;
              for (let i = 0; i < a.count; i++) P.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld));
            });
            if (!P.length) return null;
            const C = [];
            for (const v of P) {
              const c = C.find(q => q.c.distanceTo(v) < 80);
              if (c) c.pts.push(v);
              else C.push({ c: v.clone(), pts: [v] });
            }
            C.sort((a, b) => b.c.z - a.c.z);
            const q = C[Math.min(k, C.length - 1)],
              c = new THREE.Box3().setFromPoints(q.pts).getCenter(new THREE.Vector3());
            return [c.x, c.y, c.z];
          },
          { id, re, k }
        );
      const clip = z =>
        pg.evaluate(z => {
          const r = window.__kontur.V3.r;
          r.clippingPlanes = z == null ? [] : [new THREE.Plane(new THREE.Vector3(0, 0, -1), z)];
          window.__kontur.req3();
        }, z);
      const setOpen = a =>
        pg.evaluate(a => {
          const K = window.__kontur;
          for (const e of K.S.ents) if (e.type === 'door') e.cfg.open = a;
          K.changed();
        }, a);
      // the hidden door on Morelli hinges
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        const w = K.addEnt({ type: 'wall', a: K.P(0, 0), b: K.P(5000, 0), th: 120, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
        const d = K.addEnt({ type: 'door', host: w.id, t: 2500, w: 900, h: 2100, layer: 'Двери' });
        K.XT.door.panel(d);
        const c = d.cfg;
        c.mode = 'hidden';
        c.frame.prof = 'fr_hid';
        c.casing.a = c.casing.b = false;
        c.ext.on = false;
        c.hinges.type = 'hidden';
        c.hinges.count = 3;
        window.__id = d.id;
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(5000);
      await idle();
      const id = await pg.evaluate(() => window.__id);
      const HINGE = BEFORE ? 'Петл|Morelli' : 'Morelli';
      const h0 = await centre(id, HINGE, 0);
      console.log('hinge', JSON.stringify(h0));
      ok(h0, 'the hinge in 3D');
      // the top of the links: the plane over the upper link (the links lie 0,5 … 16,5 mm off the middle of the hinge)
      const zTop = h0[2] + 18;
      const frames = [];
      for (const a of [0, 5, 10, 15, 30, 45, 60, 75, 90, 110]) {
        await setOpen(a);
        await idle();
        await pg.waitForTimeout(2500);
        await idle();
        if (!BEFORE) {
          // mz5: the links are drawn from 10° on, folded (not in the scene) below
          const lk = await centre(id, 'Звено петли', 0);
          ok(a >= 10 ? !!lk : !lk, a + '°: the links ' + (a >= 10 ? 'are drawn' : 'are folded') + ': ' + JSON.stringify(lk));
        }
        if (a === 5) continue;
        // from above, cut over the upper link: the four-bar in plan
        await clip(zTop);
        await cam([h0[0] + 8, h0[1] - 22, zTop - 8], 135, 0.02, 1.52);
        await shot('anim-' + String(a).padStart(3, '0'));
        frames.push(a);
        await clip(null);
        if ([0, 10, 15, 30, 45, 60, 90].includes(a)) {
          // the hinge in perspective from the doorway (the jamb side), no cut
          await cam([h0[0] + 15, h0[1] - 20, h0[2]], 230, a ? 0.55 : 2.7, 0.35);
          await shot('hinge-' + a);
        }
        if (!a) {
          // the section through the middle of the hinge: the thick jamb, the bodies in their pockets
          await clip(h0[2] + 0.5);
          await cam([h0[0] - 5, h0[1] - 10, h0[2]], 140, 0.02, 1.52);
          await shot('section');
          await clip(null);
        }
      }
      console.log('frames', frames.join(','));
      // the sheet of the nodes (written by the test 1320: tests/out/mh3-tz-nodes.svg)
      const svgF = path.join(OUT, 'mh3-tz-nodes.svg');
      if (!BEFORE && fs.existsSync(svgF)) {
        const p2 = await (await b.newContext({ viewport: { width: 1680, height: 1188 } })).newPage();
        await p2.setContent('<html><body style="margin:0;background:#fff">' + fs.readFileSync(svgF, 'utf8').replace(/width="420mm" height="297mm"/, 'width="1680" height="1188"') + '</body></html>');
        await p2.screenshot({ path: path.join(OUT, 'mh3-tz-nodes.png') });
      }
      ok(!errs.length, 'page errors: ' + errs.join(' | '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
})();
