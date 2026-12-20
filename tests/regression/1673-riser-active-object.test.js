// The riser as an active object (plumbing/asm-riser.js, view 'riser' of the element «asm»): its plan sign and caption, its name and panel, the move
// of the whole assembly (the ports of its tees go with it), the height of its head and of a tee typed in the panel lay the parts out again (the ids of
// the parts stay: the dockings by «part:port» survive), «+ Тройник» adds a tee part and a port; the open ports of a riser are no remarks.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    S.x.lv = null;
    S.x.rl = [];
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    const A = mepmRiserAt([1500, 190]);
    const r = asmSys('polokal').riser.add({
      a: LV().cur,
      b: LV().cur,
      p: A.p,
      wall: { p: A.p, rot: A.rot, y: A.y },
      rev: 1000
    });
    changed();
    const e = r.list[0].e;
    ok(rsIs(e) && S.ents.includes(e), 'the riser on the level');
    ok(XT.asm.name(e) === 'Стояк: Ст К1-1', 'the name: ' + XT.asm.name(e));
    ok(/Стояк ·/.test(XT.asm.group(e)), 'the group: ' + XT.asm.group(e));
    ok(rsCaption(e) === 'Ст К1-1, Ø110', 'the caption: ' + rsCaption(e));
    const pn = XT.asm.panel(e);
    ok(/Тройник 1/.test(pn) && /cfg\.top/.test(pn) && /data-xa="rsadd"/.test(pn), 'the panel of the riser');
    ok(!asmChecks(e).some(c => /открыт/.test(c.msg)), 'the open ports of a riser are no remarks');
    // the plan: the sign is drawn without errors
    XT.asm.draw(e, '#333', { sel: true }, false);
    // --- the move of the whole riser
    const q0 = portsOf(e)[0];
    const ids0 = e.parts
      .map(p => p.id)
      .sort()
      .join();
    pushUndo();
    const moved = mapEnt(e, p => P(p.x + 1000, p.y), 0);
    Object.assign(e, moved);
    changed();
    const q1 = portsOf(e)[0];
    ok(
      Math.abs(q1.p.x - q0.p.x - 1000) < 0.01 && Math.abs(q1.p.y - q0.p.y) < 0.01 && Math.abs(q1.z - q0.z) < 0.01,
      'the port goes with the riser'
    );
    // --- the height of the head typed in the panel
    const tee = e.parts.find(p => /^T\d+$/.test(p.id));
    const top0 = Math.max(...e.parts.filter(p => p.k === 'run').map(p => p.p[2] + p.r[2][2] * p.prm.len));
    pushUndo();
    writeFormField(e, 'cfg.top', 2400);
    changed();
    const top1 = Math.max(...e.parts.filter(p => p.k === 'run').map(p => p.p[2] + p.r[2][2] * p.prm.len));
    ok(top1 < top0 - 400, 'the head is lower: ' + top0 + ' → ' + top1);
    ok(
      e.parts.some(p => p.id === tee.id),
      'the tee keeps its id'
    );
    // --- the height of the tee
    const z0 = portsOf(e)[0].z;
    pushUndo();
    writeFormField(e, 'cfg.tees.0.z', 900);
    changed();
    const z1 = portsOf(e)[0].z;
    ok(Math.abs(z1 - 900) < 1 && Math.abs(z1 - z0) > 300, 'the tee at the new height: ' + z0 + ' → ' + z1);
    // --- «+ Тройник»
    const n0 = e.parts.filter(p => /^T\d+$/.test(p.id)).length;
    XT.asm.action(e, 'rsadd');
    ok(e.parts.filter(p => /^T\d+$/.test(p.id)).length === n0 + 1 && portsOf(e).length === 2, 'a tee more');
    undo();
    const e2 = S.ents.find(x => x.id === e.id);
    ok(e2.cfg.tees.length === 1, 'undo takes it back');
    ok(ids0.length > 0, 'ids');
    // --- the handles of the riser in the MEP mode: the tee up by 50 mm, the head down by 50 mm (one undo step each); the parts are not edited one by one
    MEPM.asm = e2.id;
    const tz = e2.cfg.tees[0].z,
      tid = 'T' + e2.cfg.tees[0].id;
    ok(mepmRiserGrip(e2, tid) && mepmRiserGrip(e2, tid).tee === 0, 'the tee is a handle');
    const u0 = documentState.undoS.length;
    ok(mepmRiserNudge(tid, 50) === 'tee' && S.ents.find(x => x.id === e.id).cfg.tees[0].z === tz + 50, 'the tee goes up');
    ok(documentState.undoS.length === u0 + 1, 'one undo step');
    const e3 = S.ents.find(x => x.id === e.id);
    const topPart = e3.parts.filter(p => p.k === 'run').sort((a, b) => b.p[2] + b.r[2][2] * b.prm.len - (a.p[2] + a.r[2][2] * a.prm.len))[0];
    const t0 = e3.cfg.top;
    ok(mepmRiserNudge(topPart.id, -50) === 'top' && e3.cfg.top === t0 - 50, 'the head goes down');
    MEPM.asm = null;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
