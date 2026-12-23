// The sewer riser edited in the MEP mode (mep/mepm-riser.js, plumbing/asm-riser-edit.js) on a scene of its own: two rooms, two levels, a riser through them, a toilet with a branch made by
// a sketch and a washbasin with a branch put together by hand.
// 1. one tee turned by 30°: its branch is assembled again on the same tee, the other one stays; one undo step; 2. a tee turned to the wall: the branch cannot follow — it stays, its end is
// free, «Вернуть» takes the edit back; 3. the whole riser turned: every tee of the two levels, the outlet and the cleanout, the axis stays; one level only; 4. the riser moved along the wall and
// to a free place: both levels, the link of the levels, the holes, the branches; 5. the heights, a tee added and taken away, 45° → 87,5° (the name of the port changes, the docking stays);
// 6. the height and the angle set by hand are kept by the next «Собрать»; a locked part is not moved; a cross turns with both branches.
// @timeout 600
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    sceneState.raw = true;
    S.ents.length = 0;
    S.ceil = 2700;
    S.x.lv = null;
    S.x.rl = [];
    S.x.mepSk = null;
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    const box = () => {
      const q = [P(-100, -100), P(6100, -100), P(6100, 4100), P(-100, 4100)];
      addEnt({ type: 'slab', pts: q, th: 200, z: lvCur().top, layer: ensureLayer('Перекрытия') });
      const w = (a, b) => addEnt({ type: 'wall', a, b, th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      w(P(0, 0), P(6000, 0));
      w(P(6000, 0), P(6000, 4000));
      w(P(6000, 4000), P(0, 4000));
      w(P(0, 4000), P(0, 0));
      w(P(4400, 0), P(4400, 4000));
    };
    const lo = LV().cur;
    box();
    const up = addLevel({});
    box();
    switchLevel(lo, true);
    const fix = (kind, x) => {
      const pl = placeOnWall(P(x, 150), 'wall');
      return addEnt({
        type: 'fix',
        kind,
        p: pl.p,
        rot: pl.rot,
        host: pl.host,
        cfg: FIXK[kind].cfg ? FIXK[kind].cfg() : {},
        layer: 'Сантехника'
      });
    };
    const wc = fix('wcinst', 900),
      basin = fix('sink', 3700);
    documentState.docVer++;
    MEPM.sysId = 'polokal';
    MEPM.on = true;
    const Y = asmSys('polokal'),
      A0 = mepmRiserAt([2300, 210]);
    pushUndo();
    Y.riser.add({
      a: lo,
      b: up.id,
      p: A0.p,
      wall: { p: A0.p, rot: A0.rot, y: A0.y },
      foot: '87',
      rev: 1000,
      tees: [{ z: 300, dn: 110, ang: 45, dir: 'front' }]
    });
    changed();
    const all = () => S.ents.concat(lvEntsOf(up.id));
    const R1 = () => S.ents.find(e => e.view === 'riser'),
      R2 = () => lvEntsOf(up.id).find(e => e.view === 'riser');
    const port = f => {
      const q = [...skPorts(Y).values()].find(v => v.ent === f.id);
      return { p: q.seat, at: { ent: q.ent, port: q.port } };
    };
    const ax = e => asmW(e).pt([0, e.cfg.y, 0]);
    const draw = (f, zs) => {
      const s = port(f),
        o = ax(R1());
      skAddLine(skOf('polokal', true), [
        s,
        { p: [s.p[0], 700, s.p[2] - 30] },
        { p: [o[0], 700, zs + 20] },
        { p: [o[0], o[1], zs], at: { ent: R1().id, ax: 1 } }
      ]);
      const r = skBuild('polokal');
      ok(r.ok && r.sum.ok === r.sum.all, 'the branch of ' + f.kind + ': ' + JSON.stringify(r.probs || r.err));
      return S.ents.find(e => e.id === r.asm);
    };
    console.log('ports', JSON.stringify(port(wc)), JSON.stringify(port(basin)), JSON.stringify(ax(R1())));
    // the branch of the washbasin: assembled, then it is one put together by hand
    const hand0 = draw(basin, 420);
    hand0.name = 'Мойка';
    for (const p of hand0.parts) delete p.sk;
    S.x.mepSk = null;
    changed();
    const wcb0 = draw(wc, 200);
    const H = () => S.ents.find(e => e.id === hand0.id),
      B = () => S.ents.find(e => e.id === wcb0.id);
    const dock = e => (e.ext.find(x => x.to.ent === R1().id) || { to: {} }).to.port;
    const good = e => asmDocks(e).length === 2 && asmDocks(e).every(d => d.gap < 1);
    const teeOf = e => R1().cfg.tees.find(t => 'T' + t.id === String(dock(e)).replace(/e?:.*/, ''));
    ok(good(H()) && good(B()), 'both branches are docked');
    console.log('tees', JSON.stringify(R1().cfg.tees), dock(H()), dock(B()));
    const sig = e => JSON.stringify([e.parts, e.links, e.ext]);
    const take = () => {
      MEPM.asm = R1().id;
      MEPR.whole = true;
      MEPM.ed.sel = R1().parts.map(p => p.id);
    };
    const part = id => {
      MEPM.asm = R1().id;
      MEPR.whole = false;
      MEPM.ed.sel = [id];
    };
    const time = (n, f) => {
      const t0 = Date.now();
      const r = f();
      console.log(n, Date.now() - t0 + ' ms', JSON.stringify(r && r.torn), dock(H()), dock(B()), good(H()), good(B()));
      return r;
    };
    // --- 1. one tee
    const doc0 = JSON.stringify([S.ents, S.x.lv.ents]);
    const u0 = documentState.undoS.length;
    const id1 = 'T' + teeOf(B()).id,
      h0 = sig(H());
    part(id1);
    let r = time('tee 30', () => mepmRiserTurn(30));
    ok(r.ok && !r.torn.length, 'the branch of the toilet follows');
    ok(
      teeOf(B()).a === 30 && 'T' + teeOf(B()).id === id1 && good(B()),
      'the same tee at 30°: ' + JSON.stringify(R1().cfg.tees)
    );
    ok(sig(H()) === h0, 'the other branch is not touched');
    ok(documentState.undoS.length === u0 + 1, 'one undo step');
    undo();
    ok(JSON.stringify([S.ents, S.x.lv.ents]) === doc0, 'undo gives the same document');
    ok(good(B()) && good(H()), 'and the same dockings');
    // a branch put together by hand is led to the turned tee by the solver; the washbasin does not move
    const idH = 'T' + teeOf(H()).id,
      far = d => d.x.to.ent === basin.id;
    part(idH);
    r = time('hand 15', () => mepmRiserTurn(15));
    ok(r.ok && !r.torn.length && good(H()) && dock(H()) === idH + 'e:b', 'the branch put together by hand follows');
    ok(asmDocks(H()).find(far).gap < 1, 'its end at the washbasin stays');
    ok(!asmClash(H()).length, 'its parts do not stand in one another');
    undo();
    // --- 2. to the wall: it would go through it
    part(idH);
    r = time('hand 180', () => mepmRiserTurn(180));
    const t0 = r.torn[0];
    ok(
      r.torn.length === 1 && t0.asm === H().id && /наружу/.test(t0.why),
      'the branch stays: ' + JSON.stringify(r.torn)
    );
    ok(sig({ ...H(), ext: 0 }) === JSON.stringify([JSON.parse(h0)[0], JSON.parse(h0)[1], 0]), 'where it was');
    ok(!H().ext.some(x => x.to.ent === R1().id) && mepmRiserTorn().length === 1, 'its end is open and shown');
    ok(/Вернуть/.test(mepmRiserTornHTML()) && /Мойка/.test(mepmRiserTornHTML()), 'the card with «Вернуть»');
    mepmRiserBack();
    ok(JSON.stringify([S.ents, S.x.lv.ents]) === doc0 && !mepmRiserTorn().length, '«Вернуть» gives the document back');
    // --- 3. the whole riser
    const angs = e => e.cfg.tees.map(t => rkAngOf(t)),
      near = (a, b, e = 0.05) => Math.abs(a - b) < e,
      a1 = ax(R1()),
      a2 = ax(R2()),
      foot = e => asmPortsW(e).find(q => /^FT/.test(q.part) && q.id === 'a').d,
      f0 = foot(R1());
    take();
    r = time('whole 20', () => mepmRiserTurn(20));
    ok(
      !r.torn.length &&
        angs(R1())
          .concat(angs(R2()))
          .every(a => near(a, 20)),
      'every tee of both levels: ' + angs(R1()) + ' ' + angs(R2())
    );
    ok(
      R1().cfg.revA === 20 &&
        near((Math.atan2(foot(R1())[1], foot(R1())[0]) - Math.atan2(f0[1], f0[0])) * 57.29578, 20),
      'the outlet and the cleanout'
    );
    ok(
      [0, 1].every(k => near(ax(R1())[k], a1[k]) && near(ax(R2())[k], a2[k])),
      'the axis stays'
    );
    const linked = () =>
      S.x.rl.length === 1 &&
      R1().ext.some(x => x.to.lv === up.id) &&
      asmDocks(R1()).every(d => d.gap < 5) &&
      !rlinkProblems().length;
    ok(linked(), 'the levels are linked');
    ok(R1().parts.some(p => p.id === 'T1') && good(H()) && good(B()), 'the names of the parts and the dockings');
    undo();
    MEPR.all = false;
    take();
    r = mepmRiserTurn(-10);
    MEPR.all = true;
    ok(angs(R1()).every(a => near(a, -10)) && angs(R2()).every(a => near(a, 0)), 'this level only');
    undo();
    // --- 4. the place
    const hole = e =>
      XT.asm.slabHole(
        e,
        LV().list.find(l => l.id === up.id)
      );
    const ch = () => {
      const q = hole(R2()).polys[0];
      return [0, 1].map(k => q.reduce((v, p) => v + (k ? p.y : p.x) / q.length, 0));
    };
    take();
    r = time('move +300', () => mepmRiserMoveTo(a1[0] + 300, a1[1], true));
    ok(r.ok && !r.torn.length && good(H()) && good(B()), 'the branches come along');
    ok(
      [R1(), R2()].every(e => near(ax(e)[0], a1[0] + 300) && near(ax(e)[1], a1[1])),
      'both levels at the new place'
    );
    ok(linked(), 'the levels are linked at the new place: ' + JSON.stringify(rlinkProblems()));
    ok(near(ch()[0], a1[0] + 300, 1) && near(ch()[1], a1[1], 1), 'the hole of the slab goes along: ' + ch());
    ok(R1().parts.filter(p => p.k === 'clamp').length === 2, 'the clamps are at their wall');
    undo();
    take();
    // to the partition: the riser takes its axes, the distance is not less than the clamp needs
    r = mepmRiserMoveTo(4200, 2200);
    ok(
      r.ok && near(R1().cfg.y, Y.riser.gap()) && near(ax(R1())[0], 4300 - R1().cfg.y) && near(R1().rot, R2().rot),
      'at the partition: ' + ax(R1())
    );
    undo();
    ok(JSON.stringify([S.ents, S.x.lv.ents]) === doc0, 'undo');
    // --- 5. the heights, a tee more and less, 87,5°
    part(idH);
    const zH = teeOf(H()).z;
    r = mepmRiserSet(idH, 'z', zH + 40);
    ok(
      r.ok && !r.torn.length && good(H()) && teeOf(H()).hz === 1,
      'the tee is higher, its branch goes on: ' + JSON.stringify(r.torn)
    );
    undo();
    const n0 = R1().cfg.tees.length;
    r = mepmRiserTee(R1(), 1700, { dn: 110, ang: 45, a: 60 });
    ok(
      r.ok && R1().cfg.tees.length === n0 + 1 && asmPart(R1(), r.id) && near(rkAngOf(R1().cfg.tees[n0]), 60),
      'a tee more at 60°'
    );
    ok(
      MEPM.ed.sel[0] === r.id && linked() && good(H()) && good(B()),
      'it is selected; the levels and the branches hold'
    );
    r = mepmRiserDel([r.id]);
    ok(r.ok && R1().cfg.tees.length === n0 && linked(), 'and taken away');
    undo();
    undo();
    part(idH);
    r = mepmRiserSet(idH, 'ang', 90);
    ok(
      teeOf(H()) && dock(H()) === idH + ':b' && good(H()),
      '87,5° without the elbow: the docking goes to the new port: ' + dock(H()) + JSON.stringify(r.torn)
    );
    undo();
    r = mepmRiserField('top', R1().cfg.top - 100);
    ok(r.ok && linked(), 'the joint of the levels goes down as one');
    undo();
    // --- 6. «Собрать» keeps what was set by hand
    part(id1);
    mepmRiserTurn(-37);
    const zB = teeOf(B()).z;
    skBuild('polokal');
    ok(
      teeOf(B()).a === -37 && near(teeOf(B()).z, zB, 1) && good(B()),
      'the tee stays at −37°: ' + JSON.stringify(R1().cfg.tees)
    );
    undo();
    undo();
    // a locked part of a branch does not move
    for (const p of H().parts) p.lock = true;
    const h1 = sig({ ...H(), ext: 0 });
    part(idH);
    r = mepmRiserTurn(15);
    ok(r.torn.length === 1 && sig({ ...H(), ext: 0 }) === h1, 'a locked branch stays');
    undo();
    // a cross turns with both of its branches
    pushUndo();
    R1().cfg.tees.push(
      { z: 1800, dn: 110, ang: 90, dir: 'left', id: 7 },
      { z: 1800, dn: 110, ang: 90, dir: 'right', id: 8 }
    );
    Y.riser.lay(Y.riser.of(R1()));
    changed();
    const cr = R1().parts.find(p => p.id === 'T7' || p.id === 'T8').id;
    ok(R1().parts.filter(p => /^T[78]/.test(p.id)).length === 1, 'the cross is one part');
    part(cr);
    mepmRiserTurn(25);
    ok(
      near(rkAngOf(R1().cfg.tees.find(t => t.id === 7)), 115) &&
        near(rkAngOf(R1().cfg.tees.find(t => t.id === 8)), -65),
      'both branches'
    );
    ok(R1().parts.filter(p => /^T[78]/.test(p.id)).length === 1, 'it is still one cross');
    // the list of the sides: the angle of a tee turned by hand; a side chosen takes it away
    const pn = XT.asm.panel(R1());
    ok(/угол 115°/.test(pn), 'the panel says the angle');
    const i7 = R1().cfg.tees.findIndex(t => t.id === 7);
    writeFormField(R1(), `cfg.tees.${i7}.dir`, 'front');
    ok(R1().cfg.tees[i7].a == null && rkAngOf(R1().cfg.tees[i7]) === 0, 'a side of the list');
    // the project is read back with the angles
    const back = JSON.parse(JSON.stringify(R1()));
    ok(
      back.cfg.tees.some(t => near(rkAngOf(t), -65)),
      'saved'
    );
    MEPM.on = false;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
