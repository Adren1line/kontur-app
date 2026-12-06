// A small kit of the browser tests 1069–1072 (fu2): a static server over dist/, a playwright page of the given size, the offline three.js.
// Env FU2_DIST=<dir> shoots an older build («before») with the prefix FU2_PREFIX and without the checks.
const fs = require('fs'),
  path = require('path'),
  http = require('http');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const ROOT = path.join(__dirname, '..');
exports.ROOT = ROOT;
exports.OUT = path.join(ROOT, 'tests', 'out');
exports.CHECK = !process.env.FU2_DIST;
exports.PRE = process.env.FU2_PREFIX || 'fu2';
exports.start = async function () {
  const DIST = process.env.FU2_DIST || path.join(ROOT, 'dist');
  fs.mkdirSync(exports.OUT, { recursive: true });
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
  const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
  const open = async (w, h) => {
    const phone = w < 500;
    const pg = await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone })).newPage();
    pg.__errs = [];
    pg.on('pageerror', e => pg.__errs.push(e.message));
    await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
        return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    return pg;
  };
  return {
    open,
    shot: (pg, name) => pg.screenshot({ path: path.join(exports.OUT, `${exports.PRE}-${name}.png`) }),
    close: async () => {
      await b.close();
      srv.close();
    }
  };
};
