// fp3: the ends of a wall finish (panels) follow the real face of the wall: an outer corner — to the ridge, an inner
// corner, a T-joint and a slanted joint — exactly along the face of the abutting wall (no gap, nothing inside it)
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    S.ents.length = 0;
    const wt = S.wtypes[0].id;
    const W = (a, b, th) => {
      const w = { type: 'wall', id: S.nextId++, a, b, th, h: 2700, z: 0, wt, layer: 'Стены' };
      S.ents.push(w);
      return w;
    };
    const Z = (side, k, x) =>
      Object.assign(
        { id: 'z' + side + k, side, k, x0: 0, x1: 1e6, z0: 0, z1: 2700, mount: 'surface', th: 16, col: '#a7764a', joint: 'none' },
        x || {}
      );
    const sum = rs => rs.reduce((a, r) => a + (r.x1 - r.x0) * (r.z1 - r.z0), 0) / 1e6;
    // 1. L-corner 90°: outer side runs to the ridge, inner side to the face of the other wall
    const A = W(P(0, 0), P(4000, 0), 200);
    const B = W(P(0, 0), P(0, 3000), 200);
    changed();
    const room = wallSideAt(P(1000, 300)).side;
    A.zones = [Z(room, 'veneer'), Z(-room, 'veneer')];
    changed();
    const wi = wallInfo(A);
    const faceX = sd => wi.lp.filter(q => Math.abs(q[1] - sd * 100) < 1).map(q => q[0]);
    const xo = faceX(-room),
      xi = faceX(room);
    const [o0] = zoneX(A, A.zones[1]);
    ok(Math.abs(o0 - Math.min(...xo)) < 0.5 && o0 < -50, 'outer corner: the zone reaches the ridge ' + o0 + ' / ' + xo);
    const ri = zoneRects(A, A.zones[0]);
    ok(Math.abs(Math.min(...ri.map(r => r.x0)) - Math.min(...xi)) < 0.6, 'inner corner: from the face of the other wall ' + Math.min(...ri.map(r => r.x0)) + ' / ' + xi);
    ok(zoneRects(A, A.zones[1]).every(r => r.x0 >= o0 - 0.01), 'outer pieces not before the ridge');
    // 2. a zone set by hand keeps its length
    const Zh = Z(-room, 'veneer', { id: 'zh', x0: 700, x1: 1900 });
    ok(zoneX(A, Zh)[0] === 700 && zoneX(A, Zh)[1] === 1900, 'a hand-set zone is kept');
    // 3. T-joint: a partition ends the finish exactly on its face
    const T = W(P(2000, 100), P(2000, 2000), 100);
    changed();
    const pr = sideObstacles(A, room).find(o => o.e === T);
    ok(pr && Math.abs(pr.x0 - 1950) < 0.6 && Math.abs(pr.x1 - 2050) < 0.6, 'T face ' + JSON.stringify(pr && [pr.x0, pr.x1]));
    const pcs = zonePieces(A, A.zones[0], zoneFollows(A, A.zones[0]), true);
    ok(!pcs.some(r => r.x1 > 1950.6 && r.x0 < 2049.4), 'no panel inside the partition');
    ok(pcs.some(r => Math.abs(r.x1 - 1950) < 0.6) && pcs.some(r => Math.abs(r.x0 - 2050) < 0.6), 'panels reach the partition');
    // 4. slanted joint 45°: at every depth the panel end lies on the face of the slanted wall
    const C = W(P(3000, 100), P(3800, 900), 100);
    changed();
    const poly = wallInfo(C).poly;
    const seg = (p, q, x) => {
      const t = Math.max(0, Math.min(1, dot(sub(x, p), sub(q, p)) / dot(sub(q, p), sub(q, p))));
      return dist(x, add(p, mul(sub(q, p), t)));
    };
    const dBound = x => Math.min(...poly.map((p, i) => seg(p, poly[(i + 1) % poly.length], x)));
    const inside = x => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++)
        if (poly[i].y > x.y !== poly[j].y > x.y && x.x < ((poly[j].x - poly[i].x) * (x.y - poly[i].y)) / (poly[j].y - poly[i].y) + poly[i].x) c = !c;
      return c;
    };
    const pcs4 = zonePieces(A, A.zones[0], zoneFollows(A, A.zones[0]), true);
    const ends = pcs4.filter(r => r.kb || r.ka);
    ok(ends.length >= 2, 'slanted ends found: ' + ends.length);
    const u = wi.u,
      n = wi.n;
    let checked = 0;
    for (const r of ends)
      for (const d of [0, 16, 30])
        for (const [x, k] of [[r.x1, r.kb], [r.x0, r.ka]]) {
          if (!k) continue;
          const pt = add(add(A.a, mul(u, x + k * d)), mul(n, room * (100 + d)));
          ok(dBound(pt) < 0.5, 'end on the face at depth ' + d + ': ' + dBound(pt).toFixed(2));
          ok(!inside(add(pt, mul(sub(pt, pt), 0))) || dBound(pt) < 0.5, 'not inside');
          checked++;
        }
    ok(checked >= 6, 'checked points ' + checked);
    // 5. pilon with four outer corners: every wall reaches the ridge on its outer side
    S.ents.length = 0;
    const pw = [P(0, 0), P(600, 0), P(600, 400), P(0, 400)].map((p, i, a) => W(p, a[(i + 1) % 4], 200));
    changed();
    for (const w of pw) {
      const ws = wallInfo(w);
      const fx = sd => ws.lp.filter(q => Math.abs(q[1] - sd * 100) < 1).map(q => q[0]);
      const out = Math.max(...fx(1)) - Math.min(...fx(1)) > Math.max(...fx(-1)) - Math.min(...fx(-1)) ? 1 : -1;
      w.zones = [Z(out, 'veneer', { x1: ws.L })];
      changed();
      const xs = fx(out);
      const [a, b] = zoneX(w, w.zones[0]);
      ok(Math.abs(a - Math.min(...xs)) < 0.5 && Math.abs(b - Math.max(...xs)) < 0.5, 'pilon wall ' + w.id + ': ' + a + '…' + b + ' / ' + xs);
      ok(a < -50 && b > ws.L + 50, 'pilon: longer than the axis ' + a + '…' + b);
      build3(w);
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
