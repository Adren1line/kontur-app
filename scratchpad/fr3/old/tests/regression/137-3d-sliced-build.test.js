// v59.23: entering 3D builds the scene in slices (the page stays alive); force = all at once, as before
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('villa');
    changed();
    if (!V3.inited) init3D();
    sync3D(true);
    const full = V3.objs.size;
    ok(full > 200 && !sync3DBusy(), 'force: everything at once (' + full + ')');
    // start from an empty scene, in the 3D view, without force
    for (const [, o] of V3.objs) V3.root.remove(o.obj);
    V3.objs.clear();
    sceneState.viewMode = '3d';
    const t0 = Date.now();
    sync3D();
    const first = V3.objs.size;
    ok(sync3DBusy() && first > 0 && first < full, 'one slice built a part: ' + first + ' of ' + full);
    ok(s3Stat.maxMs < 400, 'the slice is short: ' + s3Stat.maxMs + ' ms');
    // an edit in the middle: the pass restarts, nothing built is thrown away
    setTimeout(() => {
      const mid = V3.objs.size;
      const w = S.ents.find(e => e.type === 'wall');
      pushUndo();
      w.b = { ...w.b, x: w.b.x + 1 };
      changed();
      sync3D();
      ok(V3.objs.size >= mid - 5, 'built objects kept on restart');
    }, 30);
    let done = false;
    sync3D(false, () => (done = true));
    const wait = () => {
      if (sync3DBusy()) return void (Date.now() - t0 < 120000 ? setTimeout(wait, 20) : console.log('FAIL timeout'));
      ok(done, 'the callback ran at the end');
      ok(V3.objs.size === full, 'the same scene in the end: ' + V3.objs.size + ' of ' + full);
      ok(s3Stat.slices > 1, 'built in ' + s3Stat.slices + ' slices, longest ' + s3Stat.maxMs + ' ms');
      sceneState.viewMode = 'plan';
      console.log('ALL OK');
    };
    setTimeout(wait, 50);
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
