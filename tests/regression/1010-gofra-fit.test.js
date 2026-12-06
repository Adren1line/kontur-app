// Corrugated stainless pipe (task fg1), the model of the data: sizes of the catalogue, the bend radius, the threaded fittings of the collector set (mffit) and the union nuts.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    const MAT = 'Нержавеющая гофра';
    const pipe = (d, pts, extra) =>
      addEnt({
        type: 'pipe',
        sys: 'hvs',
        d,
        mat: MAT,
        pts: pts.map(p => {
          const q = P(p[0], p[1]);
          if (p[2] != null) q.z = p[2];
          return q;
        }),
        z: 1000,
        layer: 'Водоснабжение',
        ins: 0,
        ...(extra || {})
      });
    const redo = () => {
      changed();
      documentState.docVer++;
    };
    const jobsOf = e => (fitSites().get(e.id) ? fitSites().get(e.id).own : []);
    S.ents.length = 0;
    redo();
    const near = (a, b, t) => Math.abs(a - b) <= (t || 0.5);
    const names = e => pipeFittings(e).map(f => f.name);

    // --- 1. the data of the catalogue (Stahlmann DN 15A / 20A / 25A / 32A)
    ok(GOF[16].od === 18.1 && GOF[20].od === 25.6 && GOF[25].od === 32 && GOF[32].od === 37.6, 'outer diameters of the catalogue');
    ok(GOF[16].id === 14.1 && GOF[20].id === 21 && GOF[25].id === 27 && GOF[32].id === 32, 'inner diameters of the catalogue');
    ok([16, 20, 25, 32].map(d => gofRmin(gofSpec(d), 'tool')).join() === '30,40,50,80', 'annealed bend radius 30/40/50/80');
    ok([16, 20, 25, 32].map(d => gofRmin(gofSpec(d), 'hand')).join() === '40,50,60,90', 'not annealed bend radius 40/50/60/90');
    ok(near(gofPitch(gofSpec(20)), 100 / 19, 1e-9) && gofDepth(gofSpec(20)) > 1, 'pitch and depth come from the row');
    ok(gofSpec(40).fit === false && gofSpec(40).od > gofSpec(32).od, 'Ø40 has no row: scaled, no fittings');
    ok(PMAT.water.includes(MAT) && !PMAT.heat.includes(MAT) && PLIB[MAT].t === 'flex' && PLIB[MAT].auto, 'the material is a flexible water pipe, new pipes turn «auto»');
    ok(BEND_K[MAT] && BEND_K[MAT].tool === 2.5, 'BEND_K has the material');

    // --- 2. the bend radius of the pipe: from the table, the way of bending
    const g20 = pipe(20, [[0, 0], [1000, 0], [1000, 1000]], { turns: 'auto' });
    ok(bendRmin(g20) === 50, 'Rmin DN20 by default (not annealed, owner 2026-12-06) = 50: ' + bendRmin(g20));
    g20.bendTool = 'tool';
    ok(bendRmin(g20) === 40, 'Rmin DN20 annealed = 40');
    g20.bendTool = 'hand';
    ok(bendRmin(g20) === 50, 'Rmin DN20 not annealed = 50');
    delete g20.bendTool;
    redo();
    const pl = bendPlan(g20);
    ok(pl && pl.get(1) && !pl.get(1).elbow && pl.get(1).R >= 40 && pl.get(1).R > 400, 'a turn in the open is an arc of a large radius, not an elbow: R=' + (pl && pl.get(1) && pl.get(1).R));
    ok(jobsOf(g20).length === 0, 'no fitting at an arc turn');

    // --- 3. a tight place: a short segment between two turns, the arcs of the minimal radius do not fit (DN32: Rmin 80, 2·80 > 150): two elbows of the collector set
    // (threads 1¼″: the 1″ elbow scaled ×1,26), a nut at each of the four ports
    S.ents.length = 0;
    const tight = pipe(32, [[0, 0], [1000, 0], [1000, 150], [2000, 150]], { turns: 'auto' });
    redo();
    const tj = jobsOf(tight);
    ok(tj.length === 2 && tj.every(j => j.kind === 'elbow' && j.m.id === 'mffit-elbow-1'), 'two mffit elbows: ' + tj.map(j => j.kind + j.m.id));
    ok(tj.every(j => near(j.k, 1.2575, 0.01)), 'scaled to the thread 1¼″: ' + tj.map(j => j.k));
    ok(tj[0].m.meta.mat === 'gof' && tj[0].sleeves.length === 0, 'no TECE press sleeve');
    ok(Object.keys(tj[0].nuts).length === 2, 'a nut at each of the two ports');
    const nut = gofNut('1 1/4');
    ok(near(nut.G, 41.91, 1e-6) && nut.ln > 20 && nut.af > nut.G, 'the nut of 1¼″: hexagon over the thread');
    ok(tj[0].cuts.length === 1 && tj[0].cuts[0].a > 55 && tj[0].cuts[0].a < 85, 'the pipe is cut at the stop of the fitting: ' + tj[0].cuts[0].a);
    ok(!names(tight).some(x => /TECE|PPR/.test(x)), 'no TECE / PPR rows: ' + names(tight));
    ok(names(tight).filter(x => /Угольник 90° 1″/.test(x)).length === 2 && names(tight).filter(x => /Гайка накидная G1¼″/.test(x)).length === 4, 'rows: elbows by the name of the record, four nuts: ' + names(tight));
    ok(!names(tight).some(x => /Отвод/.test(x)), 'no generic bend rows');
    // DN25 with the same short segment: R 50, 2·50 = 100 < 150, arcs fit: no elbows
    S.ents.length = 0;
    const arc = pipe(25, [[0, 0], [1000, 0], [1000, 150], [2000, 150]], { turns: 'auto' });
    redo();
    ok(jobsOf(arc).length === 0 && bendPlan(arc).get(1).R >= 50 - 1e-6, 'DN25: arcs fit, no elbow');

    // --- 4. the mode «уголок» and an old project (no turns property): an elbow at every 90° turn; «изгиб» — none
    for (const [mode, n] of [['elbow', 1], [undefined, 1], ['bend', 0]]) {
      S.ents.length = 0;
      const t = pipe(20, [[0, 0], [1000, 0], [1000, 1000]], mode ? { turns: mode } : {});
      redo();
      ok(jobsOf(t).length === n, 'turns ' + mode + ': ' + n + ' elbow(s), got ' + jobsOf(t).length);
    }

    // --- 5. the choice of the fitting by the thread: the sizes
    const want = (kind, thr) => gofPick(kind, thr);
    let q = want('tee', ['1/2', '1/2', '1/2']);
    ok(q && q.rec.id === 'mffit-tee-12' && q.k === 1, 'tee ½″');
    q = want('tee', ['3/4', '3/4', '1/2']);
    ok(q && q.rec.id === 'mffit-tee-34-34-12', 'tee ¾″×¾″×½″: ' + (q && q.rec.id));
    q = want('tee', ['1', '1', '1']);
    ok(q && q.rec.id === 'mffit-tee-34' && near(q.k, 33.249 / 26.441, 1e-6), 'tee 1″: the ¾″ tee scaled ×' + (q && q.k));
    ok(!want('tee', ['1 1/4', '1 1/4', '1 1/4']), 'tee 1¼″: no model within the scale limits (listed as missing)');
    q = want('elbow', ['1 1/4', '1 1/4']);
    ok(q && q.rec.id === 'mffit-elbow-1' && q.k > 1.2 && q.k < 1.3, 'elbow 1¼″: the 1″ elbow scaled');
    q = want('reduce', ['1/2', '3/4']);
    ok(q && (q.rec.meta.as || q.rec.meta.kind) === 'reduce', 'reducer ½″→¾″: ' + (q && q.rec.id));
    q = want('coupling', ['1', '1']);
    ok(q && q.rec.id === 'mffit-coupling-1-72' && q.k === 1, 'coupling 1″');
    ok(!gofPick('pelbow', ['1/2', '1/2']), 'a kind that is not of the collector set: no model');

    // --- 6. a tee on the run (branch at a point of a segment) and at the end of three pipes
    S.ents.length = 0;
    const run = pipe(20, [[0, 0], [2000, 0]]);
    const br = pipe(20, [[1000, 0], [1000, -800]]);
    const run16 = pipe(16, [[3000, 0], [5000, 0]]);
    const br16 = pipe(16, [[4000, 0], [4000, -800]]);
    redo();
    const tr = jobsOf(run)[0];
    ok(tr && tr.kind === 'tee' && tr.m.id === 'mffit-tee-34' && tr.owner === run.id, 'tee ¾″ on the run: ' + (tr && tr.m.id));
    ok(tr.cuts.length === 1 && tr.cuts[0].a > 25 && tr.cuts[0].c > 25, 'the run is cut at the two stops');
    ok(tr.trims.length === 1 && tr.trims[0].id === br.id && tr.trims[0].t > 25, 'the branch is cut at the stop');
    const tr16 = jobsOf(run16)[0];
    ok(tr16 && tr16.m.id === 'mffit-tee-12', 'tee ½″ for DN15');
    ok(names(run).filter(x => /Тройник резьбовой ¾″/.test(x)).length === 1 && names(run).filter(x => /Гайка накидная G¾″/.test(x)).length === 3, 'one tee row and three nuts (counted by the owner): ' + names(run));
    ok(!names(br).some(x => /Тройник/.test(x)), 'the branch does not count the tee again');
    // a tee of three ends at one point
    S.ents.length = 0;
    const t1 = pipe(20, [[0, 0], [1000, 0]]),
      t2 = pipe(20, [[1000, 0], [2000, 0]]),
      t3 = pipe(20, [[1000, 0], [1000, 900]]);
    redo();
    const ts = [t1, t2, t3].flatMap(jobsOf);
    ok(ts.length === 1 && ts[0].kind === 'tee' && ts[0].trims.length === 3, 'a tee of three ends');
    // a coupling of two collinear ends, a reducer for different sizes
    S.ents.length = 0;
    const c1 = pipe(20, [[0, 0], [1000, 0]]),
      c2 = pipe(20, [[1000, 0], [2000, 0]]);
    const r1 = pipe(16, [[2000, 0], [3000, 0]]);
    redo();
    const cj = jobsOf(c1).concat(jobsOf(c2), jobsOf(r1));
    ok(cj.some(j => j.kind === 'joint' && j.m.id === 'mffit-coupling-34-90'), 'coupling ¾″ at the joint of two pipes: ' + cj.map(j => j.m.id));
    ok(cj.some(j => j.kind === 'joint' && (j.m.meta.as || j.m.meta.kind) === 'reduce'), 'reducer at the change of the size: ' + cj.map(j => j.m.id));

    // --- 7. the length in the specification: along the axis, with the arcs; the row of the pipe is as before
    S.ents.length = 0;
    const L = pipe(20, [[0, 0], [1000, 0], [1000, 1000]], { turns: 'auto' });
    redo();
    const sharp = 2000,
      save = pipeBendSave(L);
    ok(save > 0 && near(pipeBendLen(L), sharp - save, 1e-6), 'the length is shorter than the polyline by the saving of the arc: ' + save);
    const rows = {};
    for (const p of S.ents.filter(x => x.type === 'pipe')) p.type === 'pipe' && XT.pipe.spec(p, (sec, key, o, fn) => fn((rows[key] = rows[key] || { name: o.name, u: o.u, q: 0, ids: [] })));
    const pr = Object.values(rows).find(r => /^Труба Нержавеющая гофра Ø20/.test(r.name));
    ok(pr, 'the pipe row keeps its name: ' + Object.values(rows).map(r => r.name));

    // --- 8. the end at a fixture port: the union nut on the thread of the port (¾″ port, ¾″ nut — fine; ½″ nut at a ¾″ port — a remark)
    S.ents.length = 0;
    const sink = addEnt({ type: 'fix', kind: 'sink', p: P(0, 0), rot: 0, host: null, z: 0, cfg: FIXK.sink.cfg(), layer: 'Сантехника' });
    const qp = portsOf(sink).find(x => x.s === 'hvs');
    ok(qp, 'the sink has a water port');
    const dp = qp.dir && Math.abs(qp.dir[2]) < 0.5 ? [[qp.p.x, qp.p.y - 500, qp.z], [qp.p.x, qp.p.y, qp.z]] : [[qp.p.x, qp.p.y, qp.z - 400], [qp.p.x, qp.p.y, qp.z]];
    const pe = pipe(16, dp);
    redo();
    const nj = jobsOf(pe).filter(j => j.kind === 'nutp');
    ok(nj.length === 1 && nj[0].rows[0].name.includes('Гайка накидная G½″'), 'a nut at the port: ' + nj.map(j => j.rows[0].name));
    ok(names(pe).some(x => /Гайка накидная/.test(x)) && !names(pe).some(x => /Водорозетка|Угольник PPR/.test(x)), 'the generic port rows are replaced by the nut: ' + names(pe));
    if (nj[0].port !== nj[0].thr) ok(fitPortIssues(pe).length === 1, 'a thread that does not match is reported');

    // --- 9. other materials are not touched: PE-Xc keeps TECE fittings, PPR its own
    S.ents.length = 0;
    const px = addEnt({ type: 'pipe', sys: 'hvs', d: 20, mat: 'PE-Xc (PEX) сшитый полиэтилен', pts: [P(0, 0), P(600, 0), P(600, 600)], z: 1000, layer: 'Водоснабжение', ins: 0, turns: 'elbow' });
    redo();
    ok(jobsOf(px).every(j => j.m.meta.mat !== 'gof' && j.m.meta.fit), 'PE-Xc: TECE records');
    ok(!fitGof(px), 'fitGof is only for the corrugated stainless pipe');

    // --- 10. the riser of the stainless corrugated pipe is built with the crests (no error), the others as before
    const rs = addEnt({ type: 'fix', kind: 'riserW', p: P(0, 0), rot: 0, host: null, z: 0, cfg: { ...FIXK.riserW.cfg(), mat: 'stainless' }, layer: 'Сантехника' });
    ok(rs && FIXK.riserW, 'a riser of the stainless material is created');
    const g3 = XT.fix.build3(rs);
    ok(g3, 'the riser of the stainless corrugated pipe is built');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
