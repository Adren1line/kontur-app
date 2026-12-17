// av5: AVENTOS by the mounting sizes of the instructions of Blum (brochure «AVENTOS top Technical Brochure», Blum Inc. 2026, pp. 14–16, 24–25, 32–33, 43–44, 50–51, 57;
// КБ «Blum — AVENTOS, размеры монтажа из инструкций (av5)»): the data of the instruction → the geometry of aventos.js — the mechanism under the top panel (HK top 3, HF 89 / 66.5,
// HS 9.5, HL 4 mm), the brackets at their holes (HK 62, HS 195, HL Z + 96, HF 189 / 170 on the lower front, HK-XS 126 / 137), the open HS of p. 24 (57 / 140 and the tips
// 277 / 516 / 707, 36 / −39 / −99), the Y formulas of HK top, HK-S, HKi, HF and X max of HF, the axes of the levers inside the body of the mechanism; the power factor
// LF = KH × FG with the double weight of the handle (catalogue ru p. 50): the recommended mechanism, TIP-ON, HK-XS doubled, the warning on a mismatch (the choice stays by hand).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const T = 19;
    const dm = (H, extra = {}) => ({ H, T, g: 3, zc: 0, zu: -18, KH: H, ...extra });
    // ---- the numbers of the instruction
    ok(AV_MOUNT.hk.top === 3 && AV_MOUNT.hk.bot === 173 && AV_MOUNT.hk.drill.z === 36 && AV_MOUNT.hk.drill.x.join() === '37,69,133,165', 'HK top p. 43');
    ok(AV_MOUNT.hk.door.z === 62 && AV_MOUNT.hs.door.z === 195 && AV_MOUNT.hf.door.z === 189 && AV_MOUNT.hf.door.zLo === 170, 'the brackets pp. 16, 25, 44');
    ok(AV_MOUNT.hf.top === 89 && AV_MOUNT.hf.topLo === 66.5 && AV_MOUNT.hf.bot === 194 && AV_MOUNT.hs.top === 9.5 && AV_MOUNT.hl.top === 4, 'the mechanisms pp. 14, 24, 32');
    ok(AV_GEO.lift.Z['22L3200'] === 113 && AV_GEO.lift.Z['22L3900'] === 256, 'HL Z p. 33');
    // ---- the mechanism under the top panel by the instruction
    near(avMechTop('hk', dm(400)), -18 - 3, 1e-9, 'HK top: 3 mm under the top panel');
    near(avMechTop('hf', dm(700)), -18 - 89, 1e-9, 'HF KH ≥ 520: 89');
    near(avMechTop('hf', dm(500)), -18 - 66.5, 1e-9, 'HF KH < 520: 66.5');
    near(avMechTop('hs', dm(600)), -18 - 9.5, 1e-9, 'HS: 9.5');
    near(avMechTop('hl', dm(400)), -18 - 4, 1e-9, 'HL: 4');
    ok(avMechTop('hks', dm(400)) === null && avMechTop('hkxs', dm(400)) === null, 'HK-S, HK-XS: no number — the model under the top panel');
    // ---- HK top / HK-S / HKi: the brackets and the Y formulas (the highest point of the open front over the top of the cabinet)
    for (const [k, H, Yf, zA] of [
      ['hk', 450, 0.29 * 450 + T - 18, -18 - 62],
      ['hks', 400, 0.29 * 400 - 15 + T, 0 - 78],
      ['hki', 400, 0.29 * 400 - 32 + T, null]
    ]) {
      const d = dm(H, { g: 0 }),
        K = avKin(k, d);
      if (zA !== null) near(K.geo.A[1], zA, 1e-9, k + ': the axis of the bracket at its first hole');
      const xf = avPartXf(avMove(k, 1, d)[0], 0, 0);
      let Y = -1e9;
      for (const y of [0, -T]) for (const z of [0, -H]) Y = Math.max(Y, xf(0, y, z)[2]);
      near(Y, Yf, 1.5, k + ': Y of the instruction');
    }
    // ---- HS top: the open pose of p. 24 (the outer face; the front plane of the carcass y = −T, the top z = 0)
    for (const [FH, P, Z] of [
      [350, 277, 36],
      [600, 516, -39],
      [800, 707, -99]
    ]) {
      const d = dm(FH, { g: 0 }),
        xf = avPartXf(avMove('hs', 1, d)[0], 0, 0);
      const u = xf(0, 0, 0),
        t = xf(0, 0, -FH);
      near(u[1] + T, -57, 0.5, `HS ${FH}: the upper corner 57 behind the front plane`);
      near(u[2], 140, 0.5, `HS ${FH}: 140 over the cabinet`);
      near(t[1] + T, P, 1.5, `HS ${FH}: the lower edge out by ${P}`);
      near(t[2], Z, 1.5, `HS ${FH}: the lower edge at ${Z}`);
      const G = avKin('hs', d).geo;
      near(G.A1[1], -18 - 195, 1e-9, `HS ${FH}: the lever at the first hole Z = 195 + FAo`);
      for (const O of [G.O1, G.O2]) ok(O[1] <= -18 - 9.5 && O[1] >= -18 - 141 && O[0] < -T, `HS ${FH}: the axis ${O} in the mechanism`);
    }
    // ---- HF top: the mechanism, the bracket of the lower front, the axis of the lever in the body, X max and Y of p. 14
    for (const H of [480, 600, 900, 1150]) {
      const d = dm(H),
        K = avKin('hf', d),
        G = K.geo,
        h = (H - 3) / 2,
        lo = H < 520;
      ok(G.closed, `HF ${H}: the chain closes`);
      near(G.A[1], -h - 3 - (lo ? 170 : 189), 1e-9, `HF ${H}: the bracket at its first hole under the top edge of the lower front`);
      ok(G.O[1] <= -18 - (lo ? 66.5 : 89) && G.O[1] >= -18 - (lo ? 171.5 : 194) && G.O[0] <= -T && G.O[0] >= -T - 264, `HF ${H}: the axis of the lever ${G.O} in the body of the mechanism`);
      let X = -1e9,
        Y = -1e9;
      for (const p of avMove('hf', 1, d)) {
        const xf = avPartXf(p, 0, 0),
          z1 = p.id === 'lower' ? -h - 3 : 0,
          z0 = p.id === 'upper' ? -h : -H;
        for (const y of [0, -T])
          for (let k = 0; k <= 20; k++) {
            const q = xf(0, y, z1 + ((z0 - z1) * k) / 20);
            X = Math.max(X, q[1] + T);
            Y = Math.max(Y, q[2]);
          }
      }
      near(X, 0.9 * h + 1.5 * T + 35, 2, `HF ${H}: X max = FH × 0.9 + 1.5 × FD + 35`);
      near(Y, 0.44 * h + 38, 2, `HF ${H}: Y = FH × 0.44 + 38`);
    }
    // ---- HL top: the bracket Z + 96, the axis on the mechanism — the same for all four levers, inside 4…141
    const o1 = [];
    for (const [arm, KH] of [
      ['22L3200', 320],
      ['22L3500', 360],
      ['22L3800', 450],
      ['22L3900', 560]
    ]) {
      const G = avKin('hl', dm(KH, { arm })).geo;
      near(G.A1[1], -18 - AV_GEO.lift.Z[arm] - 96, 1e-9, arm + ': the bracket');
      ok(G.O1[1] <= -18 - 4 && G.O1[1] >= -18 - 141, `${arm}: the axis ${G.O1[1].toFixed(1)} in the mechanism`);
      ok(G.O2[1] <= -18 - 4 && G.O2[1] >= -18 - 141, `${arm}: the second axis in the mechanism`);
      o1.push(G.O1[1]);
    }
    ok(Math.max(...o1) - Math.min(...o1) < 3, 'HL: one axis on the mechanism for all levers ' + o1.map(v => v.toFixed(1)));
    // ---- HK-XS: the plate of the side panel (137 under the top panel, 37 behind the front edge), the axis between its two holes
    {
      const G = avKin('hkxs', dm(450)).geo;
      near(G.O[0], -T - 37, 1e-9, 'HK-XS: the plate of the side panel 37 behind the front edge');
      near(G.O[1], -18 - 137 - 16, 1e-9, 'HK-XS: between the holes 137 and 169');
      near(G.A[1], -40, 1e-9, 'HK-XS: the rod on the front 40 under its top edge (not at the plate of p. 57 — MISSING-av5)');
    }
    // ---- the power factor LF = KH × FG (double handle)
    let L = avLF('hk', { KH: 450, FG: 6.2, HG: 0.3 });
    ok(L.lf === 3060 && L.fg === 6.8 && L.rec === '22K2700' && L.fits.join() === '22K2700', 'HK: 450 × (6.2 + 2 × 0.3) = 3060 → 22K2700: ' + JSON.stringify(L));
    L = avLF('hk', { KH: 450, FG: 3 });
    ok(L.lf === 1350 && L.fits.join() === '22K2300,22K2500' && L.rec === '22K2500', 'HK 1350: the overlap → the more powerful: ' + JSON.stringify(L));
    L = avLF('hk', { KH: 450, FG: 3, push: true });
    ok(L.fits.join() === '22K2300T,22K2500T' && L.rec === '22K2500T', 'HK TIP-ON: the «T» sets');
    L = avLF('hkxs', { KH: 300, FG: 6 });
    ok(L.k === 2 && L.lf === 1800 && L.fits.join() === '20K1101,20K1301,20K1501' && L.rec === '20K1501', 'HK-XS: two mechanisms — the ranges doubled: ' + JSON.stringify(L));
    L = avLF('hf', { KH: 800, FG: 14, HG: 0.5 });
    ok(L.fg === 14.5 && L.lf === 11600, 'HF: the handle once: ' + JSON.stringify(L));
    L = avLF('hk', { KH: 600, FG: 20 });
    ok(L.lf === 12000 && !L.rec && L.over, 'HK 12000: over all sets');
    ok(avHint('hk', { KH: 600, FG: 20 }).lines.some(l => /третий механизм/.test(l)), 'HK over: the third mechanism');
    ok(avLF('hs', { KH: 600, FG: 10 }).lf === null && avLF('hk', { KH: 400, FG: null }).lf === null, 'HS (tables) and no weight — no LF');
    ok(avHint('hk', { KH: 400, FG: null }).lines.some(l => /LF не рассчитан/.test(l)), 'no weight: said so');
    // ---- the casework: the weight of the handle enters the hint and the checks
    sample('modern');
    S.ents.length = 0;
    const e = cwCreate([{ a: P(0, 300), b: P(900, 300) }], 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
    Object.assign(e.cfg, { topFill: 'ant', antH: 450, antOpen: 'lift', handle: 'bar', lift: 'hk', liftArt: '22K2300', liftHg: 0.4 });
    const G = cwGeom(e),
      f = G.fronts.find(q => q.kind === 'flap'),
      d = cwLiftDims(G, f);
    ok(d.HG === 0.4 && d.push === false, 'cwLiftDims: the handle ' + JSON.stringify(d));
    const Lc = avLF('hk', d);
    near(Lc.lf, Math.round(d.KH * Math.round((d.FG + 0.8) * 100) / 100), 1, 'the casework: LF with the double handle');
    const h = avHint('hk', d);
    ok(h.lines.some(l => /ручка 0,4 кг × 2/.test(l)) && h.lines.some(l => new RegExp('LF = KH × FG = ' + Math.round(d.KH)).test(l)), 'the hint: ' + h.lines.join(' | '));
    const ch = cwChecks(e).map(c => c[1]);
    ok(ch.some(t => /LF = \d+ вне диапазона 22K2300/.test(t)), 'the checks: LF out of the chosen 22K2300: ' + ch.filter(t => /AVENTOS/.test(t)));
    e.cfg.liftArt = h.rec;
    ok(!cwChecks(e).some(c => /LF = \d+ вне диапазона/.test(c[1])), 'the recommended set — no warning (' + h.rec + ')');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: ' + e.message);
    process.exitCode = 1;
  }
})();
