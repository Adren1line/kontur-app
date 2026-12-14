// lf1 (2026-12-14): the leaf and the frame of every door of the demo projects are in the 3D — meshes with a volume — closed and open 90°,
// near the camera and far from it, in the light build of a phone (390×844, meshState.lite; this test) and in the usual build (desktop
// 1000×700; 1341 runs this file with global.__lf1Forms = ['desktop']). In v59.218–v59.220 the light build drew the milled leaf
// (mb.cuts) only as its far stand-in (lod 'f'): near the camera a phone showed the hinges and the handles of a door with no leaf and no frame.
// Every door: the set of meshes drawn near (lod '' and 'n') and the set drawn far (lod '' and 'f') — view3d/scene.js lodApply — each holds
// the leaf and the frame. Two doors of the villa (card hinges, hidden Morelli) — also by the real camera (lodApply, visible meshes).
// The hardware models are served (dist/models over http, as 1301): without them nothing is milled and the test proves nothing.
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
    const FORMS = global.__lf1Forms || ['phone'];
    const ROOT = path.join(__dirname, '..', '..');
    const DIST = process.env.KONTUR_DIST || path.join(ROOT, 'dist');
    ok(fs.existsSync(path.join(DIST, 'models')), 'dist/models is not built (npm run build)');
    const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
    const UA =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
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
    const fails = [];
    let checked = 0,
      withModels = 0,
      cams = 0;
    try {
      for (const form of FORMS)
        for (const smp of ['villa', 'house', 'flat']) {
          // a fresh page for every demo: a whole villa visited near its doors holds gigabytes in swiftshader
          const ctx = await b.newContext(
            form === 'phone'
              ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: UA, deviceScaleFactor: 1 }
              : { viewport: { width: 1000, height: 700 } }
          );
          const pg = await ctx.newPage();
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
              { timeout: 400000 }
            );
          await pg.evaluate(s => {
            const K = window.__kontur;
            K.sample(s);
            K.changed();
            K.setView('3d');
          }, smp);
          await idle();
          await pg.waitForTimeout(2000);
          await idle();
          const lite = await pg.evaluate(() => window.__kontur.meshState.lite);
          ok(lite === (form === 'phone'), `${form}: the light build is ${lite}`);
          for (const open of [0, 90]) {
            await pg.evaluate(o => {
              const K = window.__kontur;
              for (const e of K.S.ents) if (e.type === 'door' && e.cfg && e.cfg.mode !== 'entry') e.cfg.open = o;
              K.changed();
            }, open);
            await pg.waitForTimeout(1000);
            await idle();
            await pg.waitForTimeout(500);
            await idle();
            // the volume of the leaf and of the frame of the doors: the meshes by the level of detail ('near' / 'far') or the visible ones ('shown')
            const measure = how =>
              pg.evaluate(how => {
                const K = window.__kontur,
                  out = [];
                const shown = m => {
                  for (let p = m; p; p = p.parent) if (!p.visible) return false;
                  return true;
                };
                const a = new THREE.Vector3(),
                  bq = new THREE.Vector3(),
                  cq = new THREE.Vector3(),
                  x = new THREE.Vector3();
                const PICK = {
                  near: m => m.userData.lod !== 'f',
                  far: m => m.userData.lod !== 'n',
                  shown
                };
                const volOf = (o, tag) => {
                  let v = 0;
                  o.traverse(m => {
                    if (!(m.isMesh && m.userData.part === tag && PICK[how.pick](m))) return;
                    const g = m.geometry,
                      P = g.attributes.position,
                      I = g.index,
                      n = I ? I.count : P.count;
                    for (let i = 0; i < n; i += 3) {
                      a.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(m.matrixWorld);
                      bq.fromBufferAttribute(P, I ? I.getX(i + 1) : i + 1).applyMatrix4(m.matrixWorld);
                      cq.fromBufferAttribute(P, I ? I.getX(i + 2) : i + 2).applyMatrix4(m.matrixWorld);
                      v += a.dot(x.crossVectors(bq, cq)) / 6;
                    }
                  });
                  return Math.abs(v);
                };
                for (const e of K.S.ents) {
                  if (e.type !== 'door' || (how.ids && !how.ids.includes(e.id))) continue;
                  const o = K.V3.objs.get(e.id);
                  if (!o) {
                    out.push({ id: e.id, none: true });
                    continue;
                  }
                  o.obj.updateMatrixWorld(true);
                  const lods = [];
                  let hw = false;
                  o.obj.traverse(m => {
                    if (m.isMesh && m.userData.part === 'Полотно') lods.push(m.userData.lod || '-');
                    if (m.isMesh && m.userData.hw) hw = true;
                  });
                  out.push({
                    id: e.id,
                    mode: (e.cfg && e.cfg.mode) || '',
                    hinges: (e.cfg && e.cfg.hinges && e.cfg.hinges.type) || '',
                    lods: lods.join(''),
                    hw,
                    leaf: volOf(o.obj, 'Полотно'),
                    frame: volOf(o.obj, 'Коробка')
                  });
                }
                return out;
              }, how);
            // a leaf of 600 × 1900 × 35 is 4·10⁷ mm³, a frame — some 10⁶
            const judge = (r, what) => {
              if (r.none || !(r.leaf > 1e7) || !(r.frame > 1e5))
                fails.push(
                  `${form} ${smp} door ${r.id} (${r.mode}/${r.hinges}) ${open}° ${what}: leaf ${Math.round(r.leaf || 0)}, frame ${Math.round(r.frame || 0)}, lods ${r.lods}`
                );
            };
            for (const pick of ['near', 'far'])
              for (const r of await measure({ pick })) {
                checked++;
                if (r.hw && r.mode !== 'entry') withModels++;
                judge(r, pick);
              }
            // the real camera at two doors of the villa: a card one and a hidden one
            if (smp !== 'villa') continue;
            const two = await pg.evaluate(() => {
              const D = window.__kontur.S.ents.filter(e => e.type === 'door' && e.cfg);
              return ['normal', 'hidden'].map(m => (D.find(e => e.cfg.mode === m) || {}).id).filter(Boolean);
            });
            ok(two.length === 2, 'the villa has a normal and a hidden door: ' + JSON.stringify(two));
            for (const id of two)
              for (const dist of [1500, 30000]) {
                await pg.evaluate(
                  ({ id, dist }) => {
                    const K = window.__kontur,
                      V3 = K.V3,
                      o = V3.objs.get(id);
                    const c = new THREE.Box3().setFromObject(o.obj).getCenter(new THREE.Vector3());
                    V3.ctl.minDistance = 1;
                    V3.ctl.target.copy(c);
                    V3.cam.position.set(c.x + dist * 0.6, c.y - dist * 0.6, c.z + dist * 0.4);
                    V3.cam.lookAt(c);
                    V3.ctl.update();
                    V3.ctl.dispatchEvent({ type: 'change' });
                    K.req3 && K.req3();
                  },
                  { id, dist }
                );
                await pg.waitForTimeout(300);
                for (const r of await measure({ pick: 'shown', ids: [id] })) {
                  cams++;
                  judge(r, 'camera ' + dist);
                }
              }
          }
          ok(!errs.length, `${form} ${smp}: page errors: ` + errs.slice(0, 3).join(' | '));
          await ctx.close();
        }
    } finally {
      await b.close();
      srv.close();
    }
    console.log(FORMS.join(), 'doors × states checked', checked, 'interior with hardware models', withModels, 'by the camera', cams);
    ok(checked >= 40 && cams === 8 * FORMS.length, 'too few doors checked: ' + checked + ' / ' + cams);
    ok(withModels > 0, 'no door has its hardware models: the models are not loaded, the test proves nothing');
    ok(!fails.length, 'a door without its leaf or frame in 3D: ' + fails.length + '\n' + fails.slice(0, 8).join('\n'));
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 6).join(' | '));
  }
})();
