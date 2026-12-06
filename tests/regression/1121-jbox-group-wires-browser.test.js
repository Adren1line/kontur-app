// fr3 in a real browser (playwright): cables from a junction box (it carries the group 4 of the moment it was placed) to consumers of the group 3 and the group 4,
// «Вид сетей»: every cable has the group, label and colour of its consumer; a colour set by hand (the field of the route, the window «Группы…») shows on the plan.
// Pictures tests/out/fr3-*.png. KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: the same steps on an old build (fr3-before-*.png).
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
    const ROOT = path.join(__dirname, '..', '..');
    const BEFORE = !!process.env.KONTUR_BEFORE;
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    const PRE = BEFORE ? 'fr3-before-' : 'fr3-';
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
      const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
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
      // the colours the plan strokes with (the wires are the only dashed / coloured lines we look for)
      await pg.evaluate(() => {
        const proto = CanvasRenderingContext2D.prototype,
          d = Object.getOwnPropertyDescriptor(proto, 'strokeStyle');
        window.__strokes = new Set();
        window.__rec = false;
        Object.defineProperty(proto, 'strokeStyle', {
          get: d.get,
          set(v) {
            if (window.__rec) window.__strokes.add(String(v));
            d.set.call(this, v);
          }
        });
      });
      const ids = await pg.evaluate(() => {
        const K = window.__kontur,
          P = K.P;
        K.sample('flat');
        K.S.ents.length = 0;
        K.S.elec.cur = 4;
        for (const [a, b] of [
          [P(0, 0), P(6000, 0)],
          [P(6000, 0), P(6000, 4000)],
          [P(6000, 4000), P(0, 4000)],
          [P(0, 4000), P(0, 0)]
        ])
          K.addEnt({ type: 'wall', a, b, th: 200, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
        const dev = (kind, x, y, group, z) => K.addEnt({ type: 'dev', kind, p: P(x, y), rot: 0, z, group, layer: 'Электрика' });
        const pn = dev('panel', 500, 100, null, 1500),
          jb = dev('jbox', 3000, 1800, 4, 2550),
          s3 = dev('sock1', 1000, 3700, 3, 300),
          s4 = dev('sock1', 5000, 3700, 4, 300),
          s3b = dev('sock1', 5600, 1200, 3, 300);
        K.changed();
        const draw = (a, b) => {
          K.startCmd('wire');
          const c = K.commandsState.cmd;
          c.onPoint(a.p);
          c.onPoint(b.p);
          c.onEnter();
          return K.S.ents[K.S.ents.length - 1];
        };
        const w = [draw(jb, s3), draw(jb, s4), draw(jb, s3b), draw(pn, jb)];
        K.changed();
        return { w: w.map(x => x.id), s3: s3.id };
      });
      const info = () =>
        pg.evaluate(ids => {
          const K = window.__kontur;
          return ids.w.map(id => {
            const w = K.byId(id);
            return { id, group: w.group, cable: w.cable, wc: w.wc || '' };
          });
        }, ids);
      const shot = async name => {
        await pg.evaluate(() => {
          window.__kontur.setView('plan');
          window.__kontur.zoomExtents();
          window.__kontur.render();
        });
        await pg.waitForTimeout(600);
        await pg.screenshot({ path: path.join(OUT, PRE + name + '.png') });
      };
      await pg.evaluate(() => { window.__kontur.setWS && window.__kontur.setWS('elec'); document.getElementById('bNV').click(); });
      const a = await info();
      console.log(PRE, JSON.stringify(a));
      if (!BEFORE) {
        ok(a[0].group === 3 && a[1].group === 4 && a[2].group === 3, 'groups by the consumer: ' + a.map(x => x.group));
        ok(a[3].group === 3, 'panel → box: ' + a[3].group);
      }
      await shot('1-groups');
      // a colour by hand: the field of the route
      await pg.evaluate(ids => {
        const K = window.__kontur;
        K.fieldSet(K.byId(ids.w[1]), 'wc', '#1a47c8');
        K.changed();
      }, ids);
      await pg.evaluate(() => {
        window.__strokes.clear();
        window.__rec = true;
        window.__kontur.render();
      });
      await pg.waitForTimeout(400);
      const st1 = await pg.evaluate(() => [...window.__strokes]);
      await pg.evaluate(() => (window.__rec = false));
      ok(st1.some(c => /1a47c8|rgba\(26, ?71, ?200/i.test(c)), 'the colour of the route is on the plan: ' + st1.join(' '));
      await shot('2-route-colour');
      // the window «Группы…»: the colour of the group 3 from the list
      await pg.evaluate(() => window.__kontur.openMEP('el'));
      await pg.waitForSelector('tr[data-g="3"] [data-wc]', { timeout: 20000 });
      await pg.selectOption('tr[data-g="3"] [data-wc]', '#d32f2f');
      await pg.evaluate(() => {
        window.__kontur.S.ents.length; // keep
        document.getElementById('mepdlg').hidden = true;
        window.__strokes.clear();
        window.__rec = true;
        window.__kontur.render();
      });
      await pg.waitForTimeout(400);
      const st2 = await pg.evaluate(() => [...window.__strokes]);
      await pg.evaluate(() => (window.__rec = false));
      ok(st2.some(c => /d32f2f|rgba\(211, ?47, ?47/i.test(c)), 'the colour of the group is on the plan: ' + st2.join(' '));
      await shot('3-group-colour');
      // the rebuild keeps both
      await pg.evaluate(() => window.__kontur.setWS && window.__kontur.setWS('elec'));
      const hasBtn = await pg.evaluate(() => !!document.getElementById('wsOptW'));
      if (hasBtn) {
        await pg.evaluate(() => document.getElementById('wsOptW').click());
        await pg.waitForTimeout(500);
        const g3 = await pg.evaluate(() => window.__kontur.S.elec.groups.find(g => g.n === 3).wc);
        ok(g3 === '#d32f2f', 'the colour of the group stays after the rebuild: ' + g3);
        await shot('4-rebuilt');
      }
      ok(!errs.length, 'page errors: ' + errs.join(' | '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
