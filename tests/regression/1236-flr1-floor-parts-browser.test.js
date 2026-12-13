// flr1: the floor constructor in a real browser (playwright, dist/kontur.html over http): the window «Конструктор пола» over the plan of a room, a dividing line
// drawn with the PLINE command (two points) and an arc line (the arc mode of PLINE), the covering of a part changed in the window (parquet, 12 mm higher: a
// transition profile), the plan, the 3D close-up of the joints, the specification rows. Pictures tests/out/flr1-{before-plan,window-plan,plan,3d-close,3d}.png.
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
    try {
      const pg = await (await b.newContext({ viewport: { width: 1366, height: 800 } })).newPage();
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
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.S.x.top = {};
        K.S.ceil = 2700;
        const wt = (K.S.wtypes.find(t => t.kind === 'knauf') || K.S.wtypes[0]).id;
        const pts = [K.P(0, 0), K.P(6000, 0), K.P(6000, 4000), K.P(0, 4000)];
        for (let i = 0; i < 4; i++) K.addEnt({ type: 'wall', a: pts[i], b: pts[(i + 1) % 4], th: 125, h: 2700, z: 0, wt, layer: 'Стены' });
        K.addEnt({ type: 'slab', pts: pts.map(p => K.P(p.x, p.y)), th: 200, z: -60, layer: 'Перекрытия' });
        const poly = K.roomPolyAt(K.P(3000, 2000));
        K.addFloorZ(poly, 'tile', K.P(3000, 2000));
        K.S.ents.find(e => e.type === 'floorz').cover = { mat: 'tile', pat: 'grid', size: '600x600' };
        K.changed();
        K.setView('plan');
        K.zoomExtents && K.zoomExtents();
      });
      await pg.waitForTimeout(1500);
      await pg.screenshot({ path: path.join(OUT, 'flr1-before-plan.png') });
      // the window
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.fpOpen(K.S.ents.find(e => e.type === 'floorz'));
      });
      await pg.waitForSelector('#fppop:not([hidden]) [data-fa="line"]');
      // the first line: through the window button and the PLINE command (two clicks on the plan, Enter)
      await pg.click('#fppop [data-fa="line"]');
      await pg.evaluate(() => {
        const K = window.__kontur,
          c = K.commandsState.cmd;
        if (!c || c.name !== 'floorparts') throw new Error('no drawing command: ' + (c && c.name));
        c.onPoint(K.P(3000, -200));
        c.onPoint(K.P(3000, 4200));
        c.onEnter();
        if (!K.commandsState.cmd || K.commandsState.cmd.name !== 'floorparts') throw new Error('the command did not go on');
      });
      // the second line, an arc in the right part (arc mode of PLINE: the first segment, then «Д»)
      await pg.evaluate(() => {
        const K = window.__kontur,
          c = K.commandsState.cmd;
        c.onPoint(K.P(3000, 2000));
        c.onPoint(K.P(4200, 2000));
        c.onInput('д');
        c.onPoint(K.P(5000, 2800));
        c.onPoint(K.P(5000, 4200));
        c.onEnter();
      });
      let st = await pg.evaluate(() => {
        const K = window.__kontur,
          e = K.S.ents.find(x => x.type === 'floorz');
        K.endCmd && K.endCmd();
        return { cuts: e.parts.cuts.length, regs: K.fpRegions(e).regs.length, b: e.parts.cuts[1].b };
      });
      ok(st.cuts === 2 && st.regs === 3, 'cuts/regions ' + JSON.stringify(st));
      ok(st.b && st.b.some(x => Math.abs(x) > 1e-6), 'arc bulge kept');
      // the part 2 (right, upper by the numbering): the parquet, 12 mm higher, through the window controls
      await pg.evaluate(() => {
        window.__kontur.fpState.sel = 2;
      });
      await pg.click('#fppop [data-fa="reg"][data-n="3"]');
      await pg.click('#fppop [data-fa="reg"][data-n="2"]');
      await pg.selectOption('#fppop select[data-fp="mat"]', 'parquet');
      await pg.fill('#fppop input[data-fp="ffl"]', '12');
      await pg.dispatchEvent('#fppop input[data-fp="ffl"]', 'change');
      await pg.waitForTimeout(600);
      const info = await pg.evaluate(() => {
        const K = window.__kontur,
          e = K.S.ents.find(x => x.type === 'floorz'),
          I = K.fpInfo(e);
        return { sets: e.parts.sets.length, joints: I.joints.map(j => [j.cut, j.a, j.b, j.kind, Math.round(j.dz), Math.round(j.len)]), covers: I.Z.map(z => z.cover && z.cover.mat) };
      });
      ok(info.sets === 1 && info.covers[1] === 'parquet', 'part covering ' + JSON.stringify(info));
      ok(info.joints.some(j => j[3] === 'step' && j[4] === 12), 'step joint ' + JSON.stringify(info.joints));
      const txt = await pg.innerText('#fppop');
      ok(/Конструктор пола/.test(txt) && /Участок 2/.test(txt), 'window text');
      await pg.screenshot({ path: path.join(OUT, 'flr1-window-plan.png') });
      // the plan without the window, the specification
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.fpState.id = null;
        document.getElementById('fppop').hidden = true;
        K.changed();
      });
      await pg.waitForTimeout(800);
      await pg.screenshot({ path: path.join(OUT, 'flr1-plan.png') });
      const spec = await pg.evaluate(() => {
        const K = window.__kontur,
          e = K.S.ents.find(x => x.type === 'floorz'),
          rows = [];
        K.XT.floorz.spec(e, (sec, k, d, f) => {
          const r = { q: 0, ids: [] };
          f(r);
          rows.push(sec + ' | ' + d.name + ' | ' + r.q);
        });
        return rows;
      });
      ok(spec.some(r => /Полы: стыки и швы/.test(r)) && spec.some(r => /паркет/i.test(r)), 'spec rows: ' + spec.join(' ;; '));
      // 3D
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.setView('3d');
      });
      await pg.waitForFunction(() => window.__kontur.V3.inited && window.__kontur.V3.objs.size > 3, null, { timeout: 90000 });
      await pg.waitForTimeout(2500);
      const cam = (t, c) =>
        pg
          .evaluate(
            ([t, c]) => {
              const K = window.__kontur;
              K.V3.ctl.target.set(...t);
              K.V3.cam.position.set(...c);
              K.V3.ctl.update && K.V3.ctl.update();
              K.req3();
            },
            [t, c]
          )
          .then(() => pg.waitForTimeout(2500));
      await cam([3000, 2000, 0], [3000, -2600, 5200]);
      await pg.screenshot({ path: path.join(OUT, 'flr1-3d.png') });
      await cam([3000, 2000, 0], [2000, 800, 900]);
      await pg.screenshot({ path: path.join(OUT, 'flr1-3d-close.png') });
      ok(errs.length === 0, 'page errors: ' + errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
    process.exit(1);
  }
})();
