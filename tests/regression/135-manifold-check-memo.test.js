// v59.22: the project checks reuse a manifold node's clash answer until its record changes (no 3D build per edit)
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    const nodes = S.ents.filter(x => x.type === 'fix' && x.kind === 'manifold');
    ok(nodes.length > 0, 'the sample has manifold nodes');
    const e = nodes[0];
    let builds = 0;
    const mb0 = mfBuild;
    mfBuild = function () {
      builds++;
      return mb0.apply(this, arguments);
    };
    const a = mfClash(e);
    ok(builds === 1, 'first check builds the node once');
    const b = mfClash(e);
    ok(builds === 1, 'the same record: no build');
    ok(JSON.stringify(a) === JSON.stringify(b), 'same answer');
    b.push({ a: 'x' });
    ok(mfClash(e).length === a.length, 'a caller cannot spoil the kept answer');
    // an edit of another element: validate() does not rebuild the node
    const w = S.ents.find(x => x.type === 'wall');
    pushUndo();
    w.b = { ...w.b, x: w.b.x + 1 };
    changed();
    validate();
    const n1 = builds;
    ok(n1 <= nodes.length, 'first full check: each node built at most once');
    pushUndo();
    w.b = { ...w.b, x: w.b.x - 1 };
    changed();
    validate();
    ok(builds === n1, 'an edit elsewhere rebuilds no node');
    // an edit of the node: rebuilt, and the answer equals a fresh computation
    const L = mfCfg(e).lines[0];
    L.outs.push(JSON.parse(JSON.stringify(L.outs[0] || { sys: 'hvs', d: 16 })));
    const c = mfClash(e);
    ok(builds === n1 + 1, 'a changed record is checked again');
    ok(JSON.stringify(c) === JSON.stringify(mfClash0(e)), 'the kept answer equals a fresh one');
    // undo gives a new record object: checked once, then kept
    undo();
    const e2 = S.ents.find(x => x.id === e.id);
    mfClash(e2);
    mfClash(e2);
    ok(builds <= n1 + 3, 'after undo: once');
    mfBuild = mb0;
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
