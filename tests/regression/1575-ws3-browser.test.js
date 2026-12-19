// ws3 in a real browser (playwright): wedge walls and the levelling build-up. A wall whose build-up goes from 20 to 100 mm
// (the range of the owner): plaster where the frame does not fit, the frame on direct hangers further on; 20…300 mm — direct
// hangers up to the gap of 120 mm, a stud frame not fixed to the base further on (ws4); a wedge wall of layers with a door, a corner and a T joint on its inclined
// face; the corner of two composite walls. Rays of three.js across the levelled wall: plaster on the base and no sheets in
// the plaster part, sheets and no plaster in the frame part. Pictures scratchpad/ws3/ws3-*.png (plan, 3D, the X-ray of the
// frame, the layered model); no page errors.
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
    const OUT = path.join(ROOT, 'scratchpad', 'ws3');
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
        const WHITE = { k: 'paint', ral: 'RAL 9010', col: '#f1efe8' };
        const mkT = (id, layers) => {
          const t = { id, kind: 'custom', name: 'x', auto: true, layers };
          K.S.wtypes.push(t);
          return t;
        };
        // the levelling build-up: board 12.5 + ПП 60/27 on hangers + a gap, aerated concrete 200 (the build-up is 100 in the type)
        const tl = mkT('wt_ws3l', [
          { k: 'board', b: 'gkl125' },
          { k: 'frame', p: 'pp27', step: 600, ins: 'none', fix: 'brackets', brk: 'direct', bz: 1000, bn: 1 },
          { k: 'air', th: 60.5, n: 'Зазор до основы' },
          { k: 'mat', m: 'Газобетон D500', th: 200 }
        ]);
        const tc = mkT('wt_ws3c', [
          { k: 'board', b: 'gkl125' },
          { k: 'frame', p: 'ps50', step: 600, ins: 'none', fix: 'free', brk: 'director', bz: 1000, bn: 1 },
          { k: 'air', th: 137.5, n: 'Зазор до основы' },
          { k: 'mat', m: 'Газобетон D500', th: 200 }
        ]);
        const lay = K.S.wtypes.find(x => x.kind === 'layers' && (x.layers || []).some(l => /Газобетон|Кирпич/.test(l.m)));
        const wall = (a, b, t, o) => K.addEnt({ type: 'wall', a, b, th: 300, h: 2700, z: 0, wt: t.id, fa: WHITE, fb: WHITE, layer: 'Стены', ...o });
        // 1) 20…100 мм (the range of the owner), a window in the part with the frame, a door in the plaster part
        const w1 = wall(P(0, 0), P(6000, 0), tl, { loc: 'fa', tp: { a: [20, 100] } });
        K.addEnt({ type: 'window', host: w1.id, t: 4300, w: 1200, h: 1400, sill: 900, layer: 'Окна' });
        // 2) 20…300 мм: direct hangers, then the frame works as a partition (ws4)
        const w2 = wall(P(0, 2500), P(6000, 2500), tl, { loc: 'fa', tp: { a: [20, 300] } });
        // 3) a wedge wall of layers 0…+150 with a door, a corner and a T joint on its inclined face
        const w3 = wall(P(0, -3000), P(4000, -3000), lay, { loc: 'fa', tp: { c: [0, 150] } });
        K.addEnt({ type: 'door', host: w3.id, t: 2900, w: 900, h: 2100, layer: 'Двери' });
        wall(P(4000, -3000), P(4000, -1200), lay, {});
        wall(P(1500, -5000), P(1500, -3000), lay, {});
        // 4) the corner of two composite walls (build-ups inside the corner)
        const w5 = wall(P(8000, -3000), P(11500, -3000), tc, {});
        const w6 = wall(P(11500, -3000), P(11500, 0), tc, {});
        window.__w = [w1.id, w2.id, w3.id, w5.id, w6.id];
        for (const l of K.S.layers) l.on = true;
        if (K.wsView) K.wsView.all = true;
        K.syncWalls();
        K.changed();
        K.setView('2d');
        K.view.k = 0.085;
        K.view.a = 0;
        K.view.x = 5800;
        K.view.y = -1000;
        K.render();
        return { n1: tl.name, th1: w1.th, tp: w1.tp, lay: lay && lay.name };
      });
      console.log(JSON.stringify(info));
      ok(info.th1 === 300 && info.tp && info.tp.a[0] === 20, 'the levelled wall ' + JSON.stringify(info));
      const shot2 = async name => {
        await pg.waitForTimeout(600);
        const cv = await pg.evaluate(() => {
          const r = document.getElementById('cv').getBoundingClientRect();
          return { x: r.left, y: r.top, width: r.width, height: r.height };
        });
        await pg.screenshot({ path: path.join(OUT, name + '.png'), clip: cv });
      };
      const at2 = async (name, x, y, k) => {
        await pg.evaluate(
          ({ x, y, k }) => {
            const K = window.__kontur;
            K.view.k = k;
            K.view.x = x;
            K.view.y = y;
            K.render();
          },
          { x, y, k }
        );
        await shot2(name);
      };
      await shot2('ws3-plan');
      await at2('ws3-plan-level-20-100', 3000, 0, 0.19);
      await at2('ws3-plan-level-border', 1500, 60, 0.8);
      await at2('ws3-plan-level-20-300', 3000, 2500, 0.19);
      await at2('ws3-plan-wedge', 2200, -3200, 0.24);
      await at2('ws3-plan-wedge-door', 2900, -3050, 0.6);
      await at2('ws3-plan-corner', 11300, -2800, 0.6);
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
      await ready();
      await cam(3000, 0, 1300, 9000, 0.5, 0.4);
      await shot3('ws3-3d-level');
      await cam(2000, -3000, 1300, 7000, Math.PI - 0.5, 0.5);
      await shot3('ws3-3d-wedge');
      await cam(2000, -3000, 2700, 5200, Math.PI - 0.01, 1.45);
      await shot3('ws3-3d-wedge-top');
      // the layered models: the X-ray of the frame (sheets and the base translucent) and the layers as they are
      const layers = async (ids, xray) =>
        pg.evaluate(
          ({ ids, xray }) => {
            const K = window.__kontur;
            if (window.__g) K.V3.scene.remove(window.__g);
            const g = new THREE.Group();
            for (const id of ids) g.add(K.wallLayers3D(K.byId(id)));
            K.V3.scene.add(g);
            window.__g = g;
            const parts = new Set();
            g.traverse(m => {
              const p = (m.userData && m.userData.part) || '';
              if (p) parts.add(p);
              if (!xray || !m.isMesh) return;
              const soft = /^Листы|^Минвата|^Откос нароста/.test(p) ? 0.12 : /^Газобетон/.test(p) ? 0.3 : 0;
              if (soft) {
                m.material = m.material.clone();
                m.material.transparent = true;
                m.material.opacity = soft;
                m.material.depthWrite = false;
              }
            });
            if (xray)
              g.traverse(m => {
                if (m.isLineSegments && /^Листы|^Минвата/.test((m.parent && m.parent.userData && m.parent.userData.part) || (m.userData && m.userData.part) || '')) m.visible = false;
              });
            K.req3();
            return [...parts];
          },
          { ids, xray }
        );
      const W = await pg.evaluate(() => window.__w);
      let parts = await layers([W[0]], true);
      console.log('parts 20…100: ' + JSON.stringify(parts));
      ok(parts.some(p => /Ротбанд — выравнивающий слой 20…39,5 мм/.test(p)), 'the plaster part is in the layered model');
      ok(parts.some(p => /^Подвес прямой/.test(p)) && !parts.some(p => /директор|удлин/i.test(p)), '20…100: direct hangers only');
      await cam(3000, 0, 1300, 7500, 0.5, 0.35);
      await shot3('ws3-xray-20-100');
      await cam(1500, 250, 1300, 2600, 0.25, 0.3);
      await shot3('ws3-xray-20-100-border');
      await cam(3000, 0, 2700, 5200, 0.01, 1.45);
      await shot3('ws3-xray-20-100-top');
      // a ray across the wall at mid-height: in the plaster part — the plaster and the base, no sheet; in the frame part — a sheet
      const ray = x =>
        pg.evaluate(x => {
          const g = window.__g;
          g.updateMatrixWorld(true);
          const ms = [];
          g.traverse(m => m.isMesh && !(m.userData && m.userData.edge) && ms.push(m));
          for (const m of ms) m.material.side = THREE.DoubleSide;
          const rc = new THREE.Raycaster(new THREE.Vector3(x, 600, 1350), new THREE.Vector3(0, -1, 0), 0, 1200);
          return [...new Set(rc.intersectObjects(ms, false).map(h => (h.object.userData && h.object.userData.part) || ''))];
        }, x);
      const rp = await ray(700),
        rf = await ray(5000);
      console.log('ray plaster: ' + JSON.stringify(rp) + ' frame: ' + JSON.stringify(rf));
      ok(rp.some(p => /Ротбанд/.test(p)) && rp.some(p => /^Газобетон/.test(p)) && !rp.some(p => /^Листы/.test(p)), 'plaster part: plaster on the base, no sheets');
      ok(rf.some(p => /^Листы/.test(p)) && rf.some(p => /^Газобетон/.test(p)) && !rf.some(p => /Ротбанд/.test(p)), 'frame part: sheets, no plaster');
      parts = await layers([W[0]], false);
      await cam(3000, 0, 1300, 7500, 0.5, 0.35);
      await shot3('ws3-layers-20-100');
      parts = await layers([W[1]], true);
      console.log('parts 20…300: ' + JSON.stringify(parts.filter(p => /Подвес|Кронштейн/.test(p))));
      ok(parts.some(p => /^Подвес прямой/.test(p)) && !parts.some(p => /директор|удлин/i.test(p)), '20…300: direct hangers only (ws4: no directors, no long brackets)');
      await cam(3000, 2500, 1300, 7500, 0.5, 0.35);
      await shot3('ws3-xray-20-300');
      await cam(3000, 2500, 2700, 5200, 0.01, 1.45);
      await shot3('ws3-xray-20-300-top');
      parts = await layers([W[2]], false);
      await cam(2000, -3000, 1300, 6500, Math.PI - 0.5, 0.45);
      await shot3('ws3-layers-wedge');
      parts = await layers([W[3], W[4]], true);
      await cam(10800, -2200, 1300, 5200, -0.8, 0.5);
      await shot3('ws3-xray-corner');
      await cam(11200, -2700, 2700, 1800, 0.01, 1.5);
      await shot3('ws3-xray-corner-top');
      await pg.evaluate(() => {
        window.__kontur.V3.scene.remove(window.__g);
        window.__g = null;
      });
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
