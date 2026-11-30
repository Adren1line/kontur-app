// v59.37: a trim put «along the wall» runs along the walls joined end to end on the same side (an arc wall at the
// corner included), so it does not stop where the next wall begins
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const base = { type: 'wall', th: 200, h: 2700, layer: 'Стены' };
    const A = { ...base, id: S.nextId++, a: P(0, 0), b: P(3000, 0) },
      B = { ...base, id: S.nextId++, a: P(3000, 0), b: P(4000, 1000), arc: -290 },
      C = { ...base, id: S.nextId++, a: P(4000, 1000), b: P(4000, 4000) },
      D = { ...base, id: S.nextId++, a: P(0, 4000), b: P(4000, 4000) }; // joined at C's end 1 by its own end 1
    S.ents.push(A, B, C, D);
    changed();
    const ch = trimChain(B, 1);
    ok(ch.length === 4, 'the chain: ' + ch.map(([w, s]) => w.id + (s > 0 ? 'A' : 'Б')).join(' → '));
    // the hand is kept: walls met at their start keep the side, the one met at its end flips it
    const sideOf = w => ch.find(x => x[0] === w)[1];
    ok(sideOf(A) === 1 && sideOf(C) === 1 && sideOf(D) === -1, 'sides follow the face');
    // the faces meet: the end of one piece is the start of the next (within a few mm)
    const pts = ch.map(([w, s]) => {
      const F = facePath(w, s, { ends: true });
      return [F.at(F.s0, 0), F.at(F.s1, 0), s];
    });
    for (let i = 0; i < pts.length - 1; i++) {
      const e1 = pts[i][2] > 0 ? pts[i][1] : pts[i][0],
        s2 = pts[i + 1][2] > 0 ? pts[i + 1][0] : pts[i + 1][1];
      ok(dist(e1, s2) < 30, 'continuous at join ' + i + ': ' + dist(e1, s2).toFixed(1));
    }
    // a plinth on the straight wall only, then «continue along the joined walls»: the arc and the others get theirs
    const tpl = { type: 'trim', kind: 'plinth', prof: TRIMK.plinth.prof, zone: 'floor', z: 0, side: 'L', closed: false, pts: [] };
    const one = trimWallAdd('plinth', A, 1, tpl);
    ok(one.length === 1, 'one plinth on A');
    XT.trim.action(one[0], 'trimchain');
    const ws = new Set(S.ents.filter(e => e.type === 'trim' && e.wall).map(e => e.wall.id));
    ok(ws.has(B.id) && ws.has(C.id) && ws.has(D.id), 'the arc wall and the rest got plinths');
    ok(S.ents.find(e => e.type === 'trim' && e.wall && e.wall.id === B.id).flex, 'flexible on the arc wall');
    XT.trim.action(one[0], 'trimchain');
    ok(S.ents.filter(e => e.type === 'trim').length === 4, 'not doubled');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
