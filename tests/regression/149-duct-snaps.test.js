// v59.36: snaps on ducts (outline corners, side middles, sides) and vent shafts (3D: channels, walls)
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    wsView.all = true;
    const d =
      S.ents.find(e => e.type === 'duct' && e.pts.length === 2 && e.shape === 'rect') ||
      S.ents.find(e => e.type === 'duct');
    const hw = (d.shape === 'rect' ? d.w : d.d) / 2 + (+d.ins || 0);
    const a = d.pts[0],
      b = d.pts[1];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    const n = P(-(b.y - a.y) / L, (b.x - a.x) / L);
    const c = P(a.x + n.x * hw, a.y + n.y * hw);
    const ks = keyPts(d);
    ok(
      ks.some(k => k.k === 'end' && dist(k.p, c) < 0.5),
      'a corner of the duct outline is a snap point'
    );
    const m = P((a.x + b.x) / 2 - n.x * hw, (a.y + b.y) / 2 - n.y * hw);
    ok(
      ks.some(k => k.k === 'mid' && dist(k.p, m) < 0.5),
      'the middle of a side'
    );
    ok(prims(d).length >= 1 + 4, 'sides and end faces are edges (near, perpendicular, intersections)');
    // the snap finds the corner
    view.k = 0.5;
    view.x = c.x;
    view.y = c.y;
    const s = findSnapAt(P(c.x + 4, c.y - 3), null, 'end');
    ok(s && dist(s.p, c) < 25, 'corner snap: ' + JSON.stringify(s));
    // vent shafts and ducts are in the 3D snaps
    ok(M3_T.has('duct') && M3_T.has('vshaft'), '3D snaps for ducts and shafts');
    const vs = S.ents.find(e => e.type === 'vshaft');
    if (vs) ok((entLines(vs) || []).length > 8, 'shaft lines from 3D (channels)');
    wsView.all = false;
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
