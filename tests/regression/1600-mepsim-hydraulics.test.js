// The hydraulics of the simulation of the sewer (blocks/mep/mepsim-core.js): the geometry of a partly filled round section against the table 2 of
// СП 40-102-2000, the velocity by the formulas 18–23 of СП 40-102-2000 against a calculation by hand and against the ready tables of the appendix В of
// СП 40-107-2003 (the pipes 40 × 1,8 and 50 × 1,8 mm), the filling by the flow, the largest flow of a pipe, the slope a flow needs.
//
// The calculation by hand (the knowledge base «Нормы MEP — канализация (для симуляции)», section 5), a pipe POLO-KAL NG DN110 (di = 103,2 mm, Poloplast),
// the slope i = 0,02, the filling h/d = 0,5, K_э = 0,00002 m, ν = 1,49·10⁻⁶ m²/s:
//   R = 0,25·d = 0,0258 m; 4R = 0,1032 m
//   a = 0,3124·K_э^0,0516 (K_э in mm: 0,02) = 0,3124·0,8172 = 0,2553
//   λ = 0,2·(K_э / 4R)^a = 0,2·(0,00002 / 0,1032)^0,2553 = 0,2·0,11276 = 0,02255
//   Re_кв = 500·4R / K_э = 2,58·10⁶ (lg = 6,4116)
//   V is found from V^b = i·2g·4R / λ = 0,02·19,62·0,1032 / 0,02255 = 1,7956 with b = 3 − lg Re_кв / lg Re_ф, Re_ф = V·4R / ν:
//     V = 1,4068 m/s → Re_ф = 97 440 (lg = 4,9887) → b = 3 − 6,4116 / 4,9887 = 1,7148 → V = 1,7956^(1 / 1,7148) = 1,4068 m/s (it holds)
//   q = V·K_w·d² = 1,4068·0,3927·0,1032² = 0,005884 m³/s = 5,88 l/s
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, e) => Math.abs(a - b) <= e;
    // --- 1. the geometry: the table 2 of СП 40-102-2000 (h/d → R_s / d, K_w)
    const T2 = [
      [0.1, 0.0635, 0.0409],
      [0.2, 0.1206, 0.1118],
      [0.3, 0.1709, 0.1982],
      [0.4, 0.2142, 0.2934],
      [0.5, 0.25, 0.3927],
      [0.6, 0.2776, 0.492],
      [0.7, 0.2962, 0.5872],
      [0.8, 0.3042, 0.6736],
      [0.9, 0.298, 0.7445],
      [1.0, 0.25, 0.7854]
    ];
    for (const [hd, rs, kw] of T2) {
      const g = simSeg(hd);
      ok(near(g.rs, rs, 0.00012) && near(g.kw, kw, 0.00012), `table 2, h/d ${hd}: R ${g.rs.toFixed(4)} (${rs}), K_w ${g.kw.toFixed(4)} (${kw})`);
    }
    // --- 2. the velocity by hand (see the header)
    const V = simVel(103.2, 0.02, 0.5);
    ok(near(V.a, 0.2553, 0.0001) && near(V.lam, 0.02255, 0.00001), `a ${V.a}, λ ${V.lam}`);
    ok(near(V.b, 1.7148, 0.0002) && near(V.v, 1.4068, 0.0005) && !V.low, `b ${V.b}, V ${V.v}`);
    // the same by an own loop of the test (the formulas written out once more)
    {
      const ke = 0.00002,
        r4 = 0.1032,
        nu = 1.49e-6;
      const a = 0.3124 * Math.pow(0.02, 0.0516),
        lam = 0.2 * Math.pow(ke / r4, a);
      let v = 1;
      for (let k = 0; k < 200; k++) {
        const b = Math.min(2, 3 - Math.log10((500 * r4) / ke) / Math.log10((v * r4) / nu));
        v = Math.pow((0.02 * 2 * 9.81 * r4) / lam, 1 / b);
      }
      ok(near(v, V.v, 1e-6), 'the loop of the test gives the same velocity: ' + v);
      ok(near(v * 0.3927 * 0.1032 * 0.1032 * 1000, 5.884, 0.002), 'q = 5,88 l/s at h/d 0,5');
    }
    // --- 3. the filling by the flow: the flow of the half-filled pipe gives h/d = 0,5 back
    const H = simHyd(5.884, 103.2, 0.02);
    ok(near(H.hd, 0.5, 0.001) && near(H.v, 1.4068, 0.002) && !H.over, 'h/d by q: ' + JSON.stringify(H));
    // a toilet alone (1,6 l/s, the table А.1) in DN110 at 0,02: the filling is about a quarter
    const W = simHyd(1.6, 103.2, 0.02);
    ok(near(W.hd, 0.2536, 0.002) && near(W.v, 0.959, 0.003), 'a toilet in DN110: ' + JSON.stringify(W));
    ok(near(W.v * simSeg(W.hd).kw * 0.1032 ** 2 * 1000, 1.6, 0.001), 'q = V·K_w·d² holds for the found filling');
    // --- 4. against the ready tables of the norm: СП 40-107-2003, the appendix В, h/D = 0,5 (V, m/s and q, l/s by the slope)
    const TAB = {
      46.4: { 0.01: [0.495, 0.418], 0.02: [0.782, 0.661], 0.03: [1.005, 0.849], 0.04: [1.193, 1.009], 0.05: [1.36, 1.15], 0.06: [1.51, 1.277], 0.07: [1.649, 1.394] },
      36.4: { 0.01: [0.396, 0.206], 0.02: [0.64, 0.333], 0.03: [0.832, 0.433], 0.04: [0.994, 0.517], 0.05: [1.137, 0.592], 0.06: [1.267, 0.659], 0.07: [1.386, 0.721] }
    };
    let worst = 0;
    for (const d in TAB)
      for (const i in TAB[d]) {
        const [vt, qt] = TAB[d][i];
        const v = simVel(+d, +i, 0.5).v;
        worst = Math.max(worst, Math.abs(v / vt - 1));
        ok(Math.abs(v / vt - 1) < 0.02, `the table of the norm, ${d} mm, i ${i}: V ${v.toFixed(3)} against ${vt}`);
        const h = simHyd(qt, +d, +i);
        ok(near(h.hd, 0.5, 0.012), `the table of the norm, ${d} mm, i ${i}: q ${qt} l/s gives h/d ${h.hd.toFixed(3)}`);
      }
    ok(worst > 0.005 && worst < 0.02, 'the formula repeats the tables within 2 %: ' + (worst * 100).toFixed(2) + ' %');
    // other fillings of the table 50 × 1,8 at i = 0,02: h/D 0,3 → 0,582 m/s; 0,8 → 0,911 m/s; 1,0 → 0,782 m/s
    ok(Math.abs(simVel(46.4, 0.02, 0.3).v / 0.582 - 1) < 0.04, 'h/D 0,3: ' + simVel(46.4, 0.02, 0.3).v);
    ok(Math.abs(simVel(46.4, 0.02, 0.8).v / 0.911 - 1) < 0.02, 'h/D 0,8: ' + simVel(46.4, 0.02, 0.8).v);
    ok(near(simVel(46.4, 0.02, 1).v, simVel(46.4, 0.02, 0.5).v, 1e-9), 'a full pipe runs as fast as a half-filled one (the same hydraulic radius)');
    // --- 5. the largest flow: a little over the flow of the full section, at h/d about 0,93; a larger flow — the pipe runs full
    const F = simHyd(0.1, 46, 0.02);
    ok(F.qmax > F.qfull && F.qmax / F.qfull < 1.12 && F.hmax > 0.9 && F.hmax < 0.96, 'q_max / q_full: ' + JSON.stringify(F));
    const O = simHyd(1.6, 46, 0.02);
    ok(O.over && near(O.qmax, 1.396, 0.003) && O.hd === 1, 'a toilet in DN50 at 0,02: over the largest flow 1,40 l/s: ' + JSON.stringify(O));
    // --- 6. the slope a flow needs, the cases without an answer
    const need = simSlopeFor(1.6, 46);
    ok(need > 0.02 && !simHyd(1.6, 46, need * 1.001).over && simHyd(1.6, 46, need * 0.98).over, 'the slope 1,6 l/s needs in DN50: ' + need);
    ok(simHyd(1, 46, 0).flat && simHyd(1, 46, -0.01).flat, 'no slope along the flow: no free flow');
    ok(simHyd(1, 46, 0.02, 0).nodata === 'ke', 'without K_э there is no answer');
    ok(SIMK.ke === 0.00002 && /допущение/.test(SIMK.keSrc), 'the default K_э is marked as an assumption');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
}, 50);
