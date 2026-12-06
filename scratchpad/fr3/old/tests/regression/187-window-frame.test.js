// Common frame of inner windows (uikit/window.js, openWindow): structure, closing, sizes, layers, phone;
// the five windows moved onto it (Этажи, Экспорт в DWG/DXF, Защита паролем, Стиль размеров, Настройки интерфейса) keep their field ids;
// regression: «Этажи» and «Раскладка» used the same id lvdlg — after the layout window «Этажи» showed the layout frame.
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
      const m = r.request().url().match(/three@0\.128\.0\/(.*)$/);
      if (m && fs.existsSync(path.join(THREE_DIR, m[1])))
        return r.fulfill({ body: fs.readFileSync(path.join(THREE_DIR, m[1])), contentType: 'application/javascript' });
      return r.abort();
    });
    await pg.goto('file://' + html);
    await pg.waitForFunction(() => window.__kontur && window.__kontur.sample, null, { timeout: 60000 });
    await pg.evaluate(() => {
      window.__kontur.sample('villa');
      window.__kontur.changed();
    });
    await pg.waitForTimeout(800);
    await pg.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
    const visible = sel => pg.evaluate(s => !!document.querySelector(s) && !document.querySelector(s).closest('[hidden]'), sel);
    const esc = async () => {
      await pg.keyboard.press('Escape');
      await pg.waitForTimeout(60);
    };

    // ---- 1. structure of openWindow ----
    const st = await pg.evaluate(() => {
      const K = window.__kontur;
      const log = [];
      window.__wlog = log;
      const mk = n => ({ n: 'Кнопка ' + n, id: 'tbtn' + n, a: () => log.push('act' + n) });
      const w = K.openWindow({
        id: 'tw1',
        title: 'Тест',
        sub: 'подзаголовок',
        size: 's',
        tabs: [
          { k: 'a', n: 'Первая' },
          { k: 'b', n: 'Вторая' }
        ],
        tab: 'a',
        onTab: k => log.push('tab' + k),
        actions: [1, 2, 3, 4, 5].map(mk),
        body: '<p id="tbody">тело</p>',
        footer: [
          { n: 'Готово', pri: true, id: 'tok', a: () => log.push('ok') },
          { n: 'Удалить', danger: true, id: 'tdel', a: () => log.push('del') }
        ],
        onClose: () => log.push('close')
      });
      const el = document.getElementById('tw1');
      const q = s => el.querySelectorAll(s);
      return {
        same: w.el === el,
        cls: el.className,
        role: q('[role=dialog]').length,
        h3: q('.win-head h3')[0].textContent,
        sub: q('.win-sub')[0].textContent,
        head: q('.win-acts > .btn:not(.win-more)').length,
        more: q('.win-more').length,
        menu: q('.win-menu .btn').length,
        tabs: q('.win-tabs button').length,
        tabOn: q('.win-tabs button.on')[0].textContent,
        body: !!el.querySelector('.win-body #tbody'),
        foot: q('.win-foot .btn').length,
        pri: q('.win-foot .btn.pri').length,
        danger: q('.win-foot .btn.danger').length,
        x: q('.x[data-win=close]').length,
        sizeCls: q('.win-dlg.win-s').length
      };
    });
    ok(st.same && st.cls.includes('modal') && st.cls.includes('win'), 'frame root ' + st.cls);
    ok(st.role === 1 && st.h3 === 'Тест' && st.sub === 'подзаголовок', 'title and subtitle');
    ok(st.head === 3 && st.more === 1 && st.menu === 2, 'three actions in the header, the rest in the menu: ' + JSON.stringify(st));
    ok(st.tabs === 2 && st.tabOn === 'Первая', 'tabs');
    ok(st.body && st.foot === 2 && st.pri === 1 && st.danger === 1 && st.x === 1 && st.sizeCls === 1, 'body, footer, close button, size class');
    ok(await visible('#tw1'), 'window is visible');
    // actions, menu, tabs, footer
    await pg.click('#tbtn1');
    await pg.click('#tw1 .win-more');
    ok(await visible('#tw1 .win-menu'), 'menu opens');
    await pg.click('#tbtn5');
    ok(!(await visible('#tw1 .win-menu')), 'menu closes after a choice');
    await pg.click('#tw1 [data-wtab=b]');
    await pg.click('#tok');
    ok(await pg.evaluate(() => window.__wlog.join(',')) === 'act1,act5,tabb,ok', 'handlers: ' + (await pg.evaluate(() => window.__wlog.join(','))));
    ok((await pg.evaluate(() => document.querySelector('#tw1 .win-tabs button.on').textContent)) === 'Вторая', 'active tab follows the click');

    // ---- 2. closing: Esc, ×, backdrop; one onClose per hide; reopen reuses the element ----
    await esc();
    ok(!(await visible('#tw1')), 'Esc closes');
    const reopen = () =>
      pg.evaluate(() => {
        window.__kontur.openWindow({ id: 'tw1', title: 'Тест', body: 'x', onClose: () => window.__wlog.push('close') });
        return document.querySelectorAll('#tw1').length;
      });
    ok((await reopen()) === 1, 'reopen reuses the element');
    await pg.click('#tw1 .x');
    ok(!(await visible('#tw1')), '× closes');
    await reopen();
    await pg.mouse.click(5, 5);
    ok(!(await visible('#tw1')), 'backdrop closes');
    await reopen();
    await esc();
    ok((await pg.evaluate(() => document.activeElement && document.activeElement.id)) === 'cin', 'focus returns to the command line');
    ok((await pg.evaluate(() => window.__wlog.filter(x => x === 'close').length)) === 4, 'onClose once per closing');

    // ---- 3. sizes and layers ----
    const sz = await pg.evaluate(() => {
      const K = window.__kontur;
      const r = {};
      for (const s of ['s', 'm', 'l', 'xl']) {
        K.openWindow({ id: 'tws' + s, title: s, size: s, body: 'x' });
        r[s] = document.querySelector('#tws' + s + ' .win-dlg').getBoundingClientRect().width;
        document.getElementById('tws' + s).hidden = true;
      }
      K.openWindow({ id: 'twz', title: 'z', body: 'x' });
      K.openWindow({ id: 'twz2', title: 'z', body: 'x', over: true });
      r.z = getComputedStyle(document.getElementById('twz')).zIndex;
      r.z2 = getComputedStyle(document.getElementById('twz2')).zIndex;
      r.pop = getComputedStyle(document.documentElement).getPropertyValue('--z-pop').trim();
      r.bg = getComputedStyle(document.querySelector('#twz .win-dlg')).backgroundColor;
      r.theme = ['--win-bg', '--win-head', '--win-shadow', '--ok', '--warn', '--scene'].map(v => getComputedStyle(document.documentElement).getPropertyValue(v).trim());
      document.getElementById('twz').hidden = true;
      document.getElementById('twz2').hidden = true;
      return r;
    });
    ok(sz.s < sz.m && sz.m < sz.l && sz.l < sz.xl, 'four distinct widths ' + JSON.stringify(sz));
    ok(sz.z === '40' && sz.z2 === '62' && sz.pop === '80', 'layers from variables ' + JSON.stringify(sz));
    ok(sz.theme.every(Boolean), 'window variables are set by the theme ' + sz.theme.join(' | '));

    // ---- 4. the five windows through their own commands ----
    const menuItem = name =>
      pg.evaluate(n => {
        const K = window.__kontur;
        for (const M of K.meta().MENUS) for (const it of M.it || []) if (it && it.n === n) return it.a();
        throw new Error('no menu item ' + n);
      }, name);
    const needIds = async (dlg, ids, what) => {
      for (const i of ids) ok(await visible('#' + dlg + ' ' + i), `${what}: ${i} missing`);
    };
    // 23 export
    await menuItem('Экспорт в DWG / DXF…');
    await needIds('cadxdlg', ['#cadxFmt', '#cadxSc', '#cadxGo', '#cadxCancel', '#cadxClose', 'input[name=cadxw]'], 'export');
    const hs = await pg.evaluate(() => [...document.querySelectorAll('#cadxdlg .win-foot .btn')].map(x => x.getBoundingClientRect().height));
    ok(hs.length === 2 && hs.every(h => h < 44), 'export buttons are not stretched ' + hs);
    ok((await pg.evaluate(() => document.querySelector('#cadxdlg .win-dlg.win-s') !== null)), 'export is a size-s window');
    await pg.click('#cadxCancel');
    ok(!(await visible('#cadxdlg')), 'export: Отмена closes');
    await menuItem('Экспорт в DWG / DXF…');
    await esc();
    ok(!(await visible('#cadxdlg')), 'export: Esc closes');
    // 30 interface
    await menuItem('Интерфейс…');
    await needIds('uidlg', ['#uiTheme', '#uiIcon', '#uiTlab', '#uiCanvas', '#uiGrid', '#uiAccent', '#uiSel', '#uiFont', '#uiCross', '#uiReset', '[data-cv]', '[data-rst]'], 'interface');
    ok((await pg.evaluate(() => document.querySelector('#uidlg .win-head h3').textContent)) === 'Настройки интерфейса', 'interface title');
    await esc();
    ok(!(await visible('#uidlg')), 'interface: Esc closes');
    // 21 floors
    await pg.evaluate(() => window.__kontur.openLevels());
    await needIds('lvlsdlg', ['#lvAdd', '#lvClose', '[data-lv]', '[data-go]'], 'floors');
    const nLv = await pg.evaluate(() => document.querySelectorAll('#lvlsdlg tbody tr').length);
    ok(nLv === (await pg.evaluate(() => window.__kontur.LV().list.length)), 'floors table has a row per floor');
    const lvCur0 = await pg.evaluate(() => window.__kontur.LV().cur);
    await pg.click('#lvAdd');
    ok((await pg.evaluate(() => document.querySelectorAll('#lvlsdlg tbody tr').length)) === nLv + 1, '«+ Этаж» adds a row');
    await esc();
    ok(!(await visible('#lvlsdlg')), 'floors: Esc closes');
    await pg.evaluate(c => window.__kontur.switchLevel(c), lvCur0);
    // 26 password
    await pg.evaluate(() => window.__kontur.vault.openVault());
    ok(await visible('#vudlg #vubody'), 'password window body');
    ok((await pg.evaluate(() => document.querySelector('#vudlg .win-head h3').textContent)) === 'Защита паролем', 'password title');
    const vm = await pg.evaluate(() => window.__kontur.vault.vaultState.mode);
    if (vm !== 'none') await needIds('vudlg', ['#vun', '#vun2', '[data-vu=set]'], 'password');
    await esc();
    ok(!(await visible('#vudlg')), 'password: Esc closes');
    // 28 dimension style
    await pg.evaluate(() => window.__kontur.setWS('proj'));
    await pg.waitForTimeout(600);
    await pg.evaluate(() => {
      const b = document.querySelector('[data-sa=dimst],[data-wa=dimst]');
      if (!b) throw new Error('no dimension style button');
      b.click();
    });
    await needIds('dimStDlg', ['[data-ds=th]', '[data-ds=arrow]', '[data-ds=round]', '[data-ds=unit]', '#dsOk', '#dsReset', '#dsX'], 'dimension style');
    await pg.click('#dsReset');
    await needIds('dimStDlg', ['[data-ds=th]'], 'dimension style after reset');
    await pg.click('#dsOk');
    ok(!(await visible('#dimStDlg')), 'dimension style: Готово closes');
    await pg.evaluate(() => window.__kontur.setWS('arch'));

    // ---- 5. regression: «Раскладка» (lvdlg) and then «Этажи» ----
    const lay = await pg.evaluate(() => {
      const K = window.__kontur;
      for (const z of K.S.ents.filter(x => x.type === 'floorz')) {
        const bt = document.createElement('button');
        bt.dataset.lay = 'view:floor:' + z.id;
        document.body.appendChild(bt);
        bt.click();
        bt.remove();
        const d = document.getElementById('lvdlg');
        if (d && !d.hidden && d.querySelector('#lvTitle')) return true;
      }
      return false;
    });
    ok(lay, 'the layout window opened (lvdlg)');
    await pg.evaluate(() => window.__kontur.openLevels());
    ok(await visible('#lvlsdlg [data-lv]'), 'after «Раскладка» the floors window shows its own table');
    ok((await pg.evaluate(() => document.querySelectorAll('#lvlsdlg #lvlsBody table').length)) === 1, 'floors table is in the floors window');
    ok((await pg.evaluate(() => !!document.querySelector('#lvdlg #lvTitle') && !document.querySelector('#lvdlg [data-lv]'))), 'the layout window is untouched');
    ok((await pg.evaluate(() => document.querySelectorAll('[id=lvdlg]').length)) === 1, 'lvdlg is unique');
    await pg.evaluate(() => document.querySelectorAll('.modal').forEach(m => (m.hidden = true)));

    // ---- 6. miniDlg callers keep working ----
    await menuItem('О программе');
    ok(await visible('#aboutdlg .mbody'), 'miniDlg: body class kept');
    ok((await pg.evaluate(() => document.querySelector('#aboutdlg .mbody').textContent)).includes('Контур'), 'miniDlg: content');
    await esc();
    ok(!(await visible('#aboutdlg')), 'miniDlg: Esc closes');

    // ---- 7. phone: the window fills the screen ----
    await pg.setViewportSize({ width: 390, height: 844 });
    await pg.waitForTimeout(400);
    await pg.evaluate(() => window.__kontur.openLevels());
    await pg.waitForTimeout(200);
    const ph = await pg.evaluate(() => {
      const r = document.querySelector('#lvlsdlg .win-dlg').getBoundingClientRect();
      const x = document.querySelector('#lvlsdlg .x').getBoundingClientRect();
      return { w: r.width, h: r.height, xw: x.width, xh: x.height, sw: document.documentElement.scrollWidth };
    });
    ok(ph.w >= 389 && ph.h >= 843, 'phone: full screen ' + JSON.stringify(ph));
    ok(ph.xw >= 40 && ph.xh >= 40 && ph.sw <= 391, 'phone: close button and no horizontal scroll ' + JSON.stringify(ph));
    ok(!errs.length, 'page errors: ' + errs.slice(0, 3).join(' | '));
    console.log('ALL OK');
  } finally {
    await b.close();
  }
})().catch(e => {
  console.log('FAIL ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' ') : e));
  process.exit(1);
});
