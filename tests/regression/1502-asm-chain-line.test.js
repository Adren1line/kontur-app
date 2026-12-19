// New operations of the core of an assembly (blocks/assembly/asm-ops.js): the chain (the next free port after an insert) and «line → pieces» — a segment from
// point to point is cut into the pipes of the stock lengths of the series (the lengths of the library, the last one cut to the place) and the pieces are joined
// by the sockets of the pipes (POLO-KAL NG) or by couplings where the pipes are plain. The rule of the cut is the one of the auto route (sfitPieces).
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= (t || 0.01), m + ': ' + a + ' ≠ ' + b);
    const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const Y = asmSys('polokal'),
      kit = Y.kit;
    const cfg = () => ({ parts: [], links: [] });
    const held = c => c.links.every(l => gap(asmPortPos(kit, c, l.a), asmPortPos(kit, c, l.b)) <= 2);
    // --- 1. the rule of the cut: whole pipes and one cut one
    const LENS = [3000, 2000, 1500, 1000, 750, 500, 250, 150];
    const cut = L => asmCutLens(L, LENS).pieces.map(p => p.stock + (p.cut ? '>' + Math.round(p.L) : '')).join(' ');
    ok(cut(1000) === '1000', 'a whole pipe: ' + cut(1000));
    ok(cut(900) === '1000>900', 'one cut pipe when the waste is small: ' + cut(900));
    ok(cut(1100) === '1000 150>100', 'a whole pipe and a short cut: ' + cut(1100));
    ok(cut(3200) === '3000 250>200', 'over the longest: ' + cut(3200));
    ok(cut(2600) === '2000 750>600', 'the waste over 250: whole pipes first: ' + cut(2600));
    ok(cut(7000) === '3000 3000 1000', 'a long run: ' + cut(7000));
    ok(cut(4) === '', 'nothing under 5 mm');
    // the auto route cuts by the same function
    const sp = sfitPieces(2600, false, LENS);
    ok(JSON.stringify(sp) === JSON.stringify(asmCutLens(2600, LENS)), 'sfitPieces is the rule of the core');
    ok(JSON.stringify(sfitPieces(2600, true, LENS).pieces.map(p => p.stock)) === '[3000]', 'sfitPieces «one length» is the longest pipe');
    // --- 2. a line in space: the lengths of the library, the last piece cut, joined by the sockets, the ends at the points
    const A = [100, 200, 50],
      B = [100 + 4480, 200 + 3360, 50 - 100];
    const L = gap(A, B);
    let c = cfg();
    let r = asmLine(Y, c, A, B, 50);
    ok(r.ok && r.msgs.length === 0, 'the line is laid: ' + r.msgs);
    const stock = Y.stock(50);
    ok(JSON.stringify(stock) === JSON.stringify(LENS), 'the stock lengths of DN50 are those of the library: ' + stock);
    ok(r.pieces.length === 3 && r.pieces[0].stock === 3000 && r.pieces[1].stock === 2000, 'whole pipes first: ' + JSON.stringify(r.pieces.map(p => p.stock)));
    ok(!r.pieces[0].cut && !r.pieces[1].cut && r.pieces[2].cut, 'only the last piece is cut');
    ok(r.pieces.every(p => stock.includes(p.stock)), 'every piece is of a stock length');
    const parts = r.ids.map(id => asmPart(c, id));
    ok(parts.every(p => p.k === 'run' && p.prm.d === 50 && libModelInfo(p.prm.sock).meta.fit === 'pipe'), 'the pieces are pipes with the socket of the record');
    near(gap(asmPortPos(kit, c, { part: r.ids[0], port: 'a' }), A), 0, 0.01, 'the first piece starts at A');
    near(gap(asmPortPos(kit, c, { part: r.ids[2], port: 'b' }), B), 0, 0.01, 'the last piece ends at B');
    ok(c.links.length === 2 && held(c), 'the pieces are joined socket to plain end');
    const dl = asmRunExt(parts[0]);
    near(dl, 4.5, 0.01, 'the seat of the socket DN50 (ext 52 − stop 47.5)');
    near(r.pieces.reduce((s, p) => s + p.len + dl, 0), L, 0.01, 'the pieces fill the line');
    for (const le of asmLinkEnds(kit, c)) ok(asmJointOf(le.qa, le.qb).st === 'ok', 'a joint of the line is allowed');
    // the sockets look to the start of the next piece: the end b of a piece is a socket
    ok(kit.ports(parts[0]).find(q => q.id === 'b').kind === 'sock' && kit.ports(parts[0]).find(q => q.id === 'a').kind === 'spig', 'a socket on the end b');
    // every piece is on the line
    const u = [0, 1, 2].map(i => (B[i] - A[i]) / L);
    for (const p of parts) ok(Math.abs(p.r[2][0] * u[0] + p.r[2][1] * u[1] + p.r[2][2] * u[2] - 1) < 1e-5, 'a piece runs along the line');
    // --- 3. laid the other way: the sockets look to A
    c = cfg();
    r = asmLine(Y, c, A, B, 50, { rev: true });
    near(gap(asmPortPos(kit, c, { part: r.ids[0], port: 'a' }), B), 0, 0.01, 'reversed: the first piece starts at B');
    near(gap(asmPortPos(kit, c, { part: r.ids[r.ids.length - 1], port: 'b' }), A), 0, 0.01, 'reversed: the last piece ends at A');
    // --- 4. from a port and to a port
    c = cfg();
    const el = pkFind('elbow', mt => mt.dn.a === 50 && mt.ang === 87.5);
    const E = asmInsertFree(kit, c, 'lib', [0, 0, 0], null, { rec: el.id });
    r = asmLine(Y, c, null, null, 50, { from: { part: E.id, port: 'b' }, len: 2300 });
    ok(r.ok && r.pieces.length === 2 && c.links.length === 2 && held(c), 'a line from the socket of an elbow: ' + JSON.stringify(r.pieces));
    const eb = kit.ports(E).find(q => q.id === 'b');
    const endp = asmPortPos(kit, c, { part: r.ids[1], port: 'b' });
    near(gap(endp, [0, 1, 2].map(i => eb.p[i] + eb.d[i] * 2300)), 0, 0.01, 'it goes along the port for the length');
    ok(!asmLine(Y, c, null, null, 50, { from: { part: E.id, port: 'b' }, len: 500 }).ok, 'a busy port is refused');
    const before = JSON.stringify(c);
    ok(!asmLine(Y, c, [0, 0, 0], [3, 0, 0], 50).ok && !asmLine(Y, c, [0, 0, 0], [900, 0, 0], 75).ok && JSON.stringify(c) === before, 'too short / no pipes of the DN: refused, nothing changed');
    ok(/В серии нет труб Ø75/.test(asmLine(Y, c, [0, 0, 0], [900, 0, 0], 75).msgs[0]), 'the reason is told');
    // to a port: the end is linked when it meets it
    c = cfg();
    const T = asmInsertFree(kit, c, 'lib', [0, 0, 0], null, { rec: el.id });
    const ta = kit.ports(T).find(q => q.id === 'a');
    // a line whose end b (a socket) comes to the plain end a of the elbow
    const from = [0, 1, 2].map(i => ta.p[i] + ta.d[i] * 800);
    r = asmLine(Y, c, from, ta.p, 50, { to: { part: T.id, port: 'a' } });
    ok(r.ok && asmLinkOf(c, { part: T.id, port: 'a' }) && held(c), 'the end of the line is linked to the port it meets');
    // --- 5. plain tubes: the pieces are joined by the coupling of the series
    const PL = asmSystem('t-plain', {
      n: 'test: plain tubes',
      kit,
      stock: () => [1000, 500, 250],
      pipeOf: (d, len, st) => ({ kind: 'run', prm: { d, len, stock: st, cut: len < st - 5 } }),
      joinOf: Y.joinOf
    });
    c = cfg();
    r = asmLine(PL, c, [0, 0, 0], [0, 2400, 0], 50);
    ok(r.ok, 'plain tubes: ' + r.msgs);
    const ks = r.ids.map(id => asmPart(c, id).k).join(',');
    ok(ks === 'run,lib,run,lib,run', 'pipe, coupling, pipe, coupling, pipe: ' + ks);
    ok(r.ids.filter(id => asmPart(c, id).k === 'lib').every(id => libModelInfo(asmPart(c, id).prm.rec).meta.fit === 'coupling'), 'the joints are couplings of the series');
    ok(c.links.length === 4 && held(c), 'all joined');
    near(gap(asmPortPos(kit, c, { part: r.ids[4], port: 'b' }), [0, 2400, 0]), 0, 0.01, 'the end of the last tube at B');
    for (const le of asmLinkEnds(kit, c)) ok(asmJointOf(le.qa, le.qb).st === 'ok', 'a plain end in the socket of a coupling');
    ok(r.pieces[0].len === 1000 && r.pieces[1].len === 1000 && r.pieces[2].cut, 'two whole tubes and a cut one: ' + JSON.stringify(r.pieces));
    // --- 6. the chain: after an insert the next free port is named
    c = cfg();
    r = asmLine(Y, c, [0, 0, 0], [500, 0, 0], 50);
    const tee = pkFind('tee', mt => mt.dn.a === 50 && mt.dn.b === 50 && mt.ang === 45);
    let ch = asmChain(Y, c, 'lib', { part: r.ids[0], port: 'b' }, 0, { rec: tee.id });
    ok(ch.part && ch.next && ch.next.part === ch.part.id && ch.next.port === 't', 'after a tee the chain goes on from its run: ' + JSON.stringify(ch.next));
    ch = asmChain(Y, c, 'lib', ch.next, 0, { rec: el.id });
    ok(ch.next && ch.next.port === 'b', 'after an elbow — from its socket');
    const cap = pkFind('cap', mt => mt.dn.a === 50);
    const ch3 = asmChain(Y, c, 'lib', ch.next, 0, { rec: cap.id });
    ok(ch3.part && ch3.next === null, 'a plug ends the chain');
    ok(asmChain(Y, c, 'lib', ch.next, 0, { rec: cap.id }).part === null, 'a busy port: nothing is put');
    ok(held(c) && c.links.length === 3, 'the chain is joined');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
