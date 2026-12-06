setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, e = 0.05) => a.every((v, i) => Math.abs(v - b[i]) <= e);
    const w = S.ents.find(w => w.type === 'wall');
    const wi = wallInfo(w);
    const pl = placeOnWall(add(w.a, mul(wi.u, 800)), 'wall');
    const e = addEnt({ type: 'fix', kind: 'manifold', p: pl.p, rot: pl.rot, host: pl.host, z: 0, cfg: mfDefault('heat', 'plumber'), layer: ensureLayer('Сантехника') });
    const L = e.cfg.lines[0];
    const g0 = mfLay(e);
    const l0 = g0.lines[0];
    const ins = g => g.conns.filter(q => q.key.startsWith('in:' + L.id) || q.key.startsWith('out:' + L.id));
    const p0 = ins(g0);
    // the turn in the wall plane: about the wall normal through the bar centre, distances kept, Y kept
    L.ang = 90;
    const g1 = mfLay(e),
      l1 = g1.lines[0];
    ok(near(l1.C, l0.C), 'pivot stays');
    ok(near(l1.ax, [l0.ax[2], 0, -l0.ax[0]].map(v => v || 0)) || near(l1.ax, [-l0.ax[2], 0, l0.ax[0]].map(v => v || 0)), 'bar turned 90: ' + l1.ax);
    const p1 = ins(g1);
    ok(p1.length === p0.length, 'same ports');
    p1.forEach((q, i) => {
      ok(Math.abs(q.p[1] - p0[i].p[1]) < 0.05, 'distance from the wall kept');
      ok(Math.abs(Math.hypot(q.p[0] - l0.C[0], q.p[2] - l0.C[2]) - Math.hypot(p0[i].p[0] - l0.C[0], p0[i].p[2] - l0.C[2])) < 0.05, 'radius kept');
    });
    L.ang = 45;
    const l45 = mfLay(e).lines[0];
    ok(Math.abs(Math.abs(l45.ax[0]) - Math.SQRT1_2) < 1e-6 && Math.abs(Math.abs(l45.ax[2]) - Math.SQRT1_2) < 1e-6, 'diagonal 45');
    ok(mfAng({ ang: 400 }) === 45 && mfAng({ ang: -45 }) === 315, 'angles wrap in 45° steps');
    // outlets away from the wall
    L.ang = 0;
    L.tilt = 90;
    const gT = mfLay(e);
    const outs = gT.items.filter(i => i.kind === 'out' && i.li === 0);
    ok(outs.length && outs.every(o => near(o.od, [0, 1, 0], 1e-6)), 'outlets straight from the wall: ' + outs[0].od);
    ok(outs.every(o => o.E[1] > l0.y + 40), 'outlet ends in front of the bar');
    L.tilt = 45;
    const o45 = mfLay(e).items.filter(i => i.kind === 'out' && i.li === 0);
    ok(o45.every(o => Math.abs(o.od[1] - Math.SQRT1_2) < 1e-6), 'outlets at 45° from the wall');
    // the parts on the outlets follow; builds and checks run
    L.ang = 135;
    const mb = MB();
    FIXK.manifold.build(mb, e);
    ok(mb.meshes().length > 5, 'builds');
    mfClash(e);
    FIXK.manifold.plan(e);
    const gp = mfLay(e);
    for (const it of gp.items.filter(i => i.kind === 'comp' && i.li === 0 && /\|o0$/.test(i.grp))) {
      const o = gp.items.find(i => i.addr === '0|out0');
      const v = v3sub(it.A, o.P);
      const c = cross3(v, o.od);
      ok(Math.hypot(...c) < 0.5, 'outlet part on the outlet axis');
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 80);
