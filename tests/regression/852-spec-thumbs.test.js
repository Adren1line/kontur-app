// Miniatures of the specification rows taken from the models (owner 2026-12-05): the search «row → record of the library» by the article and by the name, the choice of the source by the kind of
// the row (library model · object of the project · sample of a running material · nothing), the cache keys, the types' own say (XT.<type>.specThumb), the plans stay out of the data of the rows,
// the batch without WebGL does not fail and obeys «без картинок». The coverage of the three demo projects.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ': ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b));
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;

    // ---- the search in the library: by the article, by an article inside the name, by the exact name
    const tece = LIBMODELS.find(m => /^TECE/i.test(m.brand) && /^\d{6}$/.test(String(m.art)));
    ok(tece, 'the library has a TECE model with an article of 6 digits');
    eq((libModelFind({ art: tece.art, name: 'что угодно' }) || {}).id, tece.id, 'by the field art');
    eq((libModelFind({ art: '', name: 'TECE ' + tece.art + ' Соединение прямое с накидной гайкой' }) || {}).id, tece.id, 'by the article inside the name');
    eq((libModelFind({ art: ' ' + String(tece.art).toLowerCase() + ' ', name: '' }) || {}).id, tece.id, 'spaces and case are not important');
    const poly = LIBMODELS.find(m => m.brand === 'Poloplast' && /^\d{5}$/.test(String(m.art)));
    ok(poly, 'Poloplast model');
    eq((libModelFind({ art: '', name: 'Poloplast POLO-KAL NG ' + poly.art + ' Труба' }) || {}).id, poly.id, 'Poloplast: the article inside the name');
    const named = LIBMODELS.find(m => m.name && /^[^\d]*$/.test(m.name) === false && (!m.art || /уточнить|—/.test(m.art)));
    ok(named, 'a model without an article');
    eq((libModelFind({ art: '', name: named.name }) || {}).id, named.id, 'by the exact name');
    eq((libModelFind({ art: '', name: named.name.toUpperCase().replace('Ё', 'е') + ' · 12.5 м²' }) || {}).id, named.id, 'the name: case and the part after « · »');
    ok(!libModelFind({ art: 'уточнить', name: 'Кабель ВВГнг(А)-LS 3×1,5' }), 'a cable is not a model');
    ok(!libModelFind({ art: '—', name: 'Окно REHAU Grazio 1470×1470, 4-16-4' }), 'a window is not a model; numbers of sizes are not articles');
    ok(!libModelFind({ art: '', name: 'Профиль ПН 50/40 3000' }), 'sizes are not articles');
    ok(!libModelFind(null) && !libModelFind({}), 'no row — no model');
    eq(libArtTokens('TECE 763616 Соединение, Ø16 арт. 173H9130.10. и 300'), ['763616', '173H9130.10'], 'tokens of the article: 4+ characters with a digit');

    // ---- the plans of the rows of the demo projects
    const cover = {};
    for (const kind of ['house', 'flat', 'villa']) {
      sample(kind);
      documentState.docVer++;
      const rows = specRowsPriced({ thumbs: false });
      ok(rows.length > 100, kind + ': rows ' + rows.length);
      const kinds = {};
      for (const r of rows) {
        const k = r.tplan ? r.tplan.kind : '-';
        kinds[k] = (kinds[k] || 0) + 1;
      }
      cover[kind] = kinds;
      const by = (re, f) => rows.filter(r => re.test(r.name) && (!f || f(r)));
      // objects: a door, a window, an appliance, a radiator, a light
      ok(by(/^Дверь (распашная|входная)/).every(r => r.tplan && r.tplan.kind === 'obj'), kind + ': a door is drawn from its own model');
      ok(by(/^Окно /).every(r => r.tplan && r.tplan.kind === 'obj'), kind + ': a window');
      ok(by(/^Раковина/).every(r => r.tplan && (r.tplan.kind === 'obj' || r.tplan.kind === 'lib')), kind + ': a sink: ' + JSON.stringify(by(/^Раковина/).map(r => [r.name, r.tplan && r.tplan.kind, r.ids])));
      ok(by(/^Радиатор/).every(r => r.tplan && (r.tplan.kind === 'obj' || r.tplan.kind === 'lib')), kind + ': a radiator ' + JSON.stringify(by(/^Радиатор/).map(r => [r.name, r.tplan && r.tplan.kind, r.ids])));
      // parts of an object have no picture of the whole object: the mixer of a sink, the frame of a socket, the lock of a door
      ok(by(/^(Смеситель для раковины|Сифон для раковины)/).every(r => !r.tplan || r.tplan.kind !== 'obj'), kind + ': the mixer is not the sink');
      ok(by(/^(Рамка|Подрозетник)/).every(r => !r.tplan || r.tplan.kind !== 'obj'), kind + ': a frame / a box is not the socket');
      ok(by(/^(Замок|Глазок|Порог металлический)/).every(r => !r.tplan), kind + ': the lock of a door has no picture');
      ok(by(/^Полотно глухое/).every(r => !r.tplan || r.tplan.kind !== 'obj'), kind + ': the leaf is not the door');
      ok(by(/^Тройник на стояке|^Кран шаровой ½″$/).every(r => !r.tplan || r.tplan.kind !== 'obj'), kind + ': a riser is a part of a node');
      ok(by(/^Электровывод/).every(r => !r.tplan), kind + ': a cable outlet has no picture (a placeholder box)');
      // running material: samples
      const cab = by(/^Кабель ВВГнг/, r => r.sec === 'Электрика');
      ok(cab.every(r => r.tplan && r.tplan.kind === 'sample' && r.tplan.s.k === 'cable'), kind + ': a cable is a sample');
      ok(by(/^Труба гофрированная ПВХ/).every(r => r.tplan && r.tplan.s.k === 'corr'), kind + ': a corrugated tube');
      ok(by(/^Воздуховод гибкий/).every(r => r.tplan && r.tplan.s.k === 'flex'), kind + ': a flexible duct');
      ok(by(/^Профиль П[СНП] \d+\/\d+, L=/).every(r => r.tplan && r.tplan.s.k === 'prof'), kind + ': a profile');
      ok(by(/^Штукатурка гипсовая|^Затирка|^Клей плиточный|^Шуруп|^Дюбель/).every(r => !r.tplan), kind + ': consumables have no sample');
      // a section of colours repeats the objects: nothing
      ok(rows.filter(r => /^Цвета и покрытия/.test(r.sec)).every(r => !r.tplan), kind + ': the table of colours has no pictures');
      // a catalogue item is drawn as before
      for (const r of rows.filter(r => r.asset)) ok(r.tplan && r.tplan.kind === 'asset', kind + ': a catalogue item');
      // the plan is not the data of the row
      ok(!/tplan/.test(JSON.stringify(rows)), kind + ': the plan does not reach the data');
      ok(!Object.keys(rows[0]).includes('tplan'), kind + ': the plan is not enumerable');
    }
    const c = cover.villa;
    const pic = k => (c.asset || 0) + (c.lib || 0) + (c.obj || 0) + (c.sample || 0);
    ok(pic() > 120, 'villa: rows with a source of a picture: ' + JSON.stringify(c));
    ok((c.obj || 0) > 30 && (c.sample || 0) > 40 && (c.lib || 0) > 10, 'villa: all three sources work: ' + JSON.stringify(c));
    console.log('coverage', JSON.stringify(cover));

    // ---- the library gives the models of the rows with an article (water, heating)
    sample('villa');
    documentState.docVer++;
    const vr = specRowsPriced({ thumbs: false });
    const lib = vr.filter(r => /^TECE \d+/.test(r.name));
    ok(lib.length >= 8, 'TECE rows: ' + lib.length);
    ok(lib.filter(r => r.tplan && r.tplan.kind === 'lib').length >= lib.length * 0.8, 'most of the TECE rows are found in the library: ' + lib.filter(r => r.tplan && r.tplan.kind === 'lib').length + ' of ' + lib.length);

    // ---- the cache keys: the same parameters — one picture; another diameter or colour — another one; the place does not matter
    const key = r => r.tplan && r.tplan.key;
    const k1 = vr.filter(r => r.tplan && r.tplan.kind === 'sample' && r.tplan.s.k === 'cable').map(key);
    eq([...new Set(k1)].length, k1.length, 'the cables 3×1,5 / 3×2,5 / 3×6 have different keys (unique rows)');
    const doors = vr.filter(r => /^Дверь распашная, полотно 734/.test(r.name));
    ok(doors.length === 1 && doors[0].ids.length >= 2, 'a row of several equal doors');
    const d0 = byId(doors[0].ids[0]),
      d1 = byId(doors[0].ids[1]);
    eq(thumbObjKey({ ...d0, id: 999, host: 5, t: 77, p: { x: 1, y: 2 } }), thumbObjKey({ ...d0, id: 1, host: 6, t: 88, p: { x: 9, y: 9 } }), 'the place of an element is not in the key');
    ok(thumbObjKey(d0) !== thumbObjKey({ ...d0, w: d0.w + 100 }), 'the width is in the key');
    ok(thumbObjKey(d0) !== thumbObjKey({ ...d0, cfg: { ...d0.cfg, frame: { ...d0.cfg.frame, color: '#ff0000' } } }), 'the colour is in the key');
    ok(d1, 'the second door');
    const sm = { k: 'pipe', d: 16, col: '#3f86c9' };
    ok(sampleModel(sm) && sampleModel(sm).meshes.length === 1, 'a sample of a pipe has a mesh');
    for (const s of [{ k: 'cable', d: 9 }, { k: 'corr', d: 16 }, { k: 'flex', d: 160 }, { k: 'duct', d: 250 }, { k: 'rduct', w: 300, h: 200 }, { k: 'elbow', d: 50, a: 45 }, { k: 'prof', w: 50, h: 40, u: true }, { k: 'prof', w: 50, h: 50 }, { k: 'sheet' }, { k: 'swatch', col: '#d9dcd8', tile: true }, { k: 'swatch', col: '#fff' }]) {
      const m = sampleModel(s);
      ok(m && m.meshes.length && m.bbox.max[0] > m.bbox.min[0], 'a sample ' + s.k + ' has a geometry');
      ok(m.meshes.every(x => x.pos.length % 9 === 0 && x.pos.every(Number.isFinite)), 'a sample ' + s.k + ': finite triangles');
    }
    ok(!sampleModel({ k: 'nothing' }), 'an unknown sample: no model');

    // ---- the type says its own: XT.<type>.specThumb
    const fixes = vr.filter(r => r.ids.some(i => (byId(i) || {}).type === 'fix'));
    ok(fixes.length > 5, 'rows of fixtures');
    const riser = byId(vr.find(r => /^Тройник на стояке/.test(r.name)).ids[0]);
    eq(XT.fix.specThumb(riser, { name: 'x' }, { primary: true }), false, 'a riser: the hook says «нет»');
    eq(XT.dev.specThumb({ kind: 'eout' }, { name: 'Электровывод' }), false, 'a cable outlet: нет');
    eq(XT.dev.specThumb({ kind: 'sw1' }, { name: 'Выключатель 1-клавишный · Schneider' }), true, 'a switch: да');
    eq(XT.dev.specThumb({ kind: 'sw1' }, { name: 'Рамка 1-постовая' }), undefined, 'a frame: the default rules (no)');
    eq(XT.door.specThumb({}, { name: 'Дверь распашная, полотно 734×2059' }), true, 'a door row: да');
    eq(XT.door.specThumb({}, { name: 'Замок (основной + дополнительный)' }), false, 'a lock: нет');
    const wall = vr.find(r => /^Покраска/.test(r.name));
    ok(wall && wall.tplan && wall.tplan.s.k === 'swatch' && /^#[0-9a-f]{6}$/i.test(wall.tplan.s.col), 'paint of a wall: a plate of its colour');
    eq(XT.wall.specThumb({ type: 'wall' }, { name: 'Газобетон D500' }), undefined, 'a wall body: no sample');

    // ---- the batch without WebGL (the tests): nothing is drawn, nothing fails, the progress is reported, the stop works
    specThumbsForget();
    const prog = [];
    const rb = specRowsPriced({ thumbs: false });
    const info = await specThumbsBatch(rb, { size: 192, ms: 20000, progress: (d, t, ph) => prog.push([d, t, ph]) });
    ok(info.total > 100 && info.n === 0 && !info.stopped, 'no WebGL: ' + JSON.stringify(info));
    ok(prog.length >= 2 && prog[0][2] === 'load' && prog[prog.length - 1][0] === info.total, 'progress: from the load to the end');
    const t0 = Date.now();
    const info2 = await specThumbsBatch(specRowsPriced({ thumbs: false }), { stop: () => true });
    ok(info2.stopped && Date.now() - t0 < 5000, 'the button «без картинок» stops at once: ' + JSON.stringify(info2));
    // a picture given by the row itself is kept
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const rr = [{ name: 'x', thumb: png, ids: [] }];
    eq(specThumb(rr[0]), png, 'a picture of the row itself');
    ok(specThumb({ name: 'y', thumb: 'javascript:alert(1)' }) === null, 'a foreign address is not shown');

    // ---- rows, names and quantities do not depend on the pictures
    const a = specRowsPriced({ thumbs: false }).map(r => [r.sec, r.name, r.q]);
    const b = specRowsPriced().map(r => [r.sec, r.name, r.q]);
    eq(a, b, 'the set of rows does not depend on the pictures');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
