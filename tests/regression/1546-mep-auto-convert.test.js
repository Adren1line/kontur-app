// «Открыть автотрассу в MEP» on an auto route of another series (blocks/mep/mepm-mode.js: mepmFromAuto; plumbing/asm-sewer.js: autoForeign,
// autoConvert): the demo house keeps the sewer of the typical parts «ПП». The mode asks first; after «yes» the riser takes the series POLO-KAL NG, the
// route is laid again of its parts (inside the mode, where the generators do not run otherwise) and becomes the assembly — by ONE undo step, which
// brings back the old route and the old series of the riser. After «no» nothing changes. The route kept aside is the new one.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    sample('modern');
    // an old project opened in this version: its riser is the riser assembly of POLO-KAL NG (plumbing/asm-riser.js: rsMigrate), its auto route
    // stays of the typical parts «ПП» (the demo projects themselves are of POLO-KAL NG since mrs1)
    for (const e of S.ents) if (e.type === 'pipe' && e.gen === 'sewer') delete e.sser;
    documentState.docVer++;
    const state = () =>
      JSON.stringify([
        S.ents.filter(e => e.type === 'pipe' && e.gen === 'sewer').map(e => [e.id, e.sser || 'pp', e.pts.length]),
        S.ents.filter(e => rsIs(e)).map(e => [e.id, e.cfg.sser || 'pp', (e.cfg.tees || []).length]),
        S.ents.filter(e => e.type === 'asm' && !rsIs(e)).length
      ]);
    const before = state();
    const old = S.ents.filter(e => e.type === 'pipe' && e.gen === 'sewer');
    ok(
      old.length >= 2 && old.every(e => (e.sser || 'pp') !== 'polokal'),
      'the demo keeps a route of the old series: ' + before
    );
    const Y = asmSys('polokal');
    ok(Y.autoForeign(old) && /ПП/.test(Y.autoForeign(old).n), 'the system knows the route is of another series');
    MEPM.sysId = 'polokal';
    MEPM.on = true; // the mode is on: the generators are blocked for everything but the conversion
    ok(
      sewerGenerate().err && /MEP-режим/.test(sewerGenerate().err),
      'the auto route is not laid inside the mode by itself'
    );
    // --- «no»: nothing changes, no undo step
    const depth = documentState.undoS.length;
    let asked = '';
    globalThis.confirm = msg => {
      asked = msg;
      return false;
    };
    ok(!mepmFromAuto(), 'refused');
    ok(
      /ПП/.test(asked) && /POLO-KAL NG/.test(asked) && /одним шагом/.test(asked),
      'the question names the two series: ' + asked
    );
    ok(state() === before && documentState.undoS.length === depth, 'a refusal changes nothing');
    ok(!mepmFromAuto({ convert: false }) && state() === before, 'the same by the option');
    // --- «yes»: the route is laid again of the series and opened, one undo step
    globalThis.confirm = () => true;
    const st = mepmFromAuto();
    ok(st && st.converted && st.parts > 10, 'converted and opened: ' + JSON.stringify(st));
    ok(documentState.undoS.length === depth + 1, 'one undo step: ' + (documentState.undoS.length - depth));
    const as = S.ents.filter(e => e.type === 'asm' && !rsIs(e));
    ok(as.length === 1 && asmVariantOf('k') === 'man', 'the manual variant is active');
    ok(!S.ents.some(e => e.type === 'pipe' && e.gen === 'sewer'), 'the auto route left the document');
    ok(
      S.ents.filter(e => rsIs(e)).every(e => e.cfg.sser === 'polokal' && e.parts.length > 5),
      'the riser is of the series of the assembly'
    );
    const kit = Y.kit;
    ok(
      as[0].parts.every(pt => pt.k === 'clamp' || pt.k === 'run' || /^poloplast-/.test(pt.prm.rec)),
      'every part of the assembly is a part of the series'
    );
    const free = asmPortsW(as[0]).filter(q => q.free);
    ok(
      free.length === 0,
      'no open port on level 1 of the demo house: ' +
        free.map(q =>
          kit.name(
            as[0],
            as[0].parts.find(p => p.id === q.part)
          )
        )
    );
    ok(!asmChecks(as[0]).some(c => /Пересечение/.test(c.msg)), 'no intersection');
    // the route kept aside is the new one (of the series), the switch brings it back
    const info = asmVariantInfo('k');
    ok(info.kept >= 2, 'the auto route is kept in the project: ' + JSON.stringify(info));
    MEPM.on = false;
    ok(asmVariantSet('k', 'auto').ok, 'switched to the auto variant');
    const back = S.ents.filter(e => e.type === 'pipe' && e.gen === 'sewer');
    ok(back.length >= 2 && back.every(e => e.sser === 'polokal'), 'the auto variant is the route of the series');
    undo();
    // --- one undo: the old route and the old series of the riser
    undo();
    ok(state() === before, 'one undo brings back the route of the old series and the riser: ' + state());
    // --- a failure midway takes everything back: no riser on the level → the conversion cannot lay the route
    const Y2 = { ...Y };
    const keep = Y.autoConvert;
    Y.autoConvert = () => {
      pushUndo();
      for (const f of S.ents) if (f.type === 'fix' && f.kind === 'riserK') f.cfg.sser = 'polokal';
      return { ok: false, msg: 'проверка отказа' };
    };
    MEPM.on = true;
    const d2 = documentState.undoS.length;
    ok(!mepmFromAuto({ convert: true }), 'a failed conversion opens nothing');
    ok(state() === before && documentState.undoS.length === d2, 'and leaves the document as it was');
    Y.autoConvert = keep;
    MEPM.on = false;
    ok(Y2.ser === Y.ser, 'the record of the system is whole');
    // --- the demo flat: a route laid first of «ПП» (its own tee of the riser stands under the main one), then converted: the tee the route added
    // goes, the main tee stays — no second main tee, no open port, no intersection (sewer-gen.js: the lowest tee the route did not add stays)
    sample('flat');
    documentState.docVer++;
    ok(!sewerGenerate().err, 'flat: the route is laid');
    // the route of an old project: the typical parts «ПП»
    for (const e of S.ents) if (e.type === 'pipe' && e.gen === 'sewer') delete e.sser;
    documentState.docVer++;
    const rk = S.ents.find(e => rsIs(e));
    const t0 = rk.cfg.tees.filter(t => !t.gen).length;
    MEPM.sysId = 'polokal';
    MEPM.on = true;
    const sf = mepmFromAuto({ convert: true });
    MEPM.on = false;
    ok(sf && sf.converted && sf.open === 0, 'flat: converted with no open port: ' + JSON.stringify(sf));
    ok(
      rk.cfg.tees.filter(t => !t.gen).length === t0,
      'flat: the main tees of the riser are not doubled: ' + JSON.stringify(rk.cfg.tees)
    );
    const af = S.ents.find(e => e.type === 'asm' && !rsIs(e));
    ok(!asmChecks(af).some(c => /Пересечение/.test(c.msg)), 'flat: no intersection');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack || err);
  }
}, 0);
