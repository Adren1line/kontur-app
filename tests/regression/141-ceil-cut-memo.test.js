// v59.28: the cut outline of a ceiling is kept until its outline or a cutter touching it changes
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    let n = 0;
    const z0 = zoneMinusCutters;
    zoneMinusCutters = function () {
      n++;
      return z0.apply(this, arguments);
    };
    const ceils = S.ents.filter(e => e.type === 'ceil');
    const before = ceils.map(e => JSON.stringify(ceilOutline(e)));
    const n1 = n;
    // an edit that touches no ceiling: a socket moved
    const d = S.ents.find(e => e.type === 'dev');
    pushUndo();
    d.p = { ...d.p, x: d.p.x + 10 };
    changed();
    const after = ceils.map(e => JSON.stringify(ceilOutline(e)));
    ok(n === n1, 'no ceiling recomputed: ' + (n - n1));
    ok(after.join() === before.join(), 'same outlines');
    // a ceiling edited: only it is recomputed (if it has cutters), and the result equals a fresh computation
    const c = ceils.find(e => cuttersIn(ceilBase(e), 'ceil').length) || ceils[0];
    pushUndo();
    c.pts = c.pts.map(p => ({ x: p.x + 5, y: p.y }));
    changed();
    const v = ceilOutline(c);
    CEILC.clear();
    ok(JSON.stringify(v) === JSON.stringify(ceilOutline(c)), 'kept answer equals a fresh one');
    zoneMinusCutters = z0;
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
