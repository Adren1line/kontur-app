// lw1: a LED strip is an element of the wiring: a wire joins it at the feed point (port, from / to = the id of the strip), follows the
// point when it moves, the strip is in a group of the panel (power = W/m × length over the efficiency of the power supply), the check
// «not connected», the ведомость columns. Old strips (no group, no wire) stay as they were.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    await new Promise(r => setTimeout(r, 300));
    window.__legacySample = false;
    S.ents.length = 0;
    ensureGroup(3);
    const put = x => ((x.id = S.nextId++), S.ents.push(x), x);
    // a strip of 3 m, 9.6 W/m: 28.8 W, over the efficiency of the power supply — 32 W at 230 V
    const led = put({ type: 'ledline', segs: [[[1000, 500, 2200], [4000, 500, 2200]]], wpm: 9.6, volt: 24, prof: 'surf', ct: 3000, psu: 'local', ctl: 'sw', layer: 'Освещение' });
    documentState.docVer++;
    const issues = () => {
      const out = [];
      ledIssues((e, lvl, msg) => out.push({ e, lvl, msg }));
      return out;
    };
    // an old strip: no wire, no group — the check only says «not connected» (info), the group stats do not count it
    let is = issues();
    ok(is.length === 1 && is[0].lvl === 'info' && /не подключена/.test(is[0].msg), 'the strip is not connected: ' + JSON.stringify(is));
    ok(ledInfo(led).wires === 0 && ledInfo(led).group === null, 'ledInfo: no wire, no group');
    ok(!groupStats().has(3) || groupStats().get(3).P === 0, 'a strip with no group takes nothing from a group');
    // the port: the feed point (start) is found by the wire command's search, the plan snap sees it
    const pt = wirePortAt({ x: 1010, y: 505 });
    ok(pt && pt.e === led && pt.p.x === 1000 && pt.p.y === 500, 'wirePortAt finds the strip by its feed point: ' + JSON.stringify(pt));
    ok(!wirePortAt({ x: 2500, y: 500 }), 'the middle of the strip is not a port');
    // a wire from the panel to the strip
    const pd = put({ type: 'dev', kind: 'panel', p: P(1000, 3000), rot: 0, layer: 'Электрика' });
    const w = put({ type: 'wire', pts: [P(1000, 3000), P(1000, 500)], group: 3, cable: 'ВВГнг(А)-LS 3×1,5', method: 'ceil', z: 2600, from: pd.id, to: led.id, layer: ensureLayer('Электрика') });
    documentState.docVer++;
    ok(ledWires(led).length === 1 && ledInfo(led).wires === 1, 'the wire is joined to the strip');
    is = issues();
    ok(is.length === 1 && is[0].lvl === 'warn' && /не входит в группу/.test(is[0].msg), 'a wired strip with no group: warning ' + JSON.stringify(is));
    // the group: power of the strip over the efficiency of the power supply
    led.group = 3;
    documentState.docVer++;
    ok(issues().length === 0, 'wired and in a group: no issue');
    ok(Math.abs(ledGroupW(led) - 32) < 0.05, 'group load 28.8 W / PSU_EFF = 32 W: ' + ledGroupW(led) + ' PSU_EFF ' + PSU_EFF);
    const st = groupStats().get(3);
    ok(st && Math.abs(st.P - 32) < 0.05 && st.n === 1 && st.ids.includes(led.id), 'group 3 has the strip: ' + JSON.stringify(st));
    ok(XT.ledline.groupLoad(led) === ledGroupW(led), 'the hook groupLoad is the same number');
    // another power of the strip — another load; the length changes it too
    led.wpm = 19.2;
    ok(Math.abs(ledGroupW(led) - 64) < 0.05, '19.2 W/m: 64 W');
    led.wpm = 9.6;
    // the feed point moves — the end of the wire goes after it
    led.feed = 'end';
    relinkWires();
    ok(w.pts[w.pts.length - 1].x === 4000 && w.pts[w.pts.length - 1].y === 500, 'feed «end»: the wire follows ' + JSON.stringify(w.pts));
    ok(w.pts[0].x === 1000 && w.pts[0].y === 3000, 'the other end stays at the panel');
    led.feed = 'pt';
    led.feedPt = { x: 2000, y: 700 };
    relinkWires();
    const q = w.pts[w.pts.length - 1];
    ok(q.x === 2000 && q.y === 500, 'feed by hand (the nearest point of the strip): ' + JSON.stringify(q));
    // the strip moves with its object (here a free strip is moved by the points): the hook afterChange keeps the wire at the feed
    led.segs = [[[1500, 900, 2200], [4500, 900, 2200]]];
    led.feed = 'start';
    changed();
    const q2 = w.pts[w.pts.length - 1];
    ok(q2.x === 1500 && q2.y === 900, 'the strip moved: the wire end moved after the change ' + JSON.stringify(q2));
    // the wire to the strip is read by the ведомость of wires: «До» — the name of the strip
    ok(TN.ledline && TN.ledline.length > 3, 'the strip has a name for the wire table');
    // a hidden strip is not checked
    led.group = null;
    S.ents.splice(S.ents.indexOf(w), 1);
    documentState.docVer++;
    is = issues();
    ok(is.length === 1 && is[0].lvl === 'info', 'wire removed: «not connected» again');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
