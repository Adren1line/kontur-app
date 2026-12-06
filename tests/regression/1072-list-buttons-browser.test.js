// fu2, in a real browser (playwright): one rule for the buttons of lists and drop-down menus (docs/UI-LAYOUT.md). For every button of the
// list below (the glyph buttons «▾ ▴ ‹ › ⋮» and the buttons with a caret «▾» after the label), at 1366, 1100 and 390 px, with the bottom panel
// expanded and collapsed: (1) the ink of the glyph is in the middle of its zone, ±1 px both ways; (2) the caret after a label is on the line
// of the label (the centre of the caret and of the label differ by ≤ 1 px) and in the middle of the button; (3) the buttons of one row stand on
// one line, ±1 px; (4) the first and the last control of a panel have equal margins at the left and at the right, ±1 px (the chips of the header,
// the bottom panel, the bar over the field); (5) the glyph buttons of the header chips have one zone width. The ink is measured by the canvas
// (actualBoundingBox) from the real font. Pictures tests/out/fu2-dd-<width>-<state>.png. @timeout 600
(async () => {
  try {
    const K = require('../fu2-kit.js');
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const H = await K.start();
    const AUDIT = `(() => {
 const GL = new Set(['▾','▴','▸','▼','▲','›','‹','⋮']);
 const SEL = '#lvDn,#lvUp,#bIss,#bCat,#bCatMore,#stgMore,#bModes,#modesMore,#lcName,#lcMore,#wsBtn,#v3bar .lswbtn,#v3bar .v3g,#fbpBtn,#sideTog,#dockTog,#dockCur,#dockMore,#bOs,#toolsHs .hs-a,#toolsWrap .hs-a,#tabsWrap .hs-a,.win-more,.mbmore';
 const vis = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 1 && r.height > 1 && c.visibility !== 'hidden' && c.display !== 'none' && c.opacity !== '0' && !e.closest('[hidden]'); };
 const cv = document.createElement('canvas').getContext('2d');
 // ink box of the text of a node (page coordinates)
 const ink = (el, tn) => {
   const cs = getComputedStyle(el); cv.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
   const txt = tn.textContent; const m = cv.measureText(txt);
   const rg = document.createRange(); rg.selectNodeContents(tn); const r = rg.getBoundingClientRect();
   const base = r.top + m.fontBoundingBoxAscent;
   return { cx: r.left + (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, cy: base + (m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2, w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, rect: r };
 };
 const items = [];
 const seen = new Set();
 const add = (el, kind) => { if (seen.has(el) || !vis(el)) return; seen.add(el); const r = el.getBoundingClientRect(); const o = { id: el.id || el.className, kind, w: +r.width.toFixed(1), h: +r.height.toFixed(1), x: +r.left.toFixed(1), y: +r.top.toFixed(1), cy: +(r.top + r.height / 2).toFixed(1), cx: +(r.left + r.width / 2).toFixed(1) };
   const tx = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim());
   if (kind === 'glyph' && tx.length === 1) { const i = ink(el, tx[0]); o.dx = +(i.cx - o.cx).toFixed(1); o.dy = +(i.cy - o.cy).toFixed(1); }
   // caret next to a label: vertical centre of the caret ink against the centre of the button and of the label
   const car = el.querySelector(':scope > i.car, :scope > .car');
   if (car && vis(car)) { const ct = [...car.childNodes].find(n => n.nodeType === 3); if (ct) { const i = ink(car, ct); o.carDy = +(i.cy - o.cy).toFixed(1); o.carR = +(r.right - (i.cx + i.w / 2)).toFixed(1); }
     const lab = tx[0]; if (lab) { const i2 = ink(el, lab); o.labDy = +(i2.cy - o.cy).toFixed(1); o.labCarDy = +(((car.getBoundingClientRect().top + car.getBoundingClientRect().height / 2)) - (i2.rect.top + i2.rect.height / 2)).toFixed(1); } }
   items.push(o); };
 document.querySelectorAll(SEL).forEach(el => { const t = el.textContent.trim(); add(el, GL.has(t) ? 'glyph' : 'label'); });
 // rows: elements of the same parent chip on one line
 const rows = [];
 const rowRoots = ['#lvseg', '#stgChip', '#hModes', '#layerChip', '#catChip', '#v3bar', '#dockBar'];
 for (const sel of rowRoots) { const root = document.querySelector(sel); if (!root || !vis(root)) continue;
   const els = [...root.querySelectorAll(SEL)].filter(vis).concat(root.matches(SEL) ? [root] : []);
   const cys = els.map(e => { const r = e.getBoundingClientRect(); return { id: e.id || e.className, cy: +(r.top + r.height / 2).toFixed(1), top: +r.top.toFixed(1) }; });
   rows.push({ root: sel, cys }); }
 // panels: margins of first / last control
 const panels = [];
 for (const sel of ['#v3bar', '#dockBar', '#lvseg', '#stgChip', '#hModes', '#layerChip', '#catChip']) { const p = document.querySelector(sel); if (!p || !vis(p)) continue;
   const pr = p.getBoundingClientRect(); const kids = [...p.children].filter(vis).filter(k => !k.matches('.hs-a,#tabsWrap,#dockKb'));
   if (!kids.length) continue; const rs = kids.map(k => k.getBoundingClientRect()); const L = Math.min(...rs.map(r => r.left)) - pr.left, R = pr.right - Math.max(...rs.map(r => r.right));
   panels.push({ sel, L: +L.toFixed(1), R: +R.toFixed(1), d: +(L - R).toFixed(1) }); }
 return { items, rows, panels };
})()`;
    for (const [W, HH] of [[1366, 800], [1100, 800], [390, 800]]) {
      const pg = await H.open(W, HH);
      await pg.evaluate(() => {
        window.__kontur.sample('villa');
        window.__kontur.setView('plan');
      });
      await pg.waitForTimeout(2500);
      for (const st of ['expanded', 'collapsed']) {
        await pg.evaluate(s => {
          const d = document.querySelector('#dock');
          if ((s === 'collapsed') !== d.classList.contains('collapsed')) document.querySelector('#dockTog').click();
        }, st);
        await pg.waitForTimeout(1200);
        const r = await pg.evaluate(AUDIT);
        await H.shot(pg, `dd-${W}-${st}`);
        if (!K.CHECK) continue;
        const tag = `${W} ${st}`;
        ok(r.items.length >= 8, tag + ': the buttons are found: ' + r.items.length);
        for (const i of r.items) {
          if (i.kind === 'glyph' && i.dx !== undefined) ok(Math.abs(i.dx) <= 1 && Math.abs(i.dy) <= 1, `${tag}: the glyph of ${i.id} is off the centre of its zone by ${i.dx}, ${i.dy}`);
          if (i.carDy !== undefined) ok(Math.abs(i.carDy) <= 1, `${tag}: the caret of ${i.id} is off the middle of the button by ${i.carDy}`);
          if (i.labCarDy !== undefined) ok(Math.abs(i.labCarDy) <= 1, `${tag}: the caret of ${i.id} is not on the line of the label (${i.labCarDy})`);
        }
        for (const w of r.rows) {
          const ys = w.cys.map(c => c.cy);
          if (ys.length > 1) ok(Math.max(...ys) - Math.min(...ys) <= 1, `${tag}: the buttons of ${w.root} are not on one line: ${JSON.stringify(w.cys)}`);
        }
        for (const p of r.panels) ok(Math.abs(p.d) <= 1, `${tag}: the margins of ${p.sel} differ: left ${p.L}, right ${p.R}`);
        const zones = r.items.filter(i => ['bCatMore', 'stgMore', 'modesMore', 'lcMore', 'lvDn', 'lvUp'].includes(i.id));
        if (W > 500) ok(zones.length >= 2 && Math.max(...zones.map(z => z.w)) - Math.min(...zones.map(z => z.w)) <= 1, `${tag}: the zones of the glyph buttons differ: ${JSON.stringify(zones.map(z => [z.id, z.w]))}`);
      }
      if (K.CHECK) ok(pg.__errs.length === 0, 'page errors: ' + pg.__errs.join('; '));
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
