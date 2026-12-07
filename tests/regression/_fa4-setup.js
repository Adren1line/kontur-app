const fs = require('fs'),
  path = require('path'),
  http = require('http');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
module.exports = async function setup(opts = {}) {
  const ROOT = path.join(__dirname, '..', '..');
  const DIST = path.join(ROOT, 'dist');
  const OUT = path.join(ROOT, 'tests', 'out');
  fs.mkdirSync(OUT, { recursive: true });
  const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
  const srv = http.createServer((q, r) => {
    let f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      r.statusCode = 404;
      return r.end();
    }
    r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
    r.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext(opts.ctx || { viewport: { width: 1100, height: 760 } });
  const pg = await ctx.newPage();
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
  return { pg, b, srv, errs, OUT };
};
