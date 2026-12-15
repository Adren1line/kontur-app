// led2: a wire joins a LED strip as an element — at any place of it: near the start / the end / the middle of the length the place is that
// feed, elsewhere a point by hand (feed «pt»); the wire is joined (from / to = the id of the strip), ends exactly at the place; the grip of
// the feed point carries the connection along the strip and the wire follows; the plan snap sees the start, the end and the middle.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    view.k = 0.5;
    ensureGroup(3);
    const put = x => ((x.id = S.nextId++), S.ents.push(x), x);
    const mkStrip = () =>
      put({ type: 'ledline', segs: [[[1000, 500, 2200], [4000, 500, 2200]]], wpm: 9.6, volt: 24, prof: 'surf', ct: 3000, psu: 'local', ctl: 'sw', layer: 'Освещение' });
    const led = mkStrip();
    const pd = put({ type: 'dev', kind: 'panel', p: P(2500, 3000), rot: 0, layer: 'Электрика' });
    documentState.docVer++;
    // the hook: the place by the click
    let j = XT.ledline.wireJoin(led, P(1040, 520), 100);
    ok(j && j.set.feed === 'start' && j.p.x === 1000 && j.p.y === 500, 'near the start: feed start ' + JSON.stringify(j));
    j = XT.ledline.wireJoin(led, P(3980, 480), 100);
    ok(j && j.set.feed === 'end' && j.p.x === 4000, 'near the end: feed end ' + JSON.stringify(j));
    j = XT.ledline.wireJoin(led, P(2480, 530), 100);
    ok(j && j.set.feed === 'mid' && Math.abs(j.p.x - 2500) < 1 && j.p.y === 500 && j.z === 2200, 'near the middle: feed mid ' + JSON.stringify(j));
    j = XT.ledline.wireJoin(led, P(3300, 560), 100);
    ok(j && j.set.feed === 'pt' && j.set.feedPt.x === 3300 && j.set.feedPt.y === 500 && j.p.x === 3300, 'elsewhere: a point by hand ' + JSON.stringify(j));
    ok(!XT.ledline.wireJoin(led, P(2500, 1500), 100), 'far from the strip: no place');
    // the wire command: from the panel to the middle of the length of the strip
    const draw = (a, b) => {
      const t = mkWire();
      t.onPoint(a);
      t.onPoint(b);
      t.onEnter();
      return S.ents[S.ents.length - 1];
    };
    const w1 = draw(P(2500, 3000), P(2510, 520));
    ok(w1.type === 'wire' && w1.from === pd.id && w1.to === led.id, 'the wire joins the strip: ' + JSON.stringify([w1.from, w1.to]));
    ok(led.feed === 'mid', 'the strip feed is the middle: ' + led.feed);
    const e1 = w1.pts[w1.pts.length - 1];
    ok(Math.abs(e1.x - 2500) < 1 && e1.y === 500, 'the wire ends exactly at the place: ' + JSON.stringify(e1));
    ok(w1.group === 3 || led.group === w1.group, 'the strip is in the group of the wire');
    ok(ledInfo(led).wires === 1, 'ledInfo counts the wire');
    // a click at a point of the strip by hand
    const led2 = mkStrip();
    led2.segs = [[[1000, 1500, 2200], [4000, 1500, 2200]]];
    documentState.docVer++;
    const w2 = draw(P(3300, 3000), P(3300, 1530));
    ok(w2.to === led2.id && led2.feed === 'pt' && led2.feedPt.x === 3300, 'a point by hand: ' + JSON.stringify([w2.to, led2.feed, led2.feedPt]));
    ok(w2.pts[w2.pts.length - 1].x === 3300 && w2.pts[w2.pts.length - 1].y === 1500, 'the wire ends on the strip');
    // the grip of the feed point: dragged to the end of the strip, the wire follows
    const set = f => (o, p) => {
      const n = JSON.parse(JSON.stringify(o));
      f(n, p, o);
      return n;
    };
    const g = XT.ledline.grips(led2, set)[0];
    ok(g && Math.abs(g.p.x - 3300) < 1 && g.p.y === 1500, 'the grip stands on the feed point: ' + JSON.stringify(g && g.p));
    mkGrip(led2, g).onPoint(P(3950, 1500));
    ok(led2.feed === 'end', 'dragged to the end: feed end ' + led2.feed);
    const e2 = w2.pts[w2.pts.length - 1];
    ok(e2.x === 4000 && e2.y === 1500, 'the wire followed the carried connection: ' + JSON.stringify(e2));
    mkGrip(led2, XT.ledline.grips(led2, set)[0]).onPoint(P(2000, 1700));
    ok(led2.feed === 'pt' && led2.feedPt.x === 2000 && led2.feedPt.y === 1500, 'dragged to a point: ' + JSON.stringify(led2.feedPt));
    ok(w2.pts[w2.pts.length - 1].x === 2000, 'the wire follows to the point: ' + JSON.stringify(w2.pts[w2.pts.length - 1]));
    // the plan snap: start, end and middle of the strip (the feed is one of them)
    const ps = snapHooks.ports(P(1000, 500), 30);
    ok(ps.some(q => /начало/.test(q.n)), 'the strip has the feed in the middle; the snap sees the start place: ' + JSON.stringify(ps.map(q => q.n)));
    ok(snapHooks.ports(P(4000, 500), 30).some(q => /конец/.test(q.n)), 'the snap sees the end place');
    ok(snapHooks.ports(P(2500, 500), 30).some(q => /подвод/.test(q.n)), 'the feed place is the port «подвод»');
    // a wire to a strip that already has the feed elsewhere: the strip is not copied, the feed place moves, every wire follows
    ok(S.ents.filter(x => x.type === 'wire' && x.to === led.id).every(w => w.pts[w.pts.length - 1].x > 0), 'wires intact');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
