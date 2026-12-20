// MEP mode, «Выставить» (TASK-mal1, p. 6.3; blocks/mep/mepm-align.js mepmAlignPlan, mepm-ed.js mepmAlign / mepmAlignApply): the free end of a line
// from the outlet of a fixture is brought to the port of a locked piece that stands on the same axis further on — the program changes the length of
// the pipe at the free end (one pipe takes the whole difference, not every pipe of the line a part of it), the ports are linked, the outlet and the
// locked piece stay; the plan changes nothing until «Применить»; the change is one undo step.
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
    ok(xw, 'the outlet of the installation is a port of the mode');
    const conn = Y.xport(xw.raw).conn;
    const dir = xw.dw || [-1, 0, 0];
    const L0 = 750;
    let p1 = null;
    const e = asmAdd('polokal', {
      name: 'К1',
      p: P(xw.pw[0], xw.pw[1]),
      z: xw.pw[2],
      fill(a) {
        const r = asmLine(Y, a, [0, 0, 0], [dir[0] * L0, dir[1] * L0, dir[2] * L0], 110, { rev: conn !== 'sock' });
        ok(r.ok && r.ids.length === 1, 'one piece from the outlet: ' + JSON.stringify(r.msgs));
        p1 = r.ids[0];
        mepmDockAll(a, 12);
      }
    });
    ok(e.ext.length === 1, 'the pipe is docked with the outlet');
    const fr = e.ext[0].port === 'a' ? 'b' : 'a';
    // a second piece on the line: the line is two pipes long, the free end is the end of the second one
    // a coupling of the series on the plain end, the second piece from it
    const jn = Y.joinOf(110);
    const cpl = asmChain(Y, e, jn.kind, { part: p1, port: fr }, 0, { ...jn.prm });
    ok(cpl.part && cpl.next, 'the coupling is on the end of the first piece');
    const rn = asmLine(Y, e, null, null, 110, { from: cpl.next, len: 500 });
    ok(rn.ok && rn.ids.length === 1, 'the second piece: ' + JSON.stringify(rn.msgs));
    const p2 = rn.ids[0];
    const q2 = kit.ports(asmPart(e, p2));
    const freeQ = q2.find(q => !asmLinkOf(e, { part: p2, port: q.id })),
      linkQ = q2.find(q => q.id !== freeQ.id);
    const u = [0, 1, 2].map(i => freeQ.d[i]);
    const span = Math.hypot(...[0, 1, 2].map(i => freeQ.p[i] - linkQ.p[i]));
    // the target: a copy of the second piece 180 mm further on the axis, locked; its port on the side of the line faces the free end
    const GAP = 180;
    const cp = asmCopy(
      kit,
      e,
      [p2],
      u.map(v => v * (span + GAP))
    )[0];
    e.links = e.links.filter(l => l.a.part !== cp && l.b.part !== cp);
    asmPart(e, cp).lock = true;
    documentState.docVer++;
    MEPM.asm = e.id;
    MEPM.on = false;
    const A = { part: p2, port: freeQ.id },
      B = { part: cp, port: linkQ.id };
    const before = JSON.stringify(mepmAsm());
    const len1 = asmPart(e, p1).prm.len,
      len2 = asmPart(e, p2).prm.len;
    const tgt = JSON.stringify([asmPart(e, cp).p, asmPart(e, cp).r]);
    // the plan: nothing changes yet
    const n0 = documentState.undoS.length;
    const plan = mepmAlign(A, B);
    ok(plan.ok, 'the plan: ' + JSON.stringify([plan.err, plan.hint]));
    ok(JSON.stringify(mepmAsm()) === before && documentState.undoS.length === n0, 'the plan changes nothing');
    ok(plan.stage === 'len', 'lengths and turns are enough: ' + plan.stage);
    ok(plan.text.includes(`длина ${Math.round(len2)} → ${Math.round(len2 + GAP)} мм`), 'what changes: ' + plan.text);
    ok(!plan.text.includes(`длина ${Math.round(len1)}`), 'the first piece is not in the change: ' + plan.text);
    ok(
      plan.changed.includes(p2) && !plan.changed.includes(cp),
      'the second piece changes, the locked one does not: ' + plan.changed
    );
    ok(MEPM.ed.ghost && MEPM.ed.ghost.meshes.some(m => m.id === p2), 'the ghost shows the result');
    // the chain that may change: the two pipes of the line; the locked piece is not in it
    const ch = mepmAlignChain(Y, mepmAsm(), A, B);
    ok(
      ch.parts.includes(p2) && ch.parts.includes(p1) && !ch.parts.includes(cp),
      'the editable chain: ' + JSON.stringify(ch)
    );
    // apply: one undo step
    const r = mepmAlignApply();
    ok(r.ok, 'applied: ' + JSON.stringify(r.msgs));
    ok(documentState.undoS.length === n0 + 1, 'one undo step');
    const e2 = mepmAsm();
    ok(
      Math.abs(asmPart(e2, p2).prm.len - (len2 + GAP)) < 0.5,
      'the second piece is 180 mm longer: ' + asmPart(e2, p2).prm.len
    );
    ok(
      Math.abs(asmPart(e2, p1).prm.len - len1) < 0.01,
      'the first piece keeps its length (one pipe takes the difference)'
    );
    ok(asmLinkOf(e2, A) && asmMate(e2, A).part === cp, 'the ports are linked');
    ok(JSON.stringify([asmPart(e2, cp).p, asmPart(e2, cp).r]) === tgt, 'the locked piece stayed');
    ok(asmDocks(e2)[0].gap < 1, 'the outlet stays docked');
    ok(!MEPM.ed.tool, 'the command ends after «Применить»');
    // undo brings the old state back
    undo();
    ok(JSON.stringify(mepmAsm()) === before, 'undo returns the assembly as it was');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
