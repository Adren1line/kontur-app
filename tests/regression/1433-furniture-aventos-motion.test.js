// av2, av4: the motion of the top flap by the kind of the AVENTOS lift (aventos.js avMove, one function per kind; casework cwFlapLocal): the front goes out and up,
// never into the cabinet. HK / HK-S / HK-XS / HKi — a turn about the top edge by OW (107° / 105°); HS — up and over with the lower edge out; HL — a parallelogram
// (a / b / c of the catalogue); HF — two halves (the upper turns by OW2 116°, the lower hangs from the fold under it) — av4: the kinematics of the levers (aventos.js avKin). No lift ('' / «нет») — as HK (it opened INTO the cabinet before). At the end of the animation
// the picture = the static open picture; the moves of the lever and the mechanism will follow avMove (the same function).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    // ---- data: a function and an angle per kind
    for (const k of AV_ORDER) ok(typeof AV_KINDS[k].move === 'function' && typeof AV_KINDS[k].ow === 'number', 'move + ow of ' + k);
    near(avOpenAngle('hk'), 107, 0, 'HK OW1 107');
    near(avOpenAngle('hkxs'), 105, 0, 'HK-XS 105');
    near(avOpenAngle('hf'), 116, 0, 'HF OW2 116');
    near(avOpenAngle(''), 107, 0, 'no lift as HK');
    const d = { H: 450, up: 480 };
    ok(avMove('hf', 0.5, d).map(p => p.id).join() === 'upper,lower', 'HF: two halves');
    ok(avMove('hk', 0.5, d).length === 1 && avMove('', 1, d)[0].id === 'front', 'one front');
    // the closed pose is the identity for every kind and part
    for (const k of ['', ...AV_ORDER])
      for (const p of avMove(k, 0, d)) {
        const q = avPartXf(p, 18, 2000)(5, 10, 1700);
        ok(q[0] === 5 && Math.abs(q[1] - 10) < 1e-9 && Math.abs(q[2] - 1700) < 1e-9, 'closed = identity ' + k);
      }
    // ---- the casework: the end of the animation, the middle and the static open picture
    sample('modern');
    S.ents.length = 0;
    const mk = cfg => {
      const e = cwCreate([{ a: P(0, 300), b: P(900, 300) }], 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
      Object.assign(e.cfg, { topFill: 'ant', antH: 450, antOpen: 'lift' }, cfg);
      return e;
    };
    const kinds = ['', 'none', ...AV_ORDER];
    for (const k of kinds) {
      const e = mk({ lift: k });
      const G = cwGeom(e),
        base = cwXF(G.runs[0]);
      const fl = G.fronts.filter(f => f.kind === 'flap');
      ok(fl.length >= 1, 'flap ' + k);
      const f = fl[0],
        gid = 'f' + G.fronts.indexOf(f);
      const o = base(0, G.yF, 0),
        o2 = base(0, G.yF + 100, 0);
      const n = [(o2[0] - o[0]) / 100, (o2[1] - o[1]) / 100, (o2[2] - o[2]) / 100];
      const A = { anim: true };
      const ms = cwMeshes(e, A);
      const mv = A.moves.find(q => q.gid === gid);
      ok(mv, 'move of the flap ' + k);
      const pts = [];
      for (const m of ms) if (m.grp === gid && !m.hw) for (let i = 0; i < m.pos.length; i += 3) pts.push([m.pos[i], m.pos[i + 1], m.pos[i + 2]]);
      ok(pts.length > 8, 'front vertices ' + k);
      const side = p => (p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1] + (p[2] - o[2]) * n[2]; // outwards from the front of the carcass
      const at = u => pts.map(p => oaPt(oaMatrix(mv, u), p));
      const ext = a => ({ s0: Math.min(...a.map(side)), s1: Math.max(...a.map(side)), z0: Math.min(...a.map(p => p[2])), z1: Math.max(...a.map(p => p[2])) });
      const E0 = ext(at(0));
      near(E0.s0, 0, 0.5, k + ' closed: the front stands at the front of the carcass');
      for (const u of [0.1, 0.25, 0.5, 0.75, 1]) {
        const a = at(u);
        for (const p of a) ok(side(p) >= -0.5 || p[2] >= G.zt, `${k} u=${u}: the front is inside the cabinet (s=${side(p).toFixed(1)}, z=${p[2].toFixed(1)})`);
      }
      const E1 = ext(at(1)),
        Em = ext(at(0.5));
      if (k === 'hl') {
        // av4: a parallelogram (catalogue p. 46, lever 22L3800 for KH 390–540): out by a = 176 and up by b = 425 at the end, out by c = 245 at the most
        near(E1.s1 - E1.s0, E0.s1 - E0.s0, 0.5, 'HL: parallel, the same thickness');
        near(E1.s0 - E0.s0, 176, 1, 'HL: out by a at the end');
        near(E1.z0 - E0.z0, 425, 1, 'HL: up by b');
        let cm = 0;
        for (let i = 0; i <= 40; i++) cm = Math.max(cm, ext(at(i / 40)).s0 - E0.s0);
        near(cm, 245, 2, 'HL: out by c at the most');
      } else if (k === 'hs') {
        // av4, av5: up and over (brochure p. 24): the top end 140 mm over the cabinet and 57 behind the front plane, the front at 17.3° to the horizontal, its lower edge
        // out — for FH over ~470 lower than the top of the cabinet (p. 24: FH 600 — 39 mm under it)
        ok(E1.z1 >= E0.z1 + 100 && E1.s0 < -40 && E1.s1 > 300, 'HS: over the cabinet and out: ' + JSON.stringify(E1));
      } else if (k === 'hf') {
        ok(E1.s1 > 100 && Em.s1 > 50, 'HF: out ' + E1.s1);
      } else {
        ok(E1.s1 > 300, k + ': the lower edge is far out: ' + E1.s1);
        ok(E1.z1 > E0.z1 + 50, k + ': and up (the lower edge is above the top edge)');
        // av4: the top edge goes down by up to 16 mm (HK top p. 52: the near end of the open front at the front top corner of the cabinet)
        ok(Em.s1 > E0.s1 + 100 && Em.z1 >= E0.z1 - 20, k + ': at the middle it is out');
      }
      // the end of the animation = the static open picture (the highest point of the fronts)
      const e2 = mk({ lift: k, showOpen: true });
      const top = list => {
        let z = -1e9;
        for (const m of list) if (/^Фасады/.test(m.tag || '')) for (let i = 2; i < m.pos.length; i += 3) z = Math.max(z, m.pos[i]);
        return z;
      };
      const zEnd = Math.max(top(ms), ...at(1).map(p => p[2]));
      const zStat = top(cwMeshes(e2));
      near(zStat, zEnd, 0.01, k + ': the static open picture = the end of the animation');
    }
    // HF halves directly (av4, catalogue p. 28): open, the lower half hangs from the fold under the upper one, its lower edge towards the cabinet, out of it
    {
      const p = avMove('hf', 1, { H: 900, T: 19, g: 3 });
      const lo = avPartXf(p.find(q => q.id === 'lower'), 0, 0);
      const bot = lo(0, 0, -900),
        top = lo(0, 0, -451.5);
      ok(bot[1] > 0 && bot[2] < top[2] && bot[1] < top[1], 'HF: the lower half hangs under the fold, its lower edge towards the cabinet: ' + bot + ' / ' + top);
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('FAIL: ' + e.message);
    process.exitCode = 1;
  }
})();
