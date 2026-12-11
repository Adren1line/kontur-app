// Helper of the browser tests of AR: a static server for dist, a phone-like browser (fake camera, mocked sensors) and a few steps.
// The sensors are events (deviceorientation); the camera is the fake media stream of Chromium; the iOS permission request is stubbed.
const fs = require('fs'),
  path = require('path'),
  http = require('http');
const { chromium, devices } = require('/opt/node-tools/node_modules/playwright');
const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
let ROOT = __dirname;
while (!fs.existsSync(path.join(ROOT, 'dist', 'kontur.html')) && path.dirname(ROOT) !== ROOT) ROOT = path.dirname(ROOT);
const DIST = path.join(ROOT, 'dist'),
  OUT = path.join(ROOT, 'tests', 'out');
fs.mkdirSync(OUT, { recursive: true });
/** Page script: counts the WebGL contexts made, records every camera stream (and can delay the answer), stubs the iOS permission requests. */
const INIT = opts => () => {
  window.__gl = 0;
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...a) {
    const c = gc.call(this, t, ...a);
    if (c && /webgl/.test(t) && !this.__counted) {
      this.__counted = true;
      window.__gl++;
    }
    return c;
  };
  window.__streams = [];
  window.__gumDelay = 0;
  const md = navigator.mediaDevices;
  if (md && md.getUserMedia) {
    const g = md.getUserMedia.bind(md);
    md.getUserMedia = async c => {
      const s = await g(c);
      window.__streams.push(s);
      if (window.__gumDelay) await new Promise(r => setTimeout(r, window.__gumDelay));
      return s;
    };
  }
  if (window.__iosAsk && window.DeviceOrientationEvent) {
    DeviceOrientationEvent.requestPermission = () => new Promise(r => setTimeout(() => r('granted'), window.__iosAsk));
  }
};
async function open(o = {}) {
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
  const b = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
  });
  const ctxo = { ...(o.device ? devices[o.device] : { viewport: o.viewport || { width: 430, height: 860 } }), permissions: o.noCam ? [] : ['camera'] };
  ctxo.deviceScaleFactor = 1;
  const pg = await (await b.newContext(ctxo)).newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message + ' ' + (e.stack||'').split('\n').slice(0,4).join(' | ')));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
    const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
    if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
    return r.abort();
  });
  await pg.addInitScript(INIT(o));
  if (o.init) await pg.addInitScript(o.init);
  if (o.ios) await pg.addInitScript(ms => (window.__iosAsk = ms), o.ios);
  await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
  await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
  if (o.sample)
    await pg.evaluate(s => {
      const K = window.__kontur;
      K.sample(s);
      for (const [n, x, y] of [['A', 1000, 1000], ['B', 3000, 1000], ['C', 1000, 3000]]) K.addEnt({ type: 'arpt', n, p: K.P(x, y), layer: 'Аннотации' });
    }, o.sample);
  return { pg, errs, close: async () => { await b.close(); srv.close(); } };
}
/** The phone looks at the world point F (metres, Y up) from the position pos. */
async function aim(pg, F, pos) {
  await pg.evaluate(([F, pos]) => {
    const A = window.__kontur.arState();
    if (pos) A.pos = pos;
    const P = A.pos, d = [F[0] - P[0], F[1] - P[1], F[2] - P[2]];
    const yaw = Math.atan2(-d[0], -d[2]) * 180 / Math.PI, pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])) * 180 / Math.PI;
    window.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha: (yaw + 360) % 360, beta: 90 + pitch, gamma: 0, absolute: false }));
  }, [F, pos]);
  await pg.waitForTimeout(500);
}
const click = (pg, sel) => pg.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('no ' + s); e.click(); }, sel);
async function enter(pg) {
  await pg.evaluate(() => { window.__kontur.arStart(); });
  await pg.waitForFunction(() => !!document.querySelector('#arView'), null, { timeout: 120000 });
  await pg.waitForTimeout(700);
}
module.exports = { open, aim, click, enter, OUT };
