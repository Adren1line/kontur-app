// Output graphic of the collector node in a real browser (W12): «На лист» puts a sheet «Коллекторный узел — изометрия» (assembly) or «… с выносом» into the project
// as one undo step, the scheme stays a separate source of a sheet; the sheet is drawn (white background, the coloured parts with dark contours, the callouts, the table of
// positions without articles) on the screen canvas and in the print canvas; the variant with the parts taken out is wider than the assembly by the taken-out group.
// Pictures tests/out/w12-sheet-asm.png, w12-sheet-exp.png.
// @timeout 240
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const fs = require('fs'),
      path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1440, 900, { theme: 'mac' });
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    const mk = (type, mode, preset) =>
      pg.evaluate(
        ([type, mode, preset]) => {
          const K = window.__kontur;
          K.S.ents.length = 0;
          const cfg = K.mfTemplateCfg(type, mode, preset);
          cfg.cab = 'none';
          const e = K.addEnt({ type: 'fix', kind: 'manifold', p: K.P(0, 0), rot: 0, host: null, z: 0, cfg, layer: 'Сантехника' });
          K.mfMigrate(e);
          K.changed();
          window.__e = e.id;
          return e.id;
        },
        [type, mode, preset]
      );
    const id = await mk('water', 'plumber', 'leak');
    const n0 = await pg.evaluate(() => window.__kontur.proj().sheets.length);
    // the button of the panel of the node and the menu of the constructor give the same sheet
    await pg.evaluate(id => {
      const K = window.__kontur;
      K.mfeOpen3D(id);
      K.openMEP('coll');
    }, id);
    await pg.waitForSelector('#mf3cv', { timeout: 20000 });
    await pg.click('#mfSheet');
    ok((await pg.locator('.mfx-menu [data-mfmi^="sheet:"]').count()) === 2, 'the menu «На лист» has two variants');
    await pg.click('.mfx-menu [data-mfmi="sheet:asm"]');
    await pg.waitForTimeout(300);
    const st = await pg.evaluate(() => {
      const P = window.__kontur.proj();
      const sh = P.sheets[P.sheets.length - 1];
      return { n: P.sheets.length, name: sh.name, items: sh.items.map(i => ({ t: i.t, k: i.src && i.src.k, mode: i.src && i.src.mode, w: i.w, h: i.h })), cur: P.cur === sh.id };
    });
    ok(st.n === n0 + 1 && st.name === 'Коллекторный узел — изометрия' && st.cur, 'a sheet is added and opened: ' + JSON.stringify(st));
    ok(st.items.length === 1 && st.items[0].t === 'img' && st.items[0].k === 'mfiso' && st.items[0].mode === 'asm', 'one drawing of the node: ' + JSON.stringify(st.items));
    // the scheme is a separate source
    // one undo step
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(200);
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(300);
    ok((await pg.evaluate(() => window.__kontur.proj().sheets.length)) === n0, 'one undo step removes the sheet');
    await pg.evaluate(id => window.__kontur.mfIsoToSheet(id, 'asm'), id);
    await pg.evaluate(id => window.__kontur.mfIsoToSheet(id, 'exp'), id);
    ok((await pg.evaluate(() => window.__kontur.proj().sheets.length)) === n0 + 2, 'both sheets');
    // the drawings
    const d = await pg.evaluate(id => {
      const K = window.__kontur;
      const e = K.byId(id);
      const a = K.mfIsoDrawing(e, 'asm'),
        x = K.mfIsoDrawing(e, 'exp');
      return {
        a: { w: a.w, h: a.h, moved: a.moved, rows: a.rows.length, len: a.svg.length, png: /href="data:image\/png/.test(a.svg), art: /арт\./.test(a.svg) },
        x: { moved: x.moved, rows: x.rows.length, dashed: (x.svg.match(/stroke-dasharray/g) || []).length, len: x.svg.length },
        txt: [...a.svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]).join('|')
      };
    }, id);
    ok(d.a.png && d.a.rows > 5 && d.a.moved === 0 && !d.a.art, 'assembly: picture, table, no article: ' + JSON.stringify(d.a));
    ok(d.x.moved > 0 && d.x.dashed >= d.x.moved && d.x.rows === d.a.rows, 'exploded: thin lines to the places: ' + JSON.stringify(d.x));
    ok(/Позиции/.test(d.txt) && /Электрокран/.test(d.txt) && /Счётчик/.test(d.txt), 'the table is in the drawing');
    // the sheet on the screen and in the print canvas: not empty, the picture has colour
    const shot = async (name, sheetIdx) => {
      await pg.evaluate(i => {
        const K = window.__kontur;
        K.setWS('proj');
        K.goSheet(K.proj().sheets[i].id);
      }, sheetIdx);
      await pg.waitForTimeout(2500);
      await pg.screenshot({ path: path.join(A.OUT, 'w12-' + name + '.png') });
      const px = await pg.evaluate(async i => {
        const K = window.__kontur;
        await new Promise(r => setTimeout(r, 1200));
        const cv = K.sheetCanvas(K.proj().sheets[i], 3);
        const c = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        let col = 0,
          dark = 0;
        for (let p = 0; p < c.length; p += 16) {
          const r = c[p],
            g = c[p + 1],
            b = c[p + 2];
          if (Math.max(r, g, b) - Math.min(r, g, b) > 60) col++;
          if (r < 60 && g < 60 && b < 60) dark++;
        }
        return { col, dark, w: cv.width };
      }, sheetIdx);
      return px;
    };
    const pa = await shot('sheet-asm', n0);
    const pe = await shot('sheet-exp', n0 + 1);
    ok(pa.col > 300 && pa.dark > 300, 'assembly sheet: the coloured parts and the contours: ' + JSON.stringify(pa));
    ok(pe.col > 300 && pe.dark > 300, 'exploded sheet: the coloured parts and the contours: ' + JSON.stringify(pe));
    // the list of the sources of a drawing: the scheme stays, both pictures are added
    const src = await pg.evaluate(id => {
      document.querySelector('#shDr') || 0;
      return [...document.querySelectorAll('#shDr option')].map(o => o.value);
    }, id);
    ok(src.includes('mf:' + id) && src.includes('mfiso:asm:' + id) && src.includes('mfiso:exp:' + id), 'sources of a drawing: ' + src);
    ok(errs.length === 0, 'no page errors: ' + errs.join(' | '));
    await A.stop();
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
    try {
      await A.stop();
    } catch (e) {}
  }
})();
