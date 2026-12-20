// New operations of the core of an assembly (blocks/assembly/asm-ops.js): the length of a piece (the tail moves, the chain is not torn; «to the port»; the
// stock length of the series), the branch into a cut of a pipe (the pipe is divided in two, the tee stands in the cut, the far ends stay), the replacement of
// a part within its family (the chain is not torn; a link is cut only where the new part has no such port). A failed operation changes nothing.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= (t || 0.01), m + ': ' + a + ' ≠ ' + b);
    const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const Y = asmSys('polokal'),
      kit = Y.kit;
    const pos = (c, part, port) => asmPortPos(kit, c, { part, port });
    const held = c => c.links.every(l => gap(asmPortPos(kit, c, l.a), asmPortPos(kit, c, l.b)) <= 2);
    const rec = (fit, test) => pkFind(fit, test).id;
    const E45 = rec('elbow', mt => mt.dn.a === 50 && mt.ang === 45),
      E87 = rec('elbow', mt => mt.dn.a === 50 && mt.ang === 87.5),
      T87 = rec('tee', mt => mt.dn.a === 50 && mt.dn.b === 50 && mt.ang === 87.5);
    // a chain: pipe 1000 — elbow 45° — pipe 500
    const chain = () => {
      const c = { parts: [], links: [] };
      const r1 = asmLine(Y, c, [0, 0, 0], [1004.5, 0, 0], 50);
      const e = asmChain(Y, c, 'lib', { part: r1.ids[0], port: 'b' }, 0, { rec: E45 });
      const r2 = asmLine(Y, c, null, null, 50, { from: e.next, len: 504.5 });
      return { c, p1: r1.ids[0], el: e.part.id, p2: r2.ids[0] };
    };
    // --- 1. the length of a piece: the tail moves with the end, nothing is torn
    {
      const { c, p1, el, p2 } = chain();
      ok(asmPart(c, p1).prm.len === 1000 && !asmPart(c, p1).prm.cut && c.links.length === 2, 'the chain: ' + JSON.stringify(asmPart(c, p1).prm));
      const a0 = pos(c, p1, 'a'),
        e0 = pos(c, el, 'b'),
        end0 = pos(c, p2, 'b');
      let r = asmSetLen(Y, c, p1, 800);
      ok(r.ok && r.msgs.length === 0 && r.len === 800, 'the length is set: ' + JSON.stringify(r));
      const P1 = asmPart(c, p1);
      ok(P1.prm.len === 800 && P1.prm.stock === 1000 && P1.prm.cut === true, 'the stock length of the series and a cut: ' + JSON.stringify(P1.prm));
      near(gap(pos(c, p1, 'a'), a0), 0, 0.01, 'the end a stays');
      near(pos(c, el, 'b')[0] - e0[0], -200, 0.01, 'the elbow moved with the end');
      near(pos(c, p2, 'b')[0] - end0[0], -200, 0.01, 'the pipe behind the elbow moved too');
      ok(c.links.length === 2 && held(c), 'the chain is not torn');
      // a whole stock length is not a cut
      r = asmSetLen(Y, c, p1, 750);
      ok(asmPart(c, p1).prm.stock === 750 && asmPart(c, p1).prm.cut === false, 'a stock length: a whole pipe');
      // the end b stays, the end a moves (nothing hangs on it)
      const b0 = pos(c, p1, 'b');
      r = asmSetLen(Y, c, p1, 400, { anchor: 'b' });
      ok(r.ok && gap(pos(c, p1, 'b'), b0) < 0.01 && Math.abs(pos(c, p1, 'a')[0] - (b0[0] - 404.5)) < 0.01 && held(c), 'the end b stays with the anchor b');
      // refused: too long for the series, not a pipe — and nothing changes
      const keep = JSON.stringify(c);
      r = asmSetLen(Y, c, p1, 3500);
      ok(!r.ok && /Длиннее самой длинной трубы серии \(3000 мм\)/.test(r.msgs[0]) && JSON.stringify(c) === keep, 'over the longest pipe: ' + r.msgs[0]);
      ok(!asmSetLen(Y, c, el, 300).ok && !asmSetLen(Y, c, p1, 0).ok && JSON.stringify(c) === keep, 'not a pipe / zero: refused');
    }
    // --- 2. «to the port»: the free end reaches a port and is linked
    {
      const c = { parts: [], links: [] };
      const r1 = asmLine(Y, c, [0, 0, 0], [504.5, 0, 0], 50);
      const cap = asmInsertFree(kit, c, 'lib', [0, 0, 0], null, { rec: E87 });
      // the elbow stands 900 mm away on the axis, its plain end looks to the pipe
      asmPlace(kit, cap, 'a', [900, 0, 0], [-1, 0, 0]);
      const r = asmSetLen(Y, c, r1.ids[0], 0, { to: { part: cap.id, port: 'a' } });
      ok(r.ok, 'to the port: ' + r.msgs);
      near(r.len, 900 - 4.5, 0.01, 'the length reaches the port');
      ok(asmLinkOf(c, { part: cap.id, port: 'a' }) && held(c), 'the end is linked to the port');
      ok(asmJointOf(asmPortAt(kit, c, { part: r1.ids[0], port: 'b' }), asmPortAt(kit, c, { part: cap.id, port: 'a' })).st === 'ok', 'the joint is allowed');
    }
    // --- 3. the branch into a cut of a pipe
    {
      const { c, p1, el, p2 } = chain();
      // something on the end a too: a coupling
      const cp = rec('coupling', mt => mt.dn.a === 50);
      const J = asmInsertAt(kit, c, 'lib', { part: p1, port: 'a' }, 0, { rec: cp });
      ok(J && c.links.length === 3, 'a coupling on the end a');
      const A = pos(c, p1, 'a'),
        B = pos(c, p1, 'b');
      const keepPos = [pos(c, J.id, 'b'), pos(c, el, 'b'), pos(c, p2, 'b')];
      const r = asmBranch(Y, c, p1, 400, { kind: 'lib', prm: { rec: T87 } }, { side: [0, 1, 0] });
      ok(r.ok && r.msgs.length === 0, 'the branch: ' + r.msgs);
      ok(c.parts.length === 6 && c.links.length === 5 && held(c), 'the pipe is two pipes and a tee, all joined: ' + c.parts.length + ' / ' + c.links.length);
      const N = r.piece,
        T = r.tee;
      near(gap(pos(c, N.id, 'a'), A), 0, 0.01, 'the new piece starts where the pipe started');
      near(gap(pos(c, p1, 'b'), B), 0, 0.01, 'the old piece keeps its end b');
      near(gap(pos(c, N.id, 'b'), [400, 0, 0]), 0, 0.01, 'the tee stands 400 mm from the end a');
      ok(asmMate(c, { part: J.id, port: 'a' }).part === N.id, 'the coupling is now on the new piece');
      ok(asmMate(c, { part: el, port: 'a' }).part === p1, 'the elbow stays on the old piece');
      [pos(c, J.id, 'b'), pos(c, el, 'b'), pos(c, p2, 'b')].forEach((p, i) => near(gap(p, keepPos[i]), 0, 0.01, 'what was joined stays in place ' + i));
      // the tee: its plain end in the socket of the new piece, the plain end of the old piece in its socket
      ok(asmMate(c, { part: T.id, port: 'a' }).part === N.id && asmMate(c, { part: T.id, port: 't' }).part === p1, 'the tee is turned so that the joints are allowed');
      for (const le of asmLinkEnds(kit, c)) ok(asmJointOf(le.qa, le.qb).st === 'ok', 'every joint is allowed');
      const br = kit.ports(T).find(q => q.id === 'b');
      ok(br.d[1] > 0.99 && Math.abs(br.d[0]) < 0.1, 'the branch looks to the side asked: ' + br.d.map(v => v.toFixed(2)));
      ok(!asmLinkOf(c, { part: T.id, port: 'b' }), 'the branch port is free');
      // the lengths: the two pipes and the run of the tee fill the old pipe
      const Lt = gap(pos(c, T.id, 'a'), pos(c, T.id, 't'));
      near(N.prm.len + 4.5 + Lt + asmPart(c, p1).prm.len + 4.5, 1004.5, 0.01, 'the lengths add up');
      ok(asmPart(c, p1).prm.cut === true && asmPart(c, p1).prm.stock === 1000 && N.prm.cut === true && N.prm.stock === 500, 'both are cuts of stock pipes: ' + JSON.stringify([N.prm, asmPart(c, p1).prm]));
      // refused: no room, not a tee, not a pipe — nothing changes
      const keep = JSON.stringify(c);
      ok(!asmBranch(Y, c, p1, 2, { kind: 'lib', prm: { rec: T87 } }).ok, 'too close to the end');
      ok(!asmBranch(Y, c, p1, 5000, { kind: 'lib', prm: { rec: T87 } }).ok, 'beyond the pipe');
      const rb = asmBranch(Y, c, p1, 100, { kind: 'lib', prm: { rec: E45 } });
      ok(!rb.ok && /нет прохода/.test(rb.msgs[0]), 'an elbow has no run: ' + rb.msgs[0]);
      ok(!asmBranch(Y, c, el, 100, { kind: 'lib', prm: { rec: T87 } }).ok, 'not a pipe');
      ok(JSON.stringify(c) === keep, 'a refused branch changes nothing');
    }
    // --- 4. the replacement within the family: the chain is not torn
    {
      const { c, p1, el, p2 } = chain();
      const fam = Y.family(asmPart(c, el));
      const same = fam.filter(f => !f.other);
      ok(same.length === 5 && same.every(f => /Отвод DN50/.test(f.n)), 'the family of an elbow DN50: the five angles: ' + same.map(f => f.n).join('; '));
      ok(fam.indexOf(same[4]) === 4 && fam.slice(5).every(f => f.other && /Отвод DN(40|90|110)/.test(f.n)), 'then the elbows of the other DN');
      const a0 = pos(c, el, 'a'),
        d0 = asmAxisOf(kit, asmPart(c, p2));
      ok(Math.abs(d0[0] - Math.SQRT1_2) < 1e-3, 'the pipe behind the elbow 45° goes at 45°');
      const r = asmSwap(Y, c, el, { kind: 'lib', prm: { rec: E87 } });
      ok(r.ok && r.msgs.length === 0, 'the replacement: ' + r.msgs);
      ok(asmPart(c, el).prm.rec === E87 && r.part.id === el, 'the part is the new one with the same id');
      ok(c.parts.length === 3 && c.links.length === 2 && held(c), 'the chain is not torn');
      near(gap(pos(c, el, 'a'), a0), 0, 0.01, 'the anchor port stays');
      const d1 = asmAxisOf(kit, asmPart(c, p2)),
        d1p = asmAxisOf(kit, asmPart(c, p1));
      near((Math.acos(d1[0] * d1p[0] + d1[1] * d1p[1] + d1[2] * d1p[2]) * 180) / Math.PI, 87.5, 0.05, 'the pipe behind now goes at 87.5°');
      near(gap(pos(c, p2, 'a'), pos(c, el, 'b')), 0, 0.01, 'the pipe behind stands in the new socket');
      for (const le of asmLinkEnds(kit, c)) ok(asmJointOf(le.qa, le.qb).st === 'ok', 'the joints are allowed');
      // a part that has no such port: only that link is cut, with a message
      const { c: c2, p1: q1, el: e2 } = chain();
      const r2 = asmSwap(Y, c2, q1 && e2, { kind: 'lib', prm: { rec: rec('cap', mt => mt.dn.a === 50) } });
      ok(r2.ok && r2.msgs.some(m => /нет порта «b»/.test(m)) && c2.links.length === 1 && held(c2), 'a plug instead of an elbow: the far link is cut: ' + r2.msgs);
      ok(!asmSwap(Y, c2, 'nope', { kind: 'lib', prm: { rec: E87 } }).ok, 'an unknown part');
    }
    // --- 5. a replacement that needs a transition part: the rule names it and it is put between
    {
      const c = { parts: [], links: [] };
      // two elbows spigot to spigot through a coupling are replaced… simpler: a pipe (plain end) in a coupling, the coupling replaced by a plain tube
      const r1 = asmLine(Y, c, [0, 0, 0], [504.5, 0, 0], 50);
      const cp = rec('coupling', mt => mt.dn.a === 50);
      const J = asmInsertAt(kit, c, 'lib', { part: r1.ids[0], port: 'a' }, 0, { rec: cp });
      ok(J && c.links.length === 1, 'a coupling on the plain end');
      // the coupling becomes a plain tube: two plain ends meet — the rule gives the coupling of the series as the transition part
      const r = asmSwap(Y, c, J.id, { kind: 'run', prm: { d: 50, len: 200 } }, { anchor: 'b' });
      ok(r.ok && r.msgs.some(m => /Поставлен переход: \d{5} Муфта/.test(m)), 'the transition part of the rule is put: ' + r.msgs);
      ok(c.parts.length === 3 && c.links.length === 2 && held(c), 'tube — coupling — pipe');
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
