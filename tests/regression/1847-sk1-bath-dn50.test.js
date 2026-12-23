// The branch of a bath (the decision of the owner of 2026-12-23): «Собрать» lays it by DN50 from the overflow to the tee, the simulation with all the fixtures on has no overflow on it; «Оставить Ø40» stays
// with the line and lives through the next assembly, the numbers of the row are those of the simulation; a bath of an assembly put together by hand in DN40 — «Заменить на Ø50» lays the branch again by one
// undo step with both ends in their places; an outlet without a side of 50 gets the reducer of the series right behind it.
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
    const draw = () => {
      const sk = skOf('polokal', true);
      skAddLine(sk, [
        f('wcinst', 42, 7990),
        { p: [42, 7600, 220] },
        { p: [42, 7600, -80] },
        { p: [1100, 7600, -80] },
        { p: [1100, 5260, -80] },
        { p: [250, 5260, -80], at: { ent: rz.id, ax: 1 } }
      ]);
      const corner = sk.nodes.find(n => n.p[0] === 1100 && n.p[1] === 7600).id;
      skAddLine(sk, [f('bath', 198, 10625), { p: [1100, 10200, 0] }, { p: [1100, 7600, -80], node: corner }]);
      changed();
      return sk;
    };
    const sk = draw();
    const node = sk.nodes.find(n => n.at && byId(n.at.ent).kind === 'bath');
    const r = skBuild('polokal');
    ok(r.sum.ok === 2, 'two lines: ' + r.probs.map(p => p.msg));
    const A = () => byId(skOf('polokal').built.asm);
    const br = () => A().parts.filter(p => p.id.startsWith('k' + node.id + '_'));
    const dnOf = p => Math.max(...Y.kit.ports(p).map(q => q.pd));
    ok(br().length > 3 && br().every(p => dnOf(p) === 50), 'the branch is DN50: ' + br().map(dnOf));
    const all = () => {
      const net = mepsimNet(Y);
      return simSolve(net, {
        mode: 'man',
        on: Object.fromEntries(net.docks.filter(d => d.fx).map(d => [d.fx.key, 1]))
      });
    };
    const over = s => s.errs.filter(e => e.code === 'over');
    const s1 = all();
    ok(s1.fixtures.filter(x => x.on).length === 2, 'both fixtures run');
    ok(!over(s1).length && !s1.errs.length, 'nothing runs full: ' + s1.errs.map(e => e.msg));
    const note = () => skOf('polokal').built.notes.find(n => n.code === 'dn');
    ok(
      /^Ванна: Ø50 (вместо Ø40 \(Ø40 (переполняется|проходит)|с запасом \(Ø40 — на пределе): 1,1 л\/с при \d,\d+\)$/.test(
        note().msg
      ),
      note().msg
    );
    // --- «Оставить Ø40»: stays with the line
    node.keep = 1;
    changed();
    skBuild('polokal');
    ok(br().length > 3 && br().some(p => p.prm.len != null && dnOf(p) === 40), 'the branch is DN40');
    ok(note().keep && /оставлен Ø40/.test(note().msg), note().msg);
    skBuild('polokal');
    ok(
      br().some(p => p.prm.len != null && dnOf(p) === 40),
      'the choice lives through the assembly'
    );
    const s2 = all(),
      o2 = over(s2);
    const cap = o2.length ? /способности (\d,\d+)/.exec(o2[0].msg)[1] : null;
    ok(note().over === !!o2.length, 'the row says what the simulation says');
    if (cap) ok(note().msg.includes('при ' + cap), 'the numbers of the simulation: ' + note().msg + ' / ' + cap);
    console.log(note().msg);
    // --- the same assembly as put together by hand: the sketch is gone
    const a = A();
    delete S.x.mepSk;
    for (const p of a.parts) delete p.sk;
    changed();
    const b = mepmNarrow(Y, a)[0];
    ok(b && b.own === 40 && b.dn === 50 && b.pd === 50, 'the narrow branch: ' + JSON.stringify(b));
    ok(!o2.length || mepmNarrowAt(Y, a, o2[0].key.split(':')[1]), 'the part that runs full is on it');
    const docks = a.ext.length,
      u = documentState.undoS.length,
      rest = JSON.stringify(a.parts.filter(p => !b.ids.includes(p.id)));
    MEPM.asm = a.id;
    MEPM.on = true;
    let res = null;
    asmDo(a, x => {
      res = mepmWiden(Y, x, b);
      return res.msgs;
    });
    ok(res.ok, 'laid again: ' + res.msgs);
    ok(documentState.undoS.length === u + 1, 'one undo step');
    const a2 = byId(a.id);
    ok(!mepmNarrow(Y, a2).length || !a2.parts.some(p => p.prm.len != null && dnOf(p) === 40), 'no DN40 is left');
    ok(rest === JSON.stringify(a2.parts.filter(p => !/^wk/.test(p.id))), 'the rest of the assembly stands');
    ok(a2.ext.length === docks && asmDocks(a2).every(d => d.gap < 1), 'the ends are docked');
    const bad = asmChecks(a2).filter(c => c.sev === 'bad');
    ok(!bad.length, 'no errors: ' + bad.map(c => c.msg));
    ok(!over(all()).length, 'nothing runs full after it');
    // --- an outlet of 40 only: the reducer of the series right behind it
    const wider = Y.route.wider;
    Y.route.wider = (e, w) => {
      const q = wider(e, w);
      return q && { ...q, side: false };
    };
    entsSet(S.ents.filter(e => e !== a2));
    changed();
    draw();
    const r4 = skBuild('polokal');
    Y.route.wider = wider;
    ok(r4.sum.ok === 2, 'with a reducer: ' + r4.probs.map(p => p.msg));
    const A4 = byId(r4.asm),
      red = A4.parts.filter(p => p.k === 'lib' && libModelInfo(p.prm.rec).meta.fit === 'reducer');
    ok(
      red.some(p => A4.ext.some(x => x.part === p.id && byId(x.to.ent).kind === 'bath')),
      'the reducer stands at the bath'
    );
    ok(
      asmDocks(A4).every(d => d.gap < 1) && !asmChecks(A4).some(c => c.sev === 'bad'),
      'joined: ' + asmChecks(A4).map(c => c.msg)
    );
    ok(!over(all()).length, 'nothing runs full');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
  process.exit();
}, 0);
