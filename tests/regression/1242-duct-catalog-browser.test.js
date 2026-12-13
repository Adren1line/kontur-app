// dv1: the catalogue ducts and fittings in a real browser (playwright): the segmented round elbows (6 × 15°, R = 1.5·D), a rectangular duct with the
// TDC flanges on the joints, the elbow with a radius and the even-flow elbow (РРП) with the vanes, the wall taps, a reducer, a tee and the «штаны»;
// pictures tests/out/dv1-*.png; no page errors.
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
        const Z = 1500;
        const D = { mat: 'Оцинкованная сталь', ins: 0, flow: 0, sys: 'П1', layer: 'Вентиляция', from: null, to: null };
        const duct = (pts, o) =>
          K.addEnt({ type: 'duct', ...D, shape: 'round', d: 250, w: 250, hh: 250, z: Z, pts: pts.map(p => K.P(...p)), ...o });
        const hvu = (kind, x, y, o) =>
          K.addEnt({ type: 'hvu', kind, p: K.P(x, y), rot: 0, sys: 'П1', z: Z, layer: 'Вентиляция', ...o });
        // A: Ø250, two 90° turns and a 45° one — the segmented elbows
        duct([[0, 0], [2500, 0], [2500, 2500], [4500, 4500]]);
        // B: rectangular 400×200 on TDC 20, 6 m (5 sections of 1410)
        duct([[0, 6000], [6000, 6000]], { shape: 'rect', w: 400, hh: 200, d: 400, join: 'tdc' });
        // C: elbows with a radius and РРП, shelves
        hvu('rbend', 9000, 0, { w: 800, hh: 300, ang: 90, plane: 'h', sgn: 1, form: 'rrp' });
        hvu('rbend', 11500, 0, { w: 800, hh: 300, ang: 90, plane: 'h', sgn: 1, form: 'rad' });
        hvu('rbend', 14000, 0, { w: 800, hh: 300, ang: 90, plane: 'h', sgn: 1, form: '' });
        // D: taps
        for (const [i, tap] of ['str', 'bootr', 'bootb', 'col', 'rstr', 'rcol'].entries())
          hvu('rtee', 9000 + i * 1200, 3000, { w: 300, hh: 150, br: 'round', d2: 160, bw: 300, bh: 150, ang: 90, side: 'side', sgn: 1, tap, dm: 250 });
        // E: round fittings
        hvu('red', 9000, 6000, { d: 315, d2: 250 });
        hvu('red', 9800, 6000, { d: 315, d2: 250, one: true });
        hvu('tee', 11000, 6000, { d: 250, d2: 160, ang: 90 });
        hvu('tee', 12200, 6000, { d: 250, d2: 160, ang: 45 });
        hvu('tee', 13800, 6000, { d: 250, d2: 160, pants: true });
        K.changed();
        return K.S.ents.length;
      });
      ok(info === 16, 'entities ' + info);
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.V3.lvMode = 'all';
        for (const l of K.S.layers) if (!['Вентиляция'].includes(l.name)) l.on = false;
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
      await pg.waitForTimeout(4000);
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
        await pg.waitForTimeout(1200);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'dv1-' + name + '.png'), timeout: 180000 });
      };
      await cam(2500, 2500, 1500, 5200, -0.5, 0.9);
      await shot('round-elbows');
      await cam(1500, 6000, 1500, 3200, -0.6, 0.35);
      await shot('rect-tdc');
      await cam(11300, 0, 1500, 4200, -0.4, 0.9);
      await shot('rect-elbows');
      await cam(10500, 3200, 1500, 4500, -0.5, 0.6);
      await shot('taps');
      await cam(11500, 6000, 1500, 5200, -0.4, 0.9);
      await shot('round-fittings');
      // close-ups for the comparison with the schemes of the catalogue (scratchpad/dv1/compare-*.png)
      const close = [
        ['elbow-seg', 2330, 170, 1500, 1500, 0, 1.55],
        ['elbow-seg45', 2540, 2500, 1500, 1000, 0, 1.55],
        ['rrp', 8900, 300, 1500, 3000, 0, 1.45],
        ['rad', 11400, 300, 1500, 3000, 0, 1.45],
        ['shelf', 13900, 300, 1500, 3000, 0, 1.45],
        ['tap-str', 9000, 3100, 1500, 900, -0.7, 0.5],
        ['tap-bootr', 10200, 3100, 1500, 900, -0.7, 0.5],
        ['tap-bootb', 11400, 3100, 1500, 900, -0.7, 0.5],
        ['tap-col', 12600, 3100, 1500, 1100, -0.7, 0.5],
        ['red', 9000, 6000, 1500, 900, -0.5, 0.5],
        ['red-one', 9800, 6000, 1500, 900, -0.5, 0.5],
        ['tee', 11000, 6000, 1500, 1000, -0.5, 0.7],
        ['tee45', 12400, 6000, 1500, 1100, -0.5, 0.9],
        ['pants', 14000, 6000, 1500, 1300, 0, 1.55]
      ];
      for (const c of close) {
        await cam(...c.slice(1));
        await shot('c-' + c[0]);
        if (c[0] === 'elbow-seg') {
        // the seam beads of the segmented elbows are built and shown (the near level of detail is on at this distance)
        const beads = await pg.evaluate(() => {
          let n = 0,
            all = 0;
          window.__kontur.V3.scene.traverse(o => {
            if (o.isMesh && o.userData.part === 'Шов отвода') {
              all += o.geometry.attributes.position.count / 576;
              if (o.visible && o.parent && o.parent.visible) n += o.geometry.attributes.position.count / 576;
            }
          });
          return [all, n];
        });
        console.log('seam beads built / shown:', beads.join(' / '));
        ok(beads[0] >= 7 && beads[1] === beads[0], 'seam beads built and shown: ' + beads);
        }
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
