// ef1: the glow of the flow follows the drawn axis of the pipe / cable (arcs, port stubs, tees), the particles stand at an even step along the arc,
// the flash of a circuit goes panel → every consumer → back on an interval of 5–10 s (a fixed seed), water goes from the source, sewage to the riser.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('villa');
    changed();
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0)];
    const len3 = v => Math.hypot(v[0], v[1], v[2]);
    // distance from a point to a 3D polyline
    const dLine = (p, L) => {
      let best = Infinity;
      for (let i = 0; i + 1 < L.length; i++) {
        const a = L[i],
          w = sub(L[i + 1], a),
          l2 = w[0] * w[0] + w[1] * w[1] + w[2] * w[2];
        const t = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, (sub(p, a)[0] * w[0] + sub(p, a)[1] * w[1] + sub(p, a)[2] * w[2]) / l2));
        best = Math.min(best, len3(sub(p, [a[0] + w[0] * t, a[1] + w[1] * t, (a[2] || 0) + w[2] * t])));
      }
      return best;
    };
    const dAny = (p, Ls) => Math.min(...Ls.map(L => dLine(p, L)));
    // 1. pipes: every point of a run and every particle lies within 1 mm of the axis of the drawn pipe
    let planGap = 0,
      checked = 0;
    for (const sys of ['hvs', 'gvs', 'k']) {
      const pe = S.ents.find(e => e.type === 'pipe' && e.sys === sys);
      const P = flowPathOf(pe);
      ok(P && P.runs.length, sys + ': path');
      for (const r of P.runs) {
        const e = S.ents.find(x => x.id === r.id);
        const axis = pipeAxis3(e);
        ok(axis.length >= 2, 'axis of pipe ' + r.id);
        const plan = e.pts.map((p, i) => [p.x, p.y, pipeZ(e)[i]]);
        const q = glowResample(r.pts, GLOW.step);
        for (const p of r.pts.concat(q.p)) {
          ok(dAny(p, [axis]) <= 1, `${sys} pipe ${r.id}: the glow is ${dAny(p, [axis]).toFixed(2)} mm off the drawn axis`);
          planGap = Math.max(planGap, dLine(p, plan));
          checked++;
        }
      }
    }
    ok(checked > 500, 'many points checked: ' + checked);
    // the arcs of the bends are followed: the glow leaves the plan polyline (a rounded turn is not the sharp corner of the plan)
    ok(planGap > 5, 'the glow follows the arcs, not the plan polyline: max gap to the plan ' + planGap.toFixed(1) + ' mm');
    // 2. cables: the same for the engineering route and for the plain one
    for (const eng of [true, false]) {
      S.elec.eng = eng;
      changed();
      for (const g of [1, 3]) {
        const w = S.ents.find(e => e.type === 'wire' && e.group === g);
        const P = flowPathOf(w);
        ok(P && P.kind === 'power' && P.runs.length > 5, 'cable path of group ' + g);
        for (const r of P.runs) {
          const we = S.ents.find(x => x.id === r.id);
          const ax = wireAxes3(we);
          for (const p of r.pts.concat(glowResample(r.pts, GLOW.stepWire).p))
            ok(dAny(p, ax) <= 1, `eng=${eng} cable ${r.id}: ${dAny(p, ax).toFixed(2)} mm off the drawn axis`);
        }
      }
    }
    S.elec.eng = true;
    changed();
    // 3. an even step along the arc: the distance along the line between neighbours is the same on a straight piece and on a bend
    const pa = flowPathOf(S.ents.find(e => e.id === 288));
    const ra = pa.runs.find(r => r.id === 288);
    const Q = glowResample(ra.pts, GLOW.step);
    for (let i = 1; i < Q.s.length; i++) ok(Math.abs(Q.s[i] - Q.s[i - 1] - Q.step) < 1e-6, 'uniform arc step');
    ok(Math.abs(Q.step - GLOW.step) < GLOW.step * 0.2, 'the step is the wanted one: ' + Q.step);
    // no lumps at the bends: on a drawn pipe the chords between neighbours are the step (a few tight overlapping bends of the model aside)
    let shortN = 0;
    for (let i = 1; i < Q.p.length; i++) if (len3(sub(Q.p[i], Q.p[i - 1])) < 0.9 * Q.step) shortN++;
    ok(shortN <= Q.p.length * 0.05, 'few short chords on the drawn pipe: ' + shortN + ' of ' + Q.p.length);
    // … and on a clean arc of R 80 between two straights none at all, the count in every window of 100 mm of arc is the same
    const arc = [[0, 0, 0], [500, 0, 0]];
    for (let k = 1; k <= 20; k++) arc.push([500 + 80 * Math.sin((k / 20) * Math.PI / 2), 80 - 80 * Math.cos((k / 20) * Math.PI / 2), 0]);
    arc.push([580, 580, 0]);
    const QA = glowResample(arc, GLOW.step);
    for (let i = 1; i < QA.p.length; i++) ok(len3(sub(QA.p[i], QA.p[i - 1])) > 0.9 * QA.step, 'no lump on the arc: ' + len3(sub(QA.p[i], QA.p[i - 1])));
    const win = (lo, hi) => QA.s.filter(x => x >= lo && x < hi).length;
    ok(Math.abs(win(520, 620) - win(100, 200)) <= 1 && Math.abs(win(560, 660) - win(100, 200)) <= 1, 'the same density on the arc and on the straight');
    ok(Math.abs(glowLen(ra.pts) - Q.len) < 1e-6, 'the cloud has the length of the axis');
    // 4. the path is continuous through the nodes: where two pipes join the axes meet (the demo has a sewer tee whose branch is 200 mm
    // off the main in height: there the glow gets a lead through the node, so the particles of the two pipes are never a step apart)
    let leads = 0;
    for (const sys of ['hvs', 'gvs', 'k']) {
      const P = flowPathOf(S.ents.find(e => e.type === 'pipe' && e.sys === sys));
      const L = glowLayout(P, GLOW.step);
      const byTo = new Map();
      for (const r of P.runs) byTo.set(r.to, (byTo.get(r.to) || []).concat([r.pts[r.pts.length - 1]]));
      const P3 = i => [L.pos[3 * i], L.pos[3 * i + 1], L.pos[3 * i + 2]];
      for (const rg of L.ranges) {
        const r = P.runs[rg.i];
        const ends = /^j/.test(String(r.from)) ? byTo.get(r.from) || [] : [];
        if (!ends.length) continue;
        // the first particle of the run is within a step and a half of the end of a run that arrives at the node
        const d = Math.min(...ends.map(e => len3(sub(P3(rg.from), e))));
        ok(d <= GLOW.step * 1.6, `${sys}: the glow of run ${r.id} starts ${d.toFixed(0)} mm from the node`);
        if (rg.lead) leads++;
      }
    }
    ok(leads >= 1, 'a lead through the node where the axes stand apart: ' + leads);
    // 5. the flash: intervals of 5–10 s (the fixed seed gives the same times), from the panel to every consumer and back
    const w1 = S.ents.find(e => e.type === 'wire' && e.group === 1);
    const Pw = flowPathOf(w1);
    const T = glowTree(Pw.runs);
    ok(T.roots.length === 1 && T.dmax > 3000, 'the circuit has one source and a far consumer: ' + T.dmax);
    const C1 = pulseClock(7, 'g1'),
      C2 = pulseClock(7, 'g1'),
      C3 = pulseClock(8, 'g1');
    const st = C1.starts(40);
    ok(st[0] >= GLOW.firstMin && st[0] <= GLOW.firstMax, 'the first flash soon: ' + st[0]);
    for (let i = 1; i < st.length; i++) ok(st[i] - st[i - 1] >= 5 && st[i] - st[i - 1] <= 10, 'interval 5–10 s: ' + (st[i] - st[i - 1]));
    ok(JSON.stringify(st) === JSON.stringify(C2.starts(40)), 'same seed, same times');
    ok(JSON.stringify(st) !== JSON.stringify(C3.starts(40)), 'another seed, other times');
    ok(pulseClock(7, 'g2').starts(3).join() !== st.slice(0, 3).join(), 'another circuit, other times');
    const v = pulseSpeed(T.dmax),
      life = pulseLife(T.dmax);
    ok(v >= GLOW.vMin && v <= GLOW.vMax, 'speed within the limits: ' + v);
    ok(T.dmax / v >= 0.4 && T.dmax / v <= 1.5, 'the way to the farthest consumer takes about a second: ' + (T.dmax / v).toFixed(2) + ' s');
    ok(life < GLOW.pulseMin, 'the flash is over before the next one');
    ok(C1.at(st[0] + 0.01, life) >= 0 && C1.at(st[0] - 0.1, life) < 0 && C1.at(st[0] + life + 0.5, life) < 0, 'the flash lives from its start for its life');
    // the out pulse reaches each consumer, the return pulse comes back to the panel after it
    const gain = (x, leaves, tau) => pulseGain(x, leaves, tau, v);
    for (const r of T.runs) {
      if (!r.leaves || !r.leaves.length) continue;
      const endX = r.d0 + r.len;
      for (const L of r.leaves) {
        if (Math.abs(L - endX) < 150) {
          ok(gain(endX, r.leaves, endX / v) > 0.8, 'the pulse is at the consumer when it arrives');
          ok(gain(endX, r.leaves, 2 * L / v + 0.05) < 0.5 || r.leaves.length > 1, 'and has left it');
        }
      }
      // the return passes the start of every run on its way to the panel, after it has gone out
      const back = 2 * Math.max(...r.leaves) - r.d0;
      ok(gain(r.d0, r.leaves, back / v) > 0.8, 'the return pulse passes the start of run ' + r.i);
      ok(back / v <= life + 1e-6, 'within the life of the flash');
    }
    // the pulse splits at a branch: both runs from one node are lit at the same age
    const byFrom2 = new Map();
    for (const r of T.runs) byFrom2.set(r.r.from, (byFrom2.get(r.r.from) || []).concat(r));
    const fork = [...byFrom2.values()].find(a => a.length > 1);
    ok(fork, 'the circuit has a branch');
    const tf = (fork[0].d0 + 150) / v;
    for (const r of fork) ok(gain(r.d0 + 150, r.leaves, tf) > 0.8, 'the pulse goes into both branches at the same time');
    // 6. the direction: water from the manifold to the fixtures, sewage to the riser; the flow coordinate grows along the flow
    const Pwater = flowPathOf(S.ents.find(e => e.type === 'pipe' && e.sys === 'hvs'));
    const Lw = glowLayout(Pwater, 60);
    const src = Pwater.sources[0].p;
    const sNear = (L, p) => {
      let b = Infinity,
        sv = 0;
      for (let i = 0; i < L.count; i++) {
        const d = len3(sub([L.pos[3 * i], L.pos[3 * i + 1], L.pos[3 * i + 2]], p));
        if (d < b) {
          b = d;
          sv = L.s[i];
        }
      }
      return sv;
    };
    ok(sNear(Lw, src) < 800, 'the flow coordinate of water is 0 at the manifold: ' + sNear(Lw, src));
    for (const sk of Pwater.sinks) ok(sNear(Lw, sk.p) > 800, 'the fixture ' + sk.name + ' is downstream');
    const Psew = flowPathOf(S.ents.find(e => e.type === 'pipe' && e.sys === 'k'));
    const Ls = glowLayout(Psew, 60);
    const riser = Psew.sinks[0].p;
    const sRiser = sNear(Ls, riser);
    ok(sRiser > Ls.dmax * 0.8, 'sewage ends at the riser: s=' + sRiser + ' of ' + Ls.dmax);
    // every fixture is upstream of the riser (the one that stands at the riser itself may share its nearest particle)
    for (const sc of Psew.sources) ok(sNear(Ls, sc.p) <= sRiser + 1e-6, 'sewage starts at the fixture ' + sc.name + ': s=' + sNear(Ls, sc.p).toFixed(0) + ' riser s=' + sRiser.toFixed(0) + ' dmax=' + Ls.dmax.toFixed(0));
    ok(Psew.sources.filter(sc => sNear(Ls, sc.p) < sRiser * 0.9).length >= 4, 'most fixtures are well upstream of the riser');
    // 7. the budget of the particles: the step grows with the length so that the count stays within the limit
    const all = S.ents.filter(e => e.type === 'pipe' || e.type === 'wire').map(e => flowPathOf(e)).filter(Boolean);
    const uniq = [...new Set(all)];
    const tot = uniq.reduce((s, P) => s + P.runs.reduce((a, r) => a + glowLen(r.pts), 0), 0);
    for (const lim of [GLOW.maxPhone, GLOW.maxDesktop]) {
      const mul = Math.max(1, glowStep(tot, GLOW.step, lim) / GLOW.step);
      const cnt = uniq.reduce((n, P) => n + glowLayout(P, GLOW.step * mul).count, 0);
      ok(cnt <= lim * 1.1 + uniq.length * 4, `budget ${lim}: ${cnt} particles for ${(tot / 1000).toFixed(0)} m of lines`);
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 80);
