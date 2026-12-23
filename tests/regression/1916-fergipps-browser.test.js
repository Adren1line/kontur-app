// pf1: the profiles Fergipps in a real browser on a small scene of its own (a wall, a plasterboard ceiling, a floor cover): the section of every node seen along the
// profile (the free end of the run), views from the room, the caps of the sections with cavities, the sheet «Профили». Pictures tests/out/fg-*.png (looked at by eye).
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
    const only = process.env.FG_ONLY ? process.env.FG_ONLY.split(',') : null;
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
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 760 } })).newPage();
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
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 90000 });
      const scene = o =>
        pg.evaluate(o => {
          const K = window.__kontur,
            P = K.P;
          K.sample('villa');
          K.S.ents.length = 0;
          K.S.x.cut = { mode: 'off', h: 400 };
          K.S.x.top = {};
          const wt = K.S.wtypes.find(t => t.kind === 'knauf') || K.S.wtypes[0];
          const w = K.addEnt({
            type: 'wall',
            a: P(0, 0),
            b: P(1500, 0),
            th: 100,
            h: 2700,
            z: 0,
            wt: wt.id,
            layer: 'Стены'
          });
          const face = 50;
          const floor = o.zone === 'floor';
          if (!floor)
            K.addEnt({
              type: 'ceil',
              kind: o.film ? 'stretch' : 'gkl',
              sys: 'П113',
              layers: 1,
              sheet: 'ГКЛ',
              sht: o.sht || '',
              z: 2500,
              gap: o.gap || 200,
              stepC: 500,
              stepB: 1000,
              stepH: 900,
              str: { mat: 'pvc', fin: 'mat', col: '#f5f5f2', prof: 'shadow' },
              fin: { col: '#f1f0ea' },
              pts: [P(0, face), P(1500, face), P(1500, 900), P(0, 900)],
              layer: 'Потолки'
            });
          const prof = {
            type: 'trim',
            kind: o.kind,
            prof: 'fg_' + o.id,
            zone: o.zone || 'ceil',
            z: floor ? 0 : 2500,
            side: 'L',
            closed: false,
            layer: 'Переходные элементы'
          };
          prof.color = o.col || '#c3c8ce';
          let e;
          if (o.cur) {
            e = K.addEnt({
              type: 'curtain',
              kind: o.cur,
              a: P(0, face),
              b: P(1500, face),
              rows: 2,
              off: 160,
              z: 2500,
              ceil: 2500,
              rcol: '#c3c8ce',
              drape: !!o.drape,
              tulle: true,
              open: 0.4,
              full: 2,
              col: '#7d8c96',
              tcol: '#f5f2ea',
              layer: 'Отделка'
            });
          } else if (o.vent) {
            e = K.addEnt({
              type: 'hvu',
              kind: 'plen',
              gr: 'fg_vp23',
              p: P(750, 300),
              rot: 0,
              L: 1200,
              n: 2,
              z: 2500,
              flow: 100,
              layer: 'Вентиляция'
            });
          } else if (o.wall) {
            K.perf.trimWallAdd(o.kind, w, 1, { ...prof, pts: [], rec: o.rec || undefined });
            e = K.S.ents.find(x => x.type === 'trim');
          } else
            e = K.addEnt({
              ...prof,
              pts: o.edge ? [P(1500, 900), P(0, 900)] : [P(0, o.y || face), P(1500, o.y || face)]
            });
          if (o.led) K.XT.ledline.srcAdd(e);
          K.changed();
          K.setView('3d');
          return e.id;
        }, o);
      const idle = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 90000 }
        );
      // the section of the node by the plane x = const through the built 3D: the segments of every element [type, colour, [[y, z, y, z], …]] and the common area of
      // the profile with the other bodies, mm² (the grid 0,2 mm, even–odd rule mesh by mesh)
      const slice = (id, X, y, z, h) =>
        pg.evaluate(
          ({ id, X, y, z, h }) => {
            const K = window.__kontur,
              res = [];
            for (const [k, { obj: o }] of K.V3.objs) {
              if (!o) continue;
              const e = K.S.ents.find(q => q.id === k);
              if (!e) continue;
              o.updateMatrixWorld(true);
              o.traverse(m => {
                if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
                const p = m.geometry.attributes.position,
                  ix = m.geometry.index,
                  n = ix ? ix.count : p.count;
                const v = [0, 1, 2].map(() => new THREE.Vector3()),
                  seg = [];
                for (let i = 0; i + 2 < n; i += 3) {
                  for (let j = 0; j < 3; j++)
                    v[j].fromBufferAttribute(p, ix ? ix.getX(i + j) : i + j).applyMatrix4(m.matrixWorld);
                  const c = [];
                  for (let j = 0; j < 3; j++) {
                    const a = v[j],
                      b = v[(j + 1) % 3];
                    if (a.x > X !== b.x > X) {
                      const t = (X - a.x) / (b.x - a.x);
                      c.push(a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
                    }
                  }
                  if (c.length === 4 && Math.hypot(c[0] - c[2], c[1] - c[3]) > 1e-4) seg.push(c);
                }
                const mt = Array.isArray(m.material) ? m.material[0] : m.material;
                if (seg.length)
                  res.push({
                    id: k,
                    type: e.type,
                    part: m.userData.part || '',
                    col: mt && mt.color ? '#' + mt.color.getHexString() : '#888',
                    seg
                  });
              });
            }
            const near = q =>
              q.seg.filter(
                c =>
                  Math.min(c[0], c[2]) < y + h &&
                  Math.max(c[0], c[2]) > y - h &&
                  Math.min(c[1], c[3]) < z + h &&
                  Math.max(c[1], c[3]) > z - h
              );
            const spans = (seg, zz) => {
              const o = [];
              for (const c of seg)
                if (c[1] > zz !== c[3] > zz) o.push(c[0] + ((c[2] - c[0]) * (zz - c[1])) / (c[3] - c[1]));
              return o.sort((a, b) => a - b);
            };
            const inS = (o, v) => {
              let n = 0;
              for (const q of o) if (q < v) n++;
              return n % 2 === 1;
            };
            const out = {};
            const A = res.filter(r => r.id === id);
            for (const B of res.filter(r => r.id !== id)) {
              let k = 0;
              for (let zz = z - h; zz < z + h; zz += 0.2) {
                const b_ = spans(B.seg, zz + 0.013);
                if (!b_.length) continue;
                for (const a of A) {
                  const a_ = spans(a.seg, zz + 0.013);
                  for (let i = 0; i + 1 < a_.length; i += 2)
                    for (let v = a_[i] + 0.1; v < a_[i + 1]; v += 0.2) if (inS(b_, v)) k++;
                }
              }
              out[B.type] = (out[B.type] || 0) + k * 0.04;
            }
            return { res: res.map(r => ({ ...r, seg: near(r) })).filter(r => r.seg.length), out };
          },
          { id, X, y, z, h }
        );
      const COL = {
        wall: '#7a6a55',
        ceil: '#a0743c',
        trim: '#c0392b',
        curtain: '#c0392b',
        hvu: '#c0392b',
        ledline: '#ff9d00'
      };
      const cells = [];
      const drawSlice = (name, r, y, z, h) => {
        const k = 440 / h,
          W = 560,
          H = 480;
        // the room is on the right of the wall: y to the right
        const X_ = v => (W / 2 + (v - y) * k).toFixed(1),
          Y_ = v => (20 + H / 2 - (v - z) * k).toFixed(1);
        const g = r.res.map(
          q =>
            `<path d="${q.seg.map(c => `M${X_(c[0])} ${Y_(c[1])}L${X_(c[2])} ${Y_(c[3])}`).join('')}" stroke="${COL[q.type] || '#777'}" stroke-width="${q.type === 'wall' || q.type === 'ceil' ? 1.2 : 1.6}" fill="none"/>`
        );
        cells.push(
          `<svg width="${W}" height="${H + 24}" style="border:1px solid #ccc;margin:3px" font-family="Arial"><text x="8" y="18" font-size="15">${name} · общая площадь с телами: ${
            Object.entries(r.out)
              .map(([t, v]) => t + ' ' + v.toFixed(1))
              .join(', ') || '—'
          } мм²</text><path d="M20 ${H + 10}h${10 * k}" stroke="#000" stroke-width="2"/><text x="24" y="${H + 4}" font-size="12">10 мм</text>${g.join('')}</svg>`
        );
      };
      const cam = (t, pos, fov) =>
        pg.evaluate(
          ({ t, pos, fov }) => {
            const V3 = window.__kontur.V3;
            const T = new THREE.Vector3(...t);
            V3.ctl.target.copy(T);
            V3.cam.position.set(...pos);
            V3.cam.fov = fov;
            V3.cam.updateProjectionMatrix();
            V3.cam.lookAt(T);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            window.__kontur.req3 && window.__kontur.req3();
          },
          { t, pos, fov }
        );
      const shot = async name => {
        await pg.waitForTimeout(700);
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'fg-' + name + '.png') });
      };
      // [name, scene, y of the picture centre, z, height of the picture in mm]
      const L = [
        ['pp6', { id: 'pp6', kind: 'shadowC' }, 75, 2510, 90],
        ['tp12-12', { id: 'tp12-12', kind: 'shadowC', led: 1, col: '#23262a' }, 75, 2510, 90],
        ['tp12-95', { id: 'tp12-95', kind: 'shadowC', sht: 9.5, col: '#23262a' }, 75, 2510, 90],
        ['tp20-12', { id: 'tp20-12', kind: 'shadowC', led: 1 }, 80, 2512, 95],
        ['bp80', { id: 'bp80', kind: 'shadowC', led: 1 }, 80, 2530, 120],
        ['delta', { id: 'delta', kind: 'shadowC', film: 1, col: '#23262a' }, 75, 2515, 100],
        ['tv50', { id: 'tv50', kind: 'shadowC', edge: 1, led: 1 }, 860, 2520, 110],
        ['sl35', { id: 'sl35', kind: 'ledR', y: 300, led: 1 }, 300, 2510, 110],
        ['st50', { id: 'st50', kind: 'ledR', y: 300, led: 1 }, 300, 2515, 130],
        ['rp12', { id: 'rp12', kind: 'joint', y: 300, led: 1 }, 300, 2510, 70],
        ['p11', { id: 'p11', kind: 'joint', y: 300, col: '#23262a' }, 300, 2506, 45],
        ['vp23', { id: 'vp23', vent: 1 }, 270, 2545, 190],
        ['ok40', { id: 'ok40', cur: 'fg_ok40' }, 210, 2505, 60],
        ['sk60', { id: 'sk60', cur: 'fg_sk60', led: 1 }, 210, 2520, 140],
        ['m02w', { id: 'm02-wall', cur: 'fg_m02w', led: 1 }, 130, 2520, 190],
        ['m02', { id: 'm02-mid', cur: 'fg_m02', led: 1 }, 210, 2520, 180],
        ['micro', { id: 'micro', kind: 'plinth', zone: 'floor', wall: 1 }, 60, 4, 34],
        ['microl', { id: 'microl', kind: 'plinth', zone: 'floor', wall: 1, col: '#23262a' }, 60, 10, 50],
        ['microled', { id: 'microled', kind: 'plinth', zone: 'floor', wall: 1, led: 1, col: '#23262a' }, 60, 15, 60],
        ['hp80', { id: 'hp80', kind: 'hplinth', zone: 'floor', wall: 1, rec: 1, col: '#23262a' }, 50, 50, 140],
        ['pp30', { id: 'pp30', kind: 'hplinth', zone: 'floor', wall: 1, rec: 1 }, 50, 12, 60],
        ['pled', { id: 'pled', kind: 'hplinth', zone: 'floor', wall: 1, rec: 1, led: 1, col: '#23262a' }, 50, 28, 80],
        ['rev20', { id: 'rev20', kind: 'hplinth', zone: 'floor', wall: 1, rec: 1 }, 50, 20, 60]
      ];
      const clash = [];
      for (const [name, o, y, z, h] of L) {
        if (only && !only.includes(name)) continue;
        const id = await scene(o);
        await idle();
        ok(await pg.evaluate(id => !!window.__kontur.V3.objs.get(id), id), name + ': 3D is built');
        const r = await slice(id, 733.3, y, z, h);
        drawSlice(name, r, y, z, h);
        clash.push([name, r.out]);
      }
      if (cells.length) {
        const p3 = await (await b.newContext({ viewport: { width: 1730, height: 900 } })).newPage();
        await p3.setContent('<body style="margin:4px;width:1720px;font-size:0">' + cells.join('') + '</body>');
        await p3.screenshot({ path: path.join(OUT, 'fg-nodes.png'), fullPage: true });
        console.log(clash.map(([n, o]) => n + ' ' + JSON.stringify(o)).join('\n'));
      }
      for (const [n, o] of clash)
        ok(
          (o.ceil || 0) < 1 && (o.ledline || 0) < 1,
          n + ': the metal is in the sheet or in the strip: ' + JSON.stringify(o)
        );
      // from the room
      for (const [name, o, t, pos] of [
        ['room-tp20', { id: 'tp20-12', kind: 'shadowC', led: 1, gap: 13 }, [40, 75, 2508], [-130, 190, 2455]],
        ['room-bp80', { id: 'bp80', kind: 'shadowC', led: 1, gap: 13 }, [40, 85, 2525], [-190, 230, 2450]],
        ['room-tv50', { id: 'tv50', kind: 'shadowC', edge: 1, led: 1, gap: 13 }, [40, 865, 2520], [-160, 1010, 2590]],
        ['room-sl35', { id: 'sl35', kind: 'ledR', y: 300, led: 1, gap: 13 }, [40, 300, 2505], [-170, 390, 2430]],
        ['room-st50', { id: 'st50', kind: 'ledR', y: 300, led: 1, gap: 13 }, [40, 300, 2515], [-190, 370, 2450]],
        ['room-line', { id: 'sl35', kind: 'ledR', y: 300, led: 1 }, [500, 300, 2500], [-250, 600, 2150]],
        ['room-vp23', { id: 'vp23', vent: 1, gap: 13 }, [300, 300, 2550], [-180, 30, 2790]],
        ['room-sk60', { id: 'sk60', cur: 'fg_sk60', led: 1, drape: 1, gap: 13 }, [60, 210, 2510], [-290, 330, 2420]],
        ['room-m02w', { id: 'm02-wall', cur: 'fg_m02w', led: 1, gap: 13 }, [60, 130, 2520], [-290, 270, 2410]],
        [
          'room-hp80',
          { id: 'hp80', kind: 'hplinth', zone: 'floor', wall: 1, rec: 1, col: '#23262a' },
          [60, 50, 55],
          [-160, 270, 160]
        ],
        [
          'room-pled',
          { id: 'pled', kind: 'hplinth', zone: 'floor', wall: 1, rec: 1, led: 1, col: '#23262a' },
          [40, 50, 28],
          [-90, 170, 20]
        ],
        [
          'room-lmax',
          { id: 'lmax', kind: 'plinth', zone: 'floor', wall: 1, col: '#23262a' },
          [40, 58, 12],
          [-70, 150, 60]
        ]
      ]) {
        if (only && !only.includes(name)) continue;
        await scene(o);
        await idle();
        await cam(t, pos, 40);
        await shot(name);
      }
      // the caps of the sections with cavities: the area of the triangles is the area of the metal (real three.js)
      const bad = await pg.evaluate(() => {
        const K = window.__kontur;
        return K.perf
          .fgProfiles()
          .map(p => {
            const s = p.pts,
              tri = THREE.ShapeUtils.triangulateShape(
                s.map(v => new THREE.Vector2(v[0], v[1])),
                []
              );
            const T = tri.reduce(
              (t, [a, b, c]) =>
                t + Math.abs((s[b][0] - s[a][0]) * (s[c][1] - s[a][1]) - (s[c][0] - s[a][0]) * (s[b][1] - s[a][1])) / 2,
              0
            );
            const A = Math.abs(
              s.reduce((t, a, i) => t + a[0] * s[(i + 1) % s.length][1] - s[(i + 1) % s.length][0] * a[1], 0) / 2
            );
            return [p.id, T, A];
          })
          .filter(([, T, A]) => Math.abs(T - A) > A * 0.01);
      });
      ok(!bad.length, 'the caps: ' + JSON.stringify(bad));
      // the sheet «Профили»
      const svg = await pg.evaluate(() => window.__kontur.perf.fgSheetSvg());
      const [, W, H] = svg.match(/width="(\d+)" height="(\d+)"/).map(Number);
      const p2 = await (await b.newContext({ viewport: { width: W, height: Math.min(H, 8000) } })).newPage();
      await p2.setContent('<body style="margin:0">' + svg + '</body>');
      await p2.screenshot({ path: path.join(OUT, 'fg-sheet-profiles.png'), fullPage: true });
      ok(!errs.length, 'page errors: ' + errs.slice(0, 3).join(' | '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (e) {
    console.log('FAIL ' + (e.stack || e));
    process.exitCode = 1;
  }
})();
