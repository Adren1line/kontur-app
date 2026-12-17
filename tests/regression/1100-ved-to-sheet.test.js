// fs2: «На лист» puts a ведомость on the sheet without any check of the place (over other objects is allowed); a ведомость that does not fit stays as the first part
// and creates no sheets by itself; «Продолжить на этом листе колонкой» / «на новом листе»; the whole text of a table is set in one font.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    sample('modern');
    const P_ = proj();
    P_.sheets.length = 0;
    const box = i => [i.x, i.y, i.x + i.w, i.y + i.h];
    const hit = (a, b) => a[0] < b[2] - 0.01 && a[2] > b[0] + 0.01 && a[1] < b[3] - 0.01 && a[3] > b[1] + 0.01;
    // a sheet that is covered by an object: the table goes to it all the same, over the object
    const full = addSheet('Занят', { fmt: 'A3', orient: 'land' });
    const [f0, g0, f1, g1] = shInner(full);
    full.items.push({ id: newItemId(), t: 'text', x: f0, y: g0, w: f1 - f0, h: g1 - g0, text: 'x' });
    P_.cur = full.id;
    const rm = vedAdd('arch-rooms');
    const cnt = P_.sheets.length;
    const it = vedToSheet(rm.id);
    ok(P_.sheets.length === cnt, 'no new sheet: the table goes to the current one');
    ok(full.items.includes(it) && it.src.vid === rm.id, 'the table is on the covered sheet');
    ok(it.x >= f0 && it.x + it.w <= f1 && it.y >= g0 && it.y + it.h <= g1, 'inside the frame');
    ok(hit(box(it), box(full.items[0])), 'over the other object (allowed)');
    ok(Math.abs(it.x - (f0 + 2)) < 1 && Math.abs(it.y + it.h - (g1 - 2)) < 2, 'the top left corner of the field when there is no free place');
    // it is not placed twice
    ok(vedToSheet(rm.id) === it && vedItems(rm.id).length === 1, 'not twice');
    // a free sheet: the free place
    const emp = addSheet('Пустой', { fmt: 'A3', orient: 'land' });
    P_.cur = emp.id;
    const rm2 = vedAdd('arch-rooms');
    const it2 = vedToSheet(rm2.id);
    ok(emp.items.includes(it2), 'the current sheet');
    // the target: a sheet by id, a new sheet
    const rm3 = vedAdd('arch-rooms');
    const it3 = vedToSheet(rm3.id, full.id);
    ok(full.items.includes(it3), 'target: a sheet by id');
    const n0 = P_.sheets.length;
    const rm4 = vedAdd('arch-rooms');
    const it4 = vedToSheet(rm4.id, 'new');
    ok(P_.sheets.length === n0 + 1 && vedItems(rm4.id)[0].sh !== emp, 'target «new»: a new sheet');
    // the long table: the first part only, no sheets are created
    const sp = vedAdd('spec-all');
    P_.cur = emp.id;
    const n1 = P_.sheets.length;
    const first = vedToSheet(sp.id);
    ok(P_.sheets.length === n1, 'a long table creates no sheets');
    ok(vedItems(sp.id).length === 1, 'the first part only: ' + vedItems(sp.id).length);
    const L0 = vedPartLayout(sp, vedSizesOf(sp.id), 0);
    ok(L0.rest > 0, 'the rest is left: ' + L0.rest);
    // the continuation by command: a column on this sheet, then a new sheet
    pushUndo();
    const c1 = vedContinue(sp.id, 'col');
    ok(c1 && c1.src.part === 1 && c1.x > first.x && vedItems(sp.id)[1].sh === emp, 'a column to the right on the same sheet');
    const n2 = P_.sheets.length;
    const c2 = vedContinue(sp.id, 'new');
    ok(c2 && c2.src.part === 2 && P_.sheets.length === n2 + 1, 'the next part on a new sheet');
    ok(vedPartLayout(sp, vedSizesOf(sp.id), 2).title.startsWith('Продолжение ведомости'), 'the title of the continuation');
    // the whole text of the table in one font: one weight in the font of a bold text, the same family for the header and the rows
    const fr = sheetFontCss({ b: true, w: '400', ff: 'Georgia, serif' }, 10);
    const fn = sheetFontCss({ w: '400', ff: 'Georgia, serif' }, 10);
    ok(/^bold 10\.00px Georgia, serif$/.test(fr) && /^400 10\.00px Georgia, serif$/.test(fn), 'one weight in the font string: ' + fr + ' | ' + fn);
    const html = vedSheetHtml(emp);
    ok(html.includes('class="vedt"') && !/<td[^>]*font-family/.test(html) && (html.match(/font:/g) || []).length >= 1, 'print: the font is set once for the table');
    ok(/Georgia|serif|sans|Arial|font/.test(html), 'font of the project style in the print');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
