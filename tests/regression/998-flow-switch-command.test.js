// ef1: the commands ПОДСВЕТКА (the highlight of the paths, the master switch) and ТЕЧЕНИЕ (the motion of the glow) are in the command table with their aliases;
// the highlight switch keeps the state, saves it for the user (not in the project) and takes the path out; the glow stands still with the reduced motion.
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    ok(resolveCmd('подсветка') === 'flowhl' && resolveCmd('ПОДСВЕТКА') === 'flowhl' && resolveCmd('flowhl') === 'flowhl', 'the command ПОДСВЕТКА and its aliases');
    ok(resolveCmd('течение') === 'flow', 'the command ТЕЧЕНИЕ stays');
    sample('modern');
    changed();
    const saved = [];
    const store = global.localStorage;
    global.localStorage = { getItem: () => (saved.length ? saved[saved.length - 1] : null), setItem: (k, v) => saved.push(v) };
    const F = flowFxState;
    ok(F.hl === true, 'the highlight is on by default');
    // the path is shown by the selection and taken out by the switch (no WebGL here: the state is what counts)
    F.path = flowPathOf(S.ents.find(e => e.type === 'pipe' && e.sys === 'hvs'));
    ok(uiHooks.flowFxDims(F.path.ids[0]) === false && uiHooks.flowFxDims(-5) === true, 'with the highlight on the other objects are dimmed');
    ok(flowFxHighlight() === false && F.hl === false && F.path === null, 'the switch turns it off and takes the path out');
    ok(uiHooks.flowFxDims(-5) === false, 'with the highlight off nothing is dimmed');
    ok(JSON.parse(saved[saved.length - 1]).hl === false, 'the choice is saved: ' + saved[saved.length - 1]);
    ok(!JSON.stringify(S).includes('"hl"') && !JSON.stringify(S).includes('flowfx'), 'the choice is not in the project');
    flowFxShow(flowPathOf(S.ents.find(e => e.type === 'pipe' && e.sys === 'hvs')));
    ok(F.path === null, 'a path is not shown while the highlight is off');
    ok(flowFxHighlight(true) === true && F.hl === true && JSON.parse(saved[saved.length - 1]).hl === true, 'on again, saved');
    ok(flowFxHighlight(true) === true, 'the same state twice is harmless');
    // the motion switch: the mode view stops the motion and is saved too
    flowFxMode('view');
    ok(F.anim === false && JSON.parse(saved[saved.length - 1]).anim === false, 'ТЕЧЕНИЕ off: the motion stops, the choice is saved');
    flowFxMode('run');
    ok(F.anim === true, 'on');
    // reduced motion: the tick stands at time 0 and lights no flash
    F.reduced = true;
    flowFxTick(123456);
    ok(F.t === 0, 'with the reduced motion the time of the glow stands');
    F.reduced = false;
    flowFxFreeze(2.5, 0.3);
    ok(F.t === 2.5 && F.flashAge === 0.3, 'a frozen time');
    flowFxFreeze(null);
    ok(F.freeze === null && F.flashAge === null, 'the time runs again');
    global.localStorage = store;
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
}, 80);
