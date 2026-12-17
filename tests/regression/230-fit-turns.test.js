// 90° turns of the water pipes (PEX-a, multilayer, Ø16 / 20 / 25) are TECE elbows 767016 / 767020 / 767025 with press sleeves at both ends (plumbing/pipe-fit.js,
// fitTurns): in the plan and in the vertical plane, instead of the bend; the pipe is cut at the stops, the specification counts the elbow and the two sleeves once
// (no generic «Отвод»), the pipe property «turns» = 'bend' (or the old project without the field = elbow) switches to the old behaviour: the bend and the floor clips.
// The manual pipe of the water systems is PEX-a by default (PPR stays a choice); the auto water layout (waterGenerate) gives PEX pipes with elbows at its turns.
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
    const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
    const inject = () => {
      for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    };
    const pipe = (d, pts, mat, extra) =>
      addEnt({
        type: 'pipe',
        sys: 'hvs',
        d,
        mat: mat || 'PE-Xc (PEX) сшитый полиэтилен',
        pts: pts.map(p => {
          const q = P(p[0], p[1]);
          if (p[2] != null) q.z = p[2];
          return q;
        }),
        z: 1000,
        layer: 'Водоснабжение',
        ins: 0,
        ...(extra || {})
      });
    const redo = () => {
      changed();
      documentState.docVer++;
    };
    const jobsOf = e => (fitSites().get(e.id) ? fitSites().get(e.id).own : []);
    const names = e => pipeFittings(e).map(f => f.name);
    const count = (e, re) => names(e).filter(n => re.test(n)).length;
    const len = ps =>
      ps.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - ps[i][0], p[1] - ps[i][1], p[2] - ps[i][2]), 0);
    S.ents.length = 0;
    // --- 1. a turn in the plan: PEX-a Ø16 / 20 / 25 and multilayer Ø16 / 25
    const cases = [
      [16, 'PE-Xc (PEX) сшитый полиэтилен', '767016', '704016'],
      [20, 'PE-Xc (PEX) сшитый полиэтилен', '767020', '704020'],
      [25, 'PE-Xc (PEX) сшитый полиэтилен', '767025', '704025'],
      [16, 'Металлопластик PE-Al-PE', '767016', '734516'],
      [25, 'Металлопластик PE-Al-PE', '767025', '734525']
    ];
    const ps = cases.map(([d, mat], k) =>
      pipe(
        d,
        [
          [0, k * 1000],
          [600, k * 1000],
          [600, k * 1000 + 600]
        ],
        mat
      )
    );
    redo();
    inject();
    redo();
    cases.forEach(([d, mat, el, sl], k) => {
      const e = ps[k];
      const js = jobsOf(e);
      ok(js.length === 1 && js[0].kind === 'elbow' && js[0].m.art === el, d + ' ' + mat + ': elbow ' + el + ' planned');
      ok(
        js[0].sleeves.length === 2 && js[0].sleeves.every(s => s.m.art === sl),
        d + ': sleeves ' + sl + ' at both ends: ' + js[0].sleeves.map(s => s.m.art)
      );
      ok(count(e, new RegExp('^TECE ' + el + ' ')) === 1, d + ': the elbow is counted once');
      ok(count(e, new RegExp('^TECE ' + sl + ' ')) === 2, d + ': two press sleeves are counted');
      ok(!names(e).some(n => /^(Отвод|Угольник)/.test(n)), d + ': no generic bend row: ' + names(e).join(' | '));
      const M = pipeModules(e);
      ok(
        M.verts.length === 1 && M.verts[0].elbow && M.verts[0].occ === 0,
        d + ': the vertex is an elbow, no bend radius'
      );
      // the path is sharp at the corner and cut at the stops
      const pts3 = e.pts.map(p => [p.x, p.y, 1000]);
      const pl = fitPlan(e, pts3);
      ok(pl.paths.length === 2, d + ': the pipe is cut at the elbow into two paths: ' + pl.paths.length);
      const stop = js[0].m.meta.pipe[0].stop;
      ok(
        Math.abs(len(pl.paths[0]) - (600 - stop)) < 1.5 && Math.abs(len(pl.paths[1]) - (600 - stop)) < 1.5,
        d + ': legs cut by the stop ' + stop
      );
      ok(XT.pipe.build3(e), d + ': build3');
    });
    // the 3D key changes when the models arrive / the mode changes
    const k1 = JSON.stringify(XT.pipe.k3(ps[1]));
    ps[1].turns = 'bend';
    redo();
    ok(JSON.stringify(XT.pipe.k3(ps[1])) !== k1, 'the 3D key follows the mode');
    // --- 2. «turns = bend»: the old behaviour (a bend, no elbow, no sleeves)
    ok(jobsOf(ps[1]).length === 0, 'bend mode: no elbow job');
    ok(
      names(ps[1]).every(n => !/^TECE /.test(n)),
      'bend mode: no TECE rows'
    );
    const Mb = pipeModules(ps[1]);
    ok(Mb.verts[0].flex && !Mb.verts[0].elbow && Mb.verts[0].occ > 50, 'bend mode: the bend radius is kept');
    ok(
      fitPlan(
        ps[1],
        ps[1].pts.map(p => [p.x, p.y, 1000])
      ).paths.length === 1,
      'bend mode: the path is not cut'
    );
    // an old project without the field is «elbow»; the field is stored as a string
    delete ps[1].turns;
    redo();
    ok(jobsOf(ps[1]).length === 1, 'no field = elbow');
    // the panel offers the switch (elbow first)
    const html = XT.pipe.panel(ps[1]);
    ok(
      /data-x="turns"/.test(html) && /value="elbow"[^>]*>уголок/.test(html) && /value="bend"[^>]*>изгиб/.test(html),
      'panel: Повороты — уголок / изгиб'
    );
    ok(/value="elbow" selected/.test(html), 'panel: the default is the elbow');
    ps[1].turns = 'bend';
    ok(/value="bend" selected/.test(XT.pipe.panel(ps[1])), 'panel: bend selected');
    delete ps[1].turns;
    // --- 3. a turn in the vertical plane (vertical ↔ horizontal), the elbow instead of the floor clip
    S.ents.length = 0;
    const v1 = pipe(16, [
      [0, 0, 0],
      [0, 0, 400],
      [500, 0, 400]
    ]);
    const v2 = pipe(20, [
      [2000, 0, 300],
      [2500, 0, 300],
      [2500, 0, 800]
    ]);
    redo();
    ok(
      jobsOf(v1).length === 1 && jobsOf(v1)[0].m.art === '767016',
      'vertical → horizontal: elbow 767016: ' + jobsOf(v1).map(j => j.m.art)
    );
    ok(jobsOf(v2).length === 1 && jobsOf(v2)[0].m.art === '767020', 'horizontal → vertical: elbow 767020');
    ok(!jobsOf(v1).some(j => j.kind === 'bend'), 'no clip where the elbow stands');
    ok(
      fitPlan(
        v1,
        v1.pts.map((p, i) => [p.x, p.y, [0, 400, 400][i]])
      ).paths.length === 2,
      'the vertical pipe is cut at the elbow'
    );
    // a turn that is not 90° stays a bend; 90° with legs shorter than the stops stays a bend
    const s1 = pipe(20, [
      [0, 3000],
      [600, 3000],
      [1000, 3400]
    ]);
    const s2 = pipe(20, [
      [0, 4000],
      [20, 4000],
      [20, 4020]
    ]);
    const s3 = pipe(32, [
      [0, 5000],
      [600, 5000],
      [600, 5600]
    ]);
    const s4 = pipe(
      20,
      [
        [0, 6000],
        [600, 6000],
        [600, 6600]
      ],
      'PPR PN20 армированный'
    );
    redo();
    ok(jobsOf(s1).length === 0 && pipeModules(s1).verts[0].occ > 0, '45° stays a bend');
    ok(jobsOf(s2).length === 0 && pipeModules(s2).verts[0].occ > 0, 'short legs: a bend');
    ok(jobsOf(s3).length === 0 && pipeModules(s3).verts[0].occ > 0, 'Ø32 is out of the TECE range: a bend');
    ok(
      names(s4).some(n => /^(Отвод|Угольник)/.test(n)),
      'PPR: welded elbows as before'
    );
    ok(!/<select data-x="turns"/.test(XT.pipe.panel(s4)), 'PPR: no switch of the turns');
    // two turns on one pipe (a step): two elbows, the short middle leg is kept
    S.ents.length = 0;
    const st = pipe(16, [
      [0, 0],
      [500, 0],
      [500, 300],
      [1000, 300]
    ]);
    redo();
    ok(
      jobsOf(st).length === 2 && count(st, /^TECE 767016 /) === 2 && count(st, /^TECE 704016 /) === 4,
      'a step: 2 elbows, 4 sleeves'
    );
    const ptsSt = st.pts.map(p => [p.x, p.y, 1000]);
    ok(fitPlan(st, ptsSt).paths.length === 3, 'a step: three pieces of the pipe');
    // --- 4. before the models are loaded: the bend stays in 3D, the specification does not depend on the loading
    S.ents.length = 0;
    const w = pipe(20, [
      [0, 0],
      [600, 0],
      [600, 600]
    ]);
    redo();
    inject();
    redo();
    ok(fitReady(jobsOf(w)[0]), 'models are loaded');
    ok(
      names(w).some(n => /^TECE 767020 /.test(n)),
      'the specification has the elbow'
    );
    // --- 5. the manual pipe of the water systems is PEX-a by default; PPR is a choice
    ok(
      PMAT.water[0] === 'PE-Xc (PEX) сшитый полиэтилен' && PMAT.water.includes('PPR PN20 армированный'),
      'PMAT.water: PEX first, PPR stays'
    );
    for (const sys of ['hvs', 'gvs', 'gvc']) {
      S.ents.length = 0;
      const sinkP = P(1000, 1000);
      startCmd('pipe', mkPipe({ sys, d: 20, z: 300 }));
      deliverPoint(sinkP);
      deliverPoint(add(sinkP, P(800, 0)));
      deliverPoint(add(sinkP, P(800, 600)));
      finishIf(commandsState.cmd.onEnter());
      if (commandsState.cmd) endCmd();
      const dr = S.ents.filter(e => e.type === 'pipe').pop();
      ok(dr && dr.mat === 'PE-Xc (PEX) сшитый полиэтилен', sys + ': the drawn pipe is PEX-a, got ' + (dr && dr.mat));
    }
    S.ents.length = 0;
    startCmd('pipe', mkPipe({ sys: 'hvs', d: 20, z: 300, mat: 'PPR PN20 армированный' }));
    deliverPoint(P(0, 0));
    deliverPoint(P(800, 0));
    finishIf(commandsState.cmd.onEnter());
    if (commandsState.cmd) endCmd();
    ok(S.ents.filter(e => e.type === 'pipe').pop().mat === 'PPR PN20 армированный', 'PPR is still a choice');
    // --- 6. the auto water layout: PEX pipes, the elbows stand at their 90° turns, no generic bends, no double counting
    window.__legacySample = false;
    sample('modern');
    redo();
    inject();
    redo();
    const wg = S.ents.filter(e => e.type === 'pipe' && e.gen === 'water');
    ok(
      wg.length > 0 && wg.every(e => e.mat === 'PE-Xc (PEX) сшитый полиэтилен'),
      'the auto water layout is PEX-a: ' + wg.length
    );
    ok(
      wg.every(e => e.turns === 'auto'),
      'the auto water layout has the turns mode «auto» (an arc, an elbow where it does not fit)'
    );
    let elb = 0,
      arcs = 0,
      turns90 = 0;
    for (const e of wg) {
      if (!fitEligible(e)) continue;
      const M = pipeModules(e);
      for (const v of M.verts) {
        if (Math.abs(v.deg - 90) <= 4) {
          turns90++;
          if (v.elbow) elb++;
          else if (v.arc && !v.tight) arcs++;
          else {
            // only a turn whose leg is too short for the two stops stays a bend (a jog of 40–50 mm)
            const zs = pipeZ(e),
              q = e.pts[v.i],
              leg = j => Math.hypot(e.pts[j].x - q.x, e.pts[j].y - q.y, zs[j] - zs[v.i]);
            ok(Math.min(leg(v.i - 1), leg(v.i + 1)) < 60, 'auto water: a bend only at a short leg');
          }
        }
      }
      ok(!names(e).some(n => /^(Отвод|Угольник)/.test(n)), 'auto water: no generic bend rows');
    }
    ok(
      elb + arcs >= turns90 * 0.8 && elb + arcs > 0,
      'auto water: every 90° turn is an arc or an elbow (' + elb + ' elbows, ' + arcs + ' arcs of ' + turns90 + ')'
    );
    console.log('auto water turns: elbows ' + elb + ', arcs ' + arcs + ', of ' + turns90);
    // every elbow is counted once in the whole project: the rows by the owner equal the jobs
    const allRows = S.ents.filter(e => e.type === 'pipe').flatMap(e => names(e));
    const jobsElb = S.ents
      .filter(e => e.type === 'pipe')
      .flatMap(e => jobsOf(e))
      .filter(j => j.kind === 'elbow');
    const rowsElb = allRows.filter(n => /^TECE 7670(16|20|25) /.test(n)).length;
    ok(rowsElb === jobsElb.length, 'elbow rows ' + rowsElb + ' = jobs ' + jobsElb.length);
    for (const e of S.ents.filter(e => e.type === 'pipe')) XT.pipe.build3(e);
    ok(
      !/tece-|kmb|meta/.test(JSON.stringify(S.ents.filter(e => e.type === 'pipe'))),
      'the project keeps only ids and the mode'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
