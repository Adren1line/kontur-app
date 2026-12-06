// v59.25: the plan does not recompute the connection points of fixtures in every frame
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('villa');
    changed();
    wsView.all = true;
    let n = 0;
    const p0 = portsOf0;
    portsOf0 = function (f) {
      n++;
      return p0(f);
    };
    render();
    const first = n;
    render();
    render();
    ok(first > 0 && n === first, 'two more frames: no recomputation (' + first + ', ' + n + ')');
    const mf = S.ents.find(e => e.type === 'fix' && e.kind === 'manifold');
    const a = portsOf(mf);
    a[0].x = 1e9;
    ok(portsOf(mf)[0].x !== 1e9, 'callers get copies');
    // dragging a fixture changes it without a document change: its points follow at once
    const sink = S.ents.find(e => e.type === 'fix' && e.kind === 'sink');
    const q0 = portsOf(sink)[0].p;
    sink.p = { ...sink.p, x: sink.p.x + 500 };
    const q1 = portsOf(sink)[0].p;
    ok(Math.abs(q1.x - q0.x - 500) < 1e-6, 'moved fixture: new points');
    // a document change refreshes all (dependencies outside the fixture, e.g. the ceiling height)
    const k = n;
    changed();
    render();
    ok(n > k, 'after an edit: recomputed once');
    portsOf0 = p0;
    wsView.all = false;
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
