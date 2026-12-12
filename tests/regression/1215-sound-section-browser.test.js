// @timeout 400
// task 14: pictures of soundproofing systems in a real browser — a framed lining (ТН-СТЕНА Акустик Стандарт) and a frameless one (Экспресс)
// on a base wall, looked at from above-the-end, so the stack is seen in the cut; a floor zone with the ТЕХНОФЛОР plate. tests/out/sn1-*.png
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
    const pg = await (await b.newContext({ viewport: { width: 1000, height: 760 } })).newPage();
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
    console.log('page open');
    const TPL = ['tn-wall-std-50-2', 'tn-wall-exp-50-2'].map(id => ({ id, n: CTPL[id].n, layers: CTPL[id].layers, total: computeType({ id: '_t' + id, kind: 'custom', ac: id, layers: CTPL[id].layers }).total }));
    const info = await pg.evaluate(TPL => {
      const K = window.__kontur;
      K.sample('villa');
      K.S.ents.length = 0;
      const out = {};
      let y = 0;
      for (const { id, n, layers, total } of TPL) {
        const t = { id: 'wt_' + id, kind: 'custom', name: n, ac: id, layers };
        K.S.wtypes.push(t);
        const ct = { total };
        out[id] = total;
        K.addEnt({ type: 'wall', a: K.P(0, y), b: K.P(1500, y), th: ct.total, h: 1200, z: 0, wt: t.id, layer: 'Стены' });
        y += 800;
      }
      K.syncWalls && K.syncWalls();
      K.changed();
      K.setView('3d');
      return out;
    }, TPL);
    console.log(JSON.stringify(info));
    await pg.waitForFunction(() => window.__kontur.V3.objs && window.__kontur.V3.objs.size > 0, null, { timeout: 60000 });
    await pg.waitForTimeout(1500);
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
      await pg.waitForTimeout(700);
      await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
      await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'sn1-' + name + '.png') });
    };
    await cam(1500, 400, 1200, 700, Math.PI / 2 + 0.2, 0.9);
    await shot('ends');
    await cam(700, 400, 600, 3200, Math.PI + 0.5, 0.5);
    await shot('general');
    // the type dialog: the section (cut) and the 3D pie of the systems with the Rw of the document
    for (const id of ['tn-wall-std-50-2', 'tn-wall-exp-50-2']) {
      await pg.evaluate(id => window.__kontur.openWT('wt_' + id), id);
      await pg.waitForTimeout(2500);
      await pg.evaluate(() => document.querySelectorAll('#wtdlg *').forEach(el => el.scrollHeight > el.clientHeight + 50 && (el.scrollTop = el.scrollHeight)));
      await pg.waitForTimeout(800);
      await pg.screenshot({ path: path.join(OUT, 'sn1-type-' + id + '.png') });
    }
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    await b.close();
    srv.close();
    console.log('ALL OK');
    process.exit(0);
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(0);
  }
})();
