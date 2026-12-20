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
    const recs = [
      '02321',
      '02322',
      '02324',
      '02327',
      '02334',
      '02342',
      '02344',
      '02347',
      '02357',
      '02358',
      '02387',
      '02826',
      '02827',
      '02828'
    ];
    for (const a of recs) {
      const r = libModelInfo('poloplast-' + a);
      ok(r && r.type === 'sfit' && r.section === 'plumbing' && r.brand === 'Poloplast' && r.art === a, 'record ' + a);
      ok(
        r.meta &&
          r.meta.fit &&
          r.meta.dn &&
          r.meta.c &&
          r.meta.pipe.length === r.ports.filter(p => p.id !== 'thr').length,
        'meta of ' + a
      );
      ok(
        r.ports.every(p => p.s === 'k' && Math.abs(Math.hypot(...p.dir) - 1) < 0.01),
        'ports of ' + a
      );
      const b = built.models.find(m => m.id === 'poloplast-' + a);
      ok(b && b.file.length <= 600 * 1024, a + ' kmb ≤ 0.6 MB');
    }
    const kinds = {};
    for (const a of recs)
      kinds[libModelInfo('poloplast-' + a).meta.fit] = (kinds[libModelInfo('poloplast-' + a).meta.fit] || 0) + 1;
    ok(
      JSON.stringify(kinds) === JSON.stringify({ cap: 4, comp: 1, rev: 3, cond: 3, cross: 2, tee45p: 1 }),
      'kinds ' + JSON.stringify(kinds)
    );
    ok(
      libModelInfo('poloplast-02358').meta.thr === '1/2″' &&
        libModelInfo('poloplast-02358').ports.some(p => p.id === 'thr' && p.d === 15),
      'thread ½″'
    );
    const r47 = libModelInfo('poloplast-02347');
    ok(
      r47.meta.dn.a === 90 && r47.meta.dn.b === 90 && r47.ports.find(p => p.id === 'b').dir[2] === 1,
      'rev DN90 ports'
    );
    ok(
      libModelInfo('poloplast-02826').meta.hand === 1 && libModelInfo('poloplast-02827').meta.hand === -1,
      'cross hands'
    );
    ok(
      libModelInfo('poloplast-02826').meta.dn.y === 50 && libModelInfo('poloplast-02826').meta.dn.x === 90,
      'cross DN'
    );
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
            // the fixing is chosen by the surfaces (a pipe on the floor has no clamps); here the clamps are asked for
            sat: 'ceil',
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
    ok(
      sfitSer(c0) === 'pp' && rowsOf(c0).includes('Заглушка DN50') && !sfitSites().sites.some(s => s.mdl),
      'pp: the parametric plug'
    );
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
    const rv = pipe(
      90,
      [
        [0, 0],
        [1500, 0]
      ],
      { sser: 'polokal', endfit: 'rev' }
    );
    bump();
    ok(rowsOf(rv).includes('Poloplast POLO-KAL NG 02347 Ревизия DN90 PKRE'), 'rev 02347 row: ' + rowsOf(rv));
    near(sfitTrim(rv, 1), 179, 0.2, 'the end pipe stops in the socket b (237.2 − 58.2)');
    near(sfitTrim(rv, 0), 190.2, 0.2, 'the start: the spigot a in the socket of the pipe');
    const M90 = pipeModules(rv);
    near(
      M90.runs.reduce((s, r) => s + r.L, 0),
      1500 - 179 - 190.2,
      1,
      'the run is shorter by the cuts'
    );
    ok(
      M90.runs[0].pieces.every(p => [4000, 3000, 2000, 1500, 1000, 750, 500, 250, 150].includes(p.stock)),
      'POLO-KAL lengths'
    );
    // the specification of the pipe: name by the series
    const names = [];
    for (const e of S.ents) XT[e.type].spec(e, (s_, k, init) => names.push(init.name));
    ok(
      names.some(n => /^(Обрезка из трубы )?Poloplast POLO-KAL NG \d{5} Труба DN90 × \d+ с раструбом PKEM$/.test(n)),
      'pipe rows: ' + names.join('|')
    );
    ok(names.includes('Poloplast POLO-KAL NG 02347 Ревизия DN90 PKRE'), 'spec has the inspection tee (no file loaded)');
    // DN90 in the panel only for the series
    ok(/value="90"/.test(XT.pipe.panel(rv)), 'panel: DN90 in the series');
    const pp50 = pipe(50, [
      [0, 3000],
      [800, 3000]
    ]);
    ok(
      !/value="90"/.test(XT.pipe.panel(pp50)) && /value="polokal"/.test(XT.pipe.panel(pp50)),
      'panel: no DN90 for pp, the series switch'
    );
    ok(!/value="cond"/.test(XT.pipe.panel(pp50)), 'panel: no collector for pp');
    XT.pipe.onSet(rv, 'sser', 'pp');
    ok(rv.d === 110, 'back to pp: DN90 → 110');
    // the least slope is the rule 1/D of СП 30.13330.2020, 19.1 for every DN (the table SEW_MIN with 0,02 for DN90 is gone: the owner's decision)
    ok(Math.abs(sewSlopeMin(90) - 1 / 90) < 1e-12, 'min slope for DN90: 1/90');
    // --- 4. the long socket (compensation) on a long run
    S.ents.length = 0;
    bump();
    const cp = pipe(
      110,
      [
        [0, 0],
        [4000, 0]
      ],
      { sser: 'polokal', comp: '1' }
    );
    bump();
    const cs = sfitInfo(cp).own.find(s => s.kind === 'comp');
    ok(cs && cs.mdl && cs.mdl.m.art === '02334' && Math.abs(cs.h - 26.5) < 0.1, 'comp 02334, half of the gap 26.5');
    ok(
      rowsOf(cp).some(n => /^Poloplast POLO-KAL NG 02334 Компенсационный патрубок DN110 PKL/.test(n)),
      'comp row: ' + rowsOf(cp)
    );
    ok(sfitSplits(cp, 0).length === 1 && Math.abs(sfitSplits(cp, 0)[0].h - 26.5) < 0.1, 'the run is split by the gap');
    cp.sser = 'pp';
    bump();
    ok(
      rowsOf(cp).includes('Патрубок компенсационный ПП малошумный DN110') && sfitSplits(cp, 0)[0].h === 150,
      'pp: parametric 300 mm sleeve'
    );
    // --- 5. the parallel-inlet tee: spigot A under two sockets B (straight) and C (beside), all DN90
    S.ents.length = 0;
    bump();
    const o = { sser: 'polokal' };
    const tA = pipe(
      90,
      [
        [0, 0],
        [-1000, 0]
      ],
      o
    );
    const tB = pipe(
      90,
      [
        [1000, 0],
        [0, 0]
      ],
      o
    );
    const tC = pipe(
      90,
      [
        [1000, 117],
        [0, 117]
      ],
      o
    );
    // the lone end A has the direction away from B and C; ends B and C come to the point
    bump();
    const tp = sfitSites().sites.filter(s => s.kind === 'teep');
    ok(
      tp.length === 1 &&
        tp[0].mdl.m.art === '02828' &&
        tp[0].rows[0] === 'Poloplast POLO-KAL NG 02828 Тройник 90×90×45° с параллельными входами PKPA',
      'teep site'
    );
    const tr = x => [sfitTrim(x, 0), sfitTrim(x, 1)];
    // A: 126 − 47 = 79 (its end is pts[0]); B and C end at pts[1]: 205 − 126 = 79 and 224.65 − 126 = 98.65
    near(sfitTrim(tA, 0), 79, 0.2, 'A trim');
    near(sfitTrim(tB, 1), 79.1, 0.3, 'B trim');
    near(sfitTrim(tC, 1), 98.8, 0.3, 'C trim');
    // the placement: the tip of the socket c of the model is on the axis of the pipe C
    const xfp = tp[0].mdl.xf;
    const tipC = xfp(116.8, 0, 282.85);
    ok(
      Math.abs(tipC[1] - 117) < 1.5 && Math.abs(tipC[0] - 156.85) < 1 && Math.abs(tipC[2] - 100) < 1.5,
      'tip of C: ' + tipC.map(x => x.toFixed(1))
    );
    const tipB = xfp(1.7, 0, 263.2);
    ok(Math.abs(tipB[1]) < 2.5 && Math.abs(tipB[0] - 137.2) < 1, 'tip of B: ' + tipB.map(x => x.toFixed(1)));
    const tipA = xfp(0, 0, 0);
    ok(Math.abs(tipA[0] + 126) < 1 && Math.abs(tipA[1]) < 1, 'spigot of A');
    // one owner: every site is counted once
    ok(
      [tA, tB, tC].reduce((s, e) => s + rowsOf(e).filter(n => /02828/.test(n)).length, 0) === 1,
      'the tee is counted once'
    );
    // pp: no parallel tee (the ends are not joined)
    for (const e of [tA, tB, tC]) e.sser = 'pp';
    bump();
    ok(!sfitSites().sites.some(s => s.kind === 'teep'), 'pp: no parallel tee');
    // --- 6. the corner cross on a vertical run (DN90 run, branch DN90 at +X, DN50 at +Y / −Y → the hand)
    const cross = sy => {
      S.ents.length = 0;
      bump();
      const q = { sser: 'polokal' };
      pipe(
        90,
        [
          [0, 0, 1200],
          [0, 0, 200]
        ],
        q
      ); // upstream: flows into the site (its last point)
      pipe(
        90,
        [
          [0, 0, 200],
          [0, 0, -800]
        ],
        q
      );
      pipe(
        90,
        [
          [1000, 0, 200],
          [0, 0, 200]
        ],
        q
      );
      pipe(
        50,
        [
          [0, sy * 1000, 200],
          [0, 0, 200]
        ],
        q
      );
      bump();
      return sfitSites().sites.filter(s => s.kind === 'ccross');
    };
    let cr = cross(1);
    ok(cr.length === 1 && cr[0].mdl.m.art === '02826', 'cross +Y → 02826: ' + cr.map(s => s.mdl.m.art));
    ok(
      cr[0].rows[0] === 'Poloplast POLO-KAL NG 02826 Угловая крестовина 90×90×50 87,5°×90° PKEDA',
      'cross row ' + cr[0].rows[0]
    );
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
    const rv2 = pipe(
      110,
      [
        [0, 0],
        [1500, 0]
      ],
      { sser: 'polokal', endfit: 'rev' }
    );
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

    // =========================== POLO-KAL NG, the full range (pk2): elbows, tees, crosses, reducers, couplings, pipes, clamps, ASV ===========================
    const lib = libModelsOf('plumbing', 'sfit', 'Poloplast');
    const recsOf = fit => lib.filter(m => m.meta && m.meta.fit === fit);
    // --- 8. the database: every new record (articles by the upload), the kinds, the ports and the sizes
    const cnt = {};
    for (const m of lib) cnt[m.meta.fit] = (cnt[m.meta.fit] || 0) + 1;
    const want = {
      cap: 4,
      comp: 1,
      rev: 3,
      cond: 3,
      cross: 5,
      tee45p: 2,
      coupling: 4,
      tee: 18,
      reducer: 4,
      elbow: 20,
      pipe: 34,
      clip: 5,
      asv: 4,
      plate: 1,
      iso: 1
    };
    ok(
      Object.keys(want).every(k => cnt[k] === want[k]) && Object.keys(cnt).length === Object.keys(want).length,
      'kinds ' + JSON.stringify(cnt)
    );
    ok(lib.length === 109, 'records: ' + lib.length);
    for (const m of lib) {
      const b = built.models.find(x => x.id === m.id);
      ok(b && b.file.length <= 600 * 1024, m.id + ' kmb ≤ 0.6 MB');
      ok(
        m.ports.every(p => p.s === 'k' && Math.abs(Math.hypot(...p.dir) - 1) < 0.01),
        'ports of ' + m.id
      );
      for (const q of m.meta.pipe || []) ok(q.kind === 'sock' || q.kind === 'spig', 'port kind ' + m.id);
    }
    // the elbows: 4 DN × 5 angles; the tees: DN of the run and of the branch × the angle; the pipes: stock lengths by DN (4000 for DN90 / DN110)
    ok(
      [40, 50, 90, 110].every(d =>
        [15, 30, 45, 67.5, 87.5].every(
          a => recsOf('elbow').filter(m => m.meta.dn.a === d && m.meta.ang === a).length === 1
        )
      ),
      'elbows 4×5'
    );
    const pl = d =>
      recsOf('pipe')
        .filter(m => m.meta.dn.b === d)
        .map(m => m.meta.len)
        .sort((a, b) => b - a);
    ok(pl(110)[0] === 4000 && pl(90)[0] === 4000 && pl(50)[0] === 3000 && pl(40)[0] === 3000, 'pipe lengths by DN');
    ok(pl(40).length === 8 && pl(50).length === 8 && pl(90).length === 9 && pl(110).length === 9, 'pipe counts');
    const pk0 = recsOf('pipe').find(m => m.meta.dn.b === 110 && m.meta.len === 4000);
    ok(
      pk0.meta.ext === 78 && pk0.meta.pipe[0].stop === 67 && pk0.name.includes('DN110') && /PKEM/.test(pk0.name),
      'pipe record DN110 4000: ' + pk0.name
    );
    // a port of a pipe: the end of the socket (z = the socket length of the model: the body is not stored)
    ok(Math.abs(pk0.ports.find(p => p.id === 'b').p[2] - 78) < 0.1, 'socket of the pipe: the mouth at ext');
    ok(
      recsOf('clip').every(m => m.meta.rings && m.meta.up[1] === -1),
      'clips: rings, up'
    );
    ok(
      recsOf('asv')
        .map(m => m.meta.d)
        .sort((a, b) => a - b)
        .join() === '40,50,90,110',
      'ASV by DN'
    );
    // --- 9. elbows PKB: a turn by a standard angle takes the elbow of the DN and the angle, the ports lie on the axes of the two pipes
    const portTip = (s, id) => {
      const q = pkPort(s.mdl.m, id);
      return s.mdl.xf(...q.p);
    };
    /** Do the ports of the model of the site lie on the axes of the legs (an angle ≤ tol between the port and the nearest leg). */
    const aligned = (s, tol, who) => {
      for (const q of s.mdl.m.ports) {
        const t = portTip(s, q.id);
        const v = [t[0] - s.c[0], t[1] - s.c[1], t[2] - s.c[2]];
        const lv = Math.hypot(...v);
        const best = Math.min(
          ...s.legs.map(
            l =>
              (Math.acos(Math.max(-1, Math.min(1, (v[0] * l.dir[0] + v[1] * l.dir[1] + v[2] * l.dir[2]) / lv))) * 180) /
              Math.PI
          )
        );
        ok(best <= tol, who + ': port ' + q.id + ' off the axes by ' + best.toFixed(1) + '°');
      }
    };
    for (const d of [40, 50, 90, 110])
      for (const a of [15, 30, 45, 67.5, 87.5]) {
        S.ents.length = 0;
        bump();
        const r = (a * Math.PI) / 180;
        const A = pipe(
          d,
          [
            [-1200, 0],
            [0, 0]
          ],
          o
        );
        const B = pipe(
          d,
          [
            [0, 0],
            [1200 * Math.cos(r), 1200 * Math.sin(r)]
          ],
          o
        );
        bump();
        const st = sfitSites().sites.filter(s => s.kind === 'elbow');
        ok(st.length === 1 && !st[0].bad, `elbow ${d}×${a}: one site`);
        const rec = recsOf('elbow').find(m => m.meta.dn.a === d && m.meta.ang === a);
        ok(st[0].ch.mdl && st[0].ch.parts[0].m.id === rec.id, `elbow ${d}×${a}: the record ${rec.id}`);
        ok(
          st[0].rows.length === 1 && st[0].rows[0] === `Poloplast POLO-KAL NG ${rec.art} ${rec.name}`,
          `elbow ${d}×${a}: row ${st[0].rows}`
        );
        // the cuts: the entry (the socket b) and the exit (the spigot a) are different
        ok(
          sfitTrim(A, 1) === Math.round(st[0].ch.occI) && sfitTrim(B, 0) === Math.round(st[0].ch.occO),
          `elbow ${d}×${a}: cuts`
        );
        ok(sfitEndNeed(A, 1).need === 'spig' && sfitEndNeed(B, 0).need === 'sock', `elbow ${d}×${a}: needs`);
        // the pipe ends sit on the stop points of the ports: the point of the pipe A is the stop point of the socket b
        ok(Math.abs(st[0].c[2] - pipeZ(A)[1]) < 1, 'elbow z');
        // the pp series is not changed: no model
        A.sser = 'pp';
        B.sser = 'pp';
        bump();
        ok(
          !sfitSites().sites.some(s => s.ch && s.ch.mdl) &&
            sfitSites().sites.find(s => s.kind === 'elbow').rows[0] ===
              `Отвод ПП малошумный DN${d} ${String(a).replace('.', ',')}°`,
          `pp elbow ${d}×${a}: parametric ${JSON.stringify(sfitSites().sites.map(s => s.rows))}`
        );
      }
    // an elbow of the bend inside a pipe: 90° = two 45° with no insert (the spigot of the first stands in the socket of the next), the pipes end at the stop points
    S.ents.length = 0;
    bump();
    const bd = pipe(
      50,
      [
        [0, 0],
        [1000, 0],
        [1000, 1000]
      ],
      o
    );
    bump();
    const vb = pipeModules(bd).verts[0];
    ok(
      vb.ch.mdl && vb.els.join() === '45,45' && vb.occI !== vb.occO,
      'bend 2×45: asymmetric legs ' + vb.occI + ' / ' + vb.occO
    );
    ok(
      vb.ch.parts.filter(p => p.k === 'i').every(p => p.direct),
      'bend: direct joint'
    );
    const bm = pipeModules(bd).runs;
    near(bm[0].L, 1000 - vb.occI, 1, 'the first run ends at the socket stop of the bend');
    near(bm[1].L, 1000 - vb.occO, 1, 'the second run starts at the spigot of the bend');
    ok(bm[0].nd1.need === 'spig' && bm[1].nd0.need === 'sock', 'bend: needs of the runs');
    const spec1 = [];
    XT.pipe.spec(bd, (s_, k, init, f) => {
      const r = { q: 0, ids: [] };
      f && f(r);
      {
        const x = spec1.find(y => y[0] === init.name);
        if (x) x[1] += r.q;
        else spec1.push([init.name, r.q]);
      }
    });
    ok(
      spec1.filter(x => /02122 Отвод DN50 45° PKB$/.test(x[0])).reduce((a, b) => a + b[1], 0) === 2,
      'two elbows 02122 in the spec: ' + JSON.stringify(spec1)
    );
    // --- 10. tees PKEA by DN of the run, of the branch and the angle (the host run is cut asymmetrically by the model)
    const teeAt = (dr, db, ang, extra) => {
      S.ents.length = 0;
      bump();
      const r = (ang * Math.PI) / 180;
      const H = pipe(
        dr,
        [
          [-2000, 0],
          [2000, 0]
        ],
        extra || o
      );
      const Bp = pipe(
        db,
        [
          [-Math.cos(r) * 1500, Math.sin(r) * 1500],
          [0, 0]
        ],
        extra || o
      );
      bump();
      return { H, Bp, st: sfitSites().sites.filter(s => s.kind === 'tee') };
    };
    let nt = 0;
    for (const m of recsOf('tee')) {
      const { H, Bp, st } = teeAt(m.meta.dn.t, m.meta.dn.b, m.meta.ang);
      ok(
        st.length === 1 && st[0].mdl && st[0].mdl.m.id === m.id,
        `tee ${m.art}: chosen ${st.map(s => s.mdl && s.mdl.m.art)}`
      );
      ok(st[0].rows[0] === `Poloplast POLO-KAL NG ${m.art} ${m.name}` && !st[0].bad, `tee ${m.art}: row`);
      aligned(st[0], 3.5, 'tee ' + m.art);
      const sp = sfitSplits(H, 0)[0];
      ok(
        sp && sp.lo >= 0 && sp.hi >= 0 && sp.lo + sp.hi > 0 && sp.nLo && sp.nHi && sp.nLo.need !== sp.nHi.need,
        'tee ' +
          m.art +
          ': the host is cut by the legs of the model ' +
          JSON.stringify([
            sp && [sp.lo, sp.hi, sp.nLo, sp.nHi],
            st[0].host,
            st[0].legs.map(l => [l.i, l.host, l.dir.map(x => Math.round(x * 100))])
          ])
      );
      // the socket t is at the acute angle to the branch (the upstream leg of the host: the lower one); the spigot a on the other side
      ok(
        sp.nLo.need === 'spig' && sp.nHi.need === 'sock',
        `tee ${m.art}: the socket t is the upstream leg (${sp.nLo.need}/${sp.nHi.need})`
      );
      ok(
        sfitEndNeed(Bp, 1).need === 'spig' && Math.abs(sfitTrim(Bp, 1) - Math.round(pkTrim(m, 'b'))) <= 1,
        `tee ${m.art}: branch cut`
      );
      nt++;
    }
    ok(nt === 18, 'all 18 tees checked');
    // no record for these DN: the parametric tee, the name as before
    let tf = teeAt(110, 90, 45);
    ok(
      tf.st[0] && !tf.st[0].mdl && tf.st[0].rows[0] === 'Тройник POLO-KAL NG DN110×90 45°',
      'tee 110×90: parametric ' + (tf.st[0] && tf.st[0].rows)
    );
    tf = teeAt(110, 110, 30);
    ok(tf.st[0] && tf.st[0].bad, 'tee 30°: no tee');
    tf = teeAt(110, 50, 45, {});
    ok(!tf.st[0].mdl && tf.st[0].rows[0] === 'Тройник ПП малошумный DN110×50 45°', 'pp tee');
    // 67,5° exists only in the series
    tf = teeAt(110, 110, 67.5, {});
    ok(tf.st[0].bad, 'pp: no 67.5° tee');
    // --- 11. crosses: ×90° corner (both hands from one record at equal DN), ×180°, the angled 110×110×50
    const cross4 = (dr, dx, dy, sy) => {
      S.ents.length = 0;
      bump();
      pipe(
        dr,
        [
          [0, 0, 1200],
          [0, 0, 200]
        ],
        o
      );
      pipe(
        dr,
        [
          [0, 0, 200],
          [0, 0, -800]
        ],
        o
      );
      pipe(
        dx,
        [
          [1000, 0, 200],
          [0, 0, 200]
        ],
        o
      );
      pipe(
        dy,
        [
          [0, sy * 1000, 200],
          [0, 0, 200]
        ],
        o
      );
      bump();
      return sfitSites().sites.filter(s => s.kind === 'ccross' || s.kind === 'cross' || s.bad);
    };
    for (const sy of [1, -1]) {
      const c = cross4(110, 110, 110, sy);
      ok(
        c.length === 1 && c[0].kind === 'ccross' && c[0].mdl.m.art === '02275',
        `cross 110 ×90°, side ${sy}: 02275 ${c.map(s => s.mdl && s.mdl.m.art)}`
      );
      aligned(c[0], 5, 'cross 02275');
      ok(c[0].legTrim.length === 4 && c[0].legTrim.every(x => x[1] > 0), 'cross cuts');
    }
    const c91 = [1, -1].map(sy => cross4(110, 110, 50, sy)[0]);
    ok(
      c91.filter(s => s.kind === 'ccross' && s.mdl.m.art === '02291').length === 1 &&
        c91.filter(s => s.bad).length === 1,
      'cross 110×110×50: one hand has the record 02291, the other has not: ' + c91.map(s => s.kind + (s.bad || ''))
    );
    const c91ok = c91.find(s => s.kind === 'ccross');
    ok(c91ok.rows[0] === 'Poloplast POLO-KAL NG 02291 ' + lib.find(m => m.art === '02291').name, 'cross 02291 row');
    aligned(c91ok, 5, 'cross 02291');
    // ×180°: a run and two opposite branches
    S.ents.length = 0;
    bump();
    pipe(
      110,
      [
        [-1000, 0],
        [0, 0]
      ],
      o
    );
    pipe(
      110,
      [
        [0, 0],
        [1000, 0]
      ],
      o
    );
    pipe(
      110,
      [
        [0, -1000],
        [0, 0]
      ],
      o
    );
    pipe(
      110,
      [
        [0, 1000],
        [0, 0]
      ],
      o
    );
    bump();
    const cx = sfitSites().sites.filter(s => s.kind === 'cross');
    ok(
      cx.length === 1 && cx[0].mdl && cx[0].mdl.m.art === '02267' && !cx[0].bad,
      'cross ×180° → 02267: ' + cx.map(s => s.mdl && s.mdl.m.art + s.bad)
    );
    ok(cx[0].rows[0] === 'Poloplast POLO-KAL NG 02267 ' + lib.find(m => m.art === '02267').name, 'cross 02267 row');
    aligned(cx[0], 3.5, 'cross 02267');
    ok(
      S.ents
        .filter(e => e.type === 'pipe')
        .every(e => (sfitEndNeed(e, e.pts.length - 1) && sfitTrim(e, e.pts.length - 1) > 0) || sfitEndNeed(e, 0)),
      'cross ×180: every leg has its cut'
    );
    // other DN: the parametric cross as before
    S.ents.length = 0;
    bump();
    pipe(
      50,
      [
        [-1000, 0],
        [0, 0]
      ],
      o
    );
    pipe(
      50,
      [
        [0, 0],
        [1000, 0]
      ],
      o
    );
    pipe(
      50,
      [
        [0, -1000],
        [0, 0]
      ],
      o
    );
    pipe(
      50,
      [
        [0, 1000],
        [0, 0]
      ],
      o
    );
    bump();
    ok(
      sfitSites().sites.filter(s => s.kind === 'cross' && !s.mdl && s.rows[0] === 'Крестовина POLO-KAL NG DN50 87,5°')
        .length === 1,
      'cross DN50 ×180: no record, parametric'
    );
    // --- 12. reducers (eccentric, as the maker made them): the short one (PKRK) where it exists, the long one (PKR) otherwise; the small pipe is lifted onto the axis of the port b
    const redAt = (a, b, ex) => {
      S.ents.length = 0;
      bump();
      const A = pipe(
        a,
        [
          [-1000, 0],
          [0, 0]
        ],
        ex || o
      );
      const B = pipe(
        b,
        [
          [0, 0],
          [1000, 0]
        ],
        ex || o
      );
      bump();
      return { A, B, st: sfitSites().sites.filter(s => s.kind === 'reducer') };
    };
    const redExp = {
      '110x90': ['02290', true, 7.3],
      '90x50': ['02292', true, 17.8],
      '110x50': ['02284', false, 30],
      '50x40': ['02282', false, 5]
    };
    const vsub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    const vlen = v => Math.hypot(...v);
    /** The checks of one eccentric reducer: the model, the rows, the ports on the axes shifted by e, the pipe lift, the bottoms (lotok), the stops. */
    const redCheck = (A, B, st, k, art, sh, ecc, tag) => {
      ok(
        st.length === 1 && st[0].mdl && st[0].mdl.m.art === art && st[0].mdl.m.meta.short === sh,
        `reducer ${k}${tag}: ${art} ${st.map(s => s.mdl && s.mdl.m.art)}`
      );
      const s0 = st[0],
        m = s0.mdl.m;
      ok(
        m.meta.ecc === ecc &&
          m.meta.eccDir.join() === '0,0,1' &&
          pkPort(m, 'b').p[2] === ecc &&
          pkPort(m, 'a').p[2] === 0,
        `reducer ${k}: the model is eccentric (ecc ${m.meta.ecc})`
      );
      ok(s0.rows[0] === 'Poloplast POLO-KAL NG ' + art + ' ' + m.name, 'reducer row');
      const big = A.d > B.d ? A : B,
        sm = big === A ? B : A;
      const ib = big === A ? A.pts.length - 1 : 0,
        is = sm === A ? A.pts.length - 1 : 0;
      ok(sfitEndNeed(big, ib).need === 'sock' && sfitEndNeed(sm, is).need === 'spig', 'reducer needs');
      ok(s0.owner === big.id, 'the big pipe owns the reducer');
      // the ports: a on the axis of the big pipe, b parallel to it and offset by e (down: the flat side of the model is the bottom)
      const tA = s0.mdl.xf(...pkPort(m, 'a').p),
        tB = s0.mdl.xf(...pkPort(m, 'b').p);
      const dB = vsub(s0.mdl.xf(...pkPort(m, 'b').p.map((x, i) => x + pkPort(m, 'b').dir[i])), tB);
      const off = vsub(tB, tA);
      const al = off[0] * dB[0] + off[1] * dB[1] + off[2] * dB[2];
      const perp = [off[0] - dB[0] * al, off[1] - dB[1] * al, off[2] - dB[2] * al];
      near(vlen(perp), ecc, 0.05, `reducer ${k}${tag}: the axes of the ends are ${ecc} mm apart`);
      near(perp[2], -ecc, 0.05, `reducer ${k}${tag}: the small axis is lower`);
      near(Math.hypot(perp[0], perp[1]), 0, 0.05, 'reducer: the offset is vertical');
      const lf = sfitLift(sm);
      ok(
        vlen(vsub(lf, perp)) < 0.05 && vlen(sfitLift(big)) === 0,
        `reducer ${k}${tag}: the lift of the small pipe ${lf} = the offset of the port ${perp}`
      );
      // the small pipe stands on the axis of the port b: the distance of the tip to its shifted axis and the angle
      const z0 = 100;
      const q0 = [sm.pts[0].x + lf[0], sm.pts[0].y + lf[1], z0 + lf[2]],
        q1 = [sm.pts[1].x + lf[0], sm.pts[1].y + lf[1], z0 + lf[2]];
      const ax = vsub(q1, q0),
        la = vlen(ax);
      const tt = vsub(tB, q0),
        pr = (tt[0] * ax[0] + tt[1] * ax[1] + tt[2] * ax[2]) / la;
      near(
        vlen([tt[0] - (ax[0] * pr) / la, tt[1] - (ax[1] * pr) / la, tt[2] - (ax[2] * pr) / la]),
        0,
        0.5,
        `reducer ${k}${tag}: the pipe is coaxial with the port b`
      );
      near(
        (Math.acos(Math.abs(dB[0] * ax[0] + dB[1] * ax[1] + dB[2] * ax[2]) / la / vlen(dB)) * 180) / Math.PI,
        0,
        1,
        'reducer: the angle of the pipe and the port'
      );
      // the stop: the cut end of the small pipe sits on the stop point of the socket
      const ls = s0.legs.find(l => l.e === sm);
      const trim = sfitTrim(sm, is);
      const endP = [
        s0.c[0] + ls.dir[0] * trim + lf[0],
        s0.c[1] + ls.dir[1] * trim + lf[1],
        s0.c[2] + ls.dir[2] * trim + lf[2]
      ];
      const stopP = [
        tB[0] - dB[0] * pkPort(m, 'b').stop,
        tB[1] - dB[1] * pkPort(m, 'b').stop,
        tB[2] - dB[2] * pkPort(m, 'b').stop
      ];
      near(trim, pkTrim(m, 'b'), 0.6, `reducer ${k}${tag}: the cut of the small pipe is that of the record`);
      // where the vertex c is beyond the stop point (the short PKRK) the cut is 0 and the pipe is not pushed further than the vertex (as before the lift)
      if (pkTrim(m, 'b') > 0)
        near(vlen(vsub(endP, stopP)), 0, 0.6, `reducer ${k}${tag}: the pipe stops at the stop of the socket`);
      // the bottoms: the axis of the small pipe is lower than that of the big one by e, so the bottoms differ by e − (D − d)/2 (0 where the model is exactly flush: PKR; the short PKRK of the maker are 2.2 / 2.7 mm off)
      const lotok = (z, d) => z - d / 2;
      const dl = lotok(100, big.d) - lotok(100 + lf[2], sm.d);
      near(dl, ecc - (big.d - sm.d) / 2, 0.05, 'reducer: the bottoms');
      near(
        dl,
        0,
        sh ? 2.8 : 0.05,
        `reducer ${k}${tag}: the bottom of the small pipe is on the line of the big one (${dl.toFixed(2)})`
      );
    };
    for (const [k, [art, sh, ecc]] of Object.entries(redExp)) {
      const [a, b] = k.split('x').map(Number);
      for (const flip of [false, true]) {
        const { A, B, st } = flip ? redAt(b, a) : redAt(a, b);
        redCheck(A, B, st, k, art, sh, ecc, flip ? ' flipped' : '');
      }
      // «top» of the pipe: the flat side is up; «axis»: the parametric concentric reducer, no lift
      const t = redAt(a, b, { sser: 'polokal', sred: 'top' });
      near(sfitLift(t.B)[2], ecc, 0.05, `reducer ${k}: top flush lifts the small pipe up`);
      const x = redAt(a, b, { sser: 'polokal', sred: 'axis' });
      ok(
        x.st.length === 1 && !x.st[0].mdl && vlen(sfitLift(x.B)) === 0,
        `reducer ${k}: axis → the parametric reducer, no lift`
      );
      // a pp pipe: as before
      const pp = redAt(a, b, { sser: 'pp' });
      ok(pp.st.length === 1 && !pp.st[0].mdl && vlen(sfitLift(pp.B)) === 0, `reducer ${k}: pp unchanged`);
    }
    // the chain «110 → reducer → 50 → elbow → pipe»: the pipes behind the reducer stand on the lifted axis, the elbow joins the two lifted pipes, the checks are quiet, the rows are the same
    for (const [d1, d2, art, ecc] of [
      [110, 50, '02284', 30],
      [90, 50, '02292', 17.8],
      [110, 90, '02290', 7.3],
      [50, 40, '02282', 5]
    ]) {
      S.ents.length = 0;
      bump();
      const sl = { slope: 0.02 };
      const A = pipe(
        d1,
        [
          [-1000, 0, 140],
          [0, 0, 120]
        ],
        { ...o, ...sl }
      );
      const B = pipe(
        d2,
        [
          [0, 0, 120],
          [1000, 0, 100]
        ],
        { ...o, slope: 0.02 }
      );
      const C = pipe(
        d2,
        [
          [1000, 0, 100],
          [1000, 1000, 80]
        ],
        { ...o, slope: 0.02 }
      );
      bump();
      const sites = sfitSites().sites;
      const rd = sites.filter(s => s.kind === 'reducer'),
        el = sites.filter(s => s.kind === 'elbow');
      ok(
        rd.length === 1 && rd[0].mdl && rd[0].mdl.m.art === art && el.length === 1 && el[0].ch.mdl,
        'chain ' + art + ': a reducer and an elbow'
      );
      ok(rd[0].owner === A.id, 'chain: the reducer is owned by the big pipe');
      ok(
        vlen(sfitLift(A)) === 0 && Math.abs(sfitLift(B)[2] + ecc) < 0.05 && sfitLift(B).join() === sfitLift(C).join(),
        `chain ${art}: the lift ${sfitLift(B)} goes on to the pipe behind the elbow`
      );
      const eo = [A, B, C].find(e => e.id === el[0].owner);
      ok(eo === B || eo === C, 'chain: the elbow is owned by a lifted pipe');
      const names = sfitRows(A)
        .concat(sfitRows(B), sfitRows(C))
        .map(r => r.name);
      ok(
        names.filter(n => n.includes('Poloplast POLO-KAL NG ' + art)).length === 1,
        'chain: the reducer is counted once'
      );
      for (const e of [A, B, C])
        ok(
          !sewerChecks(e).some(c => c.lvl === 'bad' || /уклон/i.test(c.msg)),
          `chain ${art}: no false slope remarks: ` + JSON.stringify(sewerChecks(e).map(c => c.msg))
        );
      // the model reducer stands on the axis of the big pipe: the elbow after it is on the lifted axis of the small one
      ok(
        pipeModules(B).runs.length > 0 && XT.pipe.build3(B) && XT.pipe.build3(A) && XT.pipe.build3(C),
        'chain: the 3D is built'
      );
    }
    // two reducers in a row: the lifts add up (110 → 90 → 50)
    S.ents.length = 0;
    bump();
    const Z1 = pipe(
        110,
        [
          [-1000, 0],
          [0, 0]
        ],
        o
      ),
      Z2 = pipe(
        90,
        [
          [0, 0],
          [1000, 0]
        ],
        o
      ),
      Z3 = pipe(
        50,
        [
          [1000, 0],
          [2000, 0]
        ],
        o
      );
    bump();
    near(sfitLift(Z3)[2], -(7.3 + 17.8), 0.05, 'two reducers: the lifts add up ' + sfitLift(Z3));
    ok(sfitLift(Z1)[2] === 0 && Math.abs(sfitLift(Z2)[2] + 7.3) < 0.05, 'two reducers: the middle pipe');
    // a vertical pipe: the small end goes to the nearest wall (else +X); the horizontal vector
    {
      const nw = S.ents.filter(e => e.type === 'wall').length;
      S.ents.length = 0;
      bump();
      const V1 = pipe(
          110,
          [
            [0, 0, 1000],
            [0, 0, 400]
          ],
          o
        ),
        V2 = pipe(
          50,
          [
            [0, 0, 400],
            [0, 0, -400]
          ],
          o
        );
      bump();
      const lf = sfitLift(V2);
      near(Math.hypot(lf[0], lf[1]), 30, 0.05, 'vertical: the offset 30 in the plan ' + lf);
      near(lf[2], 0, 0.05, 'vertical: no height offset');
      ok(lf[0] > 29, 'vertical, no wall: +X ' + lf);
      ok(vlen(sfitLift(V1)) === 0, 'vertical: the big pipe stays');
    }
    const r75 = redAt(110, 75).st[0];
    ok(r75 && !r75.mdl && r75.rows[0] === 'Переход POLO-KAL NG DN110×75', 'reducer 110×75: parametric');
    // --- 13. couplings PKD where two spigots meet
    for (const [d, art] of [
      [40, '02301'],
      [50, '02302'],
      [90, '02307'],
      [110, '02304']
    ]) {
      S.ents.length = 0;
      bump();
      const A = pipe(
        d,
        [
          [-1000, 0],
          [0, 0]
        ],
        o
      );
      const B = pipe(
        d,
        [
          [0, 0],
          [1000, 0]
        ],
        o
      );
      bump();
      const st = sfitSites().sites.filter(s => s.kind === 'coupling');
      ok(st.length === 1 && st[0].mdl && st[0].mdl.m.art === art, `coupling DN${d}: ${art}`);
      ok(st[0].rows[0] === 'Poloplast POLO-KAL NG ' + art + ' ' + st[0].mdl.m.name, 'coupling row');
      aligned(st[0], 1, 'coupling');
      const stop = pkPort(st[0].mdl.m, 'a').stop;
      ok(
        sfitEndNeed(A, 1).need === 'spig' && sfitEndNeed(B, 0).need === 'spig',
        'coupling: both pipes end with spigots'
      );
      // the pipe ends stand at the stops of the sockets: the gap between the two ends is 2 × (cut) and the cut is the half-length of the model less the stop depth
      near(sfitTrim(A, 1), pkTrim(st[0].mdl.m, 'a'), 0.6, 'coupling cut A');
      near(sfitTrim(B, 0), pkTrim(st[0].mdl.m, 'b'), 0.6, 'coupling cut B');
      ok(stop > 0 && sfitTrim(A, 1) < 80, 'coupling cut is short');
    }
    S.ents.length = 0;
    bump();
    pipe(
      75,
      [
        [-1000, 0],
        [0, 0]
      ],
      o
    );
    pipe(
      75,
      [
        [0, 0],
        [1000, 0]
      ],
      o
    );
    bump();
    ok(
      sfitSites().sites.some(
        s => s.kind === 'coupling' && !s.mdl && s.rows[0] === 'Муфта POLO-KAL NG DN75 двухраструбная'
      ),
      'coupling DN75: parametric'
    );
    // --- 14. the pipes: pieces by the stock lengths with the sockets PKEM; the pitch is L + ext − stop; the run is filled to its ends
    const layout = (d, len, ex) => {
      S.ents.length = 0;
      bump();
      const e = pipe(
        d,
        [
          [0, 0],
          [len, 0]
        ],
        Object.assign({ sser: 'polokal' }, ex || {})
      );
      bump();
      return { e, R: pipeModules(e).runs[0] };
    };
    for (const [d, len] of [
      [110, 9000],
      [90, 7300],
      [50, 5200],
      [40, 3010],
      [110, 1500],
      [50, 330]
    ]) {
      const { R, e } = layout(d, len);
      const sk = recsOf('pipe').find(m => m.meta.dn.b === d);
      const ext = sk.meta.ext,
        ps = sk.meta.pipe[0].stop;
      ok(
        R.pieces.length >= 1 && R.pieces.every(p => pl(d).includes(p.stock) && p.L <= p.stock + 0.01 && p.ext === ext),
        `pieces ${d}×${len}: stocks`
      );
      ok(!R.rev, 'free run: sockets against the flow');
      // the spigot end of the piece j stands on the bottom of the socket of j+1: mouth(j+1) + stop = mouth(j) + L + ext
      for (let j = 0; j + 1 < R.pieces.length; j++)
        near(
          R.pieces[j + 1].mouth + ps,
          R.pieces[j].mouth + R.pieces[j].L + ext,
          0.01,
          `pieces ${d}×${len}: joint ${j}`
        );
      const last = R.pieces[R.pieces.length - 1];
      near(last.mouth + last.L + ext, R.L, 0.01, `pieces ${d}×${len}: the last spigot at the end of the run`);
      ok(
        R.pieces.slice(0, -1).every(p => !p.cut),
        'only the last piece is cut'
      );
      ok(
        R.pieces.every(p => p.sd === -1 && Math.abs(p.bj - p.mouth - ext) < 1e-6),
        'socket geometry'
      );
      if (len === 9000)
        ok(
          R.pieces.map(p => p.stock).join() === '4000,4000,1000' && R.pieces[2].cut,
          `9000 mm DN110: 4000 + 4000 + 1000: ${R.pieces.map(p => p.stock + '/' + Math.round(p.L))}`
        );
    }
    // the spec names the pieces by the articles: whole pipes, offcuts
    {
      const { e } = layout(110, 9000);
      const rows = [];
      XT.pipe.spec(e, (s_, k, init, f) => {
        const r = { q: 0, ids: [] };
        f && f(r);
        {
          const x = rows.find(y => y[0] === init.name);
          if (x) x[1] += r.q;
          else rows.push([init.name, r.q]);
        }
      });
      const w = rows.find(x => /Труба DN110 × 4000 с раструбом PKEM$/.test(x[0]) && !/^Обрезка/.test(x[0]));
      ok(
        w && w[1] === 2 && /^Poloplast POLO-KAL NG \d{5} Труба DN110/.test(w[0]),
        'spec: two pipes 4000 ' + JSON.stringify(rows)
      );
      ok(
        rows.some(x => /^Обрезка из трубы Poloplast POLO-KAL NG \d{5} Труба DN110 × 1000 с раструбом PKEM$/.test(x[0])),
        'spec: the offcut 1000'
      );
      const pu = sfitPurchase([e]);
      ok(
        pu.length && /Poloplast POLO-KAL NG \d{5} Труба DN110/.test(pu[0].name),
        'purchase names the article: ' + pu.map(x => x.name)
      );
    }
    // the series pp: pieces as before (no sockets of the library, the old names)
    {
      S.ents.length = 0;
      bump();
      const e = pipe(
        110,
        [
          [0, 0],
          [9000, 0]
        ],
        {}
      );
      bump();
      const R = pipeModules(e).runs[0];
      ok(
        R.pieces.map(p => p.stock).join() === '2000,2000,2000,2000,1000' &&
          !R.pieces[0].ext &&
          R.pieces.every(p => p.sd === undefined),
        'pp: the old layout ' + R.pieces.map(p => p.stock)
      );
      near(
        R.pieces.reduce((q, p) => q + p.L, 0),
        9000,
        0.01,
        'pp: the pieces fill the run'
      );
      ok(sfitPipeName(e, 3000) === 'Труба ПП малошумный канализационная DN110×3000', 'pp name');
    }
    // the run turned over where its start needs a spigot (a socket of a fitting at the start of the pipe): the sockets look downstream
    {
      S.ents.length = 0;
      bump();
      pipe(
        110,
        [
          [-1000, 0],
          [0, 0]
        ],
        o
      );
      const Bp = pipe(
        110,
        [
          [0, 0],
          [5000, 0]
        ],
        o
      );
      // a coupling at 0: both pipes end with spigots at the coupling: the pipe B starts with a spigot, so its sockets look downstream
      bump();
      const R = pipeModules(Bp).runs[0];
      ok(R.nd0.need === 'spig' && R.rev === true, 'run starts at a socket: turned over');
      ok(
        R.pieces.every(p => p.sd === 1),
        'all sockets downstream'
      );
      // the piece at the start has no socket there: its spigot stands in the coupling; the first piece begins at the run start
      ok(
        Math.min(...R.pieces.map(p => p.bj - p.ext)) >= -0.01 && Math.max(...R.pieces.map(p => p.mouth)) <= R.L + 0.01,
        'sockets inside the run'
      );
    }
    // --- 15. the clamps POLO-CLIP: the step by DN (the manual, p. 47), the choice by the thread (M8 / M10 / HS), the spec with the article
    const stepsOf = e => {
      const c = pipeClamps(e);
      let m = 0;
      for (let i = 1; i < c.length; i++)
        m = Math.max(m, Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1], c[i][2] - c[i - 1][2]));
      return { n: c.length, m };
    };
    const STEP = {
      40: [600, 1500],
      50: [750, 1500],
      90: [1350, 2000],
      110: [1650, 2000],
      32: [500, 1500],
      75: [1100, 2000]
    };
    for (const d of [40, 50, 90, 110, 32, 75]) {
      const h = layout(d, 6000).e;
      const sh = stepsOf(h);
      ok(
        sh.m <= STEP[d][0] + 0.01 && sh.m > STEP[d][0] * 0.55,
        `clamp step DN${d} horizontal: ${sh.m} ≤ ${STEP[d][0]} (${sh.n})`
      );
      S.ents.length = 0;
      bump();
      const v = pipe(
        d,
        [
          [0, 0, 3000],
          [0, 0, 0]
        ],
        o
      );
      bump();
      const sv = stepsOf(v);
      ok(sv.m <= STEP[d][1] + 0.01 && sv.m > STEP[d][1] * 0.55, `clamp step DN${d} vertical: ${sv.m} ≤ ${STEP[d][1]}`);
    }
    // the clamps stand on the pipe, not on a socket (the ends of the run and the joints are passed by)
    for (const [d, len] of [
      [110, 9000],
      [50, 3200],
      [90, 4500]
    ]) {
      const { e, R } = layout(d, len);
      const ts = pipeClamps(e).map(
        c => (c[0] - R.a3[0]) * R.u3[0] + (c[1] - R.a3[1]) * R.u3[1] + (c[2] - R.a3[2]) * R.u3[2]
      );
      ok(
        ts.length > 2 && ts.every(t => R.pieces.every(p => t <= p.at - 11.9 || t >= p.at + p.ext + 11.9)),
        `clamps DN${d} are off the sockets: ${ts.map(Math.round)} / ${R.pieces.map(p => Math.round(p.at))}`
      );
    }
    {
      const specOf = e => {
        const rows = [];
        XT.pipe.spec(e, (s_, k, init, f) => {
          const r = { q: 0, ids: [] };
          f && f(r);
          {
            const x = rows.find(y => y[0] === init.name);
            if (x) x[1] += r.q;
            else rows.push([init.name, r.q]);
          }
        });
        return rows;
      };
      const clip = (d, ex) => {
        const e = layout(d, 4000, ex).e;
        return { e, rows: specOf(e), n: pipeClamps(e).length };
      };
      const pick = (c, art) => c.rows.find(x => x[0].startsWith('Poloplast POLO-KAL NG ' + art + ' '));
      let c = clip(110);
      ok(pick(c, '01812') && pick(c, '01812')[1] === c.n && c.n > 2, 'DN110 default M8: 01812 × ' + c.n);
      ok(!c.rows.some(x => /Хомут с резиновым/.test(x[0])), 'no old clamp row');
      c = clip(110, { sclip: 'm10' });
      ok(pick(c, '01815') && pick(c, '01815')[1] === c.n, 'DN110 M10: 01815');
      c = clip(110, { sclip: 'hs' });
      ok(pick(c, '01854') && pick(c, '01854')[1] === c.n, 'DN110 HS: 01854');
      c = clip(90, { sclip: 'hs' });
      ok(pick(c, '01854'), 'DN90 HS: 01854');
      c = clip(90);
      ok(pick(c, '01812') && /DN90_110/.test(pick(c, '01812')[0]), 'DN90 M8: 01812');
      c = clip(50);
      ok(pick(c, '01811') && /DN40_50/.test(pick(c, '01811')[0]), 'DN50 M8: 01811');
      c = clip(50, { sclip: 'm10' });
      ok(pick(c, '01810'), 'DN50 M10: 01810');
      c = clip(50, { sclip: 'hs' });
      ok(pick(c, '01811') && !pick(c, '01854'), 'DN50: HS does not exist → M8');
      c = clip(40);
      ok(pick(c, '01811'), 'DN40: 01811');
      c = clip(75);
      ok(
        c.rows.some(x => x[0] === 'Хомут с резиновым уплотнением Ø75') && !c.rows.some(x => /POLO-CLIP/.test(x[0])),
        'DN75: the old clamp (no record)'
      );
      // the support plate RBT and the noise insulator: one of each per clamp
      c = clip(110, { sfix: 'plate' });
      ok(
        pick(c, '01920') && pick(c, '01920')[1] === c.n && pick(c, '01915') && pick(c, '01915')[1] === c.n,
        'plate + insulator per clamp: ' + JSON.stringify(c.rows.filter(x => /0192|0191/.test(x[0])))
      );
      c = clip(110, { sfix: 'rod' });
      ok(!pick(c, '01920') && !pick(c, '01915'), 'rod: no plate');
      // the panel: the options exist only in the series; HS only from DN90
      ok(
        /data-x="sclip"/.test(XT.pipe.panel(layout(110, 1000).e)) &&
          /value="hs"/.test(XT.pipe.panel(layout(110, 1000).e)) &&
          !/value="hs"/.test(XT.pipe.panel(layout(50, 1000).e)),
        'panel: clamp options'
      );
      ok(
        /data-x="sasv"/.test(XT.pipe.panel(layout(50, 1000).e)) &&
          /data-x="sfix"/.test(XT.pipe.panel(layout(50, 1000).e)),
        'panel: ASV and fixing'
      );
      S.ents.length = 0;
      bump();
      const pp = pipe(
        50,
        [
          [0, 0],
          [1000, 0]
        ],
        {}
      );
      ok(
        !/data-x="sclip"/.test(XT.pipe.panel(pp)) && !/data-x="sasv"/.test(XT.pipe.panel(pp)),
        'panel: no options for pp'
      );
      const q = layout(110, 1000).e;
      q.sclip = 'hs';
      q.sfix = 'plate';
      q.sasv = '1';
      XT.pipe.onSet(q, 'sser', 'pp');
      ok(q.sclip === undefined && q.sfix === undefined && q.sasv === undefined, 'back to pp: options cleared');
    }
    // --- 16. ASV on every socket joint of the pipe (property «защита от расстыковки»)
    {
      const specOf = e => {
        const rows = [];
        XT.pipe.spec(e, (s_, k, init, f) => {
          const r = { q: 0, ids: [] };
          f && f(r);
          {
            const x = rows.find(y => y[0] === init.name);
            if (x) x[1] += r.q;
            else rows.push([init.name, r.q]);
          }
        });
        return rows;
      };
      const { e } = layout(110, 9000);
      ok(sfitAsvJoints(e).length === 0 && !specOf(e).some(x => /ASV/.test(x[0])), 'ASV off by default');
      e.sasv = '1';
      bump();
      const J = sfitAsvJoints(e);
      ok(J.length === 2, 'ASV: the joints of 3 pieces (a free socket has none): ' + J.length);
      const R = pipeModules(e).runs[0];
      // the clamp stands on the socket behind its mouth: the centre is the half of the width from the mouth along the socket
      const asv = recsOf('asv').find(m => m.meta.d === 110);
      near(J[0].c[0], R.pieces[1].mouth + asv.meta.w / 2, 0.01, 'ASV centre on the socket');
      const rows = specOf(e);
      const a = rows.find(x => /^Poloplast POLO-KAL NG 01755 Соединительный хомут DN110 ASV$/.test(x[0]));
      ok(a && a[1] === 2, 'ASV spec: article × 2: ' + JSON.stringify(rows.filter(x => /хомут/i.test(x[0]))));
      // the fitting sockets: a pipe that ends with a spigot in a socket of the elbow of its bend has one more joint
      S.ents.length = 0;
      bump();
      const bd2 = pipe(
        50,
        [
          [0, 0],
          [1000, 0],
          [1000, 1000]
        ],
        { sser: 'polokal', sasv: '1' }
      );
      bump();
      // the socket of the elbow (the pipe end) + the socket of the pipe after the bend + the socket between the two elbows
      ok(sfitAsvJoints(bd2).length === 3, 'ASV on a bend: ' + sfitAsvJoints(bd2).length);
      for (const j of sfitAsvJoints(bd2)) ok(Math.abs(j.c[2] - 100) < 0.01, 'ASV on the axis');
      // a series pp pipe has no ASV even with the field
      const pp2 = pipe(
        110,
        [
          [0, 0],
          [9000, 0]
        ],
        { sasv: '1' }
      );
      bump();
      ok(sfitAsvJoints(pp2).length === 0, 'pp: no ASV');
      // DN without a record: none
      const e75 = pipe(
        75,
        [
          [0, 3000],
          [9000, 3000]
        ],
        { sser: 'polokal', sasv: '1' }
      );
      bump();
      ok(sfitAsvJoints(e75).length === 0, 'DN75: no ASV record');
    }
    // --- 17. the old projects: a pipe without the series fields has no new properties; the file keeps the ids only
    S.ents.length = 0;
    bump();
    const old = pipe(
      50,
      [
        [0, 0],
        [1000, 0],
        [1000, 1000]
      ],
      {}
    );
    bump();
    ok(
      !('sser' in old) && !('sclip' in old) && !('sasv' in old) && !('sfix' in old),
      'an old pipe has no series fields'
    );
    ok(
      sfitRows(old).length === 0 || sfitRows(old).every(r => !/Poloplast/.test(r.name)),
      'old pipe: no Poloplast rows'
    );
    const vo = pipeModules(old).verts[0];
    near(vo.occI, vo.occO, 1e-9, 'pp: symmetric legs');

    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
