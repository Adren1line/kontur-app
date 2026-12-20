// MEP mode, the turn by 45°, 90° and 180° (TASK-mlk1, p. 2; blocks/mep/mepm-ed.js mepmTurnStep, MEP_INS.key, mepmPartTurn): the keys R / Q / W / F
// (Shift — the other way; the Russian layout К / Й / Ц / А) give 15 / 45 / 90 / 180°; the part being inserted turns about the axis of its port, the
// part put turns about its joined port with what hangs on it, the joined port and the links hold.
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
    W(0, 0, 3600, 0);
    W(3600, 0, 3600, 2400);
    W(3600, 2400, 0, 2400);
    W(0, 2400, 0, 0);
    const F = (kind, x, y, rot, cfg) =>
      addEnt({ type: 'fix', kind, p: P(x, y), rot, cfg: { ...FIXK[kind].cfg(), ...(cfg || {}) }, layer: 'Сантехника' });
    const wi = F('wcinst', 2600, 200, 0);
    documentState.docVer++;
    const Y = asmSys('polokal'),
      kit = Y.kit;
    const xw = mepmXPorts(null, Y).find(x => x.ent === wi.id);
    ok(xw, 'the outlet of the installation is a port of the mode');
    const conn = Y.xport(xw.raw).conn;
    // --- the assembly as the command «Труба» lays it from the outlet: a pipe of 750 mm along the outlet, docked
    const L0 = 750;
    const dir = xw.dw || [-1, 0, 0];
    let pipe = null;
    const e = asmAdd('polokal', {
      name: 'К1',
      p: P(xw.pw[0], xw.pw[1]),
      z: xw.pw[2],
      fill(a) {
        const r = asmLine(Y, a, [0, 0, 0], [dir[0] * L0, dir[1] * L0, dir[2] * L0], 110, { rev: conn !== 'sock' });
        ok(r.ok && r.ids.length === 1, 'one piece of a pipe: ' + JSON.stringify(r.msgs));
        pipe = r.ids[0];
        mepmDockAll(a, 12);
      }
    });
    ok(e.ext.length === 1 && e.ext[0].part === pipe, 'the pipe is docked with the outlet: ' + JSON.stringify(e.ext));
    const dk = e.ext[0].port,
      fr = dk === 'a' ? 'b' : 'a';
    // the tee on the free end, a branch DN50 from it to the sink and the run on to the riser
    const teeRec = pkFind('tee', mt => mt.dn.a === 110 && mt.dn.t === 110 && mt.dn.b === 50 && mt.ang === 45);
    ok(teeRec, 'a tee 110/110/50 of the series');
    const ch = asmChain(Y, e, 'lib', { part: pipe, port: fr }, 0, { rec: teeRec.id });
    let tee = ch.part;
    if (!tee)
      for (let i = 1; i < 3 && !tee; i++) tee = asmChain(Y, e, 'lib', { part: pipe, port: fr }, i, { rec: teeRec.id }).part;
    ok(tee, 'the tee is on the free end of the pipe');
    const free = kit.ports(tee).filter(q => !asmLinkOf(e, { part: tee.id, port: q.id }));
    const qb = free.find(q => q.pd === 50),
      qr = free.find(q => q.pd === 110);
    ok(qb && qr, 'the tee has a free branch DN50 and a free run DN110');
    const br = asmLine(Y, e, null, null, 50, { from: { part: tee.id, port: qb.id }, len: 400 });
    const rn = asmLine(Y, e, null, null, 110, { from: { part: tee.id, port: qr.id }, len: 500 });
    ok(br.ok && rn.ok, 'the branch and the run are laid: ' + JSON.stringify([br.msgs, rn.msgs]));
    documentState.docVer++;
    MEPM.asm = e.id;
    // --- the keys
    const K = (key, shiftKey) => mepmTurnStep({ key, shiftKey: !!shiftKey });
    ok(K('r') === 15 && K('R', true) === -15 && K('к') === 15, 'R — 15°, Shift — back');
    ok(K('q') === 45 && K('Q', true) === -45 && K('й') === 45, 'Q — 45°');
    ok(K('w') === 90 && K('W', true) === -90 && K('ц') === 90, 'W — 90°');
    ok(K('f') === 180 && K('F', true) === 180 && K('а') === 180, 'F — 180°');
    ok(K('x') === 0 && K('z') === 0 && K('Tab') === 0 && K('5') === 0, 'the axis keys, Tab and the digits are not turns');
    // --- the insert: the angle of the part being inserted about the axis of the port
    MEPM.ang = 0;
    const T = { k: 'ins', kind: 'lib', prm: { rec: teeRec.id }, n: 'тройник', ports: 3 };
    const key = (k, sh) => MEP_INS.key({ key: k, shiftKey: !!sh, preventDefault() {} }, T);
    ok(key('q') && MEPM.ang === 45, 'Q: the insert turns by 45°: ' + MEPM.ang);
    ok(key('w') && MEPM.ang === 135, 'W: + 90°: ' + MEPM.ang);
    ok(key('f') && MEPM.ang === 315, 'F: + 180°: ' + MEPM.ang);
    ok(key('w', true) && MEPM.ang === 225, 'Shift+W: − 90°: ' + MEPM.ang);
    ok(!key('x'), 'X is not taken by the insert');
    mepmCmd('iturn', 180);
    ok(MEPM.ang === 45, 'the button 180° of the panel: ' + MEPM.ang);
    // the angle goes to the part: the branch of a tee put on the free run looks otherwise than at 0°
    // the angle between two directions about the axis ax (their parts across the axis)
    const pang = (u, v, ax) => {
      const pr = w => {
        const t = w[0] * ax[0] + w[1] * ax[1] + w[2] * ax[2];
        const x = [w[0] - ax[0] * t, w[1] - ax[1] * t, w[2] - ax[2] * t];
        const l = Math.hypot(...x) || 1;
        return x.map(y => y / l);
      };
      const a = pr(u),
        b = pr(v);
      return (Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180) / Math.PI;
    };
    const scratch = mepmClone(mepmAsm());
    const at0 = mepmInsert(Y, mepmClone(scratch), T, { part: rn.ids[0], port: kit.ports(asmPart(scratch, rn.ids[0])).find(q => !asmLinkOf(scratch, { part: rn.ids[0], port: q.id })).id }, 0, 0);
    const at90 = mepmInsert(Y, mepmClone(scratch), T, { part: rn.ids[0], port: kit.ports(asmPart(scratch, rn.ids[0])).find(q => !asmLinkOf(scratch, { part: rn.ids[0], port: q.id })).id }, 0, 90);
    const bd = r => kit.ports(r.part).find(q => q.pd === 50).d;
    ok(at0.part && at90.part, 'the tee is put at 0° and at 90°');
    const ax0 = kit.ports(asmPart(scratch, rn.ids[0])).find(q => !asmLinkOf(scratch, { part: rn.ids[0], port: q.id })).d;
    const a90 = pang(bd(at0), bd(at90), ax0);
    ok(Math.abs(a90 - 90) < 0.05, 'at 90° the branch (a tee of 45°) turned by 90° about the axis of the port: ' + a90.toFixed(3));
    MEPM.ang = 0;
    // --- the part put: the tee turns about its port on the pipe by 45, 90, 180; the branch goes with it, the links hold
    const brDir = () => kit.ports(asmPart(mepmAsm(), tee.id)).find(q => q.pd === 50).d.slice();
    const onPipe = () => kit.ports(asmPart(mepmAsm(), tee.id)).find(q => asmMate(mepmAsm(), { part: tee.id, port: q.id }) && asmMate(mepmAsm(), { part: tee.id, port: q.id }).part === pipe).p.slice();
    const axT = () => kit.ports(asmPart(mepmAsm(), tee.id)).find(q => asmMate(mepmAsm(), { part: tee.id, port: q.id }) && asmMate(mepmAsm(), { part: tee.id, port: q.id }).part === pipe).d.slice();
    const ang = (u, v) => pang(u, v, axT());
    const nL = mepmAsm().links.length;
    for (const d of [45, 90, 180, -90]) {
      const u0 = brDir(),
        p0 = onPipe(),
        n0 = documentState.undoS.length;
      mepmPartTurn(tee.id, d);
      const u1 = brDir(),
        p1 = onPipe();
      ok(Math.abs(ang(u0, u1) - Math.abs(d)) < 0.05, `the turn by ${d}°: the branch turned by ${ang(u0, u1).toFixed(2)}°`);
      ok(Math.hypot(p0[0] - p1[0], p0[1] - p1[1], p0[2] - p1[2]) < 0.01, 'the port on the pipe stays');
      ok(mepmAsm().links.length === nL && documentState.undoS.length === n0 + 1, 'the links hold, one undo step');
      ok(asmDocks(mepmAsm())[0].gap < 1, 'the outlet of the installation is not touched');
    }
    // the keys of a selected part: W turns it by 90° (the adapter selKey of the common editor)
    MEPM.ed.sel = [tee.id];
    MEPM.ed.tool = null;
    const u0 = brDir();
    MEPED.key({ key: 'w', shiftKey: false, target: {}, preventDefault() {} });
    ok(Math.abs(ang(u0, brDir()) - 90) < 0.05, 'W with a selected part: 90°');
    MEPED.key({ key: 'f', shiftKey: false, target: {}, preventDefault() {} });
    ok(Math.abs(ang(u0, brDir()) - 90) < 0.05, 'F: 180° more (the branch at 90° to where it was, on the other side)');
    MEPED.key({ key: 'q', shiftKey: true, target: {}, preventDefault() {} });
    ok(Math.abs(ang(u0, brDir()) - 135) < 0.05 || Math.abs(ang(u0, brDir()) - 45) < 0.05, 'Shift+Q: − 45°');
    MEPM.ed.sel = [];
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
