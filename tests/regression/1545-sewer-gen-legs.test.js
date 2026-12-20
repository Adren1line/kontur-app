// The auto route of the sewer keeps to what its fittings can be assembled of (plumbing/sewer-gen.js, sewer-fit.js):
// - the legs of a route are not shorter than the fittings of the series at their ends and a piece of a pipe between them (sfitLegMin, sfitTeeRoom):
//   no turn one cell after the outlet, no tee one cell after the last turn — no run shorter than its fittings;
// - a run shorter than the socket of a pipe holds no pipe (sfitRunPieces: direct), there is no piece of 1 mm;
// - an outlet in the floor that is too low for the slope: the lines between it and the riser share the height that is there, every line still ends
//   on its tee (before, such a line hung under its tee and ended with a plug), the slope under the least one is reported;
// - the tees the route adds to the riser do not pile up when the route is laid again, and stand where they fit on the riser of POLO-KAL NG.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    const wt = S.wtypes[0].id;
    const scene = (ser, more) => {
      S.ents.length = 0;
      if (S.x) delete S.x.asmVar;
      documentState.docVer++;
      const W = (ax, ay, bx, by) =>
        addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      W(0, 0, 5000, 0);
      W(5000, 0, 5000, 3000);
      W(5000, 3000, 0, 3000);
      W(0, 3000, 0, 0);
      const F = (kind, x, y, rot, cfg) =>
        addEnt({
          type: 'fix',
          kind,
          p: P(x, y),
          rot,
          cfg: { ...FIXK[kind].cfg(), ...(cfg || {}) },
          layer: 'Сантехника'
        });
      F('wcfloor', 900, 500, 0);
      F('sink', 2100, 100, Math.PI);
      F('sink', 3300, 100, Math.PI);
      const riser = F('riserK', 4600, 300, Math.PI, ser === 'polokal' ? { sser: 'polokal' } : {});
      if (more) more(F);
      documentState.docVer++;
      const g = sewerGenerate();
      ok(g && !g.err, ser + ': the auto route is laid: ' + JSON.stringify(g && g.err));
      documentState.docVer++;
      return { g, riser };
    };
    const pipes = () => S.ents.filter(e => e.type === 'pipe' && e.gen === 'sewer');
    // --- 1. the sizes the generator keeps to come from the fittings of the series
    const pk = d => ({ type: 'pipe', sys: 'k', mat: 'ПП серый (внутренняя)', d, sser: 'polokal' });
    const pp = d => ({ type: 'pipe', sys: 'k', mat: 'ПП серый (внутренняя)', d });
    const sk = pkSockRec(50);
    const E45 = pkElbowRec(50, 45),
      E87 = pkElbowRec(50, 87.5);
    const piece = sk.meta.ext + pkPort(sk, 'b').stop;
    const near = (a, b, m) => ok(Math.abs(a - b) < 0.05, m + ': ' + a + ' / ' + b);
    near(
      sfitLegMin(pk(50), 'turn', 'turn'),
      pkTrim(E45, 'a') + pkTrim(E45, 'b') + piece,
      'between two elbows 45°: their arms and a piece'
    );
    // the elbow 87,5° turns by its own angle and its exit looks along the leg: at a corner of 90° it stands leaned by 2,5°, which takes a little more
    // of the leg than its arm (sfitChain)
    const dropLeg = sfitLegMin(pk(50), 'drop', 'turn'),
      dropArms = pkTrim(E87, 'a') + pkTrim(E45, 'b') + piece;
    ok(
      dropLeg >= dropArms - 0.05 && dropLeg - dropArms < 3,
      'after the elbow 87,5° of a drop: ' + dropLeg + ' / ' + dropArms
    );
    const T = pkFind('tee', mt => mt.dn.a === 110 && mt.dn.b === 50 && mt.ang === 45);
    near(
      sfitLegMin(pk(50), 'turn', { tee: 110 }),
      pkTrim(E45, 'a') + pkTrim(T, 'b') + piece,
      'into the branch of a tee 110×50'
    );
    near(sfitLegMin(pk(50), null, null), piece, 'a leg between two ports: a piece of a pipe');
    ok(
      sfitLegMin(pp(50), 'turn', 'turn') === 2 * elbowZ({ t: 'sock' }, 50, 45),
      'the typical parts: the arms of the two elbows, no piece'
    );
    const room = sfitTeeRoom(pk(110), 50);
    near(
      room.up,
      pkTrim(pkElbowRec(110, 45), 'a') + pkTrim(T, 't') + pkSockRec(110).meta.ext + pkPort(pkSockRec(110), 'b').stop,
      'a tee on a line: from the corner above'
    );
    ok(room.down > 100 && sfitTeeRoom(pp(110), 50).up > 100, 'and to the corner below; the typical parts too');
    // --- 2. a run shorter than a socket holds no pipe
    const lens = sfitLens(pk(50), plib(pk(50)).len);
    let R = sfitRunPieces(
      pk(50),
      sk.meta.ext - 8,
      false,
      { need: 'sock', stop: 0 },
      { need: 'spig', stop: 48.9 },
      lens
    );
    ok(R.direct && R.pieces.length === 0 && R.mdl, 'shorter than the socket: no piece: ' + JSON.stringify(R));
    R = sfitRunPieces(pk(50), sk.meta.ext + 4, false, { need: 'sock', stop: 0 }, null, lens);
    ok(R.direct && R.pieces.length === 0, 'a socket and 4 mm of a pipe is no pipe either');
    R = sfitRunPieces(pk(50), 200, false, { need: 'sock', stop: 0 }, { need: 'spig', stop: 48.9 }, lens);
    ok(
      !R.direct && R.pieces.length === 1 && Math.abs(R.pieces[0].L - (200 - sk.meta.ext)) < 0.01,
      'a longer run: a piece as before'
    );
    // --- 3. the routes of the two series: no run shorter than its fittings, no piece that is a socket alone
    for (const ser of ['polokal', 'pp']) {
      scene(ser);
      const ps = pipes();
      ok(ps.length === 3, ser + ': three lines: ' + ps.length);
      for (const e of ps) {
        const M = pipeModules(e);
        ok(
          !M.runs.some(r => r.short),
          ser + ': no run shorter than its fittings: ' + JSON.stringify(e.pts.map(p => [p.x, p.y]))
        );
        for (const r of M.runs) for (const pc of r.pieces) ok(pc.L >= 5, ser + ': no piece under 5 mm: ' + pc.L);
        ok(!sfitRows(e).some(x => /Заглушка/.test(x.name)), ser + ': no line ends with a plug');
        ok(e.slope >= sewSlopeMin(e.d) - 1e-9, ser + ': the slope is the least one or more: ' + e.slope);
      }
      // the legs in the plan: the first one after a drop and the last one into a tee hold their fittings
      for (const e of ps) {
        const zs = pipeZ(e),
          drop = dist(e.pts[0], e.pts[1]) < 1;
        const a = drop ? 1 : 0;
        if (e.pts.length - a < 3) continue;
        const first = dist(e.pts[a], e.pts[a + 1]);
        ok(
          first >= sfitLegMin(e, drop ? 'drop' : null, 'turn') - 1,
          ser +
            ': the first leg holds the elbows and a piece: ' +
            Math.round(first) +
            ' / ' +
            Math.round(sfitLegMin(e, drop ? 'drop' : null, 'turn'))
        );
        ok(
          zs.every(z => z > lvCur().top),
          ser + ': over the slab'
        );
      }
    }
    // --- 4. laid again: the tees of the riser do not pile up; an old project (no mark on the tees the route added) the same
    {
      const { riser } = scene('polokal', F => F('sink', 4700, 2200, -Math.PI / 2));
      const n1 = riser.cfg.tees.length;
      ok(
        riser.cfg.tees.filter(t => t.gen).length === n1 - 1,
        'the tees the route added are marked: ' + JSON.stringify(riser.cfg.tees)
      );
      ok(rkTeeShift(riser, riser.cfg.tees) === 0, 'every tee stands at its height on the riser');
      const z1 = JSON.stringify(riser.cfg.tees.map(t => [t.z, t.dn]).sort());
      for (let k = 0; k < 2; k++) {
        ok(!sewerGenerate().err, 'laid again');
        documentState.docVer++;
      }
      ok(
        riser.cfg.tees.length === n1 && JSON.stringify(riser.cfg.tees.map(t => [t.z, t.dn]).sort()) === z1,
        'the same tees: ' + JSON.stringify(riser.cfg.tees) + ' / ' + z1
      );
      for (const t of riser.cfg.tees) delete t.gen;
      documentState.docVer++;
      ok(!sewerGenerate().err, 'an old project laid again');
      documentState.docVer++;
      ok(
        riser.cfg.tees.length === n1,
        'the tees of the old route are taken by the pipes that end at them: ' + riser.cfg.tees.length + ' / ' + n1
      );
      // every line that comes to the riser ends on a port of it
      const kp = portsOf(riser).filter(q => q.s === 'k');
      const roots = pipes().filter(e => kp.some(q => dist(q.p, e.pts[e.pts.length - 1]) < 2));
      ok(roots.length === n1, 'a line at every tee: ' + roots.length + ' / ' + n1);
      for (const e of roots) {
        const zs = pipeZ(e);
        ok(
          kp.some(q => dist(q.p, e.pts[e.pts.length - 1]) < 2 && Math.abs(q.z - zs[zs.length - 1]) < 2),
          'at the height of its tee'
        );
      }
    }
    // --- 5. an outlet in the floor near the riser, a floor build-up of 150 mm: the line of the tray falls by 1/D to a tee in the build-up (the
    //        lowest one the riser can have over the slab) — every line keeps its slope, no line is squeezed, every line ends on its tee or line
    const top0 = lvCur().top;
    for (const ser of ['polokal', 'pp']) {
      lvCur().top = -150;
      const { g } = scene(ser, F => F('shower', 4200, 2500, Math.PI, { base: 'tray' }));
      const ps = pipes();
      const sh = ps.find(e => Math.abs(pipeZ(e)[0] + 40) < 1);
      ok(sh, ser + ': the line of the tray starts at its outlet: ' + g.warn.map(w => w.msg).join(' | '));
      ok(
        ps.every(e => e.slope >= sewSlopeMin(e.d) - 0.0005),
        ser + ': every line falls by 1/D: ' + ps.map(e => e.d + ':' + e.slope)
      );
      ok(!g.warn.some(w => /не хватает высоты|контруклон/i.test(w.msg)), ser + ': nothing squeezed');
      // every line ends on a port of the riser or on another line, at its height
      const kp = portsOf(S.ents.find(e => e.type === 'fix' && e.kind === 'riserK')).filter(q => q.s === 'k');
      for (const e of ps) {
        const zs = pipeZ(e),
          end = e.pts[e.pts.length - 1],
          ze = zs[zs.length - 1];
        const atRiser = kp.some(q => dist(q.p, end) < 2 && Math.abs(q.z - ze) < 2);
        let atLine = false;
        for (const o of ps) {
          if (o === e) continue;
          const zo = pipeZ(o);
          for (let i = 0; i + 1 < o.pts.length; i++) {
            const s = segPt(o.pts[i], o.pts[i + 1], end);
            if (dist(s, end) > 2) continue;
            const L = dist(o.pts[i], o.pts[i + 1]) || 1;
            const zh = zo[i] + ((zo[i + 1] - zo[i]) * dist(o.pts[i], s)) / L;
            if (Math.abs(zh - ze) < 1) atLine = true;
          }
        }
        ok(atRiser || atLine, ser + ': the line ends on its tee at its height: ' + JSON.stringify([end, ze]));
        ok(!sfitRows(e).some(x => /Заглушка/.test(x.name)), ser + ': no plug on a hanging end');
      }
      const iss = validate().filter(i => /Уклон канализации|Контруклон канализации/.test(i.msg));
      ok(!iss.length, ser + ': the checks of the pipes have nothing to say: ' + iss.map(i => i.msg).join(' | '));
    }
    // --- 6. the outlet under the lowest tee the riser can have (a thin build-up): it cannot run by gravity — its line is not laid (never with a back
    //        slope), the generator says so at its place, the other lines keep their slope
    {
      lvCur().top = -60;
      const { g } = scene('polokal', F => F('shower', 600, 2900, Math.PI, { base: 'tray' }));
      const ps = pipes();
      ok(!ps.some(e => Math.abs(pipeZ(e)[0] + 40) < 1), 'the line of the tray is not laid');
      const w = g.warn.find(x => /Душевая зона: выпуск на −40 ниже .* — прокладка самотёком невозможна/.test(x.msg));
      ok(w && w.lvl === 'bad' && w.p, 'said at its place: ' + g.warn.map(x => x.msg).join(' | '));
      ok(
        ps.length && ps.every(e => e.slope >= sewSlopeMin(e.d) - 0.0005),
        'the other lines keep their slope: ' + ps.map(e => e.slope)
      );
    }
    lvCur().top = top0;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
