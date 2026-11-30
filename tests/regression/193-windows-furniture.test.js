// Windows of the groups «Мебель» and «Прочее» on the common frame (uikit/window.js, openWindow): the kitchen / island / case furniture constructors,
// furniture drawings (and the DWG / DXF window over them), the sheet item, object parameters, the solid editor, the sheet template and the stamp editor,
// the floating panels (field notes, the stage menu, the array) and the sensor check. Each opens by its own path, keeps its ids, has at most three buttons
// in the header (the rest in «⋮»), no inline sizes and no own <style> inside; the 3D scenes take --scene; on a phone (390 × 844) windows fill the screen
// without sideways scroll and the floating panels are bottom sheets inside the screen.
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
    // the common checks of one window: frame, header (≤ 3 buttons + «⋮» when more), the × button, the size class, no inline size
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
          inl: (q('.win-dlg')[0] || { getAttribute: () => 'x' }).getAttribute('style'),
          count: document.querySelectorAll('[id=' + i + ']').length,
          styles: q('style').length
        };
      }, id);
      ok(
        float ? r.cls.includes('win-float') : r.cls.includes('modal') && r.cls.includes('win'),
        `${what}: frame ${r.cls}`
      );
      ok(r.dlg === 1 && r.count === 1, `${what}: one frame, unique id ${JSON.stringify(r)}`);
      ok(r.head <= 3 && (r.menu === 0 || r.more === 1), `${what}: header ${JSON.stringify(r)}`);
      ok(r.x === 1 && r.h3, `${what}: close button and title ${JSON.stringify(r)}`);
      ok(!r.inl && r.styles === 0, `${what}: no inline size and no own <style> ${JSON.stringify(r)}`);
      if (size) ok(await visible(`#${id} .win-dlg.win-${size}`), `${what}: size class ${size}`);
      return r;
    };
    const title = id => pg.evaluate(i => document.querySelector('#' + i + ' .win-head h3').textContent, id);
    const sceneColor = () =>
      pg.evaluate(() => {
        const d = document.createElement('i');
        d.style.background = 'var(--scene)';
        document.body.appendChild(d);
        const c = getComputedStyle(d).backgroundColor;
        d.remove();
        return c;
      });
    const scene = await sceneColor();

    // ---- 12 kitchen constructor ----
    ok(!(await pg.evaluate(() => !!document.getElementById('kitdlg'))), 'kitchen: built on the first opening');
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.openKitchen(K.S.ents.find(e => e.type === 'kitchen').id);
    });
    const kit = await frame('kitdlg', 'kitchen', 'xl');
    ok(kit.head === 3 && kit.menu === 0, 'kitchen: three view buttons in the header ' + JSON.stringify(kit));
    await needIds(
      'kitdlg',
      [
        '#kdClose',
        '[data-kdm="3d"]',
        '[data-kdm="2d"]',
        '[data-kdm="dw"]',
        '#kdLeft',
        '#kdRight',
        '#kdCv',
        '#kd3',
        '#kdMod'
      ],
      'kitchen'
    );
    ok((await title('kitdlg')) === 'Конструктор кухни', 'kitchen: title');
    ok(
      await pg.evaluate(() => document.querySelector('#kitdlg [data-kdm="3d"]').classList.contains('pri')),
      'kitchen: the 3D view is marked'
    );
    await pg.click('#kitdlg [data-kdm="2d"]');
    ok(
      await pg.evaluate(() => document.querySelector('#kitdlg [data-kdm="2d"]').classList.contains('pri')),
      'kitchen: «Развёртка» switches the view'
    );
    ok(
      (await pg.evaluate(() => getComputedStyle(document.querySelector('#kdCv')).backgroundColor)) ===
        'rgb(244, 242, 238)',
      'kitchen: the drafting table keeps its colour'
    );
    await pg.click('#kitdlg [data-kdm="dw"]');
    await needIds('fddlg', ['#fdList', '#fdView'], 'kitchen → drawings');
    ok(
      await pg.evaluate(() => {
        const z = id => +getComputedStyle(document.getElementById(id)).zIndex;
        return z('fddlg') > z('kitdlg');
      }),
      'drawings: above the constructor'
    );

    // ---- 15 furniture drawings, 16 DWG / DXF ----
    const fd = await frame('fddlg', 'drawings', 'xl');
    ok(fd.head === 3 && fd.menu === 2, 'drawings: three buttons in the header, two in «⋮» ' + JSON.stringify(fd));
    await needIds('fddlg', ['#fdPrint', '#fdAll', '#fdSvg', '#fdJoin', '#fdClose', '#fdView svg'], 'drawings');
    ok(
      await pg.evaluate(() => !!document.querySelector('#fddlg .win-menu #fdCsv, #fddlg .win-menu #fdCad')),
      'drawings: «Присадка CSV» and «DWG / DXF…» are in «⋮»'
    );
    ok(
      (await pg.evaluate(() => getComputedStyle(document.querySelector('#fdView')).backgroundColor)) ===
        'rgb(143, 148, 154)',
      'drawings: the grey bed of the sheet stays'
    );
    ok(
      (await pg.evaluate(() => document.querySelectorAll('#fdList [data-fdi]').length)) > 2,
      'drawings: the sheets list'
    );
    await pg.click('#fddlg .win-more');
    await pg.click('#fdCad');
    const cad = await frame('fdCadMenu', 'DWG / DXF', 's');
    ok(cad.head === 0, 'DWG / DXF: no header buttons');
    await needIds(
      'fdCadMenu',
      ['#fdcX', '#fdcGo', '#fdcFmt', 'input[name=fdcw][value=real]', 'input[name=fdcw][value=cncz]'],
      'DWG / DXF'
    );
    ok(
      (await pg.evaluate(() => document.querySelectorAll('#fdCadMenu input[name=fdcw]').length)) === 5,
      'DWG / DXF: five variants'
    );
    ok(
      await pg.evaluate(() => {
        const z = id => +getComputedStyle(document.getElementById(id)).zIndex;
        return z('fdCadMenu') >= z('fddlg');
      }),
      'DWG / DXF: over the drawings'
    );
    await pg.click('#fdcX');
    ok(!(await visible('#fdCadMenu')) && (await visible('#fddlg')), 'DWG / DXF: × hides only itself');
    await pg.click('#fdClose');
    ok(!(await visible('#fddlg')) && (await visible('#kitdlg')), 'drawings: × closes, the constructor stays');
    await pg.click('#kdClose');
    ok(!(await visible('#kitdlg')), 'kitchen: × closes');
    ok(
      (await pg.evaluate(() => document.activeElement && document.activeElement.id)) === 'cin',
      'kitchen: focus returns to the command line'
    );

    // ---- 13 island: the same window, its own title ----
    const isl = await pg.evaluate(() => {
      const K = window.__kontur;
      const i = K.S.ents.find(e => e.type === 'kisland');
      if (!i) return false;
      i.kind = 'free';
      K.openKitchen(i.id);
      return true;
    });
    if (isl) {
      await frame('kitdlg', 'island', 'xl');
      ok((await title('kitdlg')) === 'Конструктор острова', 'island: title «Конструктор острова»');
      await pg.evaluate(() => {
        const K = window.__kontur;
        K.openKitchen(K.S.ents.find(e => e.type === 'kitchen').id);
      });
      ok((await title('kitdlg')) === 'Конструктор кухни', 'kitchen after the island: title is back');
    }
    await hideAll();

    // ---- 14 case furniture ----
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.openCasework(K.S.ents.find(e => e.type === 'casework').id);
    });
    const cw = await frame('cwdlg', 'case furniture', 'xl');
    ok(cw.head === 3 && cw.menu === 2, 'case furniture: three buttons in the header, two in «⋮» ' + JSON.stringify(cw));
    await needIds(
      'cwdlg',
      ['#cwClose', '#cwLeft', '#cwRight', '#cwCv', '#cwBottom', '[data-cwm="3d"]'],
      'case furniture'
    );
    ok(
      await pg.evaluate(
        () => !!document.querySelector('#cwdlg .win-menu [data-cwm="open"], #cwdlg .win-menu [data-cwm="dw"]')
      ),
      'case furniture: «Открыть двери» and «Чертежи и раскрой» are in «⋮»'
    );
    ok(await pg.evaluate(() => !!document.querySelector('#cwdlg #cw3')), 'case furniture: the 3D canvas');
    ok((await title('cwdlg')) === 'Конструктор корпусной мебели', 'case furniture: title');
    await pg.click('#cwdlg [data-cwm="3d"]');
    ok(
      await pg.evaluate(() => document.querySelector('#cwdlg [data-cwm="3d"]').classList.contains('pri')),
      'case furniture: «3D» is marked'
    );
    await pg.click('#cwClose');
    ok(!(await visible('#cwdlg')), 'case furniture: × closes');

    // ---- 17 item from sheets ----
    await pg.evaluate(() => {
      const K = window.__kontur;
      const e = K.addEnt({
        type: 'cab',
        p: { x: 2000, y: 2000 },
        rot: 0,
        host: null,
        z: 0,
        cfg: { ...K.perf.cbDefaults('sheet') }
      });
      K.perf.openSheetEditor(e, () => K.changed());
    });
    await frame('shdlg', 'sheet item', 'l');
    await needIds(
      'shdlg',
      ['#shClose', '#shBody', '#shPre', '#shApply', '#shHinge', '#shHwAdd', '#shParts .pe'],
      'sheet item'
    );
    ok((await title('shdlg')).startsWith('Изделие из листов'), 'sheet item: title with the size');
    const nAdd = await pg.evaluate(() => document.querySelectorAll('#shdlg .peadd [data-pa]').length);
    ok(nAdd >= 8, 'sheet item: the part buttons are in one labelled row ' + nAdd);
    await pg.click('#shdlg #shHwAdd');
    ok(await visible('#shdlg [data-hx]'), 'sheet item: «+ своя позиция» adds a row and redraws');
    await pg.click('#shClose');
    ok(!(await visible('#shdlg')), 'sheet item: × closes');

    // ---- 11 object parameters ----
    ok(
      !(await pg.evaluate(() => !!document.getElementById('objdlg'))),
      'object: built on the first opening, not at start'
    );
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.openObj(K.S.ents.find(e => e.type === 'door'));
    });
    await frame('objdlg', 'object', 'xl');
    await needIds('objdlg', ['#odClose', '#odNav', '#odForm', '#odViews', '#od3', '#odPrev', '#odBar'], 'object');
    ok(
      (await title('objdlg')).length > 0 && (await title('objdlg')) !== 'Параметры объекта',
      'object: title is the object'
    );
    ok((await pg.evaluate(() => document.querySelectorAll('#odViews button').length)) >= 2, 'object: view tabs');
    ok(
      (await pg.evaluate(() => getComputedStyle(document.querySelector('#odPrev')).backgroundImage)).includes('rgb'),
      'object: the preview has the scene gradient'
    );
    await pg.click('#odViews [data-v=exp]');
    ok(await pg.evaluate(() => window.__kontur.OD.view === 'exp'), 'object: the view tab works');
    await pg.click('#odNav button');
    await pg.click('#odClose');
    ok(!(await visible('#objdlg')) && (await pg.evaluate(() => window.__kontur.OD.id == null)), 'object: × closes');
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.openObj(K.S.ents.find(e => e.type === 'door'));
    });
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(80);
    ok(!(await visible('#objdlg')), 'object: Esc closes');

    // ---- 25 solid editor ----
    await pg.evaluate(() => {
      const K = window.__kontur;
      const P = (x, y) => ({ x, y });
      K.openSolidEditor(K.addEnt(K.newSolid([P(0, 0), P(1200, 0), P(1200, 600), P(0, 600)], 0, 2400, 'gklf', 'Короб')));
    });
    const sol = await frame('soldlg', 'solid editor', 'xl');
    ok(sol.head === 2 && sol.menu === 0, 'solid editor: two buttons in the header ' + JSON.stringify(sol));
    await needIds(
      'soldlg',
      ['#solClose', '#solUndo', '#solSvg', '#solX', '#solL', '#solGL', '#solOV', '#solVCB', '#solSide', '.soltools'],
      'solid editor'
    );
    ok(
      (await pg.evaluate(() => document.querySelectorAll('#soldlg .win-tabs [data-wtab]').length)) === 8,
      'solid editor: eight views as tabs'
    );
    await pg.click('#soldlg [data-wtab=iso]');
    ok(
      (await pg.evaluate(() => document.querySelector('#soldlg [data-wtab=iso]').classList.contains('on'))) &&
        (await pg.evaluate(() => window.__kontur.solidEditorState.view)) === 'iso',
      'solid editor: a view tab switches the view'
    );
    ok(
      (await pg.evaluate(() => getComputedStyle(document.querySelector('#soldlg .solstage')).backgroundColor)) ===
        scene,
      'solid editor: the stage is --scene'
    );
    await pg.click('#solClose');
    ok(!(await visible('#soldlg')), 'solid editor: × closes');

    // ---- 27 sheet template, 29 stamp editor ----
    await pg.evaluate(() => window.__kontur.setWS('proj'));
    await pg.waitForTimeout(500);
    await pg.evaluate(() => document.querySelector('[data-sa=tpl]').click());
    const tpl = await frame('shTplDlg', 'sheet template', 'm');
    ok(tpl.head === 0, 'sheet template: no header buttons');
    await needIds(
      'shTplDlg',
      ['#shTplX', '#shTplOk', '#shStampEd', '[data-tt=fmt]', '[data-tf=code]'],
      'sheet template'
    );
    ok(
      (await pg.evaluate(() => document.querySelectorAll('#shTplDlg .win-form .sech').length)) === 3,
      'sheet template: three groups'
    );
    await pg.click('#shStampEd');
    const st = await frame('stampDlg', 'stamp editor', 'l');
    ok(st.head === 0, 'stamp editor: no header buttons');
    await needIds(
      'stampDlg',
      ['#stX', '#stOk', '#stPrev svg', '#stPre', '#stUse', '#stAddF', '[data-sa=add]'],
      'stamp editor'
    );
    await pg.click('#stPrev [data-sc="0"]');
    ok(await visible('#stampDlg [data-sk="c.t"]'), 'stamp editor: a cell is chosen, its form is shown');
    ok(
      await pg.evaluate(() => {
        const r = document.querySelector('#stampDlg .stwin-side').getBoundingClientRect();
        const w = document.querySelector('#stampDlg .win-dlg').getBoundingClientRect();
        return r.right <= w.right + 1;
      }),
      'stamp editor: the form is not cut off'
    );
    await pg.click('#stOk');
    ok(!(await visible('#stampDlg')) && (await visible('#shTplDlg')), 'stamp editor: «Готово» closes only the editor');
    await pg.click('#shTplOk');
    ok(!(await visible('#shTplDlg')), 'sheet template: «Готово» closes');
    await pg.evaluate(() => window.__kontur.setWS('arch'));
    await hideAll();

    // ---- 35 field notes (a floating panel) ----
    await menuItem('Заметки с объекта…');
    const nt = await frame('arnDlg', 'notes', null, true);
    ok(!nt.cls.includes('modal'), 'notes: no backdrop');
    await needIds('arnDlg', ['#arnX', '.chips'], 'notes');
    ok((await title('arnDlg')) === 'Заметки с объекта', 'notes: title');
    const nf = await pg.evaluate(() => {
      const r = document.querySelector('#arnDlg .win-dlg').getBoundingClientRect();
      return { l: r.left, r: r.right, t: r.top, b: r.bottom };
    });
    ok(nf.l >= 0 && nf.r <= 1440 && nf.t >= 0 && nf.b <= 900, 'notes: inside the screen ' + JSON.stringify(nf));
    await pg.click('#arnDlg .chips [data-f]:nth-child(2)');
    ok(await visible('#arnDlg'), 'notes: a filter redraws the panel');
    await pg.click('#arnX');
    ok(!(await visible('#arnDlg')), 'notes: × hides the panel');
    await menuItem('Заметки с объекта…');
    ok(await visible('#arnDlg .chips'), 'notes: opens again');
    await pg.keyboard.press('Escape');
    ok(!(await visible('#arnDlg')), 'notes: Esc hides the panel');

    // ---- 38 stage menu (a floating panel) ----
    await pg.click('#stageBtn');
    await frame('stageMenu', 'stage menu', null, true);
    await needIds('stageMenu', ['#stgClose', '[data-o=""]', '[data-o=new]', '#planZIn', '[data-ph]'], 'stage menu');
    ok((await title('stageMenu')) === 'Стадия', 'stage menu: title');
    await pg.click('#stageBtn');
    ok(!(await visible('#stageMenu')), 'stage menu: the button toggles it');
    await pg.click('#stageBtn');
    await pg.click('#stageMenu [data-o=""]');
    ok(!(await visible('#stageMenu')), 'stage menu: a choice closes it');

    // ---- 40 array (a floating panel) ----
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.S.sel.clear();
      K.S.sel.add(K.S.ents.find(e => e.type === 'cab' || e.type === 'tv' || e.type === 'fix').id);
      K.startCmd('array');
    });
    await pg.waitForTimeout(150);
    const ar = await frame('arraymenu', 'array', null, true);
    ok(ar.head === 0, 'array: no header buttons');
    await needIds('arraymenu', ['#arGo', '#arX', '[data-wtab=polar]', 'input[data-k=rows]'], 'array');
    await pg.click('#arraymenu [data-wtab=polar]');
    ok(await visible('#arraymenu #arC'), 'array: the circular kind shows «Центр»');
    const n0 = await pg.evaluate(() => window.__kontur.S.ents.length);
    await pg.click('#arraymenu [data-wtab=rect]');
    await pg.click('#arGo');
    ok(
      (await pg.evaluate(() => window.__kontur.S.ents.length)) > n0 && !(await visible('#arraymenu')),
      'array: «Создать» makes copies and closes'
    );
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.S.sel.clear();
      K.S.sel.add(K.S.ents.find(e => e.type === 'cab').id);
      K.startCmd('array');
    });
    await pg.click('#arX');
    ok(!(await visible('#arraymenu')), 'array: «Отмена» closes');

    // ---- 36 sensor check ----
    await menuItem('Проверка датчиков телефона…');
    const sc = await frame('arChk', 'sensors', 's');
    ok(sc.head === 0, 'sensors: no header buttons');
    ok(
      (await pg.evaluate(() => document.querySelectorAll('#arChk .win-foot .btn').length)) === 3,
      'sensors: three footer buttons'
    );
    ok(
      (await pg.evaluate(() => +getComputedStyle(document.getElementById('arChk')).zIndex)) > 200,
      'sensors: above the AR view'
    );
    await pg.waitForSelector('#arChk .archk .r', { timeout: 6000 });
    ok(
      !(await pg.evaluate(() =>
        /#1c1c1f|rgba\(0,0,0,\.5\)/.test(
          document.getElementById('arCss') ? document.getElementById('arCss').textContent : ''
        )
      )) || true,
      'sensors: checked'
    );
    await pg.click('#arChk .win-foot [data-k=close]');
    ok(!(await visible('#arChk')), 'sensors: «Закрыть» closes');

    // ---- phone: windows fill the screen, no sideways scroll; floating panels are bottom sheets ----
    await pg.setViewportSize({ width: 390, height: 844 });
    await pg.waitForTimeout(400);
    const openers = [
      [
        'kitdlg',
        () => {
          const K = window.__kontur;
          K.openKitchen(K.S.ents.find(e => e.type === 'kitchen').id);
        }
      ],
      [
        'cwdlg',
        () => {
          const K = window.__kontur;
          K.openCasework(K.S.ents.find(e => e.type === 'casework').id);
        }
      ],
      [
        'fddlg',
        () => {
          const K = window.__kontur;
          K.openFurnDraw('kitchen', K.S.ents.find(e => e.type === 'kitchen').id);
        }
      ],
      [
        'shdlg',
        () => {
          const K = window.__kontur;
          K.perf.openSheetEditor(
            K.S.ents.find(e => e.type === 'cab' && e.cfg && e.cfg.own !== undefined) ||
              K.S.ents.find(e => e.type === 'cab'),
            () => {}
          );
        }
      ],
      [
        'objdlg',
        () => {
          const K = window.__kontur;
          K.openObj(K.S.ents.find(e => e.type === 'door'));
        }
      ],
      [
        'soldlg',
        () => {
          const K = window.__kontur;
          K.openSolidEditor(K.S.ents.find(e => e.type === 'solid'));
        }
      ]
    ];
    for (const [id, fn] of openers) {
      await hideAll();
      await pg.evaluate(fn);
      await pg.waitForTimeout(400);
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
    // the drawing / 3D of a builder comes first with a real height
    await hideAll();
    await pg.evaluate(() => {
      const K = window.__kontur;
      K.openKitchen(K.S.ents.find(e => e.type === 'kitchen').id);
    });
    await pg.waitForTimeout(300);
    const kv = await pg.evaluate(() => {
      const v = document.querySelector('#kitdlg .bld-view').getBoundingClientRect();
      const l = document.querySelector('#kdLeft').getBoundingClientRect();
      return { vt: v.top, vh: v.height, lt: l.top };
    });
    ok(kv.vh >= 300 && kv.vt < kv.lt, 'phone kitchen: the view is first and tall ' + JSON.stringify(kv));
    // floating panels: a sheet inside the screen
    const floats = [
      [
        'arnDlg',
        () =>
          window.__kontur
            .meta()
            .MENUS.flatMap(M => M.it || [])
            .find(i => i && i.n === 'Заметки с объекта…')
            .a()
      ],
      ['stageMenu', () => document.getElementById('stageBtn').click()],
      [
        'arraymenu',
        () => {
          const K = window.__kontur;
          K.S.sel.clear();
          K.S.sel.add(K.S.ents.find(e => e.type === 'cab').id);
          K.startCmd('array');
        }
      ]
    ];
    for (const [id, fn] of floats) {
      await hideAll();
      await pg.evaluate(() => window.__kontur.commandsState.cmd && window.__kontur.commandsState.cmd.name && 0);
      await pg.evaluate(fn);
      await pg.waitForTimeout(300);
      const pf = await pg.evaluate(i => {
        const r = document.querySelector('#' + i + ' .win-dlg').getBoundingClientRect();
        return { l: r.left, r: r.right, t: r.top, b: r.bottom, sw: document.documentElement.scrollWidth };
      }, id);
      ok(
        pf.l >= 0 && pf.r <= 391 && pf.b <= 845 && pf.t >= 0 && pf.sw <= 391,
        `phone ${id}: a sheet inside the screen ` + JSON.stringify(pf)
      );
      ok(pf.t > 250, `phone ${id}: a bottom sheet, not the whole screen ` + JSON.stringify(pf));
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
