// The variants «auto / manual» of a system (blocks/assembly/asm-variants.js, decision of the owner 2026-12-18): the project keeps both the auto route of
// the sewer and its manual assembly; asmVariantSet switches the active one by one undo step; the variant that is not active takes no part in the plan, the
// specification and the checks; while the manual variant is active the generator lays nothing and never touches the assembly; the store is a part of the
// project (S.x.asmVar) and survives save / open.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const wt = S.wtypes[0].id;
    const W = (ax, ay, bx, by) => addEnt({ type: 'wall', a: P(ax, ay), b: P(bx, by), th: 200, h: 2700, z: 0, wt, layer: 'Стены' });
    W(0, 0, 2400, 0);
    W(2400, 0, 2400, 2000);
    W(2400, 2000, 0, 2000);
    W(0, 2000, 0, 0);
    const F = (kind, x, y, rot) => addEnt({ type: 'fix', kind, p: P(x, y), rot, cfg: FIXK[kind].cfg(), layer: 'Сантехника' });
    F('wcfloor', 2150, 1900, 0);
    F('riserK', 2200, 100, Math.PI);
    F('sink', 800, 100, Math.PI);
    documentState.docVer++;
    const autoN = () => S.ents.filter(e => e.type === 'pipe' && e.gen === 'sewer').length,
      asmN = () => S.ents.filter(e => e.type === 'asm').length;
    // --- 1. a project without the record: the auto variant, nothing kept
    ok(asmVariantKinds().includes('k') && asmVariantKinds().includes('water'), 'the systems with variants: ' + asmVariantKinds());
    ok(asmVariantOf('k') === 'auto' && !S.x.asmVar, 'an old project: the auto variant, no record');
    ok(asmVariantSet('k', 'auto').same && !S.x.asmVar, 'the same variant: nothing is written');
    ok(!asmVariantSet('nope', 'man').ok && !asmVariantSet('k', 'x').ok, 'an unknown system / variant is refused');
    // --- 2. the auto route is laid
    const r = sewerGenerate();
    ok(!r.err && autoN() >= 2, 'the generator laid the route: ' + (r.err || autoN()));
    const n0 = autoN();
    const sewRows = () => ((gather(false).xs.find(t => t[0] === 'Канализация') || [0, []])[1] || []).reduce((s, x) => s + x.q, 0);
    documentState.docVer++;
    const q0 = sewRows();
    ok(q0 > 0, 'the auto route is in the specification');
    const autoIds = S.ents.filter(e => e.gen === 'sewer').map(e => e.id);
    // --- 3. the manual variant on: the auto route leaves the document by one undo step and is kept
    const depth = documentState.undoS.length;
    let sw = asmVariantSet('k', 'man');
    ok(sw.ok && sw.on === 'man' && sw.out === n0 && sw.back === 0, 'switched to manual: ' + JSON.stringify(sw));
    ok(documentState.undoS.length === depth + 1, 'the switch is one undo step');
    ok(autoN() === 0 && asmVariantOf('k') === 'man', 'the auto route is not in the document');
    const I = asmVariantInfo('k');
    ok(I.on === 'man' && I.auto === n0 && I.man === 0 && I.kept === n0, 'the kept variant: ' + JSON.stringify(I));
    documentState.docVer++;
    ok(sewRows() === 0, 'the kept variant is not in the specification');
    ok(S.ents.filter(e => e.type === 'fix').length === 3 && S.ents.filter(e => e.type === 'wall').length === 4, 'nothing else is touched');
    // --- 4. while the manual variant is active the generator lays nothing
    const g = sewerGenerate();
    ok(g.err && /активен ручной вариант/.test(g.err) && autoN() === 0, 'the generator is refused: ' + g.err);
    ok(!waterGenerate().err || !/ручной вариант/.test(waterGenerate().err), 'the water supply has its own variant (auto)');
    // the assembly is made by hand
    const Y = asmSys('polokal');
    const e = asmAdd('polokal', {
      name: 'К1 ручная',
      p: P(600, 400),
      z: 80,
      fill(a) {
        asmLine(Y, a, [0, 0, 0], [1200, 0, 0], 50);
      }
    });
    documentState.docVer++;
    ok(asmN() === 1 && asmVariantInfo('k').man === 1, 'the manual variant has its assembly');
    const qm = sewRows();
    ok(qm === e.parts.length, 'the specification is the manual one: ' + qm);
    // --- 5. back to auto: the assembly is kept, the route comes back with its ids; the generator does not touch the assembly
    sw = asmVariantSet('k', 'auto');
    ok(sw.ok && sw.out === 1 && sw.back === n0, 'switched back: ' + JSON.stringify(sw));
    ok(autoN() === n0 && asmN() === 0, 'the auto route is back, the assembly is kept aside');
    ok(JSON.stringify(S.ents.filter(x => x.gen === 'sewer').map(x => x.id).sort()) === JSON.stringify(autoIds.slice().sort()), 'with the same ids');
    documentState.docVer++;
    ok(sewRows() === q0, 'the specification is the auto one again');
    const g2 = sewerGenerate();
    ok(!g2.err && autoN() === n0, 'the generator works again and replaces only its own pipes');
    ok(asmVariantInfo('k').man === 1 && Object.values(S.x.asmVar)[0].k.off.length === 1 && Object.values(S.x.asmVar)[0].k.off[0].name === 'К1 ручная', 'the kept assembly is untouched by the generator');
    // --- 6. undo / redo of a switch; the store is saved with the project
    undo(); // the generator run
    undo(); // the switch to auto
    ok(asmVariantOf('k') === 'man' && asmN() === 1 && autoN() === 0, 'undo of the switch: the manual variant again');
    redo();
    ok(asmVariantOf('k') === 'auto' && asmN() === 0 && autoN() === n0, 'redo');
    const txt = snapshot();
    ok(/"asmVar"/.test(txt) && /К1 ручная/.test(txt), 'both variants are in the project file');
    restore(txt, true);
    documentState.docVer++;
    ok(asmVariantOf('k') === 'auto' && autoN() === n0 && asmVariantInfo('k').man === 1, 'opened again: the active variant and the kept one');
    sw = asmVariantSet('k', 'man');
    ok(sw.ok && asmN() === 1 && autoN() === 0 && S.ents.find(x => x.type === 'asm').parts.length === e.parts.length, 'the kept assembly comes back whole after the reopening');
    ok(asmChecks(S.ents.find(x => x.type === 'asm')).every(c => c.sev !== 'bad'), 'and is a working assembly');
    // the selection does not keep the elements that left
    asmVariantSet('k', 'auto');
    selSet(S.ents.filter(x => x.gen === 'sewer').map(x => x.id));
    asmVariantSet('k', 'man');
    ok(S.sel.size === 0, 'the selection drops the elements put aside');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 150);
