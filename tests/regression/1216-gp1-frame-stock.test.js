// GP1: bars of the frame profiles (standard lengths 2750 / 3000 / 4000 / 4500, splicing above), mass by the table, fasteners from the layout, the crabs on the crossings of
// the ceiling profiles, the hanger kind by the gap (direct / clamp on a rod). Numbers of the profiles: База знаний «Профили — сечения, длины, масса».
setTimeout(async () => {
  try {
    const path = require('path');
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b}`);
    const ROOT = path.join(__dirname, '..', '..');
    const built = require(path.join(ROOT, 'tools', 'models.js')).buildAll();
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    libState.fetcher = id => Promise.resolve(ab(built.models.find(m => m.id === id).file));
    meshGroup = m => m;
    const tri = ms => ms.reduce((a, m) => a + m.pos.length / 9, 0);
    // --- 1. the table
    ok(profMass('ПН 50/40') === 0.61 && profMass('ПС 100/50') === 0.97 && profMass('ПП 60/27') === 0.6 && profMass('ПУ 31/31') === 0.2, 'mass of 1 m by the table');
    ok(STOCK_STD.join() === '2750,3000,4000,4500' && STOCK_BENT === 6000, 'standard lengths, bent ПП up to 6000');
    ok(stdStock(2660) === 2750 && stdStock(2760) === 3000 && stdStock(3500) === 4000 && stdStock(4100) === 4500 && stdStock(4600) === null, 'the stock by the length');
    const bp = barPlan([2660, 2660, 2660], { stock: 2750 });
    ok(bp.n === 3 && bp.spl === 0 && Math.round(bp.waste) === 3 * 90, 'three studs — three bars, the rest 90 each');
    const bs = barPlan([5000]);
    ok(bs.stock === 4500 && bs.n === 2 && bs.spl === 1, 'a 5000 piece: 4500 + 500, one splice: ' + JSON.stringify(bs));
    // --- 2. walls of 2700 / 3500 / 5000
    const ct = computeType(S.wtypes.find(t => t.id === 'wt_c112'));
    const mkWall = h => {
      S.ents.length = 0;
      const w = addEnt({ type: 'wall', a: P(0, 0), b: P(3600, 0), th: ct.total, h, z: 0, wt: 'wt_c112', layer: 'Стены' });
      syncWalls();
      w.h = h; // the storey height of the sample would cut the wall
      documentState.docVer++;
      return w;
    };
    const specOf = e => {
      const out = {};
      XT[e.type].spec(e, (s, k, o, f) => {
        out[k] = out[k] || { q: 0, ids: [], name: o.name, u: o.u };
        f(out[k]);
      });
      return out;
    };
    const rowBy = (sp, re) => Object.values(sp).find(r => re.test(r.name));
    {
      const w = mkWall(2700);
      const G = gklWall(w);
      ok(G.psStock === 2750 && G.psPlan.spl === 0, 'wall 2700: studs from 2750 bars, no splice');
      ok(G.psCount >= G.studs.length * G.fr, 'bars not fewer than studs: ' + G.psCount);
      const sp = specOf(w);
      const rs = rowBy(sp, /^Профиль ПС .*L=2750/);
      ok(rs && rs.u === 'шт' && rs.q === G.psCount && /справочно/.test(rs.name), 'the stud row «шт × длина», metres for reference: ' + (rs && rs.name));
      ok(rowBy(sp, /^Масса профиля ПС/) && rowBy(sp, /^Масса профиля ПН/), 'mass rows');
      const kg = profMass(G.studName);
      near(rowBy(sp, /^Масса профиля ПС/).q, Math.round(kg * G.psPlan.metres * 100) / 100, 0.011, 'mass = kg/m × metres of the bars');
      // fasteners from the layout: the dowels along every floor / ceiling run (step 500, +1), the tape along the tracks
      const runs = G.tracks.filter(t => t.kind !== 'lint').map(t => t.x1 - t.x0);
      const exp = runs.reduce((a, l) => a + Math.ceil(l / 500) + 1, 0) * G.fr;
      ok(G.dowels === exp && rowBy(sp, /^Дюбель-гвоздь для ПН/).q === exp, 'dowels by the runs: ' + G.dowels + ' vs ' + exp);
      near(rowBy(sp, /^Лента уплотнительная/).q, Math.round((G.pnLen / 10)) / 100 * 10 / 10, 0.11, 'tape along the tracks');
      console.log('2700:', G.psCount, 'x', G.psStock, 'PN', G.pnCount, 'x', G.pnStock, 'dowels', G.dowels);
    }
    {
      const w = mkWall(3500);
      const G = gklWall(w);
      ok(G.psStock === 4000 && G.psPlan.spl === 0 && !rowBy(specOf(w), /Соединитель профилей/), `wall 3500: bar 4000, no splice: ${G.psStock} ${G.Hh} ${JSON.stringify(G.psPlan)} ${JSON.stringify(G.pnPlan)}`);
    }
    {
      const w = mkWall(5000);
      const G = gklWall(w);
      ok(G.psStock === 4500 && G.psPlan.spl > 0, 'wall 5000: 4500 bars, spliced: ' + G.psPlan.spl);
      const rsp = rowBy(specOf(w), /^Соединитель профилей ПС/);
      ok(rsp && rsp.q === G.psPlan.spl && /уточнить/.test(rsp.name), 'the splice connector row with the message');
    }
    // --- 3. ceiling: the crabs on the crossings, the hanger by the gap
    const mk = (gap, sys) =>
      addEnt({
        type: 'ceil', kind: 'gkl', pts: [P(0, 0), P(4000, 0), P(4000, 2800), P(0, 2800)], z: 2700, gap, sys, layers: 1, sheet: 'ГКЛ',
        stepB: 1000, stepC: 500, stepH: 900, str: { mat: 'pvc', fin: 'mat', prof: 'shadow', col: '#f4f4f2' }, fin: { col: '#f1f0ea' }, layer: 'Потолки'
      });
    S.ents.length = 0;
    documentState.docVer++;
    const c13 = mk(100, 'П113');
    const L = ceilLayout(c13);
    let cross = 0;
    for (const [a, b] of L.bear) for (const [c, d] of L.base) if (a.x >= Math.min(c.x, d.x) && a.x <= Math.max(c.x, d.x) && c.y >= Math.min(a.y, b.y) && c.y <= Math.max(a.y, b.y)) cross++;
    ok(cross > 10 && L.cross.length === cross && L.conn === cross, 'crossings of the layout: ' + L.cross.length + ' vs ' + cross);
    const sp13 = specOf(c13);
    const rc = rowBy(sp13, /краб/);
    ok(rc && rc.q === cross, 'the crab row = the crossings: ' + (rc && rc.q));
    {
      const lugs = libModelInfo('gp-crab-pp').meta.lugs;
      ok(lugs === 8, 'the crab has 8 lugs in the model data');
      const rs = rowBy(sp13, /^Шуруп LN 9.*краб/);
      ok(rs && rs.q === cross * lugs && /по 1 в каждый загиб/.test(rs.name), 'screws: 1 per lug, 8 per crab: ' + (rs && rs.q));
      c13.jk = 'punch';
      ok(!rowBy(specOf(c13), /краб, по 1/) && !rowBy(specOf(c13), /просекатель/i), 'punch tool: no crab screws, no tool row');
      ok(rowBy(specOf(c13), /краб/).q === cross, 'the crab itself stays');
      c13.jk = 'screw';
      ok(rowBy(specOf(c13), /^Шуруп LN 9.*краб/).q === cross * lugs, 'screws by default');
      ok(!specOf(mk(100, 'П112')) || !rowBy(specOf(mk(100, 'П112')), /краб, по 1/), 'two-level frame: no crab screws');
    }
    for (const id of ['gp-crab-pp', 'gp-clamp-hanger', 'gp-rod-eye', 'gp-hanger-u', 'gp-pp-60x27', 'gp-pn-28x27']) libModel(id);
    for (let i = 0; i < 80 && !['gp-crab-pp', 'gp-clamp-hanger', 'gp-rod-eye', 'gp-hanger-u'].every(id => profileReady(id) || libModelInfo(id)); i++) await new Promise(r => setTimeout(r, 50));
    for (let i = 0; i < 80 && !libModel('gp-crab-pp'); i++) await new Promise(r => setTimeout(r, 50));
    for (const id of ['gp-cross-2l', 'gp-fasteners']) libModel(id);
    for (let i = 0; i < 80 && !['gp-crab-pp', 'gp-hanger-u', 'gp-clamp-hanger', 'gp-rod-eye', 'gp-cross-2l', 'gp-fasteners', 'gp-pp-60x27'].every(id => libModel(id)); i++) await new Promise(r => setTimeout(r, 50));
    const trisOf = (id, ...ps) => ps.reduce((a, p) => a + modelTris(id, p).t.length, 0);
    const crabTri = trisOf('gp-crab-pp', 'crab');
    const parts = buildCeilParts3(c13);
    const crabs = parts.filter(m => /краб/.test(m.tag) && m.lod === 'n');
    near(tri(crabs), cross * crabTri, 0.5, 'one crab model per crossing in the engineering view');
    const c12 = mk(100, 'П112');
    ok(!buildCeilParts3(c12).some(m => /краб/.test(m.tag)), 'the two-level frame has no crab');
    ok(rowBy(specOf(c12), /двухуровневый/).q === ceilLayout(c12).cross.length, 'two-level connectors = crossings');
    // hangers: a small gap — direct, a big one — clamp on a rod
    {
      const c = mk(100, 'П112');
      const H = ceilHanger(c);
      ok(H.kind === 'direct' && !H.rod, 'small gap: direct');
      const n = ceilLayout(c).hang.length;
      const sp = specOf(c);
      ok(rowBy(sp, /^Подвес прямой/).q === n && !rowBy(sp, /с зажимом/), 'spec: direct hangers only');
      ok(BRK.direct.screw === 4 && rowBy(sp, /^Шуруп LN 9/).q === n * 4 && rowBy(sp, /^Анкер-клин/).q === n * BRK.direct.dowel, 'direct hanger: 4 screws LN (owner 2026-12-13), 2 dowels');
    }
    {
      const th = 12.5 + 27; // the gap in the property is from the slab to the underside of the sheets: − board − 27 (two-level) = from the web of the main profile
      const reach = ceilHanger(mk(100, 'П112')).reach;
      ok(Math.abs(reach - 140.5) < 1e-6, 'reach of the direct hanger from the geometry of its model: 115.5 − 2 + 27 = ' + reach);
      ok(ceilHanger(mk(reach + th, 'П112')).kind === 'direct', 'a gap within the length of the direct hanger: direct');
      ok(ceilHanger(mk(reach + th + 1, 'П112')).kind === 'clamp', 'a little more: the clamp hanger on a rod');
      const c = mk(494 + th, 'П112'); // the rod must be 494 − 21 − 43 = 430 (through the lower wing of the clamp, ct2)
      const H = ceilHanger(c);
      ok(H.kind === 'clamp' && H.gap === 494, 'big gap: clamp, gap from the web: ' + H.gap);
      near(H.rod.need, 430, 0.01, 'the rod: gap − eye 21 − the lower end 43');
      ok(H.rod.len === 500 && Math.abs(H.rod.cut - 70) < 0.01 && !H.rod.over, 'series 250 / 500 / 750 / 1000: 430 takes 500, cut by 70: ' + JSON.stringify(H.rod));
      const n = ceilLayout(c).hang.length;
      const sp = specOf(c);
      ok(rowBy(sp, /^Подвес с зажимом/).q === n, 'clamp hangers = hang points');
      const rr = rowBy(sp, /^Тяга подвеса с зажимом/);
      ok(rr && rr.q === n && /L=500 — укоротить до 430/.test(rr.name), 'rods by the series length, «укоротить до 430»: ' + (rr && rr.name));
      ok(rowBy(sp, /^Анкер-клин.*тяга/).q === n, 'one dowel per rod (the eye)');
      ok(!rowBy(sp, /^Шуруп LN 9/), 'the clamp needs no screws');
      const p = buildCeilParts3(c);
      const hc = p.filter(m => /^Подвес с зажимом/.test(m.tag) && m.lod === 'n'),
        hr = p.filter(m => /^Тяга подвеса/.test(m.tag) && m.lod === 'n');
      near(tri(hc), n * trisOf('gp-clamp-hanger', 'plate', 'spring'), 0.5, 'one clamp hanger model per point');
      ok(tri(hr) > n * trisOf('gp-rod-eye', 'eye'), 'the rod: the eye model + the tube');
      ok(ceilHanger(mk(494 + th + 600, 'П112')).rod.over && ceilHanger(mk(494 + th + 600, 'П112')).rod.len === 1000, 'beyond the series: 1000 and the message');
      ok(ceilHanger(mk(250 + 21 + 43 + th, 'П112')).rod.len === 250 && ceilHanger(mk(250 + 21 + 43 + th, 'П112')).rod.cut === 0, 'exactly 250 — no cutting');
      // the flag: always the clamp hanger, no direct ones at all
      const cs = mk(100, 'П112');
      ok(ceilHanger(cs).kind === 'direct', 'small gap without the flag: direct');
      cs.hkAlways = true;
      ok(ceilHanger(cs).kind === 'clamp', 'the flag: clamp hanger even at a small gap');
      const spa = specOf(cs);
      ok(!rowBy(spa, /^Подвес прямой/) || ceilLayout(cs).hang.every(h => h.d), 'the flag: no direct hangers (but the niche track ones)');
      ok(!buildCeilParts3(cs).some(m => /^Подвес прямой/.test(m.tag)), 'the flag: no direct hangers in 3D');
    }
    // --- 4. engineering view only: before the models arrive — simple boxes (few faces), after — the real models
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 120);
