// fc6: the confirmat model (type `screw`, tools/gen-confirmat.js): the sizes of the table (±0,2 mm) — length 50, Ø7 thread / neck, Ø10 head, the neck 10, the thread 40 —, a real
// hexagonal socket SW4 in the head (the walls of the hexagon: 6 corners at 2,309, 6 flats at 2,0), the cap Ø12; the records, the data of the bore in meta.drill; the models
// are closed solids under 0,6 MB. The number of confirmats set in 3D is the number of the confirmat holes of the drilling (one screw and one cap per head hole), and the
// bill of the drawings window (drHardware) has the same number.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const gen = require(path.join(ROOT, 'tools', 'gen-confirmat.js'));
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const M = gen.buildAll();
    const V = id => M[id].sol.flatMap(s => s.T.flat());
    const S7 = V('confirmat-7x50');
    const zs = S7.map(p => p[2]);
    near(Math.max(...zs), 0, 0.05, 'top of the head on the face');
    near(Math.min(...zs), -50, 0.05, 'length 50');
    const rr = (f = () => true) => Math.max(...S7.filter(f).map(p => Math.hypot(p[0], p[1])));
    near(rr(p => p[2] > -2.4), 5, 0.2, 'head Ø10');
    near(rr(p => p[2] < -10.1), 3.5, 0.2, 'thread Ø7');
    near(rr(p => p[2] < -3.9 && p[2] > -10.1), 3.5, 0.2, 'neck Ø7');
    // the thread starts under the neck: 40 mm from the end
    const crest = S7.filter(p => Math.abs(Math.hypot(p[0], p[1]) - 3.5) < 0.05).map(p => p[2]);
    near(Math.min(...crest), -47.4, 0.4, 'thread begins at the end');
    // socket: the vertices of the hexagon (z from 0 to −3) lie on r = 2,309 (corners), the walls are flat at 2,0 across flats 4
    const corners = S7.filter(p => Math.abs(p[2]) < 0.01 && Math.hypot(p[0], p[1]) > 2.2 && Math.hypot(p[0], p[1]) < 2.4);
    const uniq = [];
    for (const p of corners) if (!uniq.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.01)) uniq.push(p);
    ok(uniq.length === 6, 'six corners of the hexagon: ' + uniq.length);
    for (const q of uniq) near(Math.hypot(q[0], q[1]), 2 / Math.cos(Math.PI / 6), 0.02, 'hexagon corner');
    uniq.sort((p, q) => Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0]));
    for (let i = 0; i < 6; i++) {
      const p = uniq[i],
        q = uniq[(i + 1) % 6];
      near(Math.hypot((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), 2, 0.02, 'across flats 4 (SW4)');
    }
    near(Math.min(...S7.filter(p => Math.hypot(p[0], p[1]) < 2.4 && p[2] > -3.5 && p[2] < -2.9).map(p => p[2])), -3, 0.05, 'socket depth 3');
    // the volume of the socket is taken out of the head: the floor lies at −3, the centre of the top is empty
    ok(!S7.some(p => Math.hypot(p[0], p[1]) < 0.01 && p[2] > -2.9), 'no solid in the socket');
    const C = V('confirmat-cap-12');
    near(Math.max(...C.map(p => Math.hypot(p[0], p[1]))), 6, 0.1, 'cap Ø12');
    near(Math.min(...C.map(p => p[2])), 0, 0.01, 'the cap lies on the face');
    // records
    const recs = libModelsOf('furniture', 'screw');
    ok(recs.length === 2, 'two records ' + recs.length);
    const R = recs.find(r => r.meta.kind === 'confirmat'),
      Rc = recs.find(r => r.meta.kind === 'cap');
    ok(R && Rc && R.art === 'уточнить' && R.ports.some(p => p.id === 'seat'), 'records');
    ok(R.meta.drill.face.d === 7 && R.meta.drill.face.head === 10 && R.meta.drill.edge.d === 5 && R.meta.size.sw === 4 && R.meta.size.L === 50, 'meta.drill ' + JSON.stringify(R.meta.drill));
    for (const r of recs) ok(built.models.find(m => m.id === r.id).rawBuf.length < 600000, r.id + ' ≤ 0,6 MB');
    // the number: screws in 3D = confirmat holes of the drilling = the bill of the drilling
    window.__legacySample = false;
    sample('modern');
    S.ents.length = 0;
    const w = cwCreate([{ a: P(500, 300), b: P(2900, 300) }], 'wardrobe', x => ((x.id = S.nextId++), S.ents.push(x), x));
    const G = cwGeom(w),
      U = cwUnits(w, G);
    const flat = U.flatMap(u => u.parts.map(p => ({ ...p, box: p.box && [p.box[0] + (u.S_ ? u.S_.b0 : 0), p.box[1], p.box[2], p.box[3] + (u.S_ ? u.S_.b0 : 0), p.box[4], p.box[5]] })));
    const N = drillUnit({ parts: flat }, { join: 'conf' });
    ok(N.conf > 8, 'confirmats in the drilling: ' + N.conf);
    const rows = drHardware(N, 'conf');
    ok(rows.some(r => /^Конфирмат 7×50$/.test(r[0]) && r[1] === N.conf) && rows.some(r => /Заглушка конфирмата/.test(r[0]) && r[1] === N.conf), 'bill rows');
    const headHoles = flat.reduce((a, p) => a + (p.holes || []).filter(h => h.k === 'conf' && h.thr).length, 0);
    ok(headHoles === N.conf, 'one head hole per confirmat ' + headHoles);
    const tags = ms => ms.filter(m => /Конфирмат \(сталь|Заглушка конфирмата/.test(m.tag || ''));
    ok(tags(cwMeshes(w)).length === 0, 'models not loaded: no confirmats');
    for (const r of recs) libModelInject(r.id, kmbDecode(ab(built.models.find(x => x.id === r.id).rawBuf)));
    const ms = cwMeshes(w);
    const sc = ms.filter(m => /Конфирмат \(сталь/.test(m.tag || ''));
    ok(sc.length > 0 && sc.every(m => m.hw && m.lod === 'n'), 'screws are hardware, near only');
    // one screw = 2190 vertices: count the tips (z = the end of the screw along the axis) by the vertices at the flat end — simply by the number of vertices
    const nv = sc.reduce((a, m) => a + m.pos.length / 3, 0);
    const per = M['confirmat-7x50'].sol[0].T.length * 3;
    near(nv / per, N.conf, 0.01, 'screws in 3D vs holes: ' + nv / per + ' vs ' + N.conf);
    const capv = ms.filter(m => /Заглушка конфирмата/.test(m.tag || '')).reduce((a, m) => a + m.pos.length / 3, 0);
    near(capv / (M['confirmat-cap-12'].sol[0].T.length * 3), N.conf, 0.01, 'caps in 3D');
    // the bill of the product (cwHardware) has its own number of confirmats; the drilling gives the number of the drawings window — they are shown, not forced
    const rowsW = [...cwHardware(w, G, U)];
    const rw = rowsW.find(r => /^Конфирмат 7×50/.test(r.n));
    console.log('INFO bill of the product: ' + (rw && rw.q) + ', drilling/3D: ' + N.conf);
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
