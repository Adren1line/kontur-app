// Flow path of pipes on the demo villa: cold / hot water goes from the manifold to the fixtures, sewage from the fixtures to the riser,
// heating supply from the manifold to the radiators and the return back (the direction comes from the topology, not from the point order).
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('villa');
    changed();
    const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    // a manifold is one node of a metre length: its ports lie within a metre of the node point
    const near = (x, p) => d2(x.p, p) < (/Коллектор/.test(x.name) ? 1200 : 60);
    // a flow is consistent: every run starts at a source or where another run ends, no run starts where a run of the other direction starts
    const consistent = (P, what) => {
      const ends = P.runs.map(r => r.pts[r.pts.length - 1]);
      const starts = P.runs.map(r => r.pts[0]);
      for (const r of P.runs) {
        ok(r.known, what + ': run of pipe ' + r.id + ' has a direction');
        const s = r.pts[0];
        const fromSrc = P.sources.some(x => near(x, s));
        const fromRun = ends.some(e => e !== r.pts[r.pts.length - 1] && d2(e, s) < 60) || (P.hubs || []).some(h => d2(h.p, s) < 1200);
        ok(fromSrc || fromRun, what + ': run of pipe ' + r.id + ' starts at a source or at the end of another run');
      }
      for (const sk of P.sinks) ok(ends.some(e => near(sk, e)), what + ': sink ' + sk.name + ' is the end of a run');
      for (const sc of P.sources) ok(starts.some(s => near(sc, s)), what + ': source ' + sc.name + ' is the start of a run');
    };
    // cold water from the manifold
    const hv = S.ents.find(e => e.type === 'pipe' && e.sys === 'hvs');
    const Ph = flowPathOf(hv);
    ok(Ph && Ph.kind === 'water' && !Ph.noSource, 'cold water path found');
    ok(Ph.sources.length === 1 && /Коллектор/.test(Ph.sources[0].name), 'the source of cold water is the manifold: ' + Ph.sources.map(s => s.name));
    ok(Ph.sinks.length >= 6, 'cold water reaches the fixtures: ' + Ph.sinks.length);
    ok(Ph.ids.length === S.ents.filter(e => e.type === 'pipe' && e.sys === 'hvs').length, 'the whole cold network is one path');
    consistent(Ph, 'hvs');
    // the pipe points go from the manifold, but even a reversed pipe is oriented by the topology
    const rv = JSON.parse(JSON.stringify(hv));
    hv.pts.reverse();
    changed();
    const Pr = flowPathOf(hv);
    const run = Pr.runs.find(r => r.id === hv.id);
    ok(d2(run.pts[0], Ph.sources[0].p) < 400, 'a reversed pipe still flows from the manifold');
    hv.pts = rv.pts;
    changed();
    // hot water: the manifold and the boiler are sources
    const gv = S.ents.find(e => e.type === 'pipe' && e.sys === 'gvs');
    const Pg = flowPathOf(gv);
    ok(Pg.sinks.length >= 4 && Pg.sources.length >= 1, 'hot water path: ' + Pg.sinks.length + ' sinks');
    consistent(Pg, 'gvs');
    // sewage: to the riser
    const sw = S.ents.find(e => e.type === 'pipe' && e.sys === 'k');
    const Ps = flowPathOf(sw);
    ok(Ps.kind === 'sewer' && Ps.sinks.length === 1 && /Стояк/.test(Ps.sinks[0].name), 'sewage ends at the riser: ' + Ps.sinks.map(s => s.name));
    ok(Ps.sources.length >= 6, 'sewage comes from the fixtures: ' + Ps.sources.length);
    ok(Ps.ids.length === S.ents.filter(e => e.type === 'pipe' && e.sys === 'k').length, 'the whole sewer is one path');
    consistent(Ps, 'sewer');
    // any pipe of the net gives the same path (a cached object per document version)
    ok(flowPathOf(S.ents.find(e => e.type === 'pipe' && e.sys === 'k' && e.id !== sw.id)).ids.length === Ps.ids.length, 'same net from another pipe');
    // heating: supply manifold → radiators, return radiators → manifold
    const mf = S.ents.find(e => e.type === 'fix' && e.kind === 'manifold' && portsOf(e).some(q => q.s === 'otr'));
    const mps = portsOf(mf);
    const rads = S.ents.filter(e => e.type === 'rad').slice(0, 2);
    const rp = r => allInstPorts().filter(q => q.inst === r);
    const mk = (sys, a, b) =>
      addEnt({
        type: 'pipe',
        sys,
        mat: PMAT.heat[0],
        d: 16,
        pts: [
          { x: a.p.x, y: a.p.y, z: a.z },
          { x: b.p.x, y: b.p.y, z: b.z }
        ],
        z: a.z,
        slope: 0,
        layer: 'Отопление'
      });
    const sup = [],
      ret = [];
    rads.forEach((r, i) => {
      const t1 = rp(r).find(q => q.s === 'ot'),
        t2 = rp(r).find(q => q.s === 'otr');
      ok(t1 && t2, 'the radiator has T1 and T2');
      const o1 = mps.filter(q => q.s === 'ot' && !/ввод/.test(q.n))[i],
        o2 = mps.filter(q => q.s === 'otr' && !/ввод/.test(q.n))[i];
      sup.push(mk('ot', o1, t1));
      ret.push(mk('otr', t2, o2));
    });
    changed();
    const Pt = flowPathOf(sup[0]);
    ok(Pt.kind === 'heat' && Pt.ids.length === 2 && Pt.sinks.length === 2, 'heating supply: two pipes, two radiators: ' + Pt.ids.length + '/' + Pt.sinks.length);
    ok(/Коллектор/.test(Pt.sources[0].name), 'heating supply starts at the manifold');
    ok(d2(Pt.runs.find(r => r.id === sup[0].id).pts[0], [mps.find(q => q.s === 'ot' && !/ввод/.test(q.n)).p.x, mps.find(q => q.s === 'ot' && !/ввод/.test(q.n)).p.y]) < 60, 'supply pipe runs away from the manifold');
    consistent(Pt, 'ot');
    const Pb = flowPathOf(ret[0]);
    ok(Pb.ids.length === 2 && Pb.sinks.length === 1 && /Коллектор/.test(Pb.sinks[0].name), 'heating return goes to the manifold: ' + Pb.sinks.map(s => s.name));
    ok(Pb.sources.length === 2, 'return starts at the two radiators');
    const rr = Pb.runs.find(r => r.id === ret[0].id);
    ok(near(Pb.sinks[0], rr.pts[rr.pts.length - 1]), 'return pipe ends at the manifold');
    consistent(Pb, 'otr');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 80);
