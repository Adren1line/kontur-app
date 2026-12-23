// TASK-pc2 в браузере: каркас ГКЛ до и после подрозетников (стойки отошли от блока на три поста и от трубы с вертикальным блоком), блок на стойке под стыком,
// дренаж сквозь стойки с уклоном, фреон поперёк стены, широкий воздуховод в обрамлённом проёме, «Проверки» с кнопкой сдвига блока. Снимки shots/pc2-*.png.
// @timeout 900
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
    const OUT = path.join(ROOT, 'shots');
    fs.mkdirSync(OUT, { recursive: true });
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    ok(fs.existsSync(path.join(DIST, 'models', 'gp-ps-50x50.kmb')), 'dist/models/gp-ps-50x50.kmb is not built (npm run build)');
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
      const pg = await (await b.newContext({ viewport: { width: 1300, height: 820 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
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

      const info = await pg.evaluate(() => {
        const K = window.__kontur,
          P = K.P;
        K.sample('villa');
        K.S.ents.length = 0;
        K.S.x.lv = null;
        K.S.x.rl = [];
        K.S.x.clip = null;
        K.S.x.cats3 = {};
        K.S.x.cut = { mode: 'off', h: 400 };
        K.S.ceil = 2700;
        const T = (id, sys, prof, gap) => K.S.wtypes.push({ id, kind: 'knauf', sys, prof, step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, auto: true, ...(gap != null ? { gap } : {}) });
        T('pc2l', 'С625', 75, 0);
        T('pc2p', 'С111', 75);
        const add = e => {
          e.id = K.S.nextId++;
          K.S.ents.push(e);
          return e;
        };
        const W = (y, wt) => add({ type: 'wall', a: P(0, y), b: P(3600, y), th: 100, h: 2700, z: 0, wt, layer: 'Стены' });
        const w1 = W(0, 'pc2l'),
          w2 = W(3000, 'pc2p'),
          w3 = W(6000, 'pc2p'),
          w4 = W(9000, 'pc2p');
        K.syncWalls();
        for (const l of K.S.layers) l.on = true;
        if (K.wsView) K.wsView.all = true;
        const before = K.gklWall(w1).studs.map(s => s.x);
        window.__before = K.gklFrame3D(w1);
        const dev = (w, n, x, orient, z) =>
          add({
            type: 'dev',
            kind: 'sock1',
            p: P(x, w.a.y + w.th / 2),
            rot: Math.PI,
            z,
            host: w.id,
            group: 1,
            layer: 'Электрика',
            blk: { posts: n, orient, series: 'Schneider AtlasDesign', mods: Array(n).fill('s'), box: 'auto', col: 'белый' }
          });
        // the wall 1: a block of three and a sewer riser at the ordinary studs 600 and 1800
        const c = K.gklWall(w1).cav[0],
          y = (c.y0 + c.y1) / 2;
        const s3 = dev(w1, 3, 640, 'h', 300),
          riser = add({ type: 'pipe', sys: 'k', mat: 'ПВХ', d: 50, pts: [{ x: 1830, y, z: 0 }, { x: 1830, y, z: 2700 }], z: 0, slope: 0, layer: 'Сантехника' }),
          sv = dev(w1, 2, 1740, 'v', 900);
        // the wall 2: a block on a stud under a joint of the sheets
        const bad = dev(w2, 2, 1225, 'h', 300);
        // the wall 3: the drain through the studs, the freon across, a freon pair along
        const drain = add({ type: 'acl', kind: 'drain', mat: 'hose16', slope: 0.02, dest: 'trap', z: 1500, pts: [P(150, 6000), P(3300, 6000)], layer: 'Кондиционирование' }),
          across = add({ type: 'acl', kind: 'freon', cap: 3.5, ins: 9, z: 2200, pts: [P(900, 5500), P(900, 6500)], layer: 'Кондиционирование' }),
          along = add({ type: 'acl', kind: 'freon', cap: 3.5, ins: 9, z: 2000, pts: [P(1500, 6000), P(3300, 6000)], layer: 'Кондиционирование' });
        // the wall 4: a duct wider than the bay
        const wide = add({ type: 'duct', sys: 'П1', shape: 'rect', w: 700, hh: 200, z: 2000, pts: [P(1500, 8400), P(1500, 9600)], layer: 'Вентиляция' });
        K.changed();
        window.__ids = Object.fromEntries(Object.entries({ w1, w2, w3, w4, s3, riser, sv, bad, drain, across, along, wide }).map(([k, e]) => [k, e.id]));
        return {
          before,
          after: K.gklWall(w1).studs.map(s => [s.x, s.mv ?? null, !!s.add]),
          drain: K.gklWall(w3).pholes.map(h => [h.x, Math.round(h.z)]),
          wide: K.gklWall(w4).tracks.filter(t => t.kind === 'trim').length,
          iss: K.validate()
            .filter(i => i.acts || /каркаса/.test(i.msg))
            .map(i => [i.id, i.lvl, i.msg, (i.acts || []).map(a => a.l)])
        };
      });
      console.log(JSON.stringify(info, null, 1));
      ok(info.after.filter(s => s[1] != null).length === 2, 'two studs are moved');
      ok(info.drain.length === 5 && info.wide === 2, 'the holes of the drain, the trimmers of the duct');
      ok(info.iss.length === 2, 'two remarks: the block at the joint, the freon along the wall');
      await pg.evaluate(() => window.__kontur.setView('3d'));
      const ready = async () => {
        await pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 240000 }
        );
        await pg.waitForTimeout(2500);
      };
      await ready();
      // the frame alone: the boards are taken off, the pipes stay
      const put = (wid, pipes, stale) =>
        pg.evaluate(
          ({ wid, pipes, stale }) => {
            const K = window.__kontur,
              V3 = K.V3;
            if (window.__g) V3.scene.remove(window.__g);
            const g = stale ? window.__before : K.gklFrame3D(K.byId(wid));
            window.__g = g;
            V3.scene.add(g);
            g.traverse(m => {
              const p = (m.userData && m.userData.part) || (m.parent && m.parent.userData && m.parent.userData.part) || '';
              m.visible = !/^Листы|^Лента/.test(p) && m.userData.lod !== 'f'; // near: no stand-ins of the far view
            });
            window.__show = pipes;
            const parts = new Set();
            g.traverse(m => m.userData && m.userData.part && parts.add(m.userData.part));
            K.req3();
            return [...parts];
          },
          { wid, pipes, stale }
        );
      const shot3 = async (name, tx, ty, tz, dist, az, el) => {
        await pg.evaluate(
          ({ tx, ty, tz, dist, az, el }) => {
            const V3 = window.__kontur.V3;
            const t = new THREE.Vector3(tx, ty, tz);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, dist);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            window.__kontur.req3();
          },
          { tx, ty, tz, dist, az, el }
        );
        await pg.waitForTimeout(1200);
        // the picture shows the frame and the pipes of the case only: everything else is hidden right before it
        await pg.evaluate(() => {
          const K = window.__kontur,
            V3 = K.V3;
          for (const m of window.__hid || []) m.visible = true;
          window.__hid = [];
          for (const [id, o] of V3.objs) o.obj.visible = window.__show.includes(+id);
          const keep = new Set([window.__g, ...[...V3.objs].filter(([id]) => window.__show.includes(+id)).map(([, o]) => o.obj)]);
          V3.scene.traverse(m => {
            if (!m.isMesh && !m.isLine && !m.isLineSegments) return;
            for (let q = m; q; q = q.parent) if (keep.has(q)) return;
            if (m.visible) window.__hid.push(m);
            m.visible = false;
          });
          V3.ctl.dispatchEvent({ type: 'change' });
          K.req3();
        });
        await pg.waitForTimeout(500);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        // the panels of the interface lie over the picture: only the canvas is left
        const css = await pg.addStyleTag({ content: 'body * { visibility: hidden !important } [data-visual3d] { visibility: visible !important }' });
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, name + '.png') });
        await css.evaluate(q => q.remove());
      };
      const I = await pg.evaluate(() => window.__ids);
      await put(I.w1, [], true);
      await ready();
      // the frame without the boxes, built when the models of the profiles are here
      await pg.evaluate(() => {
        const K = window.__kontur,
          all = K.S.ents,
          Q = window.__ids;
        K.S.ents = all.filter(e => ![Q.s3, Q.sv, Q.riser].includes(e.id));
        K.changed();
        window.__before = K.gklFrame3D(K.byId(Q.w1));
        K.S.ents = all;
        K.changed();
      });
      await ready();
      // from the side of the sockets
      const face = (n, y) => shot3(n, 1800, y, 1250, 4300, 0, 0.12);
      await put(I.w1, [I.s3, I.riser, I.sv], true);
      await face('pc2-frame-before', 0);
      const parts = await put(I.w1, [I.s3, I.riser, I.sv]);
      ok(parts.some(p => /подвинуты под блок розеток/.test(p)), 'the names of the parts: ' + JSON.stringify(parts));
      await face('pc2-frame-after', 0);
      await shot3('pc2-frame-after-close', 700, 0, 350, 1300, 0.45, 0.3);
      await put(I.w2, [I.bad]);
      await shot3('pc2-block-on-joint', 1225, 3000, 350, 1100, 0.35, 0.25);
      await put(I.w3, [I.drain, I.across, I.along]);
      await face('pc2-lines-frame', 6000);
      await shot3('pc2-drain-holes-close', 1200, 6000, 1478, 420, 0.9, 0.25);
      await shot3('pc2-freon-across-close', 900, 6000, 2150, 1500, 0.6, 0.2);
      await put(I.w4, [I.wide]);
      await shot3('pc2-duct-wide-frame', 1500, 9000, 1700, 3600, 0.45, 0.2);
      await pg.evaluate(() => {
        window.__kontur.V3.scene.remove(window.__g);
        window.__g = null;
        window.__kontur.setView('2d');
      });
      const plan = async (name, x, y, k) => {
        await pg.evaluate(
          ({ x, y, k }) => {
            const K = window.__kontur;
            K.view.k = k;
            K.view.a = 0;
            K.view.x = x;
            K.view.y = y;
            K.render();
          },
          { x, y, k }
        );
        await pg.waitForTimeout(600);
        await pg.screenshot({ path: path.join(OUT, name + '.png') });
      };
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.sel.clear();
        document.querySelector('#bIss').click();
      });
      await pg.waitForSelector('#issues [data-issact]', { timeout: 20000 });
      await plan('pc2-checks-before', 1500, 3000, 0.35);
      const btn = pg.locator('#issues [data-issact]', { hasText: 'Сдвинуть блок розеток на' }).first();
      const cap = await btn.textContent();
      console.log('button: ' + cap);
      const xOf = () => pg.evaluate(() => window.__kontur.byId(window.__ids.bad).p.x);
      await btn.click();
      const mm = +/на (\d+) мм/.exec(cap)[1];
      ok(Math.abs(Math.abs((await xOf()) - 1225) - mm) < 0.2, 'the button moves the block');
      await pg.waitForTimeout(1200);
      await plan('pc2-checks-after', 1500, 3000, 0.35);
      ok((await pg.locator('#issues [data-issact]', { hasText: 'Сдвинуть блок розеток на' }).count()) === 0, 'the remark is gone');
      await pg.keyboard.press('Control+z');
      await pg.waitForTimeout(500);
      ok(Math.abs((await xOf()) - 1225) < 0.2, 'one undo');
      ok(!errs.length, 'page errors: ' + errs.join(' | '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (e) {
    console.log('ERR', e.stack || e);
    process.exit(1);
  }
})();
