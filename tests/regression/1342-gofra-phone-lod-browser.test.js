// ph2 (2026-12-17): the corrugated stainless pipe of the water supply (plumb-parts gofraTube: the pair lod 'f' / 'n' lost its near half in the light build)
// is visible near the camera and from afar on a phone, with the same checks for the conduit below. The corrugated conduit (hose «Гофра ПВХ») of the wires in the engineering view is visible on a phone (390x844, meshState.lite):
// from afar (the smooth core, tag «Гофра ПВХ»), near (the core + the ribs: the lazy part, lodApply → lazyApply), after turning the camera and
// after switching the layers off and on. Pictures tests/out/ph2-*.png. Run with global.__ph2Forms = ['desktop'] for the usual build.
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
    const FORMS = global.__ph2Forms || ['phone'];
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const UA =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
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
      for (const form of FORMS) {
        const ctx = await b.newContext(
          form === 'phone'
            ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: UA, deviceScaleFactor: 1 }
            : { viewport: { width: 1000, height: 700 } }
        );
        const pg = await ctx.newPage();
        const errs = [];
        pg.on('pageerror', e => errs.push(e.message));
        pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
        await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
          const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
          if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
            return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
          return r.abort();
        });
        await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
        await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
        await pg.evaluate(() => {
          const K = window.__kontur;
          K.sample('villa');
          K.S.ents.length = 0;
          K.S.x.lv = null;
          K.S.x.rl = [];
          K.S.ceil = 2700;
          const wall = (a, c) => K.addEnt({ type: 'wall', a: K.P(...a), b: K.P(...c), th: 200, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены' });
          wall([0, 0], [8000, 0]);
          wall([8000, 0], [8000, 6000]);
          wall([8000, 6000], [0, 6000]);
          wall([0, 6000], [0, 0]);
          const lv = K.LV().list[0];
          K.addEnt({
            type: 'slab',
            pts: [K.P(-300, -300), K.P(8300, -300), K.P(8300, 6300), K.P(-300, 6300)],
            th: lv.slab,
            z: lv.top,
            layer: 'Перекрытия'
          });
          const mk = (x0, y0, x1, y1, method) =>
            K.addEnt({
              type: 'wire',
              pts: [K.P(x0, y0), K.P(x1, y1)],
              group: 1,
              cable: 'ВВГнг(А)-LS 3×1,5',
              method,
              layer: 'Электрика'
            });
          mk(1000, 1000, 6500, 1000, 'ceil');
          mk(1000, 2500, 6500, 2800, 'ceil');
          mk(1000, 4000, 6500, 4000, 'floor');
          K.changed();
          K.S.layers.forEach(l => (l.on = ['Электрика', 'Перекрытия', 'Стены'].includes(l.name)));
          K.changed();
        });
        await pg.evaluate(() => {
          document.getElementById('bNV').click();
          window.__kontur.V3.lvMode = 'all';
          window.__kontur.setView('3d');
        });
        const idle = () =>
          pg.waitForFunction(
            () => {
              const K = window.__kontur;
              return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
            },
            null,
            { timeout: 400000 }
          );
        await idle();
        await pg.waitForTimeout(3000);
        const lite = await pg.evaluate(() => window.__kontur.meshState.lite);
        ok(lite === (form === 'phone'), `${form}: lite=${lite}`);
        // what the renderer is given on the last frame: the conduit core (tag «Гофра ПВХ…», no lazy) and the ribs (lazy)
        await pg.evaluate(() => {
          const K = window.__kontur,
            V3 = K.V3;
          if (V3.__ph2) return;
          const r0 = V3.r.render.bind(V3.r);
          V3.r.render = (s, c) => {
            const shown = m => {
              for (let p = m; p; p = p.parent) if (!p.visible) return false;
              return true;
            };
            const st = { core: 0, coreVerts: 0, ribs: 0, ribsShown: 0, ribVerts: 0 };
            s.traverse(m => {
              if (!m.isMesh || !/^Гофра ПВХ/.test(m.userData.part || '')) return;
              const n = m.geometry.attributes.position ? m.geometry.attributes.position.count : 0;
              if (m.userData.lz) {
                st.ribs++;
                if (shown(m)) st.ribsShown++;
                st.ribVerts += n;
              } else if (shown(m) && n) {
                st.core++;
                st.coreVerts += n;
              }
            });
            V3.__ph2st = st;
            return r0(s, c);
          };
          V3.__ph2 = true;
        });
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
        const stat = async () => {
          await pg.waitForTimeout(1800);
          return pg.evaluate(() => window.__kontur.V3.__ph2st);
        };
        const shot = async name => {
          await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
          await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, `ph2-${form}-${name}.png`), timeout: 180000 });
        };
        const steps = [
          ['far', () => cam(4000, 3000, 1200, 16000, -0.5, 0.9), false],
          ['near', () => cam(2400, 1000, 2650, 700, -0.5, -0.5), true],
          ['near-turn', () => cam(2400, 1000, 2650, 700, 1.2, -0.4), true],
          ['far-again', () => cam(4000, 3000, 1200, 16000, 2.2, 0.9), false],
          ['near-floor', () => cam(2400, 4000, 60, 600, -0.4, 0.5), true]
        ];
        for (const [name, go, wantRibs] of steps) {
          await go();
          const st = await stat();
          await shot(name);
          console.log(form, name, JSON.stringify(st));
          ok(st && st.core > 0, `${form} ${name}: the conduit core is not drawn ${JSON.stringify(st)}`);
          if (wantRibs) ok(st.ribsShown > 0 && st.ribVerts > 0, `${form} ${name}: no ribs near the camera ${JSON.stringify(st)}`);
        }
        // the corrugated stainless pipe (plumbing gofraTube): shown near and far
        const pipeId = await pg.evaluate(() => {
          const K = window.__kontur;
          const q = (x, y) => K.P(x, y);
          const e = K.addEnt({
            type: 'pipe',
            sys: 'hvs',
            d: 20,
            mat: 'Нержавеющая гофра',
            pts: [q(1000, 5200), q(4000, 5200), q(4000, 5800), q(6500, 5800)].map(p => Object.assign(p, { z: 1000 })),
            z: 1000,
            layer: 'Водоснабжение',
            ins: 0,
            turns: 'auto'
          });
          K.S.layers.forEach(l => (l.on = true));
          K.changed();
          return e.id;
        });
        await idle();
        await pg.waitForTimeout(2500);
        const pipeShown = () =>
          pg.evaluate(id => {
            const K = window.__kontur;
            const o = K.V3.objs.get(id);
            let verts = 0,
              all = 0;
            const by = {};
            if (!o) return { none: true };
            o.obj.traverse(m => {
              if (!m.isMesh || !m.geometry.attributes.position) return;
              const n = m.geometry.attributes.position.count;
              all += n;
              const tag = `${/^Труба/.test(m.userData.part || '') ? 'pipe' : 'other'}-${m.userData.lod || '-'}`;
              for (let p = m; p; p = p.parent) if (!p.visible) return (by[tag + '-hidden'] = (by[tag + '-hidden'] || 0) + n);
              verts += n;
              if (/^Труба/.test(m.userData.part || '')) by.pipeShown = (by.pipeShown || 0) + n;
              by[tag] = (by[tag] || 0) + n;
            });
            return { verts, all, by };
          }, pipeId);
        for (const [name, go] of [
          ['pipe-far', () => cam(3500, 5500, 1000, 14000, -0.5, 0.8)],
          ['pipe-near', () => cam(2500, 5200, 1000, 350, -0.4, 0.4)],
          ['pipe-far-again', () => cam(3500, 5500, 1000, 14000, 2, 0.8)]
        ]) {
          await go();
          await pg.waitForTimeout(1800);
          const r = await pipeShown();
          await shot(name);
          console.log(form, name, JSON.stringify(r));
          ok(r.by && r.by.pipeShown > 0, `${form} ${name}: the corrugated pipe is not drawn ${JSON.stringify(r)}`);
        }
        // the layers off and on: the conduit comes back
        await pg.evaluate(() => {
          const K = window.__kontur;
          K.S.layers.forEach(l => l.name === 'Электрика' && (l.on = false));
          K.changed();
        });
        await idle();
        await pg.waitForTimeout(1500);
        await pg.evaluate(() => {
          const K = window.__kontur;
          K.S.layers.forEach(l => l.name === 'Электрика' && (l.on = true));
          K.changed();
        });
        await idle();
        await cam(2400, 1000, 2650, 700, -0.5, -0.5);
        const st2 = await stat();
        ok(st2 && st2.core > 0 && st2.ribsShown > 0, `${form} layers on again: ${JSON.stringify(st2)}`);
        ok(!errs.length, `${form} errors: ${errs.join('; ')}`);
        await ctx.close();
      }
    } finally {
      await b.close();
      srv.close();
    }
    console.log('OK');
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
})();
