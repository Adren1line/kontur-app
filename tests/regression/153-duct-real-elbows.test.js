// v59.40: ducts turn only by the real elbows of their material (like the sewer): the command snaps the turn,
// the specification counts the elbows of each turn, the checks flag a turn no elbows make
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    const pvc = { type: 'duct', mat: PVC_MAT },
      galv = { type: 'duct', mat: 'Оцинкованная сталь' };
    ok(
      ductLib(pvc) === DLIB.pvcFlat && ductLib(galv) === DLIB.galv && ductLib({ flex: true }) === DLIB.flex,
      'catalogues by material'
    );
    ok(ductSnapTurn(DLIB.pvcFlat, 71) === 90 && ductSnapTurn(DLIB.pvcFlat, 40) === 45, 'PVC: 71° → 90°, 40° → 45°');
    ok(
      ductSnapTurn(DLIB.galv, 71) === 90 && ductSnapTurn(DLIB.galv, 40) === 45,
      'steel: only 45 and 90: 71° → 90°, 40° → 45°'
    );
    ok(
      JSON.stringify(ductElbows(DLIB.pvcFlat, 135, false).c.sort()) === JSON.stringify([45, 90].sort()),
      '135° = 90° + 45°'
    );
    ok(JSON.stringify(ductElbows(DLIB.pvcFlat, 90, true).c) === '[90]', 'vertical: 90°');
    // the command: the second leg snaps to a real turn
    mkDuct.pvc = true;
    startCmd('duct');
    commandsState.cmd.onPoint(P(0, 0));
    commandsState.cmd.onPoint(P(2000, 0));
    commandsState.cmd.onPoint(P(2000 + 1000 * Math.cos((71 * Math.PI) / 180), 1000 * Math.sin((71 * Math.PI) / 180)));
    finishIf(commandsState.cmd.onEnter());
    if (commandsState.cmd) endCmd();
    mkDuct.pvc = false;
    const d = S.ents[S.ents.length - 1];
    ok(d.type === 'duct' && d.mat === PVC_MAT, 'a PVC duct drawn');
    const t = ductTurns(d);
    ok(t.length === 1 && Math.abs(t[0].deg - 90) < 0.5, 'the turn snapped to 90°: ' + (t[0] && t[0].deg.toFixed(1)));
    // a hand-edited 71° turn: flagged, counted as the nearest set of elbows
    d.pts[2] = P(2000 + 1000 * Math.cos((71 * Math.PI) / 180), 1000 * Math.sin((71 * Math.PI) / 180));
    ok(ductBadTurns(d).length === 1, '71° flagged');
    changed();
    ok(
      validate().some(i => i.id === d.id && /не собирается из колен/.test(i.msg)),
      'in the checks'
    );
    d.pts[2] = P(2000 - 1000 * Math.cos(Math.PI / 4), 1000 * Math.sin(Math.PI / 4));
    const r = pvcSpec(d);
    ok(
      r.some(x => /горизонтальное 90°/.test(x.name)) && r.some(x => /горизонтальное 45°/.test(x.name)),
      '135°: 90° + 45° elbows in the spec'
    );
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
