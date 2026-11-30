// Evroplast cornices, plinths and moldings in a real browser: a cornice round an L-shaped room (an inside and an outside corner), a plinth, the plinth
// 1.53.501 with the ornament (a straight run, an inside and an outside corner, the far / near switch), the «Профили…» window with the miniature
// and the section. Pictures tests/out/ev1-*.png (looked at by eye).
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
      // an L-shaped room: walls on the centre lines, trims along the faces (room on the left of the path, counter-clockwise)
      const scene = (prof, zone, kind, z) =>
        pg.evaluate(
          ({ prof, zone, kind, z }) => {
            const K = window.__kontur;
            K.sample('villa');
            K.S.ents.length = 0;
            const wt = K.S.wtypes.find(t => t.kind === 'knauf') || K.S.wtypes[0];
            const C = [
              [0, 0],
              [4000, 0],
              [4000, 1500],
              [2000, 1500],
              [2000, 3000],
              [0, 3000]
            ];
            for (let i = 0; i < C.length; i++) {
              const a = C[i],
                c = C[(i + 1) % C.length];
              K.addEnt({
                type: 'wall',
                a: K.P(a[0], a[1]),
                b: K.P(c[0], c[1]),
                th: 150,
                h: 2700,
                z: 0,
                wt: wt.id,
                layer: 'Стены'
              });
            }
            const I = [
              [75, 75],
              [3925, 75],
              [3925, 1425],
              [1925, 1425],
              [1925, 2925],
              [75, 2925]
            ];
            K.addEnt({
              type: 'trim',
              kind,
              prof,
              zone,
              z: zone === 'ceil' ? K.S.ceil : 0,
              side: 'L',
              closed: true,
              pts: I.map(p => K.P(p[0], p[1])),
              color: '#f1f0ea',
              layer: 'Переходные элементы'
            });
            K.S.x.cut = { mode: 'low', h: 40 };
            K.changed();
            K.setView('3d');
          },
          { prof, zone, kind, z }
        );
      const idle = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 60000 }
        );
      const cam = (tx, ty, tz, dist, az, el) =>
        pg.evaluate(
          ({ tx, ty, tz, dist, az, el }) => {
            const V3 = window.__kontur.V3;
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
      const shot = async name => {
        await pg.waitForTimeout(900);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'ev1-' + name + '.png') });
      };
      const ceilZ = () => pg.evaluate(() => window.__kontur.S.ceil);
      // cornices: the inside corner (75, 75) and the outside (reflex) corner (1925, 1425)
      for (const [art, name] of [
        ['1.50.103', 'cornice-103'],
        ['1.50.134', 'cornice-wide-134'],
        ['1.50.130F', 'cornice-130F'],
        ['6.50.130', 'cornice-6-50-130']
      ]) {
        await scene('ev_' + art, 'ceil', 'cornice');
        await idle();
        const cz = await ceilZ();
        await cam(75, 75, cz - 60, 380, Math.PI / 4, 0.25);
        await shot(name + '-inside');
        await cam(1925, 1425, cz - 60, 380, -Math.PI * 0.75, 0.25);
        await shot(name + '-outside');
      }
      // plinth 1.53.104 and 1.53.501: a straight run, the inside and the outside corner
      for (const [art, name] of [
        ['1.53.104', 'plinth-104'],
        ['1.53.501', 'plinth-501']
      ]) {
        await scene('ev_' + art, 'floor', 'plinth');
        await idle();
        await cam(1500, 75, 75, 520, 0, 0.12);
        await shot(name + '-straight');
        await cam(75, 75, 75, 420, Math.PI / 4, 0.22);
        await shot(name + '-inside');
        await cam(1925, 1425, 75, 420, -Math.PI * 0.75, 0.22);
        await shot(name + '-outside');
      }
      // far: only the section (the relief is the near detail)
      await cam(1500, 75, 75, 9000, 0.4, 0.3);
      await shot('plinth-501-far');
      // the phone: only the section
      const lite = await pg.evaluate(() => {
        const K = window.__kontur;
        K.meshState.lite = true;
        K.changed();
        return true;
      });
      await idle();
      await cam(1500, 75, 75, 520, 0, 0.12);
      await shot('plinth-501-lite');
      await pg.evaluate(() => {
        window.__kontur.meshState.lite = false;
        window.__kontur.changed();
      });
      // the «Профили…» window: a miniature in the list, the section
      await pg.evaluate(() => window.__kontur.openProfiles('ev_1.50.162'));
      await pg.evaluate(() => window.__kontur.openProfiles('ev_1.50.103'));
      await pg.waitForTimeout(700);
      await pg.screenshot({ path: path.join(OUT, 'ev1-profiles-window.png') });
      const has = await pg.evaluate(() => ({
        thumbs: document.querySelectorAll('#prlist svg.evthumb').length,
        find: !!document.querySelector('#prFind'),
        canvas: !!document.querySelector('#prc')
      }));
      ok(
        has.thumbs >= 100 && has.find && has.canvas,
        'the window has the library with miniatures: ' + JSON.stringify(has)
      );
      await pg.keyboard.press('Escape');
      await pg.waitForTimeout(300);
      // moldings (МОЛДИНГ): frames and a rail from a library molding on the wall of the room, near and far, a mitred corner of a frame; the pictures mo1-*.png
      const molScene = (prof, mode, mg) =>
        pg.evaluate(
          ({ prof, mode, mg }) => {
            const K = window.__kontur;
            K.S.ents = K.S.ents.filter(e => e.type !== 'trim');
            K.S.ents = K.S.ents.filter(e => e.type !== 'molding');
            const w = K.S.ents.find(x => x.type === 'wall' && x.a.x === 0 && x.a.y === 0 && x.b.x === 4000);
            const e = {
              type: 'molding',
              host: w.id,
              side: 1,
              s0: 0,
              s1: 4000,
              mode,
              prof,
              corner: 'miter',
              R: 60,
              n: 0,
              gapF: 100,
              margin: 150,
              z0: 160,
              z1: 2500,
              railZ: 900,
              gapV: 100,
              col: '#f2f0ea'
            };
            Object.assign(e, { prof, col: '#f1f0ea', z0: 300, z1: 2400, railZ: 1200, ...(mg || {}) });
            K.addEnt(e);
            if (K.S.x) delete K.S.x.cut;
            K.changed();
            K.setView('3d');
            return e.id;
          },
          { prof, mode, mg }
        );
      await scene('tr_molding', 'wall', 'molding', 0);
      await idle();
      const shotM = async name => {
        await pg.waitForTimeout(900);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'mo1-' + name + '.png') });
      };
      await molScene('ev_1.51.304', 'frames', { n: 2 });
      await pg.waitForTimeout(1500);
      await idle();
      await cam(1000, 75, 1330, 2700, 0, 0.03);
      await shotM('frames-304-wall');
      await cam(180, 75, 220, 700, 0.55, 0.15);
      await shotM('frames-304-corner');
      await molScene('ev_1.51.301', 'rail', { railZ: 1200 });
      await pg.waitForTimeout(1500);
      await idle();
      await cam(1000, 75, 1200, 1400, 0.35, 0.1);
      await shotM('rail-301');
      await molScene('ev_1.51.347', 'two', {});
      await pg.waitForTimeout(1500);
      await idle();
      await cam(1000, 75, 1330, 2700, 0, 0.03);
      await shotM('two-347-wall');
      await cam(1000, 75, 1200, 600, 0.6, 0.15);
      await shotM('two-347-close');
      // the panel of the molding: search by article, the miniatures
      const panel = await pg.evaluate(() => {
        const K = window.__kontur;
        const e = K.S.ents.find(x => x.type === 'molding');
        const h = K.XT.molding.panel(e);
        return { find: /data-mlfind/.test(h), picks: (h.match(/data-mlpick/g) || []).length, sf: /data-sf/.test(h) };
      });
      ok(
        panel.find && panel.sf && panel.picks === 62,
        'the molding panel: search and miniatures ' + JSON.stringify(panel)
      );
      // the «Профили…» window: the group of moldings with the miniatures, a molding section
      await pg.evaluate(() => window.__kontur.openProfiles('ev_1.51.347'));
      await pg.waitForTimeout(700);
      await pg.evaluate(() => {
        const f = document.querySelector('#prFind');
        f.value = '1.51.3';
        f.dispatchEvent(new Event('input'));
        const g = [...document.querySelectorAll('#prlist .grp')].find(x => /Молдинги/.test(x.textContent));
        if (g) g.scrollIntoView();
      });
      await pg.waitForTimeout(500);
      await pg.screenshot({ path: path.join(OUT, 'mo1-profiles-window.png') });
      const hasM = await pg.evaluate(() => ({
        group: [...document.querySelectorAll('#prlist .grp')].some(x => /Европласт · Молдинги/.test(x.textContent)),
        thumbs: document.querySelectorAll('#prLib svg.evthumb').length,
        canvas: !!document.querySelector('#prc')
      }));
      ok(
        hasM.group && hasM.thumbs >= 50 && hasM.canvas,
        'the window: the group of moldings with miniatures ' + JSON.stringify(hasM)
      );
      ok(errs.length === 0, 'page errors: ' + errs.join('; '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
