// «Открыть автотрассу воды в MEP» (plumbing/asm-water-mep.js wtrFromAuto, blocks/mep mepmFromAuto): the auto route of the water of the demo house
// «modern» and of the demo flat (the flat has no water manifold: one is put at the riser and the route is laid) becomes the assemblies ХВС and ГВС by one
// undo step; the TECE fittings of the route are parts at their places, the pipes between them — pieces and free pieces of the coil, the joints meet and
// are linked, the ends at the manifold and at the fixtures are docked, the holders of the route are fasteners of the assemblies; the rows of the fittings
// and of the press sleeves are those of the auto route, the metres of the pipe differ only by the pipe inside the fittings; undo brings the route back.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    const names = fn => {
      const m = new Map();
      fn((s_, k, init, f) => {
        const r = { q: 0, ids: [] };
        f(r);
        m.set(init.name, (m.get(init.name) || 0) + r.q);
      });
      return m;
    };
    const open = (label, o = {}) => {
      const pipes = S.ents.filter(e => e.type === 'pipe' && e.gen === 'water');
      ok(pipes.length >= 2, label + ': the auto route of the water is there: ' + pipes.length);
      const sp0 = new Map();
      for (const e of pipes) for (const [n, q] of names(put => XT.pipe.spec(e, put))) sp0.set(n, (sp0.get(n) || 0) + q);
      const depth = documentState.undoS.length;
      MEPM.sysId = 'teceflex';
      const st = mepmFromAuto();
      const as = S.ents.filter(e => e.type === 'asm');
      ok(st && documentState.undoS.length === depth + 1, label + ': opened by one undo step');
      ok(
        as.length === 2 && as.some(a => a.sys === 'teceflex') && as.some(a => a.sys === 'teceflex-gvs'),
        label + ': the assemblies ХВС and ГВС: ' + as.map(a => a.sys)
      );
      ok(
        asmVariantOf('water') === 'man' && !S.ents.some(e => e.type === 'pipe' && e.gen === 'water'),
        label + ': the auto route is kept aside'
      );
      const sp1 = new Map();
      for (const a of as) for (const [n, q] of names(put => XT.asm.spec(a, put))) sp1.set(n, (sp1.get(n) || 0) + q);
      // the fittings and the press sleeves: the same rows
      for (const [n, q] of sp0)
        if (/^TECE /.test(n))
          ok(Math.abs((sp1.get(n) || 0) - q) < 1e-6, `${label}: the row «${n}»: ${q} → ${sp1.get(n) || 0}`);
      for (const [n, q] of sp1) if (/^TECE /.test(n)) ok(sp0.has(n), `${label}: no new row «${n}» (${q})`);
      // the metres of the pipe: the assembly does not count the pipe inside the fittings (a few cm a fitting)
      for (const [n, q] of sp0)
        if (/^Труба PE-Xc.*· (В1|Т3)$/.test(n)) {
          const q1 = sp1.get(n) || 0;
          ok(q1 <= q + 0.01 && q1 >= q * 0.9, `${label}: the metres «${n}»: ${q.toFixed(2)} → ${q1.toFixed(2)}`);
        }
      for (const a of as) {
        const Y = asmSys(a.sys),
          kit = Y.kit;
        // a joint that was not made: two free ports of two parts near one another
        const free = asmPortsW(a).filter(q => q.free);
        for (let i = 0; i < free.length; i++)
          for (let j = i + 1; j < free.length; j++)
            ok(
              free[i].part === free[j].part || Math.hypot(...[0, 1, 2].map(k => free[i].p[k] - free[j].p[k])) > 150,
              `${label} ${a.sys}: an open joint of two parts`
            );
        ok(free.length <= (o.free || 0), `${label} ${a.sys}: open ports ${free.length}`);
        ok(
          (a.ext || []).length >= 2,
          `${label} ${a.sys}: docked with the manifold and the fixtures: ${(a.ext || []).length}`
        );
        // every link joins ports that meet, by the rules
        for (const c of asmChecks(a))
          ok(!/не совпадают по месту|нужен переход|не соединяются/.test(c.msg), `${label} ${a.sys}: ${c.msg}`);
        if (!o.clash)
          ok(!asmClash(a).length, `${label} ${a.sys}: the parts do not intersect: ${asmClash(a).map(c => c.msg)}`);
        ok(
          a.parts.some(p => p.k === 'lib' && /^tece-76/.test(p.prm.rec)),
          `${label} ${a.sys}: the TECE fittings are parts`
        );
        ok(
          a.parts.filter(p => p.k === 'run').every(p => kit.ports(p).length === 2),
          `${label} ${a.sys}: the pieces have two ports`
        );
      }
      const hold0 = [...sp0].filter(([n]) => /Держатель-гребёнка/.test(n)).reduce((s, x) => s + x[1], 0),
        hold1 = as.reduce((s, a) => s + asmSummary(a).fixes, 0);
      ok(
        hold1 > 0 && hold1 <= hold0 && hold1 >= hold0 * 0.75,
        `${label}: the holders of the route on the straight pieces are fasteners: ${hold0} → ${hold1}`
      );
      undo();
      ok(
        !S.ents.some(e => e.type === 'asm') &&
          asmVariantOf('water') === 'auto' &&
          S.ents.filter(e => e.type === 'pipe' && e.gen === 'water').length === pipes.length,
        label + ': undo brings the auto route back'
      );
      return st;
    };
    // --- 1. the demo house «modern»: the manifold, a sink, a cistern of an installation, a boiler
    sample('modern');
    documentState.docVer++;
    ok(!waterGenerate().err, 'modern: the route is laid');
    documentState.docVer++;
    // (the elbow 768016 of the route stands 31 mm off the inlet of the cistern of the installation: it is not docked — an open port, as the route has it)
    open('modern', { free: 1 });
    // --- 2. the demo flat: a manifold of the water at the riser of the water, the route is laid and opened
    sample('flat');
    documentState.docVer++;
    const rw = S.ents.find(e => e.type === 'fix' && e.kind === 'riserW');
    let best = null,
      bd = 1e9;
    for (const x of S.ents.filter(e => e.type === 'wall')) {
      const i = wallInfo(x);
      const t = Math.max(0, Math.min(i.L, (rw.p.x - x.a.x) * i.u.x + (rw.p.y - x.a.y) * i.u.y));
      const dd = dist(add(x.a, mul(i.u, t)), rw.p);
      if (dd < bd) {
        bd = dd;
        best = { x, t };
      }
    }
    const pl = placeOnWall(add(best.x.a, mul(wallInfo(best.x).u, Math.max(400, best.t - 600))), 'wall');
    addEnt({
      type: 'fix',
      kind: 'manifold',
      p: pl.p,
      rot: pl.rot,
      host: pl.host,
      z: 0,
      cfg: mfDefault('water', 'plumber'),
      layer: ensureLayer('Сантехника')
    });
    documentState.docVer++;
    ok(!waterGenerate().err, 'flat: the route is laid');
    documentState.docVer++;
    // (the route of the flat folds back at a drop to the floor and crosses ХВС with ГВС at the floor outlet: the intersections are the route's own)
    open('flat', { clash: true, free: 1 });
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
