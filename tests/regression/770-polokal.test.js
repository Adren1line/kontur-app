// Poloplast POLO-KAL NG (models/src/plumbing/sfit, generator tools/gen-polokal.js, series «sser» of a sewer pipe in plumbing/sewer-fit.js): records of the database
// (14 models, kind in meta.fit, DN by ports, depths), every .kmb ≤ 0.6 MB; the choice of the part by the series and DN: the plug / condensate collector / inspection tee /
// long socket / parallel-inlet tee / corner cross of the library where the record fits, the parametric part otherwise; the pipe is cut at the stop of the port;
// the specification row «Poloplast POLO-KAL NG <art> <name>» does not wait for the file; DN90 only in the series; old projects (no field) are not changed.
(async () => {
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, t, m) => ok(Math.abs(a - b) <= (t || 0.6), m + ': ' + a + ' ≠ ' + b);
    const ROOT = path.join(__dirname, '..', '..');
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const baker = require(path.join(ROOT, 'tools', 'models.js'));
    const built = baker.buildAll();
    const bump = () => {
      documentState.docVer++;
    };
    // --- 1. the database
    const recs = ['02321', '02322', '02324', '02327', '02334', '02342', '02344', '02347', '02357', '02358', '02387', '02826', '02827', '02828'];
    for (const a of recs) {
      const r = libModelInfo('poloplast-' + a);
      ok(r && r.type === 'sfit' && r.section === 'plumbing' && r.brand === 'Poloplast' && r.art === a, 'record ' + a);
      ok(r.meta && r.meta.fit && r.meta.dn && r.meta.c && r.meta.pipe.length === r.ports.filter(p => p.id !== 'thr').length, 'meta of ' + a);
      ok(r.ports.every(p => p.s === 'k' && Math.abs(Math.hypot(...p.dir) - 1) < 0.01), 'ports of ' + a);
      const b = built.models.find(m => m.id === 'poloplast-' + a);
      ok(b && b.file.length <= 600 * 1024, a + ' kmb ≤ 0.6 MB');
    }
    const kinds = {};
    for (const a of recs) kinds[libModelInfo('poloplast-' + a).meta.fit] = (kinds[libModelInfo('poloplast-' + a).meta.fit] || 0) + 1;
    ok(JSON.stringify(kinds) === JSON.stringify({ cap: 4, comp: 1, rev: 3, cond: 3, cross: 2, tee45p: 1 }), 'kinds ' + JSON.stringify(kinds));
    ok(libModelInfo('poloplast-02358').meta.thr === '1/2″' && libModelInfo('poloplast-02358').ports.some(p => p.id === 'thr' && p.d === 15), 'thread ½″');
    const r47 = libModelInfo('poloplast-02347');
    ok(r47.meta.dn.a === 90 && r47.meta.dn.b === 90 && r47.ports.find(p => p.id === 'b').dir[2] === 1, 'rev DN90 ports');
    ok(libModelInfo('poloplast-02826').meta.hand === 1 && libModelInfo('poloplast-02827').meta.hand === -1, 'cross hands');
    ok(libModelInfo('poloplast-02826').meta.dn.y === 50 && libModelInfo('poloplast-02826').meta.dn.x === 90, 'cross DN');
    ok(JSON.stringify(libModelInfo('poloplast-02347')).length < 4000, 'a record has no geometry');
    // --- 2. the choice by the series (the files are not loaded yet: the rows and the trims come from the records)
    const pipe = (d, pts, extra) =>
      addEnt(
        Object.assign(
          {
            type: 'pipe',
            sys: 'k',
            mat: 'ПП малошумный',
            d,
            pts: pts.map(p => Object.assign(P(p[0], p[1]), p[2] != null ? { z: p[2] } : {})),
            z: 100,
            slope: 0,
            layer: 'Канализация'
          },
          extra || {}
        )
      );
    const rowsOf = e => sfitRows(e).map(r => r.name);
    S.ents.length = 0;
    bump();
    // a plug on the free end: pp (default) keeps the parametric part, polokal puts 02322
    const c0 = pipe(50, [
      [0, 0],
      [1000, 0]
    ]);
    bump();
    ok(sfitSer(c0) === 'pp' && rowsOf(c0).includes('Заглушка DN50') && !sfitSites().sites.some(s => s.mdl), 'pp: the parametric plug');
    ok(sfitCols(c0).pipe === SF_COL, 'pp: grey');
    c0.sser = 'polokal';
    bump();
    ok(sfitSer(c0) === 'polokal' && sfitCols(c0).pipe === PK_COL && PK_COL !== SF_COL, 'polokal: colour of the series');
    ok(rowsOf(c0).includes('Poloplast POLO-KAL NG 02322 Заглушка DN50 PKM'), 'plug 02322: ' + rowsOf(c0));
    ok(!rowsOf(c0).includes('Заглушка DN50'), 'no parametric plug row');
    ok(sfitTrim(c0, 0) === 0 && sfitTrim(c0, 1) === 0, 'the plug does not cut the pipe');
    // no record for DN75: the parametric plug named by the series
    const c75 = pipe(75, [
      [0, 500],
      [1000, 500]
    ]);
    c75.sser = 'polokal';
    bump();
    ok(rowsOf(c75).includes('Заглушка DN75') && !sfitInfo(c75).own.some(s => s.mdl), 'DN75: parametric plug');
    // the condensate collector instead of the plug (endfit)
    c0.endfit = 'cond';
    bump();
    ok(rowsOf(c0).includes('Poloplast POLO-KAL NG 02358 Конденсатосборник DN50×½″'), 'collector 02358: ' + rowsOf(c0));
    c75.endfit = 'cond';
    bump();
    ok(rowsOf(c75).includes('Заглушка DN75'), 'DN75: no collector → plug');
    c0.sser = 'pp';
    bump();
    ok(rowsOf(c0).includes('Заглушка DN50'), 'cond on the pp series = plug');
    // --- 3. the inspection tee DN90 (a pipe of the DN not in the common ruler) at the end and at the start
    S.ents.length = 0;
    bump();
    const rv = pipe(90, [
      [0, 0],
      [1500, 0]
    ], { sser: 'polokal', endfit: 'rev' });
    bump();
    ok(rowsOf(rv).includes('Poloplast POLO-KAL NG 02347 Ревизия DN90 PKRE'), 'rev 02347 row: ' + rowsOf(rv));
    near(sfitTrim(rv, 1), 179, 0.2, 'the end pipe stops in the socket b (237.2 − 58.2)');
    near(sfitTrim(rv, 0), 190.2, 0.2, 'the start: the spigot a in the socket of the pipe');
    const M90 = pipeModules(rv);
    near(M90.runs.reduce((s, r) => s + r.L, 0), 1500 - 179 - 190.2, 1, 'the run is shorter by the cuts');
    ok(M90.runs[0].pieces.every(p => [4000, 3000, 2000, 1500, 1000, 750, 500, 250, 150].includes(p.stock)), 'POLO-KAL lengths');
    // the specification of the pipe: name by the series
    const names = [];
    for (const e of S.ents) XT[e.type].spec(e, (s_, k, init) => names.push(init.name));
    ok(names.some(n => /^Труба POLO-KAL NG канализационная DN90×1000$/.test(n)) || names.some(n => /^(Труба|Обрезка из трубы) POLO-KAL NG/.test(n)), 'pipe rows: ' + names.join('|'));
    ok(names.includes('Poloplast POLO-KAL NG 02347 Ревизия DN90 PKRE'), 'spec has the inspection tee (no file loaded)');
    // DN90 in the panel only for the series
    ok(/value="90"/.test(XT.pipe.panel(rv)), 'panel: DN90 in the series');
    const pp50 = pipe(50, [
      [0, 3000],
      [800, 3000]
    ]);
    ok(!/value="90"/.test(XT.pipe.panel(pp50)) && /value="polokal"/.test(XT.pipe.panel(pp50)), 'panel: no DN90 for pp, the series switch');
    ok(!/value="cond"/.test(XT.pipe.panel(pp50)), 'panel: no collector for pp');
    XT.pipe.onSet(rv, 'sser', 'pp');
    ok(rv.d === 110, 'back to pp: DN90 → 110');
    ok(SEW_MIN[90] === 0.02, 'min slope for DN90');
    // --- 4. the long socket (compensation) on a long run
    S.ents.length = 0;
    bump();
    const cp = pipe(110, [
      [0, 0],
      [4000, 0]
    ], { sser: 'polokal', comp: '1' });
    bump();
    const cs = sfitInfo(cp).own.find(s => s.kind === 'comp');
    ok(cs && cs.mdl && cs.mdl.m.art === '02334' && Math.abs(cs.h - 26.5) < 0.1, 'comp 02334, half of the gap 26.5');
    ok(rowsOf(cp).some(n => /^Poloplast POLO-KAL NG 02334 Компенсационный патрубок DN110 PKL/.test(n)), 'comp row: ' + rowsOf(cp));
    ok(sfitSplits(cp, 0).length === 1 && Math.abs(sfitSplits(cp, 0)[0].h - 26.5) < 0.1, 'the run is split by the gap');
    cp.sser = 'pp';
    bump();
    ok(rowsOf(cp).includes('Патрубок компенсационный ПП малошумный DN110') && sfitSplits(cp, 0)[0].h === 150, 'pp: parametric 300 mm sleeve');
    // --- 5. the parallel-inlet tee: spigot A under two sockets B (straight) and C (beside), all DN90
    S.ents.length = 0;
    bump();
    const o = { sser: 'polokal' };
    const tA = pipe(90, [[0, 0], [-1000, 0]], o);
    const tB = pipe(90, [[1000, 0], [0, 0]], o);
    const tC = pipe(90, [[1000, 117], [0, 117]], o);
    // the lone end A has the direction away from B and C; ends B and C come to the point
    bump();
    const tp = sfitSites().sites.filter(s => s.kind === 'teep');
    ok(tp.length === 1 && tp[0].mdl.m.art === '02828' && tp[0].rows[0] === 'Poloplast POLO-KAL NG 02828 Тройник 90×90×45° с параллельными входами PKPA', 'teep site');
    const tr = x => [sfitTrim(x, 0), sfitTrim(x, 1)];
    // A: 126 − 47 = 79 (its end is pts[0]); B and C end at pts[1]: 205 − 126 = 79 and 224.65 − 126 = 98.65
    near(sfitTrim(tA, 0), 79, 0.2, 'A trim');
    near(sfitTrim(tB, 1), 79.1, 0.3, 'B trim');
    near(sfitTrim(tC, 1), 98.8, 0.3, 'C trim');
    // the placement: the tip of the socket c of the model is on the axis of the pipe C
    const xfp = tp[0].mdl.xf;
    const tipC = xfp(116.8, 0, 282.85);
    ok(Math.abs(tipC[1] - 117) < 1.5 && Math.abs(tipC[0] - 156.85) < 1 && Math.abs(tipC[2] - 100) < 1.5, 'tip of C: ' + tipC.map(x => x.toFixed(1)));
    const tipB = xfp(1.7, 0, 263.2);
    ok(Math.abs(tipB[1]) < 2.5 && Math.abs(tipB[0] - 137.2) < 1, 'tip of B: ' + tipB.map(x => x.toFixed(1)));
    const tipA = xfp(0, 0, 0);
    ok(Math.abs(tipA[0] + 126) < 1 && Math.abs(tipA[1]) < 1, 'spigot of A');
    // one owner: every site is counted once
    ok([tA, tB, tC].reduce((s, e) => s + rowsOf(e).filter(n => /02828/.test(n)).length, 0) === 1, 'the tee is counted once');
    // pp: no parallel tee (the ends are not joined)
    for (const e of [tA, tB, tC]) e.sser = 'pp';
    bump();
    ok(!sfitSites().sites.some(s => s.kind === 'teep'), 'pp: no parallel tee');
    // --- 6. the corner cross on a vertical run (DN90 run, branch DN90 at +X, DN50 at +Y / −Y → the hand)
    const cross = sy => {
      S.ents.length = 0;
      bump();
      const q = { sser: 'polokal' };
      pipe(90, [[0, 0, 1200], [0, 0, 200]], q); // upstream: flows into the site (its last point)
      pipe(90, [[0, 0, 200], [0, 0, -800]], q);
      pipe(90, [[1000, 0, 200], [0, 0, 200]], q);
      pipe(50, [[0, sy * 1000, 200], [0, 0, 200]], q);
      bump();
      return sfitSites().sites.filter(s => s.kind === 'ccross');
    };
    let cr = cross(1);
    ok(cr.length === 1 && cr[0].mdl.m.art === '02826', 'cross +Y → 02826: ' + cr.map(s => s.mdl.m.art));
    ok(cr[0].rows[0] === 'Poloplast POLO-KAL NG 02826 Угловая крестовина 90×90×50 87,5°×90° PKEDA', 'cross row ' + cr[0].rows[0]);
    const ex = cr[0].mdl.xf;
    const ty = ex(0, 110.4, 116);
    ok(Math.abs(ty[1] - 110.4) < 1 && Math.abs(ty[0]) < 1, 'tip of the DN50 branch: ' + ty.map(x => x.toFixed(1)));
    const tx = ex(118.61, 0, 118.69);
    ok(Math.abs(tx[0] - 118.61) < 1 && Math.abs(tx[1]) < 1, 'tip of the DN90 branch: ' + tx.map(x => x.toFixed(1)));
    const ids = S.ents.filter(e => e.type === 'pipe');
    // the cuts: the run above 173 − 114.75 = 58.25, the run below 67.75, the branches 60.5 and 61.5
    near(sfitTrim(ids[0], 1), 58.25, 0.3, 'run above');
    near(sfitTrim(ids[1], 0), 67.75, 0.3, 'run below');
    near(sfitTrim(ids[2], 1), 60.5, 0.5, 'branch x');
    near(sfitTrim(ids[3], 1), 61.5, 0.3, 'branch y');
    cr = cross(-1);
    ok(cr.length === 1 && cr[0].mdl.m.art === '02827', 'cross −Y → 02827 (the mirror): ' + cr.map(s => s.mdl.m.art));
    // the old series: the same junction is "no cross" as before
    for (const e of S.ents) e.sser = undefined;
    bump();
    ok(!sfitSites().sites.some(s => s.kind === 'ccross') && sfitSites().sites.some(s => s.bad), 'pp: no corner cross');
    // --- 7. the files are loaded: the model is drawn instead of the parametric part, the 3D key changes, the project keeps ids only
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    S.ents.length = 0;
    bump();
    const rv2 = pipe(110, [[0, 0], [1500, 0]], { sser: 'polokal', endfit: 'rev' });
    bump();
    const k0 = JSON.stringify(XT.pipe.k3(rv2));
    XT.pipe.build3(rv2);
    for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    bump();
    const k1 = JSON.stringify(XT.pipe.k3(rv2));
    ok(k0 !== k1, 'the 3D key changes when the model is ready');
    const g = XT.pipe.build3(rv2);
    ok(g, 'build3 with the model');
    ok(!/poloplast|kmb|meta/.test(JSON.stringify(S.ents)), 'the project keeps only the series field');
    // the pipe of the series colour is not the grey of the pp
    ok(sfitCols(rv2).fit !== SF_FIT, 'fittings colour');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
