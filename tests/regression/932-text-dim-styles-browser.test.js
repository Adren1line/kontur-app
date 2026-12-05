// Styles of text and dimensions in a real browser (task uf1): Montserrat is built into the page (all weights, no network), the window «Стили текста и размеров» from the
// menu «Настройки» (three tabs, live sample), the choice of a font / weight / ending changes the sample and the document, the plan with texts in Light / Regular / italic and
// dimensions with every ending, an old project keeps its look, the panel of a dimension, the print markup of the album carries the font. Pictures tests/out/uf1-*.png.
// @timeout 300
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const pg = await A.open(1500, 950, { theme: 'mac', scene: 'flat' });
    pg.on('dialog', d => d.accept());
    const OUT = A.OUT;
    const shot = (n, o) => pg.screenshot({ path: path.join(OUT, n), ...(o || {}) });

    // 1. the font is in the page: the rules, loaded all weights, nothing from the network
    const f0 = await pg.evaluate(async () => {
      const K = window.__kontur;
      const css = K.fonts.fontFaceCss();
      await document.fonts.load('300 16px "Montserrat"');
      await document.fonts.load('italic 400 16px "Montserrat"');
      const faces = [...document.fonts].filter(f => f.family.replace(/"/g, '') === 'Montserrat');
      return {
        css: css.length,
        data: /url\(data:font\/woff;base64,/.test(css),
        faces: faces.map(f => f.style + ' ' + f.weight + ' ' + f.status),
        light: document.fonts.check('300 16px "Montserrat"'),
        bold: document.fonts.check('700 16px "Montserrat"')
      };
    });
    ok(f0.css > 150000 && f0.data, 'font rules in the page ' + f0.css);
    ok(f0.faces.length === 2 && f0.faces.every(s => /loaded$/.test(s)) && f0.faces.some(s => /^italic/.test(s)), 'both faces loaded ' + f0.faces);
    ok(f0.light && f0.bold, 'weights are available');

    // 2. the same drawing in an old project and in a new one
    const draw = fv =>
      pg.evaluate(fv => {
        const K = window.__kontur,
          S = K.S;
        S.ents.length = 0;
        S.x.fv = fv;
        delete S.x.textStyle;
        delete S.x.dimStyle;
        const L = K.ensureLayer('Текст'),
          Ld = K.ensureLayer('Размеры');
        const T = (y, s, o) => K.addEnt({ type: 'text', p: K.P(0, y), s, anno: true, ph: 5, align: 'left', layer: L, ...o });
        if (fv === 2) {
          T(0, 'Montserrat Light 300 — Съешь ещё этих мягких булок', { font: 'Montserrat', wt: 300 });
          T(500, 'Montserrat Regular 400 — Съешь ещё этих мягких булок', { font: 'Montserrat', wt: 400 });
          T(1000, 'Montserrat Italic 400 — Съешь ещё этих мягких булок', { font: 'Montserrat', wt: 400, ital: true });
          T(1500, 'Montserrat Bold 700 — Съешь ещё этих мягких булок', { font: 'Montserrat', wt: 700 });
          T(2000, 'Arial Narrow (если есть в системе) 12,5 м²', { font: 'Arial Narrow' });
        } else {
          T(0, 'Текст без шрифта (старый проект) — Съешь ещё этих мягких булок', {});
          T(500, 'Старый проект: IBM Plex Sans, 12,5 м²', { font: 'IBM Plex Sans' });
        }
        const ends = ['tick', 'arrow', 'arrowo', 'dot', 'none'];
        ends.forEach((k, i) => {
          K.addEnt({ type: 'dim', kind: 'al', a: K.P(i * 3200, 3000), b: K.P(i * 3200 + 3000, 3000), loc: K.P(i * 3200, 3500), ds: fv === 2 ? { end: k } : undefined, layer: Ld });
        });
        K.addEnt({ type: 'dim', kind: 'al', a: K.P(0, 4500), b: K.P(3000, 4500), loc: K.P(0, 4500), ds: fv === 2 ? { end: 'arrow', pos: 'break' } : undefined, layer: Ld });
        K.S.sel.clear();
        K.changed();
        K.view.x = 7000;
        K.view.y = 2400;
        K.view.k = 0.085;
        K.render();
        return S.ents.length;
      }, fv);
    await draw(1);
    await pg.waitForTimeout(400);
    await shot('uf1-plan-old.png');
    const oldFont = await pg.evaluate(() => {
      const K = window.__kontur;
      return [K.tFont({ s: 'x', h: 200 }, 10), K.S.x.fv, K.dimStyle().font, K.dimStyle().end];
    });
    ok(oldFont[0] === '400 10px "IBM Plex Sans", system-ui, sans-serif' && oldFont[1] === 1 && oldFont[2] === 'IBM Plex Sans' && oldFont[3] === 'tick', 'old project look ' + oldFont);
    await draw(2);
    await pg.waitForTimeout(600);
    await shot('uf1-plan-new.png');

    // 3. the window from the menu «Настройки»
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.S.x.fv = 2;
      K.S.sel.clear();
    });
    await pg.click('#mbar [data-mi]:has-text("Настройки")');
    await pg.click('text=Стили текста и размеров…');
    await pg.waitForSelector('#textStDlg:not([hidden]) #tsSample');
    ok(await pg.isVisible('#textStDlg [data-ts="text:font"]'), 'tab Текст');
    let s0 = await pg.evaluate(() => document.querySelector('#tsSample .ts-text').style.cssText);
    ok(/Montserrat/.test(s0) && /400/.test(s0), 'sample: Montserrat Regular ' + s0);
    await shot('uf1-dialog-text.png');
    await pg.selectOption('#textStDlg [data-ts="text:wt"]', '300');
    s0 = await pg.evaluate(() => document.querySelector('#tsSample .ts-text').style.cssText);
    ok(/300/.test(s0), 'Light changes the sample ' + s0);
    ok((await pg.evaluate(() => window.__kontur.S.x.textStyle.wt)) === 300, 'Light is written to the document');
    await pg.selectOption('#textStDlg [data-ts="text:font"]', 'Georgia');
    ok(/Georgia/.test(await pg.evaluate(() => document.querySelector('#tsSample .ts-text').style.cssText)), 'font changes the sample');
    await pg.check('#textStDlg [data-ts="text:ital"]');
    ok(/italic/.test(await pg.evaluate(() => document.querySelector('#tsSample .ts-text').style.cssText)), 'italic changes the sample');
    await pg.selectOption('#textStDlg [data-ts="text:font"]', 'Montserrat');
    await pg.uncheck('#textStDlg [data-ts="text:ital"]');

    await pg.click('#textStDlg [data-wtab="dim"]');
    await pg.waitForSelector('#textStDlg [data-ts="dim:end"]');
    const kinds = {};
    for (const k of ['tick', 'arrow', 'arrowo', 'dot', 'none']) {
      await pg.selectOption('#textStDlg [data-ts="dim:end"]', k);
      kinds[k] = await pg.evaluate(() => {
        const s = document.querySelector('#tsSample svg');
        return { poly: s.querySelectorAll('polygon').length, circ: s.querySelectorAll('circle').length, lines: s.querySelectorAll('line').length };
      });
      if (k === 'arrow') await shot('uf1-dialog-dim-arrow.png');
      if (k === 'dot') await shot('uf1-dialog-dim-dot.png');
    }
    ok(kinds.arrow.poly === 2 && kinds.dot.circ === 2 && kinds.tick.poly === 0 && kinds.none.lines === kinds.tick.lines - 2 && kinds.arrowo.lines === kinds.tick.lines + 2, 'sample draws each ending ' + JSON.stringify(kinds));
    await pg.selectOption('#textStDlg [data-ts="dim:end"]', 'arrow');
    await pg.selectOption('#textStDlg [data-ts="dim:pos"]', 'break');
    await pg.selectOption('#textStDlg [data-ts="dim:wt"]', '300');
    const st = await pg.evaluate(() => window.__kontur.S.x.dimStyle);
    ok(st.end === 'arrow' && st.pos === 'break' && +st.wt === 300 && !('arrow' in st), 'dimension style in the document ' + JSON.stringify(st));
    await shot('uf1-dialog-dim-break.png');
    await pg.click('#textStDlg [data-wtab="fonts"]');
    await pg.waitForSelector('#textStDlg .ts-fonts');
    const rows = await pg.evaluate(() => [...document.querySelectorAll('#textStDlg .ts-fonts tr')].map(r => r.textContent));
    ok(rows.some(r => /Montserrat.*встроен/.test(r)) && rows.some(r => /Arial Narrow/.test(r)) && rows.some(r => /Times New Roman/.test(r)), 'list of fonts');
    ok(rows.some(r => /Verdana.*(найден в системе|не найден)/.test(r)), 'state of a system font is shown');
    await shot('uf1-dialog-fonts.png');
    await pg.click('#textStDlg #tsOk');
    await pg.waitForTimeout(300);
    await shot('uf1-plan-after-style.png');

    // 4. a new text takes the default style; the panel of a dimension
    const nt = await pg.evaluate(() => {
      const K = window.__kontur;
      K.S.x.textStyle = { font: 'Montserrat', wt: 300 };
      const st = K.textStyle();
      const d = K.S.ents.find(e => e.type === 'dim');
      K.S.sel.clear();
      K.S.sel.add(d.id);
      K.changed();
      K.updateProps();
      return [st.font, st.wt, d.id];
    });
    ok(nt[0] === 'Montserrat' && nt[1] === 300, 'default style of a text ' + nt);
    if (await pg.evaluate(() => document.querySelector('#app').classList.contains('sidehide'))) await pg.click('#sideTog');
    await pg.waitForSelector('#props select[data-f="dend"]', { timeout: 5000 });
    const sels = await pg.evaluate(() => [...document.querySelectorAll('#props select[data-f]')].map(s => s.dataset.f));
    ok(sels.includes('dend') && sels.includes('dfont') && sels.includes('dpos'), 'panel of a dimension ' + sels);
    await pg.selectOption('#props select[data-f="dend"]', 'dot');
    const ds = await pg.evaluate(id => window.__kontur.S.ents.find(e => e.id === id).ds, nt[2]);
    ok(ds && ds.end === 'dot', 'own ending of a dimension ' + JSON.stringify(ds));
    await pg.waitForTimeout(300);
    await shot('uf1-panel-dim.png');

    // 5. the print markup of the album carries the font (and the font loads in it)
    const al = await pg.evaluate(async () => {
      const K = window.__kontur;
      const a = K.albumData();
      const html = K.albDocHTML(a, [{ W: 210, H: 297, html: '<div style="font-family:Montserrat;font-weight:300;font-size:20px">Альбом Montserrat Light</div>' }], 'T');
      const f = document.createElement('iframe');
      document.body.appendChild(f);
      f.contentDocument.open();
      f.contentDocument.write(html);
      f.contentDocument.close();
      await f.contentDocument.fonts.load('300 20px "Montserrat"');
      const r = [...f.contentDocument.fonts].filter(x => x.family.replace(/"/g, '') === 'Montserrat').map(x => x.status);
      f.remove();
      return { has: /@font-face/.test(html), status: r };
    });
    ok(al.has && al.status.includes('loaded'), 'album print markup has the font ' + JSON.stringify(al));

    ok(pg.errs.length === 0, 'page errors: ' + pg.errs.join(' | '));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  } finally {
    await A.stop();
  }
})();
