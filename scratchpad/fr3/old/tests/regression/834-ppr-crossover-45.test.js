// A welded (PPR) pipe is not bent, so it crosses other pipes with four 45° elbows (owner 2026-12-05): up at 45°, straight over, down at 45°.
// The crossover of crossings.js for a PPR pipe is e45: four corners in the 3D path (exactly 45° slopes), the rise is enough for two elbows on the slope,
// the top clears the crossed pipes, the elbow models stand at the corners and the pipe is cut at their stops; the specification counts four «Угольник 45°»
// per crossover (no «скоба обводная»); a bundle of pipes gets one crossover; a PEX pipe keeps the bend, a short segment gets no crossover.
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
    const inject = () => {
      for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    };
    const PPR = 'PPR PN20 армированный';
    const pipe = (d, pts, extra) =>
      addEnt({
        type: 'pipe',
        sys: 'hvs',
        d,
        mat: PPR,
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
    const names = e => pipeFittings(e).map(f => f.name);
    const len = ps => ps.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - ps[i][0], p[1] - ps[i][1], p[2] - ps[i][2]), 0);
    const pts3 = (e, z) => e.pts.map(p => [p.x, p.y, z == null ? 1000 : z]);
    const near = (a, b, t) => Math.abs(a - b) <= (t || 0.5);
    S.ents.length = 0;
    redo();

    const cross = e => pipeCross().filter(c => c.by === e.id);
    const path3 = e => pipePath3(e, pipeModules(e), pipeZ(e)).pts;
    // --- 1. one PPR pipe Ø20 over another on the same level
    const lo = pipe(25, [[0, 0], [3000, 0]]);
    const hi = pipe(20, [[1500, -1000], [1500, 1000]]);
    redo();
    let c = cross(hi);
    ok(c.length === 1 && c[0].e45 && !cross(lo).length, 'the smaller pipe crosses with the 45° elbows: ' + JSON.stringify(pipeCross()));
    c = c[0];
    const legs = pprElbow45Legs(20);
    ok(legs && legs.a > 3 && legs.b > 3 && legs.ea > legs.a + 8 && legs.eb > legs.b + 8, 'legs of the elbow: ' + JSON.stringify(legs));
    ok(c.dz > 0 && c.dz >= 12.5 + 10 + 6 && c.dz * Math.SQRT2 >= legs.ea + legs.eb + 3 && c.top >= legs.ea + legs.eb + 3, 'the rise clears the pipe and holds two elbows: ' + c.dz);
    ok(near(c.Lh, c.top + 2 * c.dz, 0.01), '45° slopes: length = top + 2·rise');
    let pp = path3(hi);
    ok(pp.length === 6, 'four corners are added to the path: ' + pp.length);
    const z0 = pp[0][2];
    ok(near(pp[1][2], z0) && near(pp[4][2], z0) && near(pp[2][2], z0 + c.dz) && near(pp[3][2], z0 + c.dz), 'base — top — top — base');
    ok(near(pp[2][1] - pp[1][1], c.dz, 0.01) && near(pp[4][1] - pp[3][1], c.dz, 0.01), 'the slopes are 45°');
    ok(near((pp[2][1] + pp[3][1]) / 2, 0, 0.01) && near(pp[3][1] - pp[2][1], c.top, 0.01), 'the top is centred over the crossed pipe');
    // the slope stays clear of the crossed pipe (axis distance ≥ sum of radii)
    for (let k = 0; k <= 20; k++) {
      const q = [pp[1][1] + ((pp[2][1] - pp[1][1]) * k) / 20, pp[1][2] + ((pp[2][2] - pp[1][2]) * k) / 20];
      ok(Math.hypot(q[0], q[1] - z0) >= 12.5 + 10 - 0.01, 'the slope clears the pipe at ' + k);
    }
    // the models and the cuts
    inject();
    redo();
    const plan = fitPlan(hi, path3(hi), pipeModules(hi));
    ok(plan.paths.length === 5, 'the pipe is cut into five pieces by four elbows: ' + plan.paths.length);
    const total = len(path3(hi)),
      kept = plan.paths.reduce((s, p) => s + len(p), 0);
    ok(near(total - kept, 4 * (legs.a + legs.b), 0.5), 'the cuts are the legs of four elbows: ' + (total - kept));
    ok(len(plan.paths[1]) > 1 && len(plan.paths[2]) > 1, 'pipe pieces between the elbows');
    // the specification: four 45° elbows, no crossover clamp
    let nm = names(hi);
    ok(nm.filter(n => n === 'Угольник 45° Ø20').length === 4 && !nm.some(n => /Обвод|скоба/.test(n)), 'four elbows in the rows: ' + nm.join(' | '));
    // the remark names the elbows
    const iss = [];
    pipeCrossIssues((e, lvl, t) => iss.push(t));
    ok(iss.length === 1 && /четырьмя угольниками 45°/.test(iss[0]), 'the remark: ' + iss.join(' | '));

    // --- 2. a bundle of three pipes: one crossover over all of them
    S.ents.length = 0;
    for (const y of [0, 60, 120]) pipe(20, [[0, y], [3000, y]]);
    const hb = pipe(20, [[1500, -1000], [1500, 1200]]);
    redo();
    c = cross(hb);
    ok(c.length === 1 && c[0].n === 3 && c[0].e45 && c[0].top >= 120, 'one crossover over the bundle: ' + JSON.stringify(c));
    ok(names(hb).filter(n => n === 'Угольник 45° Ø20').length === 4, 'four elbows for the bundle');
    ok(fitPlan(hb, path3(hb), pipeModules(hb)).paths.length === 5, 'the bundle crossover is cut by four elbows');

    // --- 3. a PEX pipe keeps the bend; a PPR segment without room gets no hump
    S.ents.length = 0;
    pipe(25, [[0, 0], [3000, 0]]);
    const px = pipe(16, [[1500, -1000], [1500, 1000]], { mat: 'PE-Xc (PEX) сшитый полиэтилен' });
    redo();
    c = cross(px);
    ok(c.length === 1 && !c[0].e45 && c[0].flex, 'PEX: a bend, no elbows: ' + JSON.stringify(c));
    S.ents.length = 0;
    pipe(25, [[0, 0], [3000, 0]]);
    const sh = pipe(20, [[1500, -60], [1500, 60]]);
    redo();
    ok(path3(sh).length === 2, 'a short segment: the path is not changed');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
