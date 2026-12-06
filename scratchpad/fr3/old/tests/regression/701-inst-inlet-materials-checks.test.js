// W9. The angle fitting at the cistern inlet by material: PEX Ø16 / 20 / 25 and metal-plastic Ø16 / 20 (TECE wall elbow + the press sleeve of its family 704xxx / 734xxx), PPR Ø20 / 32 (the PPR elbow
// with a thread, fitPortStub) for a riser, a clicked end and a horizontal run; the specification names the elbow; the check «Подвод к бачку без углового фитинга» for a pipe that goes along the inlet
// or at a slant and no remark for a pipe that has the elbow; the pipe tool at a port draws the vertical piece at the start as well (the pipe leaves the port down to the run).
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
    addEnt({
      type: 'wall',
      a: P(-1500, 4000),
      b: P(400000, 4000),
      th: 200,
      h: 2700,
      z: 0,
      wt: 'wt_gb',
      layer: 'Стены'
    });
    const host = S.ents[0].id;
    const MAT = { pex: 'PE-Xc (PEX) сшитый полиэтилен', mp: 'Металлопластик PE-Al-PE', ppr: 'PPR PN20 армированный' };
    let X = 0;
    const inst = side => {
      X += 1500;
      const f = addEnt({
        type: 'fix',
        kind: 'wcinst',
        p: P(X, 3900),
        rot: 0,
        host,
        z: 0,
        cfg: { ...FIXK.wcinst.cfg(), mount: 'wall', inst: 'tece-9300000', inSide: side, pan: 'roca-meridian-w' },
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
        mat: MAT[mat],
        pts: pts.map(p => Object.assign(P(p[0], p[1]), p[2] != null ? { z: p[2] } : {})),
        z: z == null ? 1000 : z,
        layer: 'Водоснабжение',
        ins: 0
      });
    const specOf = e => {
      const rows = new Map();
      XT.pipe.spec(e, (s_, k, init, fn) => {
        if (!rows.has(k)) rows.set(k, { name: init.name, u: init.u, q: 0, ids: [] });
        fn(rows.get(k));
      });
      return [...rows.values()].map(r => r.name).join(' | ');
    };
    const remarks = e => validate().filter(i => i.id === e.id && /Подвод к бачку без углового фитинга/.test(i.msg));
    // --- 1. the materials
    const art = { 16: '768016', 20: '768020', 25: '768025' };
    const sl = { pex: '7040', mp: '7345' };
    for (const [mat, d] of [
      ['pex', 16],
      ['pex', 20],
      ['pex', 25],
      ['mp', 16],
      ['mp', 20],
      ['ppr', 20],
      ['ppr', 32]
    ])
      for (const way of ['riser', 'plan', 'horiz']) {
        const { q } = inst('left');
        const pts =
          way === 'riser'
            ? [
                [q.p.x, q.p.y, 300],
                [q.p.x, q.p.y, q.z]
              ]
            : way === 'plan'
              ? [
                  [q.p.x, q.p.y - 500],
                  [q.p.x, q.p.y]
                ]
              : [
                  [q.p.x, q.p.y - 500, q.z],
                  [q.p.x, q.p.y, q.z]
                ];
        const e = pipe(pts, d, mat, way === 'plan' ? 300 : 1000);
        documentState.docVer++;
        const tag = `${mat}/${d}/${way}`;
        const names = specOf(e);
        if (mat === 'ppr') {
          ok(fitPortStub(e, 1) && fitPortStub(e, 1).thr === '1/2', tag + ': the PPR elbow with a thread');
          ok(fitPortStub(e, 1).P[2] === q.z, tag + ': the elbow stands at the port height: ' + fitPortStub(e, 1).P);
          ok(!fitEligible(e), tag + ': no TECE parts');
        } else {
          const job = (fitSites().get(e.id) || { own: [] }).own.find(j => j.kind === 'thrd');
          ok(
            job && job.m.art === art[d] && job.m.meta.fit === 'elbowf',
            tag + ': threaded elbow ' + art[d] + ': ' + (job && job.m.art)
          );
          ok(names.includes('TECE ' + art[d]), tag + ': the specification names the elbow: ' + names);
          ok(new RegExp('TECE ' + sl[mat] + String(d)).test(names), tag + ': the sleeve of the family: ' + names);
        }
        ok(remarks(e).length === 0, tag + ': no remark for a pipe with the elbow');
      }
    // --- 2. the remarks: along the inlet, at a slant
    {
      const { q } = inst('left');
      const dx = q.dirW[0];
      const straight = pipe(
        [
          [q.p.x + 500 * dx, q.p.y, q.z],
          [q.p.x, q.p.y, q.z]
        ],
        20,
        'pex'
      );
      const slant = pipe(
        [
          [q.p.x + 400 * dx, q.p.y - 400, q.z],
          [q.p.x, q.p.y, q.z]
        ],
        20,
        'pex'
      );
      documentState.docVer++;
      issVer = -1;
      const r1 = remarks(straight),
        r2 = remarks(slant);
      ok(r1.length === 1 && /вдоль входа/.test(r1[0].msg), 'a straight approach: ' + r1.map(i => i.msg));
      ok(r2.length === 1 && /под углом/.test(r2[0].msg), 'a slant approach: ' + r2.map(i => i.msg));
      ok(/^Подвод к бачку без углового фитинга — /.test(r1[0].msg), 'the wording');
    }
    // --- 3. the tool at the start: a click on the port starts the pipe with the vertical piece down to the run
    {
      const { q } = inst('right');
      startCmd('pipe', mkPipe({ sys: 'hvs', d: 20, mat: MAT.pex, z: 300 }));
      deliverPoint(P(q.p.x, q.p.y));
      deliverPoint(P(q.p.x + 700, q.p.y - 600));
      finishIf(commandsState.cmd.onEnter());
      if (commandsState.cmd) endCmd();
      const e = S.ents[S.ents.length - 1];
      const zs = pipeZ(e);
      ok(
        e.pts.length === 3 && Math.abs(zs[0] - q.z) < 1 && zs[1] === 300 && zs[2] === 300,
        'the start at the port: ' + zs
      );
      documentState.docVer++;
      const job = (fitSites().get(e.id) || { own: [] }).own.find(j => j.kind === 'thrd');
      ok(job && Math.abs(job.P[2] - q.z) < 1, 'the elbow at the start of the pipe');
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
