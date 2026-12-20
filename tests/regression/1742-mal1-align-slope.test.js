// MEP mode, «Выставить» with the slope (TASK-mal1, p. 6.3; blocks/mep/mepm-align.js): a line with the slope 20 mm/m from the outlet (two pipes, the
// socket of the second on the plain end of the first); the target (a locked piece) stands on the same direction 180 mm further and 30 mm lower — the lengths and the turns cannot bring the
// port down without turning its direction, so the program tilts the pipes (the first goes down steeper, the second keeps its direction); every
// horizontal pipe of the result keeps the slope along the flow not less than 1/D (sewSlopeMin, СП 30.13330.2020, п. 19.1).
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
    const L0 = 750,
      I0 = 0.02;
    let p1 = null;
    const e = asmAdd('polokal', {
      name: 'К1',
      p: P(xw.pw[0], xw.pw[1]),
      z: xw.pw[2],
      fill(a) {
        const r = asmLine(Y, a, [0, 0, 0], [dir[0] * L0, dir[1] * L0, -L0 * I0], 110, { rev: conn !== 'sock' });
        ok(r.ok && r.ids.length === 1, 'one piece from the outlet: ' + JSON.stringify(r.msgs));
        p1 = r.ids[0];
        mepmDockAll(a, 12);
      }
    });
    ok(e.ext.length === 1, 'the pipe is docked with the outlet');
    const fr = e.ext[0].port === 'a' ? 'b' : 'a';
    // the second piece: its socket on the plain end of the first one (the socket looks against the flow)
    const rn = asmLine(Y, e, [0, 0, -2000], [500, 0, -2000], 110, {});
    ok(rn.ok && rn.ids.length === 1, 'the second piece: ' + JSON.stringify(rn.msgs));
    const sk = kit.ports(asmPart(e, rn.ids[0])).find(q => q.kind === 'sock');
    ok(
      sk && asmConnect(kit, e, { part: rn.ids[0], port: sk.id }, { part: p1, port: fr }).ok,
      'the second piece is on the first one'
    );
    const p2 = rn.ids[0];
    const q2 = kit.ports(asmPart(e, p2));
    const freeQ = q2.find(q => !asmLinkOf(e, { part: p2, port: q.id })),
      linkQ = q2.find(q => q.id !== freeQ.id);
    const span = Math.hypot(...[0, 1, 2].map(i => freeQ.p[i] - linkQ.p[i]));
    const i1 = mepmRun(Y, asmPart(e, p1)).i,
      i2 = mepmRun(Y, asmPart(e, p2)).i;
    ok(
      Math.abs(i1 - I0) < 1e-3 && Math.abs(i2 - I0) < 1e-3,
      'the line goes down by 20 mm/m along the flow: ' + [i1, i2]
    );
    const cp = asmCopy(
      kit,
      e,
      [p2],
      [0, 1, 2].map(i => freeQ.d[i] * (span + 180) + (i === 2 ? -30 : 0))
    )[0];
    e.links = e.links.filter(l => l.a.part !== cp && l.b.part !== cp);
    asmPart(e, cp).lock = true;
    documentState.docVer++;
    MEPM.asm = e.id;
    MEPM.on = false;
    const A = { part: p2, port: freeQ.id },
      B = { part: cp, port: linkQ.id };
    const n0 = documentState.undoS.length;
    const plan = mepmAlign(A, B);
    ok(plan.ok, 'the plan: ' + JSON.stringify([plan.err, plan.hint]));
    ok(plan.stage === 'tilt', 'the tilt is needed: ' + plan.stage);
    ok(
      plan.lines.some(l => l.k === 'slope'),
      'the change of the slope is told: ' + plan.text
    );
    const r = mepmAlignApply();
    ok(r.ok && documentState.undoS.length === n0 + 1, 'applied as one undo step');
    const a2 = mepmAsm();
    ok(asmMate(a2, A) && asmMate(a2, A).part === cp, 'the ports are linked');
    const mn = sewSlopeMin(110);
    for (const id of [p1, p2]) {
      const R = mepmRun(Y, asmPart(a2, id));
      ok(!R.vert && R.i >= mn - 1e-5, `the slope of ${id} is not less than 1/D (${mn}): ${R.i}`);
    }
    ok(mepmRun(Y, asmPart(a2, p1)).i > I0 + 0.01, 'the first pipe goes down steeper');
    ok(asmDocks(a2)[0].gap < 1, 'the outlet stays docked');
    ok(!asmChecks(a2).some(c => /контруклон|меньше наименьшего/.test(c.msg)), 'no remark on the slope');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
