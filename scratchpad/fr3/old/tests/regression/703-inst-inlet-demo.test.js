// W9. The demo project villa: the supply pipes of both installations (GROHE 38340001, the lines of the generator «Водоснабжение») end with the TECE wall threaded elbow 768020 at the inlet of the cistern, the
// elbow stands on the real end of the pipe, no remark «Подвод к бачку без углового фитинга»; the generator run again (ВОДОСНАБЖЕНИЕ) keeps the elbow at every inlet of an installation.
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
    sample('villa');
    documentState.docVer++;
    const insts = () => S.ents.filter(e => e.type === 'fix' && e.kind === 'wcinst');
    const feeds = f => {
      const q = portsOf(f).find(x => x.s === 'hvs');
      return S.ents.filter(e => e.type === 'pipe' && e.sys === 'hvs' && pipeEnds(e).some(en => dist(en.p, q.p) < 30));
    };
    const verify = tag => {
      ok(insts().length >= 2, tag + ': installations');
      for (const f of insts()) {
        const ps = feeds(f);
        ok(ps.length === 1, tag + ': one pipe at the inlet of ' + f.id + ': ' + ps.length);
        const s = fitSites().get(ps[0].id);
        const job = s && s.own.find(j => j.kind === 'thrd');
        ok(job && job.m.art === '768020', tag + ': threaded elbow 768020 at ' + f.id);
        const PP = pipePath3(ps[0], pipeModules(ps[0]), pipeZ(ps[0]));
        ok(
          Math.min(
            ...[PP.pts[0], PP.pts[PP.pts.length - 1]].map(p =>
              Math.hypot(p[0] - job.P[0], p[1] - job.P[1], p[2] - job.P[2])
            )
          ) < 1.5,
          tag + ': the elbow is on the end of the pipe'
        );
      }
      issVer = -1;
      ok(!validate().some(i => /Подвод к бачку без углового фитинга/.test(i.msg)), tag + ': no remark');
    };
    verify('demo');
    const r = waterGenerate({});
    ok(r.pipes && r.pipes.length > 0, 'the generator laid the lines');
    documentState.docVer++;
    verify('generated');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
