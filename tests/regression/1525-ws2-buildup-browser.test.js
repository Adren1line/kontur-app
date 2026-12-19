// ws2 in a real browser (playwright): a composite wall «основа + нарост» (aerated concrete 200 + a plasterboard build-up of 200 mm
// on a frame) with a door, a window and a duct through it. Rays of three.js: the door, the window and the pass of the duct go
// through every layer (the body of the wall and its layered model: masonry, sheets, insulation, frame), beside them the layers are
// there; from inside the door opening a ray into the gap of the build-up meets the reveal board (the contour is closed). The door
// frame: in the plane of the build-up and in the base. The constructor: the form «Основа и нарост на каркасе» changes the type, the
// name follows the full thickness. Pictures tests/out/ws2-*.png (plan, 3D, the X-ray of the frame, the layered model, the section,
// the door seated in the base, the dialog); no page errors.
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
    const OUT = path.join(ROOT, 'tests', 'out');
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
        K.S.x.top = {};
        K.S.x.clip = null;
        K.S.x.cats3 = {};
        K.S.x.cut = { mode: 'off', h: 400 };
        K.S.ceil = 2700;
        // the preset of the owner: board 12.5, ПС 50 (with mineral wool here, to see the filling of the cavity), gap 137.5, aerated concrete 200
        const t = {
          id: 'wt_ws2',
          kind: 'custom',
          name: 'x',
          auto: true,
          layers: [
            { k: 'board', b: 'gkl125' },
            { k: 'frame', p: 'ps50', step: 600, ins: 'mw37', fix: 'free', brk: 'director', bz: 1000, bn: 1 },
            { k: 'air', th: 137.5, n: 'Зазор до основы' },
            { k: 'mat', m: 'Газобетон D500', th: 200 }
          ]
        };
        K.S.wtypes.push(t);
        const WHITE = { k: 'paint', ral: 'RAL 9010', col: '#f1efe8' };
        const w = K.addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 400, h: 2700, z: 0, wt: t.id, fa: WHITE, fb: WHITE, layer: 'Стены' });
        K.addEnt({ type: 'wall', a: P(6000, 0), b: P(6000, -3000), th: 400, h: 2700, z: 0, wt: t.id, fa: WHITE, fb: WHITE, layer: 'Стены' });
        window.__w = w.id;
        window.__d = K.addEnt({ type: 'door', host: w.id, t: 1500, w: 900, h: 2100, layer: 'Двери' }).id;
        K.addEnt({ type: 'window', host: w.id, t: 3500, w: 1200, h: 1400, sill: 900, layer: 'Окна' });
        K.addEnt({ type: 'duct', shape: 'round', d: 160, z: 2300, sys: 'П1', mat: 'Оцинкованная сталь', layer: 'Вентиляция', pts: [P(5400, -900), P(5400, 900)] });
        for (const l of K.S.layers) l.on = true;
        if (K.wsView) K.wsView.all = true;
        K.syncWalls();
        K.changed();
        K.setView('2d');
        K.view.k = 0.17;
        K.view.a = 0;
        K.view.x = 3000;
        K.view.y = -300;
        K.render();
        return { name: t.name, th: w.th, a: w.a, b: w.b };
      });
      console.log(JSON.stringify(info));
      ok(info.name === 'Стена 400 — газобетон 200, нарост ГКЛ 200' && info.th === 400, 'type name and thickness ' + JSON.stringify(info));
      const shot2 = async name => {
        await pg.waitForTimeout(600);
        const cv = await pg.evaluate(() => {
          const r = document.getElementById('cv').getBoundingClientRect();
          return { x: r.left, y: r.top, width: r.width, height: r.height };
        });
        await pg.screenshot({ path: path.join(OUT, name + '.png'), clip: cv });
      };
      await shot2('ws2-plan');
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.view.k = 0.62;
        K.view.x = 1500;
        K.view.y = 60;
        K.render();
      });
      await shot2('ws2-plan-door');
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.view.x = 3500;
        K.render();
      });
      await shot2('ws2-plan-window');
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
      const cam = (tx, ty, tz, dist, az, el) =>
        pg.evaluate(
          ({ tx, ty, tz, dist, az, el }) => {
            const V3 = window.__kontur.V3;
            if (window.__g) {
              for (const o of V3.objs.values()) o.obj.visible = false;
              V3.scene.traverse(m => {
                if (!(m.isMesh || m.isLine || m.isLineSegments || m.isPoints)) return;
                for (let q = m; q; q = q.parent) if (q === window.__g) return;
                m.visible = false;
              });
            }
            const t = new THREE.Vector3(tx, ty, tz);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(dir, dist);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            window.__kontur.req3 && window.__kontur.req3();
          },
          { tx, ty, tz, dist, az, el }
        );
      const shot3 = async name => {
        await pg.waitForTimeout(1000);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, name + '.png') });
      };
      await cam(3000, 0, 1300, 7500, 0.5, 0.35);
      await shot3('ws2-3d-A');
      await cam(3000, 0, 1300, 7500, Math.PI - 0.5, 0.35);
      await shot3('ws2-3d-B');
      await cam(1500, 0, 1100, 2700, 0.55, 0.3);
      await shot3('ws2-3d-door-face');
      // rays against a group: [from, to] → the parts hit between the points
      const rays = (which, list) =>
        pg.evaluate(
          ({ which, list }) => {
            const K = window.__kontur;
            const o = which === 'body' ? K.V3.objs.get(window.__w).obj : window.__lay;
            o.updateMatrixWorld(true);
            const meshes = [];
            o.traverse(m => {
              if (m.isMesh && !(m.userData && m.userData.edge)) meshes.push(m);
            });
            return list.map(([a, b2]) => {
              const A = new THREE.Vector3(...a),
                B = new THREE.Vector3(...b2);
              const L = A.distanceTo(B);
              const rc = new THREE.Raycaster(A, B.clone().sub(A).normalize(), 0, L);
              for (const m of meshes) m.material.side = THREE.DoubleSide;
              const hits = rc.intersectObjects(meshes, false);
              return { n: hits.length, first: hits[0] ? Math.round(hits[0].distance) : null, parts: [...new Set(hits.map(h => (h.object.userData && h.object.userData.part) || ''))] };
            });
          },
          { which, list }
        );
      // across the wall (along y): the door, the window, the duct — nothing; below the window, beside the duct — the wall
      const ACROSS = [
        [[1500, 600, 1000], [1500, -600, 1000]], // door
        [[3500, 600, 1600], [3500, -600, 1600]], // window
        [[5400, 600, 2300], [5400, -600, 2300]], // duct axis
        [[3500, 600, 500], [3500, -600, 500]], // under the window
        [[5000, 600, 2300], [5000, -600, 2300]], // beside the duct
        [[1500, 600, 2400], [1500, -600, 2400]] // over the door
      ];
      const rb = await rays('body', ACROSS);
      console.log('body', JSON.stringify(rb.map(r => r.n)));
      ok(rb[0].n === 0 && rb[1].n === 0 && rb[2].n === 0, 'the body of the wall is open at the door, the window and the pass: ' + JSON.stringify(rb.slice(0, 3)));
      ok(rb[3].n >= 2 && rb[4].n >= 2 && rb[5].n >= 2, 'the body of the wall is there beside them: ' + JSON.stringify(rb.slice(3)));
      // the layered model (the views, the sections, «Состав» of the 3D): every layer is cut
      const parts = await pg.evaluate(() => {
        const K = window.__kontur;
        const g = K.wallLayers3D(K.byId(window.__w));
        K.V3.scene.add(g);
        window.__lay = g;
        window.__g = g;
        const names = new Set();
        g.traverse(m => {
          if (m.isMesh && m.userData && m.userData.part) names.add(m.userData.part);
        });
        K.req3();
        return [...names];
      });
      console.log(parts.join(' | '));
      for (const re of [/^Газобетон D500/, /^Минвата/, /^Листы А1/, /^Стойки ПС 50\/50$/, /^Направляющие ПН 50\/40$/, /^Откос нароста/, /обрамление откоса на основе/])
        ok(parts.some(p => re.test(p)), 'layer / part of the layered model: ' + re + ' in ' + parts.join(' | '));
      // ws4: the gap of 137.5 mm is over 120 mm — the frame is not fixed to the base (no hangers, no brackets)
      ok(!parts.some(p => /Подвес|Кронштейн|Анкер кронштейна/.test(p)), 'no brackets to the base: ' + parts.join(' | '));
      const rl = await rays('lay', ACROSS);
      console.log('layers', JSON.stringify(rl.map(r => [r.n, r.parts])));
      ok(rl[0].n === 0 && rl[1].n === 0, 'every layer is cut by the door and the window: ' + JSON.stringify(rl.slice(0, 2)));
      ok(rl[2].n === 0, 'the pass of the duct goes through every layer: ' + JSON.stringify(rl[2]));
      for (const i of [3, 4, 5])
        ok(rl[i].parts.some(p => /^Газобетон/.test(p)) && rl[i].parts.some(p => /^Листы А1/.test(p)), 'the base and the sheets are there beside the openings: ' + JSON.stringify(rl[i]));
      // from inside the door opening into the gap of the build-up (y = 70, between the base and the frame): the reveal board at the jamb
      const rr = await rays('lay', [
        [[1500, 70, 1000], [600, 70, 1000]],
        [[1500, 70, 1000], [2400, 70, 1000]],
        [[3500, 70, 1600], [2500, 70, 1600]],
        [[3500, 70, 1600], [3500, 70, 2690]]
      ]);
      console.log('reveal', JSON.stringify(rr));
      for (const r of rr) ok(r.n > 0 && /^Откос нароста/.test(r.parts[0]), 'the build-up is closed by the reveal board: ' + JSON.stringify(r));
      ok(Math.abs(rr[0].first - 450) <= 2 && Math.abs(rr[1].first - 450) <= 2 && Math.abs(rr[2].first - 600) <= 2 && Math.abs(rr[3].first - 700) <= 2, 'the reveal boards stand at the edges of the openings: ' + JSON.stringify(rr.map(r => r.first)));
      await cam(3000, 0, 1300, 7500, 0.5, 0.35);
      await shot3('ws2-layers');
      await cam(1500, 200, 1000, 2500, 0.75, 0.25);
      await shot3('ws2-layers-door');
      await cam(3500, 200, 1500, 2600, 0.6, 0.3);
      await shot3('ws2-layers-window');
      // the X-ray of the frame: the sheets and the insulation off, the base translucent
      await pg.evaluate(() => {
        const g = window.__lay;
        g.traverse(m => {
          if (!m.userData) return;
          const p = m.userData.part || '';
          if (/^Листы|^Минвата|^Откос нароста/.test(p)) {
            if (m.isMesh) {
              m.material = m.material.clone();
              m.material.transparent = true;
              m.material.opacity = /^Откос/.test(p) ? 0.45 : 0.12;
              m.material.depthWrite = false;
            }
          } else if (/^Газобетон/.test(p) && m.isMesh) {
            m.material = m.material.clone();
            m.material.transparent = true;
            m.material.opacity = 0.35;
            m.material.depthWrite = false;
          }
        });
        g.traverse(m => {
          if (m.isLineSegments && m.parent && /^Листы|^Минвата/.test((m.parent.userData && m.parent.userData.part) || (m.userData && m.userData.part) || '')) m.visible = false;
        });
        window.__kontur.req3();
      });
      await cam(3000, 0, 1300, 7500, 0.5, 0.35);
      await shot3('ws2-xray');
      await cam(1500, 200, 1100, 2700, 0.6, 0.3);
      await shot3('ws2-xray-door');
      await cam(3500, 200, 1500, 2800, 0.6, 0.3);
      await shot3('ws2-xray-window');
      await cam(5400, 200, 2000, 2200, 0.5, 0.25);
      await shot3('ws2-xray-pass');
      // the same through the switch of the program: «Состав» of the 3D, the preset «Рентген обшивки» (walls are shown by layers)
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.V3.scene.remove(window.__lay);
        window.__g = null;
        window.__lay = null;
        K.V3.scene.traverse(m => {
          if (m.isMesh || m.isLine || m.isLineSegments || m.isPoints) m.visible = true;
        });
        for (const o of K.V3.objs.values()) o.obj.visible = true;
        K.S.x.cats3 = { gkl: 'ghost', finish: 'ghost', tape: 'ghost', ins: 'ghost', struct: 'ghost' };
        K.changed();
        K.req3();
      });
      await pg.waitForTimeout(2500);
      await cam(3000, 0, 1300, 7500, 0.5, 0.35);
      await shot3('ws2-3d-cats-xray');
      // the section across the wall through the door jamb zone (x = 2400): the clipped 3D looking along the wall
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.x.cats3 = { tape: 'off' };
        const s = K.addEnt({ type: 'sect', a: K.P(2400, -1500), b: K.P(2400, 1500), flip: false, name: 'А', capFill: 'mat', layer: 'Аннотации' });
        K.S.x.clip = s.id;
        window.__s = s.id;
        K.changed();
        K.req3();
      });
      await pg.waitForTimeout(3500);
      await cam(2400, 0, 1350, 2300, Math.PI / 2 + 0.03, 0.02);
      await shot3('ws2-section');
      await cam(2400, 0, 250, 600, Math.PI / 2 + 0.03, 0.05);
      await shot3('ws2-section-foot');
      await cam(2400, 0, 2150, 600, Math.PI / 2 + 0.03, 0.05);
      await shot3('ws2-section-lintel');
      // the door frame: in the plane of the build-up (default) → in the base
      const seat = await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.x.clip = null;
        K.S.x.cats3 = {};
        K.S.ents.splice(K.S.ents.indexOf(K.byId(window.__s)), 1);
        const d = K.byId(window.__d);
        const had = !!(d.cfg && d.cfg.casing);
        d.cfg.seat = 'core';
        K.changed();
        K.setView('2d');
        K.view.k = 0.62;
        K.view.x = 1500;
        K.view.y = 60;
        K.render();
        return had;
      });
      ok(seat, 'the door has its configuration');
      await shot2('ws2-plan-door-core');
      await pg.evaluate(() => window.__kontur.setView('3d'));
      await ready();
      await cam(1500, 0, 1100, 2700, 0.55, 0.3);
      await shot3('ws2-3d-door-core');
      // the constructor: the dialog of the type, the form «Основа и нарост на каркасе»
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.setView('2d');
        K.openWT('wt_ws2');
      });
      await pg.waitForSelector('#buForm', { timeout: 20000 });
      await pg.waitForTimeout(1500);
      await pg.screenshot({ path: path.join(OUT, 'ws2-dialog.png') });
      const f0 = await pg.evaluate(() => ({
        th: document.querySelector('[data-bu="a:th"]').value,
        p: document.querySelector('[data-bu="a:p"]').value,
        n: document.querySelector('[data-bu="a:n"]').value,
        base: document.querySelector('[data-bu="base:m"]').value,
        bth: document.querySelector('[data-bu="base:th"]').value,
        bOn: document.querySelector('[data-bu="b:on"]').checked,
        hint: document.querySelector('#buForm').textContent
      }));
      console.log(JSON.stringify(f0).slice(0, 300));
      ok(f0.th === '200' && f0.p === 'ps50' && f0.n === '1' && f0.base === 'Газобетон D500' && f0.bth === '200' && !f0.bOn, 'the form shows the type: ' + JSON.stringify(f0).slice(0, 200));
      ok(/Зазор до основы 137[.,]5 мм · каркас не крепится к основе, работает как перегородка/.test(f0.hint) && !/Кронштейн/.test(f0.hint), 'the gap and «as a partition» are shown (ws4): ' + f0.hint.slice(-200));
      const setF = async (sel, v) => {
        await pg.evaluate(
          ({ sel, v }) => {
            const el = document.querySelector(sel);
            if (el.type === 'checkbox') el.checked = v;
            else el.value = v;
            el.dispatchEvent(new Event('change', { bubbles: true }));
          },
          { sel, v }
        );
        await pg.waitForTimeout(700);
      };
      const st = () =>
        pg.evaluate(() => {
          const K = window.__kontur;
          const t = K.S.wtypes.find(x => x.id === 'wt_ws2'),
            w = K.byId(window.__w);
          return { name: t.name, th: w.th, k: t.layers.map(l => l.k).join(), nm: document.querySelector('#wtName').value };
        });
      await setF('[data-bu="a:th"]', '150');
      let s1 = await st();
      ok(s1.name === 'Стена 350 — газобетон 200, нарост ГКЛ 150' && s1.th === 350 && s1.nm === s1.name, 'thickness of the build-up 150: ' + JSON.stringify(s1));
      await setF('[data-bu="a:n"]', '2');
      await setF('[data-bu="a:b"]', 'gklv125');
      s1 = await st();
      ok(s1.name === 'Стена 350 — газобетон 200, нарост ГКЛВ 150' && s1.k === 'board,board,frame,air,mat', 'two moisture-resistant sheets, the full thickness stays: ' + JSON.stringify(s1));
      await setF('[data-bu="base:th"]', '300');
      await setF('[data-bu="b:on"]', true);
      s1 = await st();
      ok(s1.name === 'Стена 650 — газобетон 300, нарост ГКЛВ 150 (А), нарост ГКЛ 200 (Б)' && s1.th === 650, 'the base 300 and a build-up on the side Б: ' + JSON.stringify(s1));
      await pg.waitForTimeout(800);
      await pg.screenshot({ path: path.join(OUT, 'ws2-dialog-2.png') });
      // the button of the dialog: the preset of the owner as a new type
      await pg.click('#wtNewB');
      await pg.waitForTimeout(900);
      const nt = await pg.evaluate(() => {
        const K = window.__kontur;
        const t = K.S.wtypes[K.S.wtypes.length - 1];
        return { name: t.name, kind: t.kind, sel: document.querySelector('#wtName').value };
      });
      ok(nt.name === 'Стена 400 — газобетон 200, нарост ГКЛ 200' && nt.kind === 'custom' && nt.sel === nt.name, 'the preset of the owner: ' + JSON.stringify(nt));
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
