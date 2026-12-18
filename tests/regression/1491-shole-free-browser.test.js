// «Отверстие в плите» of a free shape in a real browser (playwright), with the real mouse and keyboard: the button «Свободный контур» of the
// command bar, the outline by clicks — a segment by a typed length, an arc («Д»), a segment again, Enter closes it; editing by the grips:
// the menu of an edge grip bends an edge into an arc and straightens it, Ctrl+click on an edge adds a vertex, a drag moves it, Ctrl+click on
// a vertex removes it. The slab is cut in 3D (the mesh is a closed solid of the area of the slab without the openings), the plan shows the
// outline, a self-crossing outline is dashed and gives a warning; a round and a rectangular opening stand next to it as before.
// Pictures tests/out/op1-plan-drawing.png, op1-grip-menu.png, op1-plan-grips.png, op1-plan.png, op1-3d-above.png, op1-3d-below.png, op1-section.png.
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
      const pg = await (await b.newContext({ viewport: { width: 1300, height: 850 } })).newPage();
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
      await pg.waitForTimeout(800);

      /* ---- the scene: a box of walls 8 × 6 m and its floor slab ---- */
      const ids = await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        K.S.x.lv = null;
        K.S.x.rl = [];
        K.S.ceil = 2700;
        const wt = K.S.wtypes[0].id;
        const c = [K.P(0, 0), K.P(8000, 0), K.P(8000, 6000), K.P(0, 6000)];
        for (let i = 0; i < 4; i++)
          K.addEnt({ type: 'wall', a: c[i], b: c[(i + 1) % 4], th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
        const lv = K.LV().list[0];
        const slab = K.addEnt({
          type: 'slab',
          pts: [K.P(-100, -100), K.P(8100, -100), K.P(8100, 6100), K.P(-100, 6100)],
          th: lv.slab,
          z: lv.top,
          layer: 'Перекрытия'
        });
        // openings of an older project: round and rectangular
        const rnd = K.addEnt({ type: 'shole', shape: 'round', d: 300, w: 300, h: 300, rot: 0, p: K.P(6800, 5000), sleeve: true, fire: false, layer: 'Отверстия и проходки' });
        const rect = K.addEnt({ type: 'shole', shape: 'rect', d: 110, w: 900, h: 500, rot: 0, p: K.P(6600, 900), sleeve: false, fire: false, layer: 'Отверстия и проходки' });
        K.setView('plan');
        K.view.x = 4000;
        K.view.y = 3000;
        K.view.k = 0.075;
        K.view.a = 0;
        K.S.sel = new Set();
        K.changed();
        return { slab: slab.id, rnd: rnd.id, rect: rect.id, th: lv.slab, top: lv.top };
      });
      const scr = (x, y) =>
        pg.evaluate(
          ([x, y]) => {
            const K = window.__kontur;
            const s = K.w2s({ x, y });
            const r = document.getElementById('cv').getBoundingClientRect();
            return [r.left + s.x, r.top + s.y];
          },
          [x, y]
        );
      const click = async (x, y, o) => {
        const [sx, sy] = await scr(x, y);
        await pg.mouse.move(sx - 6, sy - 4);
        await pg.mouse.move(sx, sy, { steps: 3 });
        await pg.waitForTimeout(120);
        await pg.mouse.click(sx, sy, o);
        await pg.waitForTimeout(150);
      };
      const type = async s => {
        await pg.focus('#cin');
        await pg.fill('#cin', s);
        await pg.keyboard.press('Enter');
        await pg.waitForTimeout(150);
      };
      const cmdName = () => pg.evaluate(() => (window.__kontur.commandsState.cmd || {}).name || null);
      const holes = () =>
        pg.evaluate(() => JSON.parse(JSON.stringify(window.__kontur.S.ents.filter(e => e.type === 'shole'))));
      const free = async () => (await holes()).filter(e => e.shape === 'free');
      const area = id =>
        pg.evaluate(id => {
          const K = window.__kontur;
          const e = K.S.ents.find(x => x.id === id);
          return +K.XT.shole.group(e).match(/([\d.]+) м²/)[1];
        }, id);

      /* ---- 1. the command: «Свободный контур» on the bar, the outline by the mouse ---- */
      await pg.evaluate(() => window.__kontur.startCmd('shole'));
      await pg.waitForTimeout(300);
      const bar = await pg.$$eval('#cmdBar button', bs => bs.map(x => x.textContent.trim()));
      ok(bar.join('|') === 'Круглое|Прямоугольное|Свободный контур', 'the bar of the shapes: ' + bar.join('|'));
      await pg.click('#cmdBar button:has-text("Свободный контур")');
      await pg.waitForTimeout(200);
      ok(/свободный контур: первая точка/.test(await pg.textContent('#prompt')), 'prompt: ' + (await pg.textContent('#prompt')));
      await click(1500, 1500);
      ok(await pg.evaluate(() => document.getElementById('cmdBar').hidden), 'the bar is hidden while the outline is drawn');
      // the second point by a typed length along the cursor: 3000 to the right
      {
        const [sx, sy] = await scr(3600, 1500);
        await pg.mouse.move(sx, sy, { steps: 4 });
        await pg.waitForTimeout(150);
        await type('3000');
      }
      // an arc from the end of the segment (tangent to it), then a segment again
      await type('д');
      ok(/Конец дуги/.test(await pg.textContent('#prompt')), 'arc mode: ' + (await pg.textContent('#prompt')));
      await click(4500, 3500);
      await type('отрезок');
      await click(1500, 3500);
      {
        const [sx, sy] = await scr(1500, 2600);
        await pg.mouse.move(sx, sy, { steps: 4 });
        await pg.waitForTimeout(200);
      }
      await pg.screenshot({ path: path.join(OUT, 'op1-plan-drawing.png') });
      // Enter closes the outline
      await pg.focus('#cin');
      await pg.keyboard.press('Enter');
      await pg.waitForTimeout(300);
      let F = await free();
      ok(F.length === 1 && F[0].pts.length === 4, 'the free opening is made: ' + JSON.stringify(F));
      const fid = F[0].id;
      const P0 = F[0].pts;
      ok(
        [
          [1500, 1500],
          [4500, 1500],
          [4500, 3500],
          [1500, 3500]
        ].every(([x, y], i) => Math.abs(P0[i].x - x) < 40 && Math.abs(P0[i].y - y) < 40),
        'the points (the second by the typed length 3000): ' + JSON.stringify(P0)
      );
      ok(Math.abs(P0[1].x - P0[0].x - 3000) < 1 && Math.abs(P0[1].y - P0[0].y) < 1, 'the typed length is exact: ' + JSON.stringify(P0.slice(0, 2)));
      ok(F[0].b && Math.abs(F[0].b[1] - 1) < 0.05 && !F[0].b[0] && !F[0].b[2] && !F[0].b[3], 'the arc is a half circle: ' + JSON.stringify(F[0].b));
      const a0 = await area(fid);
      const want0 = (3000 * (P0[2].y - P0[1].y) + (Math.PI * ((P0[2].y - P0[1].y) / 2) ** 2) / 2) / 1e6;
      ok(Math.abs(a0 - want0) < 0.03, 'area: rectangle + half circle = ' + want0.toFixed(2) + ', got ' + a0);
      ok((await cmdName()) === 'shole', 'the command goes on with the next outline');
      await pg.keyboard.press('Escape');
      await pg.waitForTimeout(200);
      ok((await cmdName()) === null, 'Esc ends the command');

      /* ---- 2. the slab: its area is the outline without the openings; the plan ---- */
      const slabInfo = () =>
        pg.evaluate(id => {
          const K = window.__kontur;
          const e = K.S.ents.find(x => x.id === id);
          let q = 0;
          K.XT.slab.spec(e, (s, k, d, f) => {
            const r = { q: 0, ids: [] };
            f(r);
            q += r.q;
          });
          return { q, holes: K.XT.slab.k3(e)[3].length, panel: K.XT.slab.panel(e) };
        }, ids.slab);
      let SI = await slabInfo();
      const gross = 8.2 * 6.2,
        oldHoles = (Math.PI * 0.3 * 0.3) / 4 + 0.9 * 0.5;
      ok(SI.holes === 3, 'three openings cut the slab: ' + SI.holes);
      ok(Math.abs(SI.q - (gross - oldHoles - want0)) < 0.01, 'slab area = outline − openings: ' + SI.q + ' / ' + (gross - oldHoles - want0));
      ok(/отверстия/.test(SI.panel) && /Объём/.test(SI.panel), 'the panel of the slab shows the openings and the volume');
      await pg.screenshot({ path: path.join(OUT, 'op1-plan.png') });

      /* ---- 3. editing by the grips ---- */
      await pg.evaluate(id => {
        const K = window.__kontur;
        K.S.sel = new Set([id]);
        K.changed();
      }, fid);
      await pg.waitForTimeout(300);
      const cur = async () => (await free()).find(e => e.id === fid);
      const menuAt = async (x, y) => {
        const [sx, sy] = await scr(x, y);
        await pg.mouse.move(sx - 5, sy - 3);
        await pg.mouse.move(sx, sy, { steps: 3 });
        await pg.waitForTimeout(200);
        await pg.mouse.click(sx, sy, { button: 'right' });
        await pg.waitForTimeout(250);
        return pg.$$eval('#ctxmenu button', bs => bs.map(x => x.dataset.x));
      };
      // the menu of the bottom edge: «Дуга» bends it through the next point
      let items = await menuAt(3000, P0[0].y);
      ok(items.includes('varc') && items.includes('vadde') && !items.includes('vline'), 'menu of a straight edge: ' + items);
      await pg.screenshot({ path: path.join(OUT, 'op1-grip-menu.png') });
      await pg.click('#ctxmenu button[data-x="varc"]');
      await pg.waitForTimeout(200);
      ok((await cmdName()) === 'grip' && /ДУГА/.test(await pg.textContent('#prompt')), 'the edge is being bent: ' + (await pg.textContent('#prompt')));
      await click(3000, P0[0].y - 500);
      let E = await cur();
      ok((await cmdName()) === null && E.b[0] > 0.2 && E.b[0] < 0.5, 'the bottom edge is an arc now (sag 500 on a chord 3000): ' + JSON.stringify(E.b));
      const a1 = await area(fid);
      ok(a1 > a0 + 0.9 && a1 < a0 + 1.2, 'the arc adds a segment of about 1 m²: ' + a0 + ' → ' + a1);
      await pg.screenshot({ path: path.join(OUT, 'op1-plan-grips.png') });
      // the menu of the arc: «Выпрямить»
      items = await menuAt(3000, P0[0].y - 500);
      ok(items.includes('varc') && items.includes('vline'), 'menu of an arc edge: ' + items);
      await pg.click('#ctxmenu button[data-x="vline"]');
      await pg.waitForTimeout(200);
      E = await cur();
      ok(E.b[0] === 0 && Math.abs((await area(fid)) - a0) < 0.011, 'straight again: ' + JSON.stringify(E.b));
      // Ctrl+click on the top edge adds a vertex; a drag pulls it out
      {
        const [sx, sy] = await scr(3000, P0[2].y);
        await pg.mouse.move(sx - 5, sy - 3);
        await pg.mouse.move(sx, sy, { steps: 3 });
        await pg.waitForTimeout(200);
        await pg.keyboard.down('Control');
        await pg.mouse.click(sx, sy);
        await pg.keyboard.up('Control');
        await pg.waitForTimeout(250);
      }
      E = await cur();
      ok(E.pts.length === 5 && E.b.length === 5 && Math.abs(E.pts[3].x - 3000) < 40, 'a vertex on the top edge: ' + JSON.stringify(E.pts));
      ok(Math.abs(E.b[1] - 1) < 0.05 && E.b[2] === 0 && E.b[3] === 0, 'the bulges stay with their edges: ' + JSON.stringify(E.b));
      {
        const [sx, sy] = await scr(E.pts[3].x, E.pts[3].y);
        const [tx, ty] = await scr(3000, 4300);
        await pg.mouse.move(sx - 5, sy - 3);
        await pg.mouse.move(sx, sy, { steps: 3 });
        await pg.waitForTimeout(200);
        await pg.mouse.down();
        await pg.mouse.move(sx, sy - 30, { steps: 4 });
        await pg.mouse.move(tx, ty, { steps: 8 });
        await pg.waitForTimeout(150);
        await pg.mouse.up();
        await pg.waitForTimeout(250);
      }
      E = await cur();
      ok(Math.abs(E.pts[3].y - 4300) < 60, 'the new vertex is dragged out: ' + JSON.stringify(E.pts[3]));
      const a2 = await area(fid);
      ok(a2 > a0 + 0.9, 'the outline grew: ' + a0 + ' → ' + a2);
      // Ctrl+click on a vertex removes it, and back by Undo
      {
        const [sx, sy] = await scr(E.pts[3].x, E.pts[3].y);
        await pg.mouse.move(sx - 5, sy - 3);
        await pg.mouse.move(sx, sy, { steps: 3 });
        await pg.waitForTimeout(200);
        await pg.keyboard.down('Control');
        await pg.mouse.click(sx, sy);
        await pg.keyboard.up('Control');
        await pg.waitForTimeout(250);
      }
      E = await cur();
      ok(E.pts.length === 4 && Math.abs((await area(fid)) - a0) < 0.011, 'the vertex is removed: ' + E.pts.length);
      await pg.keyboard.press('Control+z');
      await pg.waitForTimeout(300);
      E = await cur();
      ok(E.pts.length === 5 && Math.abs((await area(fid)) - a2) < 0.011, 'Undo brings it back: ' + E.pts.length);

      /* ---- 4. a self-crossing outline: dashed on the plan, a warning, it cuts nothing ---- */
      const bow = await pg.evaluate(() => {
        const K = window.__kontur;
        const e = K.addEnt({
          type: 'shole',
          shape: 'free',
          pts: [K.P(900, 4300), K.P(2100, 5300), K.P(2100, 4300), K.P(900, 5300)],
          sleeve: false,
          fire: false,
          layer: 'Отверстия и проходки'
        });
        K.S.sel = new Set();
        K.changed();
        return { id: e.id, iss: K.validate().filter(i => i.id === e.id).map(i => i.lvl + ':' + i.msg) };
      });
      ok(bow.iss.some(s => /^warn:.*пересекает сам себя/.test(s)), 'warning of a self-crossing outline: ' + bow.iss);
      SI = await slabInfo();
      ok(SI.holes === 3 && Math.abs(SI.q - (gross - oldHoles - a2)) < 0.02, 'it cuts nothing: ' + JSON.stringify([SI.holes, SI.q]));
      await pg.waitForTimeout(300);
      await pg.screenshot({ path: path.join(OUT, 'op1-plan.png') });

      /* ---- 5. 3D: the slab is cut, the mesh is a closed solid ---- */
      await pg.evaluate(() => {
        const K = window.__kontur;
        for (const l of K.S.layers) if (l.name === 'Стены') l.on = true;
        K.changed();
        K.setView('3d');
      });
      await pg.waitForFunction(
        () => {
          const K = window.__kontur;
          return K.V3.objs && K.V3.objs.size > 3 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
        },
        null,
        { timeout: 240000 }
      );
      await pg.waitForTimeout(4000);
      const solid = await pg.evaluate(id => {
        const K = window.__kontur;
        const o = K.V3.objs.get(id);
        let vol = 0,
          tris = 0;
        const V = new Map();
        const walk = m => {
          if (m.isMesh && m.geometry && m.geometry.attributes.position) {
            const p = m.geometry.attributes.position.array,
              ix = m.geometry.index ? m.geometry.index.array : null,
              n = ix ? ix.length : p.length / 3;
            const at = i => {
              const k = (ix ? ix[i] : i) * 3;
              return [p[k], p[k + 1], p[k + 2]];
            };
            const key = v => v.map(x => Math.round(x * 100) / 100).join(',');
            for (let i = 0; i + 2 < n; i += 3) {
              const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
              vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
              tris++;
              const k = [a, b, c].map(key);
              for (let j = 0; j < 3; j++) {
                if (k[j] === k[(j + 1) % 3]) continue;
                V.set(k[j], (V.get(k[j]) || 0) + 1);
                V.set(k[(j + 1) % 3], (V.get(k[(j + 1) % 3]) || 0) - 1);
              }
            }
          }
          for (const c of m.children || []) walk(c);
        };
        if (o) walk(o.obj);
        return { vol: Math.abs(vol), tris, open: [...V.values()].filter(x => x !== 0).length };
      }, ids.slab);
      ok(solid.tris > 100, 'the slab has a mesh: ' + JSON.stringify(solid));
      ok(solid.open === 0, 'the mesh of the cut slab is a closed surface: ' + JSON.stringify(solid));
      const wantVol = (gross - oldHoles - a2) * 1e6 * ids.th;
      ok(Math.abs(solid.vol - wantVol) / wantVol < 4e-3, 'volume of the mesh = (outline − openings) × thickness: ' + solid.vol + ' / ' + wantVol);
      const cam = (x, y, z, dist, az, el) =>
        pg.evaluate(
          ({ x, y, z, dist, az, el }) => {
            const K = window.__kontur,
              V3 = K.V3;
            const t = new THREE.Vector3(x, y, z);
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
        await pg.waitForTimeout(1500);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'op1-' + name + '.png'), timeout: 180000 });
      };
      await cam(3600, 2800, ids.top, 7500, -0.35, 0.95);
      await shot('3d-above');
      await cam(3600, 2800, ids.top - ids.th, 6500, -0.35, -0.75);
      await shot('3d-below');
      // the section across the free opening: the clipped 3D view
      await pg.evaluate(() => {
        const K = window.__kontur;
        const s = K.addEnt({ type: 'sect', a: K.P(-1500, 2500), b: K.P(9500, 2500), flip: false, name: 'А', layer: 'Аннотации' });
        K.S.x.clip = s.id;
        K.changed();
        K.req3();
      });
      await pg.waitForTimeout(3500);
      await cam(4000, 2500, ids.top - 100, 7000, 0, 0.12);
      await shot('section');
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
