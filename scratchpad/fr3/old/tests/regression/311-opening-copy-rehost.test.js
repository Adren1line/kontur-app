// A door or a window copied, moved, rotated or mirrored WITHOUT its wall stands on the wall under its new place (host, t, side) or is not made:
// «проём не на стене — пропущен» when there is no wall or the place is taken by another opening; a move leaves the opening where it was.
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
    const walls = S.ents.filter(e => e.type === 'wall');
    ok(walls.length === 4, 'four walls: ' + walls.length);
    const south = walls.find(w => Math.abs(w.a.y) < 1 && Math.abs(w.b.y) < 1);
    const north = walls.find(w => Math.abs(w.a.y - 4000) < 1 && Math.abs(w.b.y - 4000) < 1);
    startCmd('door');
    deliverPoint(P(2000, 0));
    if (commandsState.cmd) endCmd();
    const door = S.ents.find(e => e.type === 'door');
    ok(door && door.host === south.id && Math.abs(door.t - 2000) < 1, 'the door stands on the south wall');
    const cnt = () => S.ents.filter(e => e.type === 'door').length;
    const sel = e => {
      S.sel = new Set([e.id]);
    };
    const w2x = () => S.ents.find(e => e.type === 'door' && e.host === south.id && Math.abs(e.t - 3500) < 1);
    const act = (name, a, b) => {
      sel(door);
      startCmd(name);
      deliverPoint(a);
      deliverPoint(b);
      if (commandsState.cmd) endCmd();
    };
    // copy onto the opposite wall: a door on that wall, at the same place along the room
    act('copy', P(2000, 0), P(2000, 4000));
    ok(cnt() === 2, 'the copy is made: ' + cnt());
    const c1 = S.ents.filter(e => e.type === 'door').pop();
    const door0 = JSON.parse(JSON.stringify(door));
    const wi = wallInfo(north);
    ok(c1.host === north.id, 'the copy is on the north wall: host ' + c1.host);
    const cp = add(north.a, mul(wi.u, c1.t));
    ok(Math.abs(cp.x - 2000) < 1 && Math.abs(cp.y - 4000) < 1, 'at x = 2000: ' + JSON.stringify(cp));
    ok(c1.id !== door.id && door.host === south.id && Math.abs(door.t - 2000) < 1, 'the original stays');
    // copy into the middle of the room: no wall — nothing is made
    act('copy', P(2000, 0), P(2000, 2000));
    ok(cnt() === 2, 'no wall under the copy — not made: ' + cnt());
    ok(
      /проём не на стене — пропущен/.test(document.querySelector('#hist').innerHTML || ''),
      'the message is in the journal'
    );
    // copy over the original (taken): not made; beside it (free): made
    act('copy', P(2000, 0), P(2100, 0));
    ok(cnt() === 2, 'the place is taken — not made: ' + cnt());
    act('copy', P(2000, 0), P(3500, 0));
    ok(cnt() === 3, 'a free place on the same wall: ' + cnt());
    // move to the other wall: the door itself changes the host; moved into the middle — stays
    sel(door);
    startCmd('move');
    deliverPoint(P(2000, 0));
    deliverPoint(P(4500, 4000));
    if (commandsState.cmd) endCmd();
    ok(door.host === north.id, 'the moved door is on the north wall');
    const q = add(north.a, mul(wi.u, door.t));
    ok(Math.abs(q.x - 4500) < 1, 'at x = 4500: ' + Math.round(q.x));
    const h0 = door.host,
      t0 = door.t;
    act('move', P(4500, 4000), P(4500, 2500));
    ok(door.host === h0 && door.t === t0 && cnt() === 3, 'moved where there is no wall: the door stays');
    // a copy keeps the side it opens to as a thing in the room: the side vector in the world is the same on the reversed wall
    const swing = e => {
      const I = opInfo(e);
      return mul(I.wi.n, e.flip ? -1 : 1);
    };
    const s0 = swing(door0);
    const s1 = swing(c1);
    ok(Math.abs(s0.x - s1.x) < 1e-6 && Math.abs(s0.y - s1.y) < 1e-6, 'the copy opens to the same side');
    // mirror (keeping the original) across the middle line of the room: the mirror image of the door stands on the opposite wall
    const n3 = cnt();
    sel(w2x());
    startCmd('mirror');
    deliverPoint(P(-500, 2000));
    deliverPoint(P(6500, 2000));
    finishIf(commandsState.cmd.onInput('н'));
    if (commandsState.cmd) endCmd();
    ok(cnt() === n3 + 1, 'mirror: the image is made: ' + (cnt() - n3));
    const mi = S.ents.filter(e => e.type === 'door').pop();
    const mp = add(north.a, mul(wi.u, mi.t));
    ok(
      mi.host === north.id && Math.abs(mp.x - 3500) < 1,
      'the mirror image stands at x = 3500 on the north wall: ' + mi.host + ' ' + Math.round(mp.x)
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.message.replace(/\n/g, ' ; '), (err.stack || '').split('\n')[1]);
  }
}, 0);
