// fw1, in a real browser (playwright): (1) a box whose walls are typed 3000 high under a «Плита потолка» (underside 2300): the walls go up to
// the slab — in the 3D model (no wall sticks out over the slab) and in the clipped 3D view (a section line); (2) the menu «Потолок» with four
// switches, «Ригели» hides the beams and leaves the columns and the walls, the counter and «Скрыть всё / показать всё» count it, a click through
// the place of a hidden beam selects nothing. Pictures tests/out/fw1-wall-3d.png, fw1-wall-section.png, fw1-top-menu.png, fw1-beams-shown.png,
// fw1-beams-hidden.png. Env FW1_DIST=<dir> shoots an older build («before») with prefix FW1_PREFIX and without the checks. @timeout 900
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
    const DIST = process.env.FW1_DIST || path.join(ROOT, 'dist');
    const PRE = process.env.FW1_PREFIX || 'fw1';
    const CHECK = !process.env.FW1_DIST;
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
    const open = async (w, h) => {
      const pg = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
      pg.__errs = [];
      pg.on('pageerror', e => pg.__errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r
          .request()
          .url()
          .match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    // a box 7 × 4 m: walls typed 3000, a ceiling slab (top 2500, underside 2300) over it; `beams` — two beams and a column instead of the slab
    const scene = (pg, beams) =>
      pg.evaluate(isBeams => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.S.x.top = {};
        K.S.x.clip = null;
        K.S.x.cut = { mode: 'off', h: 400 };
        K.S.ceil = 2700;
        const wt = K.S.wtypes[0].id;
        const pts = [K.P(0, 0), K.P(7000, 0), K.P(7000, 4000), K.P(0, 4000)];
        K.S.__ids = {};
        K.S.__ids.walls = [];
        for (let i = 0; i < 4; i++)
          K.S.__ids.walls.push(K.addEnt({ type: 'wall', a: pts[i], b: pts[(i + 1) % 4], th: 200, h: isBeams ? 2700 : 3000, z: 0, wt, layer: 'Стены' }).id);
        const poly = () => pts.map(p => K.P(p.x, p.y));
        K.addEnt({ type: 'slab', pts: poly(), th: 200, z: -60, layer: 'Перекрытия' });
        if (isBeams) {
          K.S.__ids.beams = [2000, 4500].map(x => K.addEnt({ type: 'beam', a: K.P(x, 100), b: K.P(x, 3900), w: 250, h: 400, zt: 2700, mat: 'rc', layer: 'Конструкции' }).id);
          K.S.__ids.col = K.addEnt({ type: 'col', p: K.P(3200, 2000), rot: 0, shape: 'rect', w: 300, d: 300, h: 2700, z: 0, mat: 'rc', layer: 'Конструкции' }).id;
        } else {
          K.S.__ids.slab = K.addEnt({ type: 'slab', pts: poly(), th: 200, z: 2500, role: 'ceil', name: 'Плита потолка', layer: 'Перекрытия' }).id;
        }
        K.changed();
        K.setView('3d');
      }, !!beams);
    const idle = pg =>
      pg.waitForFunction(() => window.__kontur.V3.inited && window.__kontur.V3.objs.size > 3, null, { timeout: 90000 }).then(() => pg.waitForTimeout(2500));
    const camera = (pg, t, c) =>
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
    const visible = (pg, id) =>
      pg.evaluate(i => {
        const o = window.__kontur.V3.objs.get(i);
        let v = !!o;
        for (let p = o && o.obj; p; p = p.parent) if (p.visible === false) v = false;
        return v;
      }, id);

    /* ---- (1) the walls under the slab: 3D and the clipped 3D view ---- */
    {
      const pg = await open(1366, 800);
      await scene(pg, false);
      await idle(pg);
      await camera(pg, [3500, 2000, 1500], [11000, -7000, 3200]);
      await pg.screenshot({ path: path.join(OUT, `${PRE}-wall-3d.png`) });
      const top = await pg.evaluate(() => {
        const K = window.__kontur;
        const z = [];
        for (const id of K.S.__ids.walls) {
          const o = K.V3.objs.get(id);
          let hi = -Infinity;
          const walk = m => {
            const g = m.geometry && m.geometry.attributes && m.geometry.attributes.position;
            if (g) for (let i = 2; i < g.array.length; i += 3) hi = Math.max(hi, g.array[i]);
            for (const c of m.children || []) walk(c);
          };
          if (o) walk(o.obj);
          z.push(Math.round(hi));
        }
        return { z, h: K.S.ents.filter(e => e.type === 'wall').map(e => e.h) };
      });
      // the section line across the box: the clipped 3D view
      await pg.evaluate(() => {
        const K = window.__kontur;
        const s = K.addEnt({ type: 'sect', a: K.P(-1500, 2000), b: K.P(8500, 2000), flip: false, name: 'А', layer: 'Аннотации' });
        K.S.x.clip = s.id;
        K.changed();
        K.req3();
      });
      await pg.waitForTimeout(3000);
      await camera(pg, [3500, 2000, 1400], [3500, -9000, 2600]);
      await pg.screenshot({ path: path.join(OUT, `${PRE}-wall-section.png`) });
      if (CHECK) {
        ok(top.h.every(h => h === 2300), 'the walls are 2300 high under the slab: ' + top.h);
        ok(top.z.every(z => Math.abs(z - 2300) < 2), 'the 3D model of every wall ends at the underside of the slab: ' + top.z);
        ok(pg.__errs.length === 0, 'page errors: ' + pg.__errs.join('; '));
      }
      await pg.context().close();
    }

    /* ---- (2) the menu «Потолок»: the fourth switch ---- */
    {
      const pg = await open(1366, 800);
      await scene(pg, true);
      await idle(pg);
      await camera(pg, [3500, 2000, 1200], [9500, -5500, 7500]);
      await pg.screenshot({ path: path.join(OUT, `${PRE}-beams-shown.png`) });
      if (CHECK) {
        const ids = await pg.evaluate(() => window.__kontur.S.__ids);
        await pg.click('#v3top');
        await pg.waitForTimeout(800);
        const items = await pg.evaluate(() => [...document.querySelectorAll('#v3gTop [data-top]')].map(x => [x.dataset.top, x.textContent.trim(), x.classList.contains('on')]));
        ok(JSON.stringify(items.map(i => i[1])) === JSON.stringify(['Крыша', 'Чистовой потолок', 'Перекрытие', 'Ригели', 'Скрыть всё / показать всё']), 'the menu: ' + JSON.stringify(items));
        await pg.screenshot({ path: path.join(OUT, `${PRE}-top-menu.png`) });
        await pg.click('button[data-top="beam"]');
        await pg.waitForTimeout(2500);
        await pg.keyboard.press('Escape');
        await pg.waitForTimeout(800);
        const label = await pg.evaluate(() => document.querySelector('#v3top').textContent.trim());
        ok(/скрыто 1 из 4/.test(label), 'counter: ' + label);
        for (const id of ids.beams) ok(!(await visible(pg, id)), 'the beam is hidden');
        ok(await visible(pg, ids.col), 'the column stays');
        for (const id of ids.walls) ok(await visible(pg, id), 'the walls stay');
        await pg.screenshot({ path: path.join(OUT, `${PRE}-beams-hidden.png`) });
        // a click through the place of a hidden beam selects nothing of it
        const pt = await pg.evaluate(() => {
          const K = window.__kontur;
          const v = new THREE.Vector3(2000, 2000, 2700).project(K.V3.cam);
          const r = K.V3.r.domElement.getBoundingClientRect();
          return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
        });
        await pg.mouse.click(pt.x, pt.y);
        await pg.waitForTimeout(800);
        const sel = await pg.evaluate(() => [...window.__kontur.S.sel]);
        for (const id of ids.beams) ok(!sel.includes(id), 'a hidden beam is not selected by a click');
        // «Скрыть всё» takes the fourth switch: 4 of 4; then «показать всё»
        await pg.click('#v3top');
        await pg.click('button[data-top="all"]');
        await pg.waitForTimeout(1500);
        let l2 = await pg.evaluate(() => document.querySelector('#v3top').textContent.trim());
        ok(/скрыто 4 из 4/.test(l2), 'counter after «Скрыть всё»: ' + l2);
        await pg.click('button[data-top="all"]');
        await pg.waitForTimeout(1500);
        l2 = await pg.evaluate(() => document.querySelector('#v3top').textContent.trim());
        ok(/^Потолок/.test(l2) && !/скрыто/.test(l2), 'counter after «показать всё»: ' + l2);
        for (const id of ids.beams) ok(await visible(pg, id), 'the beam is back');
        ok(pg.__errs.length === 0, 'page errors: ' + pg.__errs.join('; '));
      }
      await pg.context().close();
    }
    await b.close();
    srv.close();
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
    process.exit(1);
  }
})();
