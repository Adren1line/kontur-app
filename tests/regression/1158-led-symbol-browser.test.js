// fl11 in a real browser (playwright): the LED strip on the plan and on a sheet — in a niche, in hanging furniture, a free line;
// the thick coloured line with end ticks, the feed point sign, the callout. Pictures tests/out/fl11-<tag>-*.png
// (tag: FL11_TAG, «after» by default; FL11_SNAPONLY=1 — only the pictures, for the old build).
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
    const TAG = process.env.FL11_TAG || 'after';
    const SNAP = !!process.env.FL11_SNAPONLY;
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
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
      const ctx = await b.newContext({ viewport: { width: 1100, height: 760 } });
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
      await pg.waitForTimeout(800);
      const info = await pg.evaluate(() => {
        const K = window.__kontur;
        const { S, P } = K;
        K.sample('villa');
        S.ents.length = 0;
        delete S.x.ovl;
        K.wsView.all = true;
        for (const l of S.layers) l.on = true;
        const wt = S.wtypes[0].id;
        const W = (a, b) => K.addEnt({ type: 'wall', a, b, th: 150, h: 2700, z: 0, wt, layer: 'Стены' });
        const w1 = W(P(0, 0), P(5000, 0));
        W(P(5000, 0), P(5000, 3500));
        W(P(5000, 3500), P(0, 3500));
        W(P(0, 3500), P(0, 0));
        K.syncWalls && K.syncWalls();
        // a niche with the strip under every shelf (feed at the start), hanging furniture with a strip (feed at the end),
        // a free strip (feed in the middle)
        const n = K.addEnt({ type: 'wniche', host: w1.id, side: 1, t: 1000, w: 700, h: 1000, z: 900, d: 90, fin: { k: 'tile' }, shelves: { n: 2, mat: 'glass' }, layer: 'Стены' });
        const l1 = K.addEnt({ type: 'ledline', src: n.id, mode: 'shelves', wpm: 9.6, volt: 24, ct: 3000, prof: 'surf', psu: 'local', ctl: 'sw', layer: 'Освещение' });
        const cw = K.cwCreate([{ a: P(2500, 300), b: P(4300, 300) }], 'wardrobe', e => K.addEnt(e));
        cw.z = 1400;
        const l2 = K.addEnt({ type: 'ledline', src: cw.id, mode: 'top', wpm: 14.4, volt: 24, ct: 4000, prof: 'rec', psu: 'local', ctl: 'sw', layer: 'Освещение' });
        const l3 = K.addEnt({ type: 'ledline', segs: [[[900, 2600, 2200], [3600, 2600, 2200]]], wpm: 9.6, volt: 12, ct: 2700, prof: 'corner', psu: 'local', ctl: 'sw', layer: 'Освещение' });
        l1._n = 1;
        K.changed();
        K.zoomExtents();
        return { l1: l1.id, l2: l2.id, l3: l3.id };
      });
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.view.k *= 1.0;
        K.changed();
        K.render();
      });
      const shot = async name => {
        await pg.waitForTimeout(400);
        await pg.screenshot({ path: path.join(OUT, `fl11-${TAG}-${name}.png`), clip: { x: 100, y: 50, width: 880, height: 640 } });
      };
      // record what the plan draws: the strokes of the strip (colour, pen, opacity), the fonts of the texts
      await pg.evaluate(() => {
        const P2 = CanvasRenderingContext2D.prototype;
        if (!P2.__fl11) {
          P2.__fl11 = true;
          window.__rec = { strokes: [], texts: [] };
          const st = P2.stroke, ft = P2.fillText;
          P2.stroke = function (...a) {
            if (/^#ff8a00$/i.test(this.strokeStyle)) window.__rec.strokes.push({ w: this.lineWidth, a: this.globalAlpha, c: this.strokeStyle });
            return st.apply(this, a);
          };
        }
        const hookText = c => {
          if (!c || c.__fl11t) return;
          c.__fl11t = true;
          const ft = c.fillText;
          c.fillText = function (t, ...a) {
            if (/^(LED|подвод)/.test(t)) window.__rec.texts.push({ t, f: this.font });
            return ft.call(this, t, ...a);
          };
        };
        hookText(document.getElementById('cv').getContext('2d'));
        window.__hookText = hookText;
        window.__rec.strokes.length = 0;
        window.__kontur.changed();
        window.__kontur.render();
      });
      const rec1 = await pg.evaluate(() => window.__rec);
      if (!SNAP) {
        ok(rec1.strokes.some(x => x.w >= 3 && x.a === 1), 'the strip: pure #ff8a00, pen >= 3 px, no opacity: ' + JSON.stringify(rec1.strokes.slice(0, 3)));
        ok(rec1.texts.length && rec1.texts.every(x => /bold/.test(x.f) && !/italic/.test(x.f)), 'plan captions bold, upright: ' + JSON.stringify(rec1.texts.slice(0, 2)));
      }
      await shot('plan');
      // zoomed on the niche strip
      await pg.evaluate(() => {
        const K = window.__kontur;
        const e = K.S.ents.find(x => x.type === 'ledline');
        K.zoomToEnts([e, K.S.ents.find(x => x.type === 'wniche')]);
        K.view.k *= 0.5;
        K.changed();
        K.render();
      });
      await shot('plan-niche');
      if (!SNAP) {
        const bx = await pg.evaluate(() => {
          const K = window.__kontur;
          const out = [];
          for (const e of K.S.ents.filter(x => x.type === 'ledline' && x.src != null)) {
            const L = K.ledCallout(e);
            const o = K.S.ents.find(x => x.id === e.src);
            const nb = K.XT[o.type].labelBox ? K.XT[o.type].labelBox(o) : null;
            out.push({ box: L.box, nb });
          }
          return out;
        });
        const niche = bx.find(x => x.nb);
        ok(niche, 'the niche caption has a box');
        const a = niche.box, c = niche.nb;
        ok(a.x1 < c.x0 || c.x1 < a.x0 || a.y1 < c.y0 || c.y1 < a.y0, 'LED callout and niche caption do not overlap: ' + JSON.stringify(niche));
      }
      // a sheet with two plan viewports of the scene (1:25 and 1:50)
      const png = await pg.evaluate(() => {
        const K = window.__kontur;
        const sh = K.addSheet('LED');
        K.addPlanVp(sh, { x: 10, y: 20, w: 200, h: 160, scale: 25, title: 'План 1:25' });
        K.addPlanVp(sh, { x: 220, y: 20, w: 200, h: 160, scale: 50, title: 'План 1:50' });
        K.changed();
        return K.sheetCanvas(sh, 3).toDataURL('image/png');
      });
      fs.writeFileSync(path.join(OUT, `fl11-${TAG}-sheet.png`), Buffer.from(png.split(',')[1], 'base64'));
      if (!SNAP) {
        // the feed point is a snap port; the visibility of the symbol: «видно / тускло / нет»
        const res = await pg.evaluate(ids => {
          const K = window.__kontur;
          const out = {};
          const e1 = K.S.ents.find(x => x.id === ids.l1);
          const f = K.ledFeed(e1);
          out.feed = f && { x: f.p.x, y: f.p.y, z: f.z };
          out.port = K.snapHooks.ports(f.p, 60).filter(q => /подвод/.test(q.n || '')).length;
          const ink = () => {
            const cv = document.getElementById('cv'),
              c = cv.getContext('2d');
            const d = c.getImageData(0, 0, cv.width, cv.height).data;
            let s = 0;
            for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
            return s;
          };
          for (const st of ['on', 'dim', 'off']) {
            K.S.x.ovl = { led: st, len: st };
            K.changed();
            K.render();
            out['ink_' + st] = ink();
          }
          delete K.S.x.ovl;
          K.changed();
          K.render();
          return out;
        }, info);
        ok(res.feed && res.port >= 1, 'feed point is a port: ' + JSON.stringify(res));
        ok(res.ink_on !== res.ink_off && res.ink_dim !== res.ink_on && res.ink_dim !== res.ink_off, 'three states: ' + JSON.stringify(res));
        ok(!errs.length, 'page errors: ' + errs.join('; '));
      }
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
