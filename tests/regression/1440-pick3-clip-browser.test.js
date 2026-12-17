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
        return bi > 0
          ? { cam: id, a: a.id, mid: (ids[bi - 1].d + ids[bi].d) / 2, behind: ids.slice(bi).map(x => x.id) }
          : null;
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
    ok(
      S0.length === 1 && S0[0] === info.a,
      'without the plane the click picks the first element: ' + S0 + ' vs ' + info.a
    );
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
    // sel4: the snap to a port of a device in the pipe command: a port in the part cut off by a clipping plane is not offered
    await setPlane(false);
    const pr = await K(() => {
      const k = window.__kontur,
        T = window.THREE;
      k.S.ents.length = 0;
      const wl = k.addEnt({
        type: 'wall',
        a: k.P(-500, 0),
        b: k.P(6500, 0),
        th: 200,
        h: 2700,
        z: 0,
        wt: 'wt_gb',
        layer: 'Стены'
      });
      const f = k.addEnt({
        type: 'fix',
        kind: 'wout',
        p: k.P(1000, -100),
        rot: 0,
        host: wl.id,
        z: 0,
        cfg: { ...k.FIXK.wout.cfg(), use: 'washer', mode: 'bar', sys: 'hg', pitch: 150, h: 1000 },
        layer: 'Сантехника'
      });
      k.changed();
      k.sync3D(true);
      k.startCmd('pipe', k.mkPipe({ sys: 'hvs', d: 20, mat: 'PPR PN20 армированный' }));
      const q = k.portsOf(f).find(x => x.s === 'hvs');
      if (!q) return null;
      k.V3.cam.position.set(q.p.x + 1500, q.p.y - 1500, q.z + 800);
      k.V3.cam.lookAt(q.p.x, q.p.y, q.z);
      k.V3.cam.updateMatrixWorld(true);
      k.V3.cam.updateProjectionMatrix();
      const c = k.V3.r.domElement.getBoundingClientRect();
      const v = new T.Vector3(q.p.x, q.p.y, q.z).project(k.V3.cam);
      window.__pev = {
        clientX: c.left + ((v.x + 1) / 2) * c.width,
        clientY: c.top + ((1 - v.y) / 2) * c.height,
        shiftKey: false
      };
      return { x: q.p.x, y: q.p.y, z: Math.min(...k.portsOf(f).map(x => x.z)) };
    });
    ok(pr, 'a port of the device for the pipe');
    const pickPort = () =>
      K(() => {
        const r = window.__kontur.commandsState.cmd.pick3(window.__pev);
        return r ? !!r.port : false;
      });
    ok(await pickPort(), 'without the plane the port is snapped');
    await K(p => {
      const k = window.__kontur,
        T = window.THREE;
      k.V3.r.clippingPlanes = [new T.Plane(new T.Vector3(0, 0, -1), p.z - 100)]; // keeps z <= the lowest port - 100: all the ports of the device are cut off
    }, pr);
    ok(!(await pickPort()), 'the port behind the clipping plane is not snapped');
    await K(() => {
      window.__kontur.V3.r.clippingPlanes = [];
    });
    ok(await pickPort(), 'the plane off: the port is snapped again');
    // the marks of the ports (drawn at the first preview): with the plane none for the cut-off ports, without it there are some
    const marks = async on => {
      await K(
        ([on, z]) => {
          const k = window.__kontur,
            T = window.THREE;
          k.V3.r.clippingPlanes = on ? [new T.Plane(new T.Vector3(0, 0, -1), z - 100)] : [];
          k.startCmd('pipe', k.mkPipe({ sys: 'hvs', d: 20, mat: 'PPR PN20 армированный' }));
          k.commandsState.cmd.preview3(null);
        },
        [on, pr.z]
      );
      return K(() => {
        const g = window.__kontur.V3.pm;
        let n = 0;
        if (g)
          g.traverse(o => {
            if (o.isMesh) n++;
          });
        return n;
      });
    };
    ok((await marks(true)) === 0, 'no port marks for the cut-off ports');
    ok((await marks(false)) > 0, 'port marks without the plane');
    await K(() => {
      window.__kontur.V3.r.clippingPlanes = [];
    });
    console.log('ok sel4');
  } finally {
    await A.stop();
  }
})();
