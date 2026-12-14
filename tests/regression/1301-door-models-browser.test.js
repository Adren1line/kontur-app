// dm1: the hardware models of an interior door in a real browser (door-models.js): card hinges PUNTO and a magnetic lock, Morelli hidden hinges, a lock under a
// cylinder with the cylinder 60 — closed and open 90°, close-ups at a hinge and at the lock (the leaf milled), horizontal sections through a hinge and through the
// lock (a clipping plane), and the demo house («Вилла») with the counts of the frame (triangles, draw calls) for the comparison before / after.
// Pictures tests/out/dm1-*.png (KONTUR_BEFORE=1 + KONTUR_DIST=<old dist>: dm1-before-*.png). No page errors.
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
    const BEFORE = !!process.env.KONTUR_BEFORE;
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    const OUT = path.join(ROOT, 'tests', 'out');
    const PRE = BEFORE ? 'dm1-before-' : 'dm1-';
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
      const pg = await (await b.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
      const errs = [];
      pg.on('pageerror', e => errs.push(e.message));
      await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
        const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
        if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
          return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
        return r.abort();
      });
      await pg.goto(`http://127.0.0.1:${port}/kontur.html`);
      await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
      const idle = () =>
        pg.waitForFunction(
          () => {
            const K = window.__kontur;
            return K.V3.objs && K.V3.objs.size > 0 && !(K.perf.sync3DBusy && K.perf.sync3DBusy());
          },
          null,
          { timeout: 300000 }
        );
      const cam = (t, dist, az, el) =>
        pg.evaluate(
          ({ t, dist, az, el }) => {
            const K = window.__kontur,
              V3 = K.V3;
            const T = new THREE.Vector3(t[0], t[1], t[2]);
            const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
            V3.ctl.minDistance = 1;
            V3.ctl.target.copy(T);
            V3.cam.position.copy(T).addScaledVector(dir, dist);
            V3.cam.lookAt(T);
            V3.cam.near = Math.min(V3.cam.near, 2);
            V3.cam.updateProjectionMatrix();
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
          },
          { t, dist, az, el }
        );
      const shot = async name => {
        await pg.waitForTimeout(1200);
        await idle();
        await pg.evaluate(() => window.__kontur.V3.ctl.domElement.setAttribute('data-visual3d', ''));
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, PRE + name + '.png'), timeout: 180000 });
      };
      // 1. the demo house: the overview and its counts
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.sample('villa');
        K.changed();
        K.setView('3d');
      });
      await idle();
      await pg.waitForTimeout(8000);
      await idle();
      // the counts of the frame: hook the renderer once
      await pg.evaluate(() => {
        const r = window.__kontur.V3.r,
          ro = r.render.bind(r);
        r.info.autoReset = false;
        r.render = (s, c) => {
          r.info.reset();
          const x = ro(s, c);
          window.__ri = { calls: r.info.render.calls, tris: r.info.render.triangles };
          return x;
        };
      });
      const doors = await pg.evaluate(() => window.__kontur.S.ents.filter(e => e.type === 'door').length);
      const counts = [];
      for (const [nm, t, d] of [
        ['villa-far', [6000, 4000, 1000], 26000],
        ['villa-near', [6000, 4000, 1000], 9000]
      ]) {
        await cam(t, d, 0.6, 0.55);
        await shot(nm);
        counts.push([nm, await pg.evaluate(() => window.__ri)]);
      }
      console.log('doors in the villa', doors, 'counts', JSON.stringify(counts));
      // the same house with the parametric door hardware (the plan of the models switched off) — the counts to compare
      if (!BEFORE) {
        await pg.evaluate(() => {
          const K = window.__kontur;
          window.__hp = K.XT.door.hwPlan;
          K.XT.door.hwPlan = null;
          for (const e of K.S.ents) if (e.type === 'door') e.cfg = Object.assign({}, e.cfg, { _dm1: 1 });
          K.changed();
        });
        await idle();
        await pg.waitForTimeout(6000);
        await idle();
        const c0 = [];
        for (const [nm, t, d] of [
          ['villa-far', [6000, 4000, 1000], 26000],
          ['villa-near', [6000, 4000, 1000], 9000]
        ]) {
          await cam(t, d, 0.6, 0.55);
          await pg.waitForTimeout(1500);
          await idle();
          c0.push([nm, await pg.evaluate(() => window.__ri)]);
        }
        console.log('the same villa, parametric door hardware', JSON.stringify(c0));
        await pg.evaluate(() => {
          const K = window.__kontur;
          K.XT.door.hwPlan = window.__hp;
          for (const e of K.S.ents) if (e.type === 'door') delete e.cfg._dm1;
        });
      }
      // 2. the test doors
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        const w = K.addEnt({ type: 'wall', a: K.P(0, 0), b: K.P(7000, 0), th: 120, h: 2700, z: 0, wt: K.S.curWt, layer: 'Стены' });
        const base = () => JSON.parse(JSON.stringify(K.XT.door.panel ? {} : {}));
        void base;
        const ids = {};
        const add = (t, f) => {
          const d = K.addEnt({ type: 'door', host: w.id, t, w: 900, h: 2100, layer: 'Двери' });
          K.XT.door.panel(d); // fills the default cfg
          f(d.cfg);
          return d.id;
        };
        ids.card = add(1200, c => {});
        ids.hid = add(3200, c => {
          c.mode = 'hidden';
          c.frame.prof = 'fr_hid';
          c.casing.a = c.casing.b = false;
          c.ext.on = false;
          c.hinges.type = 'hidden';
          c.hinges.count = 3;
        });
        ids.cyl = add(5200, c => {
          c.lock.type = 'cyl';
        });
        window.__ids = ids;
        K.changed();
      });
      await idle();
      await pg.waitForTimeout(6000);
      await idle();
      const ids = await pg.evaluate(() => window.__ids);
      // the centre of the parts of an entity by a regexp of the tag (the cluster k by x)
      const centre = (id, re, k = 0) =>
        pg.evaluate(
          ({ id, re, k }) => {
            const o = window.__kontur.V3.objs.get(id);
            if (!o) return null;
            o.obj.updateMatrixWorld(true);
            const R = new RegExp(re),
              P = [];
            o.obj.traverse(m => {
              const p = m.userData && m.userData.part;
              if (!(p && R.test(p) && m.geometry && m.geometry.attributes.position)) return;
              const a = m.geometry.attributes.position;
              for (let i = 0; i < a.count; i++) P.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld));
            });
            if (!P.length) return null;
            const C = [];
            for (const v of P) {
              const c = C.find(q => q.c.distanceTo(v) < 80);
              if (c) c.pts.push(v);
              else C.push({ c: v.clone(), pts: [v] });
            }
            C.sort((a, b) => b.c.z - a.c.z);
            const q = C[Math.min(k, C.length - 1)],
              c = new THREE.Box3().setFromPoints(q.pts).getCenter(new THREE.Vector3());
            return [c.x, c.y, c.z];
          },
          { id, re, k }
        );
      const clip = z =>
        pg.evaluate(z => {
          const r = window.__kontur.V3.r;
          r.clippingPlanes = z == null ? [] : [new THREE.Plane(new THREE.Vector3(0, 0, -1), z)];
          window.__kontur.req3();
        }, z);
      const setOpen = a =>
        pg.evaluate(a => {
          const K = window.__kontur;
          for (const e of K.S.ents) if (e.type === 'door') e.cfg.open = a;
          K.changed();
        }, a);
      const HINGE = BEFORE ? 'Петли' : 'PUNTO|Morelli|Подшипник',
        LOCK = BEFORE ? 'Замок' : 'Замок',
        STRIKE = 'Ответная';
      for (const a of [0, 90]) {
        await setOpen(a);
        await idle();
        await pg.waitForTimeout(3000);
        await idle();
        const tag = a ? 'open90' : 'closed';
        await cam([3200, 0, 1100], 6200, 0.5, 0.25);
        await shot('doors-' + tag);
        for (const [k, id] of Object.entries(ids)) {
          const h = await centre(id, HINGE);
          const l = await centre(id, LOCK);
          const st = await centre(id, STRIKE);
          console.log(tag, k, 'hinge', JSON.stringify(h), 'lock', JSON.stringify(l), 'strike', JSON.stringify(st));
          if (!BEFORE) ok(h && l, 'models in 3D: ' + k + ' ' + tag);
          // a hinge: closed — from the swing side (the barrel / the gap); open — from the doorway onto the edge of the leaf and the jamb
          if (h && k !== 'cyl') {
            await cam(h, a ? 230 : 260, a ? 0.35 : 2.7, 0.25);
            await shot(`${k}-hinge-${tag}`);
          }
          // the lock: open — the edge of the leaf with the faceplate (the tongue in the case), and the strike in the jamb from the doorway
          if (l && k !== 'hid') {
            await cam(l, 330, a ? 2.9 : 2.6, 0.25);
            await shot(`${k}-lock-${tag}`);
            if (a && st) {
              await cam(st, 260, -Math.PI / 2 + 0.25, 0.3);
              await shot(`${k}-strike-${tag}`);
            }
          }
          // horizontal sections (closed door): through a hinge and through the lock (the axis of the cylinder / the handle), seen from above
          if (!a && h && k !== 'cyl') {
            await clip(h[2]);
            await cam(h, 200, 0.05, 1.5);
            await shot(`${k}-hinge-section`);
            await clip(null);
          }
          if (!a && l && k !== 'hid') {
            const zc = k === 'cyl' ? l[2] - 40 : l[2] + 45;
            await clip(zc);
            await cam([l[0], l[1], zc], 300, 0.05, 1.5);
            await shot(`${k}-lock-section`);
            await clip(null);
          }
        }
      }
      // the mortises themselves (the owner: the rounded ends of the items must stay rounded in the cut): the door open 90°, the hardware and
      // the edges off; the same with the old box mortises (the box of each outline) for the comparison — dm1-box-*.png
      if (!BEFORE) {
        const hingeClosed = await (async () => {
          await setOpen(0);
          await idle();
          await pg.waitForTimeout(2500);
          await idle();
          return centre(ids.hid, HINGE);
        })();
        const pockets = async pre => {
          await setOpen(90);
          await idle();
          await pg.waitForTimeout(3000);
          await idle();
          // the hardware of the models off: their meshes go to a layer the camera does not see (the level of detail sets `visible` itself)
          const HWRE = 'PUNTO|Morelli|Подшипник|Блок регулировки|Винт регулировки|Замок магнитный|Замок врезной|Язычок|Ригель|Ответная|Цилиндров|Вертушка|Кулачок';
          await pg.evaluate(re => {
            const K = window.__kontur,
              R = new RegExp(re);
            K.V3.scene.traverse(m => {
              if ((m.isMesh || m.isLine) && m.userData && R.test(m.userData.part || '')) m.layers.set(31);
            });
            K.V3.edges = true;
            document.querySelector('[data-a="edges"]').click();
            K.req3();
          }, HWRE);
          const h = await centre(ids.hid, HINGE),
            l = await centre(ids.card, LOCK),
            st = await centre(ids.card, STRIKE),
            stc = await centre(ids.cyl, STRIKE);
          await cam(h, 200, 0.35, 0.2);
          await shot(pre + 'hid-pocket-leaf');
          await cam([hingeClosed[0] - 6, hingeClosed[1], hingeClosed[2]], 200, 1.25, 0.15);
          await shot(pre + 'hid-pocket-frame');
          await cam(l, 260, 2.9, 0.15);
          await shot(pre + 'faceplate-pocket');
          await cam(st, 220, -Math.PI / 2 + 0.25, 0.2);
          await shot(pre + 'strike-pocket');
          await cam(stc, 220, -Math.PI / 2 + 0.25, 0.2);
          await shot(pre + 'strike-cyl-pocket');
          await pg.evaluate(() => {
            const K = window.__kontur;
            K.V3.scene.traverse(m => m.layers.mask === 1 << 31 && m.layers.set(0));
            document.querySelector('[data-a="edges"]').click();
            K.req3();
          });
        };
        await pockets('');
        // the old way: every outline replaced by its box
        await pg.evaluate(() => {
          const K = window.__kontur,
            hp = K.XT.door.hwPlan;
          window.__hp2 = hp;
          const bbox = c => {
            if (!c.poly) return c;
            const u = c.poly.map(q => q[0]),
              v = c.poly.map(q => q[1]),
              lo = [0, 0, 0],
              hi = [0, 0, 0],
              ib = (c.a + 1) % 3,
              ic = (c.a + 2) % 3;
            lo[c.a] = Math.min(c.t0, c.t1);
            hi[c.a] = Math.max(c.t0, c.t1);
            lo[ib] = Math.min(...u);
            hi[ib] = Math.max(...u);
            lo[ic] = Math.min(...v);
            hi[ic] = Math.max(...v);
            return { box: [...lo, ...hi] };
          };
          K.XT.door.hwPlan = (...a) => {
            const p = hp(...a);
            if (p) {
              p.leafCuts = p.leafCuts.map(bbox);
              p.frameCuts = p.frameCuts.map(bbox);
            }
            return p;
          };
          for (const e of K.S.ents) if (e.type === 'door') e.cfg = Object.assign({}, e.cfg, { _box: 1 });
          K.changed();
        });
        await pockets('box-');
        await pg.evaluate(() => (window.__kontur.XT.door.hwPlan = window.__hp2));
      }
      ok(!errs.length, 'page errors: ' + errs.join(' | '));
      console.log('ALL OK');
    } finally {
      await b.close();
      srv.close();
    }
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
})();
