// The water supply in the MEP mode (plumbing/asm-water.js, asm-water-mep.js), without the 3D: the systems TECEflex and PPR in the media ХВС / ГВС /
// recirculation, the ports of the press fittings (the end of the pipe at the stop of the record), the rules of the joints (press — pipe by Ø, a coupling
// between two pipe ends, threads, the media, the port of a fixture takes a thread), the start from the outlet of the manifold with the eurocone connector,
// the line of the coil PE-Xc (one piece, no cut), the tee in a cut, the wall elbow docked with the port of the sink and the angle valve in it, the
// specification rows (the auto route names, a press sleeve on every press end, the coil, the sticks of PPR), a holder set by hand (to the wall, its turn),
// the bend under 5·D, the systems without the slope.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    if (S.x) delete S.x.asmVar;
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    const W = (ax, ay, bx, by) =>
      addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    W(0, 0, 3600, 0);
    W(3600, 0, 3600, 2400);
    W(3600, 2400, 0, 2400);
    W(0, 2400, 0, 0);
    const w0 = S.ents.find(e => e.type === 'wall');
    const pl = placeOnWall(add(w0.a, mul(wallInfo(w0).u, 900)), 'wall');
    const mf = addEnt({
      type: 'fix',
      kind: 'manifold',
      p: pl.p,
      rot: pl.rot,
      host: pl.host,
      z: 0,
      cfg: mfDefault('water', 'plumber'),
      layer: ensureLayer('Сантехника')
    });
    const sink = addEnt({
      type: 'fix',
      kind: 'sink',
      p: P(2600, 100),
      rot: Math.PI,
      cfg: FIXK.sink.cfg(),
      layer: 'Сантехника'
    });
    documentState.docVer++;

    // --- 1. the systems
    for (const id of ['teceflex', 'teceflex-gvs', 'teceflex-gvc', 'ppr', 'ppr-gvs', 'ppr-gvc'])
      ok(
        asmSys(id) && asmSys(id).var === 'water' && !asmSys(id).slopeMin,
        'the system ' + id + ' (the variant water, no slope)'
      );
    const Y = asmSys('teceflex'),
      kit = Y.kit;
    ok(Y.med === 'hvs' && asmSys('teceflex-gvs').med === 'gvs' && asmSys('teceflex-gvc').med === 'gvc', 'the media');
    const pal = Y.palette();
    for (const f of ['pipe', 'bend', 'elbow', 'tee', 'coupling', 'reducer', 'walle', 'euro', 'plate2', 'angv'])
      ok(
        pal.some(i => i.fit === f),
        'the palette of TECEflex has ' + f
      );
    ok(
      !pal.some(i => /Пресс-втулка/.test(i.n)),
      'the press sleeves are not parts of the palette: they come with the fittings'
    );
    const item = id => pal.find(i => i.prm.rec === id);

    // --- 2. the ports: the end of the pipe at the stop of the record (the point c on the axis + stop)
    const el = kit.make('lib', { prm: { rec: 'tece-767016' } });
    const qa = kit.ports(el).find(q => q.id === 'a');
    ok(
      qa.conn === 'press' && qa.size === 16 && Math.abs(qa.p[0] - 15.2) < 0.01,
      'the elbow 767016: a press port, the pipe stops 15.2 mm in: ' + qa.p
    );
    const wl = kit.make('lib', { prm: { rec: 'tece-768516' } });
    const qb = kit.ports(wl).find(q => q.id === 'b');
    ok(qb.conn === 'thrf' && qb.size === '1/2', 'the wall elbow: a female thread ½″');
    const vv = kit.make('lib', { prm: { rec: 'tece-052170699' } });
    const vin = kit.ports(vv).find(q => q.id === 'in'),
      vout = kit.ports(vv).find(q => q.id === 'out');
    ok(
      vin.conn === 'thrm' && vin.size === '1/2' && vout.closed,
      'the angle valve: a male ½″ in, the outlet goes to the hose'
    );

    // --- 3. the joints
    const pipe = d => kit.ports(kit.make('run', { prm: { d, len: 300 } }))[0];
    ok(asmJointOf(qa, pipe(16)).st === 'ok', 'a pipe Ø16 in a press port Ø16');
    const j20 = asmJointOf(qa, pipe(20));
    ok(
      j20.st === 'bad' && /Ø20/.test(j20.why) && /766503/.test(j20.why),
      'a pipe Ø20 in a press port Ø16: no, the reducer is named: ' + j20.why
    );
    const jpp = asmJointOf(pipe(16), pipe(16));
    ok(jpp.st === 'via' && jpp.via.art === '766016', 'two pipe ends: through the coupling 766016');
    ok(asmJointOf(vin, qb).st === 'ok', 'a male ½″ into a female ½″');
    const w34 = kit.ports(kit.make('lib', { prm: { rec: 'tece-768525' } })).find(q => q.id === 'b');
    ok(asmJointOf(vin, w34).st === 'bad', 'a male ½″ into a female ¾″: no');
    const Yg = asmSys('teceflex-gvs');
    const qg = Yg.kit.ports(Yg.kit.make('run', { prm: { d: 16, len: 300 } }))[0];
    ok(asmJointOf(qa, qg).st === 'bad' && /Разные системы/.test(asmJointOf(qa, qg).why), 'ХВС and ГВС do not join');
    const fixw = { id: 'x', p: [0, 0, 0], d: [0, 0, 1], kind: 'fixw', pd: 16, sys: 'hvs', stop: 0 };
    ok(
      asmJointOf(fixw, qb).st === 'ok' && asmJointOf(fixw, pipe(16)).st === 'bad',
      'the port of a fixture takes a thread, not a bare pipe end'
    );

    // --- 4. the ports of the manifold and of the sink; the start from the outlet with the eurocone connector
    const xps = mepmXPorts(null, Y).map(x => ({ ...x, ...(k => ({ conn: k.conn, dw: k.dir }))(Y.xport(x.raw)) }));
    const xm = xps.find(x => x.ent === mf.id && x.pd === 16),
      xs = xps.find(x => x.ent === sink.id);
    ok(
      xm && xs && xm.conn === 'fixw' && xs.conn === 'fixw',
      'the outlets of the manifold and the port of the sink are threads'
    );
    const depth = documentState.undoS.length;
    const r1 = mepmStartAt(Y, null, item('tece-763616'), xm, 0, 0, 'ХВС · кухня');
    const e = r1.e;
    ok(
      e && e.sys === 'teceflex' && documentState.undoS.length === depth + 1,
      'the assembly is created by one undo step'
    );
    ok(
      e.ext.length === 1 && e.ext[0].to.ent === mf.id && asmDocks(e)[0].gap < 1,
      'the connector is docked with the outlet: ' + JSON.stringify(asmDocks(e).map(d => d.gap))
    );
    ok(
      r1.next && kit.ports(r1.part).find(q => q.id === r1.next.port).conn === 'press',
      'the chain goes on from the press end'
    );

    // --- 5. the line of the coil: one piece of any length, no coupling
    let L1 = null;
    asmDo(e, a => {
      L1 = asmLine(Y, a, null, null, 16, { from: r1.next, len: 2600 });
    });
    ok(
      L1.ok && L1.ids.length === 1 && L1.pieces[0].len === 2600,
      'the line of the coil is one piece: ' + JSON.stringify(L1.pieces)
    );
    const run = asmPart(e, L1.ids[0]);
    ok(asmLinkOf(e, { part: r1.part.id, port: r1.next.port }), 'the pipe is linked with the connector');

    // --- 6. a tee in the cut of the pipe
    let br = null;
    asmDo(e, a => {
      br = asmBranch(Y, a, run.id, 900, { kind: 'lib', prm: { rec: 'tece-760016' } }, { side: [1, 0, 0] });
    });
    ok(br.ok && br.tee && br.piece, 'the tee stands in the cut: ' + (br.msgs || []).join(' '));
    ok(
      kit.ports(br.tee).filter(q => asmLinkOf(e, { part: br.tee.id, port: q.id })).length === 2,
      'the run of the tee is linked with the two pieces'
    );

    // --- 7. the wall elbow at the port of the sink, the angle valve in it
    let r2 = null;
    asmDo(e, a => {
      r2 = mepmStartAt(Y, a, item('tece-768516'), xs, 0, 0);
    });
    ok(
      r2.part && e.ext.some(x => x.to.ent === sink.id && x.port === 'b'),
      'the wall elbow is docked with the sink by its thread'
    );
    let r3 = null;
    asmDo(e, a => {
      r3 = mepmInsert(Y, a, item('tece-052170699'), { part: r2.part.id, port: 'b' }, 0, 0);
    });
    ok(
      r3.part && asmLinkOf(e, { part: r3.part.id, port: 'in' }),
      'the valve is screwed into the wall elbow: ' + r3.msg
    );

    // --- 8. the specification: the names of the auto route
    const rows = new Map();
    XT.asm.spec(e, (s_, k, init, f) => {
      const r = { q: 0, ids: [] };
      f(r);
      rows.set(init.name, (rows.get(init.name) || 0) + r.q);
    });
    const q = n => [...rows].filter(([k]) => k.includes(n)).reduce((s, x) => s + x[1], 0);
    ok(q('TECE 763616') === 1 && q('TECE 760016') === 1 && q('TECE 768516') === 1, 'the fittings by their articles');
    // a sleeve on every press end: the connector 1, the tee 3, the wall elbow 1
    ok(q('TECE 704016') === 5, 'a press sleeve on every press end: ' + q('TECE 704016'));
    ok(Math.abs(q('Ø16 · В1') - 2.6) < 0.06, 'the pipe in metres: ' + q('Ø16 · В1'));
    ok(Math.abs(q('бухта, с запасом 10%') - q('Ø16 · В1') * 1.1) < 1e-6, 'the coil with the margin of 10 %');
    ok(q('Schell 052170699') === 1, 'the angle valve');
    ok(
      [...rows.keys()].every(n => !/Труба .*Ø16 .*\(PE-Xc\)$/.test(n)),
      'the pipe is counted once'
    );

    // --- 9. the checks: the open ports (the branch of the tee, the end of the pipe, the press end of the wall elbow), the valve outlet is not open
    const ch = asmChecks(e).map(c => c.msg);
    ok(
      ch.some(m => /Тройник.*открыт/.test(m)) && ch.some(m => /Уголок с настенным.*«a» открыт/.test(m)),
      'the open ports: ' + ch.join(' | ')
    );
    ok(!ch.some(m => /вентиль.*открыт/i.test(m)), 'the outlet of the valve goes to the hose: not open');

    // --- 10. a holder set by hand: on the pipe, to the nearest wall; its turn
    const host = e.parts.find(p => p.k === 'run' && p.prm.len > 500);
    const hc = Y.clampAt(e, host.id, 300, {});
    ok(
      hc.part && ['wall', 'slab', 'ceil'].includes(hc.part.prm.kind),
      'the holder has a support: ' + JSON.stringify(hc.part && hc.part.prm)
    );
    asmDo(e, a => {
      a.parts.push(hc.part);
    });
    const t0 = hc.part.prm.t;
    asmDo(e, a => {
      Y.clampTurn(a, hc.part.id, 90);
    });
    ok(asmPart(e, hc.part.id).prm.man, 'the turn sets the direction by hand');
    ok(asmSummary(e).fixes === 1, 'the holder is a fastener of the assembly');
    const rows2 = asmSpecRows(e).filter(r => /Держатель-гребёнка/.test(r.name));
    ok(rows2.length === 1 && rows2[0].q === 1, 'the row of the holder: ' + JSON.stringify(rows2));
    ok(isFinite(t0), 'the distance to the support');
    ok(
      Y.clampOffer(e).parts.length === 0 && Y.clampOffer(e).none.includes(16),
      'no step of the holders without a source'
    );

    // --- 11. a bend under 5·D
    const bd = kit.make('bend', { prm: { d: 16, R: 40, ang: 90 } });
    asmDo(e, a => {
      a.parts.push(bd);
    });
    ok(
      asmChecks(e).some(c => c.part === bd.id && /5·D = 80/.test(c.msg)),
      'a bend of R 40 for Ø16 is under 5·D'
    );
    ok(Y.bendR(20) === 100, 'the least radius 5·D');

    // --- 12. PPR: the sticks of 4 m and the couplings
    const Yp = asmSys('ppr');
    const ep = asmNew('ppr', { name: 'PPR' });
    const Lp = asmLine(Yp, ep, [0, 0, 300], [9000, 0, 300], 20, {});
    ok(
      Lp.ok && Lp.pieces.length === 3 && ep.parts.filter(p => p.k === 'lib').length === 2,
      'PPR: 9 m — three sticks and two couplings: ' + JSON.stringify(Lp.pieces)
    );
    const rp = asmSpecRows(ep);
    ok(
      rp.some(r => /палок по 4 м/.test(r.name) && r.q === 3),
      'PPR: the sticks with the margin of 5 %'
    );
    ok(rp.filter(r => /Муфта Ø20 \(PPR\)/.test(r.name)).length === 2, 'PPR: the couplings by the generic names');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
