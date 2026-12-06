// Interface screenshots for the layout review: node tools/ui-shots.js <prefix> [tree]
// Writes tests/out/ui-<prefix>-<WxH>-<scene>.png for 1440×900, 1280×720, 1024×768, 768×1024, 390×844, 360×640 and 844×390 (VPS=1440x900,390x844 narrows the list): plan, 3D, sheet, right panel,
// collector dialog, panel (щит) dialog, catalog and an open menu. Uses dist/kontur.html of the tree.
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const PREFIX = process.argv[2] || 'cur';
const ROOT = process.argv[3] ? path.resolve(process.argv[3]) : path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist'), OUT = path.join(__dirname, '..', 'tests', 'out');
const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
fs.mkdirSync(OUT, { recursive: true });
const VPS = process.env.VPS ? process.env.VPS.split(',').map(s => s.split('x').map(Number)) : [[1440, 900], [1280, 720], [1024, 768], [768, 1024], [390, 844], [360, 640], [844, 390]];
(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
    r.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [w, h] of VPS) {
    const open = async () => {
      const pg = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      pg.on('pageerror', e => console.log('PAGEERR', e.message));
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      await pg.evaluate(() => { const K = window.__kontur; K.sample('flat'); K.changed(); K.zoomExtents(); K.render(); });
      await pg.waitForTimeout(1200);
      return pg;
    };
    const shot = async (pg, n) => { await pg.waitForTimeout(500); await pg.screenshot({ path: path.join(OUT, `ui-${PREFIX}-${w}x${h}-${n}.png`) }); };
    const scenes = {
      plan: async () => {},
      '3d': async pg => { await pg.evaluate(() => window.__kontur.setView('3d')); await pg.waitForTimeout(1500); },
      sheet: async pg => { await pg.evaluate(() => { const K = window.__kontur; K.setWS('proj'); }); await pg.waitForTimeout(1200); },
      props: async pg => {
        await pg.evaluate(() => { const K = window.__kontur; const e = K.S.ents.find(x => x.type === 'wall'); if (e) K.selectAndShow(e.id); });
        const hidden = await pg.evaluate(() => document.getElementById('app').classList.contains('sidehide'));
        if (hidden) await pg.evaluate(() => document.getElementById('sideTog').click());
        await pg.waitForTimeout(500);
      },
      collector: async pg => { await pg.evaluate(() => window.__kontur.openMEP('coll')); await pg.waitForTimeout(800); },
      panel: async pg => { await pg.evaluate(() => window.__kontur.openMEP('panel')); await pg.waitForTimeout(800); },
      catalog: async pg => { await pg.evaluate(() => window.__kontur.openCatalog()); await pg.waitForTimeout(800); },
      menu: async pg => { await pg.click(w < 768 || h < 500 ? '#bMenu' : '#mbar button:nth-of-type(3)').catch(e => console.log('menu', e.message.split('\n')[0])); },
    };
    for (const [n, fn] of Object.entries(scenes)) {
      const pg = await open();
      try { await fn(pg); await shot(pg, n); } catch (e) { console.log('ERR', w, n, e.message.split('\n')[0]); }
      await pg.context().close();
    }
  }
  await b.close(); srv.close();
  console.log('done', PREFIX);
})();
