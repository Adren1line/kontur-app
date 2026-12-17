// fs2: the legend column of a ведомость («Обозн.», column kind `sym`): the symbol of a row is drawn by the code of the plan; the sources that have it; the lights without the height.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    sample('modern');
    const SYMS = ['el-devices', 'el-lights', 'low-devices', 'equip-fixtures', 'heat-rad', 'el-cables', 'el-groups', 'water-pipes', 'sewer-pipes', 'heat-pipes', 'vent-ducts', 'fin-rooms', 'arch-openings'];
    const have = [],
      none = [];
    for (const id of SYMS) {
      const src = vedSourceById(id);
      ok(src && src.cols.some(c => c.kind === 'sym'), id + ': a symbol column');
      const v = vedAdd(id);
      const R = vedCompute(v);
      ok(R.cols.some(c => c.kind === 'sym'), id + ': the column is on by default');
      const withSy = R.lines.filter(l => l.t === 'r' && l.sy && l.sy.some(Boolean));
      if (!R.lines.some(l => l.t === 'r')) {
        none.push(id + ' (empty on the villa)');
        continue;
      }
      ok(withSy.length > 0, id + ': the rows have symbols');
      let drawn = 0;
      for (const l of withSy.slice(0, 40)) for (const sy of l.sy) if (sy && vedSymFit(sy, 5, 5)) drawn++;
      ok(drawn > 0, id + ': the symbols draw primitives');
      ok(R.lines.every(l => l.t !== 'r' || l.cells.every((c, i) => R.cols[i].kind !== 'sym' || c === '')), id + ': the cell text of a symbol is empty');
      have.push(id);
      // the table text export has no symbol column
      ok(!vedCsv(v).split('\n')[0].includes('Обозн'), id + ': csv without the symbol column');
      vedDel(v.id);
    }
    console.log('sources with a symbol:', have.join(', '), '| not checked:', none.join(', '));
    ok(have.length >= 10, 'symbols in sources: ' + have.length);
    // the symbol is the symbol of the plan: sizes of the circle of a spot light and the ring light follow the plan code (r = 90 mm: spot 0.65 r, ring 1.05 r)
    const spotS = symbolOps({ k: 'ent', e: { type: 'dev', kind: 'lspot' } });
    const ringS = symbolOps({ k: 'ent', e: { type: 'dev', kind: 'lring' } });
    const sw = symbolOps({ k: 'ent', e: { type: 'dev', kind: 'sw1' } });
    ok(spotS && ringS && sw, 'ops of kinds');
    ok(Math.abs(spotS.w - 2 * 0.65 * 90) < 4, 'spot light: width of the plan symbol ' + spotS.w);
    ok(Math.abs(ringS.w - 2 * 1.05 * 90) < 4, 'ring light: width of the plan symbol ' + ringS.w);
    ok(spotS.ops.length >= 3 && ringS.ops.length >= 2, 'the strokes of the symbols: ' + spotS.ops.length + ' / ' + ringS.ops.length);
    ok(JSON.stringify(spotS.ops) !== JSON.stringify(ringS.ops) && JSON.stringify(sw.ops) !== JSON.stringify(spotS.ops), 'kinds differ');
    // the group number is drawn like on the plan (a text in the colour of the group)
    const lights = S.ents.filter(e => e.type === 'dev' && DEVK[e.kind] && DEVK[e.kind].f === 'light' && e.group != null);
    ok(lights.length > 0, 'villa has lights in groups');
    const gS = symbolOps(vedSymEnt(lights[0]));
    ok(gS.ops.some(o => o.t === 't' && o.text === String(lights[0].group)), 'the group number as text in the symbol');
    // the SVG: vector, with the text of the symbol
    const svg = vedSymSvg(vedSymEnt(lights[0]), 8, 6);
    ok(svg.startsWith('<svg') && svg.includes('<polyline') || svg.includes('<polygon'), 'svg of the symbol');
    // Б: lights — no height by default, the column is available; a clear set of columns
    const lv = vedAdd('el-lights');
    const LR = vedCompute(lv);
    const titles = LR.cols.map(c => c.title).join('|');
    ok(!/Высота/.test(titles), 'no height in the lights by default: ' + titles);
    ok(vedSourceById('el-lights').cols.some(c => c.key === 'z'), 'the height stays available');
    ok(/Обозн/.test(titles) && /Наименование/.test(titles) && /Группа/.test(titles) && /Мощность/.test(titles) && /Кол/.test(titles) && /Помещение/.test(titles), 'columns of lights: ' + titles);
    ok(LR.lines.some(l => l.t === 'T' || l.t === 's'), 'the sums of the lights');
    vedPatch(lv.id, { cols: [{ key: 'sym' }, { key: 'name' }, { key: 'z' }] });
    ok(vedCompute(lv).cols.some(c => /Высота/.test(c.title)), 'the height can be turned on');
    ok(/подсветка лентой/i.test(vedSourceById('el-lights').hint), 'the hint of the lights names the strip ведомость');
    // the legend template: the symbols of the project, no quantities
    for (const sid of ['legend-el', 'legend-all']) {
      const src = vedSourceById(sid);
      ok(src, 'template ' + sid);
      const v = vedAdd(sid);
      const R = vedCompute(v);
      ok(R.cols.some(c => c.kind === 'sym') && !R.cols.some(c => /Кол/.test(c.title)), sid + ': symbol + name, no quantity');
      const rows = R.lines.filter(l => l.t === 'r');
      ok(rows.length >= 5 && rows.every(l => l.sy && l.sy.some(Boolean)), sid + ': rows with symbols: ' + rows.length);
      const names = rows.map(l => l.cells.join('|'));
      ok(new Set(names).size === names.length, sid + ': every symbol once');
      vedDel(v.id);
    }
    const lg = vedAdd('legend-el');
    vedPatch(lg.id, { filter: { lv: 'Этаж 1' } });
    const all = vedCompute(vedAdd('legend-el')).lines.filter(l => l.t === 'r').length;
    console.log('legend rows (all / level 1):', all, vedCompute(lg).lines.filter(l => l.t === 'r').length);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
