// Text contrast of the frame: at least 4.5:1 for the listed selectors in the five themes (Студия, Калька, Тёмная, Графит, Светлая).
// The list is the places where the muted colour and the accent are used for text: captions of the plaques, the project name, tabs of
// the sheets, the mode strip with its hints, the log, the counters, captions of the palette groups, the right panel (names of the
// fields, group headings, hints), the labels and table heads of the inner windows, the badges of the catalogue.
// The picture of the worst theme: tests/out/contrast-<theme>.png.
(async () => {
  try {
    const path = require('path');
    const A = require(path.join(__dirname, '..', '..', 'tests', 'browser', 'ui-audit.js'));
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const FRAME = [
      '#top .file',
      '#top .cap',
      '#hr1 .cap',
      '#bIss .cnt',
      '#lvName',
      '#stageBtn',
      '#modeVal',
      '#lcText',
      '#mbar button',
      '#wsPlaque .wsbtn',
      '#tools .tcap',
      '#v3bar .fbp > button',
      '#tabs button',
      '#tabs button.on',
      '#dock .dsh',
      '#dockCur',
      '#hist div',
      '#coords',
      '#prompt',
      '#status .mode',
      '#status .mode .fk',
      '#status #views button',
      '#bOs',
      '#rotw button',
      '#hideBadge'
    ];
    const SIDE = ['#side .sech', '#side dt', '#side .hd', '#side .fl', '#side .hint', '#side summary', '#side .stabs button', '#side label', '#side .btn'];
    const WIN = ['.win-dlg .win-sub', '.win-dlg .hint', '.win-dlg th', '.win-dlg label', '.win-dlg .cnt', '.win-dlg .on', '.win-dlg .btn', '.win-tabs button', '.win-dlg .cm', '.win-dlg .warn', '.win-dlg .ok', '.win-dlg .bad'];
    const strip = l => l.map(s => (/^(#coords|#prompt)$/.test(s) ? s : s)).map(s => s + ':not(:disabled):not([disabled])');
    await A.start();
    const worst = {};
    try {
      for (const th of A.THEMES) {
        const pg = await A.open(1440, 900, { theme: th });
        await pg.evaluate(() => {
          const K = window.__kontur,
            e = K.S.ents.find(x => x.type === 'wall');
          K.selectAndShow(e.id);
          if (document.getElementById('app').classList.contains('sidehide')) document.getElementById('sideTog').click();
        });
        await pg.waitForTimeout(500);
        let res = await pg.evaluate(A.pageContrast, strip(FRAME).concat(strip(SIDE)));
        for (const wn of ['openCatalog', 'openWT', 'openViews']) {
          await pg.evaluate(f => window.__kontur[f](), wn);
          await pg.waitForTimeout(700);
          res = res.concat(await pg.evaluate(A.pageContrast, strip(WIN)));
          await pg.evaluate(() => document.querySelectorAll('.modal').forEach(m => (m.hidden = true)));
        }
        const bad = res.filter(x => x.ratio < 4.5);
        console.log(th, 'checked', res.length, 'selectors, worst', Math.min(...res.map(x => x.ratio)));
        worst[th] = bad;
        if (bad.length) await pg.screenshot({ path: path.join(A.OUT, `contrast-${th}.png`) });
        await pg.context().close();
      }
    } finally {
      await A.stop();
    }
    const all = Object.entries(worst).flatMap(([t, b]) => b.map(x => `${t} ${x.s} «${x.n}» ${x.ratio} ${x.fg}`));
    ok(all.length === 0, 'contrast under 4.5: ' + all.slice(0, 14).join(' | '));
    console.log('ALL OK');
  } catch (e) {
    console.log('ERR', e.stack);
  }
})();
