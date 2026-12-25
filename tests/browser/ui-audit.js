// Shared helpers of the interface browser tests (440-…): a static server over dist/, playwright pages in the seven sizes of
// docs/UI-LAYOUT.md, and page-side audit functions (they run inside the page, so they are self-contained).
const fs = require('fs'),
  path = require('path'),
  http = require('http');
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const ROOT = path.join(__dirname, '..', '..');
const DIST = process.env.UI_DIST || path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'tests', 'out');
const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
/** Window sizes of the layout review: [width, height, touch]. */
const SIZES = [
  [1440, 900, 0],
  [1280, 720, 0],
  [1024, 768, 1],
  [768, 1024, 1],
  [390, 844, 1],
  [360, 640, 1],
  [844, 390, 1]
];
const THEMES = ['mac', 'kalka', 'dark', 'graphite', 'light'];
let srv, br;
/** Starts the server and the browser. */
async function start() {
  fs.mkdirSync(OUT, { recursive: true });
  srv = http.createServer((q, r) => {
    const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      r.statusCode = 404;
      return r.end();
    }
    r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
    r.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
}
/** Stops the browser and the server. */
async function stop() {
  if (br) await br.close();
  if (srv) srv.close();
}
/** Opens the program in a window of w×h with a theme; touch = a touch screen (the form follows the width); reduced = prefers-reduced-motion. */
async function open(w, h, o) {
  const opt = o || {};
  const touch = !!opt.touch;
  const ctx = await br.newContext({
    viewport: { width: w, height: h },
    hasTouch: touch,
    isMobile: touch && w < 800,
    deviceScaleFactor: 1,
    reducedMotion: opt.reduced ? 'reduce' : 'no-preference'
  });
  await ctx.addInitScript(
    t => {
      try {
        localStorage.setItem('kontur.ui', JSON.stringify({ theme: t, skin30: 1, skin31: 1, accent: '', canvas: '' }));
      } catch (e) {}
    },
    opt.theme || 'mac'
  );
  // mv1: on a phone the palette and the common tools row are hidden by default; a test of them asks for the full bottom (opt.fullDock)
  if (opt.fullDock)
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem('kontur-phone-palette', '1');
        localStorage.setItem('kontur-dock-tools', '1');
      } catch (e) {}
    });
  const pg = await ctx.newPage();
  pg.errs = [];
  pg.on('pageerror', e => pg.errs.push(e.message));
  await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
    const m = r
      .request()
      .url()
      .match(/three@0\.128\.0\/(.*)$/);
    if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
      return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
    return r.abort();
  });
  await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
  await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
  await pg.evaluate(s => {
    const K = window.__kontur;
    K.sample(s);
    K.changed();
    K.zoomExtents();
    K.render();
  }, opt.scene || 'flat');
  await pg.waitForTimeout(opt.wait || 700);
  return pg;
}

/* ---------- page-side functions (serialised by playwright: no outer variables) ---------- */

/**
 * Overlaps of the frame: pairs of visible controls whose VISIBLE boxes (cut by every clipping ancestor) cross by more than 2 px.
 * Containers and their own children are not pairs.
 */
function pageOverlaps() {
  const sel =
    '#app button, #app select, #app input:not([type=hidden]), #app .chip, #app .tcap, #app .file, #rotw, #hideBadge, #dock, #wsPlaque .wsbtn, #v3bar .fbp, #status .mode, #status #views';
  const clipOf = e => {
    let r = e.getBoundingClientRect();
    let L = r.left,
      T = r.top,
      R = r.right,
      B = r.bottom;
    for (let p = e.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const c = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(c.overflowX + c.overflowY) && p !== document.body) {
        const q = p.getBoundingClientRect();
        if (/(auto|scroll|hidden|clip)/.test(c.overflowX)) {
          L = Math.max(L, q.left);
          R = Math.min(R, q.right);
        }
        if (/(auto|scroll|hidden|clip)/.test(c.overflowY)) {
          T = Math.max(T, q.top);
          B = Math.min(B, q.bottom);
        }
      }
    }
    return { l: L, t: T, r: R, b: B };
  };
  const vis = e => {
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    for (let p = e; p && p !== document.documentElement; p = p.parentElement) {
      const c = getComputedStyle(p);
      if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0 || p.hidden) return false;
    }
    return true;
  };
  const els = [...document.querySelectorAll(sel)]
    .filter(vis)
    .filter(e => !e.closest('.modal, .dlg, #legacyHdr, [aria-hidden=true]') && !e.closest('#side') && !e.closest('#cmdline'))
    .map(e => ({ e, b: clipOf(e) }))
    .filter(x => x.b.r - x.b.l > 2 && x.b.b - x.b.t > 2);
  const nm = e =>
    (e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : '')) +
    '«' +
    (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 12) +
    '»';
  const out = [];
  for (let i = 0; i < els.length; i++)
    for (let j = i + 1; j < els.length; j++) {
      const a = els[i],
        b = els[j];
      if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const ix = Math.min(a.b.r, b.b.r) - Math.max(a.b.l, b.b.l),
        iy = Math.min(a.b.b, b.b.b) - Math.max(a.b.t, b.b.t);
      if (ix > 2 && iy > 2) out.push(`${nm(a.e)} x ${nm(b.e)} ${Math.round(ix)}x${Math.round(iy)}`);
    }
  return out;
}

