// flr1: the floor constructor (floorz.parts): a zone cut into parts by lines (straight, arc, closed outline), the parts as virtual zones
// (own covering, layers, mark of the finished floor), joints by the difference of heights, the specification of the profiles by length,
// the checks, the snaps, PLINE with a sink; a zone without parts is unchanged.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    sample();
    documentState.docVer++;
    const R_ = [P(60000, 0), P(64000, 0), P(64000, 3000), P(60000, 3000)];
    const mk = (cuts, extra = {}) => {
      const e = addEnt({
        type: 'floorz',
        pts: R_.map(p => ({ ...p })),
        pre: 'tile',
        name: 'Ф',
        ffl: 0,
        layers: floorLayersOf('tile'),
        slope: { mode: 'none' },
        cover: { mat: 'tile', pat: 'grid', size: '600x600' },
        layer: 'Полы',
        ...(cuts ? { parts: { cuts, sets: [] } } : {}),
        ...extra
      });
      documentState.docVer++;
      return e;
    };
    const A = Math.abs(polyArea(R_)) / 1e6;
    // 1. a plain zone has no parts, floorAt and the spec work as before
    const z0 = mk(null);
    ok(!fpOn(z0) && fpZones(z0) === null, 'plain zone has parts');
    const rows0 = [];
    XT.floorz.spec(z0, (sec, k, d, f) => {
      const r = { q: 0, ids: [] };
      f(r);
      rows0.push([sec, k, d.name, r.q]);
    });
    ok(rows0.length > 2, 'plain zone: no spec rows');
    S.ents.splice(S.ents.indexOf(z0), 1);
    // 2. a straight line from wall to wall (it overshoots the wall)
    const z1 = mk([{ pts: [P(62000, -400), P(62000, 3400)] }]);
    let R = fpRegions(z1);
    ok(R && R.regs.length === 2, 'two regions expected, got ' + (R && R.regs.length));
    ok(R.regs.every(r => Math.abs(r.area / 1e6 - A / 2) < 0.001), 'half areas');
    ok(R.joints.length === 1 && Math.abs(R.joints[0].len - 3000) < 2, 'joint length ' + R.joints[0].len);
    ok(R.dangling.length === 0, 'no free ends');
    // same covering, same height: grouted seam by the auto rule
    let I = fpInfo(z1);
    ok(I.joints[0].kind === 'grout', 'auto kind of equal tile parts: ' + I.joints[0].kind);
    // 3. the second part: a parquet 12 mm higher -> a transition profile by the difference
    z1.parts.sets.push({ p: P(63000, 1500) });
    fpSetMat(z1, z1.parts.sets[0], 'parquet');
    z1.parts.sets[0].ffl = 12;
    documentState.docVer++;
    I = fpInfo(z1);
    ok(I.joints[0].kind === 'step' && Math.abs(I.joints[0].dz - 12) < 1e-6, 'step expected: ' + I.joints[0].kind + ' ' + I.joints[0].dz);
    ok(I.Z.length === 2 && I.Z[1].cover.mat === 'parquet' && I.Z[0].cover.mat === 'tile', 'coverings per part');
    ok(floorAt(P(63000, 1500)).ffl === 12 && floorAt(P(61000, 1500)).ffl === 0, 'floorAt per part');
    ok(floorAt(P(63000, 1500)).zone === z1, 'floorAt zone is the zone');
    let ch = floorChecks(z1).map(c => c[1]).join('|');
    ok(!/без переходного профиля/.test(ch), 'auto step is not flagged: ' + ch);
    z1.parts.cuts[0].j = { kind: 'none' };
    documentState.docVer++;
    ch = floorChecks(z1).map(c => c[1]).join('|');
    ok(/Перепад 12 мм между участками 1 и 2 без переходного профиля/.test(ch), 'step without profile flagged: ' + ch);
    z1.parts.cuts[0].j = { kind: 'step', mat: 'br', bar: 2700 };
    documentState.docVer++;
    // spec: per-part coverings, the profile by length and bars
    const rows = {};
    XT.floorz.spec(z1, (sec, k, d, f) => {
      const r = rows[sec + '|' + k] || (rows[sec + '|' + k] = { name: d.name, q: 0, ids: [] });
      f(r);
    });
    const names = Object.values(rows).map(r => r.name);
    ok(names.some(n => /Порог с перепадом высот, латунь, хлыст 2700/.test(n)), 'profile row: ' + names.join(' ; '));
    const prof = Object.values(rows).find(r => /Порог с перепадом высот, латунь — хлыстов по 2700 мм/.test(r.name));
    ok(prof && prof.q === Math.ceil((3000 * 1.08) / 2700), 'bars ' + (prof && prof.q));
    const pl = Object.values(rows).find(r => /Порог.*хлыст 2700.*, м$/.test(r.name));
    ok(pl && Math.abs(pl.q - 3) < 0.01, 'profile length ' + (pl && pl.q));
    ok(names.some(n => /Герметик на примыкании/.test(n)), 'wall sealant row');
    ok(Object.values(rows).every(r => r.ids.every(i => i === z1.id)), 'ids of the rows are the zone');
    ok(names.some(n => /Штучный паркет/.test(n)) && names.some(n => /Керамогранит|Плитка/.test(n)), 'both coverings in the spec: ' + names.join(' ; '));
    // wall sealant: the wall sides of the two parts (perimeter 14 m) without openings
    const ws = Object.values(rows).find(r => /Герметик на примыкании/.test(r.name));
    ok(Math.abs(ws.q - 14) < 0.05, 'wall sealant length ' + ws.q);
    // unknown bar: metres only
    delete z1.parts.cuts[0].j.bar;
    const r2 = {};
    XT.floorz.spec(z1, (sec, k, d, f) => {
      const r = r2[k] || (r2[k] = { name: d.name, q: 0, ids: [] });
      f(r);
    });
    ok(Object.values(r2).some(r => /длина хлыста — уточнить/.test(r.name)), 'bar «уточнить»');
    // 3D: parts as zones, the profile strip, no errors
    const g = XT.floorz.build3(z1);
    ok(g, 'build3');
    const mb = MB();
    for (const z of fpZones(z1)) floorBuild(z, mb);
    fpMeshes(z1, mb);
    ok(mb.meshes().some(m => /Стык: Порог/.test(m.tag || '')), 'profile mesh tag');
    // snaps and map
    ok(XT.floorz.keys(z1).some(k => Math.abs(k.p.x - 62000) < 1 && Math.abs(k.p.y - 3400) < 1), 'cut end is a snap point');
    ok(XT.floorz.prims(z1).length === 5, 'prims: wall 4 + cut 1');
    const nn = {};
    XT.floorz.map(nn, z1, p => P(p.x + 100, p.y));
    ok(nn.parts.cuts[0].pts[0].x === 62100 && nn.parts.sets[0].p.x === 63100, 'map moves the cuts and the sets');
    S.ents.splice(S.ents.indexOf(z1), 1);
    // 4. an arc: the areas still add up, the curved joint between different coverings is a flexible profile
    const z2 = mk([{ pts: [P(60000, 1500), P(64000, 1500)], b: [0.5] }]);
    R = fpRegions(z2);
    ok(R.regs.length === 2, 'arc: two regions');
    ok(Math.abs(R.regs[0].area + R.regs[1].area - A * 1e6) < 10, 'arc: areas add up');
    ok(R.regs[0].pts.length > 10, 'arc is flattened: ' + R.regs[0].pts.length);
    ok(R.joints[0].len > 4000, 'arc is longer than the chord ' + R.joints[0].len);
    z2.parts.sets.push({ p: R.regs[1].pts[0] ? { x: 62000, y: 2800 } : null });
    fpSetMat(z2, z2.parts.sets[0], 'lam');
    documentState.docVer++;
    ok(fpInfo(z2).joints[0].kind === 'flex', 'curved joint of different coverings: ' + fpInfo(z2).joints[0].kind);
    S.ents.splice(S.ents.indexOf(z2), 1);
    // 5. a closed outline inside: a region of its own and a hole in the surrounding one, the 3D builds
    const z3 = mk([{ pts: [P(61000, 800), P(62500, 800), P(62500, 2200), P(61000, 2200)], closed: true }]);
    R = fpRegions(z3);
    ok(R.regs.length === 2, 'island: two regions ' + R.regs.length);
    const small = R.regs.find(r => r.area < 3e6),
      big = R.regs.find(r => r.area > 3e6);
    ok(Math.abs(small.area - 1500 * 1400) < 5 && Math.abs(big.area - (A * 1e6 - 1500 * 1400)) < 10, 'island areas');
    ok(R.joints.length === 1 && Math.abs(R.joints[0].len - 2 * (1500 + 1400)) < 2, 'island joint length ' + R.joints[0].len);
    ok(XT.floorz.build3(z3), 'island build3');
    S.ents.splice(S.ents.indexOf(z3), 1);
    // 6. a line with a free end divides nothing and is reported; a part without covering
    const z4 = mk([{ pts: [P(62000, 300), P(62000, 1500)] }]);
    R = fpRegions(z4);
    ok(R.regs.length === 1 && R.dangling.length >= 1, 'free end');
    ok(floorChecks(z4).some(c => /свободный конец/.test(c[1])), 'free end flagged');
    S.ents.splice(S.ents.indexOf(z4), 1);
    // 7. two crossing lines: four parts; edits recompute (a moved line)
    const z5 = mk([{ pts: [P(62000, -100), P(62000, 3100)] }, { pts: [P(59900, 1500), P(64100, 1500)] }]);
    ok(fpRegions(z5).regs.length === 4, 'four parts');
    z5.parts.cuts[0].pts = [P(61000, -100), P(61000, 3100)];
    documentState.docVer++;
    const R5 = fpRegions(z5);
    ok(R5.regs.length === 4 && R5.regs.some(r => Math.abs(r.area - 1000 * 1500) < 5), 'recomputed after the edit');
    S.ents.splice(S.ents.indexOf(z5), 1);
    // 8. PLINE with a sink: the polyline goes to the sink, nothing is added to the drawing
    const n0 = S.ents.length;
    let got = null;
    const c = uiHooks.mkPline({ sink: o => (got = o) });
    c.onPoint(P(1, 1));
    c.onPoint(P(1000, 1));
    c.onEnter();
    ok(got && got.pts.length === 2 && S.ents.length === n0, 'sink instead of the drawing');
    // 9. the old document: the demo project has no parts
    ok(!S.ents.some(e => e.type === 'floorz' && e.parts), 'demo zones have no parts');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 150);
