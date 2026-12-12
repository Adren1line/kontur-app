// dp1, in a real browser (playwright): the drawing and editing tools stand in the upper row of the status bar (two rows, one frame) in every section,
// tab and stage; the lower row keeps its labels and their order; a button starts its command and is lit; a narrow window scrolls the row, it does not wrap;
// the floating panel has no tool row any more; the field is shorter by the row. Pictures tests/out/dp1-*.png. @timeout 600
(async () => {
  try {
    const K = require('../fu2-kit.js');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    K.PRE = 'dp1';
    const H = await K.start();
    try {
      const pg = await H.open(1300, 850);
      const names = () =>
        pg.evaluate(() =>
          [...document.querySelectorAll('#status #sceneTools .tool')].map(b => b.dataset.c + ':' + (b.getClientRects().length ? 1 : 0))
        );
      const first = await names();
      for (const c of ['line', 'pline', 'rect', 'circle', 'arc', 'hatch', 'text', 'dim', 'note', 'move', 'copy', 'rotate', 'mirror', 'scale', 'trimx', 'fillet', 'array', 'erase'])
        ok(first.includes(c + ':1'), 'the tool is in the row and visible: ' + c);
      // one source: every tool of the palette of «Черчение» is in the row
      ok(await pg.evaluate(() => {
        window.__kontur.setWS('draft');
        const pal = [...document.querySelectorAll('#tools .tool[data-c]')].map(b => b.dataset.c);
        const row = [...document.querySelectorAll('#status #sceneTools .tool')].map(b => b.dataset.c);
        window.__kontur.setWS('arch');
        return pal.length > 10 && pal.every(t => row.includes(t));
      }), 'the row holds the tools of «Черчение»');
      // the labels of the lower row, in their order
      const labels = await pg.evaluate(() => [...document.querySelectorAll('#status #smodes .mode, #status #views button')].map(b => b.textContent.replace(/\s+/g, ' ').trim()));
      ok(labels[0].startsWith('Сетка') && labels[1].startsWith('Шаг') && labels[2].startsWith('Орто') && labels.includes('Привязка F3') | labels.some(l => l.startsWith('Привязка')), 'the modes');
      ok(labels.slice(-4).join('|') === 'План|План + 3D|3D|Спецификация', 'the views at the end');
      // two rows in one frame: the row above the modes
      const g = await pg.evaluate(() => {
        const r = s => document.querySelector(s).getBoundingClientRect();
        return { st: r('#status'), row: r('#toolsWrap'), md: r('#smodes'), stage: r('#stage'), dock: r('#dock'), floatRow: !!document.querySelector('#dock #toolsWrap, #dock #sceneTools') };
      });
      ok(g.row.bottom <= g.md.top + 1 && g.row.top >= g.st.top, 'the tool row is above the modes inside the bar');
      ok(g.st.height > 40, 'the bar is two rows high');
      ok(!g.floatRow, 'the floating panel has no tool row');
      ok(g.stage.bottom <= g.st.top + 40 && g.stage.bottom <= window_h(850) - 30, 'the field is shorter by the row');
      ok(g.dock.bottom <= g.st.top + 1, 'the floating panel stands above the bar');
      await H.shot(pg, 'after-full');
      // other sections, a tab of the model sheet, the stage «Демонтаж»
      for (const ws of ['elec', 'plumb', 'hvac', 'draft']) {
        await pg.evaluate(w => window.__kontur.setWS(w), ws);
        await pg.waitForTimeout(150);
        const n = await names();
        ok(n.join() === first.join(), 'the same row in the section ' + ws);
      }
      await pg.evaluate(() => {
        const k = window.__kontur;
        const st = (k.S.x.stages = k.S.x.stages || { list: [], cur: null, nid: 1, model: null, modelAs: null });
        st.list.push({ id: 'dm1', n: 'Демонтаж', scale: 100, layers: {}, dimL: {}, common: true, hide: [] });
        st.cur = 'dm1';
        k.setWS('arch');
      });
      await pg.waitForTimeout(200);
      ok((await names()).join() === first.join(), 'the same row in the stage «Демонтаж»');
      await pg.evaluate(() => (window.__kontur.S.x.stages.cur = null));
      // the command: the line starts, the button is lit, Esc ends
      await pg.click('#status .tool[data-c="line"]');
      ok(await pg.evaluate(() => window.__kontur.commandsState.cmd && window.__kontur.commandsState.cmd.name === 'line'), 'the line command started');
      ok(await pg.evaluate(() => document.querySelector('#status .tool[data-c="line"]').classList.contains('on')), 'the button is lit');
      await pg.keyboard.press('Escape');
      await pg.waitForTimeout(200);
      ok(await pg.evaluate(() => !document.querySelector('#status .tool.on')), 'nothing is lit after Esc');
      // tooltips: a name
      ok(await pg.evaluate(() => [...document.querySelectorAll('#status #sceneTools .tool')].every(b => b.title)), 'every button has a hint');
      // a narrow window: scroll, no wrap
      const pn = await H.open(900, 700);
      const nr = await pn.evaluate(() => {
        const w = document.querySelector('#toolsWrap'),
          s = document.querySelector('#sceneTools');
        const tops = new Set([...s.querySelectorAll('.tool')].map(b => Math.round(b.getBoundingClientRect().top)));
        return { h: w.getBoundingClientRect().height, scroll: s.scrollWidth > s.clientWidth + 5, tops: tops.size, st: document.querySelector('#status').getBoundingClientRect().width, vw: innerWidth };
      });
      ok(nr.scroll, 'the row scrolls in a narrow window');
      ok(nr.tops === 1, 'the row does not wrap');
      ok(nr.st <= nr.vw, 'the bar fits the window');
      await H.shot(pn, 'narrow');
      // the phone keeps the row in the bottom panel
      const ph = await H.open(390, 800);
      ok(await ph.evaluate(() => !!document.querySelector('#dock #toolsWrap #sceneTools .tool[data-c="move"]')), 'the phone keeps the row in the bottom panel');
      ok(pg.__errs.length + pn.__errs.length + ph.__errs.length === 0, 'no page errors: ' + [...pg.__errs, ...pn.__errs, ...ph.__errs].join(';'));
    } finally {
      await H.close();
    }
    console.log('ALL OK');
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
  function window_h(h) {
    return h;
  }
})();