/** The two rows of the header and the field: sizes the layout review checks. */
function pageFrame() {
  const r = id => {
    const e = document.querySelector(id);
    if (!e) return null;
    const b = e.getBoundingClientRect();
    return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height };
  };
  return {
    iw: innerWidth,
    ih: innerHeight,
    sw: document.documentElement.scrollWidth,
    sh: document.documentElement.scrollHeight,
    bsw: document.body.scrollWidth,
    app: r('#app'),
    stage: r('#stage'),
    pw: r('#pw'),
    status: r('#status'),
    side: r('#side'),
    form: document.documentElement.dataset.form
  };
}

/**
 * Contrast of text: for every visible element that owns a text node, ratio of the colour to the composited background of its ancestors.
 * `only` limits the check to selectors; returns [{s, ratio, fg}] of the worst per selector.
 */
function pageContrast(list) {
  const lum = c => {
    const f = v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const parse = s => {
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) {
      const k = s.match(/color\(srgb ([^)]+)\)/);
      if (!k) return null;
      const p = k[1].split(/[ /]+/).filter(Boolean).map(Number);
      return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1];
    }
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const over = (f, b) => [f[0] * f[3] + b[0] * (1 - f[3]), f[1] * f[3] + b[1] * (1 - f[3]), f[2] * f[3] + b[2] * (1 - f[3]), 1];
  const bgOf = e => {
    const st = [];
    for (let p = e; p; p = p.parentElement) {
      const c = getComputedStyle(p);
      const bg = parse(c.backgroundColor);
      if (bg && bg[3] > 0) st.push(bg);
      if (bg && bg[3] >= 1) break;
    }
    let b = [255, 255, 255, 1];
    for (let i = st.length - 1; i >= 0; i--) b = over(st[i], b);
    return b;
  };
  const res = [];
  for (const s of list) {
    let worst = null;
    for (const e of document.querySelectorAll(s)) {
      const r = e.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      let hid = false;
      for (let p = e; p && p !== document.documentElement; p = p.parentElement) {
        const c = getComputedStyle(p);
        if (c.display === 'none' || c.visibility === 'hidden' || p.hidden) hid = true;
      }
      if (hid) continue;
      const cs = getComputedStyle(e);
      let fg = parse(cs.color);
      if (!fg) continue;
      // opacity of the element and of its ancestors lowers the contrast too
      let op = 1;
      for (let p = e; p && p !== document.documentElement; p = p.parentElement) op *= +getComputedStyle(p).opacity;
      const bg = bgOf(e);
      fg = over([fg[0], fg[1], fg[2], fg[3] * op], bg);
      const L1 = lum(fg),
        L2 = lum(bg);
      const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      if (!worst || ratio < worst.ratio) worst = { s, ratio: Math.round(ratio * 100) / 100, fg: cs.color, n: (e.textContent || '').trim().slice(0, 14) };
    }
    if (worst) res.push(worst);
  }
  return res;
}

/**
 * Touch targets: visible controls (buttons, fields, selects, summaries, tabs, links) of `root` whose box is smaller than min × min.
 * A control that is only a part of another one (an icon inside a button) is not a target; sliders and hidden inputs are left out.
 */
function pageTargets(arg) {
  const min = arg.min,
    root = document.querySelector(arg.root || 'body');
  if (!root) return ['no root ' + arg.root];
  const sel = 'button, select, textarea, summary, a[href], [role=button], [role=tab], input:not([type=hidden]):not([type=range]), label.radio, label.chk';
  const vis = e => {
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    for (let p = e; p && p !== document.documentElement; p = p.parentElement) {
      const c = getComputedStyle(p);
      if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0 || p.hidden) return false;
    }
    // cut away by a clipping parent: not reachable
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const c = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(c.overflowX + c.overflowY)) {
        const q = p.getBoundingClientRect(),
          cx = r.left + r.width / 2,
          cy = r.top + r.height / 2;
        if (cx < q.left || cx > q.right || cy < q.top || cy > q.bottom) return false;
      }
    }
    return true;
  };
  const nm = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : '')) + '«' + (e.getAttribute('aria-label') || e.title || e.textContent || e.value || '').trim().replace(/\s+/g, ' ').slice(0, 14) + '»';
  const out = [];
  for (const e of root.querySelectorAll(sel)) {
    if (!vis(e) || e.disabled) continue;
    const r = e.getBoundingClientRect();
    if (r.width < min - 0.5 || r.height < min - 0.5) out.push(`${nm(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  return out;
}

module.exports = { start, stop, open, SIZES, THEMES, OUT, ROOT, pageOverlaps, pageFrame, pageContrast, pageTargets };
