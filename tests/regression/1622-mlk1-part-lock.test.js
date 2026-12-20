// MEP mode, the lock of a part (TASK-mlk1, p. 3; blocks/mep/mepm-core.js mepmLockSet / mepmLockGuard / mepmLenKeep, mepm-ed.js mepmPartLock, mepmOp;
// assembly/asm-ops.js asmSetLen): «Закрепить» is one undo step and is kept in the data of the assembly (part.lock); a locked part is moved by no
// operation — the length of the pipe next to it, the move of the chain, the turn, the replacement, the deletion are refused with the reason and leave
// no undo step; a docked end and a locked part on the two ends of a pipe — the length is refused; the turn of a neighbour keeps the locked side.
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
    MEPM.on = false;
    const A = () => mepmAsm();
    const pos = id => JSON.stringify([asmPart(A(), id).p, asmPart(A(), id).r]);
    // --- lock the tee: one undo step, the flag in the data
    const n0 = documentState.undoS.length;
    mepmPartLock([tee.id], true);
    ok(asmPart(A(), tee.id).lock === true && documentState.undoS.length === n0 + 1, 'the lock is one undo step, part.lock');
    ok(mepmPartInfo(Y, A(), tee.id).lock, 'the panel knows the lock');
    // the menu of the right button: «Открепить» for the locked part, the turns, «держать конец» for a pipe
    ok(mepmCtxItems(null, null) === null, 'outside the mode the menu of the program is shown');
    MEPM.on = true;
    MEPM.ed.sel = [tee.id];
    const mi = mepmCtxItems(null, null);
    MEPM.ed.sel = [pipe];
    const mp = mepmCtxItems(null, null);
    MEPM.ed.sel = [];
    MEPM.on = false;
    ok(mi.some(o => o.a === 'unlock') && ['turn:45', 'turn:90', 'turn:180'].every(a => mi.some(o => o.a === a)), 'the menu of the tee: ' + JSON.stringify(mi.map(o => o.a || o.h)));
    ok(mp.some(o => o.a === 'lock') && mp.some(o => o.a === 'hold:a'), 'the menu of the pipe: lock and the end to keep');
    const t0 = pos(tee.id);
    const refused = (what, fn) => {
      const u = documentState.undoS.length;
      const r = fn();
      ok(pos(tee.id) === t0, what + ': the locked tee stayed');
      ok(documentState.undoS.length === u, what + ': no undo step');
      return r;
    };
    // the pipe between the outlet (docked) and the locked tee: both ends are fixed
    const r1 = refused('the length of the pipe', () => mepmPartLen(pipe, 600));
    ok(!r1.ok && /Оба конца трубы неподвижны/.test(r1.msgs.join(' ')), 'the reason: ' + JSON.stringify(r1.msgs));
    // the move of the chain with the tee
    const r2 = refused('the move', () => mepmOp(a => asmMove(kit, a, [tee.id, br.ids[0]], [0, 100, 0])));
    ok(/закреплена/.test(String(r2[0])), 'the reason of the move: ' + JSON.stringify(r2));
    const r3 = refused('the turn', () => mepmOp(a => mepmTurn(Y, a, tee.id, 90)));
    ok(/закреплена/.test(String(r3[0])), 'the reason of the turn: ' + JSON.stringify(r3));
    refused('the deletion', () => mepmOp(a => mepmDelete(Y, a, [tee.id])));
    ok(asmPart(A(), tee.id), 'the locked tee is not deleted');
    const fam = Y.family ? Y.family(asmPart(A(), tee.id)) : [];
    const other = fam.find(f => f.prm && f.prm.rec !== teeRec.id);
    if (other) refused('the replacement', () => mepmPartSwap(tee.id, other));
    // the core refuses too: a locked part in the moving tail
    const c2 = mepmClone(A());
    const rc = asmSetLen(Y, c2, pipe, 600, { anchor: e.ext[0].port });
    ok(!rc.ok && /закреплённая деталь/.test(rc.msgs[0]), 'asmSetLen: ' + JSON.stringify(rc.msgs));
    // the branch after the locked tee: its length changes, its free end moves, the tee stays
    const rb = mepmPartLen(br.ids[0], 300);
    ok(rb.ok && pos(tee.id) === t0, 'the branch keeps its end at the locked tee: ' + JSON.stringify(rb));
    // the turn of the branch keeps the side of the locked tee
    const nB = documentState.undoS.length;
    mepmPartTurn(br.ids[0], 90);
    ok(pos(tee.id) === t0 && documentState.undoS.length === nB + 1, 'the branch turns about its end at the tee');
    // a locked piece: its own length is refused
    mepmPartLock([rn.ids[0]], true);
    const rr = mepmPartLen(rn.ids[0], 300);
    ok(!rr.ok && /закреплена/.test(rr.msgs.join(' ')), 'a locked piece keeps its length');
    // --- unlock: the operations work again
    mepmPartLock([tee.id, rn.ids[0]], false);
    ok(!asmPart(A(), tee.id).lock && !asmPart(A(), rn.ids[0]).lock, 'unlocked');
    const r4 = mepmPartLen(pipe, 600);
    ok(r4.ok && pos(tee.id) !== t0 && asmDocks(A())[0].gap < 1, 'after «Открепить» the tee goes with the pipe, the outlet stays');
    // the undo brings the lock back with the old place of the tee
    undo();
    undo();
    ok(asmPart(A(), tee.id).lock === true && pos(tee.id) === t0, 'the undo returns the lock');
    // the lock is kept in the file: the part keeps it through the copy of the document
    const saved = JSON.parse(JSON.stringify(A()));
    ok(saved.parts.find(p => p.id === tee.id).lock === true, 'the lock is in the data of the assembly');
    // a project without the lock opens as before: no part is locked
    ok(mepmLocked({ parts: [{ id: 'x' }] }).size === 0, 'old projects: nothing locked');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
