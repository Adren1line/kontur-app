// Task 13 (help of an element): the materials (link, drawing, manual, note) of an element and of a position of the specification, the files in the stores of the
// project once by the hash, the sanitizer of S.x.help / S.x.files (javascript: addresses, non-PDF files), the library materials (meta.docs), the mark in a row
// of the specification and the section of the properties, the address of the help page and its token.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    sample('modern');
    // --- addresses
    ok(helpUrlOk('https://www.youtube.com/watch?v=abc123') && helpUrlOk('http://example.com/a b') === '', 'http / https only, no spaces');
    for (const bad of ['javascript:alert(1)', 'data:text/html,<script>', 'file:///etc/passwd', 'ftp://x.y', '//x.y', 'https://', ' ', 'vbscript:x', 'https://a.b/"onclick=1'])
      ok(helpUrlOk(bad) === '', 'refused: ' + bad);
    ok(helpVideo('https://youtu.be/xyz') === 'youtube' && helpVideo('https://www.youtube.com/watch?v=1') === 'youtube' && helpVideo('https://vimeo.com/12') === 'vimeo', 'video marks');
    ok(helpVideo('https://example.com/youtube.com') === '' && helpVideo('https://notyoutube.com/') === '', 'a site that only mentions YouTube is not a video');
    // --- one position, two elements: «ко всем таким»
    const rows = specRowsPriced({ thumbs: false });
    const many = rows.find(r => (r.ids || []).length >= 2 && hlpRowKey(r));
    ok(many, 'a row with two or more elements');
    const [a, b] = many.ids;
    const Ta = hlpTarget({ ent: a }),
      Tb = hlpTarget({ ent: b });
    ok(Ta.pos && Ta.pos === Tb.pos && Ta.pos === hlpRowKey(many), 'two elements of one row share the key of the position: ' + Ta.pos);
    ok(Ta.ent === a && Tb.ent === b && Ta.title, 'target of an element');
    const Tr = hlpTarget({ row: many });
    ok(Tr.pos === Ta.pos && Tr.ent === null && Tr.ents.length === many.ids.length, 'target of a row');
    ok(hlpAll(Ta).length === 0, 'nothing yet');
    let r1 = helpAdd({ kind: 'link', title: 'Монтаж смесителя', url: 'https://www.youtube.com/watch?v=abc', pos: Ta.pos });
    ok(r1.ok && r1.item.pos === Ta.pos && r1.item.url.startsWith('https://www.youtube.com/'), 'a link to the position');
    const r2 = helpAdd({ kind: 'note', title: 'Особенность', text: 'Угол справа', ent: a });
    ok(r2.ok && r2.item.ent === a, 'a note to the element');
    ok(hlpAll(Ta).length === 2, 'the first element sees both');
    const seenB = hlpAll(Tb);
    ok(seenB.length === 1 && seenB[0].from === 'pos' && seenB[0].title === 'Монтаж смесителя', 'the second element of the position sees the link, not the note of the first');
    ok(hlpAll(Tr).length === 2, 'the row sees the materials of its elements and of the position');
    // refused additions
    ok(!helpAdd({ kind: 'link', url: 'javascript:alert(1)', ent: a }).ok, 'javascript: is refused');
    ok(/http/.test(helpAdd({ kind: 'link', url: 'ftp://x.y/z', ent: a }).msg), 'the message tells the schemes');
    ok(!helpAdd({ kind: 'link', ent: a }).ok && !helpAdd({ kind: 'note', text: '  ', ent: a }).ok && !helpAdd({ kind: 'bogus', url: 'https://a.b', ent: a }).ok && !helpAdd({ kind: 'note', text: 'x' }).ok, 'empty / unknown / unplaced');
    ok(helpItems().length === 2, 'refused items leave no trace');
    // scope change
    ok(helpScope(r2.item.id, { pos: Ta.pos }) && r2.item.pos === Ta.pos && r2.item.ent === undefined, 'the note moved to the position');
    ok(hlpAll(Tb).length === 2, 'the second element now sees it');
    ok(helpScope(r2.item.id, { ent: a }) && hlpAll(Tb).length === 1, 'and back');
    // --- files: once in the project
    const pdfBytes = new TextEncoder().encode('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
    const mkFile = (bytes, name) => Object.assign(new Blob([bytes]), { name });
    const f1 = await helpReadFile(mkFile(pdfBytes, 'montazh.pdf'));
    const f2 = await helpReadFile(mkFile(pdfBytes, 'copy.pdf'));
    ok(f1.ok && f1.kind === 'file' && f1.ref === f2.ref, 'the same PDF twice → one reference');
    ok(Object.keys(S.x.files).length === 1 && fileGet(f1.ref).pdf.startsWith('data:application/pdf;base64,'), 'one record in S.x.files');
    ok(fileGet(f1.ref).size === pdfBytes.length, 'size of the file is the size of the bytes');
    const m1 = helpAdd({ kind: 'manual', title: 'Инструкция', file: f1.ref, name: f1.name, pos: Ta.pos });
    const m2 = helpAdd({ kind: 'manual', title: 'Она же у другого', file: f2.ref, ent: b });
    ok(m1.ok && m2.ok && Object.keys(S.x.files).length === 1, 'two items, one file');
    const bad = await helpReadFile(mkFile(new TextEncoder().encode('MZ\u0090 not a document'), 'virus.pdf'));
    ok(!bad.ok && /не PDF/.test(bad.msg), 'a file is judged by its content, not by its name: ' + bad.msg);
    const big = Object.assign(new Blob(['x']), { name: 'big.pdf' });
    Object.defineProperty(big, 'size', { value: 9 * 1048576 });
    const bg = await helpReadFile(big);
    ok(!bg.ok && /8 МБ/.test(bg.msg), 'a big file: a message with the limit: ' + bg.msg);
    ok(fileAdd('data:text/html;base64,PHNjcmlwdD4=') === null && fileAdd('data:application/pdf;base64,<x>') === null, 'only a PDF data URL goes to the store');
    // --- the sanitizer
    const doc = JSON.parse(snapshot());
    doc.x.help.items.push({ id: 'evil1', kind: 'link', title: 'x', url: 'javascript:alert(1)', ent: a });
    doc.x.help.items.push({ id: 'evil2', kind: 'link', title: 'y', url: 'https://ok.example/p?q=1', pos: 'n:x"><img src=x onerror=1>' });
    doc.x.help.items.push({ id: 'evil3', kind: 'script', title: 'z', url: 'https://ok.example/', ent: a });
    doc.x.help.items.push({ id: 'bad"id', kind: 'note', title: 'z', text: 'q', ent: a });
    doc.x.help.items.push({ id: 'noplace', kind: 'note', title: 'z', text: 'q' });
    doc.x.help.items.push({ id: 'ghost', kind: 'drawing', title: 'z', pic: 'p"><b>', ent: a });
    doc.x.files.evilfile = { pdf: 'data:text/html;base64,PHNjcmlwdD4=', n: 'x', size: 1 };
    doc.x.files.evil2file = { pdf: 'data:application/pdf;base64,AAAA"><script>', n: 'x', size: 1 };
    const back = docParse(JSON.stringify(doc));
    const ids = back.x.help.items.map(i => i.id);
    ok(!ids.includes('evil1') || !back.x.help.items.find(i => i.id === 'evil1').url, 'a javascript: address does not survive');
    ok(!ids.includes('evil1'), 'the item with only a bad address is dropped');
    ok(!ids.includes('evil3') && !ids.includes('bad"id') && !ids.includes('noplace') && !ids.includes('ghost'), 'bad kind / id / place / reference dropped: ' + ids);
    ok(ids.includes('evil2'), 'a good address stays');
    ok(Object.keys(back.x.files).length === 1 && back.x.files[f1.ref], 'only the real PDF stays in the files');
    ok(back.x.help.items.filter(i => i.pos === Ta.pos).length === 2 && back.x.help.items.find(i => i.id === m2.item.id).file === f2.ref, 'good items survive a round trip');
    ok(docParse(JSON.stringify({ ents: [], layers: S.layers, nextId: 1, x: {} })).x.help === undefined, 'an old file has no help');
    ok(docParse(JSON.stringify({ ents: [], layers: S.layers, nextId: 1, x: { help: 5, files: [1] } })).x.help === undefined, 'a broken help is dropped');
    // --- saving: files and pictures nobody uses stay out of the file; the help of a deleted element goes with it
    const orphan = helpAdd({ kind: 'note', title: 'О удалённом', text: 'q', ent: 987654321 });
    ok(orphan.ok, 'an item of an element');
    const copy = JSON.parse(snapshot());
    const dropped = uiHooks.docPrune(copy.x, copy.ents);
    ok(dropped >= 1 && !copy.x.help.items.some(i => i.ent === 987654321), 'the help of a missing element is not saved');
    ok(copy.x.files && copy.x.files[f1.ref], 'the used file is saved');
    helpDel(m1.item.id);
    helpDel(m2.item.id);
    const copy2 = JSON.parse(snapshot());
    uiHooks.docPrune(copy2.x, copy2.ents);
    ok(!copy2.x.files, 'a file no item uses is not saved');
    ok(saveSnapshot(false).includes('"help"') && !saveSnapshot(false).includes(f1.ref), 'the saved project does not carry the unused file');
    ok(picStats().n >= 0, 'stats read the files');
    // --- the library materials (meta.docs)
    const docs = [
      { kind: 'manual', title: 'Монтаж (производитель)', url: 'https://maker.example/m.pdf' },
      { kind: 'drawing', title: 'Чертёж', file: 'docs/track/drawing.pdf' },
      { kind: 'drawing', title: 'Плохой', file: '../../etc/passwd' },
      { kind: 'link', title: 'XSS', url: 'javascript:alert(1)' },
      { kind: 'foo', title: 'Не тот вид', url: 'https://a.b/' }
    ];
    const ld = helpLibDocs(docs);
    ok(ld.length === 2 && ld[0].url && ld[1].libFile === 'docs/track/drawing.pdf', 'only well formed library materials: ' + JSON.stringify(ld));
    const rec = libModelInfo('track-gs-inmag-25');
    ok(rec, 'a library record for the test');
    const old = rec.meta.docs;
    rec.meta.docs = docs;
    try {
      const T = hlpTarget({ row: { name: 'Track GS-inMAG-25', art: 'x', lib: 'track-gs-inmag-25', ids: [] } });
      const all = hlpAll(T);
      ok(all.length === 2 && all.every(i => i.from === 'lib'), 'meta.docs are shown, marked as from the library: ' + all.length);
      ok(T.pos === 'm:track-gs-inmag-25', 'the key of a position with a model');
      // beside the manual ones
      const mine = helpAdd({ kind: 'note', title: 'Своя', text: 't', pos: T.pos });
      ok(hlpAll(T).length === 3 && hlpAll(T)[0].from === 'pos', 'the manual ones go first, the library ones after');
      helpDel(mine.item.id);
      const badge = uiHooks.helpBadge({ name: 'Track', lib: 'track-gs-inmag-25', ids: [] }, 7);
      ok(/data-sphelp="7"/.test(badge) && /has/.test(badge) && /data-n="2"/.test(badge), 'the mark counts the library materials: ' + badge);
    } finally {
      if (old === undefined) delete rec.meta.docs;
      else rec.meta.docs = old;
    }
    // --- keys of positions
    ok(helpPosKey({ lib: 'm1', art: 'A', name: 'B' }) === 'm:m1', 'model first');
    ok(helpPosKey({ art: 'ABC 123', name: 'B' }) === 'a:abc123', 'then the article');
    ok(helpPosKey({ art: 'уточнить', name: 'Диван Угловой · 12 м²' }) === 'n:диван угловой', 'then the name before « · »');
    ok(helpPosKey({}) === '' && helpPosKey(null) === '', 'nothing known — no position');
    // --- the mark in the specification and the section of the properties
    const html = specTableHtml(specRowsPriced({ thumbs: false }));
    ok(/data-sphelp="0"/.test(html) && /class="hlp-sp/.test(html), 'a mark in the rows of the table');
    ok(uiHooks.helpBadge(many, 3).includes('has'), 'the row with materials has the filled mark');
    const emp = rows.find(r => !helpItems().some(i => i.pos === hlpRowKey(r)) && (r.ids || []).every(id => !helpItems().some(i => i.ent === id)));
    ok(emp && !uiHooks.helpBadge(emp, 1).includes(' has') && /data-n="\?"/.test(uiHooks.helpBadge(emp, 1)), 'a row without materials: an empty mark «?»');
    const pp = uiHooks.helpProps(S.ents.find(e => e.id === a));
    ok(/Справка/.test(pp) && /data-help="add"/.test(pp) && /data-help="qr"/.test(pp) && /id="hlpCnt">1</.test(pp), 'the section of the properties: ' + pp.slice(0, 160));
    ok(uiHooks.helpProps({ type: 'wall' }) === '', 'no id — no section');
    // --- the help page: the token
    ok(hlpPageUrl('https://kontur.example/app#old', Ta, 'ent') === 'https://kontur.example/app#help=e%3A' + a, 'address of an element: ' + hlpPageUrl('https://kontur.example/app#old', Ta, 'ent'));
    ok(hlpPageUrl('https://kontur.example/app', Ta, 'pos') === 'https://kontur.example/app#help=' + encodeURIComponent(Ta.pos), 'address of a position');
    const Rz = hlpResolve('e:' + a);
    ok(Rz && Rz.ent === a && Rz.pos === Ta.pos, 'the page resolves an element');
    ok(hlpResolve(Ta.pos).pos === Ta.pos && hlpResolve(Ta.pos).title === hlpTarget({ row: many }).title, 'and a position');
    ok(hlpResolve('n:неизвестная позиция').title === 'неизвестная позиция' && hlpResolve('') === null, 'an unknown position still has a card; no token — none');
    // --- on the sheet
    const sheets0 = proj().sheets.length;
    const it = helpQrToSheet('data:image/png;base64,iVBORw0KGgo=', { w: 512, h: 512, title: 'QR' });
    ok(it && it.t === 'pic' && it.frame === false && picGet(it.src.ref).w === 512, 'the QR goes on the sheet as a picture item');
    ok(proj().sheets.length >= sheets0, 'a sheet exists');
    ok(typeof uiHooks.helpOpenEnt === 'function', 'the AR card opens the same help (hook)');
    ok(helpQrToSheet('javascript:alert(1)', { w: 1, h: 1 }) === null, 'not an image — nothing on the sheet');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
