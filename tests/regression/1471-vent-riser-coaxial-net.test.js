// nd2: a riser linked in line with the riser of the floor above (blocks/hvac/vent-links.js builds a vertical piece through the slab).
// 1) the network of the lower floor keeps that piece in the net: its two ends are two nodes, the upper floor hangs on its top as one more
//    terminal, no piece is «не связан с сетью» (before: both ends of the piece got the key of the riser top — a loop, one loose piece);
// 2) the clash check does not report the piece as standing above the slab: it goes through the slab by the hole of the link.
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
    const D0 = {
      type: 'duct',
      mat: 'Оцинкованная сталь',
      ins: 0,
      flow: 0,
      sys: 'П1',
      layer: lay,
      from: null,
      to: null,
      shape: 'round',
      d: 200,
      w: 200,
      hh: 200
    };
    const at = (x, y, z) => Object.assign(P(x, y), { z });
    const lo = LV().cur;
    // floor 1: a main with a grille at its end, a tap from its middle and a riser up from the tap
    const g1 = addEnt({
      type: 'dev',
      kind: 'vgrille',
      p: P(5000, 2000),
      z: 2300,
      sys: 'П1',
      flow: 80,
      size: '300x150',
      layer: lay
    });
    const main = addEnt({ ...D0, z: 2300, pts: [P(1000, 2000), P(5000, 2000)], to: g1.id });
    const rA = addEnt({ ...D0, z: 2300, pts: [at(2500, 2000, 2300), at(2500, 2400, 2300), at(2500, 2401, 2500)] });
    const up = addLevel({});
    const g2 = addEnt({
      type: 'dev',
      kind: 'vgrille',
      p: P(5000, 2401),
      z: 2500,
      sys: 'П1',
      flow: 150,
      size: '300x150',
      layer: lay
    });
    const rB = addEnt({
      ...D0,
      z: 300,
      pts: [at(2500, 2401, 300), at(2500, 2400, 2500), at(5000, 2400, 2500)],
      to: g2.id
    });
    ok(rlinkList().length === 1, 'the risers in line are linked: ' + rlinkList().length);
    const L1 = rlinkList()[0];
    ok(L1.a.id === rA.id && L1.b.id === rB.id, 'link of the two risers');
    const piece = lvFind(lo, L1.made.find(m => m.lv === lo).id);
    ok(piece && piece.type === 'duct' && piece.rlk === L1.id, 'the piece through the slab');
    switchLevel(lo, true);
    documentState.docVer++;
    const net = avNet('П1');
    ok(net.ok, 'lower net: ' + net.msg);
    ok(!net.loose, 'no loose pieces: ' + net.loose);
    const pc = net.pieces.find(c => c.d === piece);
    ok(
      pc && pc.a !== pc.b && pc.up,
      'the piece has two nodes and is reached from the source: ' + (pc && pc.a + ' ' + pc.b)
    );
    const vt = net.terms.find(r => r.t.virtual);
    ok(vt && vt.t.flow === 150 && net.terms.length === 2, 'the upper floor is one more terminal: ' + net.terms.length);
    ok(Math.abs(net.Qt - 230) < 1, 'the flow of both floors: ' + net.Qt);
    ok(Math.abs(pc.flow - 150) < 1, 'the piece carries the flow of the upper floor: ' + pc.flow);
    ok(S.ents.includes(main), 'main is on the lower floor');
    // the clash check: the piece ends above the slab bottom, by design
    const iss = validate();
    const slab = iss.filter(i => /выше низа плиты/.test(i.msg));
    ok(!slab.length, 'the piece of the link is not a clash with the slab: ' + slab.map(i => i.msg).join(' | '));
    // an ordinary duct above the slab bottom is still reported
    const high = addEnt({ ...D0, z: avSlabU() + 50, pts: [P(1000, 4000), P(3000, 4000)] });
    documentState.docVer++;
    ok(
      validate().some(i => i.id === high.id && /выше низа плиты/.test(i.msg)),
      'a duct above the slab bottom is reported'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
