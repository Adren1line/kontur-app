setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const w = S.ents.find(w => w.type === 'wall');
    const wi = wallInfo(w);
    const pl = placeOnWall(add(w.a, mul(wi.u, 900)), 'wall');
    const e = addEnt({ type: 'fix', kind: 'manifold', p: pl.p, rot: pl.rot, host: pl.host, z: 0, cfg: mfDefault('water', 'plumber'), layer: ensureLayer('Сантехника') });
    const L = e.cfg.lines[0];
    // the palette offers the turn fittings
    ok(MFC.elbow && MFC.teeturn && MFC.pipe && MFC.elbow.cat === 'Повороты и уровни', 'palette group');
    // a chain like the photo: tap, up 300, turn sideways, filter, tee turning down with a gauge on the run, pipe, meter
    L.inlet = [mfc('ball'), mfc('elbow', { dir: 'up' }), mfc('pipe', { len: 300 }), mfc('elbow', { dir: 'left' }), mfc('flush'), mfc('teeturn', { dir: 'down', run: 'gauge' }), mfc('pipe', { len: 200 }), mfc('elbow', { dir: 'left' }), mfc('meter')];
    changed();
    const g = mfLay(e);
    const it = g.items.filter(i => i.grp === '0|in' && i.kind === 'comp');
    ok(it.length === 9, 'all parts placed: ' + it.length);
    const t = it.filter(i => i.turn);
    ok(t.length === 4, 'four turns');
    // each part starts where the previous ended (no gaps, no jumps)
    const end = i => (i.turn ? i.B : mfA(i.A, i.d, i.len));
    for (let k = 1; k < it.length; k++) {
      const a = end(it[k - 1]),
        b = it[k].A;
      ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.01, 'continuous at ' + k);
    }
    // the directions follow the turns: after the first elbow up, after the second to the left, after the tee down
    const dz = v => Math.round(v[2]);
    ok(dz(it[2].d) === 1, 'goes up after the elbow');
    ok(it[4].d[0] === 1, 'goes left: ' + it[4].d);
    ok(dz(it[6].d) === -1, 'down after the tee');
    // the level changed by the pipe: the filter is 300 mm + two bends above the tap
    ok(it[4].A[2] - it[0].A[2] > 300, 'the filter is on a higher level: ' + Math.round(it[4].A[2] - it[0].A[2]));
    // the tail reaches the bar start and enters it along the bar axis
    const tail = g.items.find(i => i.kind === 'tail' && i.li === 0);
    const bar = g.items.find(i => i.kind === 'bar' && i.li === 0);
    const tl = tail.pts.at(-1),
      t0 = tail.pts[0];
    ok(Math.hypot(tl[0] - bar.S[0], tl[1] - bar.S[1], tl[2] - bar.S[2]) < 0.01, 'tail ends at the bar');
    const lastEnd = end(it.at(-1));
    ok(Math.hypot(t0[0] - lastEnd[0], t0[1] - lastEnd[1], t0[2] - lastEnd[2]) < 0.01, 'tail starts at the chain end');
    const pen = tail.pts.at(-2),
      dir = norm3(v3sub(tl, pen));
    ok(Math.abs(v3dot(dir, bar.ax) - 1) < 1e-6, 'enters along the bar axis');
    for (let k = 1; k < tail.pts.length; k++) {
      const u = v3sub(tail.pts[k], tail.pts[k - 1]);
      ok(u.filter(v => Math.abs(v) > 0.01).length === 1, 'tail runs along the node axes');
    }
    // a tee turning up as the last part: the tail leaves it straight (clear of the gauge on the run) before bending
    const rt = mfTailRoute([0, 90, 1000], [0, 0, 1], [-300, 90, 900], [-1, 0, 0], 50);
    ok(rt[1][2] - rt[0][2] >= 60 && rt[1][0] === 0, 'straight lead: ' + JSON.stringify(rt[1]));
    ok(rt.at(-1)[0] === -300 && rt.at(-1)[2] === 900, 'reaches the bar');
    // a turn along the pipe falls back to a real turn
    ok(Math.abs(v3dot(mfTurnDir({ dir: 'up' }, [0, 0, 1]), [0, 0, 1])) < 0.5, 'no straight elbow');
    // 3D builds with the fittings
    const mb = MB();
    FIXK.manifold.build(mb, e);
    ok(mb.meshes().length > 10, '3D');
    // the spec lists the elbows, the tee and the pipe pieces
    const names = mfItems(e).map(x => x[0]).join(' | ');
    ok(/Угол 90°/.test(names) && /Тройник с поворотом/.test(names) && /Отрезок трубы/.test(names), 'spec: ' + names.slice(0, 300));
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
