// MEP mode, «Выставить» refused with the reason (TASK-mal1, p. 6.5; blocks/mep/mepm-align.js alnWhy): every part between the ports is locked —
// «между портами нет деталей, которые можно менять» and the parts to unlock; a target the sewer would reach only uphill — the slope less than 1/D;
// a socket against a socket — the rule of the joint; the same part — refused. A refusal changes nothing and leaves no undo step; «Применить» does
// nothing then.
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
    // everything between: the tee and the branch locked
    for (const id of [
      tee.id,
      ...e.parts.filter(p => p.prm.d === 50 || (p.k === 'lib' && p.id !== tee.id)).map(p => p.id)
    ])
      if (id !== cp) asmPart(e, id).lock = true;
    documentState.docVer++;
    MEPM.asm = e.id;
    MEPM.on = false;
    const A = { part: q, port: fq.id },
      B = { part: cp, port: lq.id };
    const before = JSON.stringify(mepmAsm());
    const n0 = documentState.undoS.length;
    const refused = (what, plan, re) => {
      ok(!plan.ok, what + ': refused');
      ok(re.test(plan.err + ' ' + (plan.hint || '')), what + ': the reason — ' + plan.err + ' / ' + plan.hint);
      ok(JSON.stringify(mepmAsm()) === before && documentState.undoS.length === n0, what + ': nothing changed');
      ok(!mepmAlignApply().ok && documentState.undoS.length === n0, what + ': «Применить» does nothing');
    };
    // 1 — all locked: what to unlock is named
    const p1p = mepmAlign(A, B);
    refused('all locked', p1p, /акреплен|нет деталей/);
    ok(/Открепите: «/.test(p1p.hint || ''), 'the parts to unlock are named: ' + p1p.hint);
    ok(
      MEPM.ed.tool && MEPM.ed.tool.err && MEPM.ed.tool.err.err === p1p.err,
      'the card of the command keeps the reason'
    );
    // 2 — the same part
    refused('one part', mepmAlign(A, { part: q, port: lq.id }), /одной детали|занят|соединён/);
    // 3 — a socket against a socket (the rule of the joint of the series)
    const sock = kit.ports(asmPart(e, cp)).find(x => x.kind === 'sock');
    const mine = kit.ports(asmPart(e, q)).find(x => x.kind === 'sock' && !asmLinkOf(e, { part: q, port: x.id }));
    if (sock && mine)
      refused(
        'socket to socket',
        mepmAlign({ part: q, port: mine.id }, { part: cp, port: sock.id }),
        /Раструб|не соединяются/
      );
    // 4 — unlocked branch, the target 40 mm below the free end: the branch flows to the tee, so its free end would go below the tee — uphill
    for (const p of mepmAsm().parts) if (p.id !== cp && p.id !== tee.id) delete p.lock;
    documentState.docVer++;
    const cpart = asmPart(mepmAsm(), cp);
    cpart.p = [cpart.p[0], cpart.p[1], cpart.p[2] - 40];
    documentState.docVer++;
    const b4 = JSON.stringify(mepmAsm());
    const sl = mepmAlign(A, B);
    ok(!sl.ok, 'uphill: refused — ' + sl.text);
    ok(
      /уклон/.test(sl.err) && /1\/D/.test(sl.err + sl.hint),
      'uphill: the reason is the slope — ' + sl.err + ' / ' + sl.hint
    );
    ok(JSON.stringify(mepmAsm()) === b4 && documentState.undoS.length === n0, 'uphill: nothing changed');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
