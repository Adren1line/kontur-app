// av6: the models of the AVENTOS mechanisms in the cabinet: HK top (22K23xx…22K29xx) has no fixed lever of its own in the closed pose (the part `arm` of the model, meta.hide — the lever
// is drawn by the kinematics, avArms: lever, knee, plate), the housing stands at the front edge of the panel; HK-XS (20K1101 / 1301 / 1501, T) stands upright (meta.stand: the axis of the
// two holes of the body — the centres of the rings found from the geometry of the file — is vertical, 37 mm behind the front edge of the side panel, the top of the body under the
// top panel), mirrored on the right panel the same. The pivot distances of the lever models of HL / HF / HS / HK (hole to hole) differ from the links of the kinematics by more than 3 mm —
// the levers stay parametric bars (MISSING-av6), the test fixes the table of the distances.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const dec = art => {
      const r = built.recs.find(q => q.art === art);
      return { r, m: kmbDecode(ab(built.models.find(x => x.id === r.id).rawBuf)) };
    };
    const boxOf = (m, ids) => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const id of ids)
        for (const c of m.parts[id] || [])
          for (let k = 0; k < c.v.length; k += 3)
            for (let a = 0; a < 3; a++) (b[a] = Math.min(b[a], c.v[k + a])), (b[a + 3] = Math.max(b[a + 3], c.v[k + a]));
      return b;
    };
    // ---- HK top: the part `arm` = the bar of the closed lever (x −21…−3.8, y 11.2…34.9, z −129.6…3.8 in the axes of Контур), hidden by the model
    for (const art of ['22K2300', '22K2300T', '22K2500', '22K2500T', '22K2700', '22K2700T', '22K2900', '22K2900T']) {
      const { r, m } = dec(art);
      ok(r.parts.includes('arm') && r.meta.hide.join() === 'arm,lever', art + ': the part arm, meta.hide');
      const a = boxOf(m, ['arm']),
        h = boxOf(m, Object.keys(m.parts).filter(i => i !== 'arm' && i !== 'lever'));
      [-21, 11.2, -129.6, -3.8, 34.9, 3.8].forEach((v, i) => near(a[i], v, 0.15, art + ': box of the arm ' + i));
      near(h[2], -98.1, 0.15, art + ': the housing without the lever ends at −98.1');
      near(h[5], 36, 0.15, art + ': the top of the housing 36');
      near(h[4], 31.5, 0.15, art + ': the front of the housing 31.5 (the lever — 34.9)');
      // the link housing — knee: a piece of its own, the holes at its ends are the pivots (the rings of 2.5 mm), the distance is the link l1 of the kinematics
      const pv = r.meta.pivots.lever,
        ringN = c => {
          let n = 0;
          for (const ch of m.parts.lever) for (let k = 0; k < ch.v.length; k += 3) if (Math.abs(Math.hypot(ch.v[k + 1] - c[0], ch.v[k + 2] - c[1]) - 2.5) < 0.08) n++;
          return n;
        };
      ok(ringN(pv.a) >= 16 && ringN(pv.b) >= 16, art + ': the rings of the holes of the link at its pivots');
      near(Math.hypot(pv.b[0] - pv.a[0], pv.b[1] - pv.a[1]), AV_GEO.turn.l1, 0.05, art + ': the distance of the holes = l1 of the kinematics');
    }
    // the casework: the unit of HK without its lever — 134 mm under the top panel (with the lever — 165.6), the front end of the housing at the front edge of the panel
    window.__legacySample = false;
    sample('modern');
    S.ents.length = 0;
    const mk = cfg => {
      const e = cwCreate([{ a: P(500, 300), b: P(1500, 300) }], 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
      Object.assign(e.cfg, { topFill: 'ant', antH: 450, antOpen: 'lift' }, cfg);
      return e;
    };
    const inj = art => libModelInject(built.recs.find(q => q.art === art).id, dec(art).m);
    const unit = (e, re) => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (const m of cwMeshes(e).filter(q => re.test(q.tag || '')))
        for (let i = 0; i < m.pos.length; i += 3)
          for (let a = 0; a < 3; a++) (b[a] = Math.min(b[a], m.pos[i + a])), (b[a + 3] = Math.max(b[a + 3], m.pos[i + a]));
      return b;
    };
    {
      inj('22K2300');
      const e = mk({ lift: 'hk', liftArt: '22K2300' }),
        G = cwGeom(e),
        u = unit(e, /22K2300/);
      ok(!cwMeshes(e).some(m => /Рычаг в закрытом положении/.test(m.tag || '')), 'HK: the fixed lever is not drawn');
      near(u[5] - u[2], 36 + 98.1, 0.6, 'HK: the drawn unit 134.1 high (without the 130 mm bar)');
      near(u[4] - 300, G.yF, 0.6, 'HK: the front of the housing at the front edge of the panel');
      near(u[5], G.zt - G.t - 3, 0.6, 'HK: the top 3 mm under the top panel');
      const f = G.fronts.find(q => q.kind === 'flap'),
        A = avArms('hk', 0, cwFlapDims(e.cfg, f, G));
      ok(A.map(q => q.id).join() === 'lever,knee,plate', 'HK: the levers of the kinematics are the only ones: ' + A.map(q => q.id));
    }
    // ---- HK-XS: the axis of the body is vertical
    for (const art of ['20K1101', '20K1101T', '20K1301', '20K1301T', '20K1501', '20K1501T']) {
      const { r, m } = dec(art),
        st = r.meta.stand;
      ok(st && st.front === 37, art + ': meta.stand');
      // the data come from the geometry: the rings of the holes — the vertices at 5.25 (lower, in the body) and 3.5 (upper, the pin of the rod) from the centres
      const ring = (c, R, tol) => {
        let n = 0;
        for (const id of Object.keys(m.parts))
          for (const ch of m.parts[id])
            for (let k = 0; k < ch.v.length; k += 3) if (Math.abs(Math.hypot(ch.v[k + 1] - c[0], ch.v[k + 2] - c[1]) - R) < tol) n++;
        return n;
      };
      ok(ring(st.a, 5.25, 0.08) >= 16, art + ': the lower hole of the body at ' + st.a + ' (ring 5.25)');
      ok(ring(st.b, 3.5, 0.08) >= 16, art + ': the upper hole at ' + st.b + ' (ring 3.5)');
      // the placement: the same triangles before and after (hwPutLift with a recording builder)
      for (const side of ['L', 'R']) {
        const tris = [];
        const mb = { hw() {}, smooth() {}, tag() {}, tri3: (c, a, b, d) => tris.push([a, b, d]) };
        const yF = 600,
          zT = 2384,
          xi = side === 'L' ? 100 : 900;
        libModelInject(r.id, m);
        ok(hwPutLift(mb, r, side, xi, yF, zT), art + ': placed');
        // raw vertices in the same order (the model of 'L' is not mirrored: native side L)
        const raw = [];
        for (const id of Object.keys(m.parts).filter(i => !r.meta.hide.includes(i))) for (const ch of m.parts[id]) for (let t = 0; t < ch.i.length; t += 3) raw.push([0, 1, 2].map(q => [ch.v[ch.i[t + q] * 3], ch.v[ch.i[t + q] * 3 + 1], ch.v[ch.i[t + q] * 3 + 2]]));
        const flip = side !== 'L';
        ok(raw.length === tris.length, art + ': triangles ' + raw.length + ' vs ' + tris.length);
        const cen = (c, R) => {
          const P = [];
          raw.forEach((tr, k) =>
            tr.forEach((p, q) => {
              if (Math.abs(Math.hypot(p[1] - c[0], p[2] - c[1]) - R) < 0.08) P.push(flip ? tris[k][[0, 2, 1][q]] : tris[k][q]);
            })
          );
          return [0, 1, 2].map(i => P.reduce((s, p) => s + p[i], 0) / P.length);
        };
        const lo = cen(st.a, 5.25),
          up = cen(st.b, 3.5);
        near(lo[1], yF - 37, 0.2, `${art} ${side}: the holes 37 mm behind the front edge`);
        near(up[1], lo[1], 0.2, `${art} ${side}: the axis of the holes is vertical (y)`);
        near(up[2] - lo[2], Math.hypot(st.b[0] - st.a[0], st.b[1] - st.a[1]), 0.5, `${art} ${side}: the distance of the holes is kept, the upper one is above`);
        let top = -1e9;
        for (const tr of tris) for (const p of tr) top = Math.max(top, p[2]);
        near(top, zT, 0.1, `${art} ${side}: the top of the body under the top panel`);
        ok(side === 'L' ? lo[0] > xi : lo[0] < xi, `${art} ${side}: the body inside the section`);
      }
    }
    // ---- the casework: HK-XS in the cabinet, the unit does not go into the top panel and the front
    {
      inj('20K1101');
      const e = mk({ lift: 'hkxs', liftArt: '20K1101' }),
        G = cwGeom(e),
        u = unit(e, /20K1101/);
      ok(u[5] <= G.zt - G.t + 0.1, 'HK-XS: under the top panel ' + u[5]);
      ok(u[4] - 300 <= G.yF + 0.6, 'HK-XS: not before the front plane ' + (u[4] - 300));
    }
    // ---- HK top: the link of the model on the axes of the kinematics over the whole travel (±1 mm), the link of the kinematics = the distance of the holes of the model
    {
      const { r, m } = dec('22K2300');
      libModelInject(r.id, m);
      for (const KH of [300, 450, 600]) {
        const d = { H: KH, T: 19, g: 3, zc: 0, zu: -18, KH };
        near(avKin('hk', d).geo.l1, 89.96, 1e-9, `HK ${KH}: the link l1 = the holes of the model`);
        for (const side of ['L', 'R'])
          for (let i = 0; i <= 10; i++) {
            const t = i / 10,
              arms = avArms('hk', t, d),
              lv = arms.find(q => q.id === 'lever'),
              tris = [];
            const mb = { hw() {}, smooth() {}, tag() {}, tri3: (c, a, b, e) => tris.push([a, b, e]), obox() {}, tube() {} };
            const py = 600,
              pz = 2400,
              xi = side === 'L' ? 100 : 900;
            hwPutLiftArms(mb, arms, side, xi, py, pz, r);
            const raw = [];
            for (const ch of m.parts.lever) for (let q = 0; q < ch.i.length; q += 3) raw.push([0, 1, 2].map(w => [ch.v[ch.i[q + w] * 3], ch.v[ch.i[q + w] * 3 + 1], ch.v[ch.i[q + w] * 3 + 2]]));
            ok(raw.length === tris.length && raw.length > 0, 'the link is put as the model: ' + raw.length + ' / ' + tris.length);
            const flip = side !== 'R', // the model of 22K is drawn for the right panel (x < 0)
              cen = c => {
                const P = [];
                raw.forEach((tr, k) =>
                  tr.forEach((p, q) => {
                    if (Math.abs(Math.hypot(p[1] - c[0], p[2] - c[1]) - 2.5) < 0.08) P.push(flip ? tris[k][[0, 2, 1][q]] : tris[k][q]);
                  })
                );
                return [1, 2].map(w => P.reduce((sm, p) => sm + p[w], 0) / P.length);
              };
            const pv = r.meta.pivots.lever,
              ca = cen(pv.a),
              cb = cen(pv.b);
            near(ca[0], py + lv.a[0], 1, `HK ${KH} ${side} t=${t}: the hole on the housing — on the axis O (y)`);
            near(ca[1], pz + lv.a[1], 1, `HK ${KH} ${side} t=${t}: O (z)`);
            near(cb[0], py + lv.b[0], 1, `HK ${KH} ${side} t=${t}: the hole on the knee — on the axis K (y)`);
            near(cb[1], pz + lv.b[1], 1, `HK ${KH} ${side} t=${t}: K (z)`);
          }
      }
      // in the cabinet: the unit does not draw the link statically (hidden), the lever comes with the arms
      const e = mk({ lift: 'hk', liftArt: '22K2300' });
      ok(cwMeshes(e).some(q => /Звено рычага/.test(q.tag || '')), 'HK: the link of the model among the levers of the cabinet');
    }
    // ---- HL: the lever of the model (the far hole — the near hole 14.3, 147.4 …) as the radius of the arc: a and b of the table fix the chord, then c comes out 26–43 mm over the table
    //      (the catalogue c is not kept ±2) → the kinematics keeps R of the fit of a / b / c (162.1 …), the bars stay (MISSING-av6)
    {
      const TAB = AV_GEO.lift.tab;
      for (const [art, Rm] of [['22L3200', 147.4], ['22L3500', 187.3], ['22L3800', 237.2], ['22L3900', 291.2]]) {
        const [a, b, c] = TAB[art],
          ch = Math.hypot(a, b),
          pm = Math.atan2(b, a),
          D = 2 * Math.asin(Math.min(1, ch / (2 * Rm))),
          cm = Rm * (1 - Math.sin(pm - D / 2));
        ok(cm - c > 20, `${art}: c with the radius of the model ${cm.toFixed(1)} vs the table ${c}`);
      }
    }
    // ---- HS: the lever of the model (139.6 between the holes) cannot reach the open pose of p. 24: the chord of the closed and the open bracket is longer than two radii
    {
      const d = { H: 600, T: 19, g: 3, zc: 0, zu: -18, KH: 600 },
        K = avKin('hs', d),
        open = K.arms(1)[0].b;
      ok(Math.hypot(open[0] - K.geo.A1[0], open[1] - K.geo.A1[1]) > 2 * 139.6, 'HS: the chord of the bracket is over 2 × 139.6');
    }
    // ---- the pivot distances of the lever models (hole to hole; the file of 3D Warehouse, mm) against the links of the kinematics: more than 3 mm apart everywhere → the bars stay
    const kin = (k, d) => avArms(k, 0, { T: 19, g: 3, zc: 0, zu: -18, ...d }).map(a => Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]));
    const MODEL = {
      '22L3200': [147.4, 131.7],
      '22L3500': [187.3, 171.2],
      '22L3800': [237.2, 221.2],
      '22L3900': [291.2, 275.3]
    };
    const R = { '22L3200': 300, '22L3500': 350, '22L3800': 450, '22L3900': 550 };
    for (const art of Object.keys(MODEL)) {
      const L = kin('hl', { H: R[art], KH: R[art], arm: art })[0];
      ok(MODEL[art].every(v => Math.abs(v - L) > 3), `${art}: the link ${L.toFixed(1)} vs the models ${MODEL[art]} — within 3 mm: put the model (MISSING-av6)`);
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: ' + e.message);
    process.exitCode = 1;
  }
})();
