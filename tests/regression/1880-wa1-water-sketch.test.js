// The water by a sketch («Собрать», assembly/asm-route-press.js, plumbing/asm-water-route.js, mep/mepm-sketch-pair.js) on the scene of a bathroom and a kitchen: both series, the pair of the cold and the hot
// water, the branches, the diameters by the flow and by hand, the ends in their ports (≤ 1 mm), the reasons of a refusal, one undo step, the second assembly gives the same, a part set by hand stays, the
// bends of PE-Xc and the elbows of 45°, a line without a source.
// @timeout 300
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    const scene = require('./wa1-scene.js');
    const K = { S, P, addEnt, FIXK, defaultWallTypes, mfDefault, changed };
    const J = JSON.stringify;
    let C, H, I, sk;
    const start = (id, pipe) => {
      I = scene(K, pipe || (id === 'ppr' ? 'ppr' : 'pex'));
      S.x.mepSk = {};
      documentState.docVer++;
      C = asmSys(id);
      H = asmSys(id + '-gvs');
      sk = skOf(id, true);
    };
    const at = (Y, e, no) => {
      const q = [...skPorts(Y).values()].find(v => v.ent === e && (!no || v.n.includes(no)));
      return { p: q.seat, at: { ent: q.ent, port: q.port } };
    };
    const asm = id => byId(skOf(id).built.asm);
    const bad = A =>
      asmChecks(A)
        .filter(c => c.sev !== 'info')
        .map(c => c.msg);
    const near = (A, no) => A.nodes.find(n => Math.hypot(n.p[0] - no[0], n.p[1] - no[1]) < 2);
    const sound = A => {
      ok(!bad(A).length, 'no remarks: ' + bad(A));
      ok(!asmClash(A).length && !asmClashOthers(A).length, A.sys + ': no intersections');
      ok(
        asmDocks(A).every(d => d.gap <= 1),
        'the ends stand in their ports: ' + asmDocks(A).map(d => d.gap)
      );
      const kit = asmSys(A.sys).kit;
      for (const l of A.links) {
        const [p, q] = [l.a, l.b].map(x => kit.ports(asmPart(A, x.part)).find(v => v.id === x.port));
        ok(Math.hypot(...p.p.map((v, i) => v - q.p[i])) <= 1, 'a joint is open: ' + J(l));
        ok(asmJointOf(p, q).st === 'ok', 'a joint of the series: ' + J(l) + asmJointOf(p, q).why);
      }
    };
    /** The trunk manifold → washbasin and the branch to the kitchen, pairs; the toilet — a single line. */
    const draw = () => {
      const m = at(C, I.mf, 'вых. 1'),
        b = at(C, I.basin),
        w = at(C, I.wc);
      const pair = ids => ids.forEach(id => (sk.edges.find(e => e.id === id).pair = 1));
      pair(
        skAddLine(sk, [
          m,
          { p: [m.p[0], m.p[1], 20] },
          { p: [m.p[0], 1500, 20] },
          { p: [1825, 1500, 20] },
          { p: [1825, 2880, 20] },
          b
        ])
      );
      pair(
        skAddLine(sk, [
          { p: [m.p[0], 1300, 20], edge: sk.edges[1].id },
          { p: [2700, 1300, 20] },
          { p: [2700, 1425, 20] },
          at(C, I.sink)
        ])
      );
      skAddLine(sk, [
        w,
        { p: [600, 2843, 948] },
        { p: [600, 2843, 20] },
        { p: [600, 1500, 20] },
        { p: [m.p[0], 1500, 20], node: near(sk, [m.p[0], 1500]).id }
      ]);
      changed();
    };
    const sig = () => J(S.ents.filter(e => e.type === 'asm').map(e => [e.sys, e.parts, e.links, e.ext]));
    for (const id of ['teceflex', 'ppr']) {
      // --- 1. the pair with its branches by one undo step
      start(id);
      draw();
      const u0 = documentState.undoS.length,
        n0 = S.ents.length;
      const r = skBuild(id);
      ok(r.ok && r.sum.ok === 3 && r.sum.all === 3, id + ': three branches of the cold water: ' + J(r.probs));
      ok(skOf(H.id).built.sum.ok === 2 && !skOf(H.id).built.probs.length, id + ': two branches of the hot water');
      ok(documentState.undoS.length === u0 + 1 && S.ents.length === n0 + 2, 'one undo step, two assemblies');
      sound(asm(id));
      sound(asm(H.id));
      // the two threads do not come nearer than the pipes with their insulation
      const caps = A => asmBodies(A).filter(b => b.a);
      const gap = Math.min(...caps(asm(id)).flatMap(p => caps(asm(H.id)).map(q => asmSegGap(p.a, p.b, q.a, q.b) - p.r - q.r)));
      ok(gap > 5, id + ': the threads are apart by ' + gap);
      // the control of the checks: a thread moved on the other one is seen
      const Z = asm(H.id),
        p0 = Z.p;
      Z.p = P(p0.x - 30, p0.y);
      Z.z = (Z.z || 0) - 35;
      documentState.docVer++;
      ok(asmClashOthers(Z).length || asmClash(Z).length, 'the check sees an intersection');
      Z.p = p0;
      Z.z += 35;
      documentState.docVer++;
      // --- 2. the diameters: at the outlet — its own, never smaller towards the source
      const chains = skOf(id).built.chains;
      const dOf = part => asm(id).parts.filter(p => p.k === 'run' && p.id.startsWith(part)).map(p => p.prm.d);
      ok(Object.values(chains).every(c => c.d >= 16), 'every line has a diameter');
      const trunk = Object.values(chains).sort((a, b) => b.edges.length - a.edges.length)[0];
      ok(trunk.d >= Math.max(...Object.values(chains).map(c => c.d)), 'the line at the source is the largest one');
      if (id === 'teceflex') {
        const wc = 'k' + sk.nodes.find(n => n.at && n.at.ent === I.wc).id;
        ok(dOf(wc).every(d => d === 20), 'the toilet has Ø20 of its port: ' + dOf(wc));
        ok(dOf('k' + sk.nodes.find(n => n.at && n.at.ent === I.sink).id).every(d => d === 16), 'the kitchen has Ø16');
        ok(
          asm(id).parts.some(p => /^tece-7605(08|09)$/.test(p.prm.rec)),
          'a reducing tee of the catalogue'
        );
      }
      // --- 3. the specification: the articles, a sleeve on every press end, the holders
      const rows = asmSpecRows(asm(id)),
        q = re => rows.filter(x => re.test(x.name)).reduce((s, x) => s + x.q, 0);
      ok(q(/Держатель-гребёнка|Опора-клипса/) > 5, 'the holders are counted');
      if (id === 'teceflex') {
        const ends = asm(id)
          .parts.filter(p => p.k === 'lib')
          .reduce((s, p) => s + C.kit.ports(p).filter(x => x.conn === 'press').length, 0);
        ok(ends && q(/Пресс-втулка/) === ends, `sleeves ${q(/Пресс-втулка/)} for ${ends} press ends`);
        ok(q(/TECE 7670/) > 0 && q(/TECE 7636/) === 1, 'the elbows and the connection of the manifold by the articles');
      } else ok(q(/Угольник 90°/) > 0 && q(/Угольник PPR/) > 0, 'the elbows and the threads of PPR');
      // --- 4. again — the same; undo — nothing is left; redo by the button — the same
      const s1 = sig();
      skBuild(id);
      ok(sig() === s1, id + ': the second assembly gives the same');
      undo();
      ok(sig() === s1, 'undo of the second one');
      undo();
      ok(!S.ents.some(e => e.type === 'asm') && !(skOf(id).built || {}).asm, 'undo of the first one: no assemblies');
      sk = skOf(id);
      // --- 5. a diameter by hand stays over the assemblies
      const top = id === 'teceflex' ? 25 : 25;
      const e0 = sk.edges[0].id;
      skSection(sk, e0).forEach(e => (skEdge(sk, e).d = top));
      changed();
      for (let k = 0; k < 2; k++) {
        const r5 = skBuild(id);
        ok(r5.sum.ok === 3, 'with a diameter by hand: ' + J(r5.probs));
        ok(
          asm(id).parts.some(p => p.k === 'run' && p.prm.d === top) && skEdge(skOf(id), e0).d === top,
          'the segment has its Ø' + top
        );
        sound(asm(id));
      }
      // --- 6. a part set by hand stays, the line comes to it
      sk = skOf(id);
      const kit = 'k' + sk.nodes.find(n => n.at && n.at.ent === I.sink).id;
      const el = asm(id).parts.find(p => p.id.startsWith(kit + '_e'));
      el.lock = true;
      const was = J([el.p, el.r, el.prm]);
      const v = sk.nodes.find(n => Math.abs(n.p[0] - 1825) < 2 && Math.abs(n.p[1] - 2880) < 2);
      pushUndo();
      skMove(sk, v.id, [1790, 2850, 25], null);
      changed();
      const r6 = skBuild(id);
      const e6 = asmPart(asm(id), el.id);
      ok(e6 && e6.lock && J([e6.p, e6.r, e6.prm]) === was, 'the locked elbow stays');
      ok(r6.sum.ok === 3 && r6.sum.hand === 1, 'the lines go round it: ' + J(r6.probs));
      sound(asm(id));
    }
    // --- 7. the reasons: a pipe of another series, a body on the outlet, two sources
    start('ppr', 'pex');
    skAddLine(sk, [at(C, I.mf, 'вых. 1'), { p: [1013, 1500, 20] }, at(C, I.basin)]);
    changed();
    let r = skBuild('ppr');
    ok(!r.ok && r.probs[0].code === 'dn' && /PE-Xc/.test(r.probs[0].msg), 'an outlet for another pipe: ' + J(r.probs));
    start('teceflex');
    const m = at(C, I.mf, 'вых. 1');
    skAddLine(sk, [m, { p: [m.p[0], 1500, 20] }, { p: [1825, 1500, 20] }, at(C, I.basin)]);
    skAddLine(sk, [{ p: [1400, 1500, 20], edge: sk.edges[1].id }, { p: [2700, 1425, 20] }, at(C, I.sink)]);
    addEnt({ type: 'beam', a: P(1500, 2700), b: P(2300, 2700), w: 600, h: 1100, zt: 900, layer: 'Стены' });
    changed();
    r = skBuild('teceflex');
    const pr = r.probs[0];
    ok(r.sum.ok === 1 && r.sum.all === 2 && r.probs.length === 1, 'the other branch is assembled: ' + J(r));
    ok(pr.code === 'clash' && pr.mm > 0 && pr.p && /\d+ мм/.test(pr.msg) && pr.edges.length, 'the reason has a number and a place: ' + J(pr));
    start('teceflex');
    skAddLine(sk, [at(C, I.mf, 'вых. 1'), { p: [1013, 600, 20] }, { p: [1063, 600, 20] }, at(C, I.mf, 'вых. 2')]);
    changed();
    r = skBuild('teceflex');
    ok(!r.ok && r.probs[0].code === 'two' && /два источника/.test(r.probs[0].msg), 'two sources: ' + J(r.probs));
    // --- 8. no source: it is assembled with a remark
    start('teceflex');
    skAddLine(sk, [{ p: [1000, 1000, 20] }, { p: [1825, 1000, 20] }, { p: [1825, 2900, 20] }, at(C, I.basin)]);
    changed();
    r = skBuild('teceflex');
    ok(r.ok && r.notes.some(n => n.code === 'nosrc') && !r.probs.length, 'a line from a free end: ' + J(r));
    // --- 9. the turns: bends of the pipe not under 5·D, a line drawn aslant — turns of 45°
    for (const id of ['teceflex', 'ppr']) {
      start(id);
      const m1 = at(C, I.mf, 'вых. 1');
      skAddLine(sk, [
        m1,
        { p: [m1.p[0], m1.p[1], 25] },
        { p: [m1.p[0], 1000, 25] },
        { p: [1825, 1812, 25] },
        { p: [1825, 2900, 25] },
        at(C, I.basin)
      ]);
      if (id === 'teceflex') sk.turns = 'auto';
      changed();
      r = skBuild(id);
      ok(r.ok, id + ' aslant: ' + J(r.probs));
      sound(asm(id));
      const ps = asm(id).parts;
      if (id === 'ppr') ok(ps.filter(p => /elbow45/.test(p.prm.rec)).length === 2, 'two elbows of 45°');
      else {
        const bs = ps.filter(p => p.k === 'bend');
        ok(bs.length >= 4 && bs.every(p => p.prm.R >= 5 * p.prm.d), 'bends of 5·D: ' + J(bs.map(p => p.prm)));
        ok(bs.filter(p => Math.abs(p.prm.ang - 45) < 1).length === 2, 'two bends of 45°');
      }
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
  process.exit();
})();
