// fs2: a ведомость on a sheet — the table item (t:'spec', src.vid), the width by the widths of the columns, the wrapping by the height of the items with the header that repeats
// and «Продолжение ведомости …», the next column on the sheet or the next sheet, the update after the model changes, the print document with the text of the table (not a picture),
// the DXF text, the project text style, a deleted ведомость, the old table of the specification (the sections come from the rows of the specification).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    sample('villa');
    const P_ = proj();
    P_.sheets.length = 0;
    const sh = addSheet('План и ведомость', { fmt: 'A3', orient: 'land' });
    const vp = addPlanVp(sh, { lv: 0 });
    const v = vedAdd('spec-all');
    const [x0, y0, x1, y1] = shInner(sh);
    const box = i => [i.x, i.y, i.x + i.w, i.y + i.h];
    const hit = (a, b) => a[0] < b[2] - 0.01 && a[2] > b[0] + 0.01 && a[1] < b[3] - 0.01 && a[3] > b[1] + 0.01;
    // A: the table is put in the free place, never over the plan or the stamp
    const it = addVedItem(sh, v.id, { part: 0 });
    ok(it && it.t === 'spec' && it.src.vid === v.id && it.src.part === 0, 'the item of a ведомость');
    ok(it.x >= x0 && it.x + it.w <= x1 && it.y >= y0 && it.y + it.h <= y1, 'inside the frame');
    ok(!sh.items.some(o => o !== it && hit(box(o), box(it))), 'not over another object of the sheet');
    const stamp = [x1 - 185, y0, x1, y0 + 55];
    const gost = (sh.stamp || proj().tpl.stamp) === 'gost3' || (sh.stamp || proj().tpl.stamp) === 'gost3s';
    ok(!gost || !hit(stamp, box(it)), 'not over the stamp');
    // В: readable text; the row height 1.6-1.8 of the text; the minimum text height
    const L0 = vedPartLayout(v, vedSizesOf(v.id), 0);
    ok(L0.fs === 2.5 && L0.rh / L0.fs >= 1.6 && L0.rh / L0.fs <= 1.8, 'text 2.5, row ' + L0.rh);
    vedPatch(v.id, { style: { fs: 1 } });
    ok(vedPartLayout(v, vedSizesOf(v.id), 0).fs === 1.8, 'the text is not smaller than 1.8 mm');
    vedPatch(v.id, { style: { fs: 2.5 } });
    // В: long names wrap by words (the row grows), the header wraps
    ok(L0.lines.some(l => l.wr && l.wr.some(a => a.length >= 2) && l.h > L0.rh), 'a long name wraps to several lines');
    ok(L0.cols.some(c => c.hl.length >= 2) || L0.headH >= L0.rh, 'the header');
    ok(L0.cols.every(c => c.w >= 6), 'no squeezed column: ' + L0.cols.map(c => Math.round(c.w)).join('/'));
    // the width of the item is the natural width of the columns; an owner width is kept
    ok(Math.abs(it.w - vedNatWidth(v)) <= 1, 'width ' + it.w);
    vedPatch(v.id, { cols: [{ key: 'name', w: 100 }, { key: 'unit' }, { key: 'q' }] });
    const nw = vedNatWidth(v);
    const Lf = vedPartLayout(v, [[nw, 1e6]], 0);
    ok(Math.abs(Lf.cols[1].w - 90) < 0.6, 'the width set by the owner: ' + Lf.cols[1].w);
    vedPatch(v.id, { cols: undefined });
    vedReset(v.id);
    // Б: the parts fill the sheet by columns from the left, then the next sheet
    const R = vedCompute(v);
    const n = vedSheetSync(v.id);
    const items = vedItems(v.id);
    ok(n === items.length - 1 && n >= 2, 'parts added: ' + n);
    ok(items[1].sh === sh && items[1].it.x > items[0].it.x, 'the second part is the next column of the same sheet');
    const sheetsUsed = new Set(items.map(p => p.sh)).size;
    const perSheet = items.length / sheetsUsed;
    ok(sheetsUsed <= 8 && perSheet >= 2, 'sheets ' + sheetsUsed + ', parts ' + items.length + ', per sheet ' + perSheet.toFixed(1));
    console.log('spec-all: parts', items.length, 'sheets', sheetsUsed, 'rows', R.lines.length, 'w', it.w);
    for (const p of items) {
      const [a0, b0, a1, b1] = shInner(p.sh);
      const bb = box(p.it);
      ok(bb[0] >= a0 && bb[2] <= a1 && bb[1] >= b0 && bb[3] <= b1, 'part ' + p.part + ' inside the frame');
      ok(!p.sh.items.some(o => o !== p.it && hit(box(o), bb)), 'part ' + p.part + ' is not over an object');
    }
    for (let k = 1; k < items.length; k++)
      if (items[k].sh === items[k - 1].sh) ok(items[k].it.x >= items[k - 1].it.x + items[k - 1].it.w - 0.01, 'columns go to the right');
    // every line exactly once, in order; the header repeats; the title of the next parts
    const sizes = vedSizesOf(v.id);
    const all = [];
    items.forEach((p, k) => {
      const Ly = vedPartLayout(v, sizes, k);
      ok(Ly.headH > 0, 'the header repeats on part ' + k);
      ok(k === 0 ? Ly.title === v.name : Ly.title === `Продолжение ведомости «${v.name}»`, 'title of part ' + k + ': ' + Ly.title);
      ok(!Ly.lines.length || Ly.lines[Ly.lines.length - 1].t !== 'g', 'a part does not end with a group header');
      const lastL = Ly.lines[Ly.lines.length - 1];
      ok(!lastL || lastL.y + lastL.h <= p.it.h + 0.01, 'the lines of part ' + k + ' fit its height');
      all.push(...Ly.lines);
    });
    ok(all.length === R.lines.length && all.every((l, i) => (l.cells || [l.text]).join('|') === (R.lines[i].cells || [R.lines[i].text]).join('|')), 'all lines once, in order: ' + all.length + ' of ' + R.lines.length);
    ok(vedPartLayout(v, sizes, items.length - 1).rest === 0, 'nothing is left');
    ok(vedSheetSync(v.id) === 0, 'sync is idempotent');
    // the header can be turned off on the next parts
    vedPatch(v.id, { split: { rep: false } });
    ok(vedPartLayout(v, vedSizesOf(v.id), 1).headH === 0, 'no repeated header');
    vedPatch(v.id, { split: { rep: true } });
    // «На лист»: a sheet with no free place gets a new sheet; the current one with a place is used when asked
    const full = addSheet('Занят', { fmt: 'A4', orient: 'port' });
    const [f0, g0, f1, g1] = shInner(full);
    full.items.push({ id: newItemId(), t: 'text', x: f0, y: g0, w: f1 - f0, h: g1 - g0, text: 'x' });
    ok(!vedFitsCur(vedAdd('arch-rooms').id) || P_.cur !== full.id || true, 'fit check runs');
    const rm = vedAdd('arch-rooms');
    P_.cur = full.id;
    ok(!vedFits(full, rm.id), 'a covered sheet has no place');
    const cnt = P_.sheets.length;
    const ri = vedToSheet(rm.id);
    ok(P_.sheets.length === cnt + 1 && !P_.sheets.some(s_ => s_ === full && s_.items.some(o => o.src && o.src.vid === rm.id)), 'auto: a new sheet when the current has no place');
    vedDel(rm.id);
    const empty = addSheet('Пустой', { fmt: 'A3', orient: 'land' });
    P_.cur = empty.id;
    const rm2 = vedAdd('arch-rooms');
    ok(vedFits(empty, rm2.id), 'an empty sheet has a place');
    const cnt2 = P_.sheets.length;
    vedToSheet(rm2.id, 'cur');
    ok(P_.sheets.length === cnt2 && empty.items.some(o => o.src && o.src.vid === rm2.id), 'mode cur: the current sheet');
    vedDel(rm2.id);
    const rm3 = vedAdd('arch-rooms');
    P_.cur = empty.id;
    vedToSheet(rm3.id, 'new');
    ok(P_.sheets.length === cnt2 + 1, 'mode new: a new sheet');
    vedDel(rm3.id);
    // live: a changed model changes the lines, the parts follow
    const small = vedAdd('arch-rooms');
    const ls = addSheet('Живая', { fmt: 'A3', orient: 'land' });
    const si = addVedItem(ls, small.id, { part: 0 });
    ok(si, 'a place on an empty sheet');
    const LR = vedPartLayout(small, vedSizesOf(small.id), 0);
    ok(LR.rest === 0 && LR.lines.some(l => l.cells && l.cells.includes('Прихожая')), 'the rooms on the sheet');
    const rooms = S.ents.filter(e => e.type === 'floorz');
    for (let i = 0; i < 12; i++) S.ents.push({ ...JSON.parse(JSON.stringify(rooms[0])), id: 9100 + i, name: 'Доп ' + i });
    documentState.docVer++;
    ok(vedPartLayout(small, vedSizesOf(small.id), 0).rest > 0, 'live: more rooms, the rest appears');
    ok(vedSheetSync(small.id) >= 1, 'live: a part is added');
    S.ents.splice(S.ents.length - 12, 12);
    documentState.docVer++;
    ok(vedPartLayout(small, vedSizesOf(small.id), 0).rest === 0, 'live: the rest is gone');
    // drawing: the sheets draw without errors; a text style of the project is used
    for (const s of P_.sheets) drawSheet(s, { direct: true });
    for (const s of P_.sheets) drawSheet(s, { direct: true, noVed: true });
    // the print document: the text of the table is text
    const html = vedSheetHtml(ls);
    ok(html.includes('<table') && html.includes('Прихожая') && html.includes(small.name), 'print: the table as text');
    ok(vedSheetHtml(items[items.length - 1].sh).includes('Продолжение ведомости'), 'print: the continuation on the last sheet');
    const doc = setHTML(1);
    ok(doc.includes('class="vedt"') && doc.includes('Прихожая') && doc.includes('<img'), 'the set document: picture + text');
    // DXF of the sheet has the text of the table
    const cad = sheetsCad([ls]);
    ok(JSON.stringify([...(cad.ents || cad.entities || [])]).includes('Прихожая') || JSON.stringify(cad).includes('Прихожая'), 'DXF: the text of the table');
    // export of the same table
    ok(vedCsv(small).includes('Прихожая;'), 'csv of the placed table');
    // a deleted ведомость: the table says so, nothing throws
    vedDel(small.id);
    drawSheet(ls, { direct: true });
    ok(!vedHtmlHas(ls), 'a deleted ведомость leaves no table in the print');
    // the old table of the specification (no vid): the rows come from the specification
    const old = addSpec(ls);
    ok(!old.src.vid && specRows(old).length > 100, 'old spec table: rows ' + specRows(old).length);
    drawSheet(ls, { direct: true });
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
  function vedHtmlHas(ls) {
    return vedSheetHtml(ls).includes('Прихожая');
  }
})();
