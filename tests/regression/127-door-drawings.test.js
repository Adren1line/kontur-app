setTimeout(() => {
  try {
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(6000, 0), th: 120, h: 2700, z: 0, wt: S.curWt, layer: 'Стены' });
    const mk = (t, cfg) => addEnt({ type: 'door', host: w.id, t, w: 900, h: 2100, cfg, layer: 'Двери' });
    // a normal door: parts, millings, seal, sheets
    const c1 = defDoorCfg();
    c1.hinges.type = 'card';
    c1.lock.type = 'cyl';
    c1.handle.type = 'norose';
    c1.stop.type = 'hidden';
    c1.thr = { type: 'drop' };
    const d1 = mk(1000, c1);
    changed();
    const D = doorDrawModel(d1);
    ok(D && D.parts.some(p => p.key === 'leaf') && D.parts.some(p => p.key === 'head'), 'leaf and frame parts');
    const leaf = D.parts.find(p => p.key === 'leaf');
    ok(leaf.T === 40 && leaf.B > 700 && leaf.L > 1900, 'leaf size ' + leaf.B + '×' + leaf.L);
    ok(D.mills.filter(m => m.kind === 'hinge' && m.part === 'leaf').length === 2, 'hinge mortises in the leaf');
    ok(D.mills.filter(m => m.kind === 'hinge' && m.part === 'post-h').length === 2, 'hinge mortises in the frame');
    ok(D.mills.some(m => m.kind === 'lock') && D.mills.some(m => m.kind === 'strike') && D.mills.some(m => m.kind === 'cyl'), 'lock, strike, cylinder');
    ok(D.mills.some(m => m.kind === 'handle' && m.d.recess), 'handle without a rosette: flush recess');
    ok(D.mills.filter(m => m.kind === 'stop').length === 2, 'hidden stop in leaf and head');
    ok(D.mills.some(m => m.kind === 'drop' && m.L === leaf.B - 20), 'drop threshold groove');
    ok(D.bs === 50, 'cylinder lock backset 50 (the drawing of the lock under a cylinder 85: 50 to the spindle)');
    // seal: 2 × leaf height + leaf width, +5 %
    const lh = D.M.zt - D.M.zb,
      lw = D.M.leaves[0].w;
    ok(Math.abs(D.seal.len - (2 * lh + lw) / 1000) < 1e-6, 'seal length ' + D.seal.len);
    ok(Math.abs(D.seal.buy - Math.ceil(D.seal.len * 1.05 * 10) / 10) < 1e-9, 'seal purchase');
    ok(D.hw.some(h => /Скрытый стопор/.test(h.name)) && D.hw.some(h => /автоматический/.test(h.name)), 'hardware rows');
    const SH = doorSheets(D);
    ok(SH.length >= 7, 'seven sheets and more: ' + SH.length);
    // the first sheet is the production sketch: elevation, both sections, sizes «for reference» with *, notes
    ok(SH[0].n === 'Эскиз', 'sketch first: ' + SH[0].n);
    const sk = SH[0].svg();
    for (const t of ['*(Полотно)', '(Проём)', '*(Коробка)', 'Кол-во дверей: 1 шт', 'Код двери: Д-' + d1.id, 'Коробка: ', 'Открывание: ', 'font-style="italic"'])
      ok(sk.includes(t), 'sketch has ' + t);
    ok(!/IBM Plex/.test(sk), 'draughting font on the door sheets');
    ok(doorHand(D.M) === (D.M.leaves[0].dir > 0 ? 'левое' : 'правое'), 'opening hand');
    ok(ddWrap('a bb ccc dddd', 6).join('|') === 'a bb|ccc|dddd', 'notes wrap');
    const twin = mk(2500, JSON.parse(JSON.stringify(c1)));
    changed();
    ok(doorTwins(d1) === 2, 'identical doors counted');
    S.ents.splice(S.ents.indexOf(twin), 1);
    documentState.docVer++;
    for (const sh of SH) {
      const svg = sh.svg();
      ok(!/NaN|undefined|Infinity/.test(svg), 'clean sheet ' + sh.n);
    }
    // 3D: the concealed parts are there and the handle sits at the backset
    const CAP = [];
    const _mg = meshGroup;
    meshGroup = (ms, o) => {
      CAP.push(...ms);
      return _mg(ms, o);
    };
    buildDoor3(d1);
    meshGroup = _mg;
    const tags = new Set(CAP.map(m => m.tag));
    for (const t of ['Замок (корпус)', 'Стопор (рельс)', 'Порог автоматический', 'Уплотнитель', 'Ручка'])
      ok(tags.has(t), '3D part ' + t);
    // every hinge type and every door mode builds its drawings
    for (const ht of Object.keys(HINGE_T))
      for (const mode of ['normal', 'hidden', 'entry']) {
        const c = defDoorCfg();
        if (mode !== 'normal') applyDoorMode(c, mode);
        c.hinges.type = ht;
        c.leaf.count = mode === 'normal' && ht === 'card' ? 2 : 1;
        const d = mk(3500, c);
        changed();
        const Dx = doorDrawModel(d);
        ok(Dx, 'model ' + mode + ' ' + ht);
        for (const sh of doorSheets(Dx)) ok(!/NaN|undefined|Infinity/.test(sh.svg()), mode + ' ' + ht + ': ' + sh.n);
        ok(buildDoor3(d), '3D ' + mode + ' ' + ht);
        S.ents.splice(S.ents.indexOf(d), 1);
        documentState.docVer++;
      }
    // butterfly hinges need no mortise
    ok(millText({ kind: 'hinge', d: HINGE_MILL.butterfly, z: 100 }).startsWith('без врезки'), 'butterfly');
    // dialog
    openFurnDraw('door', d1.id);
    // gen1: the DXF button is shown for the door now (the sheets go to DXF like the furniture ones); the dialog lists the sheets of the door, with the TZ sheet
    ok(/Эскиз/.test($('#fdList').innerHTML) && /ТЗ: полотно/.test($('#fdList').innerHTML) && !$('#fdCad').hidden && $('#fdCsv').hidden, 'door dialog');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0,4).join(' | '));
  }
}, 0);
