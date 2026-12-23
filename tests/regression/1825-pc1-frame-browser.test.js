// TASK-pc1 в браузере: каркас ГКЛ до и после трубы (стойка сдвинута, стойка добавлена), отверстия под трубу Ø20 в стойках, план и развёртка, окно
// «Проверки» с кнопками действий: кнопка двигает трубу, отмена возвращает. Снимки shots/pc1-*.png.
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
        T('pc1l', 'С625', 75, 0);
        T('pc1p', 'С111', 75);
        const add = e => {
          e.id = K.S.nextId++;
          K.S.ents.push(e);
          return e;
        };
        const W = (y, wt) => add({ type: 'wall', a: P(0, y), b: P(3600, y), th: 100, h: 2700, z: 0, wt, layer: 'Стены' });
        const w1 = W(0, 'pc1l'),
          w2 = W(3000, 'pc1p'),
          w3 = W(6000, 'pc1p');
        K.syncWalls();
        for (const l of K.S.layers) l.on = true;
        if (K.wsView) K.wsView.all = true;
        const before = K.gklWall(w1).studs.map(s => s.x);
        window.__before = K.gklFrame3D(w1);
        const c = K.gklWall(w1).cav[0],
          y = (c.y0 + c.y1) / 2;
        const pipe = (sys, d, pts, o = {}) => add({ type: 'pipe', sys, mat: sys === 'k' ? 'ПВХ' : 'PPR PN20 армированный', d, pts, z: pts[0].z ?? 300, slope: 0, layer: 'Сантехника', ...o });
        const riser = pipe('k', 50, [{ x: 620, y, z: 0 }, { x: 620, y, z: 2700 }]);
        const p20 = pipe('hvs', 20, [P(150, 3000), P(3000, 3000)], { z: 600 });
        const bad = pipe('k', 50, [P(1220, 5200), P(1220, 6800)], { z: 400 });
        const thick = pipe('k', 90, [{ x: 2150, y: 6000, z: 0 }, { x: 2150, y: 6000, z: 2700 }]);
        const through = pipe('k', 50, [P(200, 2990), P(1500, 2990)], { z: 1200 });
        K.changed();
        window.__ids = { w1: w1.id, w2: w2.id, w3: w3.id, riser: riser.id, p20: p20.id, bad: bad.id, thick: thick.id, through: through.id };
        const G = K.gklWall(w1);
        return {
          before,
          after: G.studs.map(s => [s.x, s.mv ?? null, !!s.add]),
          holes: K.gklWall(w2).pholes.length,
          iss: K.validate()
            .filter(i => i.acts || /каркас|стойк/.test(i.msg))
            .map(i => [i.id, i.lvl, i.msg, (i.acts || []).map(a => a.l)])
        };
      });
      console.log(JSON.stringify(info, null, 1));
      ok(info.before.includes(600) && info.after.some(s => s[1] === 600) && info.after.some(s => s[2]), 'the stud is moved and one is added');
      ok(info.holes === 4, 'the holes of the pipe Ø20: ' + info.holes);
      ok(info.iss.length === 3, 'three remarks');
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.setView('3d');
      });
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
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, name + '.png') });
      };
      const I = await pg.evaluate(() => window.__ids);
      /** The same view of the frame of the wall w1 from its front with the places of the studs and the bays under it (a drawing over the picture). */
      const front = async (name, studs, dims) => {
        await shot3(name, 1800, 0, 1300, 4700, Math.PI, 0.05);
        const box = await pg.evaluate(
          ({ studs, dims }) => {
            const V3 = window.__kontur.V3,
              el = V3.ctl.domElement,
              R = el.getBoundingClientRect();
            const at = (x, z) => {
              const v = new THREE.Vector3(x, 0, z).project(V3.cam);
              return [((v.x + 1) / 2) * R.width, ((1 - v.y) / 2) * R.height];
            };
            const line = (a, b, c) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${c}" stroke-width="1.5"/>`;
            const text = (p, t, c, k = 15) => `<text x="${p[0]}" y="${p[1]}" fill="${c}" font="${k}px" font-size="${k}" text-anchor="middle" font-family="Arial" font-weight="600">${t}</text>`;
            let h = '';
            studs.forEach((s, i) => {
              h += line(at(s[0], -20), at(s[0], -190), '#444');
              if (i) h += line(at(studs[i - 1][0], -150), at(s[0], -150), '#444') + text(at((studs[i - 1][0] + s[0]) / 2, -120), String(s[0] - studs[i - 1][0]), '#222');
            });
            for (const [a, b, t, z] of dims) h += line(at(a, z), at(b, z), '#c00') + line(at(a, z - 60), at(a, z + 60), '#c00') + line(at(b, z - 60), at(b, z + 60), '#c00') + text(at((a + b) / 2, z + 90), t, '#c00', 17);
            const o = document.createElement('div');
            o.id = 'pc1dim';
            o.style.cssText = `position:fixed;z-index:99999;left:${R.left}px;top:${R.top}px;width:${R.width}px;height:${R.height}px;pointer-events:none`;
            // the panels of the interface lie over the picture: only the canvas and the drawing are left
            const st = document.createElement('style');
            st.id = 'pc1css';
            st.textContent = 'body * { visibility: hidden !important } [data-visual3d], #pc1dim, #pc1dim * { visibility: visible !important }';
            document.head.appendChild(st);
            const sv = document.createElement('div');
            sv.innerHTML = `<svg width="${R.width}" height="${R.height}" style="position:absolute;inset:0">${h}</svg>`;
            o.appendChild(sv);
            document.body.appendChild(o);
            return { x: R.left, y: R.top, width: Math.min(R.width, 1300 - R.left), height: Math.min(R.height, 820 - R.top) };
          },
          { studs, dims }
        );
        await pg.screenshot({ path: path.join(OUT, name + '.png'), clip: box });
        await pg.evaluate(() => ['#pc1dim', '#pc1css'].forEach(q => document.querySelector(q).remove()));
      };
      await put(I.w1, [], true);
      await ready();
      // the frame without the pipe, built when the models of the profiles are here
      await pg.evaluate(() => {
        const K = window.__kontur,
          all = K.S.ents;
        K.S.ents = all.filter(e => e.id !== window.__ids.riser);
        K.changed();
        window.__before = K.gklFrame3D(K.byId(window.__ids.w1));
        K.S.ents = all;
        K.changed();
      });
      await ready();
      await put(I.w1, [], true);
      await front('pc1-frame-before', info.before.map(x => [x]), []);
      const parts = await put(I.w1, [I.riser]);
      ok(parts.some(p => /подвинуты под трубу/.test(p)) && parts.some(p => /добавлены у трубы/.test(p)), 'the names of the parts: ' + JSON.stringify(parts));
      const mv = info.after.find(q => q[1] != null),
        ad = info.after.find(q => q[2]);
      await front('pc1-frame-after', info.after, [
        [mv[1], mv[0], `стойка ${mv[1]} → ${mv[0]}: +${mv[0] - mv[1]} мм`, 1500],
        [ad[0], ad[0] + 50, 'добавлена', 1900]
      ]);
      await shot3('pc1-frame-after-close', 700, 0, 700, 1900, 0.5, 0.35);
      await put(I.w2, [I.p20]);
      await shot3('pc1-stud-holes', 1200, 3000, 350, 2600, 0.9, 0.2);
      await shot3('pc1-stud-hole-close', 1200, 3000, 540, 520, 1.1, 0.15);
      // the holes themselves: the frame without the pipe; a ray through the ring of the hole meets no steel, one beside it — the web
      await put(I.w2, []);
      await shot3('pc1-stud-hole-empty', 1200, 3000, 560, 420, -1.1, 0.1);
      const ray = z =>
        pg.evaluate(z => {
          const g = window.__g;
          g.updateMatrixWorld(true);
          const ms = [];
          g.traverse(m => m.isMesh && m.userData.lod !== 'f' && ms.push(m));
          for (const m of ms) m.material.side = THREE.DoubleSide;
          const rc = new THREE.Raycaster(new THREE.Vector3(1100, 3000, z), new THREE.Vector3(1, 0, 0), 0, 200);
          return rc.intersectObjects(ms, false).length;
        }, z);
      ok((await ray(614)) === 0 && (await ray(587)) === 0, 'the hole Ø34 is open');
      ok((await ray(625)) > 0, 'the web beside the hole');
      await put(I.w3, [I.bad, I.thick]);
      await shot3('pc1-stud-under-joint', 1300, 6000, 300, 3000, 0.5, 0.35);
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
      await plan('pc1-plan-fitted', 800, 0, 0.55);
      // the list of the checks with the buttons, the marks on the plan
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.sel.clear();
        document.querySelector('#bIss').click();
      });
      await pg.waitForSelector('#issues [data-issact]', { timeout: 20000 });
      await plan('pc1-checks-buttons', 1600, 6000, 0.25);
      const caps = await pg.evaluate(() => [...document.querySelectorAll('#issues [data-issact]')].map(b => b.textContent));
      console.log('buttons: ' + JSON.stringify(caps));
      ok(caps.includes('Сдвинуть трубу на 55 мм влево') && caps.includes('Профиль шире: ПС 100'), 'the buttons');
      const xOf = () => pg.evaluate(() => window.__kontur.byId(window.__ids.bad).pts.map(p => p.x));
      await pg.locator('#issues [data-issact]', { hasText: 'Сдвинуть трубу на 55 мм влево' }).click();
      ok((await xOf()).every(x => x === 1165), 'the button moves the pipe');
      await pg.waitForTimeout(1500);
      await plan('pc1-checks-after', 1600, 6000, 0.25);
      ok(!(await pg.evaluate(() => [...document.querySelectorAll('#issues [data-issact]')].map(b => b.textContent))).includes('Сдвинуть трубу на 55 мм влево'), 'the remark is gone');
      await pg.keyboard.press('Control+z');
      await pg.waitForTimeout(500);
      ok((await xOf()).every(x => x === 1220), 'one undo');
      // the wall with the fitted studs: its properties and the sheet view
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.sel.clear();
        K.S.sel.add(window.__ids.w1);
        K.changed();
      });
      await pg.waitForTimeout(900);
      await pg.keyboard.press('Escape');
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.sel.clear();
        K.S.sel.add(window.__ids.w1);
        K.changed();
      });
      await pg.waitForTimeout(600);
      const row = await pg.evaluate(() => document.querySelector('#props').textContent);
      ok(/Стойки подвинуты под трубы1, добавлено 1/.test(row), 'the row of the properties');
      // the right panel with the properties, then the object dialog: the frame with its holes, the layout of the sheets
      await pg.evaluate(() => document.querySelector('#sideTog').getAttribute('aria-expanded') !== 'true' && document.querySelector('#sideTog').click());
      await pg.waitForTimeout(900);
      await pg.screenshot({ path: path.join(OUT, 'pc1-wall-properties.png') });
      for (const [id, n] of [['w1', 'fitted'], ['w2', 'holes']]) {
        await pg.evaluate(id => window.__kontur.openObj(window.__kontur.byId(window.__ids[id])), id);
        for (const v of ['frame', 'sheets']) {
          await pg.locator(`#odViews [data-v="${v}"]`).click();
          await pg.waitForTimeout(900);
          await pg.screenshot({ path: path.join(OUT, `pc1-dialog-${n}-${v}.png`) });
        }
      }
      // the second button: the layout of the studs and the sheets goes, the pipe stays; the sheet view before and after
      const lay = async n => {
        await pg.evaluate(() => window.__kontur.openObj(window.__kontur.byId(window.__ids.w3)));
        await pg.locator('#odViews [data-v="sheets"]').click();
        await pg.waitForTimeout(900);
        await pg.locator('#od2').screenshot({ path: path.join(OUT, `pc1-layout-${n}.png`) });
      };
      await lay('before');
      await pg.evaluate(() => (document.querySelector('#objdlg').hidden = true));
      await pg.evaluate(() => {
        if (!document.querySelector('#issues [data-issact]')) document.querySelector('#bIss').click();
      });
      const lb = pg.locator('#issues [data-issact]', { hasText: 'Сдвинуть раскладку на' }).first();
      console.log('layout button: ' + (await lb.textContent()));
      await lb.evaluate(b => b.click());
      await pg.waitForTimeout(900);
      const go = await pg.evaluate(() => window.__kontur.byId(window.__ids.w3).gko);
      ok(go && (await xOf()).every(x => x === 1220), 'the layout is moved, the pipe is not: ' + go);
      await lay('after');
      await pg.screenshot({ path: path.join(OUT, 'pc1-layout-dialog.png') });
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
