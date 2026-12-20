// The vertical working plane of the MEP mode (blocks/mep/mepm-ed.js: mepmPlane, mepmPlaneSet, mepmPlaneMode; the common editor assembly/asm-ed.js):
// the plane of a wall face, the plane through the axis of a riser, two points; the point of the cursor on it, the grid of the snaps along the plane and
// up, the orthogonal mode along the plane; a line between two points of the plane is cut into the pipes of the series (a vertical one has its sockets up).
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= (t || 0.01), m + ': ' + a + ' ≠ ' + b);
    window.__legacySample = false;
    S.ents.length = 0;
    S.x.lv = null;
    documentState.docVer++;
    MEPM.asm = null;
    // --- the plane of a wall face y = 100 (its normal into the room +y)
    mepmPlaneSet('wall', [0, 100, 0], [0, 1]);
    let pl = mepmPlane(null);
    ok(
      pl.n && near(pl.n[1], 1) === undefined && Math.abs(pl.c - 100) < 1e-6,
      'the plane y = 100: ' + JSON.stringify(pl)
    );
    ok(Math.abs(pl.v[2] - 1) < 1e-9 && Math.abs(pl.u[0]) > 0.999, 'u along the wall, v up');
    // the common editor over a stand-in view: the ray of the cursor is given
    let ray = { o: [517, -1000, 833], d: [0, 1, 0] };
    const st = {
      sel: [],
      tool: null,
      snap: 50,
      plane: 'floor',
      ortho: true,
      rot: 0,
      tab: 0,
      lock: null,
      ports: [],
      ghost: null
    };
    const V = {
      cfg: () => ({ parts: [], links: [] }),
      ports: () => [],
      ray: () => ray,
      proj: () => ({ x: 0, y: 0, ok: false }),
      rect: () => ({ left: 0, top: 0 }),
      plane: ref => mepmPlane(ref),
      hints: {},
      hint() {},
      toolbar() {},
      draw() {},
      side() {},
      freeGhost() {}
    };
    const ED = asmEditor(st, V);
    const p = ED.planePt({});
    ok(
      p && near(p[1], 100) === undefined && near(p[0], 517) === undefined && near(p[2], 833) === undefined,
      'the point on the plane: ' + p
    );
    const sn = ED.snap({}, null);
    ok(
      sn.kind === 'plane' &&
        near(sn.p[0], 500) === undefined &&
        near(sn.p[2], 850) === undefined &&
        near(sn.p[1], 100) === undefined,
      'the grid along the plane and up: ' + sn.p
    );
    // the orthogonal mode: up the wall
    const o = ED.ortho([500, 100, 0], [530, 100, 900]);
    ok(near(o.p[0], 500) === undefined && near(o.p[2], 900) === undefined, 'orthogonal: up: ' + o.p);
    const o2 = ED.ortho([500, 100, 0], [1500, 100, 90]);
    ok(near(o2.p[2], 0) === undefined && near(o2.p[0], 1500) === undefined, 'orthogonal: along the wall: ' + o2.p);
    // a slanted wall: the plane of the face of a wall at 30°
    mepmPlaneSet('free', [0, 0, 0], [-Math.sin(Math.PI / 6), Math.cos(Math.PI / 6)]);
    pl = mepmPlane(null);
    ray = { o: [1000, -2000, 500], d: [0, 1, 0] };
    const q = ED.planePt({});
    ok(Math.abs(q[0] * pl.n[0] + q[1] * pl.n[1] - pl.c) < 1e-6, 'the point on the slanted plane');
    const o3 = ED.ortho([0, 0, 0], [866, 500, 40]);
    ok(
      Math.abs(o3.p[2]) < 1e-6 && Math.abs(o3.p[0] * pl.n[0] + o3.p[1] * pl.n[1]) < 1e-6,
      'orthogonal along the slanted wall: ' + o3.p
    );
    // --- the plane through the axis of a riser
    const A = mepmRiserAt([1500, 190]);
    const r = asmSys('polokal').riser.add({ a: LV().cur, b: LV().cur, p: A.p, wall: { p: A.p, rot: A.rot, y: A.y } });
    changed();
    ok(/ось стояка|стояк/i.test(mepmPlaneMode('riser')), 'the plane through the riser');
    pl = mepmPlane(null);
    const ax = rsAxis(r.list[0].e);
    ok(Math.abs(ax.x * pl.n[0] + ax.y * pl.n[1] - pl.c) < 1e-6, 'the axis of the riser lies in the plane');
    // --- a line between two points of the vertical plane: cut into the pipes of the series, the sockets up
    const Y = asmSys('polokal');
    const e = asmAdd('polokal', { p: P(3000, 100), z: 0 });
    asmDo(e, a => asmLine(Y, a, [0, 0, 300], [0, 0, 2300], 50, { rev: false }).msgs);
    const runs = e.parts.filter(pt => pt.k === 'run');
    ok(runs.length >= 1 && runs.every(pt => Math.abs(pt.r[2][2]) > 0.999), 'vertical pipes');
    ok(!asmChecks(e).some(c => /раструб смотрит вниз/.test(c.msg)), 'the sockets look up');
    mepmPlaneSet('floor');
    ok(mepmPlane(null).a === 2, 'back to the floor');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
