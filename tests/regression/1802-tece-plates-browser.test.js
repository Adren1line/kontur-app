// mp1 in a real browser (playwright): every TECE mounting plate and kit in a plasterboard partition ПС50 / ПС75 and in aerated concrete, with 1, 2 and 3 outlets, the pitch 80 and 150, the Seal System;
// pictures tests/out/mp1-*.png («Рентген» view: the boards are translucent). The models are drawn (the tags of the plates), the threads end behind the finished face, no page errors.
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
    const ROOT = path.join(__dirname, '..', '..'),
      DIST = path.join(ROOT, 'dist'),
      OUT = path.join(ROOT, 'tests', 'out'),
      THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    fs.mkdirSync(OUT, { recursive: true });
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
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const pg = await (await b.newContext({ viewport: { width: 1200, height: 860 } })).newPage();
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
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      // [picture, wall, the parameters of the outlet, the article]
      const CASES = [
        ['ps50-1-720527', 'ps50', { sys: 'h' }, '720527'],
        ['ps50-2x150-721005', 'ps50', { pitch: 150 }, '721005'],
        ['ps50-3-721005', 'ps50', { sys: 'hgc', pitch: 75 }, '721005'],
        ['ps50-kit-720550', 'ps50', { fix: '720550', pitch: 150 }, '720550'],
        ['ps50-kit-721009', 'ps50', { fix: '721009', pitch: 150 }, '721009'],
        ['ps75-1-720527', 'ps75', { sys: 'h' }, '720527'],
        ['ps75-2x150-720528', 'ps75', { pitch: 150 }, '720528'],
        ['ps75-2x80-720528', 'ps75', { pitch: 80 }, '720528'],
        ['ps75-2x80-kit-720565', 'ps75', { fix: '720565', pitch: 80 }, '720565'],
        ['ps75-kit-765130', 'ps75', { fix: '765130', pitch: 150 }, '765130'],
        ['gb-1-720527', 'gb', { sys: 'h' }, '720527'],
        ['gb-2x150-720528-seal', 'gb', { pitch: 150, seal: true, snd: 'box' }, '720528'],
        ['gb-2x80-720528', 'gb', { pitch: 80, snd: 'foam' }, '720528'],
        ['gb-3-721005-seal', 'gb', { sys: 'hgh', pitch: 75, seal: true, snd: 'box' }, '721005'],
        ['gb-kit-720550', 'gb', { fix: '720550', pitch: 150 }, '720550']
      ];
      const info = await pg.evaluate(CASES => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const base = K.S.wtypes.find(t => t.id === 'wt_c111');
        K.S.wtypes.push(
          { ...base, id: 'wt_ps50', prof: 50, name: 'С111 ПС50' },
          { ...base, id: 'wt_ps75', prof: 75, name: 'С111 ПС75' }
        );
        const WT = { ps50: ['wt_ps50', 75], ps75: ['wt_ps75', 100], gb: ['wt_gb', 200] };
        const out = [];
        CASES.forEach(([name, k, cfg], i) => {
          const y = i * 1500,
            [wt, th] = WT[k];
          const w = K.addEnt({
            type: 'wall',
            a: K.P(-1200, y),
            b: K.P(1200, y),
            th,
            h: 1000,
            z: 0,
            wt,
            layer: 'Стены'
          });
          const G = K.gklWall && K.gklWall(w);
          // between two studs of the frame
          let x = 0;
          if (G && G.studs) {
            const xs = [...new Set(G.studs.filter(s => s.kind !== 'short').map(s => s.x))].sort((a, b) => a - b);
            const j = xs.findIndex((v, n) => n && v - xs[n - 1] > 500 && v > 900);
            if (j > 0) x = -1200 + (xs[j] + xs[j - 1]) / 2;
          }
          const f = K.addEnt({
            type: 'fix',
            kind: 'wout',
            p: K.P(x, y - th / 2),
            rot: 0,
            host: w.id,
            z: 0,
            cfg: { ...K.FIXK.wout.cfg(), ...K.FIXK.wout.cfgNew(), sew: 0, ...cfg },
            layer: 'Сантехника'
          });
          for (const q of K.portsOf(f))
            K.addEnt({
              type: 'pipe',
              sys: q.s,
              d: 16,
              mat: 'PE-Xc (PEX) сшитый полиэтилен',
              pts: [
                [q.p.x, q.p.y - 400, 40],
                [q.p.x, q.p.y, 40],
                [q.p.x, q.p.y, q.z]
              ].map(p => Object.assign(K.P(p[0], p[1]), { z: p[2] })),
              z: 40,
              layer: 'Водоснабжение',
              ins: 0
            });
          out.push({ x, y, th });
        });
        K.changed();
        K.S.x.cats3 = { gkl: 'ghost', finish: 'ghost', tape: 'ghost', ins: 'ghost', struct: 'ghost' };
        K.setView('3d');
        K.changed();
        return out;
      }, CASES);
      const ready = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 240000 }
        );
      await ready();
      await pg.waitForTimeout(6000);
      await ready();
      const tags = await pg.evaluate(() => {
        const K = window.__kontur;
        return K.S.ents.filter(e => e.kind === 'wout').map(e => K.FIXK.wout.info(e).join(' '));
      });
      const only = process.env.MP1_ONLY;
      for (let i = 0; i < CASES.length; i++) {
        const [name, , , art] = CASES[i],
          { x, y, th } = info[i];
        ok(tags[i].includes('TECE ' + art) && !/--bad/.test(tags[i]), name + ': ' + tags[i]);
        if (only && !name.includes(only)) continue;
        for (const [sfx, az, el, dist] of [
          ['', 0.55, 0.35, 620],
          ['-top', 0.05, 1.25, 620]
        ]) {
          await pg.evaluate(
            ({ x, y, z, dist, az, el }) => {
              const K = window.__kontur,
                V3 = K.V3,
                t = new THREE.Vector3(x, y, z);
              const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
              V3.ctl.target.copy(t);
              V3.cam.position.copy(t).addScaledVector(dir, dist);
              V3.cam.lookAt(t);
              V3.ctl.update();
              V3.ctl.dispatchEvent({ type: 'change' });
              K.req3 && K.req3();
            },
            { x, y: y - th / 2, z: 520, dist, az, el }
          );
          await pg.waitForTimeout(1300);
          await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
          await pg
            .locator('[data-visual3d]')
            .screenshot({ path: path.join(OUT, `mp1-${name}${sfx}.png`), timeout: 180000 });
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
