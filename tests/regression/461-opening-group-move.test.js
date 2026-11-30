// A group move / copy / mirror of openings is judged by the final places of the whole group: a door skipped as «place taken» keeps its place, so a window
// that would land on it is skipped too; two targets that overlap each other do not both stand. The messages differ: no wall / place taken.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    emptyDocument();
    changed();
    startCmd('wall');
    for (const p of [P(0, 0), P(6000, 0), P(6000, 4000), P(0, 4000), P(0, 0)]) deliverPoint(p);
    if (commandsState.cmd) endCmd();
    const south = S.ents.find(e => e.type === 'wall' && Math.abs(e.a.y) < 1 && Math.abs(e.b.y) < 1);
    const put = (type, x) => {
      startCmd(type);
      deliverPoint(P(x, 0));
      if (commandsState.cmd) endCmd();
      return S.ents.filter(e => e.type === type).pop();
    };
    const win = put('window', 500);
    const door = put('door', 1500);
    const fixed = put('door', 2500);
    ok(win.host === south.id && door.host === south.id && fixed.host === south.id, 'on the south wall');
    // window 1500 wide at 750, door 866 at 2000, a fixed door at 3500
    win.t = 750;
    door.t = 2000;
    fixed.t = 3500;
    const ops = () => S.ents.filter(e => e.type === 'door' || e.type === 'window');
    const overlaps = () => {
      const l = ops();
      for (let i = 0; i < l.length; i++)
        for (let j = i + 1; j < l.length; j++)
          if (l[i].host === l[j].host && Math.abs(l[i].t - l[j].t) < (l[i].w + l[j].w) / 2 - 1)
            return l[i].type + l[i].id + '/' + l[j].type + l[j].id;
      return '';
    };
    ok(!overlaps(), 'start: ' + overlaps());
    const run = (name, sel, a, b) => {
      S.sel = new Set(sel.map(e => e.id));
      startCmd(name);
      deliverPoint(a);
      deliverPoint(b);
      if (commandsState.cmd) endCmd();
    };
    const hist = () => document.querySelector('#hist').innerHTML || '';
    // move by 1300: the window would land on the door's place, the door on the fixed door — the door stays, so the window stays too
    const t0 = [win.t, door.t];
    run('move', [win, door], P(0, 0), P(1300, 0));
    ok(Math.abs(door.t - t0[1]) < 1, 'the door stays: ' + door.t);
    ok(Math.abs(win.t - t0[0]) < 1, 'the window stays, its target is the place of the door: ' + win.t);
    ok(!overlaps(), 'no overlap after the move: ' + overlaps());
    ok(/место занято другим проёмом — пропущен/.test(hist()), 'message «place taken»');
    // the same as a copy: nothing is made over the taken places
    const n0 = ops().length;
    run('copy', [win, door], P(0, 0), P(1300, 0));
    ok(ops().length === n0 && !overlaps(), 'copy: nothing on the taken places: ' + ops().length + ' vs ' + n0);
    // the selection order does not matter
    run('move', [door, win], P(0, 0), P(1300, 0));
    ok(Math.abs(door.t - t0[1]) < 1 && Math.abs(win.t - t0[0]) < 1 && !overlaps(), 'order door, window');
    // both go where it is free: both move
    S.ents.splice(S.ents.indexOf(fixed), 1);
    run('move', [win, door], P(0, 0), P(1300, 0));
    ok(Math.abs(door.t - (t0[1] + 1300)) < 1 && Math.abs(win.t - (t0[0] + 1300)) < 1, 'a free place: the group moves');
    // no wall under the target: the other message, the opening stays
    const tb = door.t;
    run('move', [door], P(0, 0), P(0, 2000));
    ok(door.t === tb && /проём не на стене — пропущен/.test(hist()), 'no wall: stays, message «not on a wall»');
    ok(!overlaps(), 'final: ' + overlaps());
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 150);
