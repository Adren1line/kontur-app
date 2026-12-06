// The stage menu of the header (the «Стадия» chip), in a real browser (playwright): a new stage is made with the name typed in the field
// (the button and Enter), the pencil of a row turns its name into a field — Enter renames, Esc leaves the name; the name shows on the chip,
// one undo step returns the old name; an empty name changes nothing. The picture tests/out/stage-menu-rename.png. @timeout 200
(async () => {
  try {
    const fs = require('fs'),
      path = require('path');
    const { chromium } = require('/opt/node-tools/node_modules/playwright');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const ROOT = path.join(__dirname, '..', '..');
    const OUT = path.join(ROOT, 'tests', 'out');
    fs.mkdirSync(OUT, { recursive: true });
    const b = await chromium.launch();
    const pg = await b.newPage({ viewport: { width: 1280, height: 800 } });
    const errs = [];
    pg.on('pageerror', e => errs.push(String(e)));
    await pg.goto('file://' + path.join(ROOT, 'dist', 'kontur.html'));
    await pg.waitForSelector('#stageBtn');
    await pg.waitForTimeout(1500);
    const names = () => pg.evaluate(() => [...document.querySelectorAll('#stageMenu [data-o]')].map(x => x.textContent));
    const open = async () => {
      if (!(await pg.evaluate(() => { const m = document.querySelector('#stageMenu'); return !!m && !m.hidden; }))) await pg.click('#stageBtn');
      await pg.waitForSelector('#stageMenu #stgNewName', { state: 'visible' });
    };
    // a new stage with a name: the button
    await open();
    await pg.fill('#stgNewName', 'Электрика 1 этап');
    await pg.click('#stageMenu [data-o=new]');
    await pg.waitForTimeout(300);
    ok((await pg.textContent('#stageBtn')).includes('Электрика 1 этап'), 'the chip shows the name of the new stage');
    // … and Enter
    await open();
    await pg.fill('#stgNewName', 'Черновая сантехника');
    await pg.press('#stgNewName', 'Enter');
    await pg.waitForTimeout(300);
    ok((await pg.textContent('#stageBtn')).includes('Черновая сантехника'), 'Enter makes the stage');
    // without a name — the default one
    await open();
    await pg.click('#stageMenu [data-o=new]');
    await pg.waitForTimeout(300);
    ok(/Стадия 3/.test(await pg.textContent('#stageBtn')), 'no name: «Стадия N»');
    // rename: the pencil, Enter
    await open();
    let n = await names();
    ok(n.some(x => x.startsWith('Электрика 1 этап')) && n.some(x => x.startsWith('Стадия 3')), 'the menu lists the stages: ' + n.join('|'));
    ok((await pg.$$('#stageMenu [data-ren]')).length === 3, 'a pencil in every stage row');
    await pg.screenshot({ path: path.join(OUT, 'stage-menu-rename.png') });
    await pg.click('#stageMenu .stgmrow:has-text("Стадия 3") [data-ren]');
    await pg.waitForSelector('#stageMenu .stgmrow input[aria-label="Название стадии"]');
    ok(await pg.evaluate(() => !document.querySelector('#stageMenu').hidden), 'the menu stays open while the name is typed');
    await pg.fill('#stageMenu .stgmrow input[aria-label="Название стадии"]', 'Чистовая отделка');
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(300);
    ok((await pg.textContent('#stageBtn')).includes('Чистовая отделка'), 'the open stage is renamed, the chip shows it');
    // Esc leaves the name
    await open();
    await pg.click('#stageMenu .stgmrow:has-text("Электрика 1 этап") [data-ren]');
    await pg.fill('#stageMenu .stgmrow input[aria-label="Название стадии"]', 'не то');
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(300);
    await open();
    n = await names();
    ok(n.some(x => x.startsWith('Электрика 1 этап')) && !n.some(x => x.startsWith('не то')), 'Esc keeps the name: ' + n.join('|'));
    // an empty name changes nothing
    await pg.click('#stageMenu .stgmrow:has-text("Черновая сантехника") [data-ren]');
    await pg.fill('#stageMenu .stgmrow input[aria-label="Название стадии"]', '   ');
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(300);
    await open();
    n = await names();
    ok(n.some(x => x.startsWith('Черновая сантехника')), 'an empty name is not taken: ' + n.join('|'));
    ok(n.some(x => x.startsWith('Чистовая отделка')), 'the renamed stage is in the list');
    await pg.click('#stageBtn');
    // undo returns the old name
    await pg.keyboard.press('Control+z');
    await pg.waitForTimeout(300);
    await open();
    n = await names();
    ok(n.some(x => x.startsWith('Стадия 3')) && !n.some(x => x.startsWith('Чистовая отделка')), 'undo returns the old name: ' + n.join('|'));
    ok(!errs.length, 'page errors: ' + errs.join('; '));
    await b.close();
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(1);
  }
})();
