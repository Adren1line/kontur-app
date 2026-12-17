// av4: the levers of AVENTOS and the motion of the front by them (aventos.js avKin / avArms; approximations by the side views of the catalogue Blum 2024-2025 pp. 28, 40,
// 46, 52, 61, 68 — MISSING-av4): the links keep their lengths along the whole travel (±0.5 mm), the end of a lever on the front rides with the front, the fronts and the
// levers never go into the cabinet / through the top panel, the levers stand inside the side panels; HF — the lower half hangs from the fold UNDER the upper one (the fold
// outside), open Y = FH × 0.44 + 38 (p. 28, FH — the upper front) ±3 mm; the handle of a lift flap is at its lower edge (the casework, HF — on the lower half);
// the casework draws the levers (the static build, the animation group gid + 'L', the open picture); av5: the mechanism of HF stands by the instruction (89 mm under the top panel).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const L = a => Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]);
    const KH = { hk: [240, 450, 600], hks: [300, 600], hki: [300, 600], hkxs: [240, 450, 600], hf: [480, 700, 900, 1150], hs: [350, 600, 800], hl: [300, 400, 540, 580] };
    for (const kind of Object.keys(KH))
      for (const H of KH[kind]) {
        const T = 19,
          g = 3,
          d = { H, T, g, zc: 0, zu: -18, KH: H };
        const K = avKin(kind, d),
          G = K.geo,
          tag = `${kind} H${H}`;
        const a0 = avArms(kind, 0, d);
        ok(a0.length >= 2, tag + ': levers');
        const L0 = a0.map(L);
        const h = (H - g) / 2;
        // the attachment points on the front (the closed frame) and the part they ride with
        const att =
          kind === 'hf'
            ? [['lower', G.A, 0]]
            : kind === 'hs'
              ? [
                  ['front', G.A1, 0],
                  ['front', G.A2, 1]
                ]
              : kind === 'hl'
                ? [
                    ['front', G.A1, 0],
                    ['front', G.A2, 1]
                  ]
                : kind === 'hkxs'
                  ? [['front', G.A, 1, 'a']]
                  : [['front', G.A, 1]];
        for (let i = 0; i <= 40; i++) {
          const t = i / 40,
            A = avArms(kind, t, d),
            P = avMove(kind, t, d);
          A.forEach((a, j) => near(L(a), L0[j], 0.5, `${tag} t=${t}: the length of ${a.id}`));
          for (const [pid, q, j, end] of att) {
            const w = avPartXf(P.find(p => p.id === pid), 0, 0)(0, q[0], q[1]);
            const e = A[j][end || 'b'];
            near(Math.hypot(w[1] - e[0], w[2] - e[1]), 0, 0.5, `${tag} t=${t}: the lever ${A[j].id} on the front`);
          }
          // the fronts: not in the cabinet (y < −T under its top)
          for (const p of P) {
            const z1 = p.id === 'lower' ? -h - g : 0,
              z0 = p.id === 'upper' ? -h : -H,
              xf = avPartXf(p, 0, 0);
            for (let k = 0; k <= 30; k++)
              for (const y of [0, -T]) {
                const q = xf(0, y, z1 + ((z0 - z1) * k) / 30);
                ok(!(q[1] < -T - 0.5 && q[2] < -0.5), `${tag} t=${t}: the front ${p.id} in the cabinet ${q}`);
              }
          }
          // the levers: behind the front plane only under the top panel; in the side panels never (o > half the thickness)
          for (const a of A) {
            ok(a.o > a.th / 2, `${tag}: ${a.id} inside the side panel`);
            for (let k = 0; k <= 20; k++) {
              const y = a.a[0] + ((a.b[0] - a.a[0]) * k) / 20,
                z = a.a[1] + ((a.b[1] - a.a[1]) * k) / 20;
              ok(!(y < -T - 0.5 && z > d.zu + 2), `${tag} t=${t}: ${a.id} through the top panel (${y.toFixed(1)}, ${z.toFixed(1)})`);
            }
          }
          if (kind === 'hf' && t >= 0.3) {
            // the lower half under the upper one: its points within the span of the upper lie on the inner side of the upper; the fold is outside
            const up = P.find(p => p.id === 'upper'),
              lo = avPartXf(P.find(p => p.id === 'lower'), 0, 0),
              th = up.steps[0].a,
              n = [-Math.cos(th), -Math.sin(th)], // the inner normal of the upper front (−y turned)
              e = [Math.sin(th), -Math.cos(th)]; // along the upper front from its top edge down
            for (let k = 0; k <= 20; k++)
              for (const y of [0, -T]) {
                const q = lo(0, y, -h - g - (h * k) / 20),
                  along = q[1] * e[0] + q[2] * e[1],
                  inn = q[1] * n[0] + q[2] * n[1];
                if (along > 0 && along < h - 5) ok(inn >= T - 0.5, `${tag} t=${t}: the lower half over the upper one (${inn.toFixed(1)})`);
              }
            const F = avPartXf(up, 0, 0)(0, G.pf[0], G.pf[1]),
              bot = lo(0, 0, -H);
            ok(F[1] > bot[1], `${tag} t=${t}: the fold is outside (${F[1].toFixed(0)} > ${bot[1].toFixed(0)})`);
          }
        }
        if (kind === 'hf') {
          let Y = -1e9;
          for (const p of avMove(kind, 1, d)) {
            const xf = avPartXf(p, 0, 0),
              z1 = p.id === 'lower' ? -h - g : 0,
              z0 = p.id === 'upper' ? -h : -H;
            for (const y of [0, -T]) for (const z of [z0, z1]) Y = Math.max(Y, xf(0, y, z)[2]);
          }
          near(Y, h * 0.44 + 38, 3, `${tag}: Y of the table p. 28 (FH = the upper front ${h})`);
          ok(K.mechTop <= d.zu - 1, `${tag}: the mechanism under the top panel (${K.mechTop})`);
        }
      }
    // no lift: the motion of HK without levers
    ok(avArms('', 0.5, { H: 400 }).length === 0 && avArms('none', 0.5, { H: 400 }).length === 0, 'no lift — no levers');

    // ---- the casework: the levers in the 3D, the mechanism of HF, the handle at the lower edge
    sample('modern');
    S.ents.length = 0;
    const mk = cfg => {
      const e = cwCreate([{ a: P(0, 300), b: P(900, 300) }], 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
      Object.assign(e.cfg, { topFill: 'ant', antH: 450, antOpen: 'lift', handle: 'bar' }, cfg);
      return e;
    };
    const lev = ms => ms.filter(m => m.hw && /AVENTOS: рычаги/.test(m.tag || ''));
    for (const k of ['hk', 'hkxs', 'hf', 'hs', 'hl', '']) {
      const e = mk({ lift: k });
      const G = cwGeom(e),
        f = G.fronts.find(q => q.kind === 'flap'),
        gid = 'f' + G.fronts.indexOf(f);
      const ms = cwMeshes(e);
      ok(k ? lev(ms).length > 0 : lev(ms).length === 0, `casework ${k}: the levers ${lev(ms).length}`);
      const A = { anim: true },
        ma = cwMeshes(e, A),
        mv = A.moves.find(q => q.gid === gid);
      if (k) {
        ok(mv.links && mv.links.grp === gid + 'L' && lev(ma).length > 0 && lev(ma).every(m => /^f\d+L$/.test(m.grp)), `casework ${k}: the levers in the groups of the links ${lev(ma).map(m => m.grp)}`);
        ok(lev(mv.links.build(1)).length > 0 && mv.links.step(1) !== mv.links.step(0), `casework ${k}: the levers rebuilt by the progress`);
        ok(lev(cwMeshes(mk({ lift: k, showOpen: true }))).length > 0, `casework ${k}: the levers in the open picture`);
      }
      // the handle (a bar) at the lower edge of the flap
      const hz = [];
      for (const m of ms) if (m.hw && /Ручк/.test(m.tag || '')) for (let i = 2; i < m.pos.length; i += 3) if (m.pos[i] > f.z0 - 30 && m.pos[i] < f.z1 + 30) hz.push(m.pos[i]);
      ok(hz.length > 0, `casework ${k}: the handle of the flap`);
      const zc = (Math.min(...hz) + Math.max(...hz)) / 2;
      near(zc, f.z0 + 45, 8, `casework ${k}: the handle at the lower edge`);
    }
    // HF: the mechanism by the instruction of Blum (avMechTop, AV_MOUNT: 89 mm under the top panel)
    {
      const e = mk({ lift: 'hf', liftArt: '22F2500', liftArm: '22F3500', antH: 800 });
      const G = cwGeom(e),
        f = G.fronts.find(q => q.kind === 'flap');
      const mt = avMechTop('hf', { H: f.z1 - f.z0, T: f.ft.t, g: +e.cfg.fg, zc: G.zt - f.z1, zu: G.zt - G.t - f.z1 });
      ok(mt !== null && f.z1 + mt <= G.zt - G.t, 'HF: the mechanism under the top panel: ' + mt);
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: ' + e.message);
    process.exitCode = 1;
  }
})();
