// v59.75: a flexible duct takes part in the collisions by its real rounded 3D route (beams, walls without a pass, other
// ducts), without false ones at its own joints; at every joint it slips over the spigot / the collar with a clamp on
// the overlap — no gap between the hose and the straight part (the 3D route starts at the joint point)
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const lay = ensureLayer('Вентиляция');
    const reset = () => {
      S.ents.length = 0;
      documentState.docVer++;
      S.ceil = 2700;
      S.vent = defaultVent();
      S.sel = new Set();
      sceneState.raw = true;
    };
    const pt = (x, y, z) => Object.assign(P(x, y), { z });
    const duct = (pts, o = {}) =>
      addEnt({
        type: 'duct',
        pts,
        shape: 'round',
        d: 160,
        w: 160,
        hh: 160,
        z: pts[0].z,
        sys: 'П1',
        flow: 200,
        mat: 'Оцинкованная сталь',
        ins: 0,
        layer: lay,
        ...o
      });
    const flex = (pts, o = {}) => duct(pts, { flex: true, d: 125, w: 125, hh: 125, mat: 'Гибкий алюминиевый', ...o });
    const plen = (x, y) =>
      addEnt({
        type: 'hvu',
        kind: 'plen',
        p: P(x, y),
        rot: 0,
        L: 1000,
        W: 150,
        H: 250,
        n: 2,
        d: 125,
        conn: 'side',
        slots: 2,
        sw: 30,
        flow: 200,
        sys: 'П1',
        layer: lay
      });
    const clashes = () => hvacClashes({ fresh: true });
    const beam = () =>
      addEnt({
        type: 'beam',
        a: P(1000, -500),
        b: P(1000, 500),
        w: 150,
        h: 300,
        zt: 2650,
        mat: 'steel',
        st: { fam: 'ib', size: '30Б1', fire: 'paint' },
        layer: 'Конструкции'
      });
    const wall = () =>
      addEnt({ type: 'wall', a: P(200, -800), b: P(200, 800), th: 100, h: 2700, z: 0, wt: S.curWt, layer: 'Стены' });

    /* 1. collisions of a flexible duct: its real route */
    // rising from 2000 to 2600 along its route (the heights of the points), it meets the beam (bottom 2350) at ~2300
    reset();
    beam();
    const fr = flex([pt(0, 0, 2000), pt(2000, 0, 2600)]);
    const hs = () => clashes().filter(r => r.kind === 'hard' || r.kind === 'soft');
    let cl = hs().filter(r => r.a === fr.id);
    ok(
      cl.length === 1 && cl[0].kind === 'hard' && /Гибкий воздуховод.*ригель/.test(cl[0].msg),
      'flex × beam: ' + JSON.stringify(cl)
    );
    ok(
      validate().some(i => i.id === fr.id && /ригель/.test(i.msg)),
      'the beam clash is a remark of the check'
    );
    // under the beam all the way: nothing
    fr.pts[1].z = 2000;
    fr.pts[0].z = 2000;
    fr.z = 2000;
    documentState.docVer++;
    ok(!hs().some(r => r.a === fr.id), 'flex under the beam: no clash');
    // a flexible duct dipping under a beam by the detour (drawn level at 2650) does not clash with it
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
    const fd = flex([pt(0, 0, 2650), pt(5000, 0, 2650)]);
    ok(ductPath3(fd).length > 2, 'the route has the detour');
    ok(
      !clashes().some(r => r.a === fd.id && (r.kind === 'hard' || r.kind === 'soft')),
      'the detour is not a clash: ' + JSON.stringify(clashes().map(r => r.msg))
    );

    // the wall: a level hose has its pass (info, as for a rigid duct), a steep one has none (a remark)
    reset();
    wall();
    const fl = flex([pt(0, 0, 1500), pt(600, 0, 1500)]);
    cl = clashes().filter(r => r.kind === 'wall' && r.a === fl.id);
    ok(
      cl.length === 1 && cl[0].lvl === 'info' && ductWallCrossings(fl).length === 1,
      'level flex: a pass, no remark: ' + JSON.stringify(cl)
    );
    const fs_ = flex([pt(0, 400, 1000), pt(400, 400, 2000)]);
    ok(ductWallCrossings(fs_).length === 0, 'a steep run has no pass');
    cl = clashes().filter(r => r.kind === 'wall' && r.a === fs_.id);
    ok(
      cl.length === 1 && cl[0].lvl === 'warn' && /без проходки/.test(cl[0].msg),
      'steep flex × wall without a pass: ' + JSON.stringify(cl)
    );
    ok(
      validate().some(i => i.id === fs_.id && /без проходки/.test(i.msg)),
      'the remark of the check'
    );

    // another duct: a hose crossing a rigid duct at its height
    reset();
    const rg = duct([pt(1000, -1000, 2500), pt(1000, 1000, 2500)], { sys: 'В1' });
    const fc = flex([pt(0, 0, 2500), pt(2000, 0, 2500)]);
    cl = clashes().filter(r => r.kind === 'hard');
    ok(
      cl.length === 1 && /пересекает гибкий воздуховод/.test(cl[0].msg),
      'flex × duct: ' + JSON.stringify(cl.map(r => r.msg))
    );
    fc.pts[0].z = fc.pts[1].z = fc.z = 2900;
    documentState.docVer++;
    ok(!hs().length, 'a hose 400 mm higher: none');
    void rg;

    /* 2. no false ones at its own joints */
    reset();
    const main = duct([pt(0, 3000, 2500), pt(4000, 3000, 2500)]);
    const pl = plen(1500, 1200);
    ok(flexConnect(pl) === 2, 'two taps');
    const taps = S.ents.filter(e => e.flex);
    ok(taps.length === 2 && taps.every(t => t.tap), 'taps made');
    ok(
      !clashes().some(r => r.kind === 'hard' || r.kind === 'soft'),
      'tap into its main, the neighbours at one unit: ' + JSON.stringify(clashes().map(r => r.msg))
    );
    // two big neighbouring hoses at one unit (Ø250 on spigots 500 apart) do not clash at the spigots either
    taps.forEach(t => (t.d = t.w = t.hh = 250));
    documentState.docVer++;
    ok(!clashes().some(r => r.a === taps[0].id && r.b === taps[1].id), 'neighbours at the unit');

    /* 3. the joints: the 3D route starts at the joint point, the hose goes over the spigot and the collar */
    reset();
    const main3 = duct([pt(0, 3000, 2500), pt(4000, 3000, 2500)]);
    const pl3 = plen(1500, 1200);
    flexConnect(pl3);
    const t0 = S.ents.find(e => e.flex);
    const sp = hvSpigots(pl3).find(q => Math.hypot(q.p[0] - t0.pts[0].x, q.p[1] - t0.pts[0].y) < 1);
    ok(sp, 'the first end is on a spigot');
    const tr = flexTrace(t0);
    const L = tr.length - 1;
    ok(Math.hypot(tr[0][0] - sp.p[0], tr[0][1] - sp.p[1], tr[0][2] - sp.p[2]) < 0.01, 'the route starts at the spigot');
    ok(
      Math.abs(tr[L][0] - t0.pts[2].x) < 0.01 && Math.abs(tr[L][2] - t0.pts[2].z) < 0.01,
      'the route ends on the axis of the main'
    );
    const J = ductJoints3(t0);
    ok(
      J[0] && J[0].kind === 'spigot' && J[1] && J[1].kind === 'main' && J[1].M === main3,
      'joints: ' + JSON.stringify(J.map(j => j && j.kind))
    );
    ok(Math.abs(J[1].t - 80) < 1, 'the wall of the main is 80 mm from its axis: ' + J[1].t);
    const rec = { sweeps: [], tubes: [] };
    const mb = {
      tag() {},
      smooth() {},
      ribbed(v) {
        rec.ribbed = (rec.ribbed || 0) + (v ? 1 : 0);
      },
      sweep: (pts, rs) => rec.sweeps.push({ pts, rs }),
      tube: (a, b, r, c) => rec.tubes.push({ a, b, r })
    };
    flexBuild(t0, mb, '#fff');
    const sw = rec.sweeps[0].pts;
    // the hose is corrugated: ribbed shading, the ribs at least 4 mm deep; a real mesh keeps the creases between them
    ok(rec.ribbed === 1, 'the hose asks for ribbed shading');
    const rs0 = rec.sweeps[0].rs.slice(4, -4);
    ok(Math.max(...rs0) - Math.min(...rs0) >= 4, 'rib depth ' + (Math.max(...rs0) - Math.min(...rs0)));
    const real = MB();
    real.smooth(true);
    real.ribbed(true);
    real.sweep(
      [
        [0, 0, 0],
        [100, 0, 0]
      ],
      10,
      '#fff',
      8
    );
    real.ribbed(false);
    real.sweep(
      [
        [0, 0, 0],
        [100, 0, 0]
      ],
      10,
      '#fff',
      8
    );
    const ms = real.meshes();
    ok(
      ms.length === 2 && ms.filter(m => m.crease).length === 1,
      'only the ribbed group has the crease: ' + JSON.stringify(ms.map(m => m.crease))
    );
    const dir = sp.dir,
      alongSp = p => (p[0] - sp.p[0]) * dir[0] + (p[1] - sp.p[1]) * dir[1] + (p[2] - sp.p[2]) * dir[2];
    // the hose starts BEHIND the spigot tip (on the spigot, 40 mm), its first rings are a little wider than the spigot
    ok(Math.abs(alongSp(sw[0]) + 40) < 1, 'the hose goes 40 mm over the spigot: ' + alongSp(sw[0]));
    ok(rec.sweeps[0].rs[0] > t0.d / 2, 'wider than the spigot at the overlap');
    // a clamp sits on the overlap (between the start of the hose and the spigot tip)
    ok(
      rec.tubes.some(t => alongSp(t.a) < 0 && alongSp(t.a) > -40 && alongSp(t.b) < 0 && alongSp(t.b) > -40),
      'the clamp is on the overlap'
    );
    // the main end: a collar from inside the main to under the hose, the hose starts beyond the wall, the clamp on the overlap
    const e1 = [t0.pts[2].x, t0.pts[2].y, t0.pts[2].z],
      u1 = J[1].u;
    const at1 = p => (p[0] - e1[0]) * u1[0] + (p[1] - e1[1]) * u1[1] + (p[2] - e1[2]) * u1[2];
    const last = sw[sw.length - 1];
    ok(at1(last) > 80 + 20 && at1(last) < 80 + 60, 'the hose starts beyond the wall of the main: ' + at1(last));
    const collar = rec.tubes.find(t => at1(t.a) < 80 && at1(t.b) > at1(last) + 20);
    ok(
      collar,
      'a collar from inside the main under the hose: ' + JSON.stringify(rec.tubes.map(t => [at1(t.a), at1(t.b), t.r]))
    );
    ok(
      rec.tubes.some(
        t => at1(t.a) > at1(last) && at1(t.b) > at1(last) && at1(t.a) < at1(collar.b) && at1(t.b) < at1(collar.b)
      ),
      'the clamp is on the collar overlap'
    );
    ok(JSON.stringify(XT.duct.k3(t0)).includes('main'), 'the 3D cache key knows the joints');
    ok(build3(t0).raw.length > 0, '3D builds');
    // a tap onto a detoured main: the end is on the drawn axis (the height of the dip), not on the straight run
    reset();
    S.ceil = 2800;
    addEnt({
      type: 'beam',
      a: P(2000, 2000),
      b: P(2000, 4000),
      w: 250,
      h: 400,
      zt: 2800,
      mat: 'rc',
      layer: 'Конструкции'
    });
    const mb4 = duct([pt(0, 3000, 2650), pt(5000, 3000, 2650)]);
    const pl4 = plen(2000, 1200);
    flexConnect(pl4);
    const tp = S.ents.find(e => e.flex);
    const zEnd = tp.pts[tp.pts.length - 1].z;
    const q4 = ductPath3(mb4);
    ok(q4.length > 2 && zEnd < 2650 - 100, 'the tap goes to the dip of the main: ' + zEnd);
    const jj = ductJoints3(tp);
    ok(jj[1] && jj[1].kind === 'main', 'and is joined to it: ' + JSON.stringify(jj.map(j => j && j.kind)));
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
}, 0);
