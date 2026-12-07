// vp1 in a real browser: the window «Ведомости…», the category «Отделка и материалы» — both ведомости («Ведомость отделки помещений» with the column «Плинтус», «Ведомость плинтусов, карнизов и молдингов»), the ведомость on a sheet.
// Pictures tests/out/ved-trims-window.png, ved-trims-rooms.png, ved-trims-sheet.png.
// @timeout 300
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const path = require('path'),
      fs = require('fs');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1366, 800, { theme: 'mac', scene: 'villa' });
    pg.on('dialog', d => d.accept());
    const OUT = A.OUT;
    const K = (f, a) => pg.evaluate(f, a);
    // plinths in two rooms, a cornice, a Evroplast plinth (the villa has a molding)
    const made = await K(() => {
      const k = window.__kontur,
        S = k.S;
      let id = Math.max(...S.ents.map(e => +e.id || 0)) + 1;
      const zs = S.ents.filter(e => e.type === 'floorz' && e.pts.length >= 4);
      const edge = (z, i) => [z.pts[i], z.pts[(i + 1) % z.pts.length]].map(p => ({ x: p.x, y: p.y }));
      const mk = (kind, zone, prof, pts) =>
        S.ents.push({ id: id++, type: 'trim', kind, prof, zone, z: zone === 'ceil' ? S.ceil : 0, side: 'L', closed: false, pts, color: '#f3f3f0', layer: k.ensureLayer('Переходные элементы') });
      for (const z of [zs[0], zs[6]]) {
        mk('plinth', 'floor', 'tr_plinth', edge(z, 0));
        mk('plinth', 'floor', 'tr_plinth', edge(z, 1));
      }
      mk('plinth', 'floor', 'ev_1.53.101', edge(zs[6], 2));
      mk('cornice', 'ceil', 'ev_1.50.100', [...edge(zs[6], 0), ...edge(zs[6], 1).slice(1)]);
      k.docView.docVer++;
      return [zs[0].name, zs[6].name];
    });
    await pg.evaluate(() => window.__kontur.openVed({ src: 'fin-trims' }));
    await pg.waitForSelector('#vedWin .vt-cat');
    const cat = await pg.$$eval('#vedWin .vt-src', t => t.map(x => x.textContent.trim()));
    ok(cat.some(t => /Ведомость отделки помещений/.test(t)) && cat.some(t => /Ведомость плинтусов, карнизов и молдингов/.test(t)), 'both ведомости in the tree: ' + cat.length);
    await pg.waitForSelector('#vedWin table.vedtab tbody tr');
    const head = await pg.$$eval('#vedWin table.vedtab thead th', t => t.map(x => x.textContent));
    ok(head.includes('Сечение / артикул') && head.includes('Длина, м'), 'columns: ' + head);
    const txt = await pg.$eval('#vedWin table.vedtab', t => t.textContent);
    ok(/Европласт 1\.53\.101/.test(txt) && /Карниз потолочный/.test(txt) && /Молдинг/.test(txt) && /Плинтус МДФ 80×16/.test(txt), 'rows of plinths, cornice and molding');
    await pg.screenshot({ path: path.join(OUT, 'ved-trims-window.png') });
    await pg.click('[data-vsel="tpl:fin-rooms"]');
    await pg.waitForSelector('#vedWin table.vedtab');
    const h2 = await pg.$$eval('#vedWin table.vedtab thead th', t => t.map(x => x.textContent));
    ok(h2.includes('Плинтус'), 'the column «Плинтус»: ' + h2);
    const txt2 = await pg.$eval('#vedWin table.vedtab', t => t.textContent);
    ok(/Плинтус МДФ 80×16, \d+,\d\d м/.test(txt2), 'the plinth of a room in the table');
    await pg.screenshot({ path: path.join(OUT, 'ved-trims-rooms.png') });
    // on a sheet
    await pg.evaluate(() => {
      const K = window.__kontur;
      const sh = K.addSheet('Ведомость плинтусов', { fmt: 'A3', orient: 'land' });
      const v = K.vedAdd('fin-trims');
      K.goSheet(sh.id);
      K.vedToSheet(v.id);
      K.docView.docVer++;
      K.dirty();
    });
    await pg.waitForTimeout(2500);
    const has = await K(() => window.__kontur.shCur().items.some(i => i.t === 'spec' && i.src && i.src.vid));
    ok(has, 'the table is on the sheet');
    const png = await K(() => window.__kontur.sheetCanvas(window.__kontur.shCur(), 3).toDataURL('image/png'));
    fs.writeFileSync(path.join(OUT, 'ved-trims-sheet.png'), Buffer.from(png.split(',')[1], 'base64'));
    ok(!pg.errs.length, 'no page errors: ' + pg.errs.join(' | '));
    await A.stop();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    try {
      await A.stop();
    } catch (e) {}
  }
})();
