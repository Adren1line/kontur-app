// fl11: the LED strip on the drawing — thick coloured dash-dot line (a pen of 0.5 mm on a sheet), ticks across both ends,
// the feed point (start / end / middle / by hand) with its sign, a snap port, the 3D marker, the visibility «led», the ведомость column.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    const e = { id: newId(), type: 'ledline', segs: [[[1000, 500, 2200], [3000, 500, 2200]], [[3000, 500, 2200], [3000, 1500, 2200]]], wpm: 9.6, volt: 24, prof: 'surf', ct: 3000, psu: 'local', ctl: 'sw', layer: 'Освещение' };
    S.ents.push(e);
    documentState.docVer++;
    // primitives: pen, style, ticks at the ends of every segment
    const G = ledGlyph(e, 0.1);
    ok(G.col.toLowerCase() === '#ff8a00' && G.pen >= 3 && G.dash.length >= 4 && /^#/.test(G.col), 'pen / dash-dot / colour: ' + JSON.stringify([G.pen, G.dash, G.col]));
    ok(G.ticks.length === 4, 'ticks at the ends of both segments: ' + G.ticks.length);
    const t = G.ticks[0];
    ok(Math.abs(t.a.x - 1000) < 1e-6 && Math.abs(t.b.x - 1000) < 1e-6 && Math.abs(Math.abs(t.b.y - t.a.y) - 100) < 1e-6, 'tick across the strip, 10 px: ' + JSON.stringify(t));
    // the feed point: default start (as before), end, middle, by hand
    let F = ledFeed(e);
    ok(F.feed === 'start' && F.p.x === 1000 && F.p.y === 500 && F.z === 2200, 'start by default');
    ok(G.feed && Math.abs(G.feed.p.x - 1000) < 1e-9, 'sign of the feed at the start');
    ok(G.feed.arrow.a.x < 1000 && G.feed.arrow.b.x < 1000, 'the arrow comes from outside into the strip');
    e.feed = 'end';
    F = ledFeed(e);
    ok(F.p.x === 3000 && F.p.y === 1500, 'end: ' + JSON.stringify(F.p));
    e.feed = 'mid';
    F = ledFeed(e);
    ok(F.p.x === 2500 && F.p.y === 500, 'middle of the length (3 m): ' + JSON.stringify(F.p));
    e.feed = 'pt';
    e.feedPt = { x: 2000, y: 900 };
    F = ledFeed(e);
    ok(Math.abs(F.p.x - 2000) < 1e-6 && Math.abs(F.p.y - 500) < 1e-6, 'by hand: the nearest point of the strip: ' + JSON.stringify(F.p));
    ok(/точка вручную · X 2[  ]?000, Y 500, Z 2200 мм/.test(ledFeedText(e).replace(/\s/g, ' ')), 'text with coordinates: ' + ledFeedText(e));
    // port: a snap point
    const ports = snapHooks.ports(P(2000, 520), 60).filter(q => /подвод/.test(q.n));
    ok(ports.length === 1 && ports[0].z === 2200, 'the feed point is a snap port');
    ok(snapHooks.ports(P(2000, 2520), 60).filter(q => /подвод/.test(q.n)).length === 0, 'no port far away');
    // the low-voltage plan takes the cable from the feed point
    e.feed = 'end';
    documentState.docVer++;
    ok(XT.ledline.lvLoad(e).p.y === 1500, 'the load is at the feed point');
    // the panel offers the property
    ok(/Подвод питания/.test(XT.ledline.panel(e)), 'property in the panel');
    // 3D: the marker
    ok(XT.ledline.k3(e).length >= 4 && JSON.stringify(XT.ledline.k3(e)).includes('end'), 'the 3D key knows the feed');
    // visibility: the overlay «led» is in the group of the engineering captions, three states
    const ov = OVERLAYS.find(o => o.id === 'led');
    ok(ov && ov.group === 'eng', 'overlay led in «Подписи инженерии»');
    // the ведомость: the column and the text of the feed
    ok(ledInfo(e).feed.startsWith('конец'), 'info: ' + ledInfo(e).feed);
    e.feed = 'start';
    S.ents.length = 0;
    S.ents.push(e);
    documentState.docVer++;
    const v = vedAdd('el-led');
    vedCompute(v);
    const rows = vedRows('el-led');
    ok(rows.some(r => r.kind === 'Лента, длина' && /начало · X 1/.test(r.feed)), 'ведомость: feed column ' + JSON.stringify(rows.map(r => r.feed)));
    ok(vedSourceById('el-led').cols.some(c => c.key === 'feed' && c.title === 'Подвод питания'), 'column title');
    // the sheet / DXF: the callout in paper mm (4 px = 1 mm; cap height = 0.7 em): first line >= 2.5 mm, second >= 1.8 mm; the pen 0.5 mm
    S.ents.length = 0;
    S.ents.push({ ...e, segs: [[[1000, 500, 2200], [3000, 500, 2200]]] });
    documentState.docVer++;
    const cad = planCad({ scale: 25 });
    const tx = cad.ents.filter(x => x.t === 'text' && /^(LED|подвод)/.test(x.s));
    const l1 = tx.find(x => /^LED/.test(x.s)),
      l2 = tx.find(x => /^подвод/.test(x.s));
    ok(l1 && l1.h / 25 >= 2.5 && l2 && l2.h / 25 >= 1.8, 'paper height of the callout lines: ' + JSON.stringify([l1 && l1.h / 25, l2 && l2.h / 25]));
    const ln = cad.ents.filter(x => (x.t === 'line' || x.t === 'pline') && x.lw >= 50);
    ok(ln.length, 'the strip pen is 0.5 mm in the plan export: ' + JSON.stringify(cad.ents.filter(x => x.lt).slice(0, 2)));
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
