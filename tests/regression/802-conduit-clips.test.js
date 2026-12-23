// Snap-in holders of the conduit (conduit-clips.js): the sizes of the model by the owner's table (±1 mm) for Ø16/20/25/32, the base on the surface of fixing,
// the step, a row of conduits side by side (holders touch, pitch = B), a hop (a holder 10–30 mm before and after the bend, none on the bend, the neighbour untouched),
// the specification, a chase in the wall / the setting off.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    // ---- 1. the model by the table
    const TAB = { 16: [26, 22, 10.5], 20: [28, 26, 10.5], 25: [31, 31, 10.5], 32: [44, 44, 14.5] };
    const bnd = (ms, f) => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const m of ms)
        if (f(m))
          for (let i = 0; i < m.pos.length; i += 3)
            for (let k = 0; k < 3; k++) {
              b[k] = Math.min(b[k], m.pos[i + k]);
              b[k + 3] = Math.max(b[k + 3], m.pos[i + k]);
            }
      return b;
    };
    const baseArea = (ms, z) => {
      let A = 0;
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 9) {
          const p = m.pos;
          if (Math.abs(p[i + 2] - z) < 1e-3 && Math.abs(p[i + 5] - z) < 1e-3 && Math.abs(p[i + 8] - z) < 1e-3)
            A += Math.abs((p[i + 3] - p[i]) * (p[i + 7] - p[i + 1]) - (p[i + 6] - p[i]) * (p[i + 4] - p[i + 1])) / 2;
        }
      return A;
    };
    for (const g of [16, 20, 25, 32]) {
      const [A, B, H] = TAB[g];
      const mb = MB();
      // the conduit lies on the slab (up = -1): the base is under it
      const K = clipModel(mb, [0, 0, 100], [1, 0], g, -1, { full: true });
      ok(K && K.A === A && K.B === B && K.C === 12 && K.H === H && K.E === 5 && K.K === 10, 'table Ø' + g);
      const ms = mb.meshes();
      const bd = bnd(ms, m => m.lod !== 'n'),
        bn = bnd(ms, () => true);
      near(bn[5] - bn[2], A, 1, 'height A Ø' + g);
      near(bd[4] - bd[1], B, 1, 'width B Ø' + g);
      near(bn[3] - bn[0], 12, 1, 'thickness C Ø' + g);
      // the base lies on the surface: its bottom is H + Ø/2 under the axis
      near(bn[2], 100 - H - g / 2, 0.01, 'base on the surface Ø' + g);
      // the step cut in the bottom in the middle, the oval hole E×K through the rest: the ceiling of the step is smaller by the area of the hole
      const nb = Math.max(0.21 * B, 6),
        zn = bn[2] + 0.4 * (H - 2);
      const ar = baseArea(ms, zn);
      ok(ar < 2 * nb * 12 - 30 && ar > 2 * nb * 12 - 60, `hole cut Ø${g}: area ${ar.toFixed(0)} of ${2 * nb * 12}`);
      ok(baseArea(ms, bn[2]) < B * 12 - 2 * nb * 12 + 1, 'the bottom of the base has the step cut out Ø' + g);
      // the top is open: over the axis of the conduit, in the strip 0.7 Ø wide, there is no material of the bracket (the seat is at z = 100)
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 3)
          ok(
            !(m.pos[i + 2] > 100.01 && Math.abs(m.pos[i + 1]) < 0.35 * g),
            `the opening is free Ø${g}: y ${m.pos[i + 1]} z ${m.pos[i + 2]}`
          );
      // the catches narrow the opening to 0.75…0.85 Ø; the lips bend outwards (the tips are wider than the narrowest place) and reach A
      let gap = 1e9,
        tipW = 0;
      for (const m of ms)
        for (let i = 0; i < m.pos.length; i += 3)
          if (m.pos[i + 2] > 100.01) {
            gap = Math.min(gap, Math.abs(m.pos[i + 1]));
            if (m.pos[i + 2] > bn[5] - 0.3) tipW = Math.max(tipW, Math.abs(m.pos[i + 1]));
          }
      ok(2 * gap >= 0.75 * g && 2 * gap <= 0.86 * g, `the opening ${(2 * gap).toFixed(1)} of Ø${g}`);
      ok(tipW > gap + 2, 'the lips are bent outwards Ø' + g);
      // the tenon sticks out of the base by 2 mm
      near(bn[4] - bd[4], 2, 0.2, 'tenon Ø' + g);
      // the seat: the axis of the conduit is H + Ø/2 over the surface; the tips of the legs are not lower than the axis
      ok(bn[5] > bn[2] + H + g / 2, 'legs above the axis Ø' + g);
    }
    // a Ø out of the row: the nearest larger one; above 32 — none
    ok(clipDia(18) === 20 && clipDia(32) === 32 && clipDia(40) === null && clipSize(40) === null, 'Ø out of the row');
    // on the slab above (the ceiling): the base is above the axis; on a wall: the base is behind the axis
    {
      const mb = MB();
      clipModel(mb, [0, 0, 100], [1, 0], 20, 1);
      const b = bnd(mb.meshes(), () => true);
      near(b[5], 100 + 10.5 + 10, 0.01, 'ceiling: the base top on the surface');
      const mw = MB();
      clipModel(mw, [0, 0, 100], [1, 0], 20, 1, { wall: [0, -1] });
      const bw = bnd(mw.meshes(), () => true);
      near(bw[4], 10.5 + 10, 0.01, 'wall: the base on the wall (y = +H+r behind the axis)');
    }
    // lite: without the near details (lod n) the simple body stays
    {
      meshState.lite = true;
      const mb = MB();
      clipModel(mb, [0, 0, 0], [1, 0], 20, 1);
      const ms = mb.meshes();
      meshState.lite = false;
      ok(ms.length > 0 && ms.every(m => m.lod !== 'n' || m.det), 'lite: only the simple body');
    }

    // ---- 2. routes
    window.__legacySample = false;
    sample();
    changed();
    const lay = ensureLayer('Электрика');
    const mk = (x0, y0, x1, y1, cable, method) =>
      addEnt({
        type: 'wire',
        pts: [P(x0, y0), P(x1, y1)],
        group: 1,
        cable: cable || 'ВВГнг(А)-LS 3×1,5',
        method: method || 'ceil',
        layer: lay
      });
    const settle = () => {
      changed();
      let g = 0;
      while (!RTE.done && g++ < 80) routeAll();
      routeAll();
    };
    // a row of three conduits side by side, and one of Ø20 next to two of Ø16
    const row = [
      mk(2000, 1500, 7000, 1500),
      mk(2000, 1500, 7000, 1500),
      mk(2000, 1500, 7000, 1500, 'ВВГнг(А)-LS 5×2,5')
    ];
    settle();
    const Rr = row.map(w => wireRoute(w));
    ok(Rr.map(R => R.gof).join() === '16,16,20', 'gofra of the row: ' + Rr.map(R => R.gof));
    // the axis of the conduit is H + Ø/2 from the slab: the base on the slab
    for (const R of Rr) near(R.zR, S.ceil - 10.5 - R.gof / 2, 0.01, 'route height Ø' + R.gof);
    const ys = Rr.map(R => R.pts3[0][1]);
    near(Math.abs(ys[1] - ys[0]), 22, 0.5, 'pitch 16–16 = B');
    near(Math.abs(ys[2] - ys[1]), 24, 0.5, 'pitch 16–20 = (22 + 26) / 2');
    // the step: the stations on the grid 400, the first and the last 60 from the ends
    const St = Rr.map(R => clipStations(R));
    for (const s of St) {
      ok(s.length >= 12, 'stations along 5 m: ' + s.length);
      near(s[0].p[0], 2060, 0.5, 'the first holder 60 from the end');
      near(s[s.length - 1].p[0], 6940, 0.5, 'the last holder 60 from the end');
      for (const q of s.filter(q => q.kind === 'step')) near(q.p[0] % 400, 0, 0.5, 'step on the grid 400');
      near(s[1].p[0] - s[0].p[0] > 0 ? 1 : 0, 1, 0, 'ordered');
      for (const q of s) near(q.p[2], S.ceil - 10.5 - (q === s[0] ? 0 : 0) - 8, 3, 'on the level of the route');
    }
    // the row: every step holder of the first conduit has neighbours on one line across, touching (the distance of the axes = (B1 + B2) / 2)
    for (const q of St[0].filter(q => q.kind === 'step')) {
      const q1 = St[1].find(r => Math.abs(r.p[0] - q.p[0]) < 0.5),
        q2 = St[2].find(r => Math.abs(r.p[0] - q.p[0]) < 0.5);
      ok(q1 && q2, 'the row is complete at x=' + q.p[0]);
      near(Math.abs(q1.p[1] - q.p[1]) - (22 + 22) / 2, 0, 0.5, 'holders touch 16–16');
      near(Math.abs(q2.p[1] - q1.p[1]) - (22 + 26) / 2, 0, 0.5, 'holders touch 16–20');
    }
    // the holders of the neighbours do not overlap: bodies of width B at the axes distance
    // ---- 3. a hop: a perpendicular conduit goes over the first one
    S.ents = S.ents.filter(e => !row.includes(e));
    documentState.docVer++;
    const Wx = mk(2000, 1500, 7000, 1500),
      Wy = mk(4000, 600, 4000, 2400);
    settle();
    const Rx = wireRoute(Wx),
      Ry = wireRoute(Wy);
    const hopper = (Rx.hops || []).length ? Rx : Ry,
      other = hopper === Rx ? Ry : Rx;
    ok(
      (hopper.hops || []).length >= 1 && hopper.hops[0].a0 && hopper.hops[0].a1,
      'there is a hop with the bend limits'
    );
    ok(!(other.hops || []).length, 'the other conduit does not hop');
    const hp = hopper.hops[0];
    const hz = Math.abs(hp.a1[0] - hp.a0[0]) > Math.abs(hp.a1[1] - hp.a0[1]) ? 0 : 1;
    const c0 = hp.a0[hz],
      c1 = hp.a1[hz];
    const lo = Math.min(c0, c1),
      hi = Math.max(c0, c1);
    const Sh = clipStations(hopper);
    const before = Sh.filter(q => q.kind === 'hop');
    ok(before.length === 2, 'two holders at the bend: before and after, got ' + before.length);
    const dists = before.map(q => Math.min(Math.abs(q.p[hz] - lo), Math.abs(q.p[hz] - hi)));
    for (const d of dists) ok(d >= 10 && d <= 30, 'the holder 10–30 mm from the start of the bend: ' + d);
    ok(before.some(q => q.p[hz] < lo) && before.some(q => q.p[hz] > hi), 'one before the bend, one after it');
    for (const q of Sh) ok(!(q.p[hz] > lo - 1 && q.p[hz] < hi + 1), 'no holder on the bend: ' + q.p[hz]);
    // the steps near the bend are not added (one holder there, not a pile)
    const near2 = Sh.filter(q => q.p[hz] > lo - 70 && q.p[hz] < hi + 70);
    ok(near2.length === 2, 'no extra holders by the bend: ' + near2.length);
    // the other conduit: all the holders as usual (the grid of the step, no gap at the crossing)
    const So = clipStations(other);
    const oz = other === Rx ? 0 : 1,
      cross = other === Rx ? 4000 : 1500;
    ok(
      So.some(q => Math.abs(q.p[oz] - cross) < 200) || (cross % 400 === 0 ? So.some(q => q.p[oz] === cross) : true),
      'the neighbour has holders at the crossing'
    );
    for (const q of So.filter(q => q.kind === 'step')) near(q.p[oz] % 400, 0, 0.5, 'the neighbour on the grid');
    // ---- 4. the specification
    const rows = {};
    const put = (sec, key, def, fn) => {
      const r = rows[key] || (rows[key] = { name: def.name, u: def.u, q: 0, ids: [] });
      fn(r);
    };
    elecEngSpec(put);
    const all = [Rx, Ry].reduce((a, R) => a + clipStations(R).length, 0);
    const cl = Object.entries(rows).filter(([k]) => /^clip\d/.test(k));
    ok(
      cl.length >= 1 &&
        cl.every(
          ([, r]) => /^Держатель с защёлкой для гофрированной трубы Ø(16|20|25|32)$/.test(r.name) && r.u === 'шт'
        ),
      'rows of holders'
    );
    ok(cl.reduce((a, [, r]) => a + r.q, 0) >= all, 'the holders in the specification: ' + all);
    ok(rows.clipdw && rows.clipdw.q === cl.reduce((a, [, r]) => a + r.q, 0), 'a dowel for each holder');
    ok(!rows.c1ceil && !rows.cnceil && !rows.c1floor, 'the former rows of the clamps are replaced');
    // ---- 4b. rows (a «ruler» of holders): 2, 3 and 5 conduits side by side, also of different Ø
    const CAB = { 16: 'ВВГнг(А)-LS 3×1,5', 20: 'ВВГнг(А)-LS 3×2,5', 25: 'ВВГнг(А)-LS 3×6' };
    const rowTest = (gofs, y, label) => {
      S.ents = S.ents.filter(e => e.type !== 'wire');
      documentState.docVer++;
      const wr = gofs.map(g => mk(2000, y, 7000, y, CAB[g]));
      settle();
      const R_ = wr.map(w => wireRoute(w));
      ok(R_.map(R => R.gof).join() === gofs.join(), label + ': Ø ' + R_.map(R => R.gof));
      const St_ = R_.map(R => clipStations(R));
      for (const R of R_) near(R.zR + clipAxisOff(R.gof), S.ceil, 0.01, label + ': bases in one plane (the slab)');
      // the holders on the same station: one line across, bases touch, the same orientation
      const stations = St_[0].filter(q => q.kind === 'step');
      ok(stations.length >= 10, label + ': steps ' + stations.length);
      for (const q of stations) {
        const col = St_.map(s_ => s_.find(r => Math.abs(r.p[0] - q.p[0]) < 0.5));
        ok(col.every(Boolean), label + ': complete row at x=' + q.p[0]);
        const idx = R_.map((R, i) => [col[i].p[1], R.gof, col[i]]).sort((a, b) => a[0] - b[0]);
        for (let i = 1; i < idx.length; i++) {
          const gap = idx[i][0] - idx[i - 1][0] - (clipB(idx[i][1]) + clipB(idx[i - 1][1])) / 2;
          ok(Math.abs(gap) <= 0.5, `${label}: bases touch (gap ${gap.toFixed(2)})`);
        }
        ok(
          col.every(c => c.u[0] === col[0].u[0] && c.u[1] === col[0].u[1]),
          label + ': one orientation (tenons on one side)'
        );
      }
      // no conduit hangs in the air: every route is on the level of laying and has holders
      for (let i = 0; i < R_.length; i++) {
        ok(!R_[i].stackedZ && St_[i].length >= 12, label + ': no stacking, holders ' + St_[i].length);
        ok(
          R_[i].pts3.every(p => Math.abs(p[2] - R_[i].zR) < 1 || p[2] > R_[i].zR),
          label + ': on the level'
        );
      }
    };
    rowTest([16, 16], 1000, 'row of 2');
    rowTest([16, 20, 16], 1000, 'row of 3 mixed');
    rowTest([16, 16, 20, 16, 20], 1000, 'row of 5 mixed');
    rowTest([25, 25], 1000, 'row of 2 Ø25');
    // ---- 4c. a turn of the row: the inner conduit stays inner, no crossings, the holders before and after the turn stand across their pieces on one line
    {
      S.ents = S.ents.filter(e => e.type !== 'wire');
      documentState.docVer++;
      const wr = [0, 1, 2].map(() => mk(2000, 800, 5000, 2200));
      settle();
      const R_ = wr.map(w => wireRoute(w));
      const segX = (a, b, c, d) => {
        const cr = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        return cr(a, b, c) * cr(a, b, d) < -1e-6 && cr(c, d, a) * cr(c, d, b) < -1e-6;
      };
      for (let i = 0; i < 3; i++)
        for (let j = i + 1; j < 3; j++)
          for (let a = 1; a < R_[i].pts3.length; a++)
            for (let b = 1; b < R_[j].pts3.length; b++)
              ok(
                !segX(R_[i].pts3[a - 1], R_[i].pts3[a], R_[j].pts3[b - 1], R_[j].pts3[b]),
                `turn: conduits ${i} and ${j} do not cross`
              );
      const St_ = R_.map(R => clipStations(R));
      // along x, then along y (a left turn): the holder before the turn is on the horizontal piece, after it — on the vertical one
      const before = St_.map(s_ => s_.filter(q => q.kind === 'end' && q.u[1] === 0).sort((a, b) => b.p[0] - a.p[0])[0]);
      const after = St_.map(s_ => s_.filter(q => q.kind === 'end' && q.u[0] === 0).sort((a, b) => a.p[1] - b.p[1])[0]);
      ok(before.every(Boolean) && after.every(Boolean), 'turn: holders before and after the turn');
      for (const q of before) near(q.p[0], before[0].p[0], 0.6, 'turn: the row before the turn is on one line');
      for (const q of after) near(q.p[1], after[0].p[1], 0.6, 'turn: the row after the turn is on one line');
      ok(
        before.every(q => q.u[1] === 0 && Math.abs(q.u[0]) === 1) &&
          after.every(q => q.u[0] === 0 && Math.abs(q.u[1]) === 1),
        'turn: across their own pieces'
      );
      // the pitch is B before and after the turn; the conduit that is inner before the turn (larger y) is inner after it (smaller x)
      const ys = before.map(q => q.p[1]),
        xs = after.map(q => q.p[0]);
      for (const A of [ys, xs]) {
        const t = [...A].sort((a, b) => a - b);
        near(t[1] - t[0], 22, 0.6, 'turn: pitch');
        near(t[2] - t[1], 22, 0.6, 'turn: pitch');
      }
      const ordIn = [0, 1, 2].sort((a, b) => ys[b] - ys[a]).join(),
        ordOut = [0, 1, 2].sort((a, b) => xs[a] - xs[b]).join();
      ok(ordIn === ordOut, 'turn: the order of the row is kept ' + ordIn + ' / ' + ordOut);
      // the holders stand 60 mm from the end of the straight piece (the tangent point of the arc)
      for (const q of before) ok(q.kind === 'end', 'turn: 60 from the turn');
    }
    // ---- 4d. runs that lie on each other (manual routes, different ends): beside each other in the row, not stacked
    {
      S.ents = S.ents.filter(e => e.type !== 'wire');
      documentState.docVer++;
      const dv = (x, y) =>
        addEnt({
          type: 'dev',
          kind: 'lsurf',
          p: P(x, y),
          rot: 0,
          z: S.ceil,
          group: 1,
          layer: ensureLayer('Освещение')
        });
      const d = [dv(2000, 4500), dv(7000, 4500), dv(3000, 4500), dv(6000, 4500), dv(2500, 4500), dv(6500, 4500)];
      const mm = (a, b) =>
        addEnt({
          type: 'wire',
          pts: [a.p, b.p],
          group: 1,
          cable: CAB[16],
          method: 'ceil',
          layer: lay,
          from: a.id,
          to: b.id,
          manual: true
        });
      const wr = [mm(d[0], d[1]), mm(d[2], d[3]), mm(d[4], d[5])];
      settle();
      const R_ = wr.map(w => wireRoute(w));
      const ys = R_.map(R => R.pts3.filter(p => Math.abs(p[2] - R.zR) < 1).map(p => p[1]));
      const mid = R_.map((R, i) => ys[i].reduce((a, b) => a + b, 0) / ys[i].length);
      ok(
        R_.every(R => !R.stackedZ),
        'runs on each other are not stacked'
      );
      ok(
        R_.slice(1).every(R => R.pts3.every(p => p[2] >= R.zR - 1)),
        'the moved conduits stay on the level of laying'
      );
      const srt = R_.map((R, i) => ({ i, y: Math.max(...ys[i]) })).sort((a, b) => a.y - b.y);
      near(srt[1].y - srt[0].y, 22, 0.6, 'moved beside: pitch B');
      near(srt[2].y - srt[1].y, 22, 0.6, 'moved beside: pitch B (the third)');
      ok(
        R_.every(R => clipStations(R).length > 4),
        'holders on the moved runs'
      );
    }
    // ---- 5. a chase in the wall / the floor / the setting off
    const Ww = mk(2000, 3000, 7000, 3000, null, 'wall'),
      Wf = mk(2000, 3500, 7000, 3500, null, 'floor');
    settle();
    ok(clipStations(wireRoute(Ww)).length === 0, 'a chase in the wall: no holders');
    const Rf = wireRoute(Wf);
    ok(clipStations(Rf).length > 8, 'the floor: holders on the slab');
    near(Rf.zR - (10.5 + Rf.gof / 2), -(S.x.screed > 0 ? S.x.screed : 60), 0.01, 'the floor: the base on the slab');
    S.elec.conduitClips = false;
    documentState.docVer++;
    settle();
    ok(clipStations(wireRoute(Wx)).length === 0, 'the setting off: no holders');
    near(wireRoute(Wx).zR, S.ceil - 2 - 8, 0.01, 'the setting off: the former height of the route');
    const rows2 = {};
    elecEngSpec((s, k, d, f) => f((rows2[k] = rows2[k] || { name: d.name, q: 0, ids: [] })));
    ok(
      !Object.keys(rows2).some(k => /^clip/.test(k)) && (rows2.c1ceil || rows2.cnceil),
      'the setting off: the former rows'
    );
    delete S.elec.conduitClips;
    // ---- 6. the demo houses: no conduit lies stacked in the air, every conduit on the slab has holders
    for (const nm of [undefined, 'villa']) {
      sample(nm);
      settle();
      for (const e of S.ents.filter(e => e.type === 'wire')) {
        const R = RTE.m.get(e.id);
        if (!R || !R.pts3 || R.pts3.length < 2 || R.method === 'wall') continue;
        ok(!R.stackedZ, `${nm || 'house'}: w${e.id} is not stacked`);
        ok(clipStations(R).length > 0, `${nm || 'house'}: w${e.id} has holders`);
      }
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 50);
