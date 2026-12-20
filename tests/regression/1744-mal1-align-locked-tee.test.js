// MEP mode, «Выставить» with a locked tee (TASK-mal1, p. 6.3; blocks/mep/mepm-align.js, the guard of mepmOp): the pipe from the outlet, a tee on it
// (locked), a branch DN50 from the tee (a piece, an elbow 45°, a piece). The target stands off the free end of the branch by a shift that the length
// of the pipe before the tee would give at once — but the tee is locked, so the program brings the port by the parts beyond the tee (the pieces of
// the branch); the tee and the pipe before it do not move, the editable chain does not hold them and names the tee as locked.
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
        p1 = r.ids[0];
        mepmDockAll(a, 12);
      }
    });
    ok(e.ext.length === 1, 'the pipe is docked with the outlet');
    const fr = e.ext[0].port === 'a' ? 'b' : 'a';
    // the tee on the free end; from its branch DN50: a piece, an elbow 45°, a piece with the free end
    const teeRec = pkFind('tee', mt => mt.dn.a === 110 && mt.dn.t === 110 && mt.dn.b === 50 && mt.ang === 45);
    let tee = null;
    for (let i = 0; i < 3 && !tee; i++) tee = asmChain(Y, e, 'lib', { part: p1, port: fr }, i, { rec: teeRec.id }).part;
    ok(tee, 'the tee');
    let qb = kit.ports(tee).find(q => !asmLinkOf(e, { part: tee.id, port: q.id }) && q.pd === 50);
    // the branch level, to the side (as the mode turns a tee: mepmSide)
    {
      const pv = kit.ports(tee).find(q => asmLinkOf(e, { part: tee.id, port: q.id }));
      asmAim(kit, e, tee.id, pv.id, qb.id, [-pv.d[1], pv.d[0], 0]);
      qb = kit.ports(asmPart(e, tee.id)).find(q => q.id === qb.id);
    }
    const bp = asmLine(Y, e, null, null, 50, { from: { part: tee.id, port: qb.id }, len: 400 });
    ok(bp.ok, 'the branch piece: ' + JSON.stringify(bp.msgs));
    const freeOf = id => kit.ports(asmPart(e, id)).find(q => !asmLinkOf(e, { part: id, port: q.id }));
    const el = pkFind('elbow', mt => Object.values(mt.dn).every(v => v === 50) && mt.ang === 45);
    const ie = mepmInsert(
      Y,
      e,
      { kind: 'lib', prm: { rec: el.id } },
      { part: bp.ids[0], port: freeOf(bp.ids[0]).id },
      0,
      0
    );
    ok(ie.part && ie.next, 'the elbow on the branch');
    let qq = asmLine(Y, e, null, null, 50, { from: ie.next, len: 300 });
    if (!qq.ok) {
      const jn = Y.joinOf(50);
      const c = asmChain(Y, e, jn.kind, ie.next, 0, { ...jn.prm });
      qq = asmLine(Y, e, null, null, 50, { from: c.next, len: 300 });
    }
    ok(qq.ok, 'the last piece: ' + JSON.stringify(qq.msgs));
    const q = qq.ids[0];
    const fq = freeOf(q),
      lq = kit.ports(asmPart(e, q)).find(x => x.id !== fq.id);
    const span = Math.hypot(...[0, 1, 2].map(i => fq.p[i] - lq.p[i]));
    // the target: the last piece shifted by 120 mm along the pipe before the tee and 60 mm across, locked
    const u = (() => {
      const ps = kit.ports(asmPart(e, p1));
      const a = ps.find(x => x.id === e.ext[0].port),
        b = ps.find(x => x.id === fr);
      const v = [0, 1, 2].map(i => b.p[i] - a.p[i]);
      const l = Math.hypot(...v);
      return v.map(x => x / l);
    })();
    const side = [-u[1], u[0], 0];
    const cp = asmCopy(
      kit,
      e,
      [q],
      [0, 1, 2].map(i => fq.d[i] * span + u[i] * 120 + side[i] * 60)
    )[0];
    e.links = e.links.filter(l => l.a.part !== cp && l.b.part !== cp);
    asmPart(e, cp).lock = true;
    asmPart(e, tee.id).lock = true;
    documentState.docVer++;
    MEPM.asm = e.id;
    MEPM.on = false;
    const A = { part: q, port: fq.id },
      B = { part: cp, port: lq.id };
    const snap = id => JSON.stringify([asmPart(mepmAsm(), id).p, asmPart(mepmAsm(), id).r, asmPart(mepmAsm(), id).prm]);
    const st = snap(tee.id),
      sp = snap(p1),
      sc = snap(cp);
    const ch = mepmAlignChain(Y, mepmAsm(), A, B);
    ok(
      !ch.parts.includes(tee.id) && !ch.parts.includes(p1),
      'the editable chain does not hold the tee and the pipe before it: ' + JSON.stringify(ch)
    );
    ok(ch.locked.includes(tee.id), 'the tee is named as locked');
    ok(ch.parts.includes(bp.ids[0]) && ch.parts.includes(q), 'the pieces of the branch may change');
    const n0 = documentState.undoS.length;
    const plan = mepmAlign(A, B);
    ok(plan.ok, 'the plan: ' + JSON.stringify([plan.err, plan.hint]));
    ok(
      !plan.changed.includes(tee.id) && !plan.changed.includes(p1),
      'the plan does not change the tee and the pipe before it: ' + plan.text
    );
    const r = mepmAlignApply();
    ok(r.ok && documentState.undoS.length === n0 + 1, 'applied as one undo step');
    const a2 = mepmAsm();
    ok(
      snap(tee.id) === st && snap(p1) === sp && snap(cp) === sc,
      'the tee, the pipe before it and the target did not move'
    );
    ok(asmPart(a2, tee.id).lock, 'the tee is still locked');
    ok(asmMate(a2, A) && asmMate(a2, A).part === cp, 'the ports are linked');
    ok(asmDocks(a2)[0].gap < 1, 'the outlet stays docked');
    // the same without the lock: the tee may move — the plan is free to take the pipe before it
    asmPart(mepmAsm(), tee.id).lock = false;
    console.log('plan:', plan.text);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
