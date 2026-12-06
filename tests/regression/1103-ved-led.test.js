// fs2: ведомость «Подсветка: профиль и лента» и «Трековые системы»: the rows come from the `spec` of the element types, so the sums are those of the specification (the villa and a scene with strips).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    sample('villa');
    const rooms = S.ents.filter(e => e.type === 'floorz');
    const r0 = rooms[0];
    const cx = r0.pts.reduce((a, p) => a + p.x / r0.pts.length, 0),
      cy = r0.pts.reduce((a, p) => a + p.y / r0.pts.length, 0);
    // a scene: strips with a profile, one without, one with a sensor
    const mk = (dx, o) => S.ents.push({ id: newId(), type: 'ledline', segs: [[[cx + dx, cy, 2200], [cx + dx + 3100, cy, 2200]], [[cx + dx, cy + 200, 2200], [cx + dx + 1500, cy + 200, 2200]]], wpm: 9.6, volt: 24, prof: 'surf', ct: 3000, psu: 'local', ctl: 'sw', layer: 'Освещение', ...o });
    mk(-1500, {});
    mk(-1000, { prof: 'rec', wpm: 14.4 });
    mk(-500, { prof: 'none', ctl: 'sensor' });
    documentState.docVer++;
    ok(vedSourceById('el-led') && vedSourceById('el-tracks'), 'sources are registered');
    const v = vedAdd('el-led');
    const R = vedCompute(v);
    const rows = vedRows('el-led');
    ok(rows.length >= 12, 'rows of strips: ' + rows.length);
    const tapeM = rows.reduce((s, r) => s + (r.tapeM || 0), 0);
    const profM = rows.reduce((s, r) => s + (r.profM || 0), 0);
    ok(tapeM > 10 && profM > 5, `tape ${tapeM} m, profile ${profM} m`);
    // the sums are those of the specification (by the name of the row)
    const spec = specRowsPriced({ thumbs: false });
    const bySpec = new Map();
    for (const r of spec) bySpec.set(r.name, (bySpec.get(r.name) || 0) + (+r.q || 0));
    const byVed = new Map();
    for (const r of rows) byVed.set(r.name, (byVed.get(r.name) || 0) + (+r.q || 0));
    let n = 0;
    for (const [name, q] of byVed) {
      if (!/Лента светодиодная|Профиль алюминиевый|Рассеиватель матовый|Заглушки торцевые профиля|Клипсы крепления профиля|Коннектор \/ провод питания ленты|Датчик для LED|LED-лента 10 Вт/.test(name)) continue;
      ok(bySpec.has(name) && Math.abs(bySpec.get(name) - q) < 0.03 * Math.max(1, rows.length), `«${name}»: ведомость ${q}, спецификация ${bySpec.get(name)}`);
      n++;
    }
    ok(n >= 6, 'matched rows: ' + n);
    // the profile of a mirror strip: its length is the length of the strip (no separate row in the specification); the rooms are filled
    const mt = rows.filter(r => r.name === 'LED-лента 10 Вт/м в профиле, м');
    const mp = rows.filter(r => r.name === 'Профиль для LED-ленты зеркала, м');
    ok(mt.length > 0 && mp.length === mt.length, 'a profile row for every mirror strip: ' + mt.length + '/' + mp.length);
    ok(Math.abs(mt.reduce((a, r) => a + r.q, 0) - mp.reduce((a, r) => a + r.profM, 0)) < 0.001, 'profile m = strip m in the profile');
    ok(mp.every(r => r.unit === 'м' && r.room), 'unit and room of the mirror profile: ' + mp.map(r => r.room));
    // the power supplies are the rows of the specification
    const psu = [...byVed].filter(([k]) => /^Блок питания/.test(k));
    ok(psu.length > 0 && psu.every(([k, q]) => bySpec.has(k) && bySpec.get(k) >= q), 'power supplies are in the specification: ' + psu.length);
    // the room, the group by the room with the subtotals and the total of metres
    ok(rows.some(r => r.room), 'rooms of the strips');
    ok(R.lines.some(l => l.t === 's') && R.lines.some(l => l.t === 'T'), 'subtotals by the room and the total');
    const tot = R.lines.find(l => l.t === 'T');
    const ti = R.cols.findIndex(c => c.key === 'tapeM'),
      pi = R.cols.findIndex(c => c.key === 'profM');
    ok(Math.abs(parseFloat(tot.cells[ti].replace(',', '.')) - tapeM) < 0.02 && Math.abs(parseFloat(tot.cells[pi].replace(',', '.')) - profM) < 0.02, 'the total of tape and profile in metres');
    ok(R.cols.some(c => c.kind === 'sym') && R.lines.some(l => l.sy && l.sy.some(Boolean)), 'the line sample as on the plan');
    // the lights are a separate ведомость: no strips there
    ok(!vedRows('el-lights').some(r => /Лента|Профиль/.test(r.name)), 'the lights do not list strips');
    // tracks
    const tv = vedAdd('el-tracks');
    const TR = vedRows('el-tracks');
    ok(TR.length > 0, 'tracks of the villa: ' + TR.length);
    const trSpec = spec.filter(r => /Шинопровод|Блок питания \d+ В .* для трека|Соединитель|Заглушка торцевая|Ввод питания/.test(r.name));
    const trSum = new Map();
    for (const r of TR) trSum.set(r.name, (trSum.get(r.name) || 0) + r.q);
    for (const [name, q] of trSum) {
      const sp = spec.filter(r => r.name === name).reduce((s, r) => s + r.q, 0);
      ok(sp > 0 && Math.abs(sp - q) < 0.01, `track row «${name}»: ${q} / ${sp}`);
    }
    ok(TR.some(r => r.len > 0), 'length of the bus');
    // the documents: the hint of the lights points to the strip ведомость
    ok(/Подсветка: профиль и лента/.test(vedSourceById('el-lights').hint), 'hint of the lights');
    console.log('led rows', rows.length, 'tape m', tapeM.toFixed(2), 'profile m', profM.toFixed(2), 'track rows', TR.length);
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
