// v59.73: a flexible duct behaves as flexible, a rigid one as rigid — following a spigot, the section at a spigot, hand
// drawing, the detour under a beam, the plan route, the taps on a main duct, the fittings are not put into a flexible duct
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const reset = () => {
      S.ents.length = 0;
      documentState.docVer++;
      sceneState.raw = true;
      S.ceil = 2700;
      S.vent = defaultVent();
      S.sel = new Set();
    };
    const lay = () => ensureLayer('Вентиляция');
    const zOf = (d, p) => (p.z != null ? +p.z : +d.z || 0);
    const plenum = (x, conn) =>
      addEnt({
        type: 'hvu',
        kind: 'plen',
        p: P(x, 1200),
        rot: 0,
        L: 1000,
        W: 150,
        H: 250,
        n: 2,
        d: 125,
        conn,
        slots: 2,
        sw: 30,
        flow: 200,
        sys: 'П1',
        layer: lay()
      });
    const pt = (x, y, z) => Object.assign(P(x, y), { z });
    // the same code as the command «Перенести»
    const move = (e, dx, dy) => {
      S.sel = new Set([e.id]);
      pushUndo();
      transformSel(q => add(q, P(dx, dy)), 0, false);
      changed();
    };
    // the same code as the properties panel: ports before, the change, ports after
    const setZ = (e, z) => {
      const tok = XT[e.type].portsOf(e);
      e.z = z;
      XT[e.type].followPorts(e, tok);
      changed();
    };
    // a duct from the first spigot of a side adapter: out of it 200 mm, then a run along the wall and across
    const mk = (flex, d, extra = {}) => {
      const pl = S.ents.find(e => e.type === 'hvu');
      const q = hvSpigots(pl)[0];
      const z = Math.round(q.p[2]);
      return addEnt({
        type: 'duct',
        ...(flex ? { flex: true, tap: true } : {}),
        pts: [pt(q.p[0], q.p[1], z), pt(q.p[0], q.p[1] + 200, z), pt(q.p[0], 2300, z), pt(2400, 2300, z)],
        shape: 'round',
        d,
        w: d,
        hh: d,
        z,
        sys: 'П1',
        flow: 100,
        mat: flex ? 'Гибкий алюминиевый' : 'Оцинкованная сталь',
        ins: 0,
        layer: lay(),
        ...extra
      });
    };
    const noStep = d => {
      for (let i = 1; i < d.pts.length; i++)
        ok(Math.hypot(d.pts[i].x - d.pts[i - 1].x, d.pts[i].y - d.pts[i - 1].y) > 5, 'no vertical step at point ' + i);
    };

    /* 1. following the spigot */
    reset();
    const pl = plenum(1000, 'side');
    const fx = mk(true, 125);
    const rg = mk(false, 125);
    const q0 = hvSpigots(pl)[0];
    ok(Math.abs(q0.dir[1] - 1) < 1e-9, 'the spigot looks along y');
    // moved 500 mm: the flexible end goes to the spigot, its exit point goes the same length (200) out of the new spigot,
    // the rest of the route stays, nothing is added
    move(pl, 500, 0);
    const q1 = hvSpigots(pl)[0];
    ok(Math.abs(q1.p[0] - q0.p[0] - 500) < 1e-6, 'the unit moved');
    ok(fx.pts.length === 4, 'flex: no new points after the move (' + fx.pts.length + ')');
    ok(Math.hypot(fx.pts[0].x - q1.p[0], fx.pts[0].y - q1.p[1]) < 0.01, 'flex: the end is on the spigot');
    ok(
      Math.hypot(fx.pts[1].x - q1.p[0], fx.pts[1].y - (q1.p[1] + 200)) < 0.01,
      'flex: the exit point is 200 mm out of the new spigot'
    );
    ok(
      fx.pts[2].x === 750 && fx.pts[2].y === 2300 && fx.pts[3].x === 2400,
      'flex: the rest of the route is not changed'
    );
    ok(rg.pts.length === 5, 'rigid: a turn is added so that the next run keeps its axis (' + rg.pts.length + ')');
    // raised 300 mm (the height limit of a unit, fh2, holds it under the slab: the room is made higher first)
    const zBase = hvZ(pl);
    S.ceil = 3300;
    documentState.docVer++;
    setZ(pl, zBase + 300);
    const q2 = hvSpigots(pl)[0];
    ok(fx.pts.length === 4, 'flex: no new points after the raise');
    noStep(fx);
    ok(
      Math.abs(zOf(fx, fx.pts[0]) - q2.p[2]) < 1 && Math.abs(zOf(fx, fx.pts[1]) - q2.p[2]) < 1,
      'flex: the exit goes up with the end'
    );
    ok(Math.abs(zOf(fx, fx.pts[3]) - q0.p[2]) < 1, 'flex: the far end keeps its height (a smooth slope)');
    ok(
      rg.pts.some(
        (p, i) =>
          i &&
          Math.abs(zOf(rg, p) - zOf(rg, rg.pts[i - 1])) > 100 &&
          Math.hypot(p.x - rg.pts[i - 1].x, p.y - rg.pts[i - 1].y) < 2
      ),
      'rigid: a vertical step at the raise'
    );
    // moved and raised at once: a rigid duct gets a vertical step, no sloped leg
    move(pl, 300, 0);
    setZ(pl, hvZ(pl) + 200);
    {
      const sloped = rg.pts.some(
        (p, i) =>
          i &&
          Math.abs(zOf(rg, p) - zOf(rg, rg.pts[i - 1])) > 1 &&
          Math.hypot(p.x - rg.pts[i - 1].x, p.y - rg.pts[i - 1].y) > 2
      );
      ok(!sloped, 'rigid: no sloped leg after a move and a raise');
    }
    // the exit of a unit with a vertical spigot: it follows its axis (up)
    reset();
    const pv = plenum(1000, 'top');
    const qv = hvSpigots(pv)[0];
    const fv = addEnt({
      type: 'duct',
      flex: true,
      tap: true,
      pts: [
        pt(qv.p[0], qv.p[1], Math.round(qv.p[2])),
        pt(qv.p[0] + 0.5, qv.p[1], Math.round(qv.p[2]) + 200),
        pt(qv.p[0] + 900, qv.p[1] + 600, 2900)
      ],
      shape: 'round',
      d: 125,
      w: 125,
      hh: 125,
      z: 2710,
      sys: 'П1',
      flow: 100,
      mat: 'Гибкий алюминиевый',
      ins: 0,
      layer: lay()
    });
    move(pv, 300, 100);
    const qv2 = hvSpigots(pv)[0];
    ok(
      Math.abs(fv.pts[1].x - qv2.p[0]) < 1 &&
        Math.abs(fv.pts[1].y - qv2.p[1]) < 1 &&
        Math.abs(zOf(fv, fv.pts[1]) - qv2.p[2] - 200) < 1,
      'vertical spigot: the exit stays over the spigot'
    );

    /* 2. the section at a spigot */
    reset();
    const pl2 = plenum(1000, 'side');
    const fx2 = mk(true, 160);
    const rg2 = mk(false, 160);
    const s1 = hvSpigots(pl2)[1];
    const stub = mk(false, 160, {
      pts: [pt(s1.p[0], s1.p[1], Math.round(s1.p[2])), pt(s1.p[0], 1900, Math.round(s1.p[2]))]
    });
    XT.hvu.followPorts(pl2, XT.hvu.portsOf(pl2)); // the unit is edited (nothing moves): the ducts at its spigots follow
    ok(fx2.d === 125 && fx2.w === 125, 'flex: takes the Ø of the round spigot');
    ok(stub.d === 125, 'a short rigid stub (one run) takes the Ø too');
    ok(rg2.d === 160, 'a rigid duct of a longer run does not change its Ø silently (' + rg2.d + ')');
    const tr = ductTransitions(rg2);
    ok(
      tr.length === 1 && tr[0].d1 === 160 && tr[0].d2 === 125 && tr[0].len >= 150 && tr[0].len <= 200,
      'the transition 160/125 at the end'
    );
    ok(
      ductTransitions(fx2).length === 0 && ductTransitions(stub).length === 0,
      'no transition for flex and for a matching Ø'
    );
    documentState.docVer++;
    const iss = validate().filter(i => i.id === rg2.id && /нужен переход 160\/125/.test(i.msg));
    ok(
      iss.length === 1 && iss[0].lvl === 'warn' && Math.hypot(iss[0].p.x - rg2.pts[0].x, iss[0].p.y - rg2.pts[0].y) < 1,
      'the check at the end: ' + JSON.stringify(iss)
    );
    ok(!validate().some(i => i.id === fx2.id && /переход/.test(i.msg)), 'no such check for the flexible duct');
    const rows = [];
    for (const e of S.ents) if (XT[e.type].spec) XT[e.type].spec(e, (s_, k, init) => rows.push(init.name));
    ok(
      rows.some(r => /Переход Ø160\/Ø125/.test(r)),
      'the specification row: ' + rows.join(' | ')
    );
    ok(build3(rg2).raw.length > 0 && build3(fx2).raw.length > 0, '3D builds with the cone');
    ok(JSON.stringify(XT.duct.k3(rg2)).includes('125'), 'the 3D cache key knows the transition');
    // the plan draws the cone: a polygon of 4 corners at the end
    const polys = [];
    const lt = ctx.lineTo,
      mt = ctx.moveTo;
    ctx.moveTo = (x, y) => polys.push([[x, y]]);
    ctx.lineTo = (x, y) => polys.length && polys[polys.length - 1].push([x, y]);
    XT.duct.draw(rg2, '#fff', {});
    ctx.lineTo = lt;
    ctx.moveTo = mt;
    ok(polys.length > 3, 'plan drawn');

    /* 3. drawing by hand */
    reset();
    const pl3 = plenum(1000, 'side');
    const pls = plenum(3000, 'top');
    const sp0 = hvSpigots(pl3)[0],
      z0 = Math.round(sp0.p[2]);
    const hand = flex => {
      const c = mkDuct({ flex });
      c.onPoint(P(sp0.p[0], sp0.p[1]));
      c.onPoint(P(sp0.p[0], 2000));
      c.onInput('в');
      c.onValue(z0 + 400);
      c.onPoint(P(sp0.p[0] + 1500, 2000));
      c.onInput('в');
      c.onValue(z0 + 100);
      c.onPoint(P(sp0.p[0] + 2200, 2400));
      c.onEnter();
      return S.ents[S.ents.length - 1];
    };
    const hf = hand(true);
    ok(hf.flex && hf.pts.length === 4, 'hand flex: 4 points, no doubles (' + hf.pts.length + ')');
    noStep(hf);
    ok(
      [0, 1, 2, 3].every(i => [z0, z0, z0 + 400, z0 + 100][i] === zOf(hf, hf.pts[i])),
      'hand flex: every point has its own height'
    );
    const hr = hand(false);
    ok(hr.pts.length > hf.pts.length, 'hand rigid: the rise is a vertical step (more points)');
    ok(
      hr.pts.some(
        (p, i) =>
          i &&
          Math.hypot(p.x - hr.pts[i - 1].x, p.y - hr.pts[i - 1].y) < 2 &&
          Math.abs(zOf(hr, p) - zOf(hr, hr.pts[i - 1])) > 100
      ),
      'hand rigid: a vertical step'
    );
    // a vertical spigot: a straight exit of 150–250 mm, the end comes the same way
    const sv = hvSpigots(pls)[0];
    const cv = mkDuct({ flex: true });
    cv.onPoint(P(sp0.p[0] + 1000, 2000));
    cv.onPoint(P(sv.p[0], sv.p[1]));
    const hv = S.ents[S.ents.length - 1];
    ok(hv.flex && hv.pts.length === 3, 'to a vertical spigot: free point, exit, spigot (' + hv.pts.length + ')');
    const ex = Math.abs(zOf(hv, hv.pts[1]) - zOf(hv, hv.pts[2]));
    ok(
      ex >= 150 && ex <= 250 && Math.hypot(hv.pts[1].x - hv.pts[2].x, hv.pts[1].y - hv.pts[2].y) < 2,
      'straight exit out of the vertical spigot: ' + ex
    );

    /* 4. the detour under a beam */
    reset();
    S.ceil = 2800;
    addEnt({
      type: 'beam',
      a: P(2000, -1000),
      b: P(2000, 1000),
      w: 250,
      h: 400,
      zt: 2800,
      mat: 'rc',
      layer: 'Конструкции'
    });
    const fb = addEnt({
      type: 'duct',
      flex: true,
      pts: [P(0, 0), P(5000, 0)],
      shape: 'round',
      d: 160,
      w: 160,
      hh: 160,
      z: 2650,
      sys: 'П1',
      mat: 'Гибкий алюминиевый',
      ins: 0,
      layer: lay()
    });
    const rb = addEnt({
      type: 'duct',
      pts: [P(0, 500), P(5000, 500)],
      shape: 'round',
      d: 160,
      w: 160,
      hh: 160,
      z: 2650,
      sys: 'П1',
      mat: 'Оцинкованная сталь',
      ins: 0,
      layer: lay()
    });
    changed();
    const qf = ductPath3(fb),
      qr = ductPath3(rb);
    ok(qf.length === 6, 'flex: a sag of 4 extra points (' + qf.length + ')');
    for (let i = 1; i < qf.length; i++) {
      const h = Math.hypot(qf[i][0] - qf[i - 1][0], qf[i][1] - qf[i - 1][1]);
      ok(h > 10 || Math.abs(qf[i][2] - qf[i - 1][2]) < 1, 'flex: no vertical run in the sag');
    }
    const rampH = qf[2][0] - qf[1][0];
    ok(qf[1][0] - 0 > 0 && rampH >= 320, 'flex: the ramp is not shorter than 2 Ø (' + rampH + ')');
    ok(Math.min(...qf.map(x => x[2])) + 80 <= 2400 - 29, 'flex: the top of the duct under the beam bottom');
    ok(
      !flexChecks(fb).some(c => /изгиб/.test(c[1])),
      'flex: the bend radius of the sag is fine: ' + JSON.stringify(flexChecks(fb))
    );
    ok(
      qr.length === 6 &&
        qr.some((p, i) => i && Math.abs(p[0] - qr[i - 1][0]) < 1 && Math.abs(p[2] - qr[i - 1][2]) > 100),
      'rigid: dips by vertical elbows, as before'
    );
    ok(
      validate().some(i => i.id === fb.id && /провисает/.test(i.msg)) &&
        validate().some(i => i.id === rb.id && /4 вертикальных колена/.test(i.msg)),
      'the notes of both'
    );

    /* 5. the plan route of a flexible duct is rounded, a rigid one stays sharp */
    reset();
    const cnt = e => {
      let n = 0;
      const lt2 = ctx.lineTo;
      ctx.lineTo = () => {
        n++;
      };
      XT.duct.draw(e, '#fff', {});
      ctx.lineTo = lt2;
      return n;
    };
    const corner = flex => ({
      type: 'duct',
      ...(flex ? { flex: true } : {}),
      pts: [P(0, 0), P(2000, 0), P(2000, 2000)],
      shape: 'round',
      d: 160,
      w: 160,
      hh: 160,
      z: 2500,
      sys: 'П1',
      mat: flex ? 'Гибкий алюминиевый' : 'Оцинкованная сталь',
      ins: 0
    });
    ok(cnt(corner(true)) > cnt(corner(false)) + 10, 'plan: the flexible route has the rounded corner (more vertices)');

    /* 6. a tap follows its main duct */
    reset();
    const main = addEnt({
      type: 'duct',
      pts: [P(0, 0), P(4000, 0)],
      shape: 'round',
      d: 250,
      w: 250,
      hh: 250,
      z: 2600,
      sys: 'П1',
      mat: 'Оцинкованная сталь',
      ins: 0,
      layer: lay()
    });
    const tap = addEnt({
      type: 'duct',
      flex: true,
      tap: true,
      pts: [pt(1000, 1200, 2525), pt(1000, 700, 2525), pt(1000, 0, 2600)],
      shape: 'round',
      d: 125,
      w: 125,
      hh: 125,
      z: 2525,
      sys: 'П1',
      mat: 'Гибкий алюминиевый',
      ins: 0,
      layer: lay()
    });
    ok(XT.duct.portsOf(main).length === 1 && XT.duct.portsOf(tap).length === 0, 'the tap is a port of the main only');
    move(main, 500, 300);
    ok(
      tap.pts.length === 3 && Math.hypot(tap.pts[2].x - 1500, tap.pts[2].y - 300) < 0.01,
      'the tap end went with the main (' + JSON.stringify(tap.pts[2]) + ')'
    );
    ok(tap.pts[0].x === 1000 && tap.pts[1].y === 700, 'the rest of the tap is as it was');
    // chosen together: moved once, with the main
    S.sel = new Set([main.id, tap.id]);
    pushUndo();
    transformSel(q => add(q, P(100, 0)), 0, false);
    changed();
    ok(
      Math.abs(tap.pts[2].x - 1600) < 0.01 && Math.abs(tap.pts[0].x - 1100) < 0.01,
      'chosen together: once (' + tap.pts[2].x + ', ' + tap.pts[0].x + ')'
    );
    ok(
      zOf(tap, tap.pts[0]) === 2525 && zOf(tap, tap.pts[2]) === 2600,
      'moving keeps the heights of the points of a duct'
    );
    // a grip of the main (its end point) and a change of its height
    const g = XT.duct.grips(main, f => (o, p) => {
      const n = JSON.parse(JSON.stringify(o));
      f(n, p, o);
      return n;
    })[1];
    const orig = JSON.parse(JSON.stringify(main));
    const tok = XT.duct.portsOf(main);
    Object.assign(main, g.apply(orig, P(main.pts[1].x + 1000, main.pts[1].y)));
    XT.duct.followPorts(main, tok);
    const u = (tap.pts[2].x - main.pts[0].x) / (main.pts[1].x - main.pts[0].x);
    ok(
      Math.abs(u - 0.25) < 0.001 && Math.abs(tap.pts[2].y - main.pts[0].y) < 0.01,
      'a stretched main: the tap keeps its place along it (' + u + ')'
    );
    setZ(main, 2900);
    ok(
      Math.abs(zOf(tap, tap.pts[2]) - 2900) < 1 && tap.pts.length === 3,
      'the main raised: the tap end goes up with it, no new points'
    );

    /* 7. fittings are not put into a flexible duct */
    reset();
    const fl = addEnt({
      type: 'duct',
      flex: true,
      pts: [P(0, 0), P(3000, 0)],
      shape: 'round',
      d: 160,
      w: 160,
      hh: 160,
      z: 2500,
      sys: 'П1',
      mat: 'Гибкий алюминиевый',
      ins: 0,
      layer: lay()
    });
    const n0 = S.ents.length;
    const cs = mkHvu('sil');
    const r = cs.onPoint(P(1500, 0));
    ok(r !== 'end' && S.ents.length === n0, 'nothing is put into the flexible duct');
    ok(/В гибкий воздуховод фитинги не врезаются/.test($('#hist').innerHTML), 'the message: ' + $('#hist').innerHTML);
    fl.flex = false;
    documentState.docVer++;
    ok(
      mkHvu('sil').onPoint(P(1500, 0)) === 'end' && S.ents.length === n0 + 2,
      'a rigid duct is cut by the silencer (the duct is split in two)'
    );

    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
}, 0);
