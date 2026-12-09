// fk5: the kitchen has the hook labelBox: the boxes are the width captions of the base modules that kitDraw draws (one descriptor list kitCaptions);
// a LED strip callout next to the kitchen keeps off them; far view: no captions, no boxes.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    view.k = 0.5;
    const ov = (a, b) => !(a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0);
    const k = addEnt({ type: 'kitchen', runs: [{ a: P(0, 3000), b: P(3600, 3000) }], cfg: kitDefaults(), mods: [], layer: ensureLayer('Мебель') });
    kitAutofill(k);
    const caps = kitCaptions(k);
    const low = kitLayout(k).items.filter(it => it.row === 'low' && it.m.kind !== 'gap' && it.m.kind !== 'wgap');
    ok(caps.length > 0 && caps.length === low.length, 'one caption per base module ' + caps.length + '/' + low.length);
    ok(caps.every((c, i) => c.t === String(+low[i].m.w)), 'the caption is the module width');
    const boxes = XT.kitchen.labelBox(k);
    ok(boxes.length === caps.length, 'labelBox = captions');
    caps.forEach((c, i) => {
      const b = captionBox(c.t, c.s, c.font, c.align, c.base);
      ok(b.x0 === boxes[i].x0 && b.y1 === boxes[i].y1, 'the box is the captionBox of the caption ' + i);
    });
    // what kitDraw draws: the fillText calls
    const calls = [];
    const orig = ctx.fillText;
    ctx.fillText = function (t, x, y) {
      calls.push([t, x, y]);
    };
    try {
      kitDraw(k, '#000', { sel: false }, false);
    } finally {
      ctx.fillText = orig;
    }
    ok(calls.length === caps.length && calls.every((c, i) => c[0] === caps[i].t && Math.abs(c[1] - caps[i].s.x) < 1e-9 && Math.abs(c[2] - caps[i].s.y) < 1e-9), 'kitDraw draws exactly the captions ' + calls.length);
    // a strip beside the kitchen: the callout leaves the captions
    const l = addEnt({ type: 'ledline', segs: [[[200, 2900, 1500], [3400, 2900, 1500]]], wpm: 9.6, volt: 24, prof: 'surf', ct: 3000, psu: 'local', ctl: 'sw', layer: 'Освещение' });
    documentState.docVer++;
    const C = ledCallout(l);
    ok(C, 'callout');
    for (const b of boxes) ok(!ov(C.box, b), 'callout keeps off the module caption ' + JSON.stringify([C.box, b]));
    view.k = 0.01;
    ok(kitCaptions(k).length === 0 && XT.kitchen.labelBox(k).length === 0, 'far view: nothing');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
