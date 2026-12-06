// fs2 (owner 2026-12-06): ведомость — named, configured, LIVE table of the project (S.x.ved). The registry of sources by categories (every category with data has a working
// source, rows on the villa are not empty where the data exist), the columns (on / off, order, title, width), the filter, the grouping with subtotals, the sorting, the totals,
// the numbering, the live update after an edit of the model, write / read of the project, an old project without ведомостей, the time on the villa.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    sample('villa');
    // an old project has no ведомостей and is not changed by reading
    ok(vedList().length === 0 && !S.x.ved, 'a project without ведомостей: empty list, no key');
    // ---- the registry: every category has a source; the sources have columns; rows where the data exist
    const cats = new Set(vedSources().map(s => s.cat));
    for (const [c] of VED_CATS) ok(cats.has(c), 'a source in the category ' + c);
    ok(vedSources().length >= 30, 'sources: ' + vedSources().length);
    const EMPTY_OK = new Set(['heat-pipes', 'low-spec']); // the villa has no heating pipes / no network equipment in the specification
    let t0 = Date.now();
    for (const s of vedSources()) {
      ok(s.cols.length >= 3 && s.cols.every(c => c.key && c.title), s.id + ': columns');
      const R = vedRows(s.id);
      if (!EMPTY_OK.has(s.id)) ok(R.length > 0, s.id + ': rows on the villa');
      const d = vedDraft(s.id);
      const C = vedCompute(d);
      ok(C.cols.length >= 2 && C.lines.length > 0 || EMPTY_OK.has(s.id), s.id + ': the table of the template');
    }
    const ms = Date.now() - t0;
    ok(ms < 6000, 'all sources on the villa: ' + ms + ' ms');
    // ---- the explication of the rooms: names, areas, the total
    const rooms = vedAdd('arch-rooms');
    let C = vedCompute(rooms);
    const rows = C.lines.filter(l => l.t === 'r');
    ok(rows.length === 11 && rows[0].cells[0] === '1', 'rooms: 11 positions');
    const A = S.ents.filter(e => e.type === 'floorz').reduce((s, e) => s + polyArea(e.pts) / 1e6, 0);
    const tot = C.lines.find(l => l.t === 'T');
    ok(tot && Math.abs(parseFloat(tot.cells[2].replace(',', '.')) - A) < 0.01, 'rooms: total area ' + (tot && tot.cells.join('|')) + ' vs ' + A);
    // ---- columns: enable, order, title, width
    vedPatch(rooms.id, { cols: [{ key: 'area', title: 'S, м²', dec: 1, w: 30 }, { key: 'name' }, { key: 'perim' }] });
    C = vedCompute(rooms);
    ok(C.cols.map(c => c.key).join() === '#,area,name,perim', 'columns order: ' + C.cols.map(c => c.key));
    ok(C.cols[1].title === 'S, м²' && C.cols[1].w === 30, 'title and width of a column');
    ok(C.lines[0].cells[1] === '9,2', 'decimals of a column: ' + C.lines[0].cells[1]);
    // ---- the numbering can be off
    vedPatch(rooms.id, { num: false });
    ok(vedCompute(rooms).cols[0].key === 'area', 'no numbering');
    vedPatch(rooms.id, { num: true });
    // ---- the filter by the text and by an attribute
    vedPatch(rooms.id, { cols: [{ key: 'name' }, { key: 'area' }], filter: { q: 'спальня' } });
    C = vedCompute(rooms);
    ok(C.n === 2 && C.total === 11, 'filter by text: ' + C.n);
    vedPatch(rooms.id, { filter: { q: '', lv: 'Нет такого' } });
    ok(vedCompute(rooms).n === 0, 'filter by the level');
    vedPatch(rooms.id, { filter: { lv: '' } });
    // ---- the sort and the order inside
    vedPatch(rooms.id, { sort: { by: 'area', dir: -1 } });
    C = vedCompute(rooms);
    const ar = C.lines.filter(l => l.t === 'r').map(l => parseFloat(l.cells[2].replace(',', '.')));
    ok(ar.every((x, i) => !i || ar[i - 1] >= x), 'sorted by area descending: ' + ar);
    // ---- grouping with subtotals: walls by type
    const walls = vedAdd('arch-walls');
    C = vedCompute(walls);
    ok(C.lines.some(l => l.t === 'g') && C.lines.some(l => l.t === 's') && C.lines.some(l => l.t === 'T'), 'walls: group, subtotal, total');
    const L = S.ents.filter(e => e.type === 'wall').reduce((s, e) => s + wallSpecArea(e).L / 1000, 0);
    const lenIdx = C.cols.findIndex(c => c.key === 'len');
    const totW = parseFloat(C.lines.find(l => l.t === 'T').cells[lenIdx].replace(',', '.'));
    ok(Math.abs(totW - L) < 0.02, 'walls total length ' + totW + ' vs ' + L);
    const subs = C.lines.filter(l => l.t === 's').reduce((s, l) => s + parseFloat(l.cells[lenIdx].replace(',', '.')), 0);
    ok(Math.abs(subs - totW) < 0.03, 'subtotals add up to the total: ' + subs);
    vedPatch(walls.id, { group: { by: '' }, totals: false });
    C = vedCompute(walls);
    ok(!C.lines.some(l => l.t !== 'r'), 'no group, no total');
    // ---- the cable journal: sum of lengths = the sum of wireLen
    const cj = vedAdd('el-cables');
    C = vedCompute(cj);
    const li = C.cols.findIndex(c => c.key === 'len');
    const Wsum = S.ents.filter(e => e.type === 'wire').reduce((s, e) => s + wireLen(e).total / 1000, 0);
    ok(Math.abs(parseFloat(C.lines.find(l => l.t === 'T').cells[li].replace(',', '.')) - Wsum) < 0.05, 'cable journal total length');
    ok(vedCompute(vedAdd('el-groups')).lines.filter(l => l.t === 'r').length === S.elec.groups.length, 'groups of the panel');
    // ---- live: an edit of the model changes the table
    const before = vedCompute(rooms).total;
    const fz = S.ents.find(e => e.type === 'floorz');
    const name0 = fz.name;
    fz.name = 'Кладовая';
    documentState.docVer++;
    vedPatch(rooms.id, { filter: { q: 'кладовая' } });
    ok(vedCompute(rooms).n === 1, 'live: the renamed room is found');
    fz.name = name0;
    documentState.docVer++;
    vedPatch(rooms.id, { filter: { q: '' } });
    S.ents.push({ ...JSON.parse(JSON.stringify(fz)), id: 9001, name: 'Новая', pts: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }] });
    documentState.docVer++;
    ok(vedCompute(rooms).total === before + 1, 'live: a new room appears');
    S.ents.pop();
    documentState.docVer++;
    ok(vedCompute(rooms).total === before, 'live: and disappears');
    // ---- the specification source has the row of the specification
    const sp = vedCompute(vedAdd('spec-all'));
    ok(sp.n === specRowsPriced({ thumbs: false }).length, 'spec-all = the rows of the specification: ' + sp.n);
    // ---- duplicate, reset, delete
    const d2 = vedDup(rooms.id);
    ok(d2.id !== rooms.id && d2.name.includes('копия') && vedList().length >= 5, 'duplicate');
    vedReset(rooms.id);
    ok(vedById(rooms.id).cols.length === vedSourceById('arch-rooms').cols.filter(c => c.def !== false).length, 'reset to the template');
    ok(vedDel(d2.id) && !vedById(d2.id), 'delete');
    // ---- a source that has gone: the table says so, nothing throws
    ok(vedCompute({ id: 'x', src: 'nope' }).err, 'unknown source');
    // ---- the project round trip: the document keeps the settings, not the rows
    const js = JSON.stringify(S.x.ved);
    ok(!js.includes('Прихожая'), 'the content is not stored');
    const snap = JSON.parse(JSON.stringify(S.x.ved));
    S.x.ved = JSON.parse(js);
    ok(vedCompute(vedById(rooms.id)).n === 11 && snap.items.length === vedList().length, 'the table after the round trip');
    // ---- the export: matrix, csv, xlsx
    const M = vedMatrix(vedById(rooms.id));
    ok(M[0][0] === 'Поз.' && M.length === 13, 'matrix: header + 11 + total: ' + M.length);
    ok(vedCsv(vedById(rooms.id)).includes('Прихожая'), 'csv');
    const X = vedXlsx(vedById(rooms.id));
    ok(X instanceof Uint8Array && X[0] === 0x50 && X[1] === 0x4b, 'xlsx is a zip');
    const back = await xlsxRead(X);
    ok(back[1].includes('Прихожая') && back.length === 13, 'xlsx read back: ' + back.length);
        // Г: wall devices (switches, sockets) stand on the wall face: their room is the one they face
    const dv = vedRows('el-devices');
    const noRoom = dv.filter(r => !r.room);
    console.log('devices', dv.length, 'without a room', noRoom.length);
    ok(dv.length > 20 && noRoom.length <= Math.floor(dv.length * 0.1), 'wall devices have a room: ' + noRoom.length + ' of ' + dv.length + ' without');
    ok(dv.some(r => /выключ|розет/i.test(r.name) && r.room), 'a switch or socket has a room');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
