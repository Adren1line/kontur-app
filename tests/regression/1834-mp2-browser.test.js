// mp2 in a real browser (playwright): the longer TECE elbows on the plates with a tile and the plywood backing — ПС50 / ПС75 / aerated concrete, one, two and three outlets; the view from the room («Рентген») and
// the side view of a cut through the axis of an outlet (the end of the thread against the tile): tests/out/mp2-*.png. The models are drawn, no page errors.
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
    const ROOT = path.join(__dirname, '..', '..'),
      DIST = path.join(ROOT, 'dist'),
      OUT = path.join(ROOT, 'tests', 'out'),
      THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    fs.mkdirSync(OUT, { recursive: true });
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
    const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
      const pg = await (await b.newContext({ viewport: { width: 1200, height: 860 } })).newPage();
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
      await pg.goto(`http://127.0.0.1:${srv.address().port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      // [picture, wall, the parameters of the outlet, the articles]
      const V = { valve: true };
      const CASES = [
        ['ps50-1', 'ps50', { sys: 'h', ...V }, ['721005', '768502', 'подрезан']],
        ['ps50-2', 'ps50', { pitch: 150, ...V }, ['721005', '768502', 'подрезан']],
        ['ps50-3', 'ps50', { sys: 'hgc', pitch: 75, ...V }, ['721005', '768502', 'подрезан']],
        ['ps75-1', 'ps75', { sys: 'h', ...V }, ['720527', '768502', 'на чистовой']],
        ['ps75-2', 'ps75', { pitch: 150, ...V }, ['720528', '768502', 'на чистовой']],
        ['ps75-3', 'ps75', { sys: 'hgc', pitch: 75, ...V }, ['721005', '768502', 'на чистовой']],
        ['ps50x2-1', 'ps50x2', { sys: 'h', ...V }, ['721005', '768502']],
        ['ps50x2-2', 'ps50x2', { pitch: 150, ...V }, ['721005', '768502']],
        ['ps75x2-1', 'ps75x2', { sys: 'h', ...V }, ['720527', '768502']],
        ['ps75x2-2', 'ps75x2', { pitch: 150, ...V }, ['720528', '768502']],
        ['ps75x2-3', 'ps75x2', { sys: 'hgc', pitch: 75, ...V }, ['721005', '768502']],
        ['ps75-d20', 'ps75', { d: 20, ...V }, ['720528', 'удлинитель']],
        ['ps75-kit-720550', 'ps75', { fix: '720550', ...V }, ['720550', 'удлинитель']],
        ['gb-1', 'gb', { sys: 'h', ...V }, ['720527', '768502', 'на чистовой']],
        ['gb-2', 'gb', { pitch: 150, ...V }, ['720528', '768502', 'на чистовой']],
        ['gb-3', 'gb', { sys: 'hgc', pitch: 75, ...V }, ['721005', '768503']]
      ];
      const info = await pg.evaluate(CASES => {
        const K = window.__kontur;
        K.sample('villa');
        K.S.ents.length = 0;
        const base = K.S.wtypes.find(t => t.id === 'wt_c111');
        K.S.wtypes.push(
          { ...base, id: 'wt_ps50', prof: 50, name: 'С111 ПС50' },
          { ...base, id: 'wt_ps75', prof: 75, name: 'С111 ПС75' }
        );
        const base2 = K.S.wtypes.find(t => t.id === 'wt_c112');
        K.S.wtypes.push({ ...base2, id: 'wt_ps50x2', prof: 50 }, { ...base2, id: 'wt_ps75x2', prof: 75 });
        const WT = {
          ps50x2: ['wt_ps50x2', 100],
          ps75x2: ['wt_ps75x2', 125],
          ps50: ['wt_ps50', 75],
          ps75: ['wt_ps75', 100],
          gb: ['wt_gb', 200]
        };
        const out = [];
        CASES.forEach(([name, k, cfg], i) => {
          const y = i * 1500,
            [wt, th] = WT[k];
          const w = K.addEnt({
            type: 'wall',
            a: K.P(-1200, y),
            b: K.P(1200, y),
            th,
            h: 1000,
            z: 0,
            wt,
            layer: 'Стены'
          });
          w.zones = [
            {
              id: 'z' + i,
              side: -1,
              x0: 0,
              x1: 2400,
              z0: 0,
              z1: 1000,
              k: 'tile',
              col: '#9fc3d8',
              th: 10,
              mount: 'surface',
              joint: 'tile'
            }
          ];
          const G = K.gklWall && K.gklWall(w);
          // between two studs of the frame
          let x = 0;
          if (G && G.studs) {
            const xs = [...new Set(G.studs.filter(s => s.kind !== 'short').map(s => s.x))].sort((a, b) => a - b);
            const j = xs.findIndex((v, n) => n && v - xs[n - 1] > 500 && v > 900);
            if (j > 0) x = -1200 + (xs[j] + xs[j - 1]) / 2;
          }
          const f = K.addEnt({
            type: 'fix',
            kind: 'wout',
            p: K.P(x, y - th / 2),
            rot: 0,
            host: w.id,
            z: 0,
            cfg: { ...K.FIXK.wout.cfg(), ...K.FIXK.wout.cfgNew(), sew: 0, ...cfg },
            layer: 'Сантехника'
          });
          for (const q of K.portsOf(f))
            K.addEnt({
              type: 'pipe',
              sys: q.s,
              d: cfg.d || 16,
              mat: 'PE-Xc (PEX) сшитый полиэтилен',
              pts: [
                [q.p.x, q.p.y - 400, 40],
                [q.p.x, q.p.y, 40],
                [q.p.x, q.p.y, q.z]
              ].map(p => Object.assign(K.P(p[0], p[1]), { z: p[2] })),
              z: 40,
              layer: 'Водоснабжение',
              ins: 0
            });
          out.push({ x: x + (K.portsOf(f)[0].p.x - x), y, th });
        });
        K.changed();
        K.S.x.cats3 = { gkl: 'ghost', finish: 'off', tape: 'ghost', ins: 'ghost', struct: 'ghost' };
        K.setView('3d');
        K.changed();
        return out;
      }, CASES);
      const ready = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 240000 }
        );
      await ready();
      await pg.waitForTimeout(6000);
      await ready();
      const tags = await pg.evaluate(() => {
        const K = window.__kontur;
        return K.S.ents.filter(e => e.kind === 'wout').map(e => K.FIXK.wout.info(e).join(' '));
      });
      const only = process.env.MP2_ONLY;
      for (let i = 0; i < CASES.length; i++) {
        const [name, , , arts] = CASES[i],
          { x, y, th } = info[i];
        ok(arts.every(a => tags[i].includes(a)) && !/--bad|--warn/.test(tags[i]), name + ': ' + tags[i]);
        if (only && !name.includes(only)) continue;
        await pg.evaluate(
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
          { x, y: y - th / 2, z: 520, dist: 620, az: 0.55, el: 0.35 }
        );
        await pg.waitForTimeout(1500);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, `mp2-${name}.png`), timeout: 180000 });
        // the side view: the real meshes of the scene sliced by the plane through the axis of the first outlet, drawn as a section with the finished face
        const url = await pg.evaluate(
          ({ x, y0, fin, skin, name, text }) => {
            const K = window.__kontur,
              s = 5,
              cv = document.createElement('canvas');
            cv.width = 1150;
            cv.height = 1000;
            const c = cv.getContext('2d');
            c.fillStyle = '#fff';
            c.fillRect(0, 0, cv.width, cv.height);
            // y0 — the face of the wall; the room is on the left
            const X = y => 520 + (y - y0) * s,
              Z = z => 480 - (z - 550) * s;
            const A = new THREE.Vector3(),
              B = new THREE.Vector3();
            for (const o of K.V3.objs.values())
              o.obj.traverse(m => {
                const g = m.isMesh && m.geometry && m.geometry.attributes.position;
                if (!g) return;
                m.updateWorldMatrix(true, false);
                if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
                const bb = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
                if (bb.min.x > x || bb.max.x < x || bb.max.y < y0 - 140 || bb.min.y > y0 + 140) return;
                const ix = m.geometry.index,
                  n = ix ? ix.count : g.count,
                  mat = Array.isArray(m.material) ? m.material[0] : m.material;
                const col =
                  mat && mat.color
                    ? '#' + mat.color.clone().convertLinearToSRGB().multiplyScalar(0.7).getHexString()
                    : '#333';
                c.strokeStyle = col;
                c.lineWidth = 2;
                c.beginPath();
                const P = i =>
                  new THREE.Vector3().fromBufferAttribute(g, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld);
                for (let i = 0; i + 2 < n; i += 3) {
                  const T = [P(i), P(i + 1), P(i + 2)],
                    q = [];
                  for (let k = 0; k < 3; k++) {
                    A.copy(T[k]);
                    B.copy(T[(k + 1) % 3]);
                    if (A.x > x === B.x > x) continue;
                    const f = (x - A.x) / (B.x - A.x);
                    q.push([X(A.y + (B.y - A.y) * f), Z(A.z + (B.z - A.z) * f)]);
                  }
                  if (q.length === 2) {
                    c.moveTo(...q[0]);
                    c.lineTo(...q[1]);
                  }
                }
                c.stroke();
              });
            c.setLineDash([12, 8]);
            c.strokeStyle = '#d02020';
            c.beginPath();
            c.moveTo(X(y0 - fin), 60);
            c.lineTo(X(y0 - fin), 980);
            c.stroke();
            c.strokeStyle = '#888';
            c.beginPath();
            c.moveTo(X(y0 + skin), 60);
            c.lineTo(X(y0 + skin), 980);
            c.stroke();
            c.font = '20px sans-serif';
            c.fillStyle = '#666';
            c.fillText(skin > 10 ? 'лицо стоек' : 'лицо кладки', X(y0 + skin) + 8, 80);
            c.fillStyle = '#d02020';
            c.font = '20px sans-serif';
            c.fillText('чистовая поверхность', X(y0 - fin) - 225, 80);
            c.fillStyle = '#111';
            c.fillText(name + ' — ' + text.slice(0, 95), 12, 26);
            c.fillText(text.slice(95, 200), 12, 50);
            return cv.toDataURL();
          },
          {
            x: x + 0.13,
            y0: y - th / 2,
            fin: 13,
            skin: CASES[i][1] === 'gb' ? 10 : /x2/.test(CASES[i][1]) ? 25 : 12.5,
            name,
            text: (tags[i].match(/TECE \d+[^<]*/) || [''])[0]
          }
        );
        fs.writeFileSync(path.join(OUT, `mp2-${name}-side.png`), Buffer.from(url.split(',')[1], 'base64'));
        if (!/^ps(50|75)-2$/.test(name)) continue;
        // the plan of the backing: the same meshes sliced at 35 mm over the axes — the studs, the sheet, the angles and the block in the open stud
        const plan = await pg.evaluate(
          ({ xc, y0, z, name, i, cav }) => {
            const K = window.__kontur,
              s = 2.4,
              cv = document.createElement('canvas');
            cv.width = 1700;
            cv.height = 430;
            const c = cv.getContext('2d');
            c.fillStyle = '#fff';
            c.fillRect(0, 0, cv.width, cv.height);
            const X = x => 850 + (x - xc) * s,
              Y = y => 330 - (y - y0) * s;
            for (const o of K.V3.objs.values())
              o.obj.traverse(m => {
                const g = m.isMesh && m.geometry && m.geometry.attributes.position;
                if (!g) return;
                m.updateWorldMatrix(true, false);
                if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
                const bb = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
                if (bb.min.z > z || bb.max.z < z || bb.max.y < y0 - 60 || bb.min.y > y0 + 140) return;
                const ix = m.geometry.index,
                  n = ix ? ix.count : g.count,
                  mat = Array.isArray(m.material) ? m.material[0] : m.material;
                c.strokeStyle =
                  mat && mat.color
                    ? '#' + mat.color.clone().convertLinearToSRGB().multiplyScalar(0.65).getHexString()
                    : '#333';
                c.lineWidth = 2;
                c.beginPath();
                for (let i = 0; i + 2 < n; i += 3) {
                  const T = [0, 1, 2].map(j =>
                      new THREE.Vector3()
                        .fromBufferAttribute(g, ix ? ix.getX(i + j) : i + j)
                        .applyMatrix4(m.matrixWorld)
                    ),
                    q = [];
                  for (let j = 0; j < 3; j++) {
                    const A = T[j],
                      B = T[(j + 1) % 3];
                    if (A.z > z === B.z > z) continue;
                    const f = (z - A.z) / (B.z - A.z);
                    q.push([X(A.x + (B.x - A.x) * f), Y(A.y + (B.y - A.y) * f)]);
                  }
                  if (q.length === 2) {
                    c.moveTo(...q[0]);
                    c.lineTo(...q[1]);
                  }
                }
                c.stroke();
              });
            // the studs of the frame (instanced in the scene: drawn by their data — the web, the flanges 50, the lips)
            const w = K.S.ents.filter(e => e.type === 'wall')[i];
            c.strokeStyle = '#3d6fb0';
            c.lineWidth = 3;
            for (const st of K.gklWall(w).studs) {
              if (st.z0 > z || st.z1 < z) continue;
              const x0 = w.a.x + st.x,
                x1 = x0 + st.dir * 50,
                a = y0 + 12.5,
                b = a + cav;
              c.beginPath();
              c.moveTo(X(x1), Y(a + 6));
              for (const q of [
                [x1, a],
                [x0, a],
                [x0, b],
                [x1, b],
                [x1, b - 6]
              ])
                c.lineTo(X(q[0]), Y(q[1]));
              c.stroke();
            }
            c.fillStyle = '#111';
            c.font = '20px sans-serif';
            c.fillText(
              name +
                ' — план на 35 мм выше осей: стойки, фанера 18, уголки 25×25×2, брусок в открытой стойке; помещение — снизу',
              12,
              26
            );
            return cv.toDataURL();
          },
          { xc: x + 75, y0: y - th / 2, z: 585, name, i, cav: /50/.test(name) ? 50 : 75 }
        );
        fs.writeFileSync(path.join(OUT, `mp2-${name}-plan.png`), Buffer.from(plan.split(',')[1], 'base64'));
      }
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
