// Prices of the specification (owner 2026-12-05): the price file (.xlsx / .csv) outside the code, matching by article then by name, no price → empty (null, not 0),
// totals by sections and currencies, the writer and the reader of .xlsx round trip, the snapshot of the prices in the project, the template of a price file, the export.
(async () => {
  try {
    const zlib = require('zlib');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ': ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b));
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    // the storage in the browser is replaced by a memory one
    let saved = null;
    priceStoreUse({ get: async () => saved, set: async v => (saved = v) });
    priceState.lists = [];
    const bytes = s => new TextEncoder().encode(s);

    // ---- csv: delimiters, quotes, BOM, the numbers
    eq(csvParse('﻿Артикул;Название;Цена\r\nA1;"Диван; «Лофт»";1 234,50\r\nA2;"с ""кавычкой""";99\r\n'), [['Артикул', 'Название', 'Цена'], ['A1', 'Диван; «Лофт»', '1 234,50'], ['A2', 'с "кавычкой"', '99']], 'csv ;');
    eq(csvParse('art,name,price\nX,"a,b",10.5\n\n'), [['art', 'name', 'price'], ['X', 'a,b', '10.5']], 'csv ,');
    eq(csvParse('art\tprice\nX\t5').length, 2, 'csv tab');
    eq([priceNum('1 234,50'), priceNum('1,234.50'), priceNum('109500 ₸'), priceNum('12,5'), priceNum('1.234.567'), priceNum('1,234'), priceNum(7)], [1234.5, 1234.5, 109500, 12.5, 1234567, 1234, 7], 'numbers');
    eq([priceNum(''), priceNum('0'), priceNum('-5'), priceNum('abc'), priceNum(null)], [null, null, null, null, null], 'no price');
    eq([priceCur(''), priceCur('KZT'), priceCur('руб.'), priceCur('usd'), priceCur('€'), priceCur('chf')], ['₸', '₸', '₽', '$', '€', 'CHF'], 'currency');

    // ---- xlsx: write → read
    const sheet = {
      name: 'Тест',
      cols: [20, 10],
      freeze: true,
      rows: [
        [{ v: 'Название', s: 'h' }, { v: 'Цена', s: 'h' }, null, 'AA'],
        ['Кабель <ВВГ> & "3×1,5"', { v: 1234.5, s: 'm' }, null, 3],
        [null, null, null, null, 'далеко'],
        ['пустая цена', null]
      ]
    };
    const x = xlsxWrite(sheet);
    ok(x[0] === 0x50 && x[1] === 0x4b, 'xlsx is a zip');
    const back = await xlsxRead(x);
    eq(back[0].slice(0, 2), ['Название', 'Цена'], 'xlsx header');
    ok(back[1][1] === 1234.5 && typeof back[1][1] === 'number', 'a number stays a number');
    eq(back[1][0], 'Кабель <ВВГ> & "3×1,5"', 'xlsx text escaped');
    eq(back[1][3], 3, 'xlsx column D');
    eq(back[2][4], 'далеко', 'xlsx column E');
    eq(xlsxCol(0) + xlsxCol(25) + xlsxCol(26) + xlsxCol(701) + xlsxCol(702), 'AZAAZZAAA', 'column letters');
    // crc of the archive entries is right (the zip is readable by other programs): check the first entry by hand
    const z = await zipRead(x);
    ok([...z.keys()].includes('xl/worksheets/sheet1.xml') && z.has('xl/styles.xml'), 'xlsx parts');
    ok(xcrc32(bytes('123456789')) === 0xcbf43926, 'crc32');

    // ---- an xlsx made by Excel: deflated entries, shared strings, the sheet found by the relation, a number in a text cell type
    const dz = files => {
      const parts = [],
        cen = [];
      let off = 0;
      for (const [name, text] of files) {
        const raw = Buffer.from(text, 'utf8'),
          def = zlib.deflateRawSync(raw),
          nm = Buffer.from(name),
          crc = xcrc32(new Uint8Array(raw));
        const lh = Buffer.alloc(30);
        lh.writeUInt32LE(0x04034b50, 0);
        lh.writeUInt16LE(20, 4);
        lh.writeUInt16LE(8, 8);
        lh.writeUInt32LE(crc, 14);
        lh.writeUInt32LE(def.length, 18);
        lh.writeUInt32LE(raw.length, 22);
        lh.writeUInt16LE(nm.length, 26);
        parts.push(lh, nm, def);
        const ch = Buffer.alloc(46);
        ch.writeUInt32LE(0x02014b50, 0);
        ch.writeUInt16LE(20, 4);
        ch.writeUInt16LE(20, 6);
        ch.writeUInt16LE(8, 10);
        ch.writeUInt32LE(crc, 16);
        ch.writeUInt32LE(def.length, 20);
        ch.writeUInt32LE(raw.length, 24);
        ch.writeUInt16LE(nm.length, 28);
        ch.writeUInt32LE(off, 42);
        cen.push(ch, nm);
        off += 30 + nm.length + def.length;
      }
      const cs = Buffer.concat(cen),
        end = Buffer.alloc(22);
      end.writeUInt32LE(0x06054b50, 0);
      end.writeUInt16LE(files.length, 8);
      end.writeUInt16LE(files.length, 10);
      end.writeUInt32LE(cs.length, 12);
      end.writeUInt32LE(off, 16);
      return new Uint8Array(Buffer.concat([...parts, cs, end]));
    };
    const ex = dz([
      ['xl/workbook.xml', '<workbook xmlns:r="x"><sheets><sheet name="Прайс" sheetId="7" r:id="rId9"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId9" Type="x" Target="worksheets/sheet3.xml"/></Relationships>'],
      ['xl/sharedStrings.xml', '<sst><si><t>Артикул</t></si><si><t>Название</t></si><si><t>Цена</t></si><si><r><t>Ди</t></r><r><t>ван</t></r></si><si><t>Валюта</t></si><si><t>USD</t></si></sst>'],
      [
        'xl/worksheets/sheet3.xml',
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>4</v></c></row>' +
          '<row r="2"><c r="A2" t="inlineStr"><is><t>SOF 1</t></is></c><c r="B2" t="s"><v>3</v></c><c r="C2"><v>389000</v></c><c r="D2" t="s"><v>5</v></c></row>' +
          '<row r="3"><c r="B3" t="str"><f>A1</f><v>Стол</v></c><c r="C3"><f>1+2</f><v>3.5</v></c></row></sheetData></worksheet>'
      ]
    ]);
    const rows = await xlsxRead(ex);
    eq(rows[1], ['SOF 1', 'Диван', 389000, 'USD'], 'excel sheet: shared strings and rich text');
    eq(rows[2][1], 'Стол', 'formula text result');
    const lst = priceListMake('excel.xlsx', rows);
    eq(lst.items.length, 2, 'items without article keep');
    eq(lst.items[0], { art: 'SOF 1', name: 'Диван', unit: '', price: 389000, cur: '$', supplier: '', date: '', line: 2 }, 'item');
    // a broken or encrypted file is a readable error
    let err = '';
    try {
      await xlsxRead(bytes('not a zip at all'));
    } catch (e) {
      err = e.message;
    }
    ok(/zip/.test(err), 'not a zip is refused: ' + err);
    err = '';
    try {
      priceTableParse([['Артикул', 'Название']]).error && (err = 'e');
      priceListMake('x.csv', [['Артикул', 'Название'], ['A', 'B']]);
    } catch (e) {
      err = e.message;
    }
    ok(/Цена/.test(err), 'a file without the price column is refused: ' + err);

    // ---- price file → positions, matching (article without spaces / case, then the name), the order of priority
    const csv1 = 'art;name;price;currency;supplier;date\nSOF 2200;Диван «Лофт»;389000;KZT;Мебель-1;2026-12-01\nTbl-1;Стол  обеденный;120 000,50;;Мебель-1;\nZERO;Нулевая;0;;;\nNOPR;Без цены;;;;\n';
    await priceAddFile('prices-a.csv', bytes(csv1));
    eq(priceState.lists.length, 1, 'one list');
    eq([priceState.lists[0].items.length, priceState.lists[0].skipped.length], [2, 2], 'zero and empty prices are skipped, not summed');
    ok(saved && saved.length === 1, 'saved to the storage');
    const csv2 = 'Артикул,Название,Цена,Валюта\nsof2200,,410000,KZT\n,стол обеденный,99,USD\n,Только в B,5,\n';
    await priceAddFile('prices-b.csv', bytes(csv2));
    const base = [
      { sec: 'А', name: 'Диван «Лофт»', art: 'SOF-2200', u: 'шт', q: 2, ids: [1] },
      { sec: 'А', name: 'Стол обеденный', u: 'шт', q: 1, ids: [2] },
      { sec: 'Б', name: 'Кабель ВВГ 3×1,5', u: 'м', q: 12.5, ids: [3] },
      { sec: 'Б', name: 'Розетка арт. 5636.1', u: 'шт', q: 3, ids: [4] },
      { sec: 'Б', name: 'Плита · 12.5 м²', u: 'шт', q: 1, ids: [5], price: 1000, cur: '₸' }
    ];
    let p = priceApply(base);
    eq([p[1].price, p[1].cur, p[1].src], [120000.5, '₸', 'prices-a.csv'], 'by the name, first list wins');
    eq(p[1].sum, 120000.5, 'sum');
    ok(p[0].price === 389000 && p[0].src === 'prices-a.csv', 'SOF-2200 ≠ «SOF 2200»: the article has a hyphen, the name matches instead');
    ok(p[2].price === null && p[2].sum === null && p[2].src === '' && p[2].cur === '', 'no price → null / null, not 0');
    ok(p[4].price === 1000 && p[4].src === 'справочник программы', 'the price of the program catalogue is kept and named');
    eq(rowArt(base[3]), '5636.1', 'article from the name');
    // the lists in the other order: the second is asked first
    await priceMove(priceState.lists[1].id, -1);
    eq(priceState.lists.map(l => l.file), ['prices-b.csv', 'prices-a.csv'], 'order changed');
    p = priceApply(base);
    eq([p[0].price, p[0].src], [389000, 'prices-a.csv'], 'by name from A (B has the article SOF2200 only)');
    p = priceApply([{ sec: 'А', name: 'x', art: 'SOF 2200', u: 'шт', q: 1, ids: [] }]);
    eq([p[0].price, p[0].src], [410000, 'prices-b.csv'], 'article «SOF 2200» = «sof2200» (spaces and case), the list first in priority');
    p = priceApply(base);
    eq(p[1].price, 99, 'priority: B first');
    eq(p[1].cur, '$', 'currency from the file');
    // the report: what of the files nobody asks for, what has no price
    const rep = priceReport(p);
    eq(rep.file.map(f => f.items.map(i => i.name)), [['', 'Только в B'], []], 'unmatched file rows');
    eq(rep.unpriced.map(r => r.name), ['Кабель ВВГ 3×1,5', 'Розетка арт. 5636.1'], 'unpriced rows');

    // ---- totals by sections and currencies
    const T = specTotals(p);
    eq(T.secs.map(s => s.sec), ['А', 'Б'], 'sections');
    eq(T.secs[0].sums, { '₸': 778000, $: 99 }, 'section A by currency');
    eq([T.secs[1].priced, T.secs[1].unpriced, T.secs[1].sums], [1, 2, { '₸': 1000 }], 'section B: unpriced are counted, not summed');
    eq([T.all.n, T.all.priced, T.all.unpriced, T.all.sums], [5, 3, 2, { '₸': 779000, $: 99 }], 'grand total');

    // ---- snapshot in the project; without the files the project keeps the prices
    p = priceApply(base);
    const nSnap = priceSnapshotSave(p);
    eq(nSnap, 2, 'the snapshot has the positions with a price from a file (the catalogue price is not copied)');
    ok(S.x.prices && S.x.prices.items, 'S.x.prices');
    ok(JSON.parse(JSON.stringify(S.x.prices)).items, 'plain data');
    priceState.lists = [];
    p = priceApply(base);
    eq([p[0].price, p[0].src], [389000, 'снимок в проекте'], 'prices from the project snapshot');
    eq(priceApply(base)[2].price, null, 'a position that was not saved has no price');
    priceSnapshotSave([]);
    ok(!S.x.prices, 'the snapshot is removed');

    // ---- the template of a price file: the positions of the specification, the price empty; filled → loads back
    const tpl = priceTemplate(base);
    const tr = await xlsxRead(tpl);
    eq(tr[0], ['Артикул', 'Название', 'Ед.', 'Количество (справочно)', 'Цена', 'Валюта', 'Поставщик', 'Дата'], 'template header');
    eq(tr.length, 6, 'template: every position');
    ok(tr.slice(1).every(r => r[4] == null || r[4] === ''), 'template prices are empty');
    tr[1][4] = 555;
    tr[3][4] = '77,5';
    const l2 = priceListMake('filled.xlsx', tr);
    eq(l2.items.map(i => i.price), [555, 77.5], 'a filled template is a price file');
    priceState.lists = [l2];
    p = priceApply(base);
    eq([p[0].price, p[2].price, p[1].price], [555, 77.5, null], 'filled template prices come back to the rows');

    // ---- export: the same numbers in the xlsx and the csv
    const xs = await xlsxRead(specXlsx(p));
    eq(xs[0].slice(0, 4), ['Наименование', 'Артикул', 'Кол-во', 'Ед.'], 'export header');
    const dv = xs.find(r => r[0] === 'Диван «Лофт»');
    ok(dv && dv[2] === 2 && dv[4] === 555 && dv[6] === 1110 && dv[5] === '₸', 'export: numbers are numbers: ' + JSON.stringify(dv));
    const cab = xs.find(r => r[0] === 'Стол обеденный');
    ok(cab && (cab[4] === '' || cab[4] == null) && (cab[6] === '' || cab[6] == null), 'export: no price → empty cells');
    ok(xs.some(r => r[0] === 'Итого по разделу' && /без цены: \d+ позици/.test(String(r[7]))), 'export: section total with the unpriced note');
    ok(xs.some(r => r[0] === 'ВСЕГО'), 'export: grand total');
    const cs = csvParse(specCsv(p));
    eq(cs[0], ['Раздел', 'Наименование', 'Артикул', 'Кол-во', 'Ед.', 'Цена', 'Валюта', 'Сумма', 'Источник цены'], 'csv header');
    eq(cs[1].slice(0, 9), ['А', 'Диван «Лофт»', 'SOF-2200', '2', 'шт', '555', '₸', '1110', 'filled.xlsx'], 'csv row');
    eq(cs[2].slice(5, 9), ['', '', '', ''], 'csv: no price → empty (the table)');

    // ---- the real specification of a demo project
    priceState.lists = [];
    sample('flat');
    documentState.docVer++;
    const R = specRowsPriced();
    ok(R.length > 50, 'rows of the project: ' + R.length);
    for (const k of ['sec', 'name', 'art', 'unit', 'q', 'price', 'sum', 'cur', 'src', 'thumb', 'ids'])
      ok(R.every(r => k in r), 'every row has «' + k + '»');
    ok(R.every(r => (r.price == null) === (r.sum == null)), 'price and sum come together');
    ok(R.every(r => r.price == null || r.price > 0), 'a price is never 0');
    const withP = R.filter(r => r.price != null);
    ok(withP.length > 0 && withP.every(r => r.src === 'справочник программы'), 'the demo prices are the prices of the program catalogue: ' + withP.length);
    ok(R.length > withP.length, 'most rows have no price');
    renderSpec();
    const html = $('#spec').innerHTML;
    ok(/<td class="n" data-l="Цена"><\/td><td class="n" data-l="Сумма"><\/td>/.test(html), 'rows without a price print empty cells');
    ok(!/>\s*0\s*₸/.test(html) && !/>—<\/td>/.test(html), 'no «0 ₸» and no dash in the price cells');
    ok(/data-l="Цена" title="Источник цены: справочник программы">[\d\s ]+₸/.test(html), 'a priced row prints the money and its source');
    ok(/<div class="spsec"[^>]*><h3>/.test(html) && /data-spa="prices"/.test(html) && /data-spa="template"/.test(html) && /data-spa="xlsx"/.test(html) && /data-spa="csv"/.test(html), 'the bar and foldable sections');
    ok(/Итого по разделу · без цены: \d+ позици/.test(html) || /Итого по разделу<\/td>/.test(html), 'section totals');
    const before = R.length;
    priceState.lists = [priceListMake('p.csv', csvParse('Название;Цена\n' + R[0].name + ';10\n'))];
    const R2 = specRowsPriced();
    eq(R2.length, before, 'prices do not change the set of rows');
    eq(R2.map(r => [r.sec, r.name, r.q]), R.map(r => [r.sec, r.name, r.q]), 'prices do not change names, sections, quantities');
    ok(R2[0].price === 10 && R2[0].src === 'p.csv', 'the first row got its price from the file');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
