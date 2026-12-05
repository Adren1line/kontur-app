// A pipe that crosses itself goes round its own earlier segment (owner 2026-12-06): the later segment (by the order of the vertices) makes the same crossover
// as over another pipe of the same diameter — four 45° elbows for PPR (+4 rows of the specification), an arc for a PEX pipe. Not crossings: neighbouring segments,
// a deliberate joining to itself (an end or a vertex within the tee tolerance of a segment of its own body), parallel segments, segments on different levels.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    const PPR = 'PPR PN20 армированный',
      PEX = 'PE-Xc (PEX) сшитый полиэтилен';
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
    const names = e => pipeFittings(e).map(f => f.name);
    const cross = e => pipeCross().filter(c => c.by === e.id);
    const key = c => ({ e45: !!c.e45, flex: !!c.flex, dz: c.dz, Lh: c.Lh, top: c.top, ramp: c.ramp, n: c.n });
    const LOOP = [[0, 0], [3000, 0], [3000, 1500], [1500, 1500], [1500, -1000]];
    const reset = () => {
      S.ents.length = 0;
      redo();
    };
    reset();

    // --- 1. a PPR loop: the same crossover as over a foreign pipe of the same diameter
    const loop = pipe(20, LOOP);
    redo();
    let c = cross(loop);
    ok(c.length === 1 && c[0].e45 && c[0].self && c[0].ot === loop.id && c[0].ots.length === 1, 'one self crossover: ' + JSON.stringify(c));
    ok(c[0].i === 3, 'on the later segment: ' + c[0].i);
    const self1 = key(c[0]);
    reset();
    pipe(20, [[0, 0], [3000, 0]]);
    const hi = pipe(20, [[1500, -1000], [1500, 1000]]);
    redo();
    const foreign = cross(hi).concat(pipeCross().filter(x => x.by !== hi.id));
    ok(foreign.length === 1, 'foreign: ' + JSON.stringify(foreign));
    ok(JSON.stringify(key(foreign[0])) === JSON.stringify(self1), 'same parameters as over a foreign pipe: ' + JSON.stringify(key(foreign[0])) + ' vs ' + JSON.stringify(self1));
    reset();
    const lp = pipe(20, LOOP);
    redo();
    ok(names(lp).filter(n => n === 'Угольник 45° Ø20').length === 4, 'four 45° elbows in the rows: ' + names(lp).join(' | '));
    const pp = pipePath3(lp, pipeModules(lp), pipeZ(lp)).pts;
    const hump = pp.filter(q => Math.abs(q[0] - 1500) < 0.5 && q[1] < 1500 && q[1] > -1000);
    ok(hump.length >= 4, 'the hump is on the later segment x=1500: ' + JSON.stringify(pp));
    ok(!pp.some(q => Math.abs(q[1]) < 0.5 && q[0] > 100 && q[0] < 2900 && q[2] !== pp[0][2] && Math.abs(q[0] - 1500) > 0.5), 'the earlier segment is straight');
    const iss = [];
    pipeCrossIssues((e, l, t) => iss.push(t));
    ok(iss.length === 1 && /сама себя/.test(iss[0]) && /четырьмя угольниками 45°/.test(iss[0]), 'the remark: ' + iss.join(' | '));

    // --- 2. a PEX loop: an arc (flex)
    reset();
    const px = pipe(16, LOOP, { mat: PEX });
    redo();
    c = cross(px);
    ok(c.length === 1 && c[0].flex && !c[0].e45 && c[0].self, 'PEX: an arc: ' + JSON.stringify(c));
    const selfPex = key(c[0]);
    reset();
    pipe(16, [[0, 0], [3000, 0]], { mat: PEX });
    const hp = pipe(16, [[1500, -1000], [1500, 1000]], { mat: PEX });
    redo();
    const fx = pipeCross().filter(x => x.by === hp.id);
    ok(fx.length === 1 && JSON.stringify(key(fx[0])) === JSON.stringify(selfPex), 'the same arc as over a foreign PEX pipe: ' + JSON.stringify(key(fx[0])) + ' vs ' + JSON.stringify(selfPex));

    // --- 3. exceptions: no crossover
    // (a) the end of the pipe lies on the body of its own segment (a ring)
    reset();
    pipe(20, [[0, 0], [3000, 0], [3000, 1500], [1500, 1500], [1500, 0]]);
    redo();
    ok(!pipeCross().length, '(a) a ring: no crossover');
    // (a') the end is within the tolerance of the body, the segment crosses it at a shallow angle farther than 40 mm from the end
    reset();
    pipe(20, [[0, 0], [3000, 0], [3200, -800], [2500, -85], [1500, 15]]);
    redo();
    ok(!pipeCross().length, "(a') an end on its own body: " + JSON.stringify(pipeCross()));
    // (b) a vertex lies on its own segment; the control with the vertex 40 mm away makes a crossover
    reset();
    pipe(20, [[0, 0], [3000, 0], [3000, 600], [1500, 15], [2500, -85], [2500, -800]]);
    redo();
    ok(!pipeCross().length, '(b) a vertex on its own segment: ' + JSON.stringify(pipeCross()));
    reset();
    pipe(20, [[0, 0], [3000, 0], [3000, 600], [1500, 40], [2500, -85], [2500, -800]]);
    redo();
    ok(pipeCross().length === 1 && pipeCross()[0].self, 'control: the vertex 40 mm away is a crossing: ' + JSON.stringify(pipeCross()));
    // (c) parallel close segments
    reset();
    pipe(20, [[0, 0], [3000, 0], [3000, 100], [0, 100]]);
    redo();
    ok(!pipeCross().length, '(c) parallel segments: no crossover');
    // neighbouring segments at an angle
    reset();
    pipe(20, [[0, 0], [3000, 0], [1000, 800]]);
    redo();
    ok(!pipeCross().length, 'neighbouring segments: no crossover');

    // --- 4. different levels: no crossover
    reset();
    pipe(20, [[0, 0, 1000], [3000, 0, 1000], [3000, 1500, 1300], [1500, 1500, 1300], [1500, -1000, 1300]]);
    redo();
    ok(!pipeCross().length, 'different levels: ' + JSON.stringify(pipeCross()));

    // --- 5. a sewer pipe cannot go round itself
    reset();
    pipe(50, LOOP, { sys: 'k', mat: 'ПП канализационная' });
    redo();
    const bad = [];
    pipeCrossIssues((e, l, t) => bad.push(l + ':' + t));
    ok(bad.length === 1 && /^bad:Канализационная труба №\d+ пересекает сама себя/.test(bad[0]), 'sewer: ' + bad.join(' | '));

    // --- 6. a pipe without self-crossings is not changed
    reset();
    pipe(20, [[0, 0], [3000, 0], [3000, 1500], [0, 1500]]);
    redo();
    ok(!pipeCross().length, 'a plain pipe: nothing');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
