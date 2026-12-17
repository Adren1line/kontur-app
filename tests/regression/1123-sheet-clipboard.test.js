// fc3: the clipboard of the program on the sheets: Ctrl+C / X / V / D of a ведомость, a viewport and annotations of the paper; paste on the same
// or on ANOTHER sheet (waits for a click, Esc cancels); a cut + paste moves a ведомость with all its settings; new ids; one undo step;
// the annotations of a viewport follow it; the model and the sheets are not mixed; the model clipboard works as before.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    const P_ = proj();
    P_.sheets.length = 0;
    let A = addSheet('Лист А', { fmt: 'A3', orient: 'land' });
    let B = addSheet('Лист Б', { fmt: 'A3', orient: 'land' });
    const aId = A.id,
      bId = B.id;
    const mdl = () => JSON.stringify(S.ents.filter(e => e.vp == null));
    const model0 = mdl();
    const nModel = S.ents.filter(e => e.vp == null).length;
    // a ведомость with its own settings on the sheet А
    const v = vedAdd('arch-rooms', { name: 'Мои помещения' });
    v.cols = v.cols.slice(0, 2);
    v.q = 'спальня';
    const vSnap = JSON.stringify(v);
    P_.cur = A.id;
    let ved = vedToSheet(v.id, A.id);
    const vedId = ved.id;
    ok(A.items.includes(ved), 'the table is on А');
    ved.x = 30;
    ved.y = 100;
    let vp = addPlanVp(A, { scale: 100 });
    const vpId = vp.id;
    vp.x = 120;
    vp.y = 60;
    // a text on the paper and a text over the viewport
    const t1 = { id: S.nextId++, type: 'text', p: { x: 200, y: 200 }, s: 'Бумага', h: 3.5, rot: 0, vp: 'P' + A.id, layer: S.cur };
    const t2 = { id: S.nextId++, type: 'text', p: { x: 1000, y: 1000 }, s: 'Над видом', h: 3.5, rot: 0, vp: vp.id, layer: S.cur };
    S.ents.push(t1, t2);
    sheetMode(true);
    ok(shCur() === A, 'sheet А is on');
    // nothing selected: a message, no clipboard
    SHT.sel = null;
    ok(uiHooks.sheetClip('copy') === true, 'handled on the paper');
    // ---- copy of the ведомость, paste on another sheet
    SHT.sel = ved.id;
    uiHooks.sheetClip('copy');
    ok(clipState.kind === 'sheet' && sheetClipHas(), 'sheet clipboard');
    const nItemsA = A.items.length;
    goSheet(B.id);
    ok(shCur() === B && SHT.on, 'sheet Б');
    uiHooks.sheetClip('paste');
    ok(SHT.paste === true, 'the paste waits for a click');
    ok(B.items.length === 0, 'nothing is placed before the click');
    // Esc cancels
    ok(uiHooks.sheetEsc() === true && !SHT.paste && B.items.length === 0, 'Esc cancels the paste');
    uiHooks.sheetClip('paste');
    const u0 = documentState.undoS.length;
    const hit = uiHooks.sheetDown(...(() => { const s = w2s({ x: 60, y: 250 }); return [s.x, s.y, {}]; })());
    ok(hit === true && !SHT.paste, 'the click places the set');
    ok(B.items.length === 1, 'one item on Б');
    const c = B.items[0];
    ok(c !== ved && c.id !== ved.id && c.t === 'spec', 'a new id: ' + c.id);
    ok(c.src.vid === v.id && c.src.part === ved.src.part, 'source and part are kept');
    ok(JSON.stringify(vedById(v.id)) === vSnap, 'the settings of the ведомость (columns, filter) are untouched');
    ok(Math.abs(c.x - 60) <= 1 && Math.abs(c.y + c.h - 250) <= 1, 'the top left corner is at the click: ' + c.x + ',' + c.y + ' h' + c.h);
    ok(A.items.length === nItemsA && A.items.includes(ved), 'the original stays on А (copy)');
    ok(SHT.sel === c.id, 'the pasted item is selected');
    ok(documentState.undoS.length === u0 + 1, 'the paste is one undo step');
    undo();
    // the undo restores the document: the objects are new ones, found again by id
    const refresh = () => {
      A = shById(aId);
      B = shById(bId);
      ved = A.items.find(i => i.id === vedId);
      vp = A.items.find(i => i.id === vpId);
    };
    refresh();
    ok(B.items.length === 0 && A.items.length === nItemsA, 'undo removes the paste in one step');
    redo();
    refresh();
    ok(B.items.length === 1, 'redo');
    // ---- cut + paste = move: the ведомость keeps its settings, is not created again
    const cnt = vedList().length;
    SHT.sel = B.items[0].id;
    const u1 = documentState.undoS.length;
    uiHooks.sheetClip('cut');
    ok(B.items.length === 0, 'cut: removed from Б');
    ok(documentState.undoS.length === u1 + 1, 'the cut is one undo step');
    ok(vedList().length === cnt && JSON.stringify(vedById(v.id)) === vSnap, 'the ведомость is not recreated and not changed');
    goSheet(A.id);
    uiHooks.sheetClip('paste', { x: 20, y: 280 });
    const moved = A.items.filter(i => i.t === 'spec' && i.src.vid === v.id);
    ok(moved.length === 2, 'pasted next to the original on А');
    ok(moved[1].src.vid === v.id && vedList().length === cnt, 'same ведомость');
    // ---- a viewport with its annotations goes to another sheet
    SHT.sel = vp.id;
    uiHooks.sheetClip('copy');
    goSheet(B.id);
    const nE = S.ents.length;
    uiHooks.sheetClip('paste', { x: 40, y: 280 });
    const vp2 = B.items.find(i => i.t === 'vp');
    ok(vp2 && vp2.id !== vp.id, 'the viewport is on Б with a new id');
    ok(vp2.src.k === vp.src.k && vp2.scale === vp.scale, 'the settings of the viewport are kept');
    const att2 = S.ents.filter(e => e.vp === vp2.id);
    ok(att2.length === 1 && att2[0].s === 'Над видом' && att2[0].id !== t2.id, 'the annotation over the viewport follows it');
    ok(S.ents.length === nE + 1, 'one annotation added');
    ok(S.ents.filter(e => e.vp === vp.id).length === 1, 'the original annotation stays');
    // ---- a text of the paper: copy + paste on Б, cut + paste
    goSheet(A.id);
    SHT.sel = null;
    S.sel = new Set([t1.id]);
    uiHooks.sheetClip('copy');
    goSheet(B.id);
    uiHooks.sheetClip('paste', { x: 100, y: 150 });
    const tB = S.ents.find(e => e.vp === 'P' + B.id && e.type === 'text');
    ok(tB && tB.s === 'Бумага' && tB.id !== t1.id, 'the text is on Б with a new id');
    ok(Math.abs(tB.p.x - 100) < 3 && Math.abs(tB.p.y - 150) < 6, 'the text is at the click (top left of its box): ' + JSON.stringify(tB.p));
    ok(S.sel.has(tB.id), 'the pasted text is selected');
    S.sel = new Set([tB.id]);
    const nT = S.ents.length;
    uiHooks.sheetClip('cut');
    ok(S.ents.length === nT - 1 && !S.sel.size, 'cut removes the text');
    goSheet(A.id);
    uiHooks.sheetClip('paste', { x: 150, y: 150 });
    ok(S.ents.filter(e => e.vp === 'P' + A.id && e.s === 'Бумага').length === 2, 'moved to А');
    // ---- Ctrl+D on the paper
    SHT.sel = moved[1].id;
    const nA = A.items.length;
    uiHooks.sheetClip('dup');
    ok(A.items.length === nA + 1, 'duplicate on the same sheet');
    // ---- the spaces are not mixed
    sheetMode(false);
    const stSel = S.sel.size;
    ok(uiHooks.sheetClip('paste') === true, 'a sheet clipboard is refused in the model (message)');
    ok(mdl() === model0, 'the model is untouched');
    ok(clipHas() === true, 'the paste item is enabled to give the message');
    // the model clipboard as before
    const w = S.ents.find(e => e.type === 'wall');
    S.sel = new Set([w.id]);
    clipCopy(false);
    ok(clipState.kind === 'model', 'model copy sets the kind');
    clipPaste(P(90000, 90000));
    ok(S.ents.filter(e => e.vp == null).length > nModel, 'a wall is pasted in the model');
    // a model clipboard is not pasted on a sheet
    sheetMode(true);
    const nB = B.items.length,
      ne = S.ents.length;
    ok(uiHooks.sheetClip('paste') === true && !SHT.paste, 'a model clipboard is refused on the sheet');
    ok(B.items.length === nB && S.ents.length === ne, 'nothing is pasted');
    // a deleted ведомость is not pasted
    SHT.sel = moved[0].id;
    uiHooks.sheetClip('copy');
    vedDel(v.id);
    const nA2 = A.items.length;
    uiHooks.sheetClip('paste', { x: 10, y: 10 });
    ok(A.items.length === nA2, 'a ведомость removed from the project is not pasted');
    sheetMode(false);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 50);
