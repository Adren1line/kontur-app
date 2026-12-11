// cm1 in a real browser: the camera of the project on the plan (icon, line to the target, cone) and in the 3D window («Вид из камеры»: position, direction, the lens
// of the focal length, the frame with the dimmed rest, the safe frames, the clip planes), the camera of the project stays until «Обновить камеру из вида»,
// the vertical correction (a vertical edge of the model is vertical on the screen, the lens is shifted), a render on a sheet from the camera. Pictures tests/out/cm1-*.png.
// @timeout 300
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1440, 900, { theme: 'mac', scene: 'villa' });
    pg.on('dialog', d => d.accept());
    const K = (f, a) => pg.evaluate(f, a);
    const step = m => console.log('step', m);
    const shot = n => pg.screenshot({ path: path.join(A.OUT, n) });
    await pg.waitForTimeout(800);
    // the command: two clicks put a targeted camera
    const id = await K(() => {
      const k = window.__kontur;
      const b = k.S.ents.filter(e => e.type === 'wall');
      const xs = b.flatMap(w => [w.a.x, w.b.x]),
        ys = b.flatMap(w => [w.a.y, w.b.y]);
      const x0 = Math.min(...xs),
        x1 = Math.max(...xs),
        y0 = Math.min(...ys),
        y1 = Math.max(...ys);
      k.startCmd('cam');
      const c = k.commandsState.cmd;
      c.onPoint(k.P(x0 + (x1 - x0) * 0.66, y0 + (y1 - y0) * 0.08));
      const r = c.onPoint(k.P(x0 + (x1 - x0) * 0.32, y0 + (y1 - y0) * 0.45));
      k.changed();
      const e = k.S.ents.find(q => q.type === 'cam');
      window.__box = [x0, y0, x1, y1];
      return e && e.id;
    });
    ok(id, 'the command «Камера» put a camera');
    await K(() => {
      const k = window.__kontur;
      k.setView('split');
      k.sync3D(true);
      k.zoomExtents();
      k.render();
    });
    await pg.waitForTimeout(1500);
    await shot('cm1-plan-before.png');
    step('view');
    const r = await K(id => {
      const k = window.__kontur;
      const e = k.byId(id);
      const ok = k.camViewEnter(id);
      const V = k.V3;
      const P0 = k.camPose(e, k.lvCur().z || 0);
      return {
        ok,
        pos: [V.cam.position.x, V.cam.position.y, V.cam.position.z],
        eye: P0.eye,
        fov: V.cam.fov,
        near: V.cam.near,
        far: V.cam.far,
        aspect: V.cam.aspect,
        frame: V.camFrame,
        win: [V.host.clientWidth, V.host.clientHeight],
        dir: (() => {
          const d = new THREE.Vector3();
          V.cam.getWorldDirection(d);
          return [d.x, d.y, d.z];
        })(),
        want: P0.dir,
        fr: !!document.querySelector('#v3camfr') && !document.querySelector('#v3camfr').hidden,
        safe: document.querySelectorAll('#v3camfr > i').length,
        bar: !!document.querySelector('#v3cambar')
      };
    }, id);
    ok(r.ok, 'view from the camera opened');
    ok(
      r.pos.every((v, i) => Math.abs(v - r.eye[i]) < 1e-3),
      '3D camera stands at the camera: ' + r.pos + ' vs ' + r.eye
    );
    ok(
      r.dir.every((v, i) => Math.abs(v - r.want[i]) < 1e-3),
      'looks where the camera looks: ' + r.dir + ' vs ' + r.want
    );
    // the vertical angle of the frame: tan(half) of the frame = 18 / f / aspect; the window is taller than the frame
    const tanVF = 18 / 35 / (16 / 9);
    const tanW = Math.tan((r.fov * Math.PI) / 360);
    ok(
      Math.abs(tanW * (r.frame.h / r.win[1]) - tanVF) < 1e-4,
      'the lens is the focal length of the camera: ' + tanW * (r.frame.h / r.win[1]) + ' vs ' + tanVF
    );
    ok(Math.abs(r.frame.w / r.frame.h - 16 / 9) < 0.01, 'the frame has the aspect 16:9');
    ok(r.near === 100 && r.far === 100000, 'clip planes of the camera: ' + r.near + ' ' + r.far);
    ok(r.fr && r.safe === 2 && r.bar, 'frame, safe frames and the bar are shown');
    await pg.waitForTimeout(900);
    await shot('cm1-view-from-camera.png');
    // moving in 3D does not change the camera of the project
    const moved = await K(id => {
      const k = window.__kontur;
      const e = k.byId(id);
      const was = JSON.stringify([e.p, e.tp, e.h, e.th]);
      k.V3.cam.position.x += 700;
      k.V3.ctl.update();
      k.req3();
      return { same: was === JSON.stringify([e.p, e.tp, e.h, e.th]) };
    }, id);
    ok(moved.same, 'the camera of the project does not move with the 3D window');
    const upd = await K(id => {
      const k = window.__kontur;
      const e = k.byId(id);
      const x = e.p.x;
      k.camViewUpdate();
      return { dx: e.p.x - x, ok: Math.abs(e.p.x - k.V3.cam.position.x) < 1e-3 };
    }, id);
    ok(
      Math.abs(upd.dx - 700) < 1e-3 && upd.ok,
      '«Обновить камеру из вида» takes the place of the window: ' + JSON.stringify(upd)
    );
    // the vertical correction: the lens is shifted, the axis is horizontal, a vertical edge is vertical on the screen
    await K(id => {
      const k = window.__kontur;
      const e = k.byId(id);
      e.p.x -= 700; // back to the first place (the update moved it with the window)
      e.vc = true;
      e.th = 700;
      e.h = 1500;
      k.camViewExit();
      k.camViewEnter(id);
    }, id);
    await pg.waitForTimeout(600);
    const vc = await K(() => {
      const V = window.__kontur.V3;
      const d = new THREE.Vector3();
      V.cam.getWorldDirection(d);
      const p0 = V.cam.position;
      const edge = (x, y) => {
        const a = new THREE.Vector3(x, y, 0).project(V.cam),
          b = new THREE.Vector3(x, y, 2600).project(V.cam);
        return [a.x, b.x, a.y, b.y];
      };
      // an edge ahead of the camera, to the side
      const f = new THREE.Vector3(d.x, d.y, 0).normalize();
      const s = new THREE.Vector3(-f.y, f.x, 0);
      const q = [p0.x + f.x * 4000 + s.x * 1500, p0.y + f.y * 4000 + s.y * 1500];
      return { dz: d.z, edge: edge(q[0], q[1]), shift: V.camShift, frameY: V.camFrame.y };
    });
    ok(Math.abs(vc.dz) < 1e-6, 'the axis is horizontal with the correction: ' + vc.dz);
    ok(Math.abs(vc.shift) > 0.01, 'the lens is shifted: ' + vc.shift);
    ok(Math.abs(vc.edge[0] - vc.edge[1]) < 1e-6, 'a vertical edge is vertical on the screen: ' + vc.edge);
    ok(Math.abs(vc.edge[2] - vc.edge[3]) > 0.05, 'the edge has a height on the screen');
    await shot('cm1-view-vertical-correction.png');
    // the target of the camera is in the centre of the frame (the lens shift puts it there)
    const cen = await K(id => {
      const k = window.__kontur;
      const e = k.byId(id);
      const z0 = k.lvCur().z || 0;
      const v = new THREE.Vector3(e.tp.x, e.tp.y, z0 + e.th).project(k.V3.cam);
      return [v.x, v.y];
    }, id);
    ok(Math.abs(cen[0]) < 1e-3 && Math.abs(cen[1]) < 1e-3, 'the target is in the centre of the frame: ' + cen);
    // update with the correction keeps the camera (nothing moved): the same target
    const upd2 = await K(id => {
      const k = window.__kontur;
      const e = k.byId(id);
      const was = [e.p.x, e.p.y, e.h, e.tp.x, e.tp.y, e.th];
      k.camViewUpdate();
      return was.map((v, i) => Math.abs(v - [e.p.x, e.p.y, e.h, e.tp.x, e.tp.y, e.th][i]));
    }, id);
    ok(
      upd2.every(v => v < 0.5),
      'update from the view with the correction keeps the camera: ' + upd2
    );
    // exit: the 3D window gets its own lens back
    const ex = await K(() => {
      const k = window.__kontur;
      k.camViewExit();
      const V = k.V3;
      return {
        fov: V.cam.fov,
        near: V.cam.near,
        hidden: document.querySelector('#v3camfr').hidden,
        bar: !!document.querySelector('#v3cambar'),
        id: k.camViewState.id
      };
    });
    ok(
      ex.fov === 45 && ex.near === 20 && ex.hidden && !ex.bar && ex.id == null,
      'exit gives the window its own lens: ' + JSON.stringify(ex)
    );
    // the plan with the camera, selected (grips)
    await K(id => {
      const k = window.__kontur;
      k.selSet([id]);
      k.render();
    }, id);
    await pg.waitForTimeout(500);
    await shot('cm1-plan-camera-selected.png');
    step('sheet');
    const rr = await K(async id => {
      const k = window.__kontur;
      const e = k.byId(id);
      e.vc = false;
      e.th = 1500;
      e.h = 1600;
      const sh = k.addSheet('Камера', { fmt: 'A4', orient: 'land' });
      k.proj().sheets = k.proj().sheets.filter(x => x.id === sh.id);
      k.setWS('proj');
      k.goSheet(sh.id);
      // a small render: the test checks the camera, not the resolution (that is tested by the sheet pictures)
      Object.assign(k.PIC_RENDER.desk, { long: 1000, area: 1e6, tile: 1000 });
      const it = await k.pic3dAdd('c:' + id);
      const cam = it && it.src.cam;
      const src = document.querySelector('#shPic3');
      return {
        it: !!it,
        kind: cam && cam.kind,
        camId: cam && cam.src.camId,
        w: it && it.w,
        h: it && it.h,
        opts: src ? [...src.options].map(o => o.value) : null,
        ref: it && !!it.src.ref
      };
    }, id);
    ok(
      rr.it && rr.kind === 'c:' + id && rr.camId === id && rr.ref,
      'render on the sheet from the camera: ' + JSON.stringify(rr)
    );
    ok(
      Math.abs(rr.w / rr.h - 16 / 9) < 0.05,
      'the picture on the sheet has the format of the camera: ' + rr.w + '×' + rr.h
    );
    // the camera moves, the render is made again from the camera as it is now
    const up2 = await K(async id => {
      const k = window.__kontur;
      const e = k.byId(id);
      e.f = 24;
      const it = k.shCur().items.find(i => i.t === 'pic');
      const before = it.src.ref;
      const okU = await k.pic3dUpdate(it);
      const it2 = k.shCur().items.find(i => i.t === 'pic');
      return { okU, changed: it2.src.ref !== before, f: it2.src.cam.src.fov };
    }, id);
    ok(up2.okU && up2.changed, '«Обновить рендер» draws again: ' + JSON.stringify(up2));
    ok(
      Math.abs(up2.f - (2 * Math.atan(18 / 24 / (16 / 9)) * 180) / Math.PI) < 1e-6,
      'the new lens of the camera is in the render: ' + up2.f
    );
    await pg.waitForTimeout(600);
    await shot('cm1-sheet-render.png');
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
