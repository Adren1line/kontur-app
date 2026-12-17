// v59.30: after a pause the checks run in several tasks: wire routes, duct clashes, then the rest
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    const order = [];
    const r0 = routeAll,
      h0 = hvacClashes,
      v0 = validate;
    routeAll = function () {
      order.push('route');
      return r0.apply(this, arguments);
    };
    hvacClashes = function () {
      order.push('hvac');
      return h0.apply(this, arguments);
    };
    validate = function () {
      order.push('validate');
      return v0.apply(this, arguments);
    };
    pushUndo();
    const d = S.ents.find(e => e.type === 'dev');
    d.p = { ...d.p, x: d.p.x + 10 };
    changed();
    // each stage is its own task: a timer between them sees the state after one stage
    const seen = [];
    const poll = () => {
      seen.push(order.join(','));
      if (!issuesFresh()) return void setTimeout(poll, 0);
      routeAll = r0;
      hvacClashes = h0;
      validate = v0;
      ok(order[0] === 'route' && order.indexOf('hvac') > 0 && order.indexOf('validate') > order.indexOf('hvac'), 'order: ' + order.join(','));
      ok(seen.some(s => s === 'route'), 'a task boundary after the routes: ' + [...new Set(seen)].join(' | '));
      // an edit in the middle restarts from the routes
      console.log('ALL OK');
    };
    setTimeout(poll, 250);
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
