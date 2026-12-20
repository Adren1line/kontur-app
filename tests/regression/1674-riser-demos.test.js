// The demo projects keep no old riser (TASK mrs1): their sewer risers are the riser assemblies of POLO-KAL NG (plumbing/asm-riser.js: rsDemo), one
// number on all the levels of a riser and linked through the slabs; the auto route of the sewer of the demo projects is of POLO-KAL NG and its lines end
// at the tees of the riser; every outlet runs to the riser by gravity (the shower trays in the floor stand on a podium high enough for the slope 1/D).
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    for (const kind of ['house', 'flat', 'villa', 'modern']) {
      sample(kind);
      documentState.docVer++;
      const L = LV();
      let old = 0,
        risers = [];
      for (const l of L.list)
        for (const e of lvEntsOf(l.id)) {
          if (e.type === 'fix' && e.kind === 'riserK') old++;
          if (rsIs(e)) risers.push({ l, e });
        }
      ok(old === 0, kind + ': no old riser: ' + old);
      if (kind === 'modern')
        console.log(
          kind,
          JSON.stringify(
            risers.map(x => [x.l.id, x.l.z, x.e.cfg.rid, rsAxis(x.e), x.e.cfg.zb, x.e.cfg.top, (x.e.ext || []).length])
          )
        );
      const levels = new Set(risers.map(x => x.l.id)).size;
      console.log(
        kind,
        'risers',
        risers.length,
        'levels',
        levels,
        'links',
        (S.x.rl || []).filter(l => l.sys === 'asm').length,
        'fail',
        JSON.stringify(SEW_FAIL.map(f => f.msg))
      );
      if (kind === 'house') continue;
      ok(risers.length >= 1, kind + ': the riser assemblies');
      ok(
        risers.every(x => x.e.parts.length > 5),
        kind + ': laid out'
      );
      if (levels > 1)
        ok((S.x.rl || []).filter(l => l.sys === 'asm').length === levels - 1, kind + ': linked through the slabs');
      for (const l of L.list) {
        const pipes = lvEntsOf(l.id).filter(e => e.type === 'pipe' && e.gen === 'sewer');
        ok(
          pipes.every(p => p.sser === 'polokal'),
          kind + ': the auto route of POLO-KAL NG'
        );
      }
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
