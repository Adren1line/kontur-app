// v59.29: the checks re-route the wires only when something the routes depend on changes
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    validate();
    // lazy defaults (light fittings get theirs on the first frame) settle once
    wsView.all = true;
    render();
    changed();
    validate();
    let n = 0,
      g = 0;
    const c0 = computeRoute,
      s0 = wireStackPass;
    computeRoute = function () {
      n++;
      return c0.apply(this, arguments);
    };
    wireStackPass = function () {
      g++;
      return s0.apply(this, arguments);
    };
    const wire = S.ents.find(e => e.type === 'wire');
    const before = JSON.stringify(wireRoute(wire).pts3);
    // a duct and an annotation edited: nothing re-routed, the stack pass not repeated
    const duct = S.ents.find(e => e.type === 'duct');
    pushUndo();
    duct.pts = duct.pts.map(p => ({ x: p.x + 50, y: p.y }));
    changed();
    validate();
    ok(n === 0 && g === 0, 'duct moved: no routing (' + n + ', ' + g + ')');
    ok(JSON.stringify(wireRoute(wire).pts3) === before, 'same route');
    // a socket moved: its wires are routed again, the passes run
    const d = byId(wire.to) || byId(wire.from);
    pushUndo();
    d.p = { ...d.p, x: d.p.x + 200 };
    changed();
    validate();
    ok(n > 0 && g === 1, 'device moved: re-routed (' + n + ', ' + g + ')');
    // a wall moved: the grid is rebuilt (re-routing of cached routes is up to their own signatures)
    const k = g;
    const w = S.ents.find(e => e.type === 'wall');
    pushUndo();
    w.h = (w.h || 2700) - 100;
    changed();
    validate();
    ok(g === k + 1, 'wall changed: passes again');
    // «re-route all» forces everything
    const m = n;
    rerouteAll();
    validate();
    ok(n > m, 'reroute all: routed again');
    computeRoute = c0;
    wireStackPass = s0;
    wsView.all = false;
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
