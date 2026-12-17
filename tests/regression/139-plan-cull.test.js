// v59.26: the working plan skips local elements far off the screen; sheets and selected elements are always drawn
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    wsView.all = true;
    zoomExtents();
    render();
    ok(cullStat.skipped === 0, 'whole house on screen: nothing skipped (' + cullStat.skipped + ')');
    // zoom far into one corner
    const v0 = { ...view };
    view.k *= 12;
    const xs = S.ents.filter(e => e.type === 'wall').flatMap(w => [w.a.x, w.b.x]),
      ys = S.ents.filter(e => e.type === 'wall').flatMap(w => [w.a.y, w.b.y]);
    view.x = Math.min(...xs);
    view.y = Math.min(...ys);
    render();
    ok(cullStat.skipped > 20, 'corner: far elements skipped (' + cullStat.skipped + ')');
    // nothing on screen is skipped: every skipped element's points are outside the screen + margin
    const drawn = [];
    const d0 = drawEnt;
    drawEnt = function (e) {
      drawn.push(e);
      return d0.apply(this, arguments);
    };
    render();
    const a = s2w(0, H),
      c = s2w(W, 0);
    for (const e of S.ents) {
      if (!visible(e) || !in2d(e) || drawn.includes(e) || !CULL_T.has(e.type)) continue;
      for (const p of samplePts(e))
        ok(p.x < a.x || p.x > c.x || p.y < a.y || p.y > c.y, 'skipped element ' + e.type + ' has a point on screen');
    }
    // a far device dragged onto the screen while selected (no document change during a drag): drawn at once
    const far = S.ents.find(e => e.type === 'dev' && visible(e) && in2d(e) && !drawn.includes(e));
    ok(far, 'there is a far device');
    S.sel.add(far.id);
    const p0 = far.p;
    far.p = { ...far.p, x: view.x, y: view.y };
    drawn.length = 0;
    render();
    ok(drawn.includes(far), 'dragged onto the screen: drawn');
    far.p = p0;
    S.sel.clear();
    // a sheet / export draws everything
    drawn.length = 0;
    drawModel({ plain: true, noLv: true });
    ok(drawn.includes(far), 'plain drawing (sheets, export): not culled');
    drawEnt = d0;
    Object.assign(view, v0);
    wsView.all = false;
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
