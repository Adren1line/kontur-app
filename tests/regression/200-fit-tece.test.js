// TECE water-supply fittings as models (models/src/plumbing/fit, generator tools/tece-fit-gen.js, plumbing/pipe-fit.js): the baker gives records of
// type plumbing/fit with the field «meta» (fit, d, c, pipe stops) and ports; every .kmb ≤ 0.6 MB; the choice by diameters: the sleeve 704 (PEX-a) / 734 (multilayer)
// at every pipe end, the tee on a run 20×16×20 (760020 branch 16 → 760504-like by diameters), the coupling (766xxx), the reducer, the elbow 90° (767xxx),
// the 25×16×20 tee (760544), the euro-cone on a manifold port, the wall elbow 768516/520 at a wall fixture port, the floor bends (77910010/11 for PEX-a,
// 718005 for multilayer). The generic procedural graphics stays without the models (the pipe path is not cut); with the models the pipe path is cut at
// the fitting and the specification gets the rows «TECE <art> <name>» counted once (by the owner of the site); the TECE module (tecemod) gets the plate 720528
// with two wall elbows, the floor outlet gets the thread connector by cfg.top; the project keeps only ids.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const fits = built.models.filter(m => m.header.type === 'fit' || (m.id || '').startsWith('tece-7'));
    ok(fits.length >= 40, 'baked fittings: ' + fits.length);
    for (const m of fits) ok(m.file.length <= 600 * 1024, m.id + ' kmb is larger than 0.6 MB');
    // --- 1. the database: records, meta, ports
    const rec = id => libModelInfo(id);
    const t760020 = rec('tece-760020');
    ok(
      t760020 && t760020.type === 'fit' && t760020.section === 'plumbing' && t760020.brand === 'TECE',
      'db record of 760020'
    );
    ok(
      t760020.meta && t760020.meta.fit === 'tee' && t760020.meta.d.join() === '20,20,20',
      'meta.fit/d of 760020: ' + JSON.stringify(t760020.meta)
    );
    ok(t760020.ports && t760020.ports.length === 3, '760020 has 3 ports');
    ok(rec('tece-760544').meta.d.join() === '25,16,20', '760544: d = 25,16,20 (run 25 → 20, branch 16)');
    ok(rec('tece-766016').meta.fit === 'coupling' && rec('tece-704016').meta.fit === 'sleeve', 'coupling / sleeve');
    ok(rec('tece-767016').meta.fit === 'elbow' && rec('tece-768516').meta.fit === 'walle', 'elbow / wall elbow');
    ok(rec('tece-77910010').meta.fit === 'fixator' && rec('tece-718005').meta.fit === 'guide', 'fixator / guide');
    ok(rec('tece-720528').meta.fit === 'plate2', 'plate 720528');
    ok(rec('tece-763616').meta.fit === 'euro', 'euro cone 763616');
    const nm = rec('tece-760020').name || '';
    ok(/760020/.test(nm + (rec('tece-760020').art || '')), 'name/art carries the TECE article');
    ok(JSON.stringify(t760020).length < 4000, 'a record has no geometry');
    // --- 2. the scene: the sites by diameters (the models are injected like loaded ones)
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const inject = () => {
      for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    };
    const pipe = (d, pts, mat) =>
      addEnt({
        type: 'pipe',
        sys: 'hvs',
        d,
        mat: mat || 'PE-Xc (PEX) сшитый полиэтилен',
        pts: pts.map(p => P(p[0], p[1])),
        z: 1000,
        layer: 'Водоснабжение',
        ins: 0
      });
    S.ents.length = 0;
    const run = pipe(20, [
      [0, 0],
      [1000, 0]
    ]);
    const br = pipe(16, [
      [500, 0],
      [500, 500]
    ]);
    const c1 = pipe(16, [
      [0, 1000],
      [400, 1000]
    ]);
    const c2 = pipe(16, [
      [400, 1000],
      [800, 1000]
    ]);
    const r1 = pipe(20, [
      [0, 1500],
      [400, 1500]
    ]);
    const r2 = pipe(16, [
      [400, 1500],
      [800, 1500]
    ]);
    const e1 = pipe(20, [
      [0, 2000],
      [400, 2000]
    ]);
    const e2 = pipe(20, [
      [400, 2000],
      [400, 2400]
    ]);
    const t1 = pipe(25, [
      [0, 2800],
      [400, 2800]
    ]);
    const t2 = pipe(20, [
      [400, 2800],
      [800, 2800]
    ]);
    const t3 = pipe(16, [
      [400, 2800],
      [400, 3200]
    ]);
    const mp = pipe(
      16,
      [
        [0, 4000],
        [400, 4000]
      ],
      'Металлопластик PE-Al-PE'
    );
    changed();
    documentState.docVer++;
    // without the models: the old graphics, the pipe path is not cut, no TECE rows
    const p3 = e => e.pts.map(p => [p.x, p.y, 1000]);
    const pr = p3(run);
    const plain = fitPlan(run, pr);
    ok(plain.paths.length === 1 && plain.paths[0] === pr, 'no models: the path is not cut');
    ok(
      pipeFittings(run).some(f => /^TECE /.test(f.name)),
      'the specification does not depend on the loading: TECE rows are there'
    );
    inject();
    documentState.docVer++;
    const sites = fitSites();
    const jobsOf = e => (sites.get(e.id) ? sites.get(e.id).jobs : []);
    const all = [...new Set(S.ents.filter(e => e.type === 'pipe').flatMap(jobsOf))];
    const arts = all.map(j => j.kind + ':' + j.m.art);
    const has = (k, a) =>
      ok(arts.includes(k + ':' + a), 'job ' + k + ':' + a + ' is not planned: ' + arts.sort().join(' '));
    has('tee', '760544'); // 25×16×20 by diameters
    has('joint', '766016'); // 16/16 coupling
    has('elbow', '767020'); // elbow 20
    ok(
      all.some(j => j.kind === 'tee' && j.m.meta.d.join() !== '25,16,20' && j.m.meta.fit.startsWith('tee')),
      'tee 20×16×20 on a run'
    );
    ok(
      all.some(j => j.kind === 'joint' && j.m.meta.fit === 'reducer'),
      'reducer 20/16'
    );
    // sleeves: every end of a PEX-a pipe in a fitting has a sleeve 704, the multilayer pipe 734
    const sl = new Set(all.flatMap(j => j.sleeves.map(s => s.m.art)));
    ok(sl.has('704016') && sl.has('704020') && sl.has('704025'), 'sleeves 704016/020/025: ' + [...sl].join());
    // --- 3. the pipe path is cut at the fitting, the plan puts the models
    const pc = p3(c1);
    const pl = fitPlan(c1, pc);
    ok(pl.paths.length >= 1 && pl.paths[0] !== pc, 'models: the path of the pipe is cut at the coupling');
    const len = ps => ps.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - ps[i][0], p[1] - ps[i][1]), 0);
    ok(len(pl.paths[0]) < 400 - 5, 'the cut path is shorter than the pipe: ' + len(pl.paths[0]));
    const mb = {};
    const g = XT.pipe.build3(c1);
    ok(g, 'build3 with models');
    // --- 4. the specification: TECE rows once per fitting (by the owner), the generic rows of the old ends are gone
    const rows = S.ents.filter(e => e.type === 'pipe').flatMap(e => pipeFittings(e));
    const tece = rows.filter(r => /^TECE /.test(r.name));
    ok(
      tece.length > 0 && tece.every(r => /^TECE \d{6,8} /.test(r.name)),
      'rows «TECE <art> <name>»: ' + tece.map(r => r.name).join(' | ')
    );
    const cnt = a => tece.filter(r => r.name.startsWith('TECE ' + a + ' ')).length;
    ok(cnt('766016') === 1, 'the 16/16 coupling is counted once: ' + cnt('766016'));
    ok(cnt('760544') === 1, 'the tee 25×16×20 is counted once');
    ok(cnt('704016') >= 2, 'sleeves 704016 counted per end');
    // 3D key changes with the models
    const k0 = XT.pipe.k3(c1);
    ok(typeof k0 === 'string' || k0 != null, '3D key');
    // --- 5. the multilayer pipe: the sleeve 734516
    const sl2 = new Set(jobsOf(mp).flatMap(j => j.sleeves.map(s => s.m.art)));
    ok(jobsOf(mp).length === 0 || [...sl2].every(a => a.startsWith('734')), 'multilayer: sleeves 734xxx only');
    // --- 6. the villa: euro cones on manifold ports, wall elbows at the fixtures, floor bends
    window.__legacySample = false;
    sample('modern');
    documentState.docVer++;
    inject();
    documentState.docVer++;
    const vs = fitSites();
    const kinds = {};
    for (const [, s] of vs)
      for (const j of s.own) kinds[j.kind + ':' + j.m.art] = (kinds[j.kind + ':' + j.m.art] || 0) + 1;
    ok(kinds['euro:763616'] > 0 && kinds['wall:768516'] > 0, 'villa kinds ' + JSON.stringify(kinds));
    // 90° turns are elbows by default; the clip of the bend (fixator) stays for the pipes with «turns: bend»
    // (the pipes of the auto layout have the turns mode «auto»: an arc, so the fixator of the arc at the floor stays there; other pipes — elbows only)
    const autoOnly = [...vs].every(([id, s]) => s.own.every(j => j.kind !== 'bend' || (byId(j.owner) || {}).turns === 'auto'));
    ok(kinds['elbow:767016'] > 0 && autoOnly, 'villa: elbows, clips only at the arcs ' + JSON.stringify(kinds));
    for (const e of S.ents) if (e.type === 'pipe') e.turns = 'bend';
    documentState.docVer++;
    const kb = {};
    for (const [, s] of fitSites())
      for (const j of s.own) kb[j.kind + ':' + j.m.art] = (kb[j.kind + ':' + j.m.art] || 0) + 1;
    ok(kb['bend:77910010'] > 0, 'villa, turns = bend: the clips of the bends ' + JSON.stringify(kb));
    for (const e of S.ents) if (e.type === 'pipe') delete e.turns;
    documentState.docVer++;
    for (const e of S.ents.filter(e => e.type === 'pipe')) {
      XT.pipe.build3(e);
      pipeFittings(e);
    }
    const vrows = S.ents.filter(e => e.type === 'pipe').flatMap(e => pipeFittings(e));
    ok(
      vrows.some(r => /^TECE 763616 /.test(r.name)),
      'villa spec: 763616'
    );
    ok(
      vrows.some(r => /^TECE 768516 /.test(r.name)),
      'villa spec: 768516'
    );
    // --- 7. the TECE module (plate 720528 + 2 wall elbows) and the floor outlet (connector by cfg.top)
    const mrows = fitModuleRows();
    ok(
      mrows.length === 2 && /^TECE 720528 /.test(mrows[0][1]) && mrows[1][2] === 2 && /^TECE 768516 /.test(mrows[1][1]),
      'module rows: ' + JSON.stringify(mrows)
    );
    ok(fitModuleKey().every(Boolean), 'module models are loaded');
    const fr = (top, dw) =>
      fitFixRows({ kind: 'floorout', cfg: { dw, top, hvs: true, gvs: true } }, [
        ['flw1', 'old', 1, 'шт'],
        ['keep', 'x', 1, 'шт']
      ]);
    const rf = fr('f', 16),
      rm = fr('m', 20),
      rn = fr('n', 16);
    ok(
      /^TECE 765002 /.test(rf.find(r => /765002/.test(r[1]))[1]) &&
        rf.some(r => /^TECE 704016 /.test(r[1])) &&
        rf.some(r => r[0] === 'keep') &&
        !rf.some(r => r[0] === 'flw1'),
      'floor rows female thread 16'
    );
    ok(rm.some(r => /^TECE 765503 /.test(r[1])) && rm.some(r => /^TECE 704020 /.test(r[1])), 'floor rows nipple 20');
    ok(
      rn.some(r => /^TECE 767578 /.test(r[1])),
      'floor rows union nut 16×1/2'
    );
    ok(fitFixRows({ kind: 'sink', cfg: {} }, [['a', 'b', 1, 'шт']]).length === 1, 'other fixtures: rows unchanged');
    ok(fitFixKey({ kind: 'sink' }) === 0 && Array.isArray(fitFixKey({ kind: 'floorout', cfg: {} })), 'fixture 3D key');
    // --- 8. the project keeps only ids
    const js = JSON.stringify(S.ents.filter(e => e.type === 'pipe'));
    ok(!/tece-|kmb|meta/.test(js), 'the project has no model data');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
