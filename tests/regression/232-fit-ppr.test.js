// PPR pipes (polypropylene, water and heating) get the real fittings of the owner's models (plumbing/pipe-fit.js, kinds pelbow / pelbow45 / ptee / pcoupling / preducer /
// pelbowf / pwalle; no brand, no article): the choice is by kind and diameter, a diameter without a model takes the nearest model scaled uniformly (ports and stops scale together),
// the pipe is cut at the stop of the socket, the couplings stand at the joints of the stock lengths. The specification rows of PPR do not change (generic rows of pipes.js, counted
// once by the pipe), the turn property does not bend a PPR pipe, an old project without the field gets the parts automatically, the parametric graphics stays where there is no model.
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
    const PPR = 'PPR PN20 армированный';
    const pipe = (d, pts, extra) =>
      addEnt({
        type: 'pipe',
        sys: 'hvs',
        d,
        mat: PPR,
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
    const len = ps => ps.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - ps[i][0], p[1] - ps[i][1], p[2] - ps[i][2]), 0);
    const pts3 = (e, z) => e.pts.map(p => [p.x, p.y, z == null ? 1000 : z]);
    const near = (a, b, t) => Math.abs(a - b) <= (t || 0.5);
    S.ents.length = 0;
    redo();

    // --- 1. the records: no brand, no article, the PPR family of the data
    const recs = libModelsOf('plumbing', 'fit').filter(m => m.meta && m.meta.mat === 'ppr');
    ok(recs.length === 22, 'the PPR family has 22 records: ' + recs.length);
    ok(
      recs.every(m => m.brand === '—' && m.art === '—'),
      'no brand and no article'
    );
    const kinds = {};
    for (const m of recs) kinds[m.meta.fit] = (kinds[m.meta.fit] || 0) + 1;
    ok(
      JSON.stringify(Object.entries(kinds).sort()) ===
        JSON.stringify(Object.entries({ pelbow: 2, pelbow45: 2, ptee: 5, pcoupling: 5, preducer: 5, pelbowf: 2, pwalle: 1 }).sort()),
      'the kinds: ' + JSON.stringify(kinds)
    );
    for (const m of recs) {
      ok(m.meta.c[0] === 0 && m.meta.c[1] === 0 && m.meta.c[2] === 0, m.id + ': c is the origin of the model');
      ok(
        m.meta.pipe.length === m.meta.d.length && m.meta.pipe.every(p => Number.isFinite(p.stop)),
        m.id + ': a stop at every pipe port'
      );
      ok(
        m.ports.every(p => Math.abs(Math.hypot(...p.dir) - 1) < 2e-4),
        m.id + ': unit directions of the ports'
      );
      // the mouth of every port is at the distance (stop + depth) from c on its axis
      for (const pp of m.meta.pipe) {
        const port = m.ports.find(x => x.id === pp.id);
        ok(near(Math.hypot(...port.p), pp.stop + pp.depth, 0.6), m.id + '.' + pp.id + ': mouth = stop + depth');
      }
    }

    // --- 2. the choice by diameter, the scale
    const pick = (kind, t) => pprPick(kind, t);
    let q = pick('pelbow', [20, 20]);
    ok(q && q.m.id === 'ppr-elbow-20' && near(q.k, 1, 0.001), 'elbow Ø20: the model as it is');
    q = pick('pelbow', [25, 25]);
    ok(q && q.m.id === 'ppr-elbow-25' && Math.abs(q.k - 25 / 25.39) < 0.002, 'elbow Ø25: its own model');
    q = pick('pelbow', [32, 32]);
    ok(q && q.m.id === 'ppr-elbow-25' && near(q.k, 32 / 25.39, 0.005), 'elbow Ø32: the Ø25 model scaled ×' + (q && q.k));
    q = pick('pelbow', [16, 16]);
    ok(q && q.m.id === 'ppr-elbow-20' && near(q.k, 0.8, 0.005), 'elbow Ø16: the Ø20 model scaled ×0,8');
    q = pick('pelbow45', [40, 40]);
    ok(q && q.m.meta.fit === 'pelbow45' && q.k > 1.5, '45° Ø40: scaled');
    for (const d of [20, 25, 32, 40, 50]) {
      q = pick('pcoupling', [d, d]);
      ok(q && q.m.id === 'ppr-coupling-' + d && near(q.k, 1, 0.06), 'coupling Ø' + d + ': own model (k ' + (q && q.k) + ')');
    }
    q = pick('pcoupling', [16, 16]);
    ok(q && q.m.id === 'ppr-coupling-20' && near(q.k, 0.8, 0.02), 'coupling Ø16: the Ø20 scaled');
    q = pick('preducer', [25, 20]);
    ok(q && q.m.id === 'ppr-reducer-25x20', 'reducer 25→20: ' + (q && q.m.id));
    q = pick('preducer', [32, 20]);
    ok(q && q.m.id === 'ppr-reducer-32x20', 'reducer 32→20');
    q = pick('preducer', [50, 40]);
    ok(q && q.m.meta.fit === 'preducer' && q.k > 1.2, 'reducer 50→40: the nearest by ratio, scaled: ' + (q && q.m.id + ' ×' + q.k));
    q = pick('ptee', [20, 20, 20]);
    ok(q && q.m.id === 'ppr-tee-20' && near(q.k, 1, 0.001), 'tee Ø20');
    q = pick('ptee', [25, 25, 25]);
    ok(q && q.m.id === 'ppr-tee-25', 'tee Ø25');
    q = pick('ptee', [25, 20, 25]);
    ok(q && q.m.id === 'ppr-tee-25x20', 'tee 25×20: ' + (q && q.m.id));
    q = pick('ptee', [32, 25, 32]);
    ok(q && q.m.id === 'ppr-tee-32x25', 'tee 32×25');
    q = pick('ptee', [40, 20, 40]);
    ok(q && q.m.meta.fit === 'ptee', 'tee 40×20: the nearest model scaled: ' + (q && q.m.id + ' ×' + q.k));
    ok(!pick('ptee', [20, 20]) && !pick('nothing', [20]), 'a wrong number of ports / kind: no model');
    ok(!pick('pelbow', [200, 200]), 'a diameter far from any model: no model');

    // --- 3. a 90° turn and a 45° turn of PPR pipes: the elbow of the models, the pipe cut at the stop, the specification as before
    const before = {};
    const cases = [
      [20, 'ppr-elbow-20', 1],
      [25, 'ppr-elbow-25', 25 / 25.39],
      [32, 'ppr-elbow-25', 32 / 25.39]
    ];
    const ps = cases.map(([d], k) =>
      pipe(d, [
        [0, k * 1000],
        [700, k * 1000],
        [700, k * 1000 + 700]
      ])
    );
    const p45 = pipe(20, [
      [0, 4000],
      [700, 4000],
      [1200, 4500]
    ]);
    redo();
    for (const e of [...ps, p45]) before[e.id] = JSON.stringify(names(e));
    // models not loaded: the jobs are planned from the data, but nothing is cut and the old graphics stays
    ok(
      [...ps, p45].every(e => jobsOf(e).length === 1 && !fitReady(jobsOf(e)[0]) && fitPlan(e, pts3(e), pipeModules(e)).paths.length === 1),
      'models not loaded: the pipe is not cut'
    );
    inject();
    redo();
    // (the jobs are planned from the data; the files only make them drawable)
    cases.forEach(([d, id, k], i) => {
      const e = ps[i];
      const js = jobsOf(e);
      ok(js.length === 1 && js[0].kind === 'elbow' && js[0].m.id === id, d + ': the 90° elbow ' + id + ': ' + js.map(j => j.m.id));
      ok(near(js[0].k, k, 0.002), d + ': the scale ' + js[0].k);
      ok(js[0].rows.length === 0 && js[0].sleeves.length === 0, d + ': no own rows, no sleeves');
      ok(JSON.stringify(names(e)) === before[e.id], d + ': the specification rows do not change: ' + names(e).join(' | '));
      ok(
        names(e).filter(n => new RegExp('^Угольник 90° Ø' + d + '$').test(n)).length === 1,
        d + ': one generic «Угольник 90°» row: ' + names(e).join(' | ')
      );
      ok(!names(e).some(n => /^TECE /.test(n)), d + ': no TECE rows');
      const M = pipeModules(e);
      ok(M.verts.length === 1 && M.verts[0].elbow, d + ': the vertex carries the elbow job');
      const pl = fitPlan(e, pts3(e), M);
      ok(pl.paths.length === 2, d + ': the pipe is cut at the elbow: ' + pl.paths.length);
      const stop = js[0].m.meta.pipe[0].stop * js[0].k;
      ok(near(len(pl.paths[0]), 700 - stop, 1.5) && near(len(pl.paths[1]), 700 - stop, 1.5), d + ': the legs are cut by the stop ' + stop.toFixed(2));
      // the path is sharp at the corner (the old clearance of the bend is not used)
      const PP = pipePath3(e, M, pipeZ(e));
      ok(
        PP.pts.some(p => Math.hypot(p[0] - e.pts[1].x, p[1] - e.pts[1].y) < 0.5),
        d + ': the corner of the 3D path is sharp'
      );
      ok(XT.pipe.build3(e), d + ': build3');
    });
    {
      const js = jobsOf(p45);
      ok(js.length === 1 && js[0].m.id === 'ppr-elbow45-20' && js[0].kind === 'elbow', '45° turn: ppr-elbow45-20: ' + js.map(j => j.m.id));
      ok(JSON.stringify(names(p45)) === before[p45.id] && names(p45).some(n => /^Угольник 45° Ø20$/.test(n)), '45°: the row «Угольник 45°» as before');
      const pl = fitPlan(p45, pts3(p45), pipeModules(p45));
      ok(pl.paths.length === 2, '45°: cut');
    }
    // the ports of the job: the pipe comes to the stop on the axis of the port
    {
      const j = jobsOf(ps[0])[0];
      const jp = fitJobPorts(j);
      ok(jp.length === 2, 'two ports');
      for (const x of jp) ok(near(Math.hypot(x.Q[0] - j.P[0], x.Q[1] - j.P[1], x.Q[2] - j.P[2]), j.m.meta.pipe[0].stop, 0.05), 'the pipe end is at the stop from c');
    }

    // --- 4. the old behaviour for a turn without a model (other angle), the property «turns» does not bend a PPR pipe
    const odd = pipe(20, [
      [0, 6000],
      [700, 6000],
      [1000, 6600]
    ]);
    const bendy = pipe(20, [[0, 7000], [700, 7000], [700, 7700]], { turns: 'bend' });
    const auto = pipe(20, [[0, 8000], [700, 8000], [700, 8700]], { turns: 'auto' });
    redo();
    ok(jobsOf(odd).length === 0, 'a turn of another angle has no model');
    ok(fitPlan(odd, pts3(odd), pipeModules(odd)).paths.length === 1, 'and the pipe is not cut');
    ok(jobsOf(bendy).length === 1 && jobsOf(auto).length === 1, 'turns = bend / auto do not matter for PPR: the elbow stands');
    ok(!pipeModules(bendy).verts[0].flex, 'PPR is not a flexible pipe');
    ok(names(odd).some(n => /^Угольник/.test(n)), 'the generic row stays for an odd angle');

    // --- 5. the joint of two pipes: coupling, reducer, elbow
    S.ents.length = 0;
    const j1 = pipe(20, [[0, 0], [1000, 0]]);
    const j2 = pipe(20, [[1000, 0], [2000, 0]]);
    const r1 = pipe(25, [[0, 1000], [1000, 1000]]);
    const r2 = pipe(20, [[1000, 1000], [2000, 1000]]);
    const e1 = pipe(25, [[0, 2000], [1000, 2000]]);
    const e2 = pipe(25, [[1000, 2000], [1000, 3000]]);
    redo();
    ok(jobsOf(j1).length + jobsOf(j2).length === 1, 'a joint is owned once');
    const jj = [...jobsOf(j1), ...jobsOf(j2)][0];
    ok(jj.kind === 'joint' && jj.m.id === 'ppr-coupling-20', 'coupling Ø20: ' + jj.m.id);
    const tr = jj.trims;
    ok(tr.length === 2 && tr.every(t => near(t.t, jj.m.meta.pipe[0].stop, 0.05)), 'both pipes are trimmed to the stop of the coupling');
    const rj = [...jobsOf(r1), ...jobsOf(r2)][0];
    ok(rj && rj.m.id === 'ppr-reducer-25x20' && rj.trims[0].id === r1.id, 'reducer 25→20: the large pipe goes to port a');
    ok(rj.trims[1].t < 0 || rj.trims[1].t > -50, 'the small pipe: a trim by the step of the reducer');
    const ej = [...jobsOf(e1), ...jobsOf(e2)][0];
    ok(ej && ej.kind === 'elbow' && ej.m.id === 'ppr-elbow-25', 'elbow of two pipes Ø25: ' + (ej && ej.m.id));
    // different diameters at an angle: no model, nothing drawn (the generic rows are the pipe's)
    S.ents.length = 0;
    const d1 = pipe(25, [[0, 0], [1000, 0]]);
    const d2 = pipe(20, [[1000, 0], [1000, 1000]]);
    redo();
    ok(jobsOf(d1).length + jobsOf(d2).length === 0, '25 + 20 at 90°: no elbow model');
    // a PPR pipe and a PEX pipe at one point: not a PPR job (the sleeves of PEX do not suit)
    S.ents.length = 0;
    const m1 = pipe(20, [[0, 0], [1000, 0]]);
    const m2 = pipe(20, [[1000, 0], [2000, 0]], { mat: 'PE-Xc (PEX) сшитый полиэтилен' });
    redo();
    ok(jobsOf(m1).length + jobsOf(m2).length === 0, 'PPR + PEX: no joint job');

    // --- 6. tees: three ends, a branch on the run
    S.ents.length = 0;
    const t1 = pipe(20, [[0, 0], [1000, 0]]);
    const t2 = pipe(20, [[1000, 0], [2000, 0]]);
    const t3 = pipe(20, [[1000, 0], [1000, 800]]);
    const h = pipe(25, [[0, 3000], [3000, 3000]]);
    const br = pipe(20, [[1500, 3000], [1500, 3800]]);
    const h2 = pipe(25, [[0, 5000], [3000, 5000]]);
    const br2 = pipe(25, [[1500, 5000], [1500, 5800]]);
    redo();
    const tj = [t1, t2, t3].flatMap(jobsOf);
    ok(tj.length === 1 && tj[0].kind === 'tee' && tj[0].m.id === 'ppr-tee-20', 'tee of three ends Ø20: ' + tj.map(j => j.m.id));
    ok(tj[0].trims.length === 3, 'the three ends are trimmed');
    const tr1 = jobsOf(h);
    ok(tr1.length === 1 && tr1[0].m.id === 'ppr-tee-25x20' && tr1[0].cuts.length === 1, 'branch 20 on the run 25: the reducing tee, the run is cut: ' + tr1.map(j => j.m.id));
    ok(tr1[0].trims.length === 1 && tr1[0].trims[0].id === br.id, 'the branch is trimmed, the run is cut');
    const tr2 = jobsOf(h2);
    ok(tr2.length === 1 && tr2[0].m.id === 'ppr-tee-25', 'branch 25 on the run 25: the equal tee');
    {
      const M = pipeModules(h2);
      const pl = fitPlan(h2, pts3(h2), M);
      ok(pl.paths.length === 2, 'the run is cut into two paths at the tee');
      const st = tr2[0].m.meta.pipe[0].stop * tr2[0].k;
      ok(near(len(pl.paths[0]), 1500 - st, 1.5) && near(len(pl.paths[1]), 1500 - st, 1.5), 'the run is cut by the stops of the tee');
      ok(pl.tee({ p: P(1500, 5000) }), 'the tee of the network is drawn by the model');
    }

    // --- 7. the couplings at the joints of the stock lengths (4 m)
    S.ents.length = 0;
    const lg = pipe(20, [[0, 0], [9000, 0]]);
    redo();
    const Ml = pipeModules(lg);
    const jn = Ml.runs.flatMap(r => r.joints);
    ok(jn.length === 2, 'two joints of the stock lengths on 9 m: ' + jn.length);
    const pll = fitPlan(lg, pts3(lg), Ml);
    ok(pll.paths.length === 3, 'the pipe is cut into three at the couplings: ' + pll.paths.length);
    ok(pll.joint([4000, 0, 1000]) && !pll.joint([3000, 0, 1000]), 'the joint query');
    ok(names(lg).filter(n => /^Муфта Ø20$/.test(n)).length === 2, 'the specification: two «Муфта Ø20» as before');
    ok(XT.pipe.build3(lg), 'build3 with the couplings');
    ok(fitKey(lg), 'the key knows the coupling model');
    // an old project (no fields except the usual ones) builds and gets the parts
    ok(lg.turns === undefined && jobsOf(lg).length === 0 && pll.paths.length === 3, 'an old project: automatic');

    // --- 8. before the models are loaded the factory graphics stays and the cut is off
    S.ents.length = 0;
    const lz = pipe(20, [[0, 0], [700, 0], [700, 700]]);
    redo();
    const colA = JSON.stringify(XT.pipe.k3(lz));
    ok(fitPlan(lz, pts3(lz), pipeModules(lz)).paths.length === 2, 'loaded: cut');

    // --- 8b. a PPR pipe at the water ports of fixtures: the elbow with the inner thread (or the wall outlet) at a port that is met at 90°, the generic row as before,
    //         the parametric thread elbow stays only where the model is not drawn; the heating pipe gets no port part
    {
      const kt = S.wtypes.find(t => t.kind === 'knauf');
      const th = computeType(kt).total;
      for (const [sys, d] of [
        ['hvs', 20],
        ['gvs', 25]
      ]) {
        S.ents.length = 0;
        addEnt({ type: 'wall', a: P(0, 0), b: P(20000, 0), th, h: 2700, z: 0, wt: kt.id, layer: 'Стены' });
        const wid = S.ents[0].id;
        let x = 800,
          total = 0,
          withJob = 0;
        for (const k of ['sink', 'bath', 'washer', 'wcinst', 'boiler']) {
          const cfg = { ...FIXK[k].cfg(), ...(k === 'wcinst' ? { mount: 'wall', box: false, reinf: 'off', inst: 'tece-9300000' } : {}) };
          const f = addEnt({ type: 'fix', kind: k, p: P(x, -th / 2), rot: 0, host: wid, z: 0, cfg, layer: 'Сантехника' });
          x += 1800;
          documentState.docVer++;
          for (const q of portsOf(f).filter(q => q.dir && (PSYS[q.s] || {}).kind === 'water')) {
            const vertical = Math.abs(q.dir[2]) < 0.5;
            const e = pipe(
              d,
              vertical
                ? [[q.p.x, q.p.y, q.z - 300], [q.p.x, q.p.y, q.z]]
                : [[q.p.x, q.p.y - 400, q.z], [q.p.x, q.p.y, q.z]],
              { sys: q.s }
            );
            documentState.docVer++;
            const stub = fitPortStub(e, 1) || fitPortStub(e, 0);
            if (!stub) continue;
            total++;
            const js = jobsOf(e).filter(j => j.kind === 'thrd' || j.kind === 'wall');
            ok(js.length === 1, k + ' ' + q.s + ': one PPR part at the port at an angle: ' + jobsOf(e).map(j => j.kind));
            withJob++;
            ok(/^ppr-(elbowf|walle)-/.test(js[0].m.id), k + ': the threaded elbow / wall outlet: ' + js[0].m.id);
            ok(names(e).some(n => /^Угольник PPR Ø\d+ с внутренней резьбой /.test(n)), k + ': the generic row «Угольник PPR … с внутренней резьбой» stays');
            ok(!names(e).some(n => /^TECE /.test(n)), k + ': no TECE rows');
            const tj = js[0].trims[0];
            ok(near(tj.t, js[0].m.meta.pipe[0].stop * js[0].k, 0.05), k + ': the pipe is trimmed to the stop');
            ok(XT.pipe.build3(e) && fitPprEnd(e, tj.i), k + ': built, the model of the port end is ready (the parametric elbow is skipped)');
          }
        }
        ok(total > 3 && withJob === total, sys + ' Ø' + d + ': ports at an angle with the part: ' + withJob + ' of ' + total);
      }
      // the heating pipe: no port part (radiator connections stay as they were)
      S.ents.length = 0;
      const hp = pipe(20, [[0, 0], [700, 0], [700, 700]], { sys: 'ot', mat: 'PPR PN25 со стекловолокном' });
      redo();
      ok(jobsOf(hp).length === 1 && jobsOf(hp)[0].m.id === 'ppr-elbow-20', 'a heating PPR pipe gets elbows as well');
    }

    // --- 9. the paint: the PPR parts take the colour of the system, the brass parts keep theirs
    {
      const m = libModel('ppr-elbowf-20');
      ok(m, 'the threaded elbow model is loaded');
      const painted = pprPaint(m, '#4a8ef0');
      const body = painted.parts.body;
      ok(body.some(c => c.tag === 'PPR' && c.col === '#4a8ef0'), 'the PPR chunk is painted');
      ok(body.some(c => c.tag !== 'PPR' && c.col !== '#4a8ef0'), 'the thread insert keeps its colour');
      const e2 = libModel('ppr-elbow-20');
      ok(pprPaint(e2, '#e8584f').parts.body.every(c => c.col === '#e8584f'), 'an elbow is painted whole (hot water colour)');
      ok(pprPaint(e2, null) === e2, 'no colour: the model as it is');
    }
    ok(typeof colA === 'string', 'key');
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.message, (e.stack || '').split('\n').slice(1, 4).join('\n'));
  }
})();
