// 3D pictures of the pendant lights of the new model: the grid of all shades, of all suspensions (and a close view of the chain, the braided
// cord and the rod), clusters, bars, rings, linear bodies, «спутник» and «паук» chandeliers, a café scene (a bar counter and high tables).
// Pictures: tests/out/e421-*.png. The logic is test 420.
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
      const pg = await (await b.newContext({ viewport: { width: 1500, height: 1000 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1]))) return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const setup = () => pg.evaluate(() => { const K = window.__kontur; K.sample('flat'); K.S.ents = []; K.setView('3d'); });
      const clear = () => pg.evaluate(() => { window.__kontur.S.ents = []; });
      const put = async list => {
        await pg.evaluate(list => { const K = window.__kontur; for (const o of list) K.addEnt({ type: 'dev', rot: 0, z: 2700, group: 1, pw: 9, ...o }); K.changed(); }, list);
        await pg.waitForFunction(n => { const K = window.__kontur; return K.S.ents.every(e => e.type !== 'dev' || K.V3.objs.has(e.id)); }, null, { timeout: 60000, polling: 300 });
        await pg.waitForTimeout(1500);
      };
      const cam = async (p, t) => { await pg.evaluate(([p, t]) => { const K = window.__kontur; K.V3.cam.position.set(...p); K.V3.ctl.target.set(...t); K.V3.ctl.update(); }, [p, t]); await pg.waitForTimeout(1000); };
      const shot = async (name, h = 600) => { const bb = await (await pg.$('#v3')).boundingBox(); await pg.screenshot({ path: path.join(OUT, 'e421-' + name + '.png'), clip: { x: bb.x + 60, y: bb.y + 110, width: bb.width - 120, height: h } }); ok(fs.statSync(path.join(OUT, 'e421-' + name + '.png')).size > 5000, name); };
      const c = '#2b2f35';
      await setup();
      const forms = ['dome', 'cone', 'cylinder', 'sphere', 'globeClear', 'globeSmoke', 'bell', 'edison', 'rattan', 'fabCyl', 'fabCone', 'paper', 'industrial', 'plate', 'drop', 'tube'];
      for (let r = 0; r < 2; r++) {
        await clear();
        await put(forms.slice(r * 8, r * 8 + 8).map((f, i) => ({ kind: 'lpend', p: { x: i * 650, y: 0 }, lc: { shape: f, dia: 340, drop: 900, col: c, susp: 'wire' } })));
        await cam([2275, -5600, 1700], [2275, 0, 1950]);
        await shot('forms-' + (r + 1));
      }
      await clear();
      const SU = ['wire', 'textile', 'chain', 'rod', 'cable', 'rope', 'swag', 'leather'];
      await put(SU.map((s, i) => ({ kind: 'lpend', p: { x: i * 700 + (s === 'swag' ? 200 : 0), y: 0 }, lc: { shape: i % 2 ? 'cone' : 'dome', dia: 300, drop: s === 'rod' ? 500 : 800, col: c, susp: s, scol: s === 'textile' ? '#9c2b2b' : undefined, nsus: s === 'cable' || s === 'leather' ? 2 : undefined, pcol: '#d9c9a3' } })));
      await cam([2450, -5200, 1700], [2450, 0, 1950]);
      await shot('susp');
      await cam([1050, -2000, 2400], [1050, 0, 2200]);
      await shot('susp-close');
      await clear();
      await put([
        { kind: 'lpend', p: { x: 0, y: 0 }, lc: { shape: 'dome', arr: 'cluster', n: 3, dia: 220, drop: 1100, col: c, susp: 'wire' } },
        { kind: 'lpend', p: { x: 1300, y: 0 }, lc: { shape: 'sphere', arr: 'cluster', n: 5, dia: 200, drop: 1100, col: c, susp: 'textile', scol: '#222' } },
        { kind: 'lpend', p: { x: 2800, y: 0 }, lc: { shape: 'edison', arr: 'cluster', n: 7, dia: 100, drop: 1100, dh: 500, col: c, susp: 'textile', scol: '#8a1c1c' } },
        { kind: 'lpend', p: { x: 4600, y: 0 }, lc: { shape: 'cone', arr: 'bar', n: 4, dia: 240, drop: 800, col: c, susp: 'rod' } },
        { kind: 'lpend', p: { x: 6500, y: 0 }, lc: { shape: 'fabCyl', arr: 'row', n: 3, dia: 260, drop: 800, dh: 300, col: c, susp: 'chain' } }
      ]);
      await cam([3200, -6200, 1700], [3200, 0, 1950]);
      await shot('arrange-1');
      await clear();
      await put([
        { kind: 'lchand', p: { x: 0, y: 0 }, lc: { style: 'sputnik', arms: 9, dia: 900, drop: 700, col: '#c2a35a', susp: 'rod' } },
        { kind: 'lchand', p: { x: 1700, y: 0 }, lc: { style: 'spider', arms: 6, dia: 900, drop: 600, col: c, susp: 'wire', shape: 'edison' } },
        { kind: 'lchand', p: { x: 3400, y: 0 }, lc: { style: 'spider', arms: 5, dia: 900, drop: 600, dh: 500, col: c, susp: 'chain', shape: 'globeSmoke' } },
        { kind: 'lring', p: { x: 5000, y: 0 }, lc: { rings: 3, dia: 900, drop: 900, col: c, susp: 'cable', nsus: 3, dh: 130 } },
        { kind: 'lring', p: { x: 6700, y: 0 }, lc: { rings: 1, dia: 800, drop: 900, col: c, susp: 'cable', nsus: 1 } },
        { kind: 'lpendL', p: { x: 7700, y: 0 }, lc: { L: 1500, drop: 900, col: c, susp: 'cable', nsus: 3 } }
      ]);
      await cam([4200, -7400, 1700], [4200, 0, 1900]);
      await shot('arrange-2');
      // the café: a bar counter with a bar of three shades, two high tables with a rattan shade and a cluster of Edison lamps
      await clear();
      await pg.evaluate(() => {
        const K = window.__kontur;
        for (const [kind, x] of [['bar_cab', 0], ['bar_legs', -2600], ['bar_legs', 2600]]) K.addEnt({ type: 'kisland', kind, p: K.P(x, 0), rot: 0, cfg: {}, mods: null, layer: 'Кухня' });
      });
      await put([
        { kind: 'lpend', p: { x: 0, y: 0 }, lc: { shape: 'cone', arr: 'bar', n: 3, dia: 240, by: 'floor', low: 1900, col: c, susp: 'cable', nsus: 2, pcol: '#c9a46a' } },
        { kind: 'lpend', p: { x: -2600, y: 0 }, lc: { shape: 'rattan', dia: 420, by: 'floor', low: 1900, col: c, susp: 'rope' } },
        { kind: 'lpend', p: { x: 2600, y: 0 }, lc: { shape: 'edison', arr: 'cluster', n: 5, dia: 100, by: 'floor', low: 1850, dh: 400, col: c, susp: 'textile', scol: '#3a2a1a' } }
      ]);
      await cam([0, 7500, 1700], [0, 0, 1300]);
      await shot('cafe', 700);
      // the tables above are found by the height check: 800 mm over the counter, nothing to remark
      const rem = await pg.evaluate(() => { const K = window.__kontur; return K.validate ? JSON.stringify(K.validate()).includes('2100') : false; });
      ok(!rem, 'no passage remark over the counters');
      ok(errs.length === 0, 'page errors: ' + errs.join(' | '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack || err);
  }
})();
