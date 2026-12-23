// hv1: the air handling units with the models of the makers in a real browser: every machine loads its model, hangs on the rods at its lugs and has rigid ducts on its
// spigots; the same machines on the plan with the hatch and the service zone. Pictures tests/out/hv1-*.png; no page errors.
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

      // the working plan shows every section, not only the walls
      await pg.evaluate(() => localStorage.setItem('kontur-allsec', '1'));
      await pg.reload();
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const info = await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.S.x.lv = null;
        K.S.x.rl = [];
        K.S.ceil = 2700;
        const M = ['midea-hrv-d200', 'midea-hrv-d300', 'midea-hrv-d400', 'midea-hrv-d500', 'midea-hrv-d800', 'midea-hrv-d1000', 'gree-fhbqgl-d1_5', 'gree-fhbqgl-d2_5', 'gree-fhbqgl-d3_5', 'gree-fhbqgl-d5', 'brz-500rp', 'komf-r400f', 'komf-r700f'];
        const res = [];
        M.forEach((model, i) => {
          const x = (i % 5) * 5000,
            y = -Math.floor(i / 5) * 4000;
          const e = K.addEnt({ type: 'hvu', kind: 'ahu', model, flow: 200, sysS: 'П1', sysE: 'В1', p: K.P(x, y), rot: 0, z: 2100, layer: 'Вентиляция', ...(model === 'brz-500rp' ? { exec: 'L' } : /komf/.test(model) ? { exec: 'R', etb: model === 'komf-r400f' } : {}) });
          for (const q of K.vent.hvSpigots(e)) {
            const s = [q.p[0] + q.dir[0] * 700, q.p[1] + q.dir[1] * 700];
            K.addEnt({ type: 'duct', shape: 'round', d: q.d, w: q.d, hh: q.d, z: q.p[2], pts: [K.P(q.p[0], q.p[1]), K.P(s[0], s[1])], sys: q.sys, flow: 200, mat: 'Оцинкованная сталь', ins: 0, from: null, to: null, layer: 'Вентиляция' });
          }
          res.push({ id: e.id, model, x, y });
        });
        K.changed();
        return res;
      });
      ok(info.length === 13, 'machines ' + info.length);
      await pg.evaluate(() => window.__kontur.setView('plan'));
      await pg.waitForTimeout(800);
      // the plan: the machines one by one, with the hatch and the service zone (the interface over the canvas is hidden)
      const planShot = (x, y, w, name) =>
        pg
          .evaluate(
            ({ x, y, w }) => {
              const K = window.__kontur;
              K.view.x = x;
              K.view.y = y;
              K.view.k = 1000 / w;
              K.changed();
              const cv = document.querySelector('#cv') || [...document.querySelectorAll('canvas')].sort((p, q) => q.width - p.width)[0];
              cv.setAttribute('data-plan', '');
              for (const el of document.body.querySelectorAll('*'))
                if (el !== cv && !el.contains(cv) && /fixed|absolute/.test(getComputedStyle(el).position)) el.style.opacity = '0';
            },
            { x, y, w }
          )
          .then(() => pg.waitForTimeout(500))
          .then(() => pg.locator('[data-plan]').screenshot({ path: path.join(OUT, 'hv1-plan-' + name + '.png') }));
      for (const m of info)
        if (/d200|d500|d5$|d1_5|brz|komf/.test(m.model)) await planShot(m.x, m.y - (/midea/.test(m.model) ? 500 : 0), 3600, m.model);
      await pg.evaluate(() => document.body.querySelectorAll('*').forEach(el => (el.style.opacity = '')));
      await pg.evaluate(() => {
        for (const l of window.__kontur.S.layers) l.on = l.name === 'Вентиляция';
        window.__kontur.changed();
      });
      await pg.evaluate(() => window.__kontur.setView('3d'));
      const parts = () =>
        pg.evaluate(() => {
          const t = {};
          window.__kontur.V3.scene.traverse(o => {
            const p = o.userData && o.userData.part;
            if (p) t[p] = (t[p] || 0) + 1;
          });
          return t;
        });
      await pg.waitForFunction(
        () => {
          const K = window.__kontur,
            t = new Set();
          if (!K.V3.scene) return false;
          K.V3.scene.traverse(o => o.userData && o.userData.part && t.add(o.userData.part));
          // the files of all four makers are loaded and built
          return (
            ['Дверца рекуператора и фильтров', 'Защёлка дверцы', 'Ручка крышки', 'Замок-ручка крышки', 'Виброопора'].every(x => t.has(x)) &&
            !(K.perf.sync3DBusy && K.perf.sync3DBusy())
          );
        },
        null,
        { timeout: 400000 }
      );
      await pg.waitForTimeout(5000);
      const t = await parts();
      for (const p of ['Дверца рекуператора и фильтров', 'Крышка электроотсека', 'Защёлка дверцы', 'Ручка крышки', 'Замок-ручка крышки', 'Проушина подвеса', 'Патрубок дренажа Ø16', 'Виброопора'])
        ok(t[p], 'part in the scene: ' + p + ' of ' + Object.keys(t).length);
      ok(!t['Блок автоматики'] && !t['Панель обслуживания'], 'the drawn box of the former graphics is gone');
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
      // the panels of the interface lie over the canvas: hide every overlay so the shots show the model only
      await pg.evaluate(() => {
        const cv = window.__kontur.V3.ctl.domElement;
        for (const el of document.body.querySelectorAll('*')) {
          if (el === cv || el.contains(cv) || cv.contains(el)) continue;
          const p = getComputedStyle(el).position;
          if (p === 'fixed' || p === 'absolute') el.style.visibility = 'hidden';
        }
      });
      const shot = async name => {
        await pg.waitForTimeout(1500);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'hv1-' + name + '.png'), timeout: 180000 });
      };
      for (const m of info) {
        const below = /gree|brz|komf/.test(m.model);
        // Midea: from the side of the electric box (south on the plan), from above; the others — from below, where they are serviced
        await cam(m.x, m.y, 2250, 2600, below ? -0.5 : -0.45, below ? -0.55 : 0.5);
        await shot(m.model);
      }
      await cam(info[0].x, info[0].y, 2200, 2300, 0, 1.55);
      await shot('top-midea-hrv-d200');
      await cam(info[7].x, info[7].y, 2300, 2600, 2.6, 0.45);
      await shot('top-gree');
      ok(!errs.length, 'page errors: ' + errs.join('; '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 5).join(' | '));
    process.exit(1);
  }
})();
