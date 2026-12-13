// Collector constructor, the reworked interface (W12): the mode tabs «Конструктор / Схема» of the common frame, one command bar (the main commands; the rest in «⋮»;
// «На лист» as a menu), the catalogue by categories (one open, the last used; the search by the name and by the article; the manufacturer as a filter and a mark), the
// property panel in collapsible sections, no article in the names, the controls of one height / radius / type size of the frame tokens, nothing runs off the window in
// the five themes and on the desktop, tablet and phone. Pictures tests/out/w12-ui-<theme>-<size>.png.
// @timeout 300
(async () => {
  const A = require('../browser/ui-audit.js');
  try {
    const path = require('path');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await A.start();
    const open = async (w, h, theme) => {
      const pg = await A.open(w, h, { theme, touch: w < 1100 });
      pg.errs = [];
      pg.on('pageerror', e => pg.errs.push(e.message));
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.S.ents.length = 0;
        const cfg = K.mfTemplateCfg('ufh', 'plumber');
        cfg.cab = 'none';
        const e = K.addEnt({ type: 'fix', kind: 'manifold', p: K.P(0, 0), rot: 0, host: null, z: 0, cfg, layer: 'Сантехника' });
        K.mfMigrate(e);
        K.changed();
        K.mfeOpen3D(e.id);
        K.openMEP('coll');
      });
      await pg.waitForSelector('#mf3cv', { timeout: 20000 });
      await pg.waitForTimeout(600);
      return pg;
    };
    // ---- the desktop in the first theme: the structure
    const pg = await open(1440, 900, 'dark');
    ok((await pg.locator('.mfx-tabs.wtabs.sub button').count()) === 2 && (await pg.locator('.mepb .mep-mode').count()) === 0, 'the mode tabs are the common sub-tabs');
    const cmds = await pg.locator('.mfx-bar [data-mfe]').evaluateAll(b => b.map(x => x.dataset.mfe));
    ok(cmds.join() === 'catalog,move,rot,conn,del,undo,redo', 'the main commands: ' + cmds);
    ok((await pg.locator('.mfx-bar [data-mfe="copy"], .mfx-bar [data-mfe="mirror"], .mfx-bar [data-mfe="pipe"], .mfx-bar [data-mfe="all"]').count()) === 0, 'the rest is not in the bar');
    ok((await pg.locator('#mfMore').count()) === 1 && (await pg.locator('#mfSheet').count()) === 1, '«⋮» and «На лист»');
    // the menu «⋮»
    await pg.click('#mfMore');
    const mi = await pg.locator('.mfx-menu .win-mi').allTextContents();
    ok(['Копировать', 'Зеркало', 'Разъединить', 'Труба', 'Выбрать всё'].every(t => mi.some(x => x.includes(t))), 'the menu «⋮»: ' + mi);
    ok(mi.some(x => /Привязка 5 мм/.test(x) && /✓/.test(x)) && mi.some(x => /Орто/.test(x)), 'the snap and ortho in the menu');
    await pg.keyboard.press('Escape');
    ok((await pg.locator('.mfx-menu').count()) === 0 && (await pg.locator('#mepdlg').isVisible()), 'Esc closes the menu first, not the window');
    await pg.click('#mfMore');
    await pg.click('.mfx-menu [data-mfmi="copy"]');
    ok((await pg.evaluate(() => window.__kontur.MFE.tool && window.__kontur.MFE.tool.k)) === 'copy', 'the menu item starts the command');
    await pg.keyboard.press('Escape');
    // the catalogue by categories: one is open
    const heads = await pg.locator('#mfcat [data-mfcat]').evaluateAll(h => h.map(x => [x.dataset.mfcat, x.getAttribute('aria-expanded')]));
    ok(heads.length >= 8 && !heads.some(h => h[0] === 'TECE'), 'categories: ' + heads.map(h => h[0]));
    ok(heads.filter(h => h[1] === 'true').length === 1 && heads[0][1] === 'true', 'one category is open by default: ' + JSON.stringify(heads));
    await pg.locator('#mfcat [data-mfcat="Счётчики"]').click();
    const h2 = await pg.locator('#mfcat [data-mfcat]').evaluateAll(h => h.filter(x => x.getAttribute('aria-expanded') === 'true').map(x => x.dataset.mfcat));
    ok(h2.join() === 'Счётчики', 'the opened category replaces the last one: ' + h2);
    ok((await pg.locator('#mfcat .mfx-gb:not([hidden]) [data-mfk]').count()) >= 1, 'its parts are shown');
    await pg.locator('#mfcat [data-mfcat="Счётчики"]').click();
    ok((await pg.locator('#mfcat [data-mfcat][aria-expanded="true"]').count()) === 0, 'a click on the open one closes it');
    // no article in any name; the parts of the models carry the manufacturer mark
    const labels = await pg.locator('#mfcat [data-mfk] .mfx-in').allTextContents();
    ok(labels.length > 25 && labels.every(t => !/\d{5,}/.test(t)), 'no article in the names of ' + labels.length + ' parts');
    ok((await pg.locator('#mfcat [data-mfk] .mfx-tag').count()) > 5, 'the manufacturer mark');
    // the sizes of a series are one card: at most nine cards in a category, the size is chosen in the card
    // a series is one card: no two cards of a category carry the same title (the catalogue grows: the count per category is not fixed)
    const titles = await pg.locator('#mfcat .mfx-grp').evaluateAll(g => g.map(x => [...x.querySelectorAll('.mfx-card')].map(c => (c.querySelector('.mfx-in') || c).textContent.trim())));
    ok(titles.every(list => new Set(list).size === list.length), 'a series is split into several cards: ' + JSON.stringify(titles.map(l => l.length)));
    ok(titles.flat().length > 25, 'the cards of the catalogue: ' + titles.flat().length);
    ok((await pg.locator('#mfcat select.mfx-var').count()) >= 5, 'the sizes are in the cards');
    // the search by the article and by the name opens the categories that match
    await pg.fill('#mfeq', '712544');
    const found = await pg.locator('#mfcat [data-mfk]').evaluateAll(b => b.map(x => x.textContent + '|' + x.title));
    ok(found.length >= 1 && found.every(t => /712544/.test(t.split('|')[1])) && found.every(t => !/\d{5,}/.test(t.split('|')[0].replace('TECE', ''))), 'the search by the article: ' + found);
    ok((await pg.locator('#mfcat .mfx-gb:not([hidden])').count()) >= 1, 'the found group is open');
    await pg.fill('#mfeq', 'счётчик');
    ok((await pg.locator('#mfcat [data-mfk="meter"]').count()) === 1 && (await pg.locator('#mfcat [data-mfk="meter"]').isVisible()), 'the search by the name');
    await pg.fill('#mfeq', '');
    // the size of a series is chosen in the card: the button takes it and arms the insertion
    await pg.fill('#mfeq', 'Коллектор TECE');
    const sel = pg.locator('#mfcat select.mfx-var').first();
    await sel.selectOption({ index: 3 });
    const bt = await sel.evaluate(s => {
      const b = s.parentNode.querySelector('[data-mfk]');
      return { prm: b.dataset.mfprm, title: b.title, k: b.dataset.mfk, tool: window.__kontur.MFE.tool && window.__kontur.MFE.tool.k };
    });
    ok(bt.k === 'tcomb' && /"art":"\d+"/.test(bt.prm) && / · арт\. \d+/.test(bt.title) && bt.tool === 'ins', 'the chosen size arms the insertion: ' + JSON.stringify(bt));
    await pg.keyboard.press('Escape');
    await pg.fill('#mfeq', '');
    // the manufacturer: a filter
    await pg.selectOption('#mfmfr', 'TECE');
    const only = await pg.locator('#mfcat [data-mfk]').evaluateAll(b => b.every(x => !!x.querySelector('.mfx-tag')));
    ok(only && (await pg.locator('#mfcat [data-mfk]').count()) > 5, 'the filter by the manufacturer');
    await pg.selectOption('#mfmfr', '');
    // «Вставить» shows and hides the catalogue
    await pg.click('[data-mfe="catalog"]');
    ok(!(await pg.locator('.mfx-cat').isVisible()), 'the catalogue is closed by «Вставить»');
    await pg.click('[data-mfe="catalog"]');
    ok(await pg.locator('.mfx-cat').isVisible(), 'and opened again');
    // the property panel: the node, then a part (sections), no duplicated commands
    ok((await pg.locator('#mf3side [data-mfsec]').count()) >= 3, 'sections of the node panel');
    const pid = await pg.evaluate(() => window.__kontur.S.ents.find(e => e.type === 'fix').cfg.parts[0].id);
    await pg.evaluate(id => window.__kontur.mfeSelect([id]), pid);
    ok((await pg.locator('#mf3side [data-mfsec="ports"]').count()) === 1 && (await pg.locator('#mf3side [data-mfe="move"], #mf3side [data-mfe="copy"], #mf3side [data-mfe="del"]').count()) === 0, 'the part panel: sections, the commands are not duplicated');
    ok((await pg.locator('#mf3side [data-mfsec="pos"]').evaluate(d => d.open)) === false, 'the position is collapsed');
    await pg.locator('#mf3side [data-mfsec="pos"] > summary').click();
    await pg.waitForTimeout(150);
    await pg.evaluate(id => window.__kontur.mfeSelect([id]), pid);
    ok((await pg.locator('#mf3side [data-mfsec="pos"]').evaluate(d => d.open)) === true, 'an opened section stays open after a redraw');
    await pg.evaluate(() => window.__kontur.mfeSelect([]));
    ok((await pg.locator('#mf3side .mtbl td').allTextContents()).every(t => !/арт\./i.test(t)), 'no article in the composition table');
    // the scheme is a separate tab with the buttons of the sheet
    await pg.click('[data-mfmode="scheme"]');
    ok((await pg.locator('.mfx-scheme #mfsvg').count()) === 1 && (await pg.locator('[data-mfsheet]').count()) === 2 && (await pg.locator('#mf3cv').count()) === 0, 'the scheme tab');
    await pg.click('[data-mfmode="3d"]');
    await pg.waitForSelector('#mf3cv');
    ok(pg.errs.length === 0, 'no page errors: ' + pg.errs.join(' | '));
    await pg.context().close();
    // ---- the five themes on the desktop, two on the tablet and the phone: one design, nothing runs off
    const tokens = async pg =>
      pg.evaluate(() => {
        const cs = e => getComputedStyle(e);
        const root = cs(document.documentElement);
        const hs = parseFloat(root.getPropertyValue('--h-ctl-s')) || 0;
        const b = [...document.querySelectorAll('.mfx-bar .btn, #mfSheet, #mfMore')].filter(e => e.offsetParent);
        const dlg = document.querySelector('#mepdlg .win-dlg') || document.querySelector('#mepdlg');
        const body = document.querySelector('#mepbody');
        const r = dlg.getBoundingClientRect();
        const outside = [...document.querySelectorAll('.mfx button, .mfx select, .mfx input')]
          .filter(e => e.offsetParent && !e.closest('.mfx-cat, .mfx-side'))
          .filter(e => {
            const q = e.getBoundingClientRect();
            return q.right > r.right + 1 || q.left < r.left - 1;
          }).length;
        return {
          hs,
          heights: [...new Set(b.map(e => Math.round(e.getBoundingClientRect().height)))],
          fs: [...new Set(b.map(e => cs(e).fontSize))],
          rad: [...new Set(b.map(e => cs(e).borderTopLeftRadius))],
          scrollW: Math.max(dlg.scrollWidth - dlg.clientWidth, body.scrollWidth - body.clientWidth),
          docX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          outside,
          fontOk: [...document.querySelectorAll('.mfx button, .mfx select, .mfx input')].filter(e => e.offsetParent).every(e => cs(e).fontFamily === cs(document.body).fontFamily || /sans|system|Inter|Plex/i.test(cs(e).fontFamily))
        };
      });
    for (const [w, h, th] of [
      [1440, 900, 'mac'],
      [1440, 900, 'kalka'],
      [1440, 900, 'dark'],
      [1440, 900, 'graphite'],
      [1440, 900, 'light'],
      [1024, 768, 'dark'],
      [1024, 768, 'mac'],
      [390, 844, 'dark'],
      [390, 844, 'mac']
    ]) {
      const p = await open(w, h, th);
      await p.waitForTimeout(300);
      await p.screenshot({ path: path.join(A.OUT, `w12-ui-${th}-${w}x${h}.png`) });
      const t = await tokens(p);
      const tag = `${th} ${w}x${h}: ` + JSON.stringify(t);
      ok(t.heights.length === 1 && t.heights[0] >= t.hs - 4, 'the buttons of the bar are of one height (--h-ctl-s ' + t.hs + '): ' + tag);
      ok(t.fs.length === 1 && t.rad.length === 1, 'one type size and one radius: ' + tag);
      ok(t.scrollW <= 1 && t.docX <= 1 && t.outside === 0, 'nothing runs off the window: ' + tag);
      ok(p.errs.length === 0, 'no page errors ' + tag + p.errs.join('|'));
      await p.context().close();
    }
    await A.stop();
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
    try {
      await A.stop();
    } catch (e) {}
  }
})();
