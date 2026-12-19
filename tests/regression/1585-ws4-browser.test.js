// ws4 in a real browser (playwright): a build-up whose gap to the base is larger than 120 mm works as a partition. The
// example of the owner «газобетон 200 + нарост 200» at a door (an old project: the director bracket in the layer): a stud
// frame, nothing between the frame and the base (a ray of three.js along the gap). The wedge 20…300 mm on ПП 60/27: plaster →
// the frame on direct hangers → the frame «as a partition» built of ПС 50 / ПН 50 (a pair of end studs at the border, no
// hangers past it); the same wedge on ПС 50. The hint of the constructor. Pictures scratchpad/ws4/ws4-*.png (plan, the X-ray
// of the frame, the layered model, the dialog); no page errors.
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
    const OUT = path.join(ROOT, 'scratchpad', 'ws4');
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
        // the example of the owner «газобетон 200 + нарост 200» as an old project wrote it (the director bracket in the layer)
        const to = mkT('wt_ws4o', [
          { k: 'board', b: 'gkl125' },
          { k: 'frame', p: 'ps50', step: 600, ins: 'none', fix: 'free', brk: 'director', bz: 1000, bn: 1 },
          { k: 'air', th: 137.5, n: 'Зазор до основы' },
          { k: 'mat', m: 'Газобетон D500', th: 200 }
        ]);
        // the levelling build-up on the ceiling profile ПП 60/27 (100 mm in the type), the wall goes 20…300 mm
        const tl = mkT('wt_ws4l', [
          { k: 'board', b: 'gkl125' },
          { k: 'frame', p: 'pp27', step: 600, ins: 'none', fix: 'brackets', brk: 'direct', bz: 1000, bn: 1 },
          { k: 'air', th: 60.5, n: 'Зазор до основы' },
          { k: 'mat', m: 'Газобетон D500', th: 200 }
        ]);
        // the same on the stud profile ПС 50
        const ts = mkT('wt_ws4s', [
          { k: 'board', b: 'gkl125' },
          { k: 'frame', p: 'ps50', step: 600, ins: 'none', fix: 'free', brk: 'direct', bz: 1000, bn: 1 },
          { k: 'air', th: 37.5, n: 'Зазор до основы' },
          { k: 'mat', m: 'Газобетон D500', th: 200 }
        ]);
        const wall = (a, b, t, o) => K.addEnt({ type: 'wall', a, b, th: 300, h: 2700, z: 0, wt: t.id, fa: WHITE, fb: WHITE, layer: 'Стены', ...o });
        // 1) the build-up of 200 mm at a door, between two adjoining walls
        const w1 = wall(P(0, 0), P(6000, 0), to, { th: 400, loc: 'fa' });
        K.addEnt({ type: 'door', host: w1.id, t: 2400, w: 900, h: 2100, layer: 'Двери' });
        // 2) the wedge 20…300 mm on ПП 60/27: plaster → direct hangers → as a partition (ПС 50)
        const w2 = wall(P(0, 3500), P(6000, 3500), tl, { loc: 'fa', tp: { a: [20, 300] } });
        // 3) the wedge 20…300 mm on ПС 50: one frame, hangers up to the border
        const w3 = wall(P(0, 7000), P(6000, 7000), ts, { loc: 'fa', tp: { a: [20, 300] } });
        window.__w = [w1.id, w2.id, w3.id];
        for (const l of K.S.layers) l.on = true;
        if (K.wsView) K.wsView.all = true;
        K.syncWalls();
        K.changed();
        K.setView('2d');
        K.view.k = 0.085;
        K.view.a = 0;
        K.view.x = 3000;
        K.view.y = 3500;
        K.render();
        const G = [w1, w2, w3].map(w => {
          const g = K.gklWall(w);
          return {
            br: g.brackets.map(b => [Math.round(b.x), b.kind, Math.round(Math.abs(b.yb - b.ya) * 10) / 10]),
            free: g.free.map(z => ({ x0: Math.round(z.x0), x1: Math.round(z.x1), whole: z.whole, sw: z.sw && z.sw.id, g0: z.gap0, g1: Math.round(z.gap1) })),
            lev: g.lev.map(z => [z.kind, z.free, Math.round(z.x0), Math.round(z.x1)])
          };
        });
        const iss = K.validate().map(i => i.lvl + ': ' + i.msg);
        return { G, iss, th1: w1.th, n1: to.name };
      });
      console.log(JSON.stringify(info.G));
      console.log(info.iss.join('\n'));
      const [g1, g2, g3] = info.G;
      ok(g1.br.length === 0 && g1.free.length === 1 && g1.free[0].whole && !g1.free[0].sw, 'the build-up of 200 mm: free, no brackets ' + JSON.stringify(g1));
      ok(g2.lev.length === 3 && g2.lev[0][0] === 'plaster' && g2.lev[1][1] === false && g2.lev[2][1] === true, 'three parts of the wedge ' + JSON.stringify(g2.lev));
      ok(g2.br.length > 0 && g2.br.every(b => b[1] === 'direct' && b[2] <= 120 && b[0] < g2.lev[2][2]) && g2.free[0].sw === 'ps50', 'the wedge on ПП: hangers up to 120 mm, then ПС 50 ' + JSON.stringify(g2));
      ok(g3.br.length > 0 && g3.br.every(b => b[1] === 'direct' && b[2] <= 120) && g3.free.length === 1 && !g3.free[0].sw, 'the wedge on ПС ' + JSON.stringify(g3));
      ok(info.iss.filter(m => /^info: .*работает как перегородка/.test(m)).length === 3 && info.iss.filter(m => /^warn: .*без подвесов к основе не стоит/.test(m)).length === 1, 'remarks');
      ok(!info.iss.some(m => /больше, чем допускает|директор|удлин/i.test(m)), 'no bracket-gap remark');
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
      await shot2('ws4-plan');
      await at2('ws4-plan-buildup-200-door', 2400, 60, 0.42);
      await at2('ws4-plan-wedge-20-300', 3000, 3500, 0.19);
      await at2('ws4-plan-wedge-border', 2990, 3540, 0.8);
      await at2('ws4-plan-wedge-ps50-border', 3480, 7040, 0.8);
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
      // 1) the build-up of 200 mm at the door: a stud frame, nothing between the frame and the base
      let parts = await layers([W[0]], true);
      console.log('parts 200: ' + JSON.stringify(parts));
      ok(parts.includes('Стойки ПС 50/50') && parts.includes('Направляющие ПН 50/40') && parts.some(p => /^Откос нароста/.test(p)), 'the frame of the build-up');
      ok(!parts.some(p => /Подвес|Кронштейн|Анкер кронштейна/.test(p)), 'the build-up of 200 mm: nothing ties the frame to the base');
      await ready();
      await cam(2700, 0, 1300, 7000, 0.45, 0.3);
      await shot3('ws4-xray-buildup-200-door');
      await cam(2400, 100, 1250, 3300, 0.5, 0.25);
      await shot3('ws4-xray-buildup-200-door-close');
      await cam(2400, 0, 2700, 3200, 0.01, 1.45);
      await shot3('ws4-xray-buildup-200-door-top');
      // a ray along the wall inside the gap between the frame and the base (y = 200 − 12.5 − 50 − 70): no part at all
      const rayAlong = (y, z, x0, x1) =>
        pg.evaluate(
          ({ y, z, x0, x1 }) => {
            const g = window.__g;
            g.updateMatrixWorld(true);
            const ms = [];
            g.traverse(m => m.isMesh && !(m.userData && m.userData.edge) && ms.push(m));
            for (const m of ms) m.material.side = THREE.DoubleSide;
            const rc = new THREE.Raycaster(new THREE.Vector3(x0, y, z), new THREE.Vector3(1, 0, 0), 0, x1 - x0);
            return [...new Set(rc.intersectObjects(ms, false).map(h => (h.object.userData && h.object.userData.part) || ''))];
          },
          { y, z, x0, x1 }
        );
      const gapParts = await rayAlong(70, 600, 100, 1800);
      console.log('in the gap: ' + JSON.stringify(gapParts));
      ok(gapParts.length === 0, 'the gap between the frame and the base is empty: ' + JSON.stringify(gapParts));
      // 2) the wedge 20…300 mm on ПП 60/27: three parts
      parts = await layers([W[1]], true);
      console.log('parts wedge ПП: ' + JSON.stringify(parts));
      ok(parts.some(p => /Ротбанд — выравнивающий слой/.test(p)), 'plaster part');
      ok(parts.includes('Стойки ПП 60/27') && parts.some(p => /^Подвес прямой/.test(p)), 'the part on hangers: ПП 60/27');
      ok(parts.includes('Стойки ПС 50/50') && parts.includes('Направляющие ПН 50/40'), 'the part «as a partition»: ПС 50 / ПН 50');
      ok(!parts.some(p => /директор|удлин/i.test(p)), 'no directors, no long brackets');
      await cam(3000, 3500, 1300, 7500, 0.5, 0.35);
      await shot3('ws4-xray-wedge-20-300');
      await cam(3000, 3500, 2700, 5200, 0.01, 1.45);
      await shot3('ws4-xray-wedge-20-300-top');
      await cam(3000, 3600, 1300, 2600, 0.3, 0.3);
      await shot3('ws4-xray-wedge-border');
      await cam(3000, 3560, 2700, 1500, 0.01, 1.45);
      await shot3('ws4-xray-wedge-border-top');
      // a ray across the wall at a hanger height: hangers only before the border
      const rayAcross = x =>
        pg.evaluate(x => {
          const g = window.__g;
          g.updateMatrixWorld(true);
          const ms = [];
          g.traverse(m => m.isMesh && !(m.userData && m.userData.edge) && ms.push(m));
          const out = new Set();
          for (const z of [500, 1500, 2500])
            for (let dx = -40; dx <= 40; dx += 8) {
              const rc = new THREE.Raycaster(new THREE.Vector3(x + dx, 4100, z), new THREE.Vector3(0, -1, 0), 0, 1200);
              for (const h of rc.intersectObjects(ms, false)) out.add((h.object.userData && h.object.userData.part) || '');
            }
          return [...out];
        }, x);
      const brX = g2.br.map(b => b[0]);
      const hung = await rayAcross(brX[0]),
        fr = await rayAcross(4843);
      console.log('across hung: ' + JSON.stringify(hung) + ' free: ' + JSON.stringify(fr));
      ok(hung.some(p => /^Подвес прямой/.test(p)) && hung.some(p => /^Стойки ПП 60\/27/.test(p)), 'a hanger at a stud of the hung part');
      ok(!fr.some(p => /Подвес|Кронштейн/.test(p)) && fr.some(p => /^Листы/.test(p)), 'no hanger in the free part');
      parts = await layers([W[1]], false);
      await cam(3000, 3500, 1300, 7500, 0.5, 0.35);
      await shot3('ws4-layers-wedge-20-300');
      // 3) the wedge on ПС 50
      parts = await layers([W[2]], true);
      ok(parts.includes('Стойки ПС 50/50') && parts.some(p => /^Подвес прямой/.test(p)) && !parts.includes('Стойки ПП 60/27'), 'the wedge on ПС 50');
      await cam(3000, 7000, 1300, 7500, 0.5, 0.35);
      await shot3('ws4-xray-wedge-ps50');
      await cam(3000, 7000, 2700, 5200, 0.01, 1.45);
      await shot3('ws4-xray-wedge-ps50-top');
      await pg.evaluate(() => {
        window.__kontur.V3.scene.remove(window.__g);
        window.__g = null;
      });
      // the constructor: the hint of the type
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.setView('2d');
        K.openWT('wt_ws4o');
      });
      await pg.waitForSelector('#buForm', { timeout: 20000 });
      await pg.waitForTimeout(1200);
      await pg.screenshot({ path: path.join(OUT, 'ws4-dialog-hint.png') });
      const hint = await pg.evaluate(() => [...document.querySelectorAll('#buForm .hint')].map(e => e.textContent).join(' || '));
      console.log('hint: ' + hint);
      ok(/Зазор до основы 137[.,]5 мм · каркас не крепится к основе, работает как перегородка/.test(hint) && !/Кронштейн/.test(hint), 'the hint of the constructor: ' + hint);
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
