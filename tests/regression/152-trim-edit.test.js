// v59.38: editing a plinth made along a wall — ends slide along the wall, a piece is removed, detach to a polyline
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const W = { type: 'wall', th: 200, h: 2700, layer: 'Стены', id: S.nextId++, a: P(0, 0), b: P(6000, 0) };
    S.ents.push(W);
    changed();
    const tpl = {
      type: 'trim',
      kind: 'plinth',
      prof: TRIMK.plinth.prof,
      zone: 'floor',
      z: 0,
      side: 'L',
      closed: false,
      pts: []
    };
    const [e] = trimWallAdd('plinth', W, 1, tpl);
    ok(e && e.wall, 'a wall plinth');
    const y = W.th / 2;
    // remove 2000…3000: two wall plinths remain, still on the wall
    const rest = trimRemovePiece(e, P(2000, y + 30), P(3000, y + 30));
    ok(rest.length === 2 && rest.every(n => n.wall), 'two pieces on the wall');
    ok(Math.abs(rest[0].wall.s1 - 2000) < 2 && Math.abs(rest[1].wall.s0 - 3000) < 2, 'the gap 2000…3000');
    ok(!rest[0].wall.w1 && !rest[1].wall.w0, 'the cut ends do not wrap');
    // the command does the same in the document (one undo step)
    startCmd('trimgap');
    commandsState.cmd.onPoint(P(1000, y + 20));
    finishIf(commandsState.cmd.onPoint(P(1500, y + 20)));
    if (commandsState.cmd) endCmd();
    const left = S.ents.filter(x => x.type === 'trim');
    ok(left.length === 2, 'command: two pieces left (' + left.length + ')');
    // an end grip slides along the wall, the plinth stays bound
    const a = left[0];
    const g = XT.trim.grips(a, fn => p => fn(a, p));
    g[1].apply(P(800, 400));
    ok(a.wall && Math.abs(a.wall.s1 - 800) < 3, 'end grip moved along the wall: ' + a.wall.s1);
    // detach: a free polyline with the same points
    const n0 = trimWallPath(a).length;
    XT.trim.action(a, 'trimfree');
    ok(!a.wall && a.pts.length === n0, 'detached to a polyline');
    // a free polyline piece removal
    const fr = { ...tpl, id: S.nextId++, pts: [P(0, 1000), P(4000, 1000)], layer: 'Переходные элементы' };
    const r2 = trimRemovePiece(fr, P(1000, 1000), P(2000, 1000));
    ok(r2.length === 2 && Math.abs(r2[0].pts[1].x - 1000) < 1 && Math.abs(r2[1].pts[0].x - 2000) < 1, 'free trim cut');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
