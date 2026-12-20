// An assembly through the slab (assembly/asm-type.js: XT.asm.slabHole, wallPass; blocks/mep/mepm-levels.js: the links of the levels; plumbing/
// asm-sewer-mep.js: pkmWallPasses): a riser drawn by a vertical line through the slab is cut into the pipes of the series; the slab of the level above
// takes a hole round it (no hole under a short vertical piece inside the room); the assembly of the upper level that goes on from its end is linked
// with it — a record of S.x.rl (system «asm») and a docking record in each assembly, neither end is an open port; the link is one undo step with the
// operation, goes when its part is deleted, and is reported when the lower riser is moved away. A horizontal pipe through a wall makes a hole in it.
// @timeout 300
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    sceneState.raw = true;
    S.ents.length = 0;
    S.ceil = 2700;
    S.x.lv = null;
    S.x.rl = [];
    if (S.x.asmVar) delete S.x.asmVar;
    documentState.docVer++;
    const Y = asmSys('polokal'),
      kit = Y.kit;
    const big = () => [P(-6000, -6000), P(12000, -6000), P(12000, 9000), P(-6000, 9000)];
    const ext = h => [
      Math.max(...h.map(p => p.x)) - Math.min(...h.map(p => p.x)),
      Math.max(...h.map(p => p.y)) - Math.min(...h.map(p => p.y))
    ];
    const mid = h => [h.reduce((s, p) => s + p.x, 0) / h.length, h.reduce((s, p) => s + p.y, 0) / h.length];
    const lo = LV().cur;
    const slab1 = addEnt({ type: 'slab', pts: big(), th: 200, z: lvCur().top, layer: ensureLayer('Перекрытия') });
    const wt = S.wtypes[0].id;
    const wall = addEnt({
      type: 'wall',
      a: P(3000, -2000),
      b: P(3000, 4000),
      th: 200,
      h: 2700,
      z: 0,
      wt,
      layer: 'Стены'
    });
    const up = addLevel({});
    const slab2 = addEnt({ type: 'slab', pts: big(), th: 200, z: lvCur().top, layer: ensureLayer('Перекрытия') });
    switchLevel(lo, true);
    documentState.docVer++;
    const H = up.z - LV().list.find(l => l.id === lo).z; // floor to floor
    ok(H > 2500, 'two levels: ' + H);
    // --- 1. the lower level: a horizontal pipe through the wall, an elbow up, a riser drawn by a line through the slab
    const e1 = asmAdd('polokal', { name: 'К1 этаж 1', p: P(1000, 1000), z: 0 });
    MEPM.sysId = 'polokal';
    MEPM.asm = e1.id;
    let top = null;
    asmDo(e1, a => {
      // from x = 3500 (behind the wall) back to x = 0 at 300 over the floor: the sockets look against the flow
      const ln = asmLine(Y, a, [2500, 0, 300], [0, 0, 300], 110);
      ok(ln.ok, 'the horizontal line: ' + ln.msgs);
      // a short vertical piece inside the room, apart (a drop from a fixture): no hole under it
      const dr = asmLine(Y, a, [1500, 800, 900], [1500, 800, 350], 50);
      ok(dr.ok, 'the drop: ' + dr.msgs);
      // the riser: a vertical line from 300 over the floor through the slab to 400 over the floor of the upper level
      const rs = asmLine(Y, a, [-500, 0, 300], [-500, 0, H + 400], 110);
      ok(rs.ok && rs.ids.length >= 2, 'the riser is cut into the pipes of the series: ' + rs.ids.length);
      top = rs;
    });
    documentState.docVer++;
    const vert = e1.parts.filter(pt => pt.k === 'run' && Math.abs(pt.r[2][2]) > 0.999 && pt.prm.d === 110);
    ok(
      vert.every(pt => pt.prm.len <= 3000 + 1) && vert.some(pt => pt.prm.stock === 3000 || pt.prm.len > 1900),
      'whole stock pipes and one cut one: ' + vert.map(pt => Math.round(pt.prm.len))
    );
    // --- 2. the holes: the slab above takes one hole round the riser, Ø110 + 2 × 20; the own slab none; the drop makes none
    const hole = XT.asm.slabHole(e1, lvCur());
    ok(
      hole && hole.polys.length === 1,
      'the type gives one contour (the riser), not the drop: ' + (hole && hole.polys.length)
    );
    ok(hole.z0 < 310 && hole.z1 > H + 300, 'with the height range of the riser: ' + [hole.z0, hole.z1].map(Math.round));
    ok(slabHoles(slab1).length === 0, 'the riser starts over the floor: no hole in the slab of its own level');
    const h2 = withLevel(up.id, () => slabHoles(slab2));
    ok(h2.length === 1, 'one hole in the slab of the upper level: ' + h2.length);
    const [hw, hd] = ext(h2[0]);
    ok(Math.abs(hw - 150) <= 2 && Math.abs(hd - 150) <= 2, 'Ø110 + 2 × 20 = Ø150: ' + hw + '×' + hd);
    ok(
      Math.abs(mid(h2[0])[0] - 500) < 2 && Math.abs(mid(h2[0])[1] - 1000) < 2,
      'on the axis of the riser: ' + mid(h2[0])
    );
    // --- 3. the wall: the horizontal pipe passes it — one round hole of the pipe + 10 mm
    const ps = wallPasses(wall);
    ok(ps.length === 1, 'one pass in the wall: ' + ps.length);
    const raw = XT.asm.wallPass(e1);
    ok(
      raw.length === 1 && raw[0].wall === wall && Math.abs(raw[0].r - 60) < 1e-6,
      'Ø110 + 10 mm: r = ' + (raw[0] && raw[0].r)
    );
    ok(
      Math.abs(raw[0].p[0] - 3000) < 1 && Math.abs(raw[0].p[1] - 1000) < 1 && Math.abs(raw[0].p[2] - 300) < 1,
      'at the axis of the pipe'
    );
    ok(Math.abs(Math.abs(raw[0].d[0]) - 1) < 1e-6, 'along the pipe');
    // --- 4. the upper level: an assembly that goes on from the end of the riser; the two are linked through the slab
    const freeUp = asmPortsW(e1)
      .filter(q => q.free && q.d[2] > 0.999)
      .sort((a, b) => b.tip[2] - a.tip[2])[0];
    ok(
      freeUp && Math.abs(freeUp.tip[2] - (H + 400)) < 100,
      'the riser ends free over the floor of the upper level: ' + (freeUp && freeUp.tip[2])
    );
    switchLevel(up.id, true);
    documentState.docVer++;
    const e2 = asmAdd('polokal', { name: 'К1 этаж 2', p: P(500, 1000), z: 0 });
    MEPM.asm = e2.id;
    // the lower end of the upper riser stands on the upper end of the lower one (the same point of the building)
    const zTop = freeUp.p[2] - H; // the seat of the upper port of the lower riser, in the upper level
    const kind = freeUp.port.conn; // what the lower riser ends with
    const depth = documentState.undoS.length;
    let made = [];
    asmDo(e2, a => {
      // a pipe from the joint upward: its lower end is a plain end when the lower riser ends with a socket (the sockets look up, against the flow:
      // a line drawn upward is laid so by itself)
      const r = asmLine(Y, a, [0, 0, zTop], [0, 0, zTop + 1200], 110, kind === 'sock' ? {} : { rev: true });
      ok(r.ok, 'the upper riser: ' + r.msgs);
      made = mepmLevelLinks(a);
    });
    documentState.docVer++;
    ok(made.length === 1 && made[0].peer === e1, 'the two risers are linked: ' + made.length);
    ok(documentState.undoS.length === depth + 1, 'in the undo step of the operation');
    const L = S.x.rl.filter(l => l.sys === 'asm');
    ok(
      L.length === 1 && L[0].a.lv === lo && L[0].a.id === e1.id && L[0].b.lv === up.id && L[0].b.id === e2.id,
      'the record of S.x.rl: ' + JSON.stringify(L)
    );
    ok(L[0].a.end === 'top' && L[0].b.end === 'bottom', 'the lower riser by its top, the upper one by its bottom');
    ok(
      e2.ext.length === 1 &&
        e2.ext[0].to.lv === lo &&
        e2.ext[0].to.ent === e1.id &&
        e1.ext.some(x => x.to.lv === up.id && x.to.ent === e2.id),
      'a docking record in each assembly'
    );
    ok(!asmPortsW(e2).some(q => q.free && q.d[2] < -0.999), 'the lower end of the upper riser is not an open port');
    ok(!asmPortsW(e1).some(q => q.free && q.d[2] > 0.999 && q.tip[2] > 2000), 'nor is the upper end of the lower one');
    const dk = asmDocks(e2)[0];
    ok(dk.level && dk.port && dk.gap < 5, 'the docking through the slab holds: ' + dk.gap);
    ok(
      !asmChecks(e2).some(c => /разорван|открыт.*«a»/.test(c.msg) && /связь|стыковка/.test(c.msg)),
      'no remark about the link'
    );
    ok(
      rlinkEnd(L[0], 'a') && Math.abs(rlinkEnd(L[0], 'a').x - 500) < 1,
      'the provider gives the end of the lower assembly'
    );
    // a second call links nothing more
    ok(mepmLevelLinks(e2).length === 0 && S.x.rl.length === 1, 'linked once');
    // --- 5. undo takes the link back with the upper riser
    undo();
    ok(S.x.rl.filter(l => l.sys === 'asm').length === 0, 'undo: no link');
    const e1b = lvFind(lo, e1.id);
    ok(!(e1b.ext || []).some(x => x.to && x.to.lv != null), 'undo: the lower assembly has no docking through the slab');
    redo();
    ok(S.x.rl.filter(l => l.sys === 'asm').length === 1, 'redo: the link is back');
    // --- 6. the lower riser is moved away: the link is reported on both sides
    const e2r = S.ents.find(x => x.id === e2.id),
      e1r = lvFind(lo, e1.id);
    e1r.p = P(1400, 1000);
    documentState.docVer++;
    const d2 = asmDocks(e2r)[0];
    ok(d2.gap > 300, 'the lower riser moved away: ' + d2.gap);
    ok(
      asmChecks(e2r).some(c => /стыковка разорвана — порт ушёл на/.test(c.msg)),
      'the upper assembly reports the broken joint'
    );
    e1r.p = P(1000, 1000);
    documentState.docVer++;
    // --- 7. the part of the link is deleted: the link and the record of the other side go
    e2r.parts = e2r.parts.filter(pt => pt.id !== e2r.ext[0].part);
    e2r.links = [];
    documentState.docVer++;
    ok(mepmLevelSync() === 1 && S.x.rl.filter(l => l.sys === 'asm').length === 0, 'the link goes with its part');
    ok(!(lvFind(lo, e1.id).ext || []).some(x => x.to && x.to.lv != null), 'and the record of the lower assembly');
    ok(
      asmPortsW(lvFind(lo, e1.id)).some(q => q.free && q.d[2] > 0.999),
      'the upper end of the lower riser is free again'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
