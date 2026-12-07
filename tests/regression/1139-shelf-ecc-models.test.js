// fe5: eccentric shelf supports (cfg.shelfFix: '' pins / 'housing' view A / 'cam' view B). The four models of the type `shelfsup` (tools/gen-shelf-ecc.js) have the
// sizes of the owner's drawings (±0,2 mm): view A — housing Ø20, depth 12,5, rim 22 × 20 × 1, pin 20 / thread 11 / Ø6,3; view B — eccentric Ø15 × 12, rod 44 / body 30 /
// thread 11 / Ø7,5 / Ø6,1; ports and the data of the drilling are in `meta`. The bill has the rows of the view (4 supports + 4 screws per shelf) instead of
// «Полкодержатель Häfele»; the drilling gives the holes of meta.drill; the 3D draws 4 supports per shelf; a shelf of another thickness is a remark.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const gen = require(path.join(ROOT, 'tools', 'gen-shelf-ecc.js'));
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    // --- sizes from the geometry of the generated solids
    const M = gen.buildAll();
    const verts = (id, part) => M[id].sol.filter(s => s.part === part).flatMap(s => s.T.flat());
    const box = P => {
      const lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const p of P) for (let k = 0; k < 3; k++) ((lo[k] = Math.min(lo[k], p[k])), (hi[k] = Math.max(hi[k], p[k])));
      return { lo, hi };
    };
    const rmax = (P, f = () => true) => Math.max(...P.filter(f).map(p => Math.hypot(p[1], p[2])));
    // view A: housing
    const H = verts('shelfecc-a-housing', 'housing'),
      hb = box(H);
    near(Math.max(...H.filter(p => p[2] < -0.01).map(p => Math.hypot(p[0], p[1]))), 10, 0.2, 'housing Ø20');
    near(hb.lo[2], -12.5, 0.2, 'housing depth 12,5');
    near(hb.hi[2], 1, 0.2, 'rim 1 mm');
    const rim = H.filter(p => p[2] > 0.5);
    near(box(rim).hi[0] - box(rim).lo[0], 20, 0.2, 'rim 20 along the pin');
    near(box(rim).hi[1] - box(rim).lo[1], 22, 0.2, 'rim 22 across');
    // view A: pin
    const PA = verts('shelfecc-a-pin', 'pin'),
      pb = box(PA);
    near(pb.hi[0] - pb.lo[0], 20, 0.2, 'pin 20');
    near(rmax(PA, p => p[0] < -0.3), 3.15, 0.1, 'pin thread Ø6,3');
    near(pb.hi[0], 9, 0.2, 'pin goes 9 mm out of the panel (20 − 11)');
    near(pb.lo[0], -11, 0.2, 'pin thread 11');
    // view B: cam and rod
    const CB = verts('shelfecc-b-cam', 'cam'),
      cb = box(CB);
    near(Math.max(...CB.map(p => Math.hypot(p[0], p[1]))), 7.5, 0.1, 'cam Ø15');
    near(cb.lo[2], -12, 0.2, 'cam 12 high');
    const RB = verts('shelfecc-b-rod', 'rod'),
      rb = box(RB);
    near(rb.hi[0] - rb.lo[0], 44, 0.2, 'rod 44');
    near(rb.lo[0], -11, 0.2, 'rod thread 11');
    near(rb.hi[0] - 3, 30, 0.2, 'rod body + neck 30 (from the panel plane to the head)');
    near(rmax(RB, p => Math.abs(p[0] - 22) < 0.05), 3.75, 0.1, 'rod body Ø7,5');
    near(rmax(RB, p => p[0] < -0.5), 3.05, 0.1, 'rod thread Ø6,1');
    // --- records, ports, meta
    const recs = libModelsOf('furniture', 'shelfsup');
    ok(recs.length === 4, 'four records: ' + recs.length);
    const R = id => recs.find(r => r.id === id);
    ok(R('shelfecc-a-housing').meta.kind === 'housing' && R('shelfecc-b-cam').meta.kind === 'cam', 'kinds');
    ok(R('shelfecc-a-pin').meta.kind === 'pin' && R('shelfecc-b-rod').meta.kind === 'rod', 'screw kinds');
    for (const r of recs) ok(r.art === 'уточнить' && r.ports.some(p => p.id === 'seat'), r.id + ': art, seat');
    ok(R('shelfecc-a-housing').ports.some(p => p.id === 'pin') && R('shelfecc-b-cam').ports.some(p => p.id === 'pin'), 'pin ports');
    const dA = R('shelfecc-a-housing').meta.drill,
      dB = R('shelfecc-b-cam').meta.drill;
    ok(dA.D === 20 && dA.depth === 12.5 && dA.edge === 9.5 && dA.axisOuter === 8 && R('shelfecc-a-housing').meta.thick[0] === 16, 'drill A ' + JSON.stringify(dA));
    ok(dB.D === 15 && dB.depth === 12 && dB.edge === 34 && dB.axis === 7.5 && dB.pinD === 5, 'drill B ' + JSON.stringify(dB));
    for (const r of recs) ok(built.models.find(m => m.id === r.id).rawBuf.length < 600000, r.id + ' ≤ 0,6 MB');
    // --- the product
    window.__legacySample = false;
    sample('villa');
    S.ents.length = 0;
    const w = cwCreate([{ a: P(500, 300), b: P(2900, 300) }], 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
    const rows = () => {
      const G = cwGeom(w);
      return [...cwHardware(w, G, cwUnits(w, G))];
    };
    const nShelves = () => cwUnits(w, cwGeom(w)).reduce((a, u) => a + u.parts.filter(p => p.name === 'Полка').reduce((b, p) => b + p.qty, 0), 0);
    const ns = nShelves();
    ok(ns > 0, 'the wardrobe has loose shelves: ' + ns);
    // default: the old row
    ok(rows().some(r => /Полкодержатель Häfele \(4 шт\. на полку\)/.test(r.n) && r.q === ns * 4), 'default row');
    w.cfg.shelfFix = 'housing';
    let r1 = rows();
    ok(!r1.some(r => /Häfele \(4 шт/.test(r.n)), 'no pins row in view A');
    const a1 = r1.find(r => /Полкодержатель эксцентриковый в пластиковом корпусе Ø20/.test(r.n)),
      a2 = r1.find(r => /Штифт-винт 20 мм/.test(r.n));
    ok(a1 && a1.q === ns * 4 && a2 && a2.q === ns * 4 && /арт\. уточнить/.test(a1.n), 'view A rows ' + JSON.stringify([a1, a2]));
    w.cfg.shelfFix = 'cam';
    r1 = rows();
    const b1 = r1.find(r => /Полкодержатель эксцентриковый \(стяжка\)/.test(r.n)),
      b2 = r1.find(r => /Шток .* 44 мм/.test(r.n));
    ok(b1 && b1.q === ns * 4 && b2 && b2.q === ns * 4, 'view B rows ' + JSON.stringify([b1, b2]));
    // places along the shelf: two per side, 37 from the front, a multiple of 32 behind
    const ys = sfYs(350);
    ok(ys.length === 2 && ys[0] === 313 && (ys[0] - ys[1]) % 32 === 0 && ys[1] >= 37, 'places ' + ys);
    // --- 3D: before the load nothing, after — 4 per shelf, in the underside of the shelf
    w.cfg.shelfFix = 'housing';
    const tagged = ms => ms.filter(m => /корпус \(пластик\)|Эксцентрик полкодержателя|Штифт-винт полкодержателя|Шток стяжки/.test(m.tag || ''));
    const count = ms => {
      let n = 0;
      for (const m of tagged(ms)) n += m.pos.length / 3;
      return n;
    };
    ok(count(cwMeshes(w)) === 0, 'models not loaded: no supports');
    for (const id of ['shelfecc-a-housing', 'shelfecc-a-pin', 'shelfecc-b-cam', 'shelfecc-b-rod'])
      libModelInject(id, kmbDecode(ab(built.models.find(x => x.id === id).rawBuf)));
    const k0 = hwReady();
    const mA = cwMeshes(w);
    ok(count(mA) > 0, 'view A: supports drawn');
    ok(mA.some(m => m.hw), 'marked as hardware (x-ray)');
    // places: 4 supports per shelf (the clusters of the floor of the housing / the bottom of the eccentric), in the underside of the shelf, the screw axis at the height of the axis
    const shelves = cwUnits(w, cwGeom(w)).flatMap(u => u.parts.filter(p => p.name === 'Полка' && p.box).map(p => p.box[2]));
    ok(shelves.length === ns, 'shelf boxes ' + shelves.length + ' vs ' + ns);
    const clusters = (ms, re, zOf) => {
      const C = [];
      for (const m of ms.filter(m => re.test(m.tag || '')))
        for (let i = 0; i < m.pos.length; i += 3)
          if (shelves.some(z => Math.abs(m.pos[i + 2] - zOf(z)) < 0.02) && !C.some(q => Math.hypot(q[0] - m.pos[i], q[1] - m.pos[i + 1], q[2] - m.pos[i + 2]) < 30)) C.push([m.pos[i], m.pos[i + 1], m.pos[i + 2]]);
      return C;
    };
    const cA = clusters(mA, /корпус \(пластик\)/, z => z + 12.5);
    ok(cA.length === ns * 4, 'housings ' + cA.length + ' vs ' + ns * 4);
    const mn = a => a.reduce((x, y) => Math.min(x, y), 1e18),
      mx = a => a.reduce((x, y) => Math.max(x, y), -1e18);
    const zmin = mn(tagged(mA).filter(m => /корпус/.test(m.tag)).flatMap(m => Array.from(m.pos).filter((v, i) => i % 3 === 2)));
    near(zmin, mn(shelves) - 1, 0.05, 'rim 1 mm under the shelf');
    // the screw axis: the thread of the pin lies on z = shelf + 7
    const pz = mA.filter(m => /Штифт-винт/.test(m.tag || '')).flatMap(m => Array.from(m.pos).filter((v, i) => i % 3 === 2));
    ok(pz.length > 0 && pz.every(v => shelves.some(z => Math.abs(v - (z + 7)) <= 3.7)), 'pin axis at the shelf + 7');
    ok(shelves.every(z => pz.some(v => Math.abs(v - (z + 7)) < 0.6)), 'a pin on every shelf');
    // view B
    w.cfg.shelfFix = 'cam';
    const mB = cwMeshes(w);
    ok(count(mB) > 0 && tagged(mB).some(m => /Шток стяжки/.test(m.tag)), 'view B drawn');
    const cB = clusters(mB, /Эксцентрик полкодержателя/, z => z + 12);
    ok(cB.length === ns * 4, 'eccentrics ' + cB.length + ' vs ' + ns * 4);
    // distance of the eccentric axis from the end of the shelf: 34 (view B)
    const xs = cB.map(c => c[0]);
    ok(new Set(xs.map(x => Math.round(x))).size >= 2, 'eccentrics on both sides');
    // default: nothing drawn, an old project (no cfg.shelfFix) builds the same
    w.cfg.shelfFix = '';
    ok(count(cwMeshes(w)) === 0, 'default: no supports');
    delete w.cfg.shelfFix;
    ok(count(cwMeshes(w)) === 0 && rows().some(r => /Häfele \(4 шт/.test(r.n)), 'old project (no key)');
    // remark: thickness not from meta.thick
    w.cfg.shelfFix = 'housing';
    ok(!cwChecks(w).some(c => /Полкодержатель эксцентриковый/.test(c[1])), 'no remark at 16');
    ok(sfThickNote('housing', 18) && /16 мм, полка 18 мм/.test(sfThickNote('housing', 18)) && !sfThickNote('housing', 16) && !sfThickNote('cam', 12) && sfThickNote('cam', 18), 'thick note');
    // drilling: the holes of meta.drill in the shelf and in the side panels
    const U = cwUnits(w, cwGeom(w));
    const flat = U.flatMap(u => u.parts.map(p => ({ ...p, box: p.box && [p.box[0] + (u.S_ ? u.S_.b0 : 0), p.box[1], p.box[2], p.box[3] + (u.S_ ? u.S_.b0 : 0), p.box[4], p.box[5]] })));
    const N0 = drillUnit({ parts: JSON.parse(JSON.stringify(flat)) }, {});
    const NA = drillUnit({ parts: flat }, { shelfFix: 'housing' });
    ok(N0.ecc === 0 && NA.ecc === ns * 4, 'drilling: ecc ' + NA.ecc + ' vs ' + ns * 4 + ' (default ' + N0.ecc + ')');
    const sh = flat.filter(p => p.name === 'Полка' && p.holes && p.holes.some(h => h.k === 'cam'))[0];
    ok(sh && sh.holes.filter(h => h.k === 'cam').length === 4 && sh.holes.filter(h => h.k === 'cam').every(h => h.d === 20 && h.dep === 12.5), 'shelf holes Ø20 × 12,5: ' + JSON.stringify(sh && sh.holes));
    const NB = drillUnit({ parts: JSON.parse(JSON.stringify(flat)) }, { shelfFix: 'cam' });
    ok(NB.ecc === ns * 4, 'drilling B');
    // the cab module (cabinets.js): the same supports and rows
    const cab = { ...cbDefaults('wardrobe'), shelfFix: 'cam' };
    const Rc = cabParts(cab),
      nsc = Rc.parts.filter(p => /^Полка/.test(p.name) && !/над штангой|стационарн/.test(p.name)).reduce((a, p) => a + p.qty, 0);
    ok(nsc > 0, 'cab shelves ' + nsc);
    const hc = cabHardware(cab, Rc);
    ok(hc.some(r => /Полкодержатель эксцентриковый \(стяжка\)/.test(r[0]) && r[1] === nsc * 4) && !hc.some(r => /Häfele \(4 шт/.test(r[0])), 'cab rows ' + JSON.stringify(hc.map(r => r[0])));
    const mbc = MB();
    cabBuild(cab, mbc, Rc);
    ok(mbc.meshes().some(m => /Шток стяжки/.test(m.tag || '')), 'cab: rods drawn');
    const mbd = MB();
    cabBuild({ ...cab, shelfFix: '' }, mbd, Rc);
    ok(!mbd.meshes().some(m => /Шток стяжки/.test(m.tag || '')) && cabHardware({ ...cab, shelfFix: '' }, Rc).some(r => /Häfele \(4 шт/.test(r[0])), 'cab default');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
