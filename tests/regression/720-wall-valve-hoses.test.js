// W10. The connection of a washing machine: the angle valve stands on the finished face of the wall (the rosette against it, the elbow sunk behind: wvFace / WV_ELB) for the wall outlet
// (bar / bare) and for the own taps of the machine — one truth about the depth; the port of the outlet is on the finished face; the hoses end at the outlets of the valves (the valve of the outlet
// beside the machine is found by woutValveFor, the machine draws no tap of its own then); the hose solver (hsSolve): a smooth curve of the minimal bending radius (inlet ≈ 50 mm, corrugated drain ≈ 40 mm),
// the droop by the length of the hose, never through the body of the machine, the wall or the floor, and never through another hose (the clearance between the axes ≥ the sum of the radii + 5 mm).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const gb = addEnt({ type: 'wall', a: P(-500, 0), b: P(6500, 0), th: 200, h: 2700, z: 0, wt: 'wt_gb', layer: 'Стены' });
    const fix = (kind, x, y, cfg) =>
      addEnt({
        type: 'fix',
        kind,
        p: P(x, y),
        rot: 0,
        host: gb.id,
        z: 0,
        cfg: { ...FIXK[kind].cfg(), ...cfg },
        layer: 'Сантехника'
      });
    // --- 1. one depth: the port of an outlet is on the finished face, the valve outlet is 27.4 mm out of the wall (40 from the end of its tail, 12.6 mm of which is in the thread) and 27 mm lower than the rosette
    ok(WV_ELB === 27 && Math.abs(WV_OUT[1] - 27.4) < 1e-9 && WV_OUT[2] === -27, 'constants of the valve');
    const wo = fix('wout', 1000, -100, { use: 'washer', mode: 'bar', sys: 'hg', pitch: 150, h: 1000, valve: true, sewDz: 450 });
    ok(wvFace(wo, 1000) === 0, 'no finish: the finished face is the face of the wall: ' + wvFace(wo, 1000));
    const g = woutGeo(wo);
    ok(g.outs.length === 2 && g.outs.every(o => o.y === g.fin), 'the ports of a bar outlet are on the finished face');
    const wp = portsOf(wo).filter(q => q.s === 'hvs' || q.s === 'gvs');
    ok(wp.length === 2 && wp.every(q => Math.abs(dist(q.p, LP(wo, 0, 0)) - Math.abs(q.p.x - 1000)) < 1e3), 'ports of the outlet');
    // the outlet in a module keeps its depth (the module has its own outlets)
    const wm0 = fix('wout', 3000, -100, { use: 'basin', mode: 'mod', sys: 'hg', h: 550, off: 150 });
    ok(woutGeo(wm0).fin === 0 && woutGeo(wm0).outs[0].y === 150 + 20, 'module outlets are not changed');
    // a tile on the wall (12 mm): the whole connection moves out by the finish
    const tiled = (() => {
      gb.fa = gb.fb = { k: 'tile' };
      documentState.docVer++;
      const f = wvFace(wo, 1000),
        y = woutGeo(wo).outs[0].y;
      delete gb.fa;
      delete gb.fb;
      documentState.docVer++;
      return [f, y];
    })();
    ok(tiled[0] === 12 && tiled[1] === 12, 'the port follows the finish: ' + tiled);
    // --- 2. the valve of the outlet and the hoses of the machine
    const wmOf = (x, cfg) => fix('washer', x, -100, { water: 'ch', ...cfg });
    const check = (m, label, withTap) => {
      const spots = wmSpots(m),
        c = m.cfg;
      ok(spots.length >= 3, label + ': the points of the machine');
      const tapOut = new Map();
      for (const q of spots) {
        if (q.s !== 'hvs' && q.s !== 'gvs') continue;
        const fv = woutValveFor(m, q);
        ok(withTap ? !!fv : !fv, label + ': the valve of the outlet is found only with an outlet: ' + q.s);
        tapOut.set(q, fv || wvOut([q.x, wvFace(m, q.z), q.z]));
      }
      const { hoses, wall, body } = wmHoses(m, spots, tapOut);
      const res = hsSolve(hoses, { wall, floor: 0, box: body });
      ok(res.length === spots.length, label + ': a hose per point');
      res.forEach((r, i) => {
        const h = hoses[i],
          p = r.pts;
        ok(
          Math.hypot(p[0][0] - h.A[0], p[0][1] - h.A[1], p[0][2] - h.A[2]) < 1e-6 &&
            Math.hypot(...p[p.length - 1].map((v, k) => v - h.B[k])) < 1e-6,
          label + ': the ends of the hose ' + i
        );
        ok(r.minR >= h.R * 0.7, `${label}: the bending radius of the hose ${i}: ${r.minR.toFixed(1)} < ${h.R}`);
        ok(hsPenetration(p, r.r, body) <= 3, `${label}: the hose ${i} goes through the body: ${hsPenetration(p, r.r, body)}`);
        ok(Math.min(...p.map(q => q[1])) >= r.r - 1.5 + wall - 1, `${label}: the hose ${i} goes through the wall`);
        ok(Math.min(...p.map(q => q[2])) >= r.r - 0.5, `${label}: the hose ${i} goes through the floor`);
        let L = 0;
        for (let k = 1; k < p.length; k++) L += Math.hypot(...p[k].map((v, j) => v - p[k - 1][j]));
        ok(L <= h.len * 1.05, `${label}: the hose ${i} is longer than ${h.len}: ${L.toFixed(0)}`);
      });
      for (let i = 0; i < res.length; i++)
        for (let j = i + 1; j < res.length; j++)
          ok(
            hsClearance(res[i].pts, res[j].pts, res[i].r, res[j].r) >= 5 - 0.5,
            `${label}: the hoses ${i} and ${j} touch: ${hsClearance(res[i].pts, res[j].pts, res[i].r, res[j].r).toFixed(1)}`
          );
      return { res, hoses, c };
    };
    for (const sup of ['left', 'right', 'over'])
      for (const type of ['front', 'column']) {
        const m = wmOf(3000, { sup, type, w: 600, d: type === 'column' ? 660 : 600, h: type === 'column' ? 1720 : 850 });
        check(m, `${sup}/${type} (own taps)`, false);
        S.ents.splice(S.ents.indexOf(m), 1);
      }
    // an outlet beside the machine: the hoses go to its valves, the machine has no taps of its own
    const m1 = wmOf(3000, { sup: 'right' });
    const sp = wmSpots(m1);
    const wo2 = fix('wout', 3000 + sp[0].x - 40 * 0 - 0, -100, { use: 'washer', mode: 'bar', sys: 'hg', pitch: 80, h: 1000, valve: true });
    documentState.docVer++;
    ok(!!woutValveFor(m1, sp[0]), 'the valve of the outlet beside the machine is found');
    const r1 = check(m1, 'right (outlet)', true);
    const o0 = woutValveFor(m1, sp[0]);
    ok(Math.abs(r1.hoses[0].B[0] - o0[0]) < 1e-6 && Math.abs(r1.hoses[0].B[1] - o0[1]) < 1e-6, 'the hose ends at the valve of the outlet');
    // a longer hose hangs lower
    const lo = (len, sup) => {
      const m = wmOf(5200, { sup, hose: len });
      const r = check(m, 'hose ' + len, false);
      const z = Math.min(...r.res[0].pts.map(q => q[2]));
      S.ents.splice(S.ents.indexOf(m), 1);
      return z;
    };
    ok(lo(2500, 'right') <= lo(1500, 'right') && lo(1500, 'right') <= lo(900, 'right'), 'the droop follows the length of the hose');
    // the solver alone: two hoses that start crossed are put apart; a box in the way is bypassed
    const body = { x0: -300, x1: 300, y0: 20, y1: 620, z0: 0, z1: 850 };
    const mk = (A, B, k) => ({ A, B, kind: 'in', dx: -1, xe: -318 - 14 * k, yA: 10, r: 6, R: 50, len: 1500 });
    const rr = hsSolve([mk([-140, 10, 700], [-370, 40, 957], 0), mk([-220, 10, 700], [-450, 40, 957], 1)], { wall: 0, floor: 0, box: body });
    ok(hsClearance(rr[0].pts, rr[1].pts, 6, 6) >= 4.5, 'crossed hoses are put apart');
    ok(Math.abs(hsMinRadius(Array.from({ length: 40 }, (_, i) => [50 * Math.cos(i / 20), 50 * Math.sin(i / 20), 0])) - 50) < 2, 'the radius of a circle');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
