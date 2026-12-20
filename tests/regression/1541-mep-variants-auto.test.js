// «Открыть автотрассу в MEP» and the variants «авто / вручную» (blocks/mep/mepm-mode.js over asmVariantSet): the auto route of the sewer of the level
// becomes an assembly — its pieces and fittings become parts at their places, with the same specification rows — by one undo step; the auto route is kept
// aside in the project and comes back by the switch; a route of a series the mode does not know is left as it is.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    const scene = sser => {
      S.ents.length = 0;
      if (S.x) delete S.x.asmVar;
      documentState.docVer++;
      const wt = S.wtypes[0].id;
      const W = (ax, ay, bx, by) =>
        addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
      W(0, 0, 3600, 0);
      W(3600, 0, 3600, 2400);
      W(3600, 2400, 0, 2400);
      W(0, 2400, 0, 0);
      const F = (kind, x, y, rot, cfg) =>
        addEnt({
          type: 'fix',
          kind,
          p: P(x, y),
          rot,
          cfg: { ...FIXK[kind].cfg(), ...(cfg || {}) },
          layer: 'Сантехника'
        });
      F('wcfloor', 900, 500, 0);
      F('sink', 1900, 100, Math.PI);
      F('riserK', 3300, 300, Math.PI, sser ? { sser } : {});
      documentState.docVer++;
      const g = sewerGenerate();
      ok(g && !g.err, 'the auto route is laid: ' + JSON.stringify(g && g.err));
      documentState.docVer++;
    };
    const names = fn => {
      const m = new Map();
      fn((s_, k, init, f) => {
        const r = { q: 0, ids: [] };
        f(r);
        m.set(init.name, (m.get(init.name) || 0) + r.q);
      });
      return m;
    };
    // --- 1. the auto route of the series POLO-KAL NG
    scene('polokal');
    const pipes = S.ents.filter(e => e.type === 'pipe' && e.gen === 'sewer');
    ok(pipes.length >= 2 && pipes.every(e => e.sser === 'polokal'), 'the auto route is of the series of the riser');
    const sp0 = new Map();
    for (const e of pipes) for (const [n, q] of names(put => XT.pipe.spec(e, put))) sp0.set(n, (sp0.get(n) || 0) + q);
    const depth = documentState.undoS.length;
    MEPM.sysId = 'polokal';
    const st = mepmFromAuto();
    const a = S.ents.find(e => e.type === 'asm');
    ok(st && a && documentState.undoS.length === depth + 1, 'one undo step: ' + (documentState.undoS.length - depth));
    ok(
      !S.ents.some(e => e.type === 'pipe') && asmVariantOf('k') === 'man',
      'the pipes of the auto route left the document, the manual variant is active'
    );
    const vi = asmVariantInfo('k');
    ok(
      vi.auto === pipes.length && vi.man === 1 && vi.kept === pipes.length,
      'the auto route is kept aside in the project: ' + JSON.stringify(vi)
    );
    ok(
      st.parts === a.parts.length && st.parts >= 8 && st.links >= st.parts - st.clamps - 2 && st.docks >= 2 && st.open === 0,
      'the parts are linked and docked: ' + JSON.stringify(st)
    );
    // the pipes and the fittings give the same rows as the auto route gave (the clamps and the cuffs of the auto route are not parts of the assembly)
    const sp1 = names(put => XT.asm.spec(a, put));
    const own = n => /POLO-KAL NG/.test(n) && !/ASV/.test(n);
    const want = [...sp0].filter(([n]) => own(n)).sort(),
      got = [...sp1].filter(([n]) => own(n)).sort();
    ok(
      JSON.stringify(want) === JSON.stringify(got),
      'the same rows of pipes and fittings:\n' + JSON.stringify(want) + '\n' + JSON.stringify(got)
    );
    ok(
      a.parts.every(p => p.p.every(isFinite) && p.r.flat().every(isFinite)),
      'every part has its place'
    );
    ok(asmAutoBlock('k') !== '' && sewerGenerate().err, 'with the manual variant the generator does not lay the route');
    // the switch back and forth
    mepmVariant('auto');
    ok(
      asmVariantOf('k') === 'auto' &&
        S.ents.filter(e => e.type === 'pipe').length === pipes.length &&
        !S.ents.some(e => e.type === 'asm'),
      'the switch «авто» brings the auto route back and puts the assembly aside'
    );
    mepmVariant('man');
    ok(
      asmVariantOf('k') === 'man' &&
        S.ents.some(e => e.type === 'asm' && e.id === a.id) &&
        !S.ents.some(e => e.type === 'pipe'),
      'the switch «вручную» brings the assembly back with its id'
    );
    undo();
    undo();
    undo();
    ok(
      asmVariantOf('k') === 'auto' &&
        S.ents.filter(e => e.type === 'pipe').length === pipes.length &&
        !S.ents.some(e => e.type === 'asm'),
      'three undo steps: the project as before the opening'
    );
    // --- 2. a route of another series is not opened without the consent to lay it again of the series of the assembly (test 1546 — the consent)
    scene('');
    const n0 = S.ents.filter(e => e.type === 'pipe').length,
      d0 = documentState.undoS.length;
    const st2 = mepmFromAuto({ convert: false });
    ok(
      !st2 &&
        asmVariantOf('k') === 'auto' &&
        S.ents.filter(e => e.type === 'pipe').length === n0 &&
        documentState.undoS.length === d0 &&
        !S.ents.some(e => e.type === 'asm'),
      'a route of another series stays as it is, nothing is switched'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
