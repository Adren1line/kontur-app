// Holders of water pipes in a real browser (playwright): a pair of PPR pipes on double clips, three PPR pipes on single clips locked in a row, a single PPR pipe,
// four PEX pipes on a comb holder and a single PEX pipe. No page errors. Pictures tests/out/hold-ppr-pair.png, hold-ppr-three.png, hold-ppr-one.png, hold-pex-comb.png, hold-keepout.png (a turn, a tee and a crossover without holders on them). @timeout 600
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
    for (const id of ['ppr-elbow45-20'])
      ok(
        fs.existsSync(path.join(DIST, 'models', id + '.kmb')),
        'dist/models/' + id + '.kmb is not built (npm run build)'
      );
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
    const open = async url => {
      const pg = await (await b.newContext({ viewport: { width: 1100, height: 800 } })).newPage();
      pg.__errs = [];
      pg.__warns = [];
      pg.on('pageerror', e => pg.__errs.push(e.message));
      pg.on('console', m => {
        if (/Model library/.test(m.text())) pg.__warns.push(m.text());
      });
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
      await pg.goto(url);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    const scene = pg =>
      pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const pipe = (sys, d, mat, pts, z) =>
          K.addEnt({ type: 'pipe', sys, d, mat, pts: pts.map(p => K.P(p[0], p[1])), z, layer: 'Водоснабжение', ins: 0 });
        const PPR = 'PPR PN20 армированный',
          PEX = 'PE-Xc (PEX) сшитый полиэтилен';
        pipe('hvs', 20, PPR, [[0, 0], [1200, 0]], 300);
        pipe('gvs', 20, PPR, [[0, 40], [1200, 40]], 300);
        pipe('hvs', 20, PPR, [[0, 2000], [1200, 2000]], 300);
        pipe('gvs', 20, PPR, [[0, 2040], [1200, 2040]], 300);
        pipe('gvc', 20, PPR, [[0, 2070], [1200, 2070]], 300);
        pipe('hvs', 25, PPR, [[0, 4000], [1200, 4000]], 300);
        [0, 24.5, 49, 73.5].forEach((y, i) => pipe(i % 2 ? 'gvs' : 'hvs', 16, PEX, [[0, 6000 + y], [1200, 6000 + y]], 20));
        // fittings: a turn, a tee and a crossover — the holders keep off them
        pipe('hvs', 20, PPR, [[0, 8000], [900, 8000], [900, 8900]], 300);
        pipe('hvs', 20, PPR, [[450, 8000], [450, 8700]], 300);
        pipe('gvs', 20, PPR, [[-300, 8450], [1300, 8450]], 300);
        K.changed();
        K.setView('3d');
      });
    const idle = pg =>
      pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
    const tags = pg =>
      pg.evaluate(() => {
        const out = {};
        for (const [, o] of window.__kontur.V3.objs)
          o.obj.traverse(m => {
            if (m.userData && m.userData.part && /^(PPR|Резьбовая вставка)/.test(m.userData.part)) {
              const k = m.userData.part.replace(/:.*/, '');
              out[k] = (out[k] || 0) + 1;
            }
          });
        return out;
      });
    const cam = (pg, x, y, z, dist, az, el) =>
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
    const shot = async (pg, name) => {
      await pg.waitForTimeout(900);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'hold-' + name + '.png'), timeout: 180000 });
    };
    try {
      const pg = await open(`http://127.0.0.1:${port}/kontur.html`);
      await scene(pg);
      await idle(pg);
      await pg.waitForTimeout(4000);
      const parts = await pg.evaluate(() => {
        const out = {};
        for (const [, o] of window.__kontur.V3.objs)
          o.obj.traverse(m => {
            const k = m.userData && m.userData.part;
            if (k && /Опоры-клипсы|гребёнки|модульные/.test(k)) out[k] = (out[k] || 0) + 1;
          });
        return out;
      });
      ok(parts['Опоры-клипсы PPR двойные'] >= 1, 'double clips of the pair: ' + JSON.stringify(parts));
      ok(parts['Опоры-клипсы PPR'] >= 4 && parts['Держатели-гребёнки PE'] >= 4, 'singles and comb sections: ' + JSON.stringify(parts));
      ok(!parts['Клипсы модульные (сцепляемые)'], 'no dark modular clips on PPR / PEX: ' + JSON.stringify(parts));
      await cam(pg, 40, 20, 300, 230, 0.35, 0.35);
      await shot(pg, 'ppr-pair');
      await cam(pg, 40, 2035, 300, 260, 0.35, 0.35);
      await shot(pg, 'ppr-three');
      await cam(pg, 60, 4000, 295, 90, 0.5, 0.35);
      await shot(pg, 'ppr-one');
      await cam(pg, 40, 6037, 22, 230, 0.35, 0.45);
      await shot(pg, 'pex-comb');
      await cam(pg, 500, 8350, 300, 1500, 0.5, 0.75);
      await shot(pg, 'keepout');
      // along the pipes: the shapes of the clips in the cross-section
      await cam(pg, 0, 20, 295, 170, -Math.PI / 2, 0.12);
      await shot(pg, 'ppr-pair-end');
      await cam(pg, 0, 2035, 295, 200, -Math.PI / 2, 0.12);
      await shot(pg, 'ppr-three-end');
      await cam(pg, 0, 6037, 22, 150, -Math.PI / 2, 0.15);
      await shot(pg, 'pex-comb-end');
      ok(!pg.__errs.length, 'page errors: ' + pg.__errs.join('; '));
      await pg.context().close();
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
