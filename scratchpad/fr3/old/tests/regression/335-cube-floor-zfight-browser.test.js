// «3D-вид в кубе сечения» (v3box): the floor covering lying exactly in the lower plane of the cube is not torn by z-fighting / the rounding of the clip test;
// the console has no «THREE.Object3D.add: object not an instance» from the software 3D of a sheet / cube.
(async () => {
  try {
    const fs = require('fs'), path = require('path'), http = require('http');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const ROOT = path.join(__dirname, '..', '..'), DIST = path.join(ROOT, 'dist'), OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const srv = http.createServer((q, r) => {
      const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
      r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
      r.end(fs.readFileSync(f));
    });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
      const errs = [];
      pg.on('console', m => { if (m.type() === 'error' && /Object3D\.add/.test(m.text())) errs.push(m.text()); });
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('house');
        K.addEnt({ type: 'view3', kind: 'box', a: K.P(1000, 1000), b: K.P(8000, 8000), z0: 0, z1: 2700, name: 'К-1', vw: { scale: 20, layers: {} }, layer: 'Аннотации' });
        K.addEnt({ type: 'view3', kind: 'sb', a: K.P(0, 0), b: K.P(8000, 8000), z0: 0, z1: 2700, name: '3D-1', vw: { scale: 50, style: 'revit', dir: [1, 1, -0.82], layers: {} }, layer: 'Аннотации' });
        K.docView.docVer++;
      });
      await pg.focus('#cin');
      await pg.keyboard.type('ВИДЫ');
      await pg.keyboard.press('Enter');
      await pg.waitForTimeout(500);
      await pg.click('#viewdlg span:text-is("3D-вид в кубе сечения К-1")');
      await pg.waitForTimeout(2500);
      const el = await pg.$('#vw3');
      const buf = await el.screenshot({ path: path.join(OUT, 'e333-cube.png') });
      const frac = await pg.evaluate(async b64 => {
        const im = new Image();
        im.src = 'data:image/png;base64,' + b64;
        await im.decode();
        const c = document.createElement('canvas');
        c.width = im.width; c.height = im.height;
        const x = c.getContext('2d');
        x.drawImage(im, 0, 0);
        // the floor part of the picture: lower middle
        const w0 = Math.round(im.width * 0.4), h0 = Math.round(im.height * 0.7), w1 = Math.round(im.width * 0.78), h1 = Math.round(im.height * 0.82);
        const d = x.getImageData(w0, h0, w1 - w0, h1 - h0).data;
        let light = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] > 215 && d[i + 1] > 205 && d[i + 2] > 190) light++;
        return light / (d.length / 4);
      }, buf.toString('base64'));
      console.log('light share of the floor region', frac.toFixed(3));
      await pg.click('#viewdlg span:text-is("3D-вид с секущим кубом 3D-1")');
      await pg.waitForTimeout(2500);
      ok(frac < 0.3, 'the parquet is not torn: light share ' + frac);
      ok(!errs.length, 'console errors: ' + errs[0]);
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
