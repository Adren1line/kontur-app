// W9. The water inlet of an installation cistern always gets an angle fitting (the TECE threaded elbow 768016 / 768020 / 768025 (female thread, no lugs) on PEX and metal-plastic, the wall elbow 7685xx only on a wall port, the PPR elbow with a thread on PPR): TECE 9300000
// and GROHE 38340001, the inlet on the left / right / back, a framed wall and an aerated concrete wall, mounting «to the wall» and «in the wall»; the pipe is a vertical riser from below, a run on the screed
// whose last point is clicked on the port in the plan (the tool ТРУБА: the end keeps the height of the run, the tool draws the vertical piece up to the port), a horizontal run at 90° to the inlet. The elbow
// stands on the real end of the 3D path (also when the riser runs in the wall), the pipe is cut at its stop. A vertical pipe is not moved into the wall twice, a port inside the body of the wall is not moved.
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
    for (const m of built.models) libModelInject(m.id, kmbDecode(ab(m.rawBuf)));
    S.ents.length = 0;
    documentState.docVer++;
    const wall = (y, wt, th) =>
      addEnt({ type: 'wall', a: P(-1500, y), b: P(400000, y), th, h: 2700, z: 0, wt, layer: 'Стены' });
    const WALLS = { knauf: wall(0, 'wt_c111', 100), gb: wall(4000, 'wt_gb', 200) };
    const PEX = 'PE-Xc (PEX) сшитый полиэтилен';
    let X = 0;
    // an installation at a wall: p on the face of the wall of the room side (the room is at y < the wall)
    const inst = (model, side, wk, mount) => {
      const w = WALLS[wk];
      X += 1500;
      const f = addEnt({
        type: 'fix',
        kind: 'wcinst',
        p: P(X, w.a.y - (wk === 'gb' ? 100 : 50)),
        rot: 0,
        host: w.id,
        z: 0,
        cfg: { ...FIXK.wcinst.cfg(), mount, inst: model, inSide: side, pan: 'roca-meridian-w' },
        layer: 'Сантехника'
      });
      documentState.docVer++;
      return { f, q: portsOf(f).find(x => x.s === 'hvs') };
    };
    const pipe = (pts, d, mat, z) =>
      addEnt({
        type: 'pipe',
        sys: 'hvs',
        d,
        mat: mat || PEX,
        pts: pts.map(p => Object.assign(P(p[0], p[1]), p[2] != null ? { z: p[2] } : {})),
        z: z == null ? 1000 : z,
        layer: 'Водоснабжение',
        ins: 0,
        ...((mat || PEX) === PEX ? { turns: 'auto' } : {})
      });
    // the way the user draws it: the command ТРУБА, clicks (a run on the screed at 300 mm, the last click on the port in the plan)
    const drawn = (q, d, mat) => {
      startCmd('pipe', mkPipe({ sys: 'hvs', d, mat: mat || PEX, z: 300 }));
      deliverPoint(P(q.p.x + 600, q.p.y - 500));
      deliverPoint(P(q.p.x, q.p.y - 500));
      deliverPoint(P(q.p.x, q.p.y));
      if (commandsState.cmd) endCmd();
      return S.ents[S.ents.length - 1];
    };
    const wallJob = e => {
      const s = fitSites().get(e.id);
      return s ? s.own.find(j => j.kind === 'wall' || j.kind === 'thrd') : null;
    };
    const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    // the elbow stands on the end of the 3D path that goes to the port; the pipe is cut at the stop of the elbow
    const check = (e, q, tag) => {
      const job = wallJob(e);
      // the wall elbow with lugs only where the port is on a wall (a riser in the wall); otherwise the threaded elbow with a female thread, without fixing
      const onWall = pwRuns(e).some(r => r.inWall);
      ok(
        job && (onWall ? /^7685(16|20|25|26)$/ : /^7680(16|20|25)$/).test(job.m.art),
        tag + ': ' + (onWall ? 'a wall elbow' : 'a threaded elbow') + ' at the inlet: ' + (job ? job.m.art : 'none')
      );
      ok(job.kind === (onWall ? 'wall' : 'thrd'), tag + ': the kind of the job');
      const PP = pipePath3(e, pipeModules(e), pipeZ(e));
      const ends = [PP.pts[0], PP.pts[PP.pts.length - 1]];
      ok(
        Math.min(...ends.map(p => dist3(p, job.P))) < 1.5,
        tag +
          ': the elbow is on the end of the pipe: ' +
          JSON.stringify(job.P.map(Math.round)) +
          ' vs ' +
          JSON.stringify(ends.map(p => p.map(Math.round)))
      );
      const FP = fitPlan(e, PP.pts);
      const tails = FP.paths.map(pp => pp[pp.length - 1]);
      const heads = FP.paths.map(pp => pp[0]);
      if (process.env.DBG) console.log(JSON.stringify([job.P, FP.paths]));
      const cut = Math.min(...[...tails, ...heads].map(p => dist3(p, job.P)));
      ok(cut > 10 && cut < 60, tag + ': the pipe is cut at the stop of the elbow: ' + cut.toFixed(1));
      // the thread of the elbow looks at the fixture: the port is in front of it
      const toFix = fv3(job.xf(...[0, 0, 0]), job.xf(...fitPort(job.m, 'b').p));
      ok(Math.hypot(...toFix) > 1, tag + ': the model is placed');
      return job;
    };
    const fv3 = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    // --- 1. the matrix
    const rows = [];
    for (const model of ['tece-9300000', 'grohe-38340001'])
      for (const side of model === 'tece-9300000' ? ['left', 'right'] : ['left', 'right', 'back'])
        for (const wk of ['knauf', 'gb'])
          for (const mount of ['wall', 'in']) {
            const { q } = inst(model, side, wk, mount);
            ok(q && q.dir && q.thr === '1/2', 'the inlet has a direction: ' + [model, side]);
            const tag = [model.slice(-7), side, wk, mount].join(' ');
            // (a) a vertical riser from below
            const a = pipe(
              [
                [q.p.x, q.p.y, 200],
                [q.p.x, q.p.y, q.z]
              ],
              20
            );
            documentState.docVer++;
            check(a, q, tag + ' riser');
            // (b) a run on the screed, the last click on the port: the tool draws the riser up to the port
            const c = drawn(q, 20);
            ok(
              c.pts.length === 4 && Math.abs(pipeZ(c)[3] - q.z) < 1,
              tag + ': the tool draws the riser to the port height: ' + c.pts.length + ' ' + pipeZ(c)
            );
            check(c, q, tag + ' clicked');
            // (c) a run of an older project: the end is at the port in the plan only (the 3D lifts it)
            const o = pipe(
              [
                [q.p.x + 600, q.p.y - 500],
                [q.p.x, q.p.y - 500],
                [q.p.x, q.p.y]
              ],
              20,
              PEX,
              300
            );
            documentState.docVer++;
            check(o, q, tag + ' plan-only end');
            // (d) horizontal at the height of the inlet, 90° to it
            const dw = q.dirW;
            const h = pipe(
              [
                [q.p.x - 500 * dw[1], q.p.y + 500 * dw[0], q.z],
                [q.p.x, q.p.y, q.z]
              ],
              20
            );
            documentState.docVer++;
            check(h, q, tag + ' horizontal');
            rows.push(tag);
          }
    ok(rows.length === 20, 'the matrix: ' + rows.length);
    // --- 2. a vertical pipe is not moved into the wall twice; a port inside the body of the wall stays where it is
    {
      const { q } = inst('grohe-38340001', 'back', 'gb', 'wall');
      const e = pipe(
        [
          [q.p.x, q.p.y, 200],
          [q.p.x, q.p.y, q.z]
        ],
        20
      );
      documentState.docVer++;
      const runs = pwRuns(e).filter(r => r.inWall);
      ok(
        runs.length === 1 && runs[0].i === 1,
        'only the upper end of a vertical pipe is a riser in the wall: ' + runs.map(r => r.i)
      );
      const job = wallJob(e);
      const k = runs[0].ax + runs[0].host.off;
      const end = pipePath3(e, pipeModules(e), pipeZ(e)).pts[1];
      ok(Math.abs(Math.hypot(end[0] - q.p.x, end[1] - q.p.y) - k) < 1, 'the end is moved into the wall once: ' + k);
      ok(dist3(job.P, end) < 1.5, 'the elbow of a riser in the wall stands at its end');
    }
    {
      const { q } = inst('tece-9300000', 'left', 'knauf', 'in');
      const w = WALLS.knauf;
      ok(Math.abs(q.p.y - w.a.y) < w.th / 2, 'the inlet of an installation in the frame is inside the wall: ' + q.p.y);
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
