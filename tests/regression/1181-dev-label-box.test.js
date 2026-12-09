// lw1: the group caption of a device is one descriptor (devTagSpec): devTag draws it, XT.dev.labelBox measures it; the LED callout keeps
// off the caption of a socket; the callouts of all strips are calculated once per frame (the cache by the version of the document and
// the screen of the plan).
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    ensureGroup(4);
    view.k = 0.5;
    const ov = (a, b) => !(a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0);
    const put = x => ((x.id = S.nextId++), S.ents.push(x), x);
    const sock = put({ type: 'dev', kind: 'sock1', p: P(3000, 1500), rot: 0, group: 4, layer: 'Электрика' });
    const sw = put({ type: 'dev', kind: 'sw1', p: P(1000, 2000), rot: 0, group: 4, layer: 'Электрика' });
    const lamp = put({ type: 'dev', kind: 'lspot', p: P(2000, 2000), rot: 0, group: 4, layer: 'Электрика' });
    const nog = put({ type: 'dev', kind: 'sock1', p: P(5000, 2000), rot: 0, layer: 'Электрика' });
    documentState.docVer++;
    // the descriptor: text, point, font, align; the box is measured from it
    for (const d of [sock, sw, lamp]) {
      const T = devTagSpec(d);
      ok(T && T.t === '4' && T.align === 'center' && T.base === 'middle' && /^600 \d+(\.\d+)?px/.test(T.font), 'descriptor of ' + d.kind + ': ' + JSON.stringify(T));
      const B = XT.dev.labelBox(d);
      const C = captionBox(T.t, T.s, T.font, T.align, T.base);
      ok(B && ['x0', 'y0', 'x1', 'y1'].every(k => Math.abs(B[k] - C[k]) < 1e-9), 'labelBox of ' + d.kind + ' is the box of the descriptor');
      ok(Math.abs((B.x0 + B.x1) / 2 - T.s.x) < 1e-6, 'the caption is centred on its point');
    }
    // the point by the kind (as it was drawn): a socket to the right and up, a switch to the left
    const r = devR();
    ok(Math.abs(devTagSpec(sock).p.x - (3000 + 1.15 * r)) < 1e-6, 'socket: 1.15 r to the right: ' + JSON.stringify(devTagSpec(sock).p));
    ok(Math.abs(devTagSpec(sw).p.x - (1000 - 1.0 * r)) < 1e-6, 'switch: 1 r to the left');
    // no caption: no group, a symbol that is too small
    ok(devTagSpec(nog) === null && XT.dev.labelBox(nog) === null, 'a device with no group has no caption');
    view.k = 0.01;
    ok(devTagSpec(sock) === null && XT.dev.labelBox(sock) === null, 'far view: no caption, no box');
    view.k = 0.5;
    // the drawing writes the text of the descriptor at its point (the same font, align, baseline)
    const calls = [];
    const orig = ctx.fillText;
    ctx.fillText = function (t, x, y) {
      calls.push({ t, x, y, font: ctx.font, a: ctx.textAlign, b: ctx.textBaseline });
      return orig.apply(this, arguments);
    };
    try {
      ctx.save();
      devTag(sock, '#f00');
      ctx.restore();
    } finally {
      ctx.fillText = orig;
    }
    const T = devTagSpec(sock);
    ok(calls.length === 1 && calls[0].t === '4' && Math.abs(calls[0].x - T.s.x) < 1e-6 && Math.abs(calls[0].y - T.s.y) < 1e-6 && calls[0].a === 'center' && calls[0].b === 'middle', 'devTag draws the descriptor: ' + JSON.stringify(calls));
    // the callout of a strip keeps off the caption of the socket: the strip runs through the first place of its callout
    const led = put({ type: 'ledline', segs: [[[1000, 500, 2200], [5000, 500, 2200]]], wpm: 9.6, volt: 24, prof: 'surf', ct: 3000, psu: 'local', ctl: 'sw', layer: 'Освещение' });
    documentState.docVer++;
    const L0 = ledCallout(led);
    // a socket under that first place: its caption lies on the callout, so the callout moves
    const hit = put({ type: 'dev', kind: 'sock1', p: P(2988, 604), rot: 0, group: 4, layer: 'Электрика' });
    documentState.docVer++;
    const cap = XT.dev.labelBox(hit);
    ok(L0 && cap && ov(L0.box, cap), 'the first place of the callout is under the caption of the socket (the test is meaningful): ' + JSON.stringify([L0 && L0.box, cap]));
    const L1 = ledCallout(led);
    ok(L1 && !ov(L1.box, cap), 'the callout keeps off the caption of the socket: ' + JSON.stringify([L1 && L1.box, cap]));
    // the cache: one calculation for all the callouts of the frame (any number of strips and of calls), a new one after a change or a move of the view
    const led2 = put({ type: 'ledline', segs: [[[1000, 2600, 2200], [3000, 2600, 2200]]], wpm: 9.6, volt: 24, prof: 'surf', ct: 3000, psu: 'local', ctl: 'sw', layer: 'Освещение' });
    documentState.docVer++;
    const c0 = LC.calc;
    for (let i = 0; i < 5; i++) {
      ledCallout(led);
      ledCallout(led2);
      XT.ledline.labelBox(led);
    }
    ok(LC.calc === c0 + 1, 'one calculation per frame for 15 calls: ' + (LC.calc - c0));
    documentState.docVer++;
    ledCallout(led);
    ledCallout(led2);
    ok(LC.calc === c0 + 2, 'a change of the document: a new calculation');
    const vx = view.x;
    view.x += 700;
    ledCallout(led);
    ok(LC.calc === c0 + 3, 'a pan of the view: a new calculation');
    view.x = vx;
    const vk = view.k;
    view.k = 0.4;
    ledCallout(led);
    ok(LC.calc === c0 + 4, 'a new scale: a new calculation');
    view.k = vk;
    ledCallout(led);
    ledCallout(led2);
    ok(LC.calc === c0 + 5, 'back to the first screen: calculated again once');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
