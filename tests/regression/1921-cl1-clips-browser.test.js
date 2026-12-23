// The holders of the conduits and of the PPR / PE pipes in a real browser (cl1): a row of five clips with their conduits on the ceiling, a pair and a row of PPR pipes, a comb
// with PEX pipes, the same places before the models are loaded (the drawn holders) and after it; the speed on a scene with 500 clips. Pictures tests/out/cl1-*.png.
// @timeout 900
(async () => {
  try {
    const path = require('path');
    const setup = require('./_fa4-setup.js');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const { pg, b, srv, errs, OUT } = await setup({ ctx: { viewport: { width: 1200, height: 860 } } });
    const res = {};
    try {
      // the first pass: the files of the holders are on their way (the requests wait), then they come and the program itself rebuilds the items
      let hold = [];
      await pg.route(/models\/(gclip|pclip)-.*\.kmb/, r => (hold ? hold.push(r) : r.continue()));
      const idle = () =>
        pg.waitForFunction(() => window.__kontur.V3.objs && window.__kontur.V3.objs.size > 0 && !(window.__kontur.perf.sync3DBusy && window.__kontur.perf.sync3DBusy()), null, { timeout: 240000 });
      const cam = async (name, x, y, z, dist, az, el) => {
        await pg.evaluate(
          ({ x, y, z, dist, az, el }) => {
            const K = window.__kontur,
              V3 = K.V3,
              t = new THREE.Vector3(x, y, z);
            V3.ctl.target.copy(t);
            V3.cam.position.copy(t).addScaledVector(new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el)), dist);
            V3.cam.lookAt(t);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
            V3.ctl.domElement.setAttribute('data-visual3d', '');
          },
          { x, y, z, dist, az, el }
        );
        await pg.waitForTimeout(1200);
        await pg.locator('[data-visual3d]').screenshot({ path: path.join(OUT, 'cl1-' + name + '.png'), timeout: 180000 });
      };
      const scene = () => pg.evaluate(() => {
        const K = window.__kontur;
        if (!window.__cl1) K.sample('villa');
        K.S.ents.length = 0;
        K.changed();
        K.S.ents.length = 0;
        const lv = K.LV().list[0];
        K.addEnt({ type: 'slab', pts: [K.P(-300, -300), K.P(8300, -300), K.P(8300, 6300), K.P(-300, 6300)], th: lv.slab, z: lv.top, layer: 'Перекрытия' });
        for (const c of ['3×1,5', '3×1,5', '3×2,5', '3×1,5', '3×6'])
          K.addEnt({ type: 'wire', pts: [K.P(1000, 1000), K.P(6500, 1000)], group: 1, cable: 'ВВГнг(А)-LS ' + c, method: 'ceil', layer: 'Электрика' });
        const pipe = (sys, d, mat, y, z) => K.addEnt({ type: 'pipe', sys, d, mat, pts: [K.P(0, y), K.P(1200, y)], z, layer: 'Водоснабжение', ins: 0 });
        const PPR = 'PPR PN20 армированный',
          PEX = 'PE-Xc (PEX) сшитый полиэтилен';
        pipe('hvs', 32, PPR, 2000, 300);
        pipe('gvs', 32, PPR, 2052, 300);
        pipe('hvs', 20, PPR, 2600, 300);
        pipe('gvs', 25, PPR, 2632.5, 300);
        pipe('gvc', 32, PPR, 2673, 300);
        [0, 24.5, 49, 77.5].forEach((y, i) => pipe(i % 2 ? 'gvs' : 'hvs', i === 3 ? 20 : 16, PEX, 3200 + [0, 24.5, 49, 75.5][i], 20));
        K.changed();
        K.S.layers.forEach(l => (l.on = true));
        if (!window.__cl1) document.getElementById('bNV').click();
        window.__cl1 = 1;
        K.V3.lvMode = 'all';
        K.setView('3d');
      });
      await scene();
      await idle();
      await pg.waitForTimeout(2500);
      const zc = await pg.evaluate(() => window.__kontur.wireRoute(window.__kontur.S.ents.find(e => e.type === 'wire')).zR);
      // the conduits and the pipes are hidden for the views along them: the seats and the locks are seen
      const bare = on =>
        pg.evaluate(on => {
          for (const [, o] of window.__kontur.V3.objs)
            o.obj.traverse(m => {
              if (!m.isMesh || /Держател|Опоры-клипсы|Саморез/.test((m.userData && m.userData.part) || '')) return;
              if (on) m.scale.set(1e-6, 1e-6, 1e-6);
              else m.scale.set(1, 1, 1);
              m.updateMatrix();
            });
        }, on);
      const views = async s => {
        await cam(s + '-row', 2400, 1000, zc, 200, -0.6, -0.45);
        await bare(true);
        await cam(s + '-row-bare', 2400, 1000, zc, 170, -1.25, -0.35);
        await cam(s + '-row-bare2', 2400, 1000, zc, 150, 1.1, -0.45);
        await cam(s + '-ppr-pair-bare', 60, 2026, 290, 200, -1.25, 0.3);
        await cam(s + '-ppr-row-bare', 60, 2636, 290, 230, -1.25, 0.3);
        await cam(s + '-pex-bare', 60, 3237, 20, 180, -1.0, 0.5);
        await bare(false);
        await cam(s + '-ppr-pair', 40, 2026, 290, 260, -0.75, 0.4);
        await cam(s + '-ppr-row', 40, 2636, 290, 280, -0.75, 0.4);
        await cam(s + '-pex', 40, 3237, 20, 230, -0.75, 0.55);
      };
      // the speed: 30 conduits, about 500 clips; the build of the 3D and a frame near the row and from afar
      const speed = async () => {
        await pg.evaluate(() => {
          const K = window.__kontur;
          K.S.ents = K.S.ents.filter(e => e.type === 'slab');
          for (let i = 0; i < 34; i++)
            K.addEnt({ type: 'wire', pts: [K.P(1000, 200 + i * 160), K.P(6500, 200 + i * 160)], group: 1, cable: 'ВВГнг(А)-LS 3×1,5', method: 'ceil', layer: 'Электрика' });
          K.changed();
        });
        await idle();
        await pg.waitForTimeout(3000);
        return pg.evaluate(() => {
          const K = window.__kontur,
            V3 = K.V3,
            R = V3.ren || V3.renderer || V3.r || V3.gl;
          const n = K.S.ents.filter(e => e.type === 'wire').reduce((s, e) => s + K.clipStations(K.wireRoute(e)).length, 0);
          // the build of the holders alone
          const st = K.S.ents.filter(e => e.type === 'wire').flatMap(e => K.clipStations(K.wireRoute(e)));
          const med = f => {
            const t = [];
            for (let i = 0; i < 5; i++) {
              const a = performance.now();
              f();
              t.push(performance.now() - a);
            }
            return Math.round(t.sort((x, y) => x - y)[2] * 10) / 10;
          };
          const build = med(() => {
            const mb = K.MB();
            for (const s of st) K.clipModel(mb, s.p, s.u, 16, 1);
            mb.meshes();
          });
          const frame = (x, y, z, d) => {
            V3.ctl.target.set(x, y, 2650);
            V3.cam.position.set(x - d * 0.5, y - d, z);
            V3.cam.lookAt(V3.ctl.target);
            V3.ctl.update();
            V3.ctl.dispatchEvent({ type: 'change' });
            K.req3 && K.req3();
            // the frame of the program chooses what is drawn near and from afar (lodFrame)
            return new Promise(r => setTimeout(r, 6000)).then(() => {
              const gl = R.getContext(),
                px = new Uint8Array(4);
              const ms = med(() => {
                R.render(V3.scene, V3.cam);
                gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
              });
              return { ms, tri: R.info.render.triangles };
            });
          };
          return (async () => ({ n, build, near: await frame(3000, 2500, 1500, 1200), far: await frame(3750, 3000, -6000, 9000) }))();
        });
      };
      const facts = () =>
        pg.evaluate(() => {
          const K = window.__kontur,
            out = { tags: {}, cols: {}, tri: 0 };
          for (const [, o] of K.V3.objs)
            o.obj.traverse(m => {
              const k = m.userData && m.userData.part;
              if (!m.isMesh || !k || !/Держател|Опоры-клипсы/.test(k)) return;
              out.tags[k] = (out.tags[k] || 0) + 1;
              const c = m.material && m.material.color;
              if (c) (out.cols[k.replace(/ Ø.*/, '')] ||= {})['#' + c.getHexString()] = 1;
              const n = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
              out.tri += n;
            });
          out.clips = K.S.ents.filter(e => e.type === 'wire').reduce((s, e) => s + K.clipStations(K.wireRoute(e)).length, 0);
          return out;
        });
      res.before = await facts();
      await views('before');
      res.drawn = await speed();
      await scene();
      await idle();
      const wait = hold;
      hold = null;
      for (const r of wait) await r.continue();
      ok(wait.length >= 7, 'the files were asked once each: ' + wait.length);
      await pg.waitForTimeout(3000);
      await idle();
      await pg.waitForTimeout(2500);
      res.after = await facts();
      await views('after');
      ok(res.after.tri > res.before.tri * 1.02 || res.after.tri < res.before.tri * 0.98, 'the models are drawn: ' + JSON.stringify(res));
      ok(Object.keys(res.before.tags).every(k => res.after.tags[k]), 'the same names of the parts: ' + JSON.stringify(res));
      ok(res.before.clips === res.after.clips, 'the same holders');
      for (const k of Object.keys(res.after.cols))
        for (const c of Object.keys(res.after.cols[k])) ok(res.before.cols[k] && res.before.cols[k][c], `the same colours: ${k} ${c}`);
      res.fast = await speed();
      console.log(JSON.stringify(res));
      ok(res.fast.n >= 480, 'clips: ' + res.fast.n);
      ok(res.fast.build < 4000, 'the build of 500 clips, ms: ' + res.fast.build);
      ok(res.fast.far.tri < 300000, 'the clips are not drawn from afar: ' + res.fast.far.tri);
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
