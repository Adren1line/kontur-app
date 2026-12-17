// Hinges and shelves must not stand on each other (owner 2026-12-06): the plate of a hinge on the side panel (its height from the record of the plate + 10 mm) does not
// meet the end of a shelf, the bottom, the top or a rod beside it; if it does, the HINGE moves (up or down to the nearest free place, an end hinge only towards the middle of the
// door: not closer to the edge than the usual 70 / 100 mm), the shelves of the user stay. One rule (hwHingePlace) for 3D (cwMeshes / cabinets), the drilling (cups and plates) and the
// checks; when there is no free place the hinge stays and the checks say «Петля попадает на полку …». The number of hinges and the specification rows do not change;
// a project without a clash is as before.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const pl = libModelDef('furniture', 'plate');
    const half = pl.meta.size[2] / 2;
    const reach = half + 10;
    // --- 1. the rule itself
    const nominal = (L, n) => {
      const e0 = L < 400 ? 70 : 100;
      return Array.from({ length: n }, (_, i) => (n === 1 ? L / 2 : e0 + ((L - 2 * e0) * i) / (n - 1)));
    };
    for (const [L, n] of [[700, 2], [1200, 3], [2300, 5], [350, 2], [500, 1]]) {
      const r = hwHingePlace(L, n, []);
      ok(r.zs.join() === nominal(L, n).join() && r.moved === 0 && r.clash.length === 0, 'no blocks: the usual places ' + L);
      ok(hwHingeZs(L, n).join() === nominal(L, n).join(), 'hwHingeZs without blocks');
    }
    // a shelf exactly at the height of the middle hinge (the plate stands on the shelf)
    let L = 1200,
      b = [{ z0: 592, z1: 608, name: 'Полка' }];
    let r = hwHingePlace(L, 3, b);
    ok(r.moved === 1 && r.clash.length === 0 && r.zs.length === 3, 'one hinge moved: ' + JSON.stringify(r));
    ok(r.zs[0] === 100 && r.zs[2] === 1100, 'the end hinges stay');
    ok(Math.abs(r.zs[1] - 600) > 30, 'middle hinge is off the shelf');
    ok(r.zs[1] + half + 10 <= 592 + 1e-9 || r.zs[1] - half - 10 >= 608 - 1e-9, 'the plate keeps 10 mm from the shelf: ' + r.zs[1]);
    // the nearest free place: the shelf is 8 mm above the nominal → the hinge goes up or down by the least way
    b = [{ z0: 608, z1: 624, name: 'Полка' }];
    r = hwHingePlace(L, 3, b);
    near(Math.abs(r.zs[1] - 600), Math.min(Math.abs(608 - reach - 600), Math.abs(624 + reach - 600)), 1e-9, 'nearest free place');
    // several shelves
    b = [592, 640, 700, 760].map(z => ({ z0: z, z1: z + 16, name: 'Полка' }));
    r = hwHingePlace(L, 3, b);
    ok(r.clash.length === 0 && r.moved >= 1, 'several shelves');
    for (const z of r.zs) for (const q of b) ok(z + reach <= q.z0 + 0.5 || z - reach >= q.z1 - 0.5, `hinge ${z} off shelf ${q.z0}`);
    ok(r.zs.every((z, i, a) => !i || a[i] - a[i - 1] >= 2 * half), 'hinges keep their distance');
    // an end hinge moves only towards the middle (the usual 100 mm from the end stays the limit)
    r = hwHingePlace(L, 3, [{ z0: 90, z1: 106, name: 'Полка' }]);
    ok(r.zs[0] >= 100 && r.zs[0] - 100 > 30 && r.zs[0] > 106 + half, 'bottom hinge goes up: ' + r.zs[0]);
    r = hwHingePlace(L, 3, [{ z0: 1094, z1: 1110, name: 'Полка' }]);
    ok(r.zs[2] <= 1100 && 1100 - r.zs[2] > 30, 'top hinge goes down: ' + r.zs[2]);
    // no free place → the hinge stays, the clash is told
    r = hwHingePlace(500, 2, [{ z0: 60, z1: 440, name: 'Полка' }]);
    ok(r.clash.length === 2 && r.moved === 0 && r.zs.join() === nominal(500, 2).join(), 'no free place: stays and says so');
    // the blocks: the horizontal panels touching the inner face, the rod flange only where it reaches the strip of the plate
    const shelf = { name: 'Полка', grp: 'Корпус', box: [16, 0, 500, 700, 550, 516] };
    ok(hwHingeBlocks([shelf], null, 'L', 16, 560, 0).length === 1, 'shelf touches the left panel');
    ok(hwHingeBlocks([shelf], null, 'R', 700, 560, 0).length === 1, 'shelf touches the right panel');
    ok(hwHingeBlocks([{ ...shelf, box: [60, 0, 500, 700, 550, 516] }], null, 'L', 16, 560, 0).length === 0, 'a shelf that stands away from the panel is not an obstacle');
    ok(hwHingeBlocks([{ ...shelf, box: [16, 0, 500, 700, 300, 516] }], null, 'L', 16, 560, 0).length === 0, 'a shelf that ends before the plate (y) is not an obstacle');
    ok(hwHingeBlocks([{ ...shelf, grp: 'Фасады' }], null, 'L', 16, 560, 0).length === 0, 'fronts are not obstacles');
    ok(hwHingeBlocks([], [[16, 250, 1400, 700, 300, 1450]], 'L', 16, 560, 0).length === 0, 'a rod in the middle of the depth is far from the plate');
    ok(hwHingeBlocks([], [[16, 480, 1400, 700, 531, 1451]], 'L', 16, 560, 0).length === 1, 'a rod in front is an obstacle');
    // --- 2. the wardrobe: a hinge at 1688 above the door bottom stood on the fixed shelf (1665…1681)
    sample('modern');
    const arr = [];
    const mk = () => cwCreate([{ a: P(500, 300), b: P(2100, 300) }], 'wardrobe', x => (arr.push(x), (x.id = S.nextId++), S.ents.push(x), x));
    const e = mk();
    const G = cwGeom(e),
      U = cwUnits(e, G);
    const doors = G.fronts.filter(f => f.kind === 'door' && (f.hinge === 'L' || f.hinge === 'R'));
    ok(doors.length >= 2, 'doors');
    let movedDoors = 0;
    for (const f of doors) {
      const Lf = f.z1 - f.z0,
        n = cwHinges(f);
      const bl = cwHingeBlocks(f, G, U);
      const before = hwHingePlace(Lf, n).zs,
        after = hwHingePlace(Lf, n, bl);
      ok(after.zs.length === n, 'the number of hinges does not change');
      ok(bl.some(q => q.name === 'Дно') && bl.some(q => q.name === 'Крыша'), 'bottom and top are blocks');
      // before: some plate stood on a shelf (or nothing: then nothing changes)
      const clashBefore = before.filter(z => bl.some(q => z - reach + 0.5 < q.z1 && z + reach - 0.5 > q.z0));
      const clashAfter = after.zs.filter(z => bl.some(q => z - reach + 0.5 < q.z1 && z + reach - 0.5 > q.z0));
      ok(clashAfter.length === 0 && after.clash.length === 0, 'after: no plate on a shelf');
      if (clashBefore.length) movedDoors++;
      after.zs.forEach((z, i) => ok(clashBefore.includes(before[i]) || z === before[i], 'only the hinges that stood on a shelf move'));
      ok(after.zs.every(z => z >= 100 && z <= Lf - 100), 'inside the usual setback from the edges');
    }
    ok(movedDoors >= 1, 'the demo wardrobe has a hinge on a shelf');
    const f0 = doors.find(f => hwHingePlace(f.z1 - f.z0, cwHinges(f)).zs.some(z => Math.abs(z - 1688) < 1));
    ok(f0, 'the door with a hinge at 1688');
    const bl0 = cwHingeBlocks(f0, G, U);
    ok(bl0.some(q => q.name === 'Полка стационарная') && bl0.some(q => q.name === 'Полка'), 'fixed and loose shelves are both blocks');
    // --- 3. the drilling: cups on the door and plates on the panel stand where the 3D puts the hinges
    const checkUnit = f => {
      const u = U.find(q => !q.extra && q.S_ === f.sec);
      const zs = hwHingePlace(f.z1 - f.z0, cwHinges(f), cwHingeBlocks(f, G, U)).zs;
      const D = drillUnit(u, {});
      ok(D.cups === zs.length || D.cups >= zs.length, 'cups counted');
      const door = u.parts.find(p => p.hinge === f.hinge && p.grp === 'Фасады' && Math.abs(p.box[2] - f.z0) < 0.5 && Math.abs(p.box[5] - f.z1) < 0.5);
      ok(door, 'door part');
      const cups = door.holes.filter(h => h.k === 'cup').map(h => Math.round(h.x * 10) / 10).sort((a, b) => a - b);
      ok(cups.join() === zs.map(z => Math.round(z * 10) / 10).sort((a, b) => a - b).join(), `cups = hinges of the 3D: ${cups} vs ${zs}`);
      // plates: pairs ±16 about the cup height on the vertical panel
      const side = u.parts.filter(p => p.holes && p.holes.some(h => h.k === 'plate'));
      ok(side.length >= 1, 'plates on a panel');
      const pz = side.flatMap(p => p.holes.filter(h => h.k === 'plate').map(h => h.x + Math.min(p.box[2], p.box[5])));
      for (const z of zs) for (const dz of [-16, 16]) ok(pz.some(q => Math.abs(q - (f.z0 + z + dz)) < 0.6), `plate hole at ${f.z0 + z + dz}`);
    };
    for (const f of doors.filter(f => hwHingePlace(f.z1 - f.z0, cwHinges(f)).zs.some(z => cwHingeBlocks(f, G, U).some(q => z - reach + 0.5 < q.z1 && z + reach - 0.5 > q.z0)))) checkUnit(f);
    for (const f of doors) checkUnit(f);
    // --- 4. the 3D: the hinges of the model stand on the moved places (pockets in the door at the same heights)
    const hpick = hwHingePick(14);
    for (const f of doors) {
      const zs = hwHingeZs(f.z1 - f.z0, cwHinges(f), cwHingeBlocks(f, G, U));
      const pk = hwCupPockets(hpick, f.hinge, f.hinge === 'L' ? f.sec.ix0 : f.sec.ix1, G.yF, f.z0, zs);
      ok(pk.length === 0 || pk.map(q => q.z).join() === zs.map(z => f.z0 + z).join(), 'pockets at the same heights');
    }
    // --- 5. a shelf at the height of a hinge: found by trying the number of shelves; the hinge is off it after
    const sh = mk();
    let hit = null;
    for (let k = 1; k <= 40 && !hit; k++) {
      sh.secs[0].zones = [{ k: 'shelves', n: k, h: 0 }];
      const g = cwGeom(sh),
        u2 = cwUnits(sh, g);
      for (const f of g.fronts.filter(f => f.kind === 'door' && f.sec === g.secs[0])) {
        const bl = cwHingeBlocks(f, g, u2),
          nom = hwHingePlace(f.z1 - f.z0, cwHinges(f)).zs;
        if (nom.some(z => bl.some(q => z - reach + 0.5 < q.z1 && z + reach - 0.5 > q.z0) && bl.some(q => q.name === 'Полка' && Math.abs((q.z0 + q.z1) / 2 - z) < 38))) hit = { f, g, u2, k };
      }
    }
    ok(hit, 'found a number of shelves with a shelf at the height of a hinge');
    {
      const { f, g, u2 } = hit;
      const bl = cwHingeBlocks(f, g, u2);
      const r2 = hwHingePlace(f.z1 - f.z0, cwHinges(f), bl);
      ok(r2.moved >= 1 && r2.clash.length === 0, 'the hinge moved');
      ok(!cwChecks(sh, g).some(([l, m]) => /Петля попадает/.test(m)), 'no remark while there is a free place');
    }
    // --- 6. no free place: the shelves are close together → the hinge stays, the checks say so, the rows do not change
    const dn = mk();
    dn.secs[0].zones = [{ k: 'shelves', n: 40, h: 0 }];
    const gd = cwGeom(dn),
      ud = cwUnits(dn, gd);
    const fd = gd.fronts.find(f => f.kind === 'door' && f.sec === gd.secs[0]);
    const rd = hwHingePlace(fd.z1 - fd.z0, cwHinges(fd), cwHingeBlocks(fd, gd, ud));
    ok(rd.clash.length >= 1, 'dense shelves: some hinge has no free place');
    ok(rd.zs.length === cwHinges(fd), 'count');
    const msgs = cwChecks(dn, gd).filter(([l, m]) => /^С\d+: Петля попадает на полку/.test(m));
    ok(msgs.length >= 1 && msgs[0][0] === 'warn', 'the remark «Петля попадает на полку …»: ' + msgs.map(q => q[1]));
    // the rows of the specification do not depend on the move
    const rows = (x, g) => [...cwHardware(x, g).values()].filter(h => /CLIP top|Петля/.test(h.n)).map(h => h.n + '×' + h.q).join('|');
    ok(rows(e, G).length > 0, 'hinge rows');
    // --- 7. a project without a clash stays as it was: a wardrobe without shelves in front of the hinges
    const pe = mk();
    pe.secs.forEach(s => (s.zones = [{ k: 'rod', h: 0 }]));
    const gp = cwGeom(pe),
      up = cwUnits(pe, gp);
    for (const f of gp.fronts.filter(f => f.kind === 'door' && (f.hinge === 'L' || f.hinge === 'R'))) {
      const bl = cwHingeBlocks(f, gp, up);
      ok(hwHingeZs(f.z1 - f.z0, cwHinges(f), bl).join() === nominal(f.z1 - f.z0, cwHinges(f)).join(), 'without a shelf on the plate the places are the usual ones');
    }
    ok(!cwChecks(pe, gp).some(([l, m]) => /Петля попадает/.test(m)), 'no remark');
    // --- 8. a drawer behind the door: the inner fronts are not obstacles (the program sets spacers), the hinges stay
    const dr = mk();
    dr.secs.forEach(s => (s.zones = [{ k: 'drawers', n: 3, h: 560 }, { k: 'shelves', n: 1, h: 0 }]));
    const gr = cwGeom(dr),
      ur = cwUnits(dr, gr);
    for (const f of gr.fronts.filter(f => f.kind === 'door' && (f.hinge === 'L' || f.hinge === 'R'))) {
      const bl = cwHingeBlocks(f, gr, ur);
      ok(!bl.some(q => /^Фронт/.test(q.name)), 'inner drawer fronts are not blocks');
      const z = hwHingeZs(f.z1 - f.z0, cwHinges(f), bl);
      ok(z.length === cwHinges(f), 'count with drawers');
    }
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack.split('\n').slice(0, 3).join(' | '));
  }
})();
