// fv1, in a real browser (playwright): (1) a scene like the owner's — a box with a «Плита потолка» under the level's ceiling mark, a gable roof
// and a finished ceiling; «Потолок» with all three switches off (counter «скрыто 4 из 4»: since fw1 «Скрыть всё» takes the fourth switch, «Ригели», too) leaves nothing over the room, the floor stays, a click
// through the place of the hidden slab does not select it; pictures tests/out/fv1-top-before.png (all shown), fv1-top-hidden.png.
// (2) the drop-down menus of the bar over the 3D («Слои», «Вид», «Потолок», «Показ») with the right panel open at 1366, 1100 and 390 px:
// every corner and the centre of an open menu hit the menu itself (nothing covers it), the menu lies inside the window and, on a wide
// window, to the left of the panel; pictures fv1-menu-<width>-show.png, fv1-menu-<width>-top.png.
// Env FV1_DIST=<dir> shoots an older build («before») with prefix FV1_PREFIX and without the checks. @timeout 900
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
    const DIST = process.env.FV1_DIST || path.join(ROOT, 'dist');
    const PRE = process.env.FV1_PREFIX || 'fv1';
    const CHECK = !process.env.FV1_DIST;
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
          return r.fulfill({
            body: fs.readFileSync(path.join(THREE_DIR, m[1])),
            contentType: 'application/javascript'
          });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      return pg;
    };
    // the scene: a 7 × 4 m box (walls 2700), a low ceiling slab (top 2500 < 2640), a gable roof, a gkl ceiling
    const scene = pg =>
      pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.S.x.top = {};
        K.S.ceil = 2700;
        const wt = K.S.wtypes[0].id;
        const pts = [K.P(0, 0), K.P(7000, 0), K.P(7000, 4000), K.P(0, 4000)];
        for (let i = 0; i < 4; i++)
          K.addEnt({ type: 'wall', a: pts[i], b: pts[(i + 1) % 4], th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
        const poly = () => pts.map(p => K.P(p.x, p.y));
        K.S.__ids = {
          floor: K.addEnt({ type: 'slab', pts: poly(), th: 200, z: -60, layer: 'Перекрытия' }).id,
          slab: K.addEnt({ type: 'slab', pts: poly(), th: 200, z: 2500, role: 'ceil', name: 'Плита потолка', layer: 'Перекрытия' }).id,
          roof: K.addEnt({ type: 'roof', pts: poly(), kind: 'gable', slope: 30, ridge: 'along', ov: 400, th: 200, z: 2700, col: '#7b3f32', gcol: '#e4dfd5', layer: 'Кровля' }).id,
          ceil: K.addEnt({ type: 'ceil', kind: 'gkl', pts: poly(), z: 2300, gap: 200, sys: 'П112', layers: 1, sheet: 'ГКЛ', stepB: 1000, stepC: 500, stepH: 900, layer: 'Потолки' }).id
        };
        K.changed();
        K.setView('3d');
      });
    const idle = pg =>
      pg.waitForFunction(() => window.__kontur.V3.inited && window.__kontur.V3.objs.size > 3, null, { timeout: 90000 }).then(() => pg.waitForTimeout(2500));
    const visibleTypes = pg =>
      pg.evaluate(() => {
        const K = window.__kontur,
          ids = K.S.__ids,
          out = {};
        for (const [k, id] of Object.entries(ids)) {
          const o = K.V3.objs.get(id);
          let v = !!o;
          for (let p = o && o.obj; p; p = p.parent) if (p.visible === false) v = false;
          out[k] = v;
        }
        return out;
      });
    const clickTop = async (pg, kind) => {
      await pg.click('#v3top');
      await pg.click(`button[data-top="${kind}"]`);
      await pg.waitForTimeout(2500);
      await pg.keyboard.press('Escape');
      await pg.waitForTimeout(800);
    };

    /* ---- (1) the scene ---- */
    {
      const pg = await open(1366, 800);
      await scene(pg);
      await idle(pg);
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.V3.ctl.target.set(3500, 2000, 1500);
        K.V3.cam.position.set(12500, -6500, 8500);
        K.V3.ctl.update && K.V3.ctl.update();
        K.req3();
      });
      await pg.waitForTimeout(2500);
      await pg.screenshot({ path: path.join(OUT, `${PRE}-top-before.png`) });
      await clickTop(pg, 'all'); // «Скрыть всё»
      await pg.waitForTimeout(1500);
      await pg.screenshot({ path: path.join(OUT, `${PRE}-top-hidden.png`) });
      const vis = await visibleTypes(pg);
      const label = await pg.evaluate(() => document.querySelector('#v3top').textContent.trim());
      if (CHECK) {
        ok(/скрыто 4 из 4/.test(label), 'counter: ' + label);
        ok(!vis.roof && !vis.ceil && !vis.slab, 'nothing over the room is visible: ' + JSON.stringify(vis));
        ok(vis.floor, 'the floor slab stays');
        // a click on the place of the hidden slab selects nothing of what is hidden
        const pt = await pg.evaluate(() => {
          const K = window.__kontur;
          const v = new THREE.Vector3(3500, 2000, 2500).project(K.V3.cam);
          const r = K.V3.r.domElement.getBoundingClientRect();
          return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
        });
        await pg.mouse.click(pt.x, pt.y);
        await pg.waitForTimeout(800);
        const sel = await pg.evaluate(() => [...window.__kontur.S.sel]);
        const ids = await pg.evaluate(() => window.__kontur.S.__ids);
        for (const k of ['roof', 'ceil', 'slab']) ok(!sel.includes(ids[k]), `hidden ${k} is not selected by a click`);
        // the switches work one by one: «Перекрытие» back — the slab is back, the roof and the ceiling stay hidden
        await clickTop(pg, 'slab');
        const v2 = await visibleTypes(pg);
        ok(v2.slab && !v2.roof && !v2.ceil, 'slab switch alone: ' + JSON.stringify(v2));
        ok(pg.__errs.length === 0, 'page errors: ' + pg.__errs.join('; '));
      }
      await pg.context().close();
    }

    /* ---- (2) the menus over the 3D with the right panel open ---- */
    const press = async (pg, sel) => {
      await pg.evaluate(s => document.querySelector(s).click(), sel);
      await pg.waitForTimeout(400);
    };
    const settle = pg =>
      pg.evaluate(async () => {
        const t0 = Date.now();
        while (Date.now() - t0 < 15000) {
          const busy = [...document.querySelectorAll('#v3bar .v3menu, #lswPop')].some(m => m.getAnimations().length || m.classList.contains('rv-closing'));
          if (!busy) return;
          await new Promise(r => setTimeout(r, 100));
        }
      });
    const closeMenus = async pg => {
      await pg.keyboard.press('Escape');
      await pg.evaluate(() => document.querySelectorAll('#lswPop').forEach(m => (m.hidden = true)));
      await settle(pg);
    };
    for (const [W, H] of [[1366, 800], [1100, 800], [390, 800]]) {
      const pg = await open(W, H);
      await scene(pg);
      await idle(pg);
      await press(pg, '#sideTog'); // the right panel
      await pg.waitForTimeout(1500);
      const side = await pg.evaluate(() => {
        const s = document.querySelector('#side'),
          r = s.getBoundingClientRect();
        return { left: r.left, right: r.right, open: getComputedStyle(s).visibility !== 'hidden' };
      });
      ok(side.open, `${W}: the right panel is open`);
      if (W < 500) await press(pg, '#v3bar .fbpbtn'); // on a phone the bar opens as a sheet
      const names = await pg.evaluate(() => [...document.querySelectorAll('#v3bar .v3g, #v3bar .lswbtn')].map((b, i) => [i, b.textContent.trim()]));
      for (const [i, name] of names) {
        const kind = /Слои/.test(name) ? 'layers' : /Вид/.test(name) ? 'view' : /Потолок/.test(name) ? 'top' : /Показ/.test(name) ? 'show' : 'other';
        await pg.evaluate(idx => document.querySelectorAll('#v3bar .v3g, #v3bar .lswbtn')[idx].click(), i);
        await pg.waitForTimeout(500);
        await settle(pg);
        const res = await pg.evaluate(idx => {
          const btn = document.querySelectorAll('#v3bar .v3g, #v3bar .lswbtn')[idx];
          const m = btn.classList.contains('lswbtn') ? document.querySelector('#lswPop') : btn.nextElementSibling;
          if (!m || m.hidden) return { shown: false };
          const r = m.getBoundingClientRect();
          const inset = 14;
          const pts = [
            [r.left + inset, r.top + inset],
            [r.right - inset, r.top + inset],
            [r.left + inset, r.bottom - inset],
            [r.right - inset, r.bottom - inset],
            [(r.left + r.right) / 2, (r.top + r.bottom) / 2]
          ];
          const bad = pts.filter(p => {
            const e = document.elementFromPoint(p[0], p[1]);
            return !(e && m.contains(e));
          }).length;
          return { shown: true, r: [r.left, r.top, r.right, r.bottom].map(Math.round), bad, vw: innerWidth, vh: innerHeight };
        }, i);
        if (CHECK) {
          ok(res.shown, `${W} ${name}: the menu opens`);
          ok(res.bad === 0, `${W} ${name}: ${res.bad} of 5 points of the menu are covered (rect ${res.r})`);
          ok(res.r[0] >= 0 && res.r[2] <= res.vw, `${W} ${name}: the menu is inside the window (${res.r})`);
          if (W >= 900 && side.open) ok(res.r[2] <= side.left + 1, `${W} ${name}: the menu is not over the side panel (right ${res.r[2]} > ${side.left})`);
        }
        if (kind === 'show' || kind === 'top') await pg.screenshot({ path: path.join(OUT, `${PRE}-menu-${W}-${kind}.png`) });
        await closeMenus(pg);
      }
      if (CHECK) ok(pg.__errs.length === 0, 'page errors: ' + pg.__errs.join('; '));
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
