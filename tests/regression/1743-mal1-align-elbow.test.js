// MEP mode, «Выставить» with the choice of the angle of an elbow (TASK-mal1, p. 6.3; blocks/mep/mepm-align.js, assembly/asm-ops.js asmSwap): a
// locked vertical piece, an elbow 87.5° at its bottom and a piece from it; the target (a locked piece) stands where the piece would come out of an
// elbow 45° — neither the lengths, nor the turns, nor the slope bring the direction, so the program takes the elbow 45° of the series (the family of
// the same DN) instead of 87.5°; the change is told («Отвод … 87,5° → … 45°»), the locked parts stay, the ports are linked.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    const W = (ax, ay, bx, by) =>
      addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    W(0, 0, 4800, 0);
    W(4800, 0, 4800, 3000);
    W(4800, 3000, 0, 3000);
    W(0, 3000, 0, 0);
    const wi = addEnt({
      type: 'fix',
      kind: 'wcinst',
      p: P(3800, 200),
      rot: 0,
      cfg: FIXK.wcinst.cfg(),
      layer: 'Сантехника'
    });
    documentState.docVer++;
    const Y = asmSys('polokal'),
      kit = Y.kit;
    const xw = mepmXPorts(null, Y).find(x => x.ent === wi.id);
    const conn = Y.xport(xw.raw).conn;
    const dir = xw.dw || [-1, 0, 0];
    let p1 = null;
    // a vertical piece down from a point 600 mm over the outlet (locked: the line hangs on it), an elbow at its bottom, a horizontal piece from it
    const e = asmAdd('polokal', {
      name: 'К1',
      p: P(xw.pw[0] - 600, xw.pw[1] + 400),
      z: xw.pw[2] + 700,
      fill(a) {
        const r = asmLine(Y, a, [0, 0, 0], [0, 0, -400], 110, { rev: true });
        ok(r.ok, 'the vertical piece: ' + JSON.stringify(r.msgs));
        p1 = r.ids[0];
      }
    });
    const freeOf = id => kit.ports(asmPart(e, id)).find(q => !asmLinkOf(e, { part: id, port: q.id }));
    /** A line of DN110 from the free port ref (a coupling first when the port is a plain end). */
    const lineFrom = (ref, len) => {
      let r = asmLine(Y, e, null, null, 110, { from: ref, len });
      if (!r.ok) {
        const jn = Y.joinOf(110);
        const c = asmChain(Y, e, jn.kind, ref, 0, { ...jn.prm });
        r = asmLine(Y, e, null, null, 110, { from: c.next, len });
      }
      ok(r.ok, 'a line: ' + JSON.stringify(r.msgs));
      return r.ids[0];
    };
    const elbow = pkFind('elbow', mt => Object.values(mt.dn).every(v => v === 110) && mt.ang === 87.5);
    ok(elbow, 'an elbow 87.5° DN110 of the series');
    const item = { kind: 'lib', prm: { rec: elbow.id } };
    const f1 = freeOf(p1);
    ok(f1.d[2] < -0.999, 'the free end of the vertical piece looks down');
    const i2 = mepmInsert(Y, e, item, { part: p1, port: f1.id }, 0, 0);
    ok(i2.part && i2.next, 'the elbow at the bottom');
    const e2 = i2.part.id;
    const piv2 = kit.ports(asmPart(e, e2)).find(q => q.id !== i2.next.port);
    const h = lineFrom(i2.next, 400);
    const fh = freeOf(h);
    const lh = kit.ports(asmPart(e, h)).find(q => q.id !== fh.id);
    const span = Math.hypot(...[0, 1, 2].map(i => fh.p[i] - lh.p[i]));
    // the target: where the piece comes out of the elbow 45° of the series (the same replacement on a copy), locked
    const el45 = pkFind('elbow', mt => Object.values(mt.dn).every(v => v === 110) && mt.ang === 45);
    ok(el45, 'an elbow 45° DN110 of the series');
    const tmp = mepmClone(e);
    const sw = asmSwap(Y, tmp, e2, { kind: 'lib', prm: { rec: el45.id } }, { keep: true, anchor: piv2.id });
    ok(sw.ok, 'the replacement on the copy: ' + JSON.stringify(sw.msgs));
    const ht = asmPart(tmp, h);
    const cp = asmCopy(kit, e, [h], [0, 0, 0])[0];
    e.links = e.links.filter(l => l.a.part !== cp && l.b.part !== cp);
    Object.assign(asmPart(e, cp), { p: ht.p.slice(), r: ht.r.map(x => x.slice()) });
    const cq = kit.ports(asmPart(e, cp));
    const cFree = cq.find(q => q.id === fh.id),
      cLink = cq.find(q => q.id === lh.id);
    // 150 mm further along the piece: its length changes as well
    asmMove(
      kit,
      e,
      [cp],
      cFree.d.map(x => x * (span + 150))
    );
    e.links = e.links.filter(l => l.a.part !== cp && l.b.part !== cp);
    asmPart(e, cp).lock = true;
    asmPart(e, p1).lock = true;
    documentState.docVer++;
    MEPM.asm = e.id;
    MEPM.on = false;
    const A = { part: h, port: fh.id },
      B = { part: cp, port: cLink.id };
    const snap = id => JSON.stringify([asmPart(mepmAsm(), id).p, asmPart(mepmAsm(), id).r, asmPart(mepmAsm(), id).prm]);
    const sp = snap(p1),
      sc = snap(cp);
    const n0 = documentState.undoS.length;
    const t0 = Date.now();
    const plan = mepmAlign(A, B);
    const ms = Date.now() - t0;
    ok(plan.ok, 'the plan: ' + JSON.stringify([plan.err, plan.hint]));
    ok(plan.stage === 'swap', 'another elbow of the series: ' + plan.stage);
    const swl = plan.lines.find(l => l.k === 'swap');
    ok(swl && swl.part === e2 && /87,5°.*→.*45°/.test(swl.n), 'the change of the elbow is told: ' + plan.text);
    ok(
      plan.lines.some(l => l.k === 'len' && l.part === h),
      'the length of the piece changes: ' + plan.text
    );
    ok(ms < 15000, 'the plan in a reasonable time: ' + ms + ' ms');
    const r = mepmAlignApply();
    ok(r.ok && documentState.undoS.length === n0 + 1, 'applied as one undo step');
    const a2 = mepmAsm();
    ok(asmPart(a2, e2).prm.rec === el45.id, 'the elbow is 45° now');
    ok(asmMate(a2, A) && asmMate(a2, A).part === cp, 'the ports are linked');
    ok(snap(p1) === sp && snap(cp) === sc, 'the locked parts stayed');
    ok(asmLinkOf(a2, { part: e2, port: piv2.id }), 'the elbow is still on the vertical piece');
    console.log('plan', ms, 'ms:', plan.text);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
