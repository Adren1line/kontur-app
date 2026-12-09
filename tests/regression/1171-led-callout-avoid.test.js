// lb1: the callout of a LED strip keeps off the captions of every type that has the hook labelBox (the casework section caption
// «С1 · 600», the niche caption, the callout of the second strip); the callout is the first free place; without neighbours it is
// the same place as before; with no free place — the place with the least overlap.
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
    const put = x => ((x.id = S.nextId++), S.ents.push(x), x);
    // a free strip: the first place (middle of the segment, right, above by 26 px)
    const alone = put({ type: 'ledline', segs: [[[1000, 500, 2200], [3000, 500, 2200]]], wpm: 9.6, volt: 24, prof: 'surf', ct: 3000, psu: 'local', ctl: 'sw', layer: 'Освещение' });
    documentState.docVer++; // the callouts are kept for a version of the document (lw1)
    const A = ledCallout(alone);
    ok(A && A.sx === 1 && A.sy === -1 && Math.abs(A.ey - (A.s.y - 26)) < 1e-6, 'no neighbours: the first place as before ' + JSON.stringify([A && A.sx, A && A.sy, A && A.ey]));
    S.ents.length = 0;
    // a wardrobe with a caption and a strip under it (the callout must leave the caption «С1 · 600» and the strip beside it)
    const cw = cwCreate([{ a: P(2500, 300), b: P(4300, 300) }], 'wardrobe', put);
    cw.z = 1400;
    const l2 = put({ type: 'ledline', src: cw.id, mode: 'top', wpm: 14.4, volt: 24, ct: 4000, prof: 'rec', psu: 'local', ctl: 'sw', layer: 'Освещение' });
    const l3 = put({ type: 'ledline', segs: [[[900, 2600, 2200], [3600, 2600, 2200]]], wpm: 9.6, volt: 12, ct: 2700, prof: 'corner', psu: 'local', ctl: 'sw', layer: 'Освещение' });
    // a niche with its strip (the niche caption is one of the captions)
    const wall = put({ type: 'wall', a: P(0, 0), b: P(5000, 0), th: 150, h: 2700, z: 0, wt: S.wtypes[0].id, layer: 'Стены' });
    const nic = put({ type: 'wniche', host: wall.id, side: 1, t: 1000, w: 700, h: 1000, z: 900, d: 90, fin: { k: 'tile' }, shelves: { n: 2, mat: 'glass' }, layer: 'Стены' });
    const l1 = put({ type: 'ledline', src: nic.id, mode: 'shelves', wpm: 9.6, volt: 24, ct: 3000, prof: 'surf', psu: 'local', ctl: 'sw', layer: 'Освещение' });
    documentState.docVer++;
    const capW = XT.casework.labelBox(cw);
    ok(capW.length >= 1, 'the wardrobe has its caption boxes: ' + JSON.stringify(capW));
    const nb = XT.wniche.labelBox(nic);
    ok(nb, 'the niche has its caption box');
    const L1 = ledCallout(l1),
      L2 = ledCallout(l2),
      L3 = ledCallout(l3);
    ok(L1 && L2 && L3, 'all three callouts exist');
    for (const b of capW) ok(!ov(L1.box, b), 'niche strip callout keeps off the wardrobe caption: ' + JSON.stringify([L1.box, b]));
    ok(!ov(L1.box, nb), 'niche strip callout keeps off the niche caption: ' + JSON.stringify([L1.box, nb]));
    for (const b of capW) ok(!ov(L2.box, b), 'wardrobe strip callout keeps off the wardrobe caption: ' + JSON.stringify([L2.box, b]));
    ok(!ov(L2.box, L1.box) && !ov(L3.box, L1.box) && !ov(L3.box, L2.box), 'the callouts of the strips do not overlap each other');
    ok(XT.ledline.labelBox(l3) && Math.abs(XT.ledline.labelBox(l3).x0 - L3.box.x0) < 1e-9, 'the strip labelBox is its callout box');
    // the hook: a caption of the type that is not on the plan (the view is too far) is not drawn, so it is not kept off
    view.k = 0.01;
    documentState.docVer++;
    ok(XT.casework.labelBox(cw).length === 0 && XT.ledline.labelBox(l3) === null, 'far view: no captions drawn, no boxes');
    view.k = 0.5;
    // a caption lies exactly on the first place of a free strip: the callout moves to another place
    const l4 = put({ type: 'ledline', segs: [[[1000, 4000, 2200], [3000, 4000, 2200]]], wpm: 9.6, volt: 24, prof: 'surf', ct: 3000, psu: 'local', ctl: 'sw', layer: 'Освещение' });
    const F0 = ledCallout(l4);
    const savedCw = XT.casework.labelBox;
    XT.casework.labelBox = () => [F0.box];
    documentState.docVer++;
    let F1 = null;
    try {
      F1 = ledCallout(l4);
    } finally {
      XT.casework.labelBox = savedCw;
      documentState.docVer++;
    }
    ok(F1 && !(F1.sx === F0.sx && F1.sy === F0.sy && F1.ey === F0.ey), 'the first place is taken by a caption: the callout moves ' + JSON.stringify([F0.sx, F0.sy, F1 && F1.sx, F1 && F1.sy]));
    ok(!ov(F1.box, F0.box), 'the moved callout does not cover the caption');
    // no free place: every candidate is covered by a box of a caption — the least overlap is chosen, the callout is still there
    const saved = XT.casework.labelBox;
    XT.casework.labelBox = () => [{ x0: -1e6, y0: -1e6, x1: 1e6, y1: 1e6 }];
    documentState.docVer++;
    let F = null;
    try {
      F = ledCallout(l2);
    } finally {
      XT.casework.labelBox = saved;
    }
    ok(F && F.box && F.box.x1 > F.box.x0, 'no free place: the callout with the least overlap is returned');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
