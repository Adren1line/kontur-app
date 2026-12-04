// W9 in a real browser (playwright): the pipe command ТРУБА typed in the command line, the clicks of the user on the plan (a run on the screed, the last click on the inlet of the cistern), 3D
// close to the inlet with the installation cut open (the frame, the box and the walls hidden): TECE 9300000 (PEX Ø20, inlet on the left, framed wall), GROHE 38340001 (metal-plastic Ø16, inlet on
// the right, aerated concrete) and a PPR Ø25 pipe on TECE; pictures tests/out/w9-*.png; every pipe ends with a vertical piece at the height of the inlet and the elbow is drawn.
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
    for (const id of ['tece-768016', 'tece-768020', 'tece-9300000', 'tece-704020', 'tece-734516'])
      ok(
        fs.existsSync(path.join(DIST, 'models', id + '.kmb')),
        'dist/models/' + id + '.kmb is not built (npm run build)'
      );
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
      const pg = await (await b.newContext({ viewport: { width: 1500, height: 900 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({
            body: fs.readFileSync(path.join(THREE_DIR, m[1])),
            contentType: 'application/javascript'
          });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const scene = await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.addEnt({
          type: 'wall',
          a: K.P(-1500, 0),
          b: K.P(12000, 0),
          th: 100,
          h: 2700,
          z: 0,
          wt: 'wt_c111',
          layer: 'Стены'
        });
        K.addEnt({
          type: 'wall',
          a: K.P(-1500, 4000),
          b: K.P(12000, 4000),
          th: 200,
          h: 2700,
          z: 0,
          wt: 'wt_gb',
          layer: 'Стены'
        });
        const ws = K.S.ents.filter(e => e.type === 'wall');
        const mk = (w, x, y, inst, side) =>
          K.addEnt({
            type: 'fix',
            kind: 'wcinst',
            p: K.P(x, y),
            rot: 0,
            host: w.id,
            z: 0,
            cfg: { ...K.FIXK.wcinst.cfg(), mount: 'wall', inst, inSide: side, pan: 'roca-meridian-w' },
            layer: 'Сантехника'
          });
        const a = mk(ws[0], 1500, -50, 'tece-9300000', 'left');
        const c = mk(ws[1], 5500, 3900, 'grohe-38340001', 'right');
        const d = mk(ws[0], 9000, -50, 'tece-9300000', 'right');
        K.changed();
        const q = f => {
          const p = K.portsOf(f).find(x => x.s === 'hvs');
          return { x: p.p.x, y: p.p.y, z: p.z };
        };
        return { a: q(a), c: q(c), d: q(d) };
      });
      await pg.evaluate(() => window.__kontur.setWS('plumb'));
      const scr = (x, y) =>
        pg.evaluate(
          ({ x, y }) => {
            const K = window.__kontur,
              s = K.w2s({ x, y }),
              r = document.getElementById('cv').getBoundingClientRect();
            return { x: r.left + s.x, y: r.top + s.y };
          },
          { x, y }
        );
      const click = async p => {
        await pg.mouse.move(p.x - 30, p.y - 30);
        await pg.mouse.move(p.x, p.y);
        await pg.waitForTimeout(200);
        await pg.mouse.click(p.x, p.y);
        await pg.waitForTimeout(350);
      };
      // the user draws: ТРУБА, the menu «Чем рисовать» (material, diameter), the start click on the floor, the click on the inlet
      const draw = async (q, mat, d, dx) => {
        await pg.evaluate(
          ({ q }) => {
            const K = window.__kontur;
            K.setView('2d');
            K.view.k = 0.6;
            K.view.a = 0;
            K.view.x = q.x;
            K.view.y = q.y - 128;
            K.changed();
          },
          { q }
        );
        await pg.waitForTimeout(700);
        await pg.click('#cin');
        await pg.keyboard.type('ТРУБА');
        await pg.keyboard.press('Enter');
        await pg.waitForTimeout(300);
        await pg.selectOption('#ppMat', mat);
        await pg.selectOption('#ppD', String(d));
        await pg.click('#ppGo');
        await pg.waitForTimeout(300);
        await click(await scr(q.x + dx, q.y - 300));
        await click(await scr(q.x, q.y - 300));
        await click(await scr(q.x, q.y));
        await pg.waitForTimeout(300);
      };
      const PEX = 'PE-Xc (PEX) сшитый полиэтилен',
        MP = 'Металлопластик PE-Al-PE',
        PPR = 'PPR PN20 армированный';
      await draw(scene.a, PEX, 20, 300);
      await draw(scene.c, MP, 16, -300);
      await draw(scene.d, PPR, 25, -300);
      const pipes = await pg.evaluate(() =>
        window.__kontur.S.ents
          .filter(e => e.type === 'pipe')
          .map(e => ({ mat: e.mat, d: e.d, n: e.pts.length, z: e.pts.map(p => p.z) }))
      );
      ok(pipes.length === 3, 'three pipes drawn: ' + JSON.stringify(pipes));
      const want = [scene.a.z, scene.c.z, scene.d.z];
      pipes.forEach((p, i) =>
        ok(
          p.n === 4 && Math.abs(p.z[3] - want[i]) < 1,
          'the last point is at the height of the inlet: ' + JSON.stringify(p)
        )
      );
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
      await pg.waitForTimeout(6000);
      const parts = await pg.evaluate(() => {
        const out = new Set();
        for (const [, o] of window.__kontur.V3.objs)
          o.obj.traverse(m => {
            const p = m.userData && m.userData.part;
            if (p && /^TECE 7(680|685|34|67)|Угольник PPR|^PPR$|^Резьбовая вставка/.test(p)) out.add(p.replace(/:.*/, ''));
          });
        return [...out];
      });
      ok(parts.includes('TECE 768020') && parts.includes('TECE 768016'), 'the threaded elbows are drawn: ' + parts);
      ok(!parts.some(p => /^TECE 7685/.test(p)), 'no lugged wall elbow at the cistern inlets: ' + parts);
      // the PPR elbow with the thread is the model of the owner's pack (plumbing/pipe-fit.js: part «PPR» and the brass insert), not the parametric one
      ok(parts.includes('PPR') && parts.includes('Резьбовая вставка, латунь'), 'the PPR elbow model is drawn: ' + parts);
      ok(!parts.some(p => /Угольник PPR/.test(p)), 'no parametric PPR elbow where the model stands: ' + parts);
      const cam = (x, y, z, dist, az, el) =>
        pg.evaluate(
          ({ x, y, z, dist, az, el }) => {
            const K = window.__kontur,
              V3 = K.V3,
              t = new THREE.Vector3(x, y, z);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, dist);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { x, y, z, dist, az, el }
        );
      const shot = async name => {
        await pg.waitForTimeout(1200);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg
          .locator('[data-visual3d]')
          .screenshot({ path: path.join(OUT, 'w9-' + name + '.png'), timeout: 180000 });
      };
      // the installation as the user sees it, then cut open (walls, frame, box, bowl hidden)
      await cam(scene.a.x, scene.a.y, scene.a.z - 200, 1100, -0.5, 0.2);
      await shot('tece-closed');
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.x.cats3 = { gkl: 'off', finish: 'off', tape: 'off', ins: 'off', struct: 'off', frame: 'off', fix: 'off' };
        K.changed();
        K.req3 && K.req3();
      });
      await pg.waitForTimeout(3000);
      await pg.evaluate(() => {
        for (const [, o] of window.__kontur.V3.objs)
          o.obj.traverse(m => {
            const p = m.userData && m.userData.part;
            if (
              p &&
              /Короб|Рама TECE|Рама инст|Усиление|Пластины|Опоры|Шпильки|Гайки|Ревизион|Ножки|Унитаз|Сиденье|Крышка|Петли|Крепёж|Вода в чаше/.test(
                p
              )
            )
              m.visible = false;
          });
      });
      await cam(scene.a.x, scene.a.y, scene.a.z - 30, 350, -0.9, 0.2);
      await shot('tece-left-pex');
      await cam(scene.c.x, scene.c.y, scene.c.z - 30, 350, 0.9, 0.2);
      await shot('grohe-right-mp');
      await cam(scene.d.x, scene.d.y, scene.d.z - 30, 350, 0.9, 0.2);
      await shot('tece-right-ppr');
      ok(!errs.length, 'page errors: ' + errs.join('; '));
    } finally {
      await b.close();
      srv.close();
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
