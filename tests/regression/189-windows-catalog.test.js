// Windows of the group «Каталог и виды» on the common frame (uikit/window.js, openWindow): Каталог, Импорт модели, Проектные виды,
// Свои модели изделий, Каталог моделей сантехники, the frame of Контур Конвертор. Each opens by its own command, keeps its field and button ids,
// has at most three buttons in the header (the rest in «⋮»), no old dark gradient on the cards, no clipped fields in «Проектные виды»,
// and on a phone (390 × 844) fills the screen without sideways scroll.
// The check runs in a real browser (playwright) on dist/kontur.html: the frame is DOM and CSS, the mocked DOM of this runner cannot show it.
(async () => {
  const fs = require('fs'),
    path = require('path');
  const { chromium } = require('/opt/node-tools/node_modules/playwright');
  const ok = (c, m) => {
    if (!c) throw new Error(m);
  };
  const html = path.join(__dirname, '..', '..', 'dist', 'kontur.html');
  const THREE_DIR = process.env.THREE_DIR || '/tmp/three';
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/^https?:\/\//, r => {
      const m = r
        .request()
        .url()
        .match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
        return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto('file://' + html);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    await pg.evaluate(() => {
      window.__kontur.sample('modern');
      window.__kontur.changed();
    });
    await pg.waitForTimeout(800);
    await pg.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
    const visible = sel =>
      pg.evaluate(s => !!document.querySelector(s) && !document.querySelector(s).closest('[hidden]'), sel);
    const esc = async () => {
      await pg.keyboard.press('Escape');
      await pg.waitForTimeout(80);
    };
    const hideAll = () => pg.evaluate(() => document.querySelectorAll('.modal').forEach(m => (m.hidden = true)));
    const menuItem = name =>
      pg.evaluate(n => {
        for (const M of window.__kontur.meta().MENUS) for (const it of M.it || []) if (it && it.n === n) return it.a();
        throw new Error('no menu item ' + n);
      }, name);
    const needIds = async (dlg, ids, what) => {
      for (const i of ids) ok(await visible('#' + dlg + ' ' + i), `${what}: ${i} missing`);
    };
    // the common checks of one window: frame, header (≤ 3 buttons + «⋮» when more), the × button, the size class
    const frame = async (id, what, size) => {
      const r = await pg.evaluate(i => {
        const el = document.getElementById(i);
        const q = s => el.querySelectorAll(s);
        return {
          cls: el.className,
          dlg: q('.win-dlg').length,
          head: q('.win-acts > .btn:not(.win-more)').length,
          more: q('.win-more').length,
          menu: q('.win-menu .btn').length,
          x: q('.x[data-win=close]').length,
          h3: (q('.win-head h3')[0] || {}).textContent
        };
      }, id);
      ok(r.cls.includes('modal') && r.cls.includes('win') && r.dlg === 1, `${what}: frame ${r.cls}`);
      ok(r.head <= 3 && (r.menu === 0 || r.more === 1), `${what}: header ${JSON.stringify(r)}`);
      ok(r.x === 1 && r.h3, `${what}: close button and title ${JSON.stringify(r)}`);
      if (size) ok(await visible(`#${id} .win-dlg.win-${size}`), `${what}: size class ${size}`);
      return r;
    };

    // ---- 01 catalogue ----
    await menuItem('Каталог моделей…');
    await frame('catalog', 'catalogue', 'xl');
    await needIds(
      'catalog',
      ['#catq', '#catlist', '#catgrid', '#catdet', '#catImport', '#catConv', '#catLib', '#catClose'],
      'catalogue'
    );
    const nCards = await pg.evaluate(() => document.querySelectorAll('#catgrid .card').length);
    ok(nCards > 0, 'catalogue has cards');
    const bg = await pg.evaluate(() => getComputedStyle(document.querySelector('#catgrid .card .th')).backgroundImage);
    ok(bg === 'none', 'card thumbnail has no gradient: ' + bg);
    await pg.fill('#catq', 'нет-такого-изделия-xyz');
    ok((await pg.evaluate(() => document.querySelectorAll('#catgrid .card').length)) === 0, 'search filters the cards');
    await pg.fill('#catq', '');
    await pg.click('#catgrid .card');
    ok(await visible('#catdet #cdIns'), 'a chosen card shows the details with «Вставить»');
    // the library menu is bound to the header button
    await pg.click('#catLib');
    ok(await visible('#libMenu'), '«Библиотека ▾» opens the menu');
    await pg.evaluate(() => document.getElementById('libMenu').remove());
    await esc();
    ok(!(await visible('#catalog')), 'catalogue: Esc closes');
    ok(
      (await pg.evaluate(() => document.activeElement && document.activeElement.id)) === 'cin',
      'catalogue: focus returns to the command line'
    );
    await pg.evaluate(() => window.__kontur.openCatalog());
    await pg.click('#catClose');
    ok(!(await visible('#catalog')), 'catalogue: × closes');

    // ---- 02 import ----
    await pg.evaluate(() => {
      const f = new File(['v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'], 'test.obj');
      const dt = new DataTransfer();
      dt.items.add(f);
      const i = document.querySelector('#fileIn');
      i.files = dt.files;
      i.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await frame('impdlg', 'import', 's');
    await needIds(
      'impdlg',
      ['#impName', '#impCat', '#impUnit', '#impUp', '#impGo', '#impCancel', '#impClose', 'input[name=imode]'],
      'import'
    );
    ok(
      (await pg.evaluate(() => document.querySelector('#impTitle').textContent)).includes('test.obj'),
      'import title carries the file name'
    );
    ok(
      (await pg.evaluate(() => document.querySelectorAll('#impdlg .win-foot .btn').length)) === 2,
      'import: two footer buttons'
    );
    await pg.click('#impCancel');
    ok(!(await visible('#impdlg')), 'import: Отмена closes');

    // ---- 10 project views ----
    await menuItem('Проектные виды…');
    await frame('viewdlg', 'views', 'xl');
    await needIds(
      'viewdlg',
      ['#vwList', '#vwForm', '#vwPrev', '#vwCv', '#vwName', '#vwScale', '#vwSheet', '#vwToSheet', '#vwClose'],
      'views'
    );
    const clip = await pg.evaluate(() => {
      const right = document.querySelector('#viewdlg .win-right').getBoundingClientRect();
      const r = [...document.querySelectorAll('#vwForm select, #vwForm input:not([type=checkbox])')].map(e =>
        e.getBoundingClientRect()
      );
      return { right: right.right, over: r.filter(x => x.right > right.right + 1).length, n: r.length };
    });
    ok(clip.n > 0 && clip.over === 0, 'views: no field is clipped by the right column ' + JSON.stringify(clip));
    const cv = await pg.evaluate(() => {
      const r = document.querySelector('#vwPrev').getBoundingClientRect();
      return { w: r.width, h: r.height };
    });
    ok(cv.w > 300 && cv.h > 300, 'views: the preview has a real size ' + JSON.stringify(cv));
    await pg.click('#vwClose');
    ok(!(await visible('#viewdlg')), 'views: × closes');

    // ---- 24 own product models ----
    await menuItem('Свои модели изделий…');
    await frame('skdlg', 'skins', 'l');
    await needIds('skdlg', ['#sklist', '#skbody', '#skq', '[data-sks]', '[data-skf=asset]'], 'skins');
    await pg.fill('#skq', 'розетка');
    ok(
      (await pg.evaluate(() => document.querySelectorAll('#skdlg [data-sks]').length)) > 0,
      'skins: search keeps matches'
    );
    ok(
      await pg.evaluate(
        () => !document.querySelector('#skdlg style') && !document.head.textContent.includes('#skdlg .skw')
      ),
      'skins: no own CSS string'
    );
    await esc();
    ok(!(await visible('#skdlg')), 'skins: Esc closes');

    // ---- 33 sanitary models ----
    await menuItem('Каталог моделей сантехники…');
    await frame('sandlg', 'sanitary', 'l');
    await needIds('sandlg', ['[data-sl]', '[data-sf]', '[data-sla=dup]', '[data-sla=def]', '.sl-svg'], 'sanitary');
    const hex = await pg.evaluate(
      () => (document.querySelector('#sandlg .sl-svg').outerHTML.match(/#[0-9a-fA-F]{3,6}\b/g) || []).length
    );
    // the only colour from data is the water axis (the system colour of cold water); the frame of the drawing is theme variables
    ok(hex <= 2, 'sanitary: the side drawing has no own colour literals ' + hex);
    await pg.click('#sandlg [data-sl]:nth-of-type(2)');
    ok(await visible('#sandlg'), 'sanitary: choosing a model rebuilds the same window');
    ok((await pg.evaluate(() => document.querySelectorAll('[id=sandlg]').length)) === 1, 'sanitary: id is unique');
    await esc();
    ok(!(await visible('#sandlg')), 'sanitary: Esc closes');

    // ---- 34 converter frame ----
    await pg.evaluate(() => window.__kontur.openCatalog());
    await pg.click('#catConv');
    await pg.waitForSelector('#kcvHost #kcvFrame');
    ok(!(await visible('#catalog')), 'converter: the catalogue is hidden');
    const kc = await frame('kcvHost', 'converter', null);
    ok(kc.head === 1, 'converter: one header button «Каталог Контура»');
    await needIds('kcvHost', ['#kcvFrame', '#kcvCat', '#kcvClose'], 'converter');
    const kr = await pg.evaluate(() => {
      const r = document.querySelector('#kcvHost .win-dlg').getBoundingClientRect();
      return { w: r.width, h: r.height };
    });
    ok(kr.w >= 1439 && kr.h >= 899, 'converter: full screen ' + JSON.stringify(kr));
    await pg.click('#kcvCat');
    ok(
      !(await visible('#kcvHost')) && (await visible('#catalog')),
      'converter: «Каталог Контура» returns to the catalogue'
    );
    await hideAll();
    await pg.evaluate(() => window.__kontur.openCatalog());
    await pg.click('#catConv');
    await pg.click('#kcvClose');
    ok(!(await visible('#kcvHost')), 'converter: × closes');
    await hideAll();

    // ---- phone: each window fills the screen, no sideways scroll ----
    await pg.setViewportSize({ width: 390, height: 844 });
    await pg.waitForTimeout(400);
    const openers = [
      ['catalog', () => window.__kontur.openCatalog()],
      ['viewdlg', () => window.__kontur.openViews()],
      ['skdlg', () => window.__kontur.skins.openSkins()],
      ['sandlg', () => window.__kontur.openSanLib()],
      [
        'impdlg',
        () => {
          const f = new File(['v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'], 'test.obj');
          const dt = new DataTransfer();
          dt.items.add(f);
          const i = document.querySelector('#fileIn');
          i.files = dt.files;
          i.dispatchEvent(new Event('change', { bubbles: true }));
        }
      ]
    ];
    for (const [id, fn] of openers) {
      await hideAll();
      await pg.evaluate(fn);
      await pg.waitForTimeout(300);
      const ph = await pg.evaluate(i => {
        const r = document.querySelector('#' + i + ' .win-dlg').getBoundingClientRect();
        const x = document.querySelector('#' + i + ' .x').getBoundingClientRect();
        return {
          w: r.width,
          h: r.height,
          xw: x.width,
          xh: x.height,
          sw: document.documentElement.scrollWidth,
          dw: document.querySelector('#' + i + ' .win-dlg').scrollWidth
        };
      }, id);
      ok(ph.w >= 389 && ph.h >= 843, `phone ${id}: full screen ` + JSON.stringify(ph));
      ok(
        ph.xw >= 40 && ph.xh >= 40 && ph.sw <= 391 && ph.dw <= 391,
        `phone ${id}: close button and no sideways scroll ` + JSON.stringify(ph)
      );
    }
    await hideAll();
    await pg.evaluate(() => window.__kontur.openCatalog());
    await pg.click('#catConv');
    await pg.waitForSelector('#kcvHost #kcvFrame');
    const kp = await pg.evaluate(() => {
      const r = document.querySelector('#kcvHost .win-dlg').getBoundingClientRect();
      return { w: r.width, h: r.height, sw: document.documentElement.scrollWidth };
    });
    ok(kp.w >= 389 && kp.h >= 843 && kp.sw <= 391, 'phone converter: full screen ' + JSON.stringify(kp));
    ok(!errs.length, 'page errors: ' + errs.slice(0, 3).join(' | '));
    console.log('ALL OK');
  } finally {
    await b.close();
  }
})().catch(e => {
  console.log('FAIL ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' ') : e));
  process.exit(1);
});
