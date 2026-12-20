// The replacement of a fitting by the same fitting of another DN (assembly/asm-ops.js: asmSwap; the rule of the socket joint of POLO-KAL NG in
// plumbing/asm-sewer.js): the reducer of the series is put by itself and the chain is not torn; where the series has no reducer for a joint (a larger
// plain end into a smaller socket — the line would narrow along the flow; DN110 × DN40) the replacement is refused with the reason and nothing changes.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const Y = asmSys('polokal'),
      kit = Y.kit;
    const rec = (fit, f) => pkFind(fit, f).id;
    const E = (d, a) => rec('elbow', mt => mt.dn.a === d && mt.ang === a);
    const pos = (c, id, port) => kit.ports(asmPart(c, id)).find(q => q.id === port).p;
    const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    // every link of the configuration holds: its two ports stand on one another and the rule allows the joint
    const held = c =>
      asmLinkEnds(kit, c).every(
        le => gap(le.qa.p, le.qb.p) < 0.05 && ['ok', 'free'].includes(asmJointOf(le.qa, le.qb).st)
      );
    const names = c => c.parts.map(pt => kit.name({ parts: c.parts }, pt)).join(' | ');
    // the chain along the flow: the pipe `up` (its plain end) → the socket b of the elbow → its plain end a → the socket of the pipe `down`
    const chain = (d, withUp = true) => {
      const c = { parts: [], links: [] };
      const down = kit.make('run', { sys: 'k', p: [0, 0, 0], prm: { d, len: 500, sock: pkSockRec(d).id } });
      c.parts.push(down);
      const el = asmInsertAt(kit, c, 'lib', { part: down.id, port: 'b' }, 0, { rec: E(d, 45) });
      ok(el && asmLinkOf(c, { part: el.id, port: 'a' }), 'the elbow stands in the socket of the pipe by its plain end');
      let up = null;
      if (withUp) {
        up = kit.make('run', { sys: 'k', p: [0, 0, 0], prm: { d, len: 400, sock: pkSockRec(d).id } });
        c.parts.push(up);
        ok(
          asmConnect(kit, c, { part: up.id, port: 'a' }, { part: el.id, port: 'b' }).ok,
          'the pipe above stands in the socket of the elbow'
        );
      }
      ok(held(c), 'the chain is whole');
      return { c, down: down.id, el: el.id, up: up && up.id };
    };
    // --- 1. the last elbow of a line (nothing in its socket yet): DN50 → DN40, the reducer DN50×DN40 between the elbow and the pipe
    {
      const { c, down, el } = chain(50, false);
      const p0 = JSON.stringify(asmPart(c, down).p);
      const fam = Y.family(asmPart(c, el));
      const to = fam.find(f => f.other && /Отвод DN40 45°/.test(f.n));
      ok(to, 'the family offers the elbow of the other DN: ' + fam.filter(f => f.other).length);
      const r = asmSwap(Y, c, el, { kind: to.kind, prm: to.prm }, { keep: true });
      ok(
        r.ok && r.msgs.some(m => /Поставлен переход: 02282 /.test(m)),
        'the reducer of the series is put: ' + r.msgs.join(' ; ')
      );
      const red = c.parts.find(pt => pt.prm.rec === rec('reducer', mt => mt.dn.a === 50 && mt.dn.b === 40));
      ok(c.parts.length === 3 && red, 'the pipe, the reducer, the elbow: ' + names(c));
      ok(asmPart(c, el).prm.rec === E(40, 45), 'the elbow is the one of DN40, with the same id');
      ok(c.links.length === 2 && held(c), 'the chain is not torn: every joint holds and is allowed');
      ok(JSON.stringify(asmPart(c, down).p) === p0, 'the pipe the elbow was anchored at stays');
      const mate = asmMate(c, { part: red.id, port: 'a' });
      ok(
        mate && mate.part === down && mate.port === 'b',
        'the plain end of the reducer stands in the socket of the pipe'
      );
      ok(asmMate(c, { part: red.id, port: 'b' }).part === el, 'the elbow stands in the socket of the reducer');
    }
    // --- 2. an elbow in the middle of a chain DN50 → DN110: the pipe above comes into its socket through the reducer DN110×DN50; its own plain end
    //        DN110 does not go into the socket DN50 of the pipe below — refused, nothing changes
    {
      const { c, el } = chain(50);
      const keep = JSON.stringify(c);
      const r = asmSwap(Y, c, el, { kind: 'lib', prm: { rec: E(110, 45) } }, { keep: true });
      ok(
        !r.ok && /Замена не выполнена/.test(r.msgs[0]) && /DN110 не входит в раструб DN50/.test(r.msgs[0]),
        'refused with the reason: ' + r.msgs[0]
      );
      ok(JSON.stringify(c) === keep, 'a refused replacement changes nothing');
      // without the demand to keep the chain the link is cut with a message, as before
      const r2 = asmSwap(Y, c, el, { kind: 'lib', prm: { rec: E(110, 45) } });
      ok(
        r2.ok && r2.msgs.some(m => /Соединение разорвано/.test(m)),
        'without keep: the link is cut: ' + r2.msgs.join(' ; ')
      );
    }
    // --- 3. the anchor joint itself needs the reducer (the elbow is anchored at the pipe above): the pipe above stays, the new elbow stands off by
    //        the reducer, the tail below follows; DN110 → DN90 takes the short reducer PKRK
    {
      const c = { parts: [], links: [] };
      // a tee DN110 with a pipe DN110 in its branch: the branch pipe is replaced… simpler and typical: a DN110 line ends with an elbow whose socket
      // takes the pipe of a fixture; the elbow becomes DN90
      const down = kit.make('run', { sys: 'k', p: [0, 0, 0], prm: { d: 110, len: 500, sock: pkSockRec(110).id } });
      c.parts.push(down);
      const el = asmInsertAt(kit, c, 'lib', { part: down.id, port: 'b' }, 0, { rec: E(110, 87.5) });
      const r = asmSwap(Y, c, el.id, { kind: 'lib', prm: { rec: E(90, 87.5) } }, { keep: true });
      ok(
        r.ok && r.msgs.some(m => /Поставлен переход: \d{5} .*PKRK/.test(m)),
        'DN110 → DN90: the short reducer: ' + r.msgs.join(' ; ')
      );
      ok(c.parts.length === 3 && c.links.length === 2 && held(c), 'the chain holds: ' + names(c));
      // back to DN110: the reducer that was put stays between a DN110 socket and … the DN110 elbow does not go into its DN90 socket — refused
      const back = asmSwap(Y, c, el.id, { kind: 'lib', prm: { rec: E(110, 87.5) } }, { keep: true });
      ok(
        !back.ok && /не входит в раструб DN90/.test(back.msgs[0]),
        'the reducer is not taken away by itself: ' + back.msgs[0]
      );
    }
    // --- 4. no reducer of the series for the pair: DN110 × DN40
    {
      const { c, el } = chain(110, false);
      const keep = JSON.stringify(c);
      const r = asmSwap(Y, c, el, { kind: 'lib', prm: { rec: E(40, 45) } }, { keep: true });
      ok(!r.ok && /перехода DN110×DN40 в серии нет/.test(r.msgs[0]), 'refused: no reducer DN110×DN40: ' + r.msgs[0]);
      ok(JSON.stringify(c) === keep, 'nothing changes');
    }
    // --- 5. a tee whose branch becomes smaller (110×110 → 110×50) with a DN50 pipe… the branch pipe DN110 does not go into the DN50 socket: refused;
    //        with a free branch the replacement is plain
    {
      const c = { parts: [], links: [] };
      const down = kit.make('run', { sys: 'k', p: [0, 0, 0], prm: { d: 110, len: 500, sock: pkSockRec(110).id } });
      c.parts.push(down);
      const T = rec('tee', mt => mt.dn.a === 110 && mt.dn.b === 110 && mt.ang === 45),
        T50 = rec('tee', mt => mt.dn.a === 110 && mt.dn.b === 50 && mt.ang === 45);
      const tee = asmInsertAt(kit, c, 'lib', { part: down.id, port: 'b' }, 0, { rec: T });
      ok(tee && asmLinkOf(c, { part: tee.id, port: 'a' }), 'the tee stands in the pipe by its plain end');
      const r = asmSwap(Y, c, tee.id, { kind: 'lib', prm: { rec: T50 } }, { keep: true });
      ok(r.ok && !r.msgs.length && c.parts.length === 2 && held(c), 'a free branch: a plain replacement: ' + r.msgs);
      const br = kit.make('run', { sys: 'k', p: [0, 0, 0], prm: { d: 50, len: 300, sock: pkSockRec(50).id } });
      c.parts.push(br);
      ok(
        asmConnect(kit, c, { part: br.id, port: 'a' }, { part: tee.id, port: 'b' }).ok && held(c),
        'a DN50 pipe in the DN50 branch'
      );
      // back to the branch DN110: the DN50 pipe comes into the DN110 socket through the reducer DN110×DN50
      const r3 = asmSwap(Y, c, tee.id, { kind: 'lib', prm: { rec: T } }, { keep: true });
      ok(
        r3.ok && r3.msgs.some(m => /Поставлен переход: 02284 /.test(m)),
        'the branch grows: the reducer DN110×DN50: ' + r3.msgs.join(' ; ')
      );
      ok(c.parts.length === 4 && c.links.length === 3 && held(c), 'the chain holds: ' + names(c));
    }
    // --- 6. the command of the MEP mode keeps the chain
    {
      S.ents.length = 0;
      documentState.docVer++;
      const e = asmAdd('polokal', { p: P(1000, 1000), z: 0 });
      asmDo(e, a => {
        const down = kit.make('run', { sys: 'k', p: [0, 0, 100], prm: { d: 50, len: 500, sock: pkSockRec(50).id } });
        a.parts.push(down);
        asmInsertAt(kit, a, 'lib', { part: down.id, port: 'b' }, 0, { rec: E(50, 45) });
      });
      documentState.docVer++;
      MEPM.sysId = 'polokal';
      MEPM.asm = e.id;
      const el = e.parts.find(pt => pt.k === 'lib');
      const depth = documentState.undoS.length;
      mepmPartSwap(el.id, { kind: 'lib', prm: { rec: E(40, 45) } });
      ok(
        e.parts.length === 3 && e.links.length === 2 && documentState.undoS.length === depth + 1,
        'the reducer came with the elbow, one undo step'
      );
      ok(
        !asmChecks(e).some(c => /переход|Разные диаметры|разорван/i.test(c.msg)),
        'no remark about the joints: ' + asmChecks(e).map(c => c.msg)
      );
      const sig = JSON.stringify(e.parts);
      mepmPartSwap(el.id, { kind: 'lib', prm: { rec: E(110, 45) } });
      ok(
        JSON.stringify(e.parts) === sig && documentState.undoS.length === depth + 1,
        'a refused replacement leaves the assembly and takes no undo step'
      );
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
