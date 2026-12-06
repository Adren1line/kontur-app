setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    documentState.undoS.length = 0;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const before = snapshot();
    const RUN = 'r1',
      ctx = { runId: RUN, layer: 'Предложение агента' };
    const ops = [
      { op: 'wall', ref: 'w1', a: [0, 0], b: [4000, 0], th: 100, kind: 'gkl', src: 'dwg' },
      { op: 'wall', ref: 'w2', a: [4000, 0], b: [4000, 3000], th: 100, kind: 'gkl', src: 'dwg' },
      { op: 'wall', ref: 'w3', a: [4000, 3000], b: [0, 3000], th: 100, kind: 'gkl', src: 'dwg' },
      { op: 'wall', ref: 'w4', a: [0, 3000], b: [0, 0], th: 100, kind: 'gkl', src: 'dwg' },
      { op: 'door', wall: 'w1', at: 1000, w: 900, swing: 'in', src: 'tz', why: 'по ТЗ' },
      { op: 'window', wall: 'w3', p: [2000, 3000], w: 1200, src: 'dwg', conf: 'high' },
      { op: 'room', ref: 'r', name: 'Комната', p: [2000, 1500], src: 'assumed' },
      { op: 'fix', kind: 'wc', p: [3500, 2800], wall: 'w3', src: 'text' },
      { op: 'bogus' },
      { op: 'door', wall: 'nope', w: 900 }
    ];
    const r = agApply(ops, ctx);
    console.log('errors', JSON.stringify(r.errors.map(e => e.i + ':' + e.msg)));
    ok(r.errors.length === 2, 'errors ' + r.errors.length);
    ok(r.created.length === 8, 'created ' + r.created.length);
    const walls = S.ents.filter(e => e.type === 'wall');
    ok(walls.length === 4, 'walls');
    for (const w of walls) {
      ok(typeOf(w) && typeOf(w).kind === 'knauf', 'wall type ' + w.wt);
      ok(Math.abs(w.th - 125) <= 5, 'th ' + w.th);
      ok(w.layer === 'Предложение агента' && w._aiLayer === 'Стены', 'layers');
      ok(w.ai.run === RUN && w.ai.src === 'dwg', 'ai');
    }
    const d = S.ents.find(e => e.type === 'door'),
      win = S.ents.find(e => e.type === 'window');
    ok(d.host === r.refs.w1 && d.t === 1000, 'door host/at');
    ok(win.host === r.refs.w3 && Math.abs(win.t - 2000) <= 1, 'window host/at ' + win.t);
    ok(d.ai.why === 'по ТЗ' && win.ai.conf === 'high', 'why/conf');
    const room = S.ents.find(e => e.type === 'floorz');
    ok(room && room.name === 'Комната', 'room');
    const A = Math.abs(polyArea(room.pts)) / 1e6;
    console.log('room area', A);
    ok(Math.abs(A - 12) < 1.5, 'area ' + A);
    const fx = S.ents.find(e => e.type === 'fix');
    ok(fx && fx.kind === 'wcinst' && fx.host === r.refs.w3, 'fix');
    const sm = agSummary();
    ok(
      sm.walls.length === 4 && sm.openings.length === 2 && sm.rooms.length === 1 && sm.fixtures.length === 1,
      'summary'
    );
    ok(sm.walls[0].kind === 'gkl', 'summary kind');
    ok(JSON.stringify(sm).length < 40000, 'summary size');
    const br = agSummary({ detail: 'brief' });
    ok(!br.rooms[0].pts && br.fixtures.wcinst === 1, 'brief');
    // foreign
    const man = addEnt({
      type: 'wall',
      a: P(0, 5000),
      b: P(3000, 5000),
      th: 100,
      h: 2700,
      z: 0,
      wt: walls[0].wt,
      layer: 'Стены'
    });
    const rf = agApply(
      [
        { op: 'delete', id: man.id },
        { op: 'move', id: man.id, dx: 1, dy: 1 },
        { op: 'set', id: man.id, props: { h: 2500 } }
      ],
      { runId: 'r2', layer: 'Предложение агента' }
    );
    ok(rf.errors.length === 3 && rf.errors.every(e => /чужой объект/.test(e.msg)), 'foreign refused');
    ok(S.ents.includes(man) && man.h === 2700, 'foreign untouched');
    const ra = agApply([{ op: 'set', id: man.id, props: { h: 2500 } }], {
      runId: 'r2',
      layer: 'Предложение агента',
      allowForeign: true
    });
    ok(!ra.errors.length && man.h === 2500, 'allowForeign');
    // set / move / delete own
    const rs = agApply(
      [
        { op: 'set', id: r.refs.w2, props: { h: 2600 } },
        { op: 'set', id: r.refs.w2, props: { bad: 1 } },
        { op: 'move', id: r.refs.w4, dx: 0, dy: 0 },
        { op: 'ceil', h: 2600 }
      ],
      { runId: RUN, layer: 'Предложение агента' }
    );
    ok(S.ents.find(e => e.id === r.refs.w2).h === 2600 && rs.errors.length === 1 && S.ceil === 2600, 'set own');
    S.ceil = 2700;
    // accept
    const ids = agAccept(RUN);
    ok(ids.length === 8, 'accept n ' + ids.length);
    ok(
      agRunEnts(RUN).every(e => e._aiLayer === undefined && e.ai.run === RUN),
      'ai kept'
    );
    ok(walls.every(w => w.layer === 'Стены') && d.layer === 'Двери' && room.layer === 'Полы', 'accept layers');
    // reject
    const r3 = agApply(
      [
        { op: 'wall', a: [0, 8000], b: [2000, 8000], kind: 'gas', src: 'assumed' },
        { op: 'wall', a: [0, 8000], b: [0, 9000], th: 150, kind: 'gas' }
      ],
      { runId: 'r3', layer: 'Предложение агента' }
    );
    ok(r3.created.length === 2 && S.ents.filter(e => e.id === r3.created[0])[0].th >= 100, 'gas');
    const n0 = S.ents.length;
    agReject('r3');
    ok(S.ents.length === n0 - 2 && !agRunEnts('r3').length, 'reject');
    // one undo per run
    documentState.undoS.length = 0;
    S.ents.length = 0;
    documentState.docVer++;
    const b2 = snapshot();
    agApply(ops, { runId: 'r4', layer: 'Предложение агента' });
    ok(S.ents.length > 0, 'applied');
    ok(documentState.undoS.length === 1, 'one undo step ' + documentState.undoS.length);
    undo();
    ok(S.ents.length === 0 && snapshot() === b2, 'undo restores empty doc');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
