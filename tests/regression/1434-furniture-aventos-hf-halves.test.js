// av3: the flap of AVENTOS HF top is two fronts on the middle hinges (aventos.js avHalves, one function for the casework and the kitchen, R13): two panels of
// the cut list (symmetric, catalogue p. 28 KH = FHo × 2 + Fo + Fm + Fu; the gap — the gap of the fronts of the program, not less than 1.5 mm, p. 29), two groups of
// the 3D (the upper — the group of the front, the lower — gid + 'B', a sub move by its part of avMove), the elevation draws two fronts. The halves stay joined on the
// fold line along the whole travel (±0.5 mm) and never go into the cabinet. Other kinds keep one front. The levers of the lifts are not put: the catalogue
// (pp. 28, 29, 40, 46, 52) and the models give no axes and lengths of the links (КБ «Blum — AVENTOS, кинематика рычагов…», MISSING-av3).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    // ---- the halves of the data
    const h = avHalves('hf', 1000, 1450, 3);
    ok(h.length === 2 && h[0].id === 'upper' && h[1].id === 'lower', 'HF: upper, lower');
    near(h[0].z1, 1450, 0, 'upper top');
    near(h[1].z0, 1000, 0, 'lower bottom');
    near(h[0].z0 - h[1].z1, 3, 1e-9, 'gap of the program');
    near(h[0].z1 - h[0].z0, h[1].z1 - h[1].z0, 1e-9, 'symmetric');
    near(avHalves('hf', 0, 450, 0)[0].z0 - avHalves('hf', 0, 450, 0)[1].z1, 1.5, 1e-9, 'gap not less than 1.5 (p. 29)');
    for (const k of ['', 'none', 'hk', 'hks', 'hkxs', 'hki', 'hs', 'hl']) {
      const o = avHalves(k, 0, 450, 3);
      ok(o.length === 1 && o[0].id === 'front' && o[0].z0 === 0 && o[0].z1 === 450, 'one front: ' + k);
    }
    // the fold line: the point of the outer face at the middle of the flap goes the same way with both halves (the hinge), the whole travel
    {
      // av4: the fold axis of the kinematics (aventos.js avKin: in the middle of the thickness, 31.5 mm under the gap)
      const d = { H: 450, up: 460 },
        py = 18,
        pz = 2000,
        pf = avKin('hf', d).geo.pf;
      for (let i = 0; i <= 20; i++) {
        const u = i / 20,
          up = avFrontLocal('hf', d, py, pz, 'upper')(u)(0, py + pf[0], pz + pf[1]),
          lo = avFrontLocal('hf', d, py, pz, 'lower')(u)(0, py + pf[0], pz + pf[1]);
        near(Math.hypot(up[1] - lo[1], up[2] - lo[2]), 0, 0.5, 'HF: the halves are joined on the fold, u=' + u);
      }
      // an id the kind has not — the whole front (the one-piece kinds)
      const a = avFrontLocal('hk', d, py, pz, 'upper')(0.7)(0, 0, pz - 300),
        b = avFrontLocal('hk', d, py, pz)(0.7)(0, 0, pz - 300);
      ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-9), 'HK: upper = the front');
    }
    // ---- the casework: the cut list, the 3D, the static open picture
    sample('modern');
    S.ents.length = 0;
    const mk = cfg => {
      const e = cwCreate([{ a: P(0, 300), b: P(900, 300) }], 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
      Object.assign(e.cfg, { topFill: 'ant', antH: 450, antOpen: 'lift' }, cfg);
      return e;
    };
    const flapParts = e =>
      cwUnits(e)
        .flatMap(u => u.parts)
        .filter(p => /^Фасад антресоли подъёмный/.test(p.name));
    const nFlap = e => cwGeom(e).fronts.filter(q => q.kind === 'flap').length;
    for (const k of ['hk', 'hs', 'hl']) {
      const ek = mk({ lift: k });
      ok(flapParts(ek).length === nFlap(ek), k + ': one panel per flap');
    }
    const e = mk({ lift: 'hf', liftArt: '22F2500', liftArm: '22F3200', handle: 'bar' });
    const G = cwGeom(e),
      f = G.fronts.find(q => q.kind === 'flap');
    const nf = nFlap(e);
    const fp = flapParts(e);
    ok(fp.length === 2 * nf && /верхний \(HF\)/.test(fp[0].name) && /нижний \(HF\)/.test(fp[1].name), 'HF: two panels: ' + fp.map(p => p.name));
    const fg = +e.cfg.fg;
    near(fp[0].L + fp[1].L + Math.max(1.5, fg), f.z1 - f.z0, 0.01, 'HF: the panels + the gap = the flap');
    near(fp[0].box[2] - fp[1].box[5], Math.max(1.5, fg), 0.01, 'HF: the gap between the panels');
    // the bill: the rows of the lift once
    const bill = [...cwHardware(e, G, cwUnits(e, G)).values()].filter(r => /22F2500/.test(r.n));
    const hk = mk({ lift: 'hk', liftArt: '22K2500' });
    const qOf = (x, re) => [...cwHardware(x, cwGeom(x), cwUnits(x)).values()].filter(r => re.test(r.n)).reduce((a, r) => a + r.q, 0);
    ok(bill.length === 1 && qOf(e, /22F2500/) === nf && qOf(hk, /22K2500/) === nf, 'HF: the mechanisms in the bill once per flap: ' + bill.map(r => r.n + ' ' + r.q));
    // the 3D: two groups, the lower one moves by its own part
    const A = { anim: true };
    const ms = cwMeshes(e, A);
    const gid = 'f' + G.fronts.indexOf(f);
    const mv = A.moves.find(q => q.gid === gid);
    ok(mv && mv.sub && mv.sub.length === 1 && mv.sub[0].grp === gid + 'B', 'HF: a sub move of the lower front');
    const subs = oaSubs(A.moves);
    const lm = subs.find(s => s.grp === gid + 'B').mv;
    const pts = g => {
      const a = [];
      for (const m of ms) if (m.grp === g && !m.hw && /^Фасады/.test(m.tag || '')) for (let i = 0; i < m.pos.length; i += 3) a.push([m.pos[i], m.pos[i + 1], m.pos[i + 2]]);
      return a;
    };
    const P0 = pts(gid),
      P1 = pts(gid + 'B');
    ok(P0.length > 8 && P1.length > 8, 'HF: both fronts are drawn: ' + P0.length + ' / ' + P1.length);
    const zr = a => [Math.min(...a.map(p => p[2])), Math.max(...a.map(p => p[2]))];
    const [u0, u1] = zr(P0),
      [l0, l1] = zr(P1);
    ok(u0 > l1 && l0 < u0, 'HF: the upper front over the lower one');
    near(u1 - u0, l1 - l0, 1, 'HF: halves of one height');
    // outwards from the front of the carcass
    const base = cwXF(G.runs[0]),
      o = base(0, G.yF, 0),
      o2 = base(0, G.yF + 100, 0),
      n = [(o2[0] - o[0]) / 100, (o2[1] - o[1]) / 100, (o2[2] - o[2]) / 100];
    const side = p => (p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1] + (p[2] - o[2]) * n[2];
    for (const u of [0.1, 0.25, 0.5, 0.75, 1])
      for (const [M, a] of [
        [mv, P0],
        [lm, P1]
      ]) {
        const W = oaMatrix(M, u);
        for (const p of a) {
          const q = oaPt(W, p);
          ok(side(q) >= -0.5 || q[2] >= G.zt, `HF u=${u}: a front is inside the cabinet (s=${side(q).toFixed(1)}, z=${q[2].toFixed(1)})`);
        }
      }
    // the handle is on one half only
    const hwG = new Set(ms.filter(m => m.hw && /Ручк/.test(m.tag || '') && (m.grp === gid || m.grp === gid + 'B')).map(m => m.grp));
    ok(hwG.size === 1, 'HF: the handle on one half: ' + [...hwG]);
    // the static open picture = the end of the animation (both halves)
    const e2 = mk({ lift: 'hf', liftArt: '22F2500', liftArm: '22F3200', handle: 'bar', showOpen: true });
    const top = list => {
      let z = -1e9;
      for (const m of list) if (/^Фасады/.test(m.tag || '')) for (let i = 2; i < m.pos.length; i += 3) z = Math.max(z, m.pos[i]);
      return z;
    };
    const zEnd = Math.max(...P0.map(p => oaPt(oaMatrix(mv, 1), p)[2]), ...P1.map(p => oaPt(oaMatrix(lm, 1), p)[2]), top(ms));
    near(top(cwMeshes(e2)), zEnd, 0.01, 'HF: the static open picture = the end of the animation');
    // ---- the kitchen: the wall flap with HF — two panels, the lower front in its group
    sample('modern');
    S.ents.length = 0;
    const kc = { ...kitDefaults(), handle: 'bar' };
    const k = addEnt({ type: 'kitchen', runs: [{ a: P(0, 0), b: P(1200, 0) }], cfg: kc, mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(k);
    const L0 = kitLayout(k);
    const it = L0.items.find(q => q.row === 'up' && !q.m.parts && q.m.kind !== 'wgap');
    ok(it, 'a wall module');
    it.m.kind = 'w_lift';
    const kparts = lift => {
      k.cfg.lift = lift;
      const L = kitLayout(k),
        q = L.items.find(x => x.m === it.m);
      return kitUnit(k, q, 1).parts.filter(p => /^Фасад подъёмный/.test(p.name));
    };
    ok(kparts('hk').length === 1, 'kitchen HK: one panel');
    const kp = kparts('hf');
    ok(kp.length === 2 && /верхний/.test(kp[0].name) && /нижний/.test(kp[1].name), 'kitchen HF: two panels: ' + kp.map(p => p.name));
    near(kp[0].box[2] - kp[1].box[5], 3, 0.01, 'kitchen HF: the gap of the kitchen fronts');
    const Ak = { anim: true },
      mb = MB();
    kitBuild(k, mb, Ak);
    const km = Ak.moves.find(m => m.kind === 'flap');
    ok(km && km.sub && km.sub[0].grp === km.gid + 'B', 'kitchen HF: a sub move of the lower front');
    const kms = mb.meshes();
    ok(kms.some(m => m.grp === km.gid) && kms.some(m => m.grp === km.gid + 'B'), 'kitchen HF: both fronts are drawn');
    const kh = kms.filter(m => m.hw && (m.grp === km.gid || m.grp === km.gid + 'B') && /Ручк/.test(m.tag || ''));
    ok(kh.length > 0 && kh.every(m => m.grp === km.gid + 'B'), 'kitchen HF: the handle (at the bottom) on the lower front');
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: ' + e.message);
    process.exitCode = 1;
  }
})();
