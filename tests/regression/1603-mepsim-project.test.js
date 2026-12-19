// The simulation of the sewer over a real assembly of the project (blocks/mep/mepsim-core.js: mepsimNet, the scenarios S.x.sim): the network is read from
// the assembly POLO-KAL NG (the inner diameters of Poloplast, the rows of the table А.1 by the kinds of the fixtures — plumbing/asm-sewer-sim.js), the
// flows follow the scenario, the scenarios are kept in the project (one undo step, the project file), the result is not; in the view-only mode (a phone)
// the scenarios are kept for the session and the project is not touched.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, e) => Math.abs(a - b) <= e;
    window.__legacySample = false;
    S.ents.length = 0;
    delete S.x.sim;
    documentState.docVer++;
    const F = (kind, x, y, rot, cfg) =>
      addEnt({ type: 'fix', kind, p: P(x, y), rot, cfg: { ...FIXK[kind].cfg(), ...(cfg || {}) }, layer: 'Сантехника' });
    const wc = F('wcfloor', 900, 500, Math.PI);
    const sinkF = F('sink', 1800, 300, Math.PI);
    const drain = F('fdrain', 2400, 1200, 0);
    const riser = F('riserK', 3300, 300, Math.PI, { sser: 'polokal' });
    documentState.docVer++;
    const Y = asmSys('polokal');
    ok(Y.sim && Y.sim.di(110) === 103.2 && Y.sim.di(50) === 46 && Y.sim.di(40) === 36.4 && /Poloplast/.test(Y.sim.diSrc), 'the inner diameters of the series: Poloplast');
    // --- the rows of the fixtures
    const row = (f, d) => Y.sim.fix(f, { d });
    ok(row(wc, 110).row === 'wc' && row(sinkF, 50).row === 'basin' && row(drain, 50).row === 'trap50' && row(drain, 110).row === 'trap100', 'a toilet, a basin, a floor drain by its DN');
    ok(row(drain, 50).w === false && row(wc, 110).w === true, 'a drain draws no water: it is not counted in N');
    ok(row({ type: 'fix', kind: 'shower', cfg: { base: 'tray' } }, 50).row === 'showerLow' && row({ type: 'fix', kind: 'shower', cfg: { base: 'channel' } }, 50).row === 'trap50', 'a shower: a tray or a drain');
    ok(row({ type: 'fix', kind: 'bath', cfg: {} }, 50).row === 'bath' && row({ type: 'fix', kind: 'ksink', cfg: {} }, 50).row === 'ksink' && row({ type: 'fix', kind: 'washer', cfg: {} }, 50).row === 'washer', 'a bath, a kitchen sink, a washing machine');
    ok(row({ type: 'fix', kind: 'drycab', cfg: {} }, 32) === null && row(riser, 110) === null, 'a kind without a row of the table: null');
    // --- an assembly: a DN110 run of 2,4 m at 20 mm/m from the toilet to the riser, a DN50 run of 1,2 m at 30 mm/m from the basin beside it
    const a = asmAdd('polokal', {
      name: 'К1 · проба',
      p: P(3300, 500),
      z: 100,
      fill(c) {
        const l1 = asmLine(Y, c, [0, 0, 0], [-2400, 0, 48], 110);
        ok(l1.ok && l1.ids.length >= 2, 'the DN110 line is cut into pipes: ' + JSON.stringify(l1.pieces && l1.pieces.map(p => p.len)));
        c.ext.push({ part: l1.ids[0], port: 'a', to: { ent: riser.id, port: 'k' } });
        c.ext.push({ part: l1.ids[l1.ids.length - 1], port: 'b', to: { ent: wc.id, port: 'k' } });
        const l2 = asmLine(Y, c, [0, 400, 0], [-1200, 400, 36], 50);
        ok(l2.ok, 'the DN50 line');
        c.ext.push({ part: l2.ids[l2.ids.length - 1], port: 'b', to: { ent: sinkF.id, port: 'k' } });
      }
    });
    const net = mepsimNet(Y);
    ok(net.parts.length === a.parts.length && net.parts.every(p => p.pipe && p.ports.length === 2), 'the parts of the assembly: ' + net.parts.length);
    ok(net.docks.length === 3 && net.docks.filter(d => d.sink).length === 1, 'the docks: the riser is the sink, two fixtures');
    const fwc = net.docks.find(d => d.ent === wc.id),
      fsk = net.docks.find(d => d.ent === sinkF.id);
    ok(fwc.fx.row === 'wc' && fwc.fx.key === wc.id + ':k' && fsk.fx.row === 'basin' && fwc.fx.w, 'the fixtures with their rows: ' + JSON.stringify([fwc.fx, fsk.fx]));
    // --- the flows by the scenario
    let r = simSolve(net, { mode: 'man', on: { [wc.id + ':k']: 1, [sinkF.id + ':k']: 1 } });
    const big = r.segs.filter(s => s.dn === 110),
      small = r.segs.filter(s => s.dn === 50);
    ok(big.length >= 2 && big.every(s => near(s.q, 1.6, 1e-9) && near(s.i, 0.02, 1e-4) && s.di === 103.2), 'DN110: 1,6 l/s, i 0,02, di 103,2 mm');
    ok(big.every(s => near(s.hd, 0.2536, 0.003) && near(s.v, 0.959, 0.004) && s.st === 'ok'), 'DN110: h/d 0,254, V 0,96 m/s (the test 1600): ' + big[0].hd);
    ok(small.every(s => near(s.q, 0.15, 1e-9) && near(s.i, 0.03, 1e-4) && near(s.v, 0.573, 0.004)), 'DN50: 0,15 l/s, V 0,57 m/s');
    ok(near(r.total, 1.75, 1e-9) && r.notes.length === 1 && /нижний свободный конец/.test(r.notes[0].msg), 'the DN50 run is not docked with the riser: its lowest free end is the outlet (a note)');
    ok(!r.errs.length, 'no errors: ' + JSON.stringify(r.errs.map(e => e.msg)));
    // the pieces are drawn along the flow, in the level
    const first = big.find(s => Math.abs(s.pts[s.pts.length - 1][0] - 3300) < 60);
    ok(first && first.pts[0][0] < first.pts[1][0] && first.pts[0][2] > first.pts[1][2] && near(first.pts[1][2], 100, 30), 'the last piece ends at the riser, the water runs down to it: ' + JSON.stringify(first && first.pts));
    // --- one rule of the least slope for the checks of the assembly and for the simulation: 1/D (СП 30.13330.2020, 19.1; sewSlopeMin), not the table SEW_MIN
    ok(net.imin === Y.slopeMin && [40, 50, 110].every(d => Y.slopeMin(d) === sewSlopeMin(d)) && near(Y.slopeMin(110), 1 / 110, 1e-12) && near(Y.slopeMin(50), 0.02, 1e-12), 'the checks and the simulation take one function');
    // the piece of the DN50 run docked with the basin (a turn of one piece carries the pieces that hang on it: one piece is tried)
    const p50 = a.parts.filter(p => p.k === 'run' && p.prm.d === 50 && a.ext.some(x => x.part === p.id));
    const slopeRem = () => asmChecks(a).filter(c => p50.some(p => p.id === c.part) && /меньше наименьшего/.test(c.msg));
    for (const p of p50) mepmSetSlope(Y, a, p.id, 0.025);
    ok(!slopeRem().length, 'DN50 at 25 mm/m: over 1/D = 20 mm/m, no remark (the old table wanted 30): ' + JSON.stringify(slopeRem().map(c => c.msg)));
    let r2 = simSolve(mepsimNet(Y), { mode: 'man', on: { [sinkF.id + ':k']: 1 } });
    ok(!r2.errs.some(e => e.code === 'noclean'), 'the simulation agrees: no error on the DN50 pieces: ' + JSON.stringify(r2.errs.map(e => e.msg)));
    for (const p of p50) mepmSetSlope(Y, a, p.id, 0.015);
    ok(p50.length === 1 && slopeRem().length === 1 && slopeRem().every(c => /уклон 15 мм\/м меньше наименьшего 20 мм\/м \(1\/D; СП 30\.13330\.2020, п\. 19\.1/.test(c.msg)), 'DN50 at 15 mm/m: the remark names 1/D and the norm: ' + JSON.stringify(slopeRem().map(c => c.msg)));
    r2 = simSolve(mepsimNet(Y), { mode: 'man', on: { [sinkF.id + ':k']: 1 } });
    ok(r2.errs.some(e => e.code === 'noclean' && /уклон 15 мм\/м меньше 1\/D = 20 мм\/м/.test(e.msg)), 'the simulation: the same limit 20 mm/m: ' + JSON.stringify(r2.errs.map(e => e.msg)));
    for (const p of p50) mepmSetSlope(Y, a, p.id, 0.03);
    // --- the scenarios are kept in the project: one undo step each change, the result is not kept
    ok(!S.x.sim && mepsimScn('k', false).n === 'Сценарий 1' && !S.x.sim, 'reading the scenario writes nothing');
    const depth = documentState.undoS.length;
    mepsimScnDo('k', false, (st, cur) => {
      cur.on[wc.id + ':k'] = 1;
      cur.n = 'Утро';
    });
    ok(documentState.undoS.length === depth + 1 && S.x.sim.k.list.length === 1 && S.x.sim.k.list[0].on[wc.id + ':k'] === 1, 'the scenario is written by one undo step: ' + JSON.stringify(S.x.sim));
    mepsimScnAdd('k', false, false);
    mepsimScnDo('k', false, (st, cur) => {
      cur.mode = 'norm';
      cur.U = 4;
    });
    ok(S.x.sim.k.list.length === 2 && S.x.sim.k.cur === 2 && mepsimScn('k', false).mode === 'norm' && mepsimScn('k', false).U === 4, 'a second scenario is the current one');
    r = simSolve(net, mepsimScn('k', false));
    // by hand: P = 11,6·4 / (0,3·2·3600) = 0,021481; one fixture on each run: α(0,021481) = 0,21796 → q_tot = 0,3269; 0,3269 + 1,6 + 0,3269 + 0,15 = 2,4039 l/s
    ok(r.mode === 'norm' && big.length && near(r.total, 2.4039, 1e-4), 'the design flows of the two outlets: ' + r.total);
    const txt = snapshot();
    ok(/"sim":\{"k":\{"cur":2/.test(txt) && !/"segs"/.test(txt) && !/"errs"/.test(txt), 'the project file keeps the scenarios and no result');
    undo();
    undo();
    ok(S.x.sim.k.list.length === 1 && S.x.sim.k.list[0].n === 'Утро', 'undo takes the second scenario away');
    restore(txt);
    ok(S.x.sim.k.list.length === 2 && S.x.sim.k.list[0].n === 'Утро' && S.x.sim.k.list[0].on[wc.id + ':k'] === 1 && mepsimScn('k', false).U === 4, 'the scenarios come back with the project');
    // --- view only: the scenarios of the session, the project is not touched
    const before = JSON.stringify(S.x.sim),
      d2 = documentState.undoS.length;
    mepsimScnDo('k', true, (st, cur) => {
      cur.mode = 'man';
      cur.on = { [sinkF.id + ':k']: 1 };
    });
    ok(JSON.stringify(S.x.sim) === before && documentState.undoS.length === d2, 'the view-only mode changes nothing in the project');
    ok(mepsimScn('k', true).mode === 'man' && mepsimScn('k', true).on[sinkF.id + ':k'] === 1 && mepsimScn('k', true).U === 4, 'the scenario of the session starts from the one of the project and is changed');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
}, 50);
