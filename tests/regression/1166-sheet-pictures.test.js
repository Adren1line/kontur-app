// si1: the item «Изображение» of a sheet (t: 'pic') and the store of the pictures S.x.pics: an item holds only the reference and the frame;
// the same picture is stored once (hash of the content); deleting the item leaves the picture until the clean-up («Очистить неиспользуемые»)
// or the save; save / open keep the pictures; the unused ones stay out of the file; sanitizing drops SVG and other data URLs; an old project opens
// as before; the layout (fit / fill / crop, turn), the aspect of the frame and the pan.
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
    const A = addSheet('Лист А', { fmt: 'A3', orient: 'land' });
    const B = addSheet('Лист Б', { fmt: 'A3', orient: 'land' });
    const PNG1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const PNG2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    ok(!S.x.pics, 'a project without pictures has no store');
    // ---- adding: one record for the same picture
    const r1 = picAdd(PNG1, { w: 400, h: 300, name: 'a.png' });
    const r1b = picAdd(PNG1, { w: 400, h: 300, name: 'again.png' });
    ok(r1 && r1 === r1b, 'the same content — one reference');
    ok(Object.keys(S.x.pics).length === 1, 'one record');
    ok(S.x.pics[r1].image === PNG1 && S.x.pics[r1].w === 400 && S.x.pics[r1].n === 'a.png', 'the record: ' + JSON.stringify(S.x.pics[r1]).slice(0, 80));
    ok(picAdd('data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Lz48L3N2Zz4=') === null, 'SVG is not a picture of the store');
    ok(picAdd('javascript:alert(1)') === null && picAdd('data:text/html;base64,AAAA') === null, 'other URLs are refused');
    ok(picHash('x'.repeat(5)) === picHash('x'.repeat(5)) && picHash('xa') !== picHash('xb'), 'the hash depends on the content');
    // ---- items on two sheets: the picture is stored once
    const i1 = addPicItem(A, r1);
    const i2 = addPicItem(B, r1);
    ok(i1.t === 'pic' && i1.src.ref === r1 && !('image' in i1) && !('image' in i1.src), 'the item holds only the reference');
    ok(JSON.stringify(i1).length < 500, 'the item is small: ' + JSON.stringify(i1).length);
    ok(Math.abs(i1.w / i1.h - 4 / 3) < 0.05, 'the frame has the aspect of the picture: ' + i1.w + '×' + i1.h);
    ok(Object.keys(S.x.pics).length === 1 && picUses(r1) === 2, 'two sheets, one record');
    // the second picture, an unused one
    const r2 = picAdd(PNG2, { w: 100, h: 200, name: 'b.png' });
    ok(Object.keys(S.x.pics).length === 2 && picUnused().length === 1 && picUnused()[0] === r2, 'the unused picture is seen');
    // ---- the file keeps used pictures only, the live project keeps all (undo)
    const f = JSON.parse(saveSnapshot(false));
    ok(f.x.pics && f.x.pics[r1] && !f.x.pics[r2], 'the file: the used picture only');
    ok(S.x.pics[r2], 'the live project still has the unused one');
    // ---- save → open
    const js = saveSnapshot(true);
    restore(js);
    ok(S.x.pics && S.x.pics[r1] && S.x.pics[r1].image === PNG1, 'the picture is back after opening');
    const A2 = proj().sheets.find(s => s.name === 'Лист А');
    ok(A2.items.some(i => i.t === 'pic' && i.src.ref === r1), 'the item is back');
    ok(!S.x.pics[r2], 'the unused picture did not go to the file');
    // ---- delete an item: the picture stays until the clean-up
    const B2 = proj().sheets.find(s => s.name === 'Лист Б');
    B2.items = B2.items.filter(i => i.t !== 'pic');
    ok(picUses(r1) === 1 && S.x.pics[r1], 'one user left, the picture stays');
    A2.items = A2.items.filter(i => i.t !== 'pic');
    ok(picUnused().length === 1 && S.x.pics[r1], 'no users: the picture stays until the clean-up');
    ok(picPurge() === 1 && !S.x.pics, 'the clean-up drops it and the store');
    // ---- sanitizing
    const base = JSON.parse(snapshot());
    const R = picAdd(PNG1, { w: 4, h: 3, name: 'ok' });
    const it = addPicItem(shCur() || proj().sheets[0], R);
    const doc = JSON.parse(snapshot());
    doc.x.pics['pbad'] = { image: 'data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Lz48L3N2Zz4=', w: 1, h: 1, n: 'evil' };
    doc.x.pics['p"><x'] = { image: PNG1, w: 1, h: 1, n: 'badkey' };
    doc.x.pics['phtml'] = { image: 'data:text/html;base64,PHNjcmlwdD4=', w: 1, h: 1, n: 'html' };
    const sh0 = doc.x.proj.sheets.find(s => s.items.some(i => i.t === 'pic'));
    sh0.items.push({ id: 5001, t: 'pic', x: 1, y: 1, w: 10, h: 10, src: { k: 'pic', ref: '"><img src=x onerror=1>' } });
    sh0.items.push({ id: 5002, t: 'pic', x: 1, y: 1, w: 10, h: 10, src: { k: 'pic', ref: R }, fit: 'zzz', rot: 45 });
    const clean = docParse(JSON.stringify(doc));
    ok(clean.x.pics[R] && !clean.x.pics.pbad && !clean.x.pics.phtml && Object.keys(clean.x.pics).length === 1, 'sanitizing: only the safe picture: ' + Object.keys(clean.x.pics));
    const cs = clean.x.proj.sheets.find(s => s.items.some(i => i.t === 'pic'));
    ok(!cs.items.some(i => i.id === 5001), 'an item with a markup reference is dropped');
    const c2 = cs.items.find(i => i.id === 5002);
    ok(c2 && c2.fit === 'fit' && c2.rot === 0, 'a wrong mode and turn are corrected');
    // ---- an old project (no pictures, no pic items) opens as before and does not get a store
    delete base.x.pics;
    const old = docParse(JSON.stringify(base));
    ok(!old.x.pics, 'old project: no store');
    // ---- layout
    const d = { w: 400, h: 300 };
    const fr = { w: 100, h: 100, fit: 'fit', rot: 0, src: { ref: 'x' } };
    let L = picLayout(fr, d.w, d.h);
    ok(Math.abs(L.s - 0.25) < 1e-9 && L.mode === 'fit', 'fit: whole picture');
    L = picLayout({ ...fr, fit: 'fill' }, d.w, d.h);
    ok(Math.abs(L.s - 1 / 3) < 1e-9, 'fill: covers the frame: ' + L.s);
    L = picLayout({ ...fr, fit: 'crop', cz: 2, cu: 0, cv: 0.5 }, d.w, d.h);
    ok(Math.abs(L.s - 2 / 3) < 1e-9 && L.u > 0.1 && L.u < 0.5, 'crop: zoom 2, the centre kept inside: u=' + L.u);
    L = picLayout({ ...fr, rot: 90 }, d.w, d.h);
    ok(L.rot === 1 && L.rw === 300 && L.rh === 400 && Math.abs(L.s - 0.25) < 1e-9, 'turn 90: the displayed size swaps');
    // ---- keeping the aspect of the frame
    const k1 = picKeepRatio({ x: 10, y: 10, w: 80, h: 60 }, 'ne', 160, 100);
    ok(k1.w / k1.h === 80 / 60 && k1.x === 10 && k1.y === 10, 'corner: the ratio is kept, the opposite corner stays: ' + JSON.stringify(k1));
    const k2 = picKeepRatio({ x: 10, y: 10, w: 80, h: 60 }, 'sw', 40, 60);
    ok(k2.x + k2.w === 90 && k2.y + k2.h === 70 && Math.abs(k2.w / k2.h - 80 / 60) < 0.05, 'corner sw: ' + JSON.stringify(k2));
    const it2 = { w: 160, h: 60, free: false };
    picKeepAspect(it2, 'w', { w: 80, h: 60 });
    ok(it2.h === 120, 'typed width: the height follows');
    const it3 = { w: 160, h: 60, free: true };
    picKeepAspect(it3, 'w', { w: 80, h: 60 });
    ok(it3.h === 60, 'free: the height stays');
    // ---- pan
    const rr = picAdd(PNG1, { w: 400, h: 300, name: 'p' });
    const pi = { x: 0, y: 0, w: 100, h: 100, fit: 'crop', cz: 2, cu: 0.5, cv: 0.5, src: { ref: rr } };
    ok(picPanBy(pi, { cu: 0.5, cv: 0.5 }, 10, 0) && pi.cu < 0.5, 'dragging right moves the picture right (the centre moves left): ' + pi.cu);
    pi.fit = 'fit';
    ok(picPanBy(pi, { cu: 0.5, cv: 0.5 }, 10, 0) === false, 'no pan in the fit mode');
    // ---- the undo steps do not carry the pictures (megabytes), the live store stays; undo of a deletion brings the item back with its picture
    const us = documentState.undoS;
    pushUndo();
    ok(!us[us.length - 1].rest.includes('iVBOR') && us[us.length - 1].rest.includes('"proj"'), 'an undo step has no picture data');
    const shU = proj().sheets.find(s => s.items.some(i => i.t === 'pic'));
    const shUid = shU.id;
    const nPic = shU.items.filter(i => i.t === 'pic').length;
    shU.items = shU.items.filter(i => i.t !== 'pic');
    undo();
    ok(proj().sheets.find(s => s.id === shUid).items.filter(i => i.t === 'pic').length === nPic && nPic > 0, 'undo brings the item back');
    ok(S.x.pics && Object.keys(S.x.pics).length >= 1 && picGet(proj().sheets.find(s => s.id === shUid).items.find(i => i.t === 'pic').src.ref), 'the picture is there after the undo');
    // ---- copy through the sheet clipboard: the copy has the same reference, no second record
    const sh = proj().sheets[0];
    const pic = addPicItem(sh, rr);
    P_.cur = sh.id;
    sheetMode(true);
    goSheet(sh.id);
    SHT.sel = pic.id;
    const n0 = Object.keys(S.x.pics).length;
    uiHooks.sheetClip('copy');
    uiHooks.sheetClip('paste', { x: 100, y: 100 });
    const cp = sh.items.filter(i => i.t === 'pic' && i.src.ref === rr);
    ok(cp.length === 2 && cp[0].id !== cp[1].id, 'the copy is a new item with the same reference');
    ok(Object.keys(S.x.pics).length === n0, 'no new record');
    sheetMode(false);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 50);
