// TASK-dm1: гофры раскладываются по свободным вводам подрозетника: три сверху, лишние идут рядом с коробкой к нижним косым вводам; не касаются друг друга, коробок
// и соседних устройств, не проходят по проёму; места нет — замечание. Гофра Ø25 кончается перед коробкой, внутрь входит кабель (кабель 3×6 и ввод Ø20).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    await new Promise(r => setTimeout(r, 300));
    S.wtypes.push({ id: 'wt_dm1', kind: 'layers', layers: [{ m: 'Газобетон D500', th: 200 }], name: 'Газобетон 200', auto: false });
    const bump = () => {
      documentState.docVer++;
      issVer = -1;
    };
    let w;
    const scene = () => {
      S.ents.length = 0;
      addEnt({ type: 'ceil', kind: 'slab', pts: [P(-500, -3000), P(4500, -3000), P(4500, 3000), P(-500, 3000)], z: 2700 });
      w = addEnt({ type: 'wall', a: P(0, 0), b: P(4000, 0), th: 200, h: 2700, z: 0, wt: 'wt_dm1', layer: 'Стены' });
    };
    const dev = (x, n = 1, orient = 'h') => {
      const e = addEnt({ type: 'dev', kind: 'sock1', p: P(x, 100), rot: 0, z: 900, group: 1, blk: { posts: n, orient, series: SERIES[0], mods: Array(n).fill('s'), box: 'auto', col: 'белый' } });
      uiHooks.onChanged();
      bump();
      return e;
    };
    const wires = (e, n, cable = 'ВВГнг(А)-LS 3×1,5') => {
      const out = Array.from({ length: n }, (_, i) => addEnt({ type: 'wire', pts: [P(e.p.x, e.p.y), P(600 + i * 600, 1800)], from: e.id, to: null, method: 'ceil', cable, group: 1, z: 2650 }));
      bump();
      return out;
    };
    const segD = (a, b, c, d) => {
      let m = 1e9;
      for (let i = 0; i <= 20; i++)
        for (let j = 0; j <= 20; j++) {
          const p = [0, 1, 2].map(k => a[k] + ((b[k] - a[k]) * i) / 20),
            q = [0, 1, 2].map(k => c[k] + ((d[k] - c[k]) * j) / 20);
          m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
        }
      return m;
    };
    const low = L => {
      const out = [];
      for (let i = 1; i < L.length; i++) if (Math.min(L[i - 1][2], L[i][2]) < 1500) out.push([L[i - 1], L[i]].map(p => [p[0], p[1], Math.min(p[2], 1500)]));
      return out;
    };
    const msg = e => (bump(), validate().filter(i => i.id === e.id && /[Гг]офр/.test(i.msg)));

    // ---------- 1. conduits over the number of the upper knock-outs: to the lower ones, past the box
    for (const [n, orient, k, cable] of [[1, 'h', 4], [1, 'h', 5], [1, 'h', 5, 'ВВГнг(А)-LS 3×2,5'], [2, 'v', 5], [3, 'h', 5]]) {
      scene();
      const e = dev(2000, n, orient),
        ws = wires(e, k, cable),
        E = boxEntries(e),
        name = `${n}${orient}/${k}${cable ? '/Ø20' : ''}`;
      ok(E.length === k && E.every(x => !x.over), name + ': every conduit has its knock-out');
      ok(new Set(E.map(x => x.slot.post + x.slot.id)).size === k, name + ': different knock-outs');
      ok(!msg(e).length, name + ': no remark');
      const W = E.filter(x => x.slot.wrap);
      if (n < 3) ok(W.length === k - 3 && W.every(x => x.slot.dir[2] < 0 && x.up), name + ': the rest come from below: ' + W.length);
      const ax = ws.map(q => wireAxis3(q)[0]),
        LB = boxLayout(e),
        f = devF(e),
        s = devS(e);
      const at = p => [(p[0] - e.p.x) * s.x + (p[1] - e.p.y) * s.y, -((p[0] - e.p.x) * f.x + (p[1] - e.p.y) * f.y), p[2]];
      ax.forEach((L, i) => {
        const q = E.find(x => x.w === ws[i]),
          r = q.gof / 2,
          V = low(L).map(z => z.map(at));
        for (const [a, b] of V)
          for (let t = 0; t <= 20; t++) {
            const c = [0, 1, 2].map(j => a[j] + ((b[j] - a[j]) * t) / 20);
            const own = Math.hypot(c[0] - q.slot.kx, c[2] - q.slot.kz) < r + 14;
            LB.posts.forEach((p, pi) => ok((own && pi === q.slot.post) || Math.hypot(c[0] - p.x, c[2] - p.z) >= 32 + r - 1 || c[1] > LB.rec.meta.dep + r, `${name}: conduit ${i} in the box ${pi}`));
          }
        // the arcs round the box: no sharp corner, the radius of the routes
        for (let j = 1; j < V.length; j++) {
          const u = [0, 1, 2].map(z => V[j - 1][1][z] - V[j - 1][0][z]),
            v = [0, 1, 2].map(z => V[j][1][z] - V[j][0][z]);
          const lu = Math.hypot(...u),
            lv = Math.hypot(...v);
          if (lu < 0.01 || lv < 0.01) continue;
          const deg = (Math.acos(Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / lu / lv)) * 180) / Math.PI;
          ok(deg < 13, `${name}: a corner of ${deg.toFixed(1)}° on conduit ${i}`);
          if (q.slot.wrap && deg > 3 && Math.abs(u[1]) < 0.01 && Math.abs(v[1]) < 0.01 && lu < 25 && lv < 25)
            ok((lu + lv) / 2 / ((deg * Math.PI) / 180) > wireBendR(q.gof) * 0.85, `${name}: the radius ${((lu + lv) / 2 / ((deg * Math.PI) / 180)).toFixed(0)}`);
        }
        for (let j = 0; j < i; j++)
          for (const [a, b] of low(L)) for (const [c, d] of low(ax[j])) ok(segD(a, b, c, d) >= q.gof - 0.5, `${name}: conduits ${i} and ${j}: ${segD(a, b, c, d).toFixed(1)}`);
      });
      if (W.length) {
        // the way round the box is in the length: the length is that of the drawn axis
        for (const w of [W[0].w, E[0].w]) {
          const A = wireAxis3(w).flat();
          let n = 0;
          for (let i = 1; i < A.length; i++) n += Math.hypot(...A[i].map((v, k) => v - A[i - 1][k]));
          ok(Math.abs(wireRoute(w).len - n) < 5, `${name}: the length ${wireRoute(w).len.toFixed(0)}, the axis ${n.toFixed(0)}`);
        }
        // the 3D of the cable follows the entry
        const k1 = wireRouteKey(W[0].w);
        eraseIds([E[0].w.id]);
        bump();
        ok(wireRouteKey(W[0].w) !== k1, name + ': the key of the 3D changes with the entry');
      }
    }

    // ---------- 2. a neighbour on one side, an opening on the other: no place to go past the box — the remark stays
    scene();
    let e = dev(2000);
    wires(e, 4);
    const x4 = () => (bump(), boxEntries(e).filter(x => x.slot.wrap).map(x => Math.sign(x.slot.x)));
    ok(x4().length === 1, 'free on both sides');
    const n1 = dev(2150);
    const side = x4();
    ok(side.length === 1, 'a neighbour: the other side is taken');
    const wrapX = () => {
      const q = boxEntries(e).find(x => x.slot.wrap);
      return q && e.p.x + devS(e).x * q.slot.x;
    };
    ok(wrapX() < 2000, 'away from the neighbour: ' + wrapX());
    addEnt({ type: 'door', host: w.id, t: 1450, w: 800, h: 2100, sill: 0, flip: false, hand: false, cfg: defDoorCfg('std'), layer: 'Двери' });
    ok(!x4().length && msg(e).length === 1 && /больше гофр/.test(msg(e)[0].msg), 'between a door and a neighbour: ' + JSON.stringify(msg(e).map(i => i.msg)));
    eraseIds([n1.id]);
    ok(x4().length === 1 && wrapX() > 2000 && !msg(e).length, 'the neighbour is gone: on its side');

    // ---------- 3. a conduit 25 (the cable 3×6 of a hob)
    scene();
    e = dev(2000);
    const [c6] = wires(e, 1, 'ВВГнг(А)-LS 3×6');
    ok(gofraFor(c6.cable) === 25 && cableOD(c6.cable) <= 20, 'a conduit 25, a cable that fits into the knock-out');
    const B = boxEntries(e)[0];
    ok(B.bare && !B.over && !msg(e).length, 'no remark');
    const cut = boxBareEnd(c6, true);
    const thin = wires(e, 1)[0];
    ok(cut > 50 && cut < 150 && !boxBareEnd(thin, true), 'the bare piece only of the thick one: ' + cut);
    const parts = [];
    wireEng3D(c6).traverse(o => o.userData && o.userData.part && parts.push(o.userData.part));
    ok(parts.some(p => /^Кабель без гофры Ø12,5/.test(p)) && parts.some(p => /Гофра ПВХ Ø25/.test(p)), 'the parts: ' + parts);
    const [a, r] = splitPath([[0, 0, 0], [100, 0, 0], [100, 0, 100]], 130);
    ok(JSON.stringify([a, r]) === JSON.stringify([[[0, 0, 0], [100, 0, 0], [100, 0, 30]], [[100, 0, 30], [100, 0, 100]]]), 'splitPath');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
})();
