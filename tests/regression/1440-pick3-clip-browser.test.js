// sel3 in a real browser: with a clipping plane in the 3D window (section «Подрезать 3D», section plane of the camera) a click picks what is VISIBLE:
// the ray goes on past the part cut off by the plane, to the element behind it (a wall in front, what stands behind it). The same for the pick of a point
// of the pipe command (pick3 of element-commands). Without the plane — as before. Pictures tests/out/sel3-*.png.
// @timeout 300
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1440, 900, { theme: 'mac', scene: 'flat' });
    const K = (f, a) => pg.evaluate(f, a);
    const shot = n => pg.screenshot({ path: path.join(A.OUT, n), timeout: 120000 });
    await pg.waitForTimeout(800);
    // a camera of the project 3 m outside the front wall of the house, looking horizontally across it: the centre ray crosses the wall, then what is behind it
    const cam = await K(() => {
      const k = window.__kontur,
        T = window.THREE;
      k.setView('3d');
      k.sync3D(true);
      const bb = new T.Box3().setFromObject(k.V3.root);
      const cx = (bb.min.x + bb.max.x) / 2,
        cy = (bb.min.y + bb.max.y) / 2;
      const out = [];
      for (const dx of [0, -700, 700, -1500, 1500]) {
        const e = k.camNew(k.P(cx + dx, bb.min.y - 3000), k.P(cx + dx, cy));
        e.h = 1100;
        e.th = 1100;
        e.f = 24;
        k.addEnt(e);
        k.changed();
        out.push(e.id);
      }
      return out;
    });
    const probe = id =>
      K(id => {
        const k = window.__kontur,
          T = window.THREE;
        k.camViewExit();
        k.camViewEnter(id);
        k.V3.cam.updateMatrixWorld(true);
        const rc = new T.Raycaster();
        rc.setFromCamera(new T.Vector2(0, 0), k.V3.cam);
        const ids = [];
        for (const h of rc.intersectObjects(k.V3.root.children, true)) {
          if (h.object.userData.edge || !h.object.visible || !h.object.isMesh) continue;
          let o = h.object;
          while (o && o.userData.id === undefined) o = o.parent;
          const e = o ? k.byId(o.userData.id) : null;
          if (e) ids.push({ id: e.id, d: h.distance });
        }
        const a = ids[0];
        const bi = a ? ids.findIndex(x => x.id !== a.id) : -1;
        return bi > 0 ? { cam: id, a: a.id, mid: (ids[bi - 1].d + ids[bi].d) / 2, behind: ids.slice(bi).map(x => x.id) } : null;
      }, id);
    let info = null;
    for (const id of cam) if (!info && (info = await probe(id))) break;
    ok(info, 'two elements along the ray');
    console.log('rays', JSON.stringify(info));
    // the section plane of the camera on / off
    const setPlane = async on => {
      await K(
        ([id, on, d]) => {
          const k = window.__kontur;
          const e = k.byId(id);
          e.sec = on;
          e.secd = d;
          k.changed();
          k.camViewExit();
          k.camViewEnter(id);
        },
        [info.cam, on, Math.round(info.mid)]
      );
      await pg.waitForTimeout(900);
    };
    const eyeDepth = () =>
      K(() => {
        const k = window.__kontur;
        const T = window.THREE;
        const rc = new T.Raycaster();
        rc.setFromCamera(new T.Vector2(0, 0), k.V3.cam);
        const p = k.commandsState.cmd.pick3(window.__ev);
        const v = new T.Vector3(p.x, p.y, p.z).sub(k.V3.cam.position);
        return { depth: v.dot(rc.ray.direction), p };
      });
    const click = async () => {
      const r = await K(() => {
        const c = window.__kontur.V3.r.domElement.getBoundingClientRect();
        window.__kontur.S.sel.clear();
        window.__ev = { clientX: c.left + c.width / 2, clientY: c.top + c.height / 2, shiftKey: false };
        return { x: c.left + c.width / 2, y: c.top + c.height / 2 };
      });
      await pg.mouse.click(r.x, r.y);
      await pg.waitForTimeout(300);
      return K(() => [...window.__kontur.S.sel]);
    };
    await setPlane(false);
    // without the plane: the first element
    const S0 = await click();
    ok(S0.length === 1 && S0[0] === info.a, 'without the plane the click picks the first element: ' + S0 + ' vs ' + info.a);
    await shot('sel3-before.png');
    // the plane cuts off the first element (the front wall): it stands in the window, the cut is capped
    await setPlane(true);
    const S1 = await click();
    await pg.waitForTimeout(500);
    await shot('sel3-after.png');
    ok(S1.length === 1 && S1[0] !== info.a, 'the cut-off element is not picked: ' + S1);
    ok(info.behind.includes(S1[0]), 'the visible element behind is picked: ' + S1 + ' in ' + info.behind);
    // the pipe command: the point of the pick is behind the plane
    await K(() => {
      const k = window.__kontur;
      k.startCmd('pipe', k.mkPipe({ sys: 'hvs', d: 20, mat: 'PPR PN20 армированный' }));
    });
    const P1 = await eyeDepth();
    ok(P1.depth > info.mid, 'pipe pick3 with the plane: behind it, depth ' + P1.depth + ' > ' + info.mid);
    await setPlane(false);
    const P0 = await eyeDepth();
    ok(P0.depth < info.mid, 'pipe pick3 without the plane: the first element, depth ' + P0.depth + ' < ' + info.mid);
    // the plane off: as before
    await K(() => {
      if (window.__kontur.commandsState.cmd) window.__kontur.commandsState.cmd = null;
    });
    const S2 = await click();
    ok(S2.length === 1 && S2[0] === info.a, 'without the plane as before: ' + S2);
    console.log('ok', S0, S1, S2);
  } finally {
    await A.stop();
  }
})();
