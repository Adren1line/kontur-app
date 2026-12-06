// v59.35: plinths, cornices and wall moldings follow the wall like the finish panels: arcs, roundings, on the finish
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('villa');
    const w = S.ents.find(e => e.type === 'wall' && e.id === 1);
    w.rnd = [
      { out: 500, in: 400 },
      { out: 500, in: 400 }
    ];
    w.zones = [];
    changed();
    const F = facePath(w, -1, { ends: true });
    ok(F.s0 < F.xa - 100 && F.s1 > F.xb + 100, 'outer face has roundings at both ends');
    // a plinth along the whole outer face, as the tool makes it
    const T = (zone, kind, extra) =>
      Object.assign(
        {
          type: 'trim',
          kind,
          prof: TRIMK[kind].prof,
          zone,
          z: zone === 'ceil' ? S.ceil : 0,
          side: 'L',
          closed: false,
          pts: [],
          id: S.nextId++,
          layer: 'Переходные элементы',
          wall: { id: w.id, side: -1, s0: F.s0, s1: F.s1, w0: true, w1: true }
        },
        extra || {}
      );
    const pl = T('floor', 'plinth');
    S.ents.push(pl);
    const p1 = trimWallPath(pl);
    ok(p1.length > 10, 'bends around the roundings: ' + p1.length + ' points');
    // every point lies on the face (no finish): at the face of the wall or on a rounding
    const mid = p1[Math.floor(p1.length / 2)];
    const wi = wallInfo(w);
    const dFace = Math.abs(dot(sub(mid, w.a), wi.n) + w.th / 2);
    ok(dFace < 1, 'on the face: ' + dFace);
    // a finish panel 16 mm on that side: the plinth moves onto it
    w.zones = [
      { id: 'z1', side: -1, k: 'veneer', x0: 0, x1: 1e6, z0: 0, z1: 2700, mount: 'surface', th: 16, joint: 'none' }
    ];
    changed();
    const p2 = trimWallPath(pl);
    const m2 = p2[Math.floor(p2.length / 2)];
    const d2 = Math.abs(dot(sub(m2, w.a), wi.n) + w.th / 2);
    ok(Math.abs(d2 - 16) < 1, 'sits on the panel: ' + d2.toFixed(1));
    // 3D rebuilds when the wall changes (the key carries the path)
    const k1 = JSON.stringify(XT.trim.k3(pl));
    w.zones = [];
    changed();
    ok(JSON.stringify(XT.trim.k3(pl)) !== k1, '3D key follows the wall');
    ok(build3(pl), '3D of the plinth');
    // a grip edit: the end slides along the wall, the plinth stays bound (v59.38)
    const n = JSON.parse(JSON.stringify(pl));
    XT.trim.grips(pl, f => f)[0].apply;
    const g = XT.trim.grips(pl, fn => p => fn(n, p));
    g[0].apply(P(0, 0));
    ok(n.wall && (n.wall.w0 === false || n.wall.w1 === false), 'grip edit: the end slides along the wall (v59.38)');
    // spec: no end caps at the wall ends (it goes on), a flexible profile
    const rows = [];
    XT.trim.spec(pl, (g_, k, d, f) => {
      const r = { q: 0, ids: [], ...d };
      f(r);
      rows.push(r);
    });
    ok(
      rows.some(r => /гибкий/.test(r.name)) && !rows.some(r => /Заглушки/.test(r.name)),
      'flexible, no caps: ' + rows.map(r => r.name).join(' | ')
    );
    // moldings: a rail reaching the wall ends goes around the roundings and sits on the finish
    const ml = {
      type: 'molding',
      host: w.id,
      side: -1,
      mode: 'rail',
      prof: 'ml_20',
      zr: 900,
      s0: 0,
      s1: 0,
      id: S.nextId++,
      layer: 'Отделка'
    };
    S.ents.push(ml);
    const L = mlLayout(ml);
    const rail = L.find(it => it.rail);
    ok(rail, 'a rail');
    const xs = L.filter(it => it.rail).flatMap(it => it.path.map(q => q[0]));
    ok(Math.min(...xs) < F.xa - 100 && Math.max(...xs) > F.xb + 100, 'the rail wraps the roundings: ' + Math.round(Math.min(...xs)) + '…' + Math.round(Math.max(...xs)) + ' face ' + Math.round(F.xa) + '…' + Math.round(F.xb));
    ok(build3(ml), '3D of the moldings');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', String(err.stack).split('\n').slice(0, 3).join(' | '));
  }
}, 0);
