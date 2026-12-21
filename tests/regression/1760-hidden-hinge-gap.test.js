// hh6 (the owner, 2026-12-22, «3мм»): a door on concealed hinges stands 3 mm from the jamb on the side of the hinges (HINGE_MILL.hidden.clear, the
// maker: 1,6 … 4,6), each leaf of a double door from its own jamb; the lock side, the top, the bottom and the doors on other hinges keep their gaps.
// One number for the plan, the 3D, the drawing set, the specification and the size asked by the leaf.
setTimeout(() => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const near = (a, b, m) => ok(Math.abs(a - b) < 1e-6, m + ': ' + a + ' vs ' + b);
    window.__legacySample = false;
    S.ents.length = 0;
    documentState.docVer++;
    const w = addEnt({ type: 'wall', a: P(0, 0), b: P(9000, 0), th: 120, h: 2700, z: 0, wt: S.curWt, layer: 'Стены' });
    const mk = (t, f, more) => {
      const c = defDoorCfg();
      f(c);
      return addEnt({ type: 'door', host: w.id, t, w: 900, h: 2100, cfg: c, layer: 'Двери', ...more });
    };
    const hid = c => applyDoorMode(c, 'hidden');
    const H = HINGE_MILL.hidden;
    ok(H.clear === 3 && H.dwg.gap[0] === 1.6 && H.dwg.gap[1] === 4.6 && H.clear > H.dwg.gap[0] && H.clear < H.dwg.gap[1], 'the working gap 3 within 1,6 … 4,6');
    const jamb = M => Math.max(...M.frPts.map(p => p[0]).filter(s => s < M.Lx));
    // a single leaf, left and right
    for (const hand of [0, 1]) {
      const d = mk(1000 + hand * 1200, hid, { hand });
      const M = doorModel(d), l = M.leaves[0], j = jamb(M), usual = M.Lx - j;
      near(usual, 1, 'the usual gap of the profile');
      near(hand ? M.W - j - l.hs : l.hs - j, 3, 'hand ' + hand + ': the gap on the side of the hinges');
      near(hand ? l.sa - j : M.W - j - l.sb, usual, 'hand ' + hand + ': the gap on the side of the lock');
      near(M.zt, M.H - M.Lx, 'the top');
      near(M.zb, d.cfg.leaf.gapFloor, 'the bottom');
      near(l.w, M.W - 2 * M.Lx - 2, 'the leaf is 2 mm narrower');
      near(leafSize(d).w, l.w, 'the size of the leaf');
      ok(l.outline.every(q => q[0] >= l.sa - 1e-6 && q[0] <= l.sb + 1e-6), 'the plan takes the same leaf');
      const D = doorDrawModel(d);
      ok(D.ls.w === l.w || JSON.stringify(D.ls).includes(String(l.w)), 'the drawing set: ' + JSON.stringify(D.ls));
      // the size of the leaf asked in the panel comes back
      setLeafSize(d, 800, 2000);
      near(leafSize(d).w, 800, 'the leaf 800 as asked');
      near(leafSize(d).h, 2000, 'the leaf 2000 high as asked');
    }
    // two leaves: 3 mm at the hinges of each one, 3 between them
    const d2 = mk(4500, c => {
      hid(c);
      c.leaf.count = 2;
      c.leaf.split = 0.6;
    }, { w: 1400 });
    for (const hand of [0, 1]) {
      d2.hand = hand;
      const M = doorModel(d2), j = jamb(M), L = M.leaves.slice().sort((a, b) => a.sa - b.sa);
      near(L[0].hs - j, 3, 'two leaves: the left one');
      near(M.W - j - L[1].hs, 3, 'two leaves: the right one');
      near(L[1].sa - L[0].sb, 3, 'between the leaves');
      near(L[0].w + L[1].w + 3, M.span, 'the span');
      ok(L.every(l => l.w > 100 && l.hs === (l.dir > 0 ? l.sa : l.sb)), 'the leaves hang on their jambs');
    }
    // the other hinges: as before
    for (const t of ['card', 'barrel', 'butterfly']) {
      const M = doorModel(mk(6500, c => (c.hinges.type = t)));
      near(M.leaves[0].sa, M.Lx, t + ': the usual edge');
      near(M.leaves[0].w, M.W - 2 * M.Lx, t + ': the usual width');
    }
    const Me = doorModel(mk(7800, c => applyDoorMode(c, 'entry')));
    near(Me.span, Me.W - 2 * Me.Lx, 'the entry door');
    // the note of the node of the technical task
    ok(JSON.stringify(hwNodes('door-hinge', H)).includes('зазор 3 (1,6…4,6)'), 'the node names the gap');
    S.ents.length = 0;
    documentState.docVer++;
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 4).join(' | '));
  }
}, 300);
