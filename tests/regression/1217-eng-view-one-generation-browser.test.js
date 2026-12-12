// pf1 in a real browser: the 3D and the engineering views draw what is built, they do not build it again per frame.
// (1) the 3D window draws on demand: nothing is drawn while the camera and the document stand still; (2) turning the camera builds nothing:
// the objects of the scene are the same objects, no geometry is made or lost; (3) a change of the document rebuilds only the changed element;
// (4) the 3D cube / section: the objects wholly outside the clipping planes are not drawn at all (fewer draw calls) and the picture is
// the same pixel for pixel. Pictures tests/out/pf1-*.png.
// @timeout 420
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1440, 900, { theme: 'mac', scene: 'flat' });
    pg.on('dialog', d => d.accept());
    const K = (f, a) => pg.evaluate(f, a);
    const frame = () => K(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await K(() => {
      const k = window.__kontur;
      k.setView('3d');
      k.sync3D(true);
      k.zoomExtents();
    });
    await pg.waitForTimeout(6000);
    await K(() => {
      window.__kontur.req3();
    });
    await pg.waitForTimeout(2500);
    // (1) render on demand: still camera, still document - no frames
    const idle = await K(async () => {
      const V = window.__kontur.V3;
      let n = 0;
      const o = V.r.render.bind(V.r);
      V.r.render = (...a) => {
        n++;
        return o(...a);
      };
      await new Promise(r => setTimeout(r, 2000));
      V.r.render = o;
      return n;
    });
    ok(idle === 0, 'a still 3D view draws no frames: ' + idle);
    // (2) turning the camera: the same objects, the same geometries
    const before = await K(() => {
      const k = window.__kontur,
        V = k.V3;
      window.__ids = new Map([...V.objs].map(([id, o]) => [id, o.obj]));
      return { geo: V.r.info.memory.geometries, n: V.objs.size };
    });
    for (let i = 0; i < 5; i++) {
      await K(() => {
        const k = window.__kontur,
          c = k.V3.cam,
          p = c.position,
          a = 0.06;
        const x = p.x,
          y = p.y;
        p.x = x * Math.cos(a) - y * Math.sin(a);
        p.y = x * Math.sin(a) + y * Math.cos(a);
        c.lookAt(0, 0, 0);
        k.req3();
      });
      await frame();
      await pg.waitForTimeout(200);
    }
    const after = await K(() => {
      const k = window.__kontur,
        V = k.V3;
      let same = 0;
      for (const [id, o] of V.objs) if (window.__ids.get(id) === o.obj) same++;
      return { geo: V.r.info.memory.geometries, n: V.objs.size, same };
    });
    ok(after.same === before.n && after.n === before.n, 'camera turns rebuild no object: ' + JSON.stringify([before, after]));
    ok(after.geo === before.geo, 'camera turns make / lose no geometry: ' + before.geo + ' -> ' + after.geo);
    // (3) a change of the document rebuilds one element
    const ch = await K(() => {
      const k = window.__kontur,
        V = k.V3;
      const e = k.S.ents.find(q => q.type === 'dev' && q.p);
      if (!e) return null;
      e.p.x += 150;
      k.changed();
      k.sync3D(true);
      let rebuilt = 0;
      for (const [id, o] of V.objs) if (window.__ids.get(id) !== o.obj) rebuilt++;
      return { id: e.id, rebuilt };
    });
    ok(ch && ch.rebuilt >= 1 && ch.rebuilt <= 3, 'a change rebuilds only the changed element: ' + JSON.stringify(ch));
    // (4) the cube: culling of what is outside, same picture
    await K(() => {
      const k = window.__kontur;
      const b = k.S.ents.filter(e => e.type === 'wall');
      const xs = b.flatMap(w => [w.a.x, w.b.x]),
        ys = b.flatMap(w => [w.a.y, w.b.y]);
      const x0 = Math.min(...xs),
        x1 = Math.max(...xs),
        y0 = Math.min(...ys),
        y1 = Math.max(...ys);
      window.__dc = 0;
      for (const C of [WebGLRenderingContext, WebGL2RenderingContext])
        for (const n of ['drawElements', 'drawArrays']) {
          const o = C.prototype[n];
          C.prototype[n] = function (...a) {
            window.__dc++;
            return o.apply(this, a);
          };
        }
      k.startCmd('vbox');
      let c = k.commandsState.cmd;
      c.onPoint(k.P(x0 - 200, y0 - 200));
      c.onPoint(k.P(x0 + (x1 - x0) * 0.4, y0 + (y1 - y0) * 0.45));
      c = k.commandsState.cmd;
      if (c && c.onValue) {
        c.onValue(0);
        c = k.commandsState.cmd;
        if (c && c.onValue) c.onValue(2800);
      }
      if (k.commandsState.cmd && k.endCmd) k.endCmd();
      k.changed();
      k.openViews(k.S.ents[k.S.ents.length - 1].id);
    });
    await pg.waitForTimeout(6000);
    const box = await K(() => {
      const r = document.querySelector('#vw3 canvas').getBoundingClientRect();
      return [r.x, r.y, r.width, r.height];
    });
    const cx = box[0] + box[2] / 2,
      cy = box[1] + box[3] / 2;
    const run = async (off, tag) => {
      await K(off => {
        window.__kontur.cull3Stat.off = off;
        window.__dc = 0;
      }, off);
      await pg.mouse.move(cx, cy);
      await pg.mouse.down();
      for (const d of [30, 0]) {
        await pg.mouse.move(cx + d, cy);
        await frame();
      }
      await pg.mouse.up();
      await pg.waitForTimeout(300);
      const r = await K(() => ({ dc: window.__dc / 2, st: { ...window.__kontur.cull3Stat } }));
      const f = path.join(A.OUT, 'pf1-cube-' + tag + '.png');
      await pg.screenshot({ path: f, clip: { x: box[0], y: box[1], width: box[2], height: box[3] } });
      return { ...r, f };
    };
    const off = await run(true, 'cull-off'),
      on = await run(false, 'cull-on');
    ok(on.st.n > 0, 'objects outside the cube are culled: ' + JSON.stringify(on.st));
    ok(on.dc < off.dc, 'fewer draw calls with the culling: ' + off.dc + ' -> ' + on.dc);
    ok(fs.readFileSync(off.f).equals(fs.readFileSync(on.f)), 'the picture of the cube is the same with and without the culling');
    ok(pg.errs.length === 0, 'no page errors: ' + pg.errs.join(' | '));
    await A.stop();
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack || e.message);
    try {
      await A.stop();
    } catch (_) {}
  }
})();
