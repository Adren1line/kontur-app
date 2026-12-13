// Links of the ventilation risers of two floors (blocks/building/slabs/level-links.js + blocks/hvac/vent-links.js): in line (a vertical piece through the
// slab, a hole), off the axis (round: two 90° elbows under the ceiling; rectangular: two 45° elbows; length, hole), different sections (a reducer),
// a floor duct tapped into the transition, the network through two floors (flow, pressure), the specification, the clashes, an old project without links.
// @timeout 300
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    sceneState.raw = true;
    S.ents.length = 0;
    S.vent = defaultVent();
    S.ceil = 2700;
    S.x.lv = null;
    S.x.rl = [];
    documentState.docVer++;
    const lay = 'Вентиляция';
    ensureLayer(lay);
    const D0 = { mat: 'Оцинкованная сталь', ins: 0, flow: 0, sys: 'П1', layer: lay, from: null, to: null };
    const vert = (x, y, z0, z1, sec) => ({
      type: 'duct',
      ...D0,
      shape: 'round',
      d: 200,
      w: 200,
      hh: 200,
      ...sec,
      z: z0,
      pts: [Object.assign(P(x, y), { z: z0 }), Object.assign(P(x + 1, y), { z: z1 })]
    });
    // ---- the project: two floors; floor 1 with the risers, floor 2 above
    const lo = LV().cur;
    ok(S.ents.length === 0 && LV().list.length === 1, 'one floor');
    // old project: nothing linked, nothing built
    ok(rlinkList().length === 0, 'no links in a new project');
    const rA = addEnt(vert(2000, 2000, 300, 2500)); // in line with the riser above
    const rB = addEnt(vert(4000, 2000, 300, 2200, {})); // round, off the axis // the top 2200: the segmented elbows R = 1.5·D (НЕВАТОМ, owner rule) need more room under the slab
    const rC = addEnt(vert(6000, 2000, 300, 1500, { shape: 'rect', w: 400, hh: 200, d: 283 })); // rectangular, off the axis
    const rD = addEnt(vert(8000, 2000, 300, 2200, { d: 200 })); // round 200, the one above is 160
    const rE = addEnt(vert(1000, 5000, 300, 2000)); // over the floor of the upper floor
    const rF = addEnt(vert(10000, 2000, 300, 2200));
    const nLow = S.ents.length;
    const up = addLevel({});
    ok(LV().cur === up.id && up.z === 3000, 'second floor ' + up.z);
    ok(rlinkList().length === 0, 'creating a floor links nothing');
    // a riser above the first one in line: joined at once (the message goes to the log)
    const uA = addEnt(vert(2010, 2010, 300, 2500));
    ok(rlinkList().length === 1, 'auto link of the risers in line ' + rlinkList().length);
    const L1 = rlinkList()[0];
    ok(L1.a.id === rA.id && L1.b.id === uA.id && L1.a.lv === lo && L1.b.lv === up.id && L1.off <= 30, 'link record');
    // the vertical piece through the slab lies on the lower floor, from the top of the lower riser to the bottom of the upper one (+3000)
    const mA = lvFind(lo, L1.made.find(m => m.lv === lo).id);
    ok(mA && mA.rlk === L1.id && mA.type === 'duct', 'piece through the slab');
    const zs = mA.pts.map(p => p.z);
    ok(zs[0] === 2500 && zs[1] === 3300, 'from the riser top to the riser above: ' + zs);
    const holeA = L1.made.map(m => lvFind(m.lv, m.id)).find(e => e.type === 'shole');
    ok(holeA && holeA.shape === 'round' && holeA.d >= 240, 'hole in the slab of the upper floor ' + (holeA && holeA.d));
    ok(lvEntsOf(up.id).includes(holeA), 'the hole is on the upper floor');
    // a second link of the same end is refused
    ok(rlinkAdd({ sys: 'vent', a: L1.a, b: L1.b }).err, 'busy end');
    ok(rlinkAdd({ sys: 'vent', a: { lv: up.id, id: uA.id, end: 'top' }, b: L1.b }).err, 'same floor refused');
    // ---- off the axis, round: two 90° elbows under the ceiling of the lower floor
    const uB = addEnt(vert(4500, 2600, 300, 2500));
    ok(rlinkList().length === 1, 'not in line — not linked automatically');
    const rb = ventLinkMake(
      { lv: lo, id: rB.id, end: 'top' },
      { lv: up.id, id: uB.id, end: 'bottom' },
      { mode: 'under' }
    );
    ok(rb.ok, 'off-axis link: ' + rb.err);
    const lb = rb.link;
    ok(
      Math.abs(lb.off - 780) <= 2 && lb.done === 'ortho' && lb.angs.join() === '90,90' && lb.at === 'lower',
      'form ' + JSON.stringify([lb.off, lb.done, lb.angs, lb.at])
    );
    const tB = lb.made.map(m => lvFind(m.lv, m.id)).find(e => e.type === 'duct');
    ok(
      tB.pts.length === 4 && tB.pts[0].z === 2200 && tB.pts[3].z === 3300,
      'transition from the riser top to the riser above ' + JSON.stringify(tB.pts.map(p => p.z))
    );
    // slab underside on the lower floor; the run under it: 50 clear + half of Ø200
    const H1 = rlinkLevels(
      LV().list.find(l => l.id === lo),
      up
    );
    ok(
      Math.abs(H1.slabBot - 2720) < 100 &&
        Math.abs(tB.pts[1].z - (H1.slabBot - 150)) < 1 &&
        Math.abs(tB.pts[2].z - (H1.slabBot - 150)) < 1,
      'the horizontal run just under the slab ' + tB.pts[1].z
    );
    ok(
      ductTurns(tB).length === 2 && ductTurns(tB).every(t => Math.abs(t.deg - 90) < 2 && t.vertical),
      'two vertical elbows of 90° ' + JSON.stringify(ductTurns(tB))
    );
    ok(ductBadTurns(tB).length === 0, 'the elbows are from the catalogue');
    ok(
      Math.abs(tB.pts[1].x - 4000) < 2 && Math.abs(tB.pts[2].x - 4500) < 2 && Math.abs(tB.pts[2].y - 2600) < 2,
      'axes: at the lower riser and at the upper one'
    );
    const holeB = lb.made.map(m => lvFind(m.lv, m.id)).find(e => e.type === 'shole');
    ok(
      holeB && Math.hypot(holeB.p.x - 4500, holeB.p.y - 2600) < 2 && lvEntsOf(up.id).includes(holeB),
      'hole at the upper riser'
    );
    ok(ductLen3(tB) > 781 + 400, 'length counts the vertical runs ' + ductLen3(tB));
    ok(withLevel(lo, () => build3(tB)).raw.length, '3D of the transition');
    // ---- off the axis, rectangular 400×200: two 45° elbows (a slanted run)
    const uC = addEnt(vert(6000, 2700, 300, 2500, { shape: 'rect', w: 400, hh: 200, d: 283 }));
    const rc = ventLinkMake(
      { lv: lo, id: rC.id, end: 'top' },
      { lv: up.id, id: uC.id, end: 'bottom' },
      { mode: 'under', form: 'diag' }
    );
    ok(rc.ok, 'rectangular diag link: ' + rc.err);
    const tC = rc.link.made.map(m => lvFind(m.lv, m.id)).find(e => e.type === 'duct');
    ok(rc.link.done === 'diag' && rc.link.angs.join() === '45,45', 'two elbows of 45° ' + rc.link.angs);
    ok(
      ductTurns(tC).length === 2 && ductTurns(tC).every(t => Math.abs(t.deg - 45) < 2),
      'turns ' + JSON.stringify(ductTurns(tC).map(t => t.deg))
    );
    ok(ductBadTurns(tC).length === 0, '45° elbows are in the catalogue');
    ok(
      Math.abs(tC.pts[2].z - tC.pts[1].z - 700) < 3,
      'slant at 45° rises as it goes (700 over 700): ' + (tC.pts[2].z - tC.pts[1].z)
    );
    const holeC = rc.link.made.map(m => lvFind(m.lv, m.id)).find(e => e.type === 'shole');
    ok(holeC && holeC.shape === 'rect' && holeC.w >= 440, 'rectangular hole ' + (holeC && holeC.w));
    ok(withLevel(lo, () => build3(tC)).raw.length, '3D of the rectangular transition');
    // too short an offset for two elbows
    const uBad = addEnt(vert(10100, 2000, 300, 2500));
    const rbad = ventLinkMake({ lv: lo, id: rF.id, end: 'top' }, { lv: up.id, id: uBad.id, end: 'bottom' });
    ok(!rbad.ok && /мало|меньше/.test(rbad.err), 'short offset refused: ' + rbad.err);
    ok(rlinkList().length === 3, 'nothing is left of the refused link');
    lvErase(up.id, [uBad.id]);
    // ---- different sections: Ø200 below, Ø160 above → a reducer on the horizontal run
    const uD = addEnt(vert(8600, 2600, 300, 2500, { d: 160, w: 160, hh: 160 }));
    const rd = ventLinkMake({ lv: lo, id: rD.id, end: 'top' }, { lv: up.id, id: uD.id, end: 'bottom' });
    ok(rd.ok, 'sections differ: ' + rd.err);
    const partsD = rd.link.made.map(m => lvFind(m.lv, m.id));
    const red = partsD.find(e => e.type === 'hvu');
    ok(red && red.kind === 'red' && red.d === 200 && red.d2 === 160, 'reducer 200/160 ' + JSON.stringify(red));
    ok(partsD.filter(e => e.type === 'duct').length === 2, 'two ducts around the reducer');
    ok(rd.link.tr === 'Ø200/Ø160', 'name ' + rd.link.tr);
    ok(
      partsD
        .filter(e => e.type === 'duct')
        .map(e => e.d)
        .join() === '200,160',
      'sections of the ducts'
    );
    ok(withLevel(lo, () => XT.hvu.build3(red)).raw.length, '3D of the reducer');
    const uE = addEnt(vert(1600, 5600, 500, 2500));
    const re = ventLinkMake(
      { lv: lo, id: rE.id, end: 'top' },
      { lv: up.id, id: uE.id, end: 'bottom' },
      { mode: 'over' }
    );
    ok(re.ok, 'over the floor: ' + re.err);
    ok(re.link.at === 'upper', 'drawn on the upper floor');
    const tE = re.link.made.map(m => lvFind(m.lv, m.id)).find(e => e.type === 'duct');
    ok(lvEntsOf(up.id).includes(tE), 'the transition is on the upper floor');
    ok(
      Math.abs(tE.pts[1].z - (H1.floorUp - 3000 + 150)) < 1 && Math.abs(tE.pts[0].z + 1000) < 1,
      'run 150 over the floor of the upper floor ' + JSON.stringify(tE.pts.map(p => p.z))
    );
    const hE = re.link.made.map(m => lvFind(m.lv, m.id)).find(e => e.type === 'shole');
    ok(hE && Math.hypot(hE.p.x - 1000, hE.p.y - 5000) < 2, 'the hole at the axis of the lower riser');
    // the mode that cannot be: over the floor of a riser that begins under the floor
    // ---- removing a link takes away everything it built
    const before = lvEntsOf(up.id).length;
    ok(ventLinkRemove(re.link.id) && lvEntsOf(up.id).length === before - 2, 'removed with its duct and hole');
    // ================= a new project: the network through two floors, a floor duct tapped into the transition =================
    S.ents.length = 0;
    S.x.lv = null;
    S.x.rl = [];
    documentState.docVer++;
    const lo2 = LV().cur;
    const mk = (e, lvl) => {
      e.layer = lay;
      return lvPush(lvl, e);
    };
    const D1 = {
      mat: 'Оцинкованная сталь',
      ins: 0,
      flow: 0,
      sys: 'П1',
      from: null,
      to: null,
      shape: 'round',
      d: 200,
      w: 200,
      hh: 200
    };
    const unit = mk(
      { type: 'dev', kind: 'vunit', p: P(1000, 2000), z: 2700, sys: 'П1', flow: 300, size: '700x450' },
      lo2
    );
    const g1 = mk(
      { type: 'dev', kind: 'vgrille', p: P(3000, 2300), z: 2570, sys: 'П1', flow: 80, size: '300x150' },
      lo2
    );
    mk({ type: 'duct', ...D1, z: 300, pts: [P(1000, 2000), P(4000, 2000)] }, lo2);
    const A2 = mk(
      {
        type: 'duct',
        ...D1,
        z: 300,
        pts: [Object.assign(P(4000, 2000), { z: 300 }), Object.assign(P(4001, 2000), { z: 2200 })]
      },
      lo2
    );
    const up2 = addLevel({});
    const g2 = mk(
      { type: 'dev', kind: 'vgrille', p: P(6000, 2600), z: 2500, sys: 'П1', flow: 150, size: '300x150' },
      up2.id
    );
    const B2 = mk(
      {
        type: 'duct',
        ...D1,
        z: 300,
        pts: [Object.assign(P(4500, 2600), { z: 300 }), Object.assign(P(4501, 2600), { z: 2500 })]
      },
      up2.id
    );
    mk({ type: 'duct', ...D1, z: 2500, pts: [P(4501, 2600), P(6000, 2600)], to: g2.id }, up2.id);
    const rl = ventLinkMake({ lv: lo2, id: A2.id, end: 'top' }, { lv: up2.id, id: B2.id, end: 'bottom' });
    ok(rl.ok, 'link for the net: ' + rl.err);
    const tr = rl.link.made.map(m => lvFind(m.lv, m.id)).find(e => e.type === 'duct');
    // the tap: a floor duct ends on the horizontal run of the transition at its height
    const zh = tr.pts[1].z;
    const mid = P((tr.pts[1].x + tr.pts[2].x) / 2, (tr.pts[1].y + tr.pts[2].y) / 2);
    mk({ type: 'duct', ...D1, d: 100, w: 100, hh: 100, tap: true, z: zh, pts: [P(3000, 2300), mid], to: g1.id }, lo2);
    // the upper floor on its own: the net starts at the riser that comes from below
    const nu = avNet('П1');
    ok(
      nu.ok && nu.fromLink === rl.link.id && /стояк с этажа/.test(nu.srcName),
      'upper floor starts at the riser: ' + nu.msg + nu.srcName
    );
    ok(nu.terms.length === 1 && Math.abs(nu.Qt - 150) < 1, 'upper floor flow ' + nu.Qt);
    switchLevel(lo2, true);
    documentState.docVer++;
    const nl = avNet('П1');
    ok(nl.ok, 'lower net: ' + nl.msg);
    const vt = nl.terms.find(r => r.t.virtual);
    ok(vt && vt.t.flow === 150 && nl.terms.length === 2, 'the upper floor is one more terminal ' + nl.terms.length);
    ok(Math.abs(nl.Qt - 230) < 1, 'the flow of the system through both floors ' + nl.Qt);
    const trPc = nl.order.filter(c => c.d === tr);
    ok(
      trPc.length >= 1 && trPc.some(c => Math.abs(c.flow - 150) < 1),
      'the transition carries the flow of the upper floor: ' + JSON.stringify(trPc.map(c => c.flow))
    );
    const aPc = nl.order.find(c => c.d === A2);
    ok(
      aPc && Math.abs(aPc.flow - 230) < 1 && aPc.L > 1.9,
      'the riser is a piece of the net with its height ' + (aPc && aPc.L)
    );
    ok(
      vt.P > vt.t.dp0 * 0.99 && vt.t.dp0 > 0,
      'the loss of the upper floor is in the pressure ' + vt.P + '/' + vt.t.dp0
    );
    ok(
      nl.pieces.some(pc => pc.d === tr),
      'the tap cut the transition into two pieces: ' + nl.pieces.filter(pc => pc.d === tr).length
    );
    ok(nl.pieces.filter(pc => pc.d === tr).length === 2, 'two pieces');
    ok(nl.crit >= vt.P, 'critical branch');
    // the net without the link: the upper floor drops out
    const lk = ventLinkRemove(rl.link.id);
    documentState.docVer++;
    ok(lk && avNet('П1').terms.length === 1, 'removed link: the upper floor leaves the net');
    const rl2 = ventLinkMake({ lv: lo2, id: A2.id, end: 'top' }, { lv: up2.id, id: B2.id, end: 'bottom' });
    ok(rl2.ok, 'rebuilt');
    documentState.docVer++;
    // specification: the transition is counted once, with its elbows
    const names = [];
    for (const e of S.ents)
      if (e.rlk === rl2.link.id && XT[e.type].spec) XT[e.type].spec(e, (s_, k, init, f) => names.push(init.name));
    ok(
      names.some(n => /Отвод/.test(n)) && names.some(n => /Воздуховод/.test(n)),
      'the transition has its elbows and straight parts in the specification: ' + names.join(' | ')
    );
    const els = names.filter(n => /Отвод/.test(n));
    ok(els.length >= 1, 'elbow rows');
    const tr2 = rl2.link.made.map(m => lvFind(m.lv, m.id)).find(e => e.type === 'duct');
    const qty = hvacQty();
    ok(
      qty.filter(r => r.ids.includes(tr2.id)).length > 0 && qty.every(r => r.ids.filter(i => i === tr2.id).length <= 2),
      'quantities count the transition'
    );
    // clashes: the transition is under the slab, not in it
    const clashes = hvacClashes({ fresh: true }).filter(c => c.kind === 'slab');
    ok(clashes.length === 0, 'no slab clash ' + JSON.stringify(clashes.map(c => c.msg)));
    // checks: no broken links
    ok(rlinkProblems().length === 0, 'links are whole');
    // a riser that was moved: the link says so
    const a0 = A2.pts[1].x;
    A2.pts.forEach(p => (p.x += 40));
    ok(
      rlinkProblems().some(p => /сдвинут/.test(p.msg)),
      'a moved riser is reported'
    );
    A2.pts.forEach(p => (p.x -= 40));
    ok(rlinkProblems().length === 0, 'back in place');
    // the end of the riser goes: the link is reported
    const upArr = lvEntsOf(up2.id);
    const bi = upArr.indexOf(upArr.find(e => e.id === B2.id));
    const saved = upArr.splice(bi, 1)[0];
    ok(
      rlinkProblems().some(p => /удалён/.test(p.msg)),
      'a riser deleted — a problem'
    );
    upArr.splice(bi, 0, saved);
    // the project goes through a file and comes back with the links
    const js = JSON.stringify({ ents: S.ents, x: S.x });
    ok(JSON.parse(js).x.rl.length === 1 && JSON.parse(js).x.rl[0].made.length >= 2, 'links are in the project');
    // ================= shafts =================
    S.ents.length = 0;
    S.x.lv = null;
    S.x.rl = [];
    documentState.docVer++;
    const lo3 = LV().cur;
    const sh = (x, y) => ({ type: 'vshaft', ...vsDefaults('galv'), p: P(x, y), rot: 0, host: null, layer: lay });
    const sA = addEnt(sh(2000, 8000)),
      sB = addEnt(sh(6000, 8000));
    const topA = sB.top || 0;
    const up3 = addLevel({});
    const sA2 = addEnt(sh(2000, 8000));
    ok(rlinkList().length === 2, 'both channels of the shaft in line are linked (' + rlinkList().length + ')');
    ok(
      rlinkList().every(l => l.off <= 30 && l.made.length === 0 && l.a.id === sA.id),
      'shafts in line pass the slab themselves — nothing is built'
    );
    const sB2 = addEnt(sh(6900, 8300));
    ok(rlinkList().length === 2, 'off the axis — not linked');
    const rs = ventLinkMake(
      { lv: lo3, id: sB.id, ch: 0, end: 'top' },
      { lv: up3.id, id: sB2.id, ch: 0, end: 'bottom' }
    );
    ok(rs.ok, 'shaft off the axis: ' + rs.err);
    ok(
      sB.top > 0 && sB.top < LV().list.find(l => l.id === lo3).h - 400,
      'the shaft below stops under the transition: top ' + sB.top
    );
    const tS = rs.link.made.map(m => lvFind(m.lv, m.id)).find(e => e.type === 'duct');
    ok(
      tS && tS.shape === 'rect' && tS.w === 250 && tS.hh === 300 && Math.abs(tS.pts[0].z - sB.top) < 1,
      'rectangular transition of the channel section from the shaft top'
    );
    ok(ductBadTurns(tS).length === 0, 'elbows from the catalogue');
    ok(ventLinkRemove(rs.link.id) && (sB.top || 0) === topA, 'the top of the shaft is back');
    // the panel of the shaft shows the links and has the buttons
    const pnl = XT.vshaft.panel(sA);
    ok(/Связь с этажами/.test(pnl) && /vlup/.test(pnl), 'panel');
    switchLevel(lo3, true);
    XT.vshaft.action(sB, 'vlup');
    ok(rlinkList().length === 3, 'button links the nearest riser ' + rlinkList().length);
    ok(rlinkProblems().length === 0, 'whole');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
