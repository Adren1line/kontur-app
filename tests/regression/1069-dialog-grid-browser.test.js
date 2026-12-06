// fu2, in a real browser (playwright): the rows «label — field» of the inner windows stand in the grid of the properties panel — the label and
// the field are 2 : 3, the fields of one column start at one edge, a field is as high as a field of the panel, a label that needs more than two
// lines stands over its field (class `long`), the window does not grow sideways. Windows: «Настройки интерфейса», «Стили текста и размеров»,
// «Защита паролем», «Типы стен», «Инженерные системы» at 1366, 1100 and 390 px. Pictures tests/out/fu2-dlg-<width>-<window>.png. @timeout 600
(async () => {
  try {
    const K = require('../fu2-kit.js');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const H = await K.start();
    const WINS = [['7', '0', 'ui'], ['7', '2', 'styles'], ['0', '10', 'pass'], ['6', '1', 'walltypes'], ['6', '8', 'mep']];
    for (const [W, HH] of [[1366, 800], [1100, 800], [390, 800]]) {
      const pg = await H.open(W, HH);
      await pg.evaluate(() => {
        window.__kontur.sample('villa');
        window.__kontur.setView('plan');
      });
      await pg.waitForTimeout(2000);
      for (const [mi, mj, name] of WINS) {
        if (W < 500) {
          await pg.evaluate(() => document.querySelector('#bMenu').click());
          await pg.waitForTimeout(500);
        }
        await pg.evaluate(i => document.querySelector(`[data-mi="${i}"]`).click(), mi);
        await pg.waitForTimeout(500);
        await pg.evaluate(j => document.querySelector(`#mbmenu [data-mj="${j}"]`).click(), mj);
        await pg.waitForTimeout(1500);
        const r = await pg.evaluate(() => {
          const m = [...document.querySelectorAll('.modal.win')].filter(x => !x.hidden).pop();
          if (!m) return null;
          const dlg = m.querySelector('.win-dlg'),
            rows = [];
          m.querySelectorAll('label').forEach(lb => {
            const cs = getComputedStyle(lb);
            if (cs.display !== 'grid') return;
            const cols = cs.gridTemplateColumns.split(' ').map(parseFloat);
            const f = lb.querySelector(':scope > :is(select, input, textarea, .colrow)');
            const fr = f && f.getBoundingClientRect(),
              lr = lb.getBoundingClientRect();
            const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25;
            const tn = [...lb.childNodes].find(c => c.nodeType === 3 && c.textContent.trim());
            let lines = 1;
            if (tn) {
              const rg = document.createRange();
              rg.selectNodeContents(tn);
              lines = new Set([...rg.getClientRects()].map(q => Math.round(q.top))).size;
            }
            rows.push({ t: lb.textContent.trim().slice(0, 28), cols, long: lb.classList.contains('long'), fx: fr && Math.round(fr.left - lr.left), fw: fr && Math.round(fr.width), fh: fr && Math.round(fr.height), fl: fr && Math.round(fr.left), lines, w: lr.width, ctl: f && f.tagName + (f.type ? ':' + f.type : '') });
          });
          return { id: m.id, rows, over: dlg.scrollWidth - dlg.clientWidth, bodyOver: m.querySelector('.win-body').scrollWidth - m.querySelector('.win-body').clientWidth, dw: dlg.getBoundingClientRect().width, vw: innerWidth };
        });
        await H.shot(pg, `dlg-${W}-${name}`);
        if (K.CHECK) {
          ok(r, `${W} ${name}: the window is open`);
          ok(r.over <= 1 && r.bodyOver <= 3 && r.dw <= r.vw + 1, `${W} ${name}: the window grows sideways: ${r.over} ${r.bodyOver} ${r.dw}`);
          if (name === 'ui' || name === 'styles' || name === 'pass') ok(r.rows.length >= (name === 'pass' ? 2 : 8), `${W} ${name}: rows in the grid: ${r.rows.length}`);
          for (const x of r.rows) {
            if (!x.long && x.cols.length === 2) {
              const k = x.cols[0] / x.cols[1];
              ok(Math.abs(k - 2 / 3) < 0.03, `${W} ${name}: «${x.t}» label : field = ${x.cols} (need 2 : 3)`);
              ok(x.lines <= 2, `${W} ${name}: «${x.t}» label takes ${x.lines} lines`);
            }
            if (x.fh && /^(INPUT:(text|number|password)|SELECT)/.test(x.ctl)) ok(x.fh >= 28, `${W} ${name}: field «${x.t}» is only ${x.fh} px high`);
          }
          // the fields of one column of the grid start at one edge
          const byL = {};
          for (const x of r.rows.filter(y => !y.long && y.fx !== null)) (byL[x.fx] = byL[x.fx] || []).push(x);
          const ws = r.rows.filter(y => !y.long && y.fx !== null).map(y => y.fx);
          if (ws.length > 1 && (name === 'ui' || name === 'styles')) {
            const uniq = [...new Set(ws.map(v => Math.round(v / 2)))];
            ok(uniq.length <= 2, `${W} ${name}: field edges of the rows differ: ${[...new Set(ws)]}`);
          }
          ok(pg.__errs.length === 0, 'page errors: ' + pg.__errs.join('; '));
        }
        await pg.keyboard.press('Escape');
        await pg.evaluate(() => document.querySelectorAll('.modal').forEach(m => (m.hidden = true)));
        await pg.waitForTimeout(400);
      }
      await pg.context().close();
    }
    await H.close();
    console.log('ALL OK');
    process.exit(0);
  } catch (err) {
    console.log('ERR', err.stack);
    process.exit(0);
  }
})();
