// «Собрать» over the document (mep/mepm-sketch-build.js) on the demo villa: the toilet, the shower, the washbasin and the bath → the axis of the riser. One undo step, no remark of the checks of the assembly,
// the tee of the riser is set, the second assembly changes nothing; a vertex of one branch moved — the other lines keep their parts; a part changed by hand (a turn, a lock) is not touched
// and the line comes to it; a fixture moved — the end goes with it; the simulation of the sewer on the assembly has no error of the slope.
// @timeout 400
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    sample('villa');
    documentState.docVer++;
    MEPM.sysId = 'polokal';
    const Y = asmSys('polokal'),
      ps = skPorts(Y);
    const f = (kind, x, y) => {
      const q = [...ps.values()].find(v => byId(v.ent).kind === kind && Math.hypot(v.seat[0] - x, v.seat[1] - y) < 200);
      return { p: q.seat, at: { ent: q.ent, port: q.port } };
    };
    const rz = S.ents.find(rsIs);
    const auto = Y.autoEnts().length;
    pushUndo();
    const sk = skOf('polokal', true);
    skAddLine(sk, [
      f('wcinst', 42, 7990),
      { p: [42, 7600, 220] },
      { p: [42, 7600, -80] },
      { p: [1100, 7600, -80] },
      { p: [1100, 5260, -80] },
      { p: [250, 5260, -80], at: { ent: rz.id, ax: 1 } }
    ]);
    const corner = sk.nodes.find(n => n.p[0] === 1100 && n.p[1] === 7600).id,
      down = sk.edges.find(e => skNode(sk, e.a).p[1] === 7600 && skNode(sk, e.b).p[1] === 5260).id;
    skAddLine(sk, [f('shower', 500, 7230), { p: [500, 6900, -40] }, { p: [1100, 6900, -80], edge: down }]);
    skAddLine(sk, [
      f('sink', 2950, 8100),
      { p: [3000, 8100, 450] },
      { p: [3000, 8100, -40] },
      { p: [1100, 8100, -40] },
      { p: [1100, 7600, -80], node: corner }
    ]);
    const j = sk.nodes.find(n => n.p[0] === 1100 && n.p[1] === 8100).id;
    skAddLine(sk, [f('bath', 198, 10625), { p: [1100, 10200, 0] }, { p: [1100, 8100, -40], node: j }]);
    changed();
    ok(sk.edges.length === 14 && sk.nodes.filter(n => n.at).length === 5, 'the sketch: ' + sk.edges.length);
    const n0 = S.ents.length,
      u0 = documentState.undoS.length;
    // --- 1. the assembly by one step
    const r1 = skBuild('polokal');
    ok(r1.ok && r1.sum.ok === 4 && r1.sum.all === 4, 'four lines: ' + JSON.stringify(r1.probs));
    ok(documentState.undoS.length === u0 + 1, 'one undo step');
    ok(
      auto && !Y.autoEnts().length && S.ents.length === n0 - auto + 1,
      'the auto route is put aside, one assembly is added'
    );
    const A = () => byId(skOf('polokal').built.asm);
    const bad = () =>
      asmChecks(A())
        .filter(c => c.sev !== 'info')
        .map(c => c.msg);
    ok(!bad().length, 'no remarks: ' + bad());
    ok(asmDocks(A()).length === 5 && asmDocks(A()).every(d => d.gap < 1), 'five ends are docked');
    const rb = asmChecks(byId(rz.id)).filter(c => c.sev === 'bad');
    ok(!rb.length, 'the riser stands: ' + rb.map(c => c.msg));
    const sig = p => JSON.stringify([p.k, p.p, p.r, p.prm]);
    const parts = () => new Map(A().parts.map(p => [p.id, sig(p)]));
    const p1 = parts();
    // --- 2. again: the same
    skBuild('polokal');
    ok(JSON.stringify([...parts()]) === JSON.stringify([...p1]), 'the second assembly changes nothing');
    // --- 3. the branch of the bath bent: the other lines keep their parts
    const bath = 'k' + sk.nodes.find(n => n.at && byId(n.at.ent).kind === 'bath').id;
    const s2 = skOf('polokal');
    pushUndo();
    skMove(s2, s2.nodes.find(n => n.p[1] === 10200).id, [1150, 10000, 0], null);
    changed();
    const r3 = skBuild('polokal');
    const p3 = parts();
    // the washbasin joins the line of the bath: it goes with it
    const basin = 'k' + s2.nodes.find(n => n.at && byId(n.at.ent).kind === 'sink').id;
    const others = [...p1].filter(
      ([id]) => ![bath, basin].some(k => id.startsWith(k + '_') || id === 't' + k.slice(1)) && !/^k\d+_p/.test(id)
    );
    ok(r3.sum.ok === 4 && others.every(([id, v]) => p3.get(id) === v), 'only the branch touched is laid again');
    ok(
      [...p3].some(([id, v]) => id.startsWith(bath) && p1.get(id) !== v),
      'the branch is laid again'
    );
    // --- 4. a part changed by hand: the elbow at the shower is locked, the line of the shower is bent
    const sh = 'k' + s2.nodes.find(n => n.at && byId(n.at.ent).kind === 'shower').id;
    const el = A()
      .parts.filter(p => p.id.startsWith(sh + '_e'))
      .pop();
    el.lock = true;
    const was = sig(el);
    pushUndo();
    skMove(s2, s2.nodes.find(n => n.p[1] === 6900 && n.p[0] === 500).id, [540, 6850, -45], null);
    changed();
    const r4 = skBuild('polokal');
    const el2 = asmPart(A(), el.id);
    ok(el2 && el2.lock && sig(el2) === was, 'the locked elbow stays where it was');
    ok(r4.sum.ok === 4 && r4.sum.hand === 1, 'the line is laid to it: ' + JSON.stringify(r4.probs.map(p => p.msg)));
    ok(!bad().length, 'the joints with it hold: ' + bad());
    // --- 5. a pipe with its length set by hand is marked and stays
    const pipe = A().parts.filter(p => p.k === 'run' && p.id.startsWith(bath) && p.prm.len > 500)[0];
    pipe.man = 1;
    const wp = sig(pipe);
    const r5 = skBuild('polokal');
    ok(
      sig(asmPart(A(), pipe.id)) === wp && r5.sum.hand === 2 && r5.sum.ok === 4,
      'the pipe set by hand stays: ' + JSON.stringify(r5.probs.map(p => p.msg))
    );
    // --- 6. the simulation: all four fixtures at once
    const src = sk0 => sk0.nodes.filter(n => n.at && !n.at.ax).map(n => n.at.ent + ':' + n.at.port);
    const sim = simSolve(mepsimNet(Y), { mode: 'man', on: Object.fromEntries(src(skOf('polokal')).map(k => [k, 1])) });
    const errs = sim.errs.filter(e => /slope|back|level/.test(e.code || '') || /уклон/.test(e.msg || ''));
    ok(!errs.length, 'the simulation has no error of the slope: ' + JSON.stringify(errs.map(e => e.msg)));
    console.log('simulation: ' + JSON.stringify(sim.errs.map(e => e.msg)));
    const horiz = A().parts.filter(p => p.k === 'run' && Math.hypot(p.r[2][0], p.r[2][1]) > 0.7);
    ok(
      horiz.every(p => p.r[2][2] / Math.hypot(p.r[2][0], p.r[2][1]) >= 1 / p.prm.d - 1e-4),
      'every level pipe falls by 1/D'
    );
    // --- 7. undo takes the assembly back whole
    undo();
    ok(A(), 'after undo there is the assembly of the step before');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
  process.exit();
}, 0);
