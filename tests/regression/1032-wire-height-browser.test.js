// fz1 in a real browser (playwright): «Отметка трассы» of a cable route (room 3650, a ceiling slab over it). The route typed at 3550, then at 2700: the axis
// in 3D moves (the pictures from the owner's angle and from the side); a height above the slab is held under it. Pictures tests/out/fz1-*.png; no page errors.
// KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: the same scene from an old build (fz1-before-*.png).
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
    const PRE = BEFORE ? 'fz1-before-' : 'fz1-';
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
      // the room: ceiling 3650, a ceiling slab over it (underside 3650), a lowered ceiling at 3300; a panel, a socket, a cable route «за потолком»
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
        K.addEnt({ type: 'ceil', kind: 'gkl', pts: room, z: 3300, gap: 300, sys: 'П112', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' });
        K.addEnt({ type: 'slab', pts: room.map(p => P(p.x, p.y)), th: 200, z: 3850, role: 'ceil', name: 'Плита потолка', layer: 'Перекрытия' });
        const pn = K.addEnt({ type: 'dev', kind: 'panel', p: P(500, 100), rot: 0, z: 1500, group: null, layer: 'Электрика' });
        const so = K.addEnt({ type: 'dev', kind: 'sock1', p: P(4500, 100), rot: 0, z: 300, group: 3, layer: 'Электрика' });
        K.addEnt({ type: 'wire', pts: [pn.p, P(2500, 1500), P(4500, 1500), P(4500, 100)], manual: 1, group: 3, cable: 'ВВГнг(А)-LS 3×2,5', method: 'ceil', z: K.methodZ ? K.methodZ('ceil') : 3550, from: pn.id, to: so.id, layer: 'Электрика' });
        K.changed();
      });
      await idle();
      await pg.waitForTimeout(3000);
      const wid = await pg.evaluate(() => window.__kontur.S.ents.find(e => e.type === 'wire').id);
      const state = () =>
        pg.evaluate(id => {
          const K = window.__kontur,
            w = K.S.ents.find(e => e.id === id);
          const ax = K.wireAxis3 ? K.wireAxis3(w) : null;
          return { z: w.z, zu: w.zu || 0, zmax: ax ? Math.max(...ax.flat().map(p => p[2])) : null, drops: K.wireLen(w).drops };
        }, wid);
      // the walls and the ceiling are hidden (the layers) to see the route; the slab only for the side views
      const layers = async (slab) => {
        await pg.evaluate(slab => {
          for (const l of window.__kontur.S.layers) l.on = !(l.name === 'Стены' || l.name === 'Потолки' || (l.name === 'Перекрытия' && !slab));
          window.__kontur.changed();
        }, slab);
        await idle();
        await pg.waitForTimeout(2500);
      };
      await layers(false);
      const setZ = async v => {
        await pg.evaluate(
          ({ id, v }) => {
            const K = window.__kontur;
            const w = K.S.ents.find(e => e.id === id);
            K.XT.wire.set(w, 'z', v);
            delete w.rt;
            K.changed();
          },
          { id: wid, v }
        );
        await idle();
        await pg.waitForTimeout(2500);
      };
      await cam(3000, 800, 2500, 7000, 0.6, 0.55);
      const s0 = await state();
      await shot('1-before-top');
      if (!BEFORE) {
        await setZ('2700');
        const s1 = await state();
        ok(s1.zu === 1 && s1.z === 2700, 'typed 2700 is kept: ' + JSON.stringify(s1));
        ok(Math.abs(s1.zmax - 2700) < 1, 'the 3D axis is at 2700: ' + s1.zmax);
        ok(s1.drops < s0.drops, 'the drops are shorter');
        await shot('2-after-top');
        await layers(true);
        await cam(3000, 800, 2000, 8000, 0.0, 0.05);
        await shot('3-after-side');
        await setZ('5000');
        const s2 = await state();
        ok(s2.zmax < 3650 && Math.abs(s2.zmax - s2.z) < 1, 'a height above the slab is held under it: ' + JSON.stringify(s2));
        await cam(3000, 800, 2000, 7000, 0.0, 0.08);
        await shot('4-held-under-slab-side');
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
