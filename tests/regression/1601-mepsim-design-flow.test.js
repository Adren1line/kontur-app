// The design flow and the risers of the simulation of the sewer (blocks/mep/mepsim-core.js) against a calculation by hand by СП 30.13330.2020.
//
// The design flow (5.3–5.5). A house «с ваннами длиной от 1500 мм и душами» (the table А.2: q_hr,u = 11,6 l, q₀ = 0,3 l/s), 4 residents, 5 water fixtures:
//   P = q_hr,u·U / (q₀·N·3600) = 11,6·4 / (0,3·5·3600) = 46,4 / 5400 = 0,008593
//   a piece that takes 3 fixtures: NP = 3·0,008593 = 0,02578; the table Б.2: α(0,025) = 0,226, α(0,026) = 0,228 → α = 0,226 + 0,002·0,78 = 0,22756
//   q_tot = 5·q₀·α = 5·0,3·0,22756 = 0,3413 l/s; with a toilet on the piece (q₀ˢ = 1,6 l/s): qˢ = 0,3413 + 1,6 = 1,9413 l/s
//   a piece that takes all 5: NP = 0,04296; α(0,042) = 0,259, α(0,043) = 0,261 → α = 0,26093; qˢ = 1,5·0,26093 + 1,6 = 1,9914 l/s
// The risers (the appendix К). A ventilated polypropylene riser DN110 with a branch DN110 at 87,5°: the table К.2 — 3,60 l/s; a riser 3 m high is shorter
// than 90·D = 90·0,1032 = 9,288 m, so (19.5) 3,60·(9,288 / 3)^0,298 = 3,60·1,4004 = 5,04 l/s. Without ventilation, DN50 with a branch DN50 at 87,5°,
// 2,4 m high → the row «3 m» of the table К.6: 0,65 l/s.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, e) => Math.abs(a - b) <= e;
    // --- 1. α of the table Б.2
    ok(simAlpha(0.01) === 0.2 && simAlpha(0.015) === 0.202, 'under 0,015 α = 0,200; the first row');
    ok(simAlpha(0.05) === 0.273 && simAlpha(0.1) === 0.343 && simAlpha(1) === 0.969 && simAlpha(5) === 2.558, 'the rows of the table as they are');
    ok(near(simAlpha(0.0255), 0.227, 1e-9), 'between two rows — in a line');
    ok(simAlpha(5.1) === null, 'over the carried part of the table there is no answer');
    for (let k = 1; k < SIMK.alpha.length; k++)
      ok(SIMK.alpha[k][0] > SIMK.alpha[k - 1][0] && SIMK.alpha[k][1] > SIMK.alpha[k - 1][1], 'the table grows: row ' + k);
    // --- 2. the design flow by hand (see the header)
    const A = simNormFlow({ n: 3, nAll: 5, q0s: 1.6, U: 4, house: 5 });
    ok(near(A.p, 0.008593, 1e-6) && near(A.np, 0.02578, 1e-5) && near(A.alpha, 0.22756, 1e-5), 'P, NP, α: ' + JSON.stringify(A));
    ok(near(A.qtot, 0.3413, 1e-4) && near(A.q, 1.9413, 1e-4), 'q_tot and qˢ: ' + JSON.stringify(A));
    const B = simNormFlow({ n: 5, nAll: 5, q0s: 1.6, U: 4, house: 5 });
    ok(near(B.alpha, 0.26093, 1e-5) && near(B.q, 1.9914, 1e-4), 'all the fixtures: ' + JSON.stringify(B));
    // the design flow is far under the sum of the flows of the fixtures (all at once: 1,6 + 1,1 + 0,15 + 1,0 + 1,0 = 4,85 l/s)
    ok(B.q < 4.85 / 2, 'simultaneity: the design flow is under the sum');
    // what is not given is not invented
    ok(/жителей/.test(simNormFlow({ n: 3, nAll: 5, q0s: 1.6, U: null, house: 5 }).nodata), 'no residents — no design flow');
    ok(/А\.2/.test(simNormFlow({ n: 3, nAll: 5, q0s: 1.6, U: 4, house: 9 }).nodata), 'no row of the table А.2 — no design flow');
    ok(/Б\.1/.test(simNormFlow({ n: 1, nAll: 1, q0s: 1.6, U: 40, house: 5 }).nodata), 'P over 0,1 needs the table Б.1 that is not carried');
    // a piece without water fixtures (a floor drain alone) takes the flow of the drain
    ok(simNormFlow({ n: 0, nAll: 5, q0s: 0.7, U: 4, house: 5 }).q === 0.7, 'a drain alone: its own flow');
    // --- 3. the flows of the fixtures: the table А.1
    const q = k => SIMK.a1[k].q;
    ok(q('wc') === 1.6 && q('bath') === 1.1 && q('ksink') === 1.0 && q('basin') === 0.15, 'a toilet, a bath, a kitchen sink, a basin');
    ok(q('trap50') === 0.7 && q('trap100') === 1.1 && q('washer') === 1 && q('dishwasher') === 0.15 && q('showerLow') === 0.2, 'drains, machines, a shower tray');
    // --- 4. the risers
    const V = simRiserCap({ dn: 110, br: 110, ang: 87.5, vent: 'vent', L: 12, di: 103.2 });
    ok(V.cap === 3.6 && V.k === 1 && /К\.2/.test(V.src), 'К.2, a riser of 12 m: ' + JSON.stringify(V));
    const S3 = simRiserCap({ dn: 110, br: 110, ang: 87.5, vent: 'vent', L: 3, di: 103.2 });
    ok(near(S3.k, 1.4004, 0.0002) && near(S3.cap, 5.0415, 0.001), '19.5, a riser of 3 m: ' + JSON.stringify(S3));
    ok(simRiserCap({ dn: 110, br: 50, ang: 45, vent: 'vent', L: 20, di: 103.2 }).cap === 8.4, 'К.2: 110 / 50 / 45°');
    ok(simRiserCap({ dn: 50, br: 40, ang: 60, vent: 'vent', L: 20, di: 46 }).cap === 1.14, 'К.2: 50 / 40 / 60°');
    ok(simRiserCap({ dn: 110, br: 110, ang: 86, vent: 'vent', L: 20, di: 103.2 }).cap === 3.6, 'an angle within 3° of the row');
    const N = simRiserCap({ dn: 50, br: 50, ang: 87.5, vent: 'none', L: 2.4 });
    ok(N.cap === 0.65 && /К\.6/.test(N.src), 'К.6: 50 / 50 / 87,5°, 2,4 m → the row of 3 m');
    ok(simRiserCap({ dn: 110, br: 110, ang: 45, vent: 'none', L: 5 }).cap === 3.0, 'К.6: 110 / 110 / 45°, 5 m');
    ok(simRiserCap({ dn: 110, br: 40, ang: 60, vent: 'none', L: 0.6 }).cap === 8.5, 'К.6: under 1 m — the row of 1 m');
    ok(simRiserCap({ dn: 110, br: 110, ang: 87.5, vent: 'valve', L: 3 }).cap === 2.95, 'К.8: with an air valve');
    ok(/45°, 60° и 87,5°/.test(simRiserCap({ dn: 110, br: 110, ang: 67.5, vent: 'vent', L: 3 }).nodata), 'an angle the tables do not have: no data');
    ok(/К\.6/.test(simRiserCap({ dn: 110, br: 110, ang: 87.5, vent: 'none', L: 9 }).nodata), 'К.6 has no row 9 m / 87,5°');
    ok(simRiserCap({ dn: 75, br: 50, ang: 45, vent: 'vent', L: 3 }).nodata, 'a riser DN75: no row');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
}, 50);
