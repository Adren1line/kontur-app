// Windows of the group «Отделка и стены» on the common frame (uikit/window.js, openWindow): Типы стен, Профили сечений, Раскладка молдингов,
// Раскладка (плитка), Чертёж стекла, the finishing brush (a floating panel). Each opens by its own path, keeps its ids, has at most three buttons
// in the header (the rest in «⋮»), no own CSS strings, the dark canvases take --scene; the brush is a floating panel that stays inside a phone screen
// and ends its command on ×; on a phone (390 × 844) every window fills the screen without sideways scroll.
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
      window.__kontur.sample('villa');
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
    const hideAll = () =>
      pg.evaluate(() => {
        document.querySelectorAll('.modal,.win').forEach(m => (m.hidden = true));
      });
    const menuItem = name =>
      pg.evaluate(n => {
        for (const M of window.__kontur.meta().MENUS) for (const it of M.it || []) if (it && it.n === n) return it.a();
        throw new Error('no menu item ' + n);
      }, name);
    const needIds = async (dlg, ids, what) => {
      for (const i of ids) ok(await visible('#' + dlg + ' ' + i), `${what}: ${i} missing`);
    };
    // the common checks of one window: frame, header (≤ 3 buttons + «⋮» when more), the × button, the size class
    const frame = async (id, what, size, float) => {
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
          count: document.querySelectorAll('[id=' + i + ']').length
        };
      }, id);
      ok(
        float ? r.cls.includes('win-float') : r.cls.includes('modal') && r.cls.includes('win'),
        `${what}: frame ${r.cls}`
      );
      ok(r.dlg === 1 && r.count === 1, `${what}: one frame, unique id ${JSON.stringify(r)}`);
      ok(r.head <= 3 && (r.menu === 0 || r.more === 1), `${what}: header ${JSON.stringify(r)}`);
      ok(r.x === 1 && r.h3, `${what}: close button and title ${JSON.stringify(r)}`);
      if (size) ok(await visible(`#${id} .win-dlg.win-${size}`), `${what}: size class ${size}`);
      return r;
    };
    const noOwnCss = what =>
      pg
        .evaluate(
          w =>
            !Array.from(document.querySelectorAll('style')).some(s =>
              /#finpop\{|#wtdlg\{|\.lvbody\{display|\.gvbody\{display|\.mle-body\{/.test(s.textContent)
            ) && w,
          true
        )
        .then(v => ok(v, `${what}: no own CSS string`));

    // ---- 03 wall types ----
    ok(
      !(await pg.evaluate(() => !!document.getElementById('wtdlg'))),
      'wall types: built on the first opening, not at start'
    );
    await menuItem('Типы стен…');
    const wt = await frame('wtdlg', 'wall types', 'xl');
    ok(wt.head === 3, 'wall types: three header buttons');
    await needIds(
      'wtdlg',
      ['#wtNewK', '#wtNewL', '#wtNewC', '#wtClose', '#wtlist', '#wted', '#wtCanvas', '#wtPieHost'],
      'wall types'
    );
    const nTypes = await pg.evaluate(() => window.__kontur.S.wtypes.length);
    await pg.click('#wtNewL');
    ok(
      (await pg.evaluate(() => window.__kontur.S.wtypes.length)) === nTypes + 1,
      'wall types: «+ Стена из слоёв» adds a type'
    );
    ok(await visible('#wtdlg #wtAddL'), 'wall types: the layered type opens in the editor');
    const wsc = await pg.evaluate(() => getComputedStyle(document.querySelector('#wtCanvas')).backgroundColor);
    const scene = await pg.evaluate(() => {
      const d = document.createElement('i');
      d.style.background = 'var(--scene)';
      document.body.appendChild(d);
      const c = getComputedStyle(d).backgroundColor;
      d.remove();
      return c;
    });
    ok(wsc === scene, `wall types: the section canvas is --scene (${wsc} vs ${scene})`);
    await esc();
    ok(!(await visible('#wtdlg')), 'wall types: Esc closes');
    await pg.evaluate(() => window.__kontur.openWT());
    await pg.click('#wtClose');
    ok(!(await visible('#wtdlg')), 'wall types: × closes');
    ok(
      (await pg.evaluate(() => document.activeElement && document.activeElement.id)) === 'cin',
      'wall types: focus returns to the command line'
    );

    // ---- 09 profiles ----
    ok(!(await pg.evaluate(() => !!document.getElementById('prdlg'))), 'profiles: built on the first opening');
    await menuItem('Сечения профилей…');
    await frame('prdlg', 'profiles', 'xl');
    await needIds(
      'prdlg',
      ['#prImp', '#prClose', '#prlist', '#preditor', '#prc', '#prName', '#prKind', '#prDup'],
      'profiles'
    );
    const pbg = await pg.evaluate(() => getComputedStyle(document.querySelector('#prc')).backgroundColor);
    ok(pbg === scene, `profiles: the canvas is --scene (${pbg} vs ${scene})`);
    const nProf = await pg.evaluate(() => window.__kontur.S.profiles.length);
    await pg.click('#prDup');
    ok((await pg.evaluate(() => window.__kontur.S.profiles.length)) === nProf + 1, 'profiles: «Дублировать» works');
    await pg.click('#prClose');
    ok(!(await visible('#prdlg')), 'profiles: × closes');

    // ---- 18 molding layout ----
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.openMoldingEditor(
        K.S.ents.find(e => e.type === 'molding' && e.mode !== 'frames') || K.S.ents.find(e => e.type === 'molding')
      );
    });
    const mle = await frame('mledlg', 'molding layout', 'xl');
    ok(
      mle.head === 3 && mle.menu === 2,
      'molding layout: three buttons in the header, two in «⋮» ' + JSON.stringify(mle)
    );
    await needIds(
      'mledlg',
      ['#mleOk', '#mleX', '#mleDel', '#mleDup', '#mleTools', '#mleAnno', '#mleSvg', '#mleSel', '#mgGo', '#mgCols'],
      'molding layout'
    );
    ok(
      await pg.evaluate(
        () =>
          !!document.querySelector('#mledlg .win-menu #mleMir') && !!document.querySelector('#mledlg .win-menu #mleClr')
      ),
      'molding layout: «Отразить» and «Очистить» are in «⋮»'
    );
    ok(
      (await pg.evaluate(() => document.querySelectorAll('#mleTools button').length)) === 7,
      'molding layout: seven tools'
    );
    await pg.click('#mleTools [data-t=f]');
    ok(
      await pg.evaluate(() => document.querySelector('#mleTools [data-t=f]').classList.contains('on')),
      'molding layout: a tool is chosen'
    );
    const nItems = await pg.evaluate(() => document.querySelectorAll('#mleSvg .mle-pb').length);
    await pg.click('.win-more');
    await pg.click('#mleClr');
    ok(
      (await pg.evaluate(() => document.querySelectorAll('#mleSvg .mle-pb').length)) === 0 && nItems >= 0,
      'molding layout: «Очистить» from «⋮» works'
    );
    await pg.click('#mleX');
    ok(!(await visible('#mledlg')), 'molding layout: × closes');
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.openMoldingEditor(K.S.ents.find(e => e.type === 'molding'));
    });
    ok(await visible('#mledlg #mleSvg'), 'molding layout: opens again');
    await esc();
    await esc();
    ok(!(await visible('#mledlg')), 'molding layout: Esc closes');
    await noOwnCss('molding layout');

    // ---- 19 tile layout ----
    const lay = await pg.evaluate(() => {
      const K = window.__kontur;
      for (const z of K.S.ents.filter(x => x.type === 'floorz')) {
        const bt = document.createElement('button');
        bt.dataset.lay = 'view:floor:' + z.id;
        document.body.appendChild(bt);
        bt.click();
        bt.remove();
        const d = document.getElementById('lvdlg');
        if (d && !d.hidden && d.querySelector('#lvTitle') && d.querySelector('#lvBody .lvsvg')) return z.id;
      }
      return null;
    });
    ok(lay != null, 'tile layout: opens by «Раскладка детально»');
    const lv = await frame('lvdlg', 'tile layout', 'xl');
    ok(lv.head === 3 && lv.menu === 1, 'tile layout: three header buttons, «Авто» in «⋮» ' + JSON.stringify(lv));
    await needIds(
      'lvdlg',
      [
        '#lvPrint',
        '#lvPick',
        '#lvPlan',
        '#lvClose',
        '#lvMode [data-m=factory]',
        '#lvMode [data-m=reuse]',
        '#lvTitle',
        '#lvBody'
      ],
      'tile layout'
    );
    ok(await pg.evaluate(() => !!document.querySelector('#lvdlg .win-menu #lvAuto')), 'tile layout: «Авто» is in «⋮»');
    ok(
      await pg.evaluate(() => {
        const p = document.querySelector('#lvBody .lvscroll');
        return !!p && getComputedStyle(p).backgroundColor === 'rgb(255, 255, 255)';
      }),
      'tile layout: the scheme stays on white paper'
    );
    await pg.click('#lvMode [data-m=reuse]');
    ok(
      await pg.evaluate(() => document.querySelector('#lvMode [data-m=reuse]').classList.contains('pri')),
      'tile layout: the mode switch works'
    );
    await pg.click('#lvPick');
    ok(
      await pg.evaluate(() => document.querySelector('#lvPick').classList.contains('pri')),
      'tile layout: «Начало в схеме» toggles'
    );
    await pg.click('#lvClose');
    ok(!(await visible('#lvdlg')), 'tile layout: × closes');
    await noOwnCss('tile layout');

    // ---- 20 glass drawing ----
    await pg.evaluate(() => {
      const K = window.__kontur;
      const P = (x, y) => ({ x, y });
      const e = K.addEnt({
        type: 'glass',
        use: 'part',
        pts: [P(1000, 1000), P(3200, 1000)],
        cfg: { use: 'part' },
        doors: {}
      });
      K.XT.glass.action(e, 'gview');
    });
    await pg.waitForTimeout(200);
    await frame('gvdlg', 'glass drawing', 'xl');
    await needIds('gvdlg', ['#gvPrint', '#gvClose', '#gvTitle', '#gvBody .gvsvg'], 'glass drawing');
    ok(
      await pg.evaluate(
        () => getComputedStyle(document.querySelector('#gvBody')).backgroundColor === 'rgb(255, 255, 255)'
      ),
      'glass drawing: the sheet stays white'
    );
    await pg.click('#gvClose');
    ok(!(await visible('#gvdlg')), 'glass drawing: × closes');
    await noOwnCss('glass drawing');

    // ---- 37 finishing brush: a floating panel ----
    await pg.evaluate(() => window.__kontur.startCmd('finish'));
    await pg.waitForTimeout(150);
    await frame('finpop', 'finishing brush', null, true);
    await needIds('finpop', ['select[data-b=mode]', 'select[data-b=k]', 'select[data-b=ral]'], 'finishing brush');
    const fr = await pg.evaluate(() => {
      const r = document.querySelector('#finpop .win-dlg').getBoundingClientRect();
      return { l: r.left, t: r.top, r: r.right, b: r.bottom, h3: document.querySelector('#finpop h3').textContent };
    });
    ok(
      fr.l >= 0 && fr.r <= 1440 && fr.t >= 0 && fr.b <= 900 && fr.h3 === 'Отделка стен',
      'finishing brush: inside the screen, with a title ' + JSON.stringify(fr)
    );
    ok(
      !(await pg.evaluate(() => document.querySelector('#finpop').classList.contains('modal'))),
      'finishing brush: no backdrop'
    );
    await pg.selectOption('#finpop select[data-b=mode]', 'zone');
    ok(await visible('#finpop input[data-b=z0]'), 'finishing brush: «Зона» shows the height fields');
    ok(await pg.evaluate(() => !!window.__kontur.commandsState.cmd), 'finishing brush: the command is active');
    await pg.click('#finpop .x[data-win=close]');
    ok(!(await visible('#finpop')), 'finishing brush: × hides the panel');
    await pg.waitForTimeout(50);
    ok(await pg.evaluate(() => !window.__kontur.commandsState.cmd), 'finishing brush: × ends the command');
    await pg.evaluate(() => window.__kontur.startCmd('finish'));
    await pg.evaluate(() => window.__kontur.commandsState.cmd && document.getElementById('cin').focus());
    ok(await visible('#finpop'), 'finishing brush: opens again');
    await pg.evaluate(() => window.__kontur.endCmd && window.__kontur.endCmd());
    await pg.evaluate(() => (document.getElementById('finpop').hidden = true));
    await noOwnCss('finishing brush');

    // ---- phone: every window fills the screen, no sideways scroll; the brush is a sheet inside the screen ----
    await pg.setViewportSize({ width: 390, height: 844 });
    await pg.waitForTimeout(400);
    const openers = [
      ['wtdlg', () => window.__kontur.openWT()],
      ['prdlg', () => window.__kontur.openProfiles()],
      [
        'mledlg',
        () => {
          const K = window.__kontur;
          K.openMoldingEditor(K.S.ents.find(e => e.type === 'molding'));
        }
      ],
      [
        'lvdlg',
        () => {
          const K = window.__kontur;
          for (const z of K.S.ents.filter(x => x.type === 'floorz')) {
            const bt = document.createElement('button');
            bt.dataset.lay = 'view:floor:' + z.id;
            document.body.appendChild(bt);
            bt.click();
            bt.remove();
            const d = document.getElementById('lvdlg');
            if (d && !d.hidden && d.querySelector('#lvBody .lvsvg')) return;
          }
        }
      ],
      [
        'gvdlg',
        () => {
          const K = window.__kontur;
          K.XT.glass.action(
            K.S.ents.find(e => e.type === 'glass'),
            'gview'
          );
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
    await pg.evaluate(() => window.__kontur.startCmd('finish'));
    await pg.waitForTimeout(200);
    const pf = await pg.evaluate(() => {
      const r = document.querySelector('#finpop .win-dlg').getBoundingClientRect();
      return {
        l: r.left,
        r: r.right,
        t: r.top,
        b: r.bottom,
        sw: document.documentElement.scrollWidth,
        dw: document.querySelector('#finpop .win-dlg').scrollWidth
      };
    });
    ok(
      pf.l >= 0 && pf.r <= 391 && pf.b <= 845 && pf.t >= 0 && pf.sw <= 391 && pf.dw <= 391,
      'phone brush: a sheet inside the screen ' + JSON.stringify(pf)
    );
    ok(pf.t > 300, 'phone brush: a bottom sheet, not the whole screen ' + JSON.stringify(pf));
    ok(!errs.length, 'page errors: ' + errs.slice(0, 3).join(' | '));
    console.log('ALL OK');
  } finally {
    await b.close();
  }
})().catch(e => {
  console.log('FAIL ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' ') : e));
  process.exit(1);
});
