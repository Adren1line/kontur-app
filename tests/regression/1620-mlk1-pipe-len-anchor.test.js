// MEP mode, the length of a piece of a pipe (TASK-mlk1, p. 1; blocks/mep/mepm-core.js mepmLenKeep, mepm-ed.js mepmPartLen): the scenario of the owner —
// a pipe from the outlet of an installation, a tee on it, a branch to the sink; the length of the pipe is changed both ways: the outlet of the
// installation does not move, the tee and the branch move by the difference along the pipe, the links hold. The end the user chose («держать
// этот конец»), a refusal when the moving end is docked itself, the choice by the graph when no end is docked directly.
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
    const nLinks = e.links.length;
    documentState.docVer++;
    MEPM.asm = e.id;
    // --- which end stays: the docked one (it was the end b of the old rule «the linked end stays» that went into the installation)
    const K = mepmLenKeep(Y, e, pipe);
    ok(K.keep === dk && /выпуск/.test(K.why), 'the docked end of the pipe stays: ' + JSON.stringify(K));
    // the rule before the fix («the linked end stays») kept the end at the tee: the pipe went into the installation
    const old = asmLinkOf(e, { part: pipe, port: 'a' }) || !asmLinkOf(e, { part: pipe, port: 'b' }) ? 'a' : 'b';
    ok(old !== dk, 'the scenario of the owner: the old rule kept the other end (' + old + ')');
    const W0 = asmW(e);
    const snap = () => {
      const g = id => W0.pt(asmPart(mepmAsm(), id).p);
      const pp = asmPart(mepmAsm(), pipe);
      const end = W0.pt(kit.ports(pp).find(q => q.id === fr).p);
      return { tee: g(tee.id), br: g(br.ids[0]), rn: g(rn.ids[0]), end, dock: asmDocks(mepmAsm())[0].gap };
    };
    const along = (a, b) => (b[0] - a[0]) * dir[0] + (b[1] - a[1]) * dir[1] + (b[2] - a[2]) * dir[2];
    const across = (a, b) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const t = along(a, b);
      return Math.hypot(d[0] - dir[0] * t, d[1] - dir[1] * t, d[2] - dir[2] * t);
    };
    const s0 = snap();
    ok(s0.dock < 1, 'the pipe stands on the outlet: ' + s0.dock);
    for (const [L, dL] of [
      [600, -150],
      [900, 300]
    ]) {
      const before = snap();
      const u0 = documentState.undoS.length;
      const r = mepmPartLen(pipe, L);
      const a = snap();
      ok(r.ok && r.keep === dk, `length ${L}: done, the docked end kept: ` + JSON.stringify(r));
      ok(documentState.undoS.length === u0 + 1, 'one undo step');
      ok(Math.abs(asmPart(mepmAsm(), pipe).prm.len - L) < 0.01, 'the length of the piece is ' + L);
      ok(a.dock < 1, `length ${L}: the outlet of the installation did not move (gap ${a.dock})`);
      // the free end moves along the pipe by the difference (the seat of the socket of a cut piece may differ from that of a whole pipe by a few mm)
      const dE = along(before.end, a.end);
      ok(
        Math.sign(dE) === Math.sign(dL) && Math.abs(dE - dL) < 20 && across(before.end, a.end) < 0.5,
        `length ${L}: the free end moved along the pipe by ${dE.toFixed(2)} (asked ${dL})`
      );
      for (const k of ['tee', 'br', 'rn']) {
        const d = along(before[k], a[k]);
        ok(
          Math.abs(d - dE) < 0.5 && across(before[k], a[k]) < 0.5,
          `length ${L}: «${k}» moved with the free end: ${d.toFixed(2)} / ${across(before[k], a[k]).toFixed(2)}`
        );
      }
      ok(mepmAsm().links.length === nLinks, 'the links hold: ' + mepmAsm().links.length + ' of ' + nLinks);
    }
    // --- the undo brings the length back
    undo();
    ok(Math.abs(asmPart(mepmAsm(), pipe).prm.len - 600) < 0.01, 'the undo returns the length 600');
    // --- the end chosen by hand against the docked end: refused with the reason, nothing changes
    mepmPartHold(pipe, fr);
    ok(asmPart(mepmAsm(), pipe).hold === fr, 'the end to keep is kept in the data of the part (hold)');
    const u1 = documentState.undoS.length;
    const rh = mepmPartLen(pipe, 700);
    ok(
      !rh.ok && /неподвижен/.test(rh.msgs.join(' ')) && documentState.undoS.length === u1,
      'the docked end may not leave the outlet: ' + JSON.stringify(rh)
    );
    mepmPartHold(pipe, null);
    ok(!asmPart(mepmAsm(), pipe).hold, '«авто» drops the choice');
    // --- a piece without a docked end: the end nearer to the docking by the graph stays (the run after the tee: the end at the tee)
    const run = asmPart(mepmAsm(), rn.ids[0]);
    const atTee = ['a', 'b'].find(s => asmLinkOf(mepmAsm(), { part: run.id, port: s }));
    const Kr = mepmLenKeep(Y, mepmAsm(), run.id);
    ok(Kr.keep === atTee, 'the run keeps its end at the tee: ' + JSON.stringify(Kr));
    const tip0 = kit.ports(run).find(q => q.id !== atTee).p.slice();
    const rr = mepmPartLen(run.id, 300);
    const run2 = asmPart(mepmAsm(), run.id);
    const tip1 = kit.ports(run2).find(q => q.id !== atTee).p;
    ok(rr.ok && Math.abs(Math.hypot(tip0[0] - tip1[0], tip0[1] - tip1[1], tip0[2] - tip1[2]) - 200) < 20, 'the free end of the run moved by about 200');
    ok(snap().dock < 1, 'the outlet is not touched');
    // the end chosen by hand where nothing is fixed: the other end moves and the whole chain behind it goes along
    mepmPartHold(run.id, run2 && ['a', 'b'].find(s => s !== atTee));
    const Kh = mepmLenKeep(Y, mepmAsm(), run.id);
    ok(Kh.keep !== atTee && /вручную/.test(Kh.why), 'the end chosen by hand: ' + JSON.stringify(Kh));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
