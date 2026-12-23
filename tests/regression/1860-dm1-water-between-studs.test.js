// TASK-dm1: «Вода авто» пересекает каркасную стену между стойками, которые программа не двигает (под стыком листов, крайние, у примыкания), при любой
// раскладке стены; точки приборов не сдвигаются, коротких «зигзагов» с поворотами круче 5·D нет, линии не ложатся друг на друга.
// @timeout 300
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    window.__legacySample = false;
    await new Promise(r => setTimeout(r, 300));
    sample('villa');
    changed();
    // the wall between the manifold and the bathrooms, 1st of the framed ones the lines go through
    const lines = () => S.ents.filter(e => e.type === 'pipe' && e.gen === 'water');
    const cross = w =>
      lines().filter(e => e.pts.some((p, i) => i && segSeg(e.pts[i - 1], p, w.a, w.b))).length;
    const walls = S.ents.filter(e => e.type === 'wall' && stayStuds(e).length);
    const w = walls.reduce((m, x) => (!m || cross(x) > cross(m) ? x : m), null);
    ok(cross(w) >= 5, 'a framed wall with several lines across: ' + cross(w));
    const st = stayStuds(w);
    ok(st.length > 3 && st.every(q => q.x1 > q.x0 && q.z1 > q.z0), 'the studs that must stay: ' + JSON.stringify(st));
    ok(!stayStuds(S.ents.find(e => e.type === 'wall' && !isFramedType(typeOf(e)))).length, 'none in a masonry wall');
    const ports = () =>
      S.ents
        .filter(e => e.type === 'fix')
        .flatMap(f => portsOf(f).filter(q => q.s === 'hvs' || q.s === 'gvs').map(q => [f.id, q.s, Math.round(q.p.x), Math.round(q.p.y), Math.round(q.z)].join()))
        .join(';');
    const p0 = ports(),
      n0 = lines().length;
    for (let s = 0; s < 600; s += 75) {
      if (s) w.gko = s;
      else delete w.gko;
      documentState.docVer++;
      const r = waterGenerate({});
      ok(!r.err && lines().length === n0, `shift ${s}: all lines are laid`);
      ok(ports() === p0, 'the connections of the fixtures stay');
      const own = [];
      for (const e of lines())
        for (const h of frameClash().get(e.id) || []) {
          // a connection that itself stands on a stud is not a matter of the route
          const end = e.pts[e.pts.length - 1],
            wi = wallInfo(h.w),
            x = (end.x - h.w.a.x) * wi.u.x + (end.y - h.w.a.y) * wi.u.y,
            y = (end.x - h.w.a.x) * wi.n.x + (end.y - h.w.a.y) * wi.n.y;
          if (Math.abs(y) < h.w.th / 2 + 60 && x > h.x - 45 && x < h.x + 95) continue;
          own.push([e.id, h.k, h.why, Math.round(h.x || 0)].join(' '));
        }
      ok(!own.length, `shift ${s}: a line on a stud: ` + own.join('; '));
      for (const e of lines()) {
        // the runs in the floor: both arcs of 5·D of a jog fit
        for (let i = 2; i + 2 < e.pts.length; i++) {
          const l = dist(e.pts[i - 1], e.pts[i]);
          if (l > 1 && i > 2 && i + 3 < e.pts.length) ok(l >= 45, 'no run shorter than the step of the grid: ' + l);
        }
        // side by side, not on one another
        for (const o of lines())
          if (o.id > e.id)
            for (let i = 2; i + 1 < e.pts.length; i++)
              for (let j = 2; j + 1 < o.pts.length; j++) {
                const [a, b, c, d] = [e.pts[i - 1], e.pts[i], o.pts[j - 1], o.pts[j]];
                const ab = sub(b, a),
                  cd = sub(d, c),
                  la = dist(a, b),
                  lc = dist(c, d);
                if (la < 100 || lc < 100 || Math.abs(ab.x * cd.y - ab.y * cd.x) > 1 * la) continue;
                const u = mul(ab, 1 / la),
                  t = [c, d].map(q => dot(sub(q, a), u)).sort((x, y) => x - y),
                  off = Math.abs(sub(c, a).x * u.y - sub(c, a).y * u.x);
                ok(Math.min(t[1], la) - Math.max(t[0], 0) < 60 || off > 20, `shift ${s}: lines ${e.id} and ${o.id} on one another`);
              }
      }
    }
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
})();
