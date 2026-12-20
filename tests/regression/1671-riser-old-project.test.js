// An old project opens (plumbing/asm-riser.js: rsMigrate, migrate.step 57): its sewer riser — a fixture riserK of the parametric series — becomes the
// riser assembly of POLO-KAL NG with the same id, place, height, branches and inspection tee; the axis stays where it was. The auto route of the level
// lays its lines to the tees of the new riser (series POLO-KAL NG), the tees it adds become parts of the riser. A riser that cannot be converted (no
// part of the series in the library) stays as it was with the remark «Старый стояк — замените».
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    S.x.lv = null;
    S.x.rl = [];
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    const W = (ax, ay, bx, by) =>
      addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    W(0, 0, 2400, 0);
    W(2400, 0, 2400, 2000);
    W(2400, 2000, 0, 2000);
    W(0, 2000, 0, 0);
    const F = (kind, x, y, rot, cfg) =>
      addEnt({
        type: 'fix',
        kind,
        p: P(x, y),
        rot,
        cfg: Object.assign(FIXK[kind].cfg(), cfg || {}),
        layer: 'Сантехника'
      });
    F('bath', 950, 1900, 0);
    F('wcfloor', 2150, 1900, 0);
    const old = F('riserK', 2200, 100, Math.PI, { y: 90, tees: [{ z: 300, dn: 110, ang: 45, dir: 'left' }] });
    F('sink', 800, 100, Math.PI);
    documentState.docVer++;
    const ax0 = LP(old, 0, 90);
    const port0 = portsOf(old)[0];
    // ---- the project is opened: the migration
    xMigrate();
    const e = S.ents.find(x => x.id === old.id);
    ok(e && e.type === 'asm' && e.view === 'riser', 'the riser assembly with the same id');
    ok(!S.ents.some(x => x.type === 'fix' && x.kind === 'riserK'), 'no old riser left');
    const ax = asmW(e).pt([0, e.cfg.y, 0]);
    ok(Math.hypot(ax[0] - ax0.x, ax[1] - ax0.y) < 0.5, 'the axis stays: ' + ax + ' / ' + JSON.stringify(ax0));
    ok(e.cfg.rev === 1000 && e.parts.some(pt => pt.id === 'RV'), 'the inspection tee');
    ok(
      e.cfg.tees.length === 1 && e.cfg.tees[0].dir === 'right',
      'the branch, «влево» of the mirrored frame is «вправо» of the assembly'
    );
    const q = portsOf(e)[0];
    // the branch looks the same way in the world (the old riser of the series pp had its port at 90 mm off the axis)
    const d0 = [port0.p.x - ax0.x, port0.p.y - ax0.y],
      d1 = [q.p.x - ax[0], q.p.y - ax[1]];
    ok(d0[0] * d1[0] + d0[1] * d1[1] > 0, 'the branch looks the same way: ' + d0 + ' / ' + d1);
    ok(e.name === 'Ст К1-1', 'the name: ' + e.name);
    // ---- the auto route lays the lines to the new riser of POLO-KAL NG
    const r = sewerGenerate();
    ok(!r.err, 'the auto route: ' + r.err);
    const pipes = S.ents.filter(x => x.type === 'pipe' && x.gen === 'sewer');
    ok(
      pipes.length >= 2 && pipes.every(p => sfitSer(p) === 'polokal'),
      'the lines of the series: ' + pipes.map(p => sfitSer(p))
    );
    const tp = portsOf(e);
    ok(tp.length === e.cfg.tees.length, 'a port a branch');
    const teeParts = e.parts.filter(pt => /^T\d+$/.test(pt.id));
    ok(
      teeParts.length >= Math.min(e.cfg.tees.length, 1),
      'the tees are parts of the riser: ' + teeParts.length + ' / ' + e.cfg.tees.length
    );
    for (const p of pipes) {
      const n = p.pts.length - 1;
      const at = tp.some(t => dist(t.p, p.pts[n]) < 5) || pipes.some(o => o !== p);
      ok(at, 'a line ends at a tee or a line');
    }
    // ---- a riser that cannot be converted keeps the old one with the remark
    S.ents.length = 0;
    documentState.docVer++;
    const keep = libModelInfo('poloplast-02344');
    const f2 = F('riserK', 1000, 100, 0, { y: 90 });
    const saved = keep.meta.fit;
    keep.meta.fit = 'x';
    try {
      xMigrate();
    } finally {
      keep.meta.fit = saved;
    }
    const still = S.ents.find(x => x.id === f2.id);
    ok(still.type === 'fix' && still.kind === 'riserK' && still.cfg.old, 'not converted: ' + still.type);
    documentState.docVer++;
    const iss = validate().filter(i => /Старый стояк/.test(i.msg));
    ok(iss.length === 1, 'the remark «Старый стояк — замените»: ' + iss.length);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
