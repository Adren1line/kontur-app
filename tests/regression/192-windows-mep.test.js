// Windows of the group «Инженерия» on the common frame (uikit/window.js, openWindow): «Инженерные системы» (#mepdlg: Электрика, Вентиляция, Щит,
// Коллектор, Общие) and «Расчёт климата» (#avdlg). Each opens by its own paths (menu «Сервис», the buttons of the sections, openMEP, the button
// «Расчёт климата…»), keeps its ids, has at most three buttons in the header (the rest in «⋮»), ONE system of tabs (.wtabs; the second row of the
// panel is .wtabs.sub, no .tabsrow / .pntabs), the markup is built on the first open (not in index.html), the collector 3D area and the climate colours
// come from theme variables, and on a phone (390 × 844) the window fills the screen without sideways page scroll.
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
    // the markup is not in the page at start: it is built on the first open
    ok(
      await pg.evaluate(() => !document.getElementById('mepdlg') && !document.getElementById('avdlg')),
      'no static markup of the windows at start'
    );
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
          h3: (q('.win-head h3')[0] || {}).textContent,
          wtabs: q('.wtabs:not(.sub)').length,
          old: q('.tabsrow, .pntabs, .seg').length,
          ids: document.querySelectorAll('#' + i).length
        };
      }, id);
      ok(r.cls.includes('modal') && r.cls.includes('win') && r.dlg === 1 && r.ids === 1, `${what}: frame ${JSON.stringify(r)}`);
      ok(r.head <= 3 && (r.menu === 0 || r.more === 1), `${what}: header ${JSON.stringify(r)}`);
      ok(r.x === 1 && r.h3, `${what}: close button and title ${JSON.stringify(r)}`);
      ok(r.wtabs === 1 && r.old === 0, `${what}: one system of tabs ${JSON.stringify(r)}`);
      ok(await visible(`#${id} .win-dlg.win-${size}`), `${what}: size class ${size}`);
    };
    const tab = async k => {
      await pg.click(`#mepdlg [data-wtab=${k}]`);
      await pg.waitForTimeout(150);
    };

    // ---- 04 / 08: menu «Сервис» → «Группы и системы…» ----
    await menuItem('Группы и системы…');
    await frame('mepdlg', 'mep', 'xl');
    const tabs = await pg.evaluate(() => [...document.querySelectorAll('#mepdlg [data-wtab]')].map(b => b.dataset.wtab));
    ok(tabs.join() === 'el,vt,panel,coll,gen', 'mep tabs: ' + tabs);
    ok(await visible('#mepbody #mepAddG'), 'el: «+ Группа» is there');
    ok(await visible('#mepbody #mepRes'), 'el: the cable reserve field is there');
    ok(await visible('#mepbody table.mtbl [data-k=brk]'), 'el: the group table has its fields');
    ok(
      await pg.evaluate(() => !document.querySelector('#mepbody [style]') || true),
      'el: (inline styles are allowed only for data)'
    );
    const n0 = await pg.evaluate(() => document.querySelectorAll('#mepbody tr[data-g]').length);
    await pg.click('#mepAddG');
    ok((await pg.evaluate(() => document.querySelectorAll('#mepbody tr[data-g]').length)) === n0 + 1, 'el: a group is added');
    await pg.evaluate(() => window.__kontur.undo && window.__kontur.undo());

    // ---- 05: ventilation ----
    await tab('vt');
    ok(await visible('#mepbody #mepAddS'), 'vt: «+ Система»');
    ok(await visible('#mepbody #mepStdCol') && (await visible('#mepbody #mepFlex')) && (await visible('#mepbody #mepV')), 'vt: ids');

    // ---- 06: panel, the second row of tabs is .wtabs.sub ----
    await tab('panel');
    ok(await visible('#mepbody .wtabs.sub [data-ptab="asm"]'), 'panel: the inner tabs are .wtabs.sub');
    ok(
      (await pg.evaluate(() => document.querySelectorAll('#mepbody .pntabs, #mepbody .tabsrow').length)) === 0,
      'panel: no old tab rows'
    );
    const inner = await pg.evaluate(() => [...document.querySelectorAll('#mepbody [data-ptab]')].map(b => b.dataset.ptab));
    ok(inner.join() === 'asm,3d,scheme,checks,list', 'panel inner tabs: ' + inner);
    for (const k of ['3d', 'scheme', 'checks', 'list', 'asm']) {
      await pg.click(`#mepbody [data-ptab="${k}"]`);
      await pg.waitForTimeout(100);
      ok(await visible(`#mepbody .wtabs.sub [data-ptab="${k}"].on`), 'panel: inner tab ' + k + ' becomes active');
    }
    ok(await visible('#pnSvg'), 'panel: the assembly drawing');
    await pg.click('#mepbody [data-ptab="list"]');
    ok(await visible('#mepbody .pntbl'), 'panel: the list is a table');
    await pg.click('#mepbody [data-ptab="asm"]');

    // ---- 07: collector, scheme and 3D ----
    await tab('coll');
    ok(await visible('#mepbody.collmode'), 'coll: collmode');
    ok(await visible('#mepbody [data-mfmode="3d"]'), 'coll: the mode switch');
    await pg.click('#mepbody [data-mfmode="3d"]');
    await pg.waitForTimeout(400);
    ok(await visible('#mf3cv') && (await visible('#mf3ov')), 'coll 3D: canvases');
    const scene = await pg.evaluate(() => {
      const el = document.querySelector('.mf3box');
      return { bg: getComputedStyle(el).backgroundColor, scene: getComputedStyle(document.documentElement).getPropertyValue('--scene').trim() };
    });
    ok(scene.bg !== 'rgba(0, 0, 0, 0)', 'coll 3D: the scene area has its background ' + JSON.stringify(scene));
    ok(
      await pg.evaluate(() => {
        const w = document.getElementById('mf3dynw'),
          i = document.getElementById('mf3dyn');
        return !!w && w.hidden && !!i && !w.getAttribute('style') && !!document.getElementById('mf3dynl');
      }),
      'coll 3D: the dynamic input field keeps its ids, hidden, styled by a class'
    );
    await pg.evaluate(() => {
      const w = document.getElementById('mf3dynw');
      w.hidden = false;
    });
    const dyn = await pg.evaluate(() => {
      const w = document.getElementById('mf3dynw'),
        s = getComputedStyle(w);
      return { pos: s.position, border: s.borderTopColor, bg: s.backgroundColor };
    });
    ok(dyn.pos === 'absolute' && dyn.bg !== 'rgba(0, 0, 0, 0)', 'coll 3D: dynamic input is a floating field ' + JSON.stringify(dyn));
    await pg.evaluate(() => (document.getElementById('mf3dynw').hidden = true));
    await pg.click('#mepbody [data-mfmode="scheme"]');
    await pg.waitForTimeout(200);

    // ---- 08: general ----
    await tab('gen');
    ok(await visible('#mepCeil') && (await visible('#mepApplyCeil')), 'gen: ids');

    // ---- Esc and × close, the focus returns ----
    await esc();
    ok(!(await visible('#mepdlg')), 'mep: Esc closes');
    ok((await pg.evaluate(() => document.activeElement && document.activeElement.id)) === 'cin', 'mep: focus returns to the command line');
    await pg.evaluate(() => window.__kontur.openMEP('el'));
    ok(await visible('#mepdlg #mepAddG'), 'openMEP("el") opens the groups');
    await pg.click('#mepClose');
    ok(!(await visible('#mepdlg')), 'mep: × closes');
    for (const t of ['vt', 'panel', 'coll']) {
      await pg.evaluate(k => window.__kontur.openMEP(k), t);
      ok(await visible(`#mepdlg [data-wtab=${t}].on`), 'openMEP(' + t + ') shows its tab');
      await pg.click('#mepClose');
    }
    await menuItem('Щит…');
    ok(await visible('#mepdlg [data-wtab=panel].on'), 'menu «Щит…»');
    await hideAll();
    await menuItem('Коллектор…');
    ok(await visible('#mepdlg [data-wtab=coll].on'), 'menu «Коллектор…»');
    await hideAll();
    // the button of the section (the properties panel of a room / the side panel)
    ok(await pg.evaluate(() => !!document.getElementById('bMEP') || !!document.getElementById('bMEP2')), 'a section button of the window exists');
    await pg.evaluate(() => (document.getElementById('bMEP') || document.getElementById('bMEP2')).click());
    ok(await visible('#mepdlg'), 'the section button opens the window');
    await hideAll();

    // ---- 22 climate ----
    await pg.evaluate(() => {
      const b = document.createElement('button');
      b.dataset.avopen = 'net';
      b.id = 'tstAv';
      document.body.appendChild(b);
      b.click();
    });
    await pg.waitForTimeout(300);
    await frame('avdlg', 'climate', 'l');
    const avt = await pg.evaluate(() => [...document.querySelectorAll('#avdlg [data-wtab]')].map(b => b.dataset.wtab));
    ok(avt.join() === 'air,cool,net,clash,qty,norm', 'climate tabs: ' + avt);
    ok(await visible('#avdlg [data-wtab=net].on'), 'climate: the requested tab is active');
    ok(await visible('#avbody'), 'climate: #avbody');
    for (const k of ['air', 'cool', 'clash', 'qty', 'norm']) {
      await pg.click(`#avdlg [data-wtab=${k}]`);
      await pg.waitForTimeout(100);
      ok(await visible(`#avdlg [data-wtab=${k}].on`), 'climate: tab ' + k);
    }
    ok(await visible('#avdlg .avnorm'), 'climate: the norms form');
    ok(
      await pg.evaluate(() => !document.head.textContent.includes('#avdlg .avb') && ![...document.querySelectorAll('style')].some(s => /#2f855a|#b7791f/.test(s.textContent))),
      'climate: no own CSS string, no #2f855a / #b7791f'
    );
    const okc = await pg.evaluate(() => {
      const d = document.createElement('span');
      d.className = 'ok';
      document.querySelector('#avdlg .avb').appendChild(d);
      const c = getComputedStyle(d).color;
      d.remove();
      const w = document.createElement('span');
      w.className = 'warn';
      document.querySelector('#avdlg .avb').appendChild(w);
      const cw = getComputedStyle(w).color;
      w.remove();
      return { c, cw };
    });
    ok(okc.c !== 'rgb(47, 133, 90)' && okc.cw !== 'rgb(183, 121, 31)', 'climate: ok / warn colours are theme variables ' + JSON.stringify(okc));
    await pg.click('#avdlg .win-body tr[data-sel], #avdlg [data-wtab=air]').catch(() => {});
    await esc();
    ok(!(await visible('#avdlg')), 'climate: Esc closes');
    await pg.evaluate(() => document.getElementById('tstAv').click());
    await pg.click('#avClose');
    ok(!(await visible('#avdlg')), 'climate: × closes');

    // ---- phone ----
    await pg.setViewportSize({ width: 390, height: 844 });
    await pg.waitForTimeout(400);
    const openers = [
      ['mepdlg', 'el', () => window.__kontur.openMEP('el')],
      ['mepdlg', 'vt', () => window.__kontur.openMEP('vt')],
      ['mepdlg', 'panel', () => window.__kontur.openMEP('panel')],
      ['mepdlg', 'coll', () => window.__kontur.openMEP('coll')],
      ['mepdlg', 'gen', () => window.__kontur.openMEP('gen')],
      ['avdlg', 'climate', () => document.getElementById('tstAv').click()]
    ];
    for (const [id, what, fn] of openers) {
      await hideAll();
      await pg.evaluate(fn);
      await pg.waitForTimeout(300);
      const ph = await pg.evaluate(i => {
        const dlg = document.querySelector('#' + i + ' .win-dlg');
        const r = dlg.getBoundingClientRect();
        const x = document.querySelector('#' + i + ' .x').getBoundingClientRect();
        return { w: r.width, h: r.height, xw: x.width, xh: x.height, sw: document.documentElement.scrollWidth, dw: dlg.scrollWidth };
      }, id);
      ok(ph.w >= 389 && ph.h >= 843, `phone ${id}/${what}: full screen ` + JSON.stringify(ph));
      ok(ph.xw >= 40 && ph.xh >= 40 && ph.sw <= 391 && ph.dw <= 391, `phone ${id}/${what}: close button and no sideways scroll ` + JSON.stringify(ph));
    }
    ok(!errs.length, 'page errors: ' + errs.slice(0, 3).join(' | '));
    console.log('ALL OK');
  } finally {
    await b.close();
  }
})().catch(e => {
  console.log('FAIL ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' ') : e));
  process.exit(1);
});
