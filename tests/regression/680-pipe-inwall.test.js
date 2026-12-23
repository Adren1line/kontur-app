// W8. The riser of a water pipe to a connection point on a wall goes INSIDE the wall by default (the pipe property «Прокладка у стены»: in the wall / open):
// a solid wall (aerated concrete) — a chase 40×40 with the filling and a niche under the bar of a bar outlet; a framed wall (plasterboard) — the pipe in the cavity, a cross-piece
// between the studs (profile / timber / plywood) and a cut in the board for every outlet; the checks (a chase in an RC wall, deeper than half of a partition); an old project without the property
// counts as «in the wall»; the pipe path is moved into the wall, «open» keeps it on the surface; the washing machine hoses (a drooping rubber inlet hose with union nuts, a grey corrugated drain
// hose on the barb of the built-in siphon, never through the body of the machine) and their specification rows.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const wall = (a, b, wt, th) =>
      addEnt({ type: 'wall', a: P(a[0], a[1]), b: P(b[0], b[1]), th, h: 2700, z: 0, wt, layer: 'Стены' });
    const gb = wall([-500, 0], [4500, 0], 'wt_gb', 200); // aerated concrete + plaster 10/10
    const gk = wall([-500, 4000], [4500, 4000], 'wt_c111', 100); // plasterboard on a frame
    const fix = (kind, x, y, host, cfg) =>
      addEnt({
        type: 'fix',
        kind,
        p: P(x, y),
        rot: 0,
        host: host.id,
        z: 0,
        cfg: { ...FIXK[kind].cfg(), ...cfg },
        layer: 'Сантехника'
      });
    const pipesTo = f =>
      portsOf(f)
        .filter(q => q.s === 'hvs' || q.s === 'gvs')
        .map(q =>
          addEnt({
            type: 'pipe',
            sys: q.s,
            d: 16,
            mat: 'PE-Xc (PEX) сшитый полиэтилен',
            pts: [
              [q.p.x, q.p.y - 500, 40],
              [q.p.x, q.p.y, 40],
              [q.p.x, q.p.y, q.z]
            ].map(p => Object.assign(P(p[0], p[1]), { z: p[2] })),
            z: 40,
            layer: 'Водоснабжение',
            ins: 0
          })
        );
    const specOf = es => {
      const rows = new Map();
      for (const e of es)
        XT.pipe.spec(e, (s_, k, init, fn) => {
          if (!rows.has(k)) rows.set(k, { name: init.name, u: init.u, q: 0, ids: [] });
          fn(rows.get(k));
        });
      return rows;
    };
    const names = m => [...m.values()].map(r => r.name + ' ' + r.q + r.u).join(' | ');
    // --- 1. a solid wall: the default is «in the wall», chase 40×40
    const wo1 = fix('wout', 1000, -100, gb, { use: 'basin', mode: 'bar', sys: 'hg', pitch: 150, h: 550 });
    const pp = pipesTo(wo1);
    documentState.docVer++;
    ok(pp.length === 2, 'two pipes to the outlet');
    for (const e of pp) {
      ok(e.wl === undefined, 'an old pipe has no property');
      const R = pwRuns(e);
      ok(
        R.length === 1 && R[0].inWall && !R[0].frame,
        'in the wall by default: ' + JSON.stringify(R.map(r => r.inWall))
      );
      ok(
        R[0].mat === 'газобетон' && R[0].W === 40 && R[0].D === 40,
        'chase 40×40 газобетон: ' + R[0].mat + R[0].W + R[0].D
      );
      ok(Math.abs(R[0].zTop - 550) < 1 && Math.abs(R[0].zlo - 40) < 1, 'riser 40…550: ' + R[0].zlo + '…' + R[0].zTop);
      ok(
        R[0].host.n.y === 1 && Math.abs(R[0].host.off) < 1,
        'into the wall (+y), the port of the outlet stands on the finished face (W10): ' + R[0].host.off
      );
    }
    let rows = specOf(pp);
    const chase = [...rows.values()].find(r => /^Штробление стены \(газобетон\) 40×40 мм/.test(r.name));
    ok(chase && Math.abs(chase.q - 1.02) < 0.02 && chase.u === 'м', 'chase m: ' + names(rows));
    ok(
      [...rows.values()].some(r => /^Заделка штробы \(газобетон\)/.test(r.name) && Math.abs(r.q - 1.02) < 0.02),
      'filling of the chase'
    );
    const niche = [...rows.values()].find(r => /^Ниша в стене под монтажную планку/.test(r.name));
    ok(niche && niche.q === 1 && niche.u === 'шт', 'one niche for the bar (two pipes of one outlet): ' + names(rows));
    ok(
      !XT.pipe.panel || pwRows(pp[0]).length === 1,
      'the panel row «Прокладка у стены» (no cross-piece row in a solid wall)'
    );
    // the path: the points of the riser are moved into the wall by the axis depth + the stand-off
    const pe = pp[0],
      E = pe.pts[2];
    const PP = pwPath(pe, {
      pts: [
        [E.x, E.y - 300, 40],
        [E.x, E.y, 40],
        [E.x, E.y, 550]
      ],
      bends: []
    });
    ok(
      Math.abs(PP.pts[2][1] - (E.y + WV_ELB)) < 0.5 && Math.abs(PP.pts[1][1] - (E.y + WV_ELB)) < 0.5, // W10: the riser axis = the axis of the sunk elbow
      'riser in the wall: ' + PP.pts.map(p => p[1])
    );
    ok(Math.abs(PP.pts[0][1] - (E.y - 300)) < 0.5, 'the far point stays');
    ok(!pwRuns(pe)[0].host.w.bearing, 'a partition-like wall');
    ok(!validate().some(i => /Штроба/.test(i.msg)), 'no chase issue in aerated concrete 200');
    // --- 2. «open»: no chase, the path stays on the surface
    pe.wl = 'open';
    documentState.docVer++;
    ok(!pwRuns(pe)[0].inWall, 'open: not in the wall');
    const P2 = pwPath(pe, {
      pts: [
        [E.x, E.y, 40],
        [E.x, E.y, 550]
      ],
      bends: []
    });
    ok(P2.pts[1][1] === E.y, 'open: the path is not moved');
    ok(!/Штробление/.test(names(specOf([pe]))), 'open: no chase in the specification');
    pe.wl = '';
    documentState.docVer++;
    ok(pwRuns(pe)[0].inWall, 'the empty value is the default «in the wall»');
    // --- 3. the 3D build has the sleeve and the chase
    const g3 = XT.pipe.build3(pe);
    ok(g3 && g3.children.length > 0, 'the build of the pipe in the wall');
    // --- 4. a framed wall: the cavity, the cross-piece between the studs, the cuts in the board
    const wo2 = fix('wout', 1000, 3950, gk, { use: 'basin', mode: 'bar', sys: 'hg', pitch: 150, h: 550 });
    const p2 = pipesTo(wo2);
    documentState.docVer++;
    const R2 = pwRuns(p2[0]);
    ok(
      R2.length === 1 && R2[0].frame && R2[0].mat === 'ГКЛ' && R2[0].inWall,
      'framed wall: ' + JSON.stringify(R2.map(r => [r.frame, r.mat]))
    );
    ok(R2[0].ax > 12.5 && R2[0].ax < 60, 'the pipe axis behind the board: ' + R2[0].ax);
    const bar = pwBar(R2[0]);
    ok(
      bar && bar.len >= 300 && bar.len <= 700 && bar.a < 1425 && bar.b > 1575,
      'the cross-piece between two studs around the outlet: ' + JSON.stringify(bar)
    );
    rows = specOf(p2);
    ok(
      [...rows.values()].some(r => r.name === 'Вырез в ГКЛ под водорозетку' && r.q === 2),
      'two cuts in the board: ' + names(rows)
    );
    const pn = [...rows.values()].find(r => /^Профиль ПН 28\/27 \(закладная/.test(r.name));
    ok(pn && Math.abs(pn.q - bar.len / 1000) < 0.01 && pn.u === 'м', 'cross-piece profile in m: ' + names(rows));
    ok(!/Штробление/.test(names(rows)), 'no chase in a framed wall');
    ok(pwRows(p2[0]).length === 2, 'the panel: the row of the cross-piece in a framed wall');
    p2[0].wlb = 'wood';
    rows = specOf(p2);
    ok(/Брус 50×50 \(закладная/.test(names(rows)), 'timber cross-piece: ' + names(rows));
    ok(XT.pipe.build3(p2[0]).children.length > 0, 'the build with the cross-piece');
    // --- 5. the checks: an RC wall — warning; a chase deeper than half of a thin wall — error
    const rc = wall([-500, 8000], [4500, 8000], 'wt_rc', 200);
    const wo3 = fix('wout', 1000, 7900, rc, { use: 'basin', mode: 'bar', sys: 'hg', pitch: 150, h: 550 });
    const p3 = pipesTo(wo3);
    documentState.docVer++;
    const iss = validate().filter(i => /Штроба/.test(i.msg));
    ok(
      iss.some(i => i.lvl === 'warn' && /монолитной/.test(i.msg)),
      'a chase in an RC wall: ' + iss.map(i => i.lvl + i.msg)
    );
    const thin = wall([-500, 12000], [4500, 12000], 'wt_gb100', 60);
    const wo4 = fix('wout', 1000, 11970, thin, { use: 'basin', mode: 'bar', sys: 'hg', pitch: 150, h: 550 });
    const p4 = pipesTo(wo4);
    documentState.docVer++;
    ok(pwRuns(p4[0]).length === 1, 'the thin wall is found');
    ok(
      validate().some(i => i.lvl === 'bad' && /глубже половины/.test(i.msg)),
      'a chase deeper than half of a 60 mm partition: an error'
    );
    ok(pwIssues(p3[0]).length === 1 && pwIssues(p4[0])[0].lvl === 'bad', 'issues of the runs');
    // a pipe on the floor without a wall port has no runs and no row
    const free = addEnt({
      type: 'pipe',
      sys: 'hvs',
      d: 16,
      mat: 'PE-Xc (PEX) сшитый полиэтилен',
      pts: [P(0, 2000), P(1000, 2000)],
      z: 300,
      layer: 'Водоснабжение',
      ins: 0
    });
    ok(pwRuns(free).length === 0 && pwRows(free).length === 0, 'a free pipe: no runs');
    // --- 6. the washing machine: hoses
    S.ents.length = 0;
    documentState.docVer++;
    const gb2 = wall([-500, 0], [6000, 0], 'wt_gb', 200);
    wall([2350, -100], [2350, -2500], 'wt_gb100', 100);
    const wm = fix('washer', 3000, -100, gb2, { water: 'ch' });
    documentState.docVer++;
    const sp = FIXK.washer.spec(wm).map(r => r[1]);
    ok(
      sp.some(n => n === 'Шланг заливной ¾″, 1,5 м (резиновый, с гайками)'),
      'inlet hose row: ' + sp.join(' | ')
    );
    ok(
      sp.some(n => n === 'Шланг заливной ¾″ ГВС, 1,5 м (второй шланг, резиновый, термостойкий)'),
      'hot inlet hose row: ' + sp.join(' | ')
    );
    ok(
      sp.some(n => n === 'Шланг сливной (гофра), 1,5 м, с U-крюком'),
      'drain hose row: ' + sp.join(' | ')
    );
    const dr = fix('washer', 5000, -100, gb2, { type: 'dryer' });
    ok(
      FIXK.washer.spec(dr).some(r => /^Шланг слива конденсата \(гофра\), 1,5 м/.test(r[1])),
      'condensate hose of a dryer'
    );
    // the geometry: the sweeps of the hoses (a recording builder)
    const rec = [],
      tags = [];
    const mb = {
      tag: t => tags.push(t),
      tube: () => {},
      box: () => {},
      sweep: (pts, r, col) => rec.push({ pts, r, col }),
      smooth: () => {},
      lod: () => {},
      cyl: () => {},
      meshes: () => []
    };
    const c = wm.cfg;
    wmBuildConn(mb, wm);
    const rub = rec.filter(s => s.r === 6 && s.col === '#2a2c2f'),
      gofraSw = rec.filter(s => s.r > 9 && s.r < 12);
    ok(rub.length === 2, 'two rubber inlet hoses (cold + hot): ' + rub.length);
    ok(
      tags.some(t => /Шланг заливной ¾″ \(резиновый\)/.test(t)) &&
        tags.some(t => /Шланг сливной \(гофра\)/.test(t)),
      'tags: ' + tags.join(' | ')
    );
    // since 2026-12-05 the siphon is the model Alca APS6 (docs/KONTUR.md «Сифоны из моделей производителей», tests 790, 812): no U-hook, the hose is pushed on the barb of its elbow
    ok(!tags.some(t => /U-крюк/.test(t)), 'no U-hook over the siphon of the model: ' + tags.join(' | '));
    ok(gofraSw.length >= 1, 'the drain corrugation Ø22');
    const barb = wmSiphonEnd(wmSpots(wm).find(q => q.role === 'k'), wvFace(wm, 550));
    ok(
      barb && gofraSw.some(s => Math.hypot(...s.pts[s.pts.length - 1].map((v, i) => v - barb[i])) < 1),
      'the drain hose ends on the barb of the siphon: ' + barb
    );
    const inBody = pt => Math.abs(pt[0]) < c.w / 2 - 1 && pt[2] < c.h && pt[1] > 20 - 0.5 - 6 && pt[1] < 20 + c.d;
    for (const s of rub) {
      ok(s.pts.length > 10, 'the hose is a smooth curve: ' + s.pts.length + ' points');
      ok(!s.pts.some(inBody), 'the rubber hose does not go through the body');
      const zs = s.pts.map(p => p[2]);
      const chord = Math.hypot(s.pts[s.pts.length - 1][0] - s.pts[0][0], s.pts[s.pts.length - 1][2] - s.pts[0][2]);
      let len = 0;
      for (let i = 1; i < s.pts.length; i++)
        len += Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1], s.pts[i][2] - s.pts[i - 1][2]);
      ok(
        len > chord * 1.02 && len <= (c.hose || 1500),
        'the hose droops (longer than the chord) and fits its length: ' + Math.round(len) + ' / ' + Math.round(chord)
      );
      ok(Math.min(...zs) < Math.min(zs[0], zs[zs.length - 1]) - 5, 'the hose sags below its ends');
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
