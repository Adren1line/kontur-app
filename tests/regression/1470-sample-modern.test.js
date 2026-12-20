// nd2: the demo project «Дом со вторым светом» (samples/modern.js, sample('modern')) — two floors with every discipline — is built the way a
// user builds it and passes its own checks on both floors; the villa (sample('villa')) stays in the code as the object of the regression tests.
// @timeout 300
setTimeout(() => {
  try {
    window.__legacySample = false;
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    sample('modern');
    changed();
    const L = LV();
    ok(
      L.list.length === 2 && L.list[0].h === 3300 && L.list[1].z === 3300,
      'two floors, +3,300: ' + JSON.stringify(L.list)
    );
    // the outer wall type: aerated concrete 300 + insulation 100, in the default list of types
    const wt = defaultWallTypes().find(t => t.id === 'wt_gb300i');
    ok(wt && computeType(wt).total === 400 && computeType(wt).layers.length === 2, 'wall type 300 + 100');
    // the smallest distance between two segments in 3D (sampled along the first one)
    const segD = (p1, p2, q1, q2) => {
      let m = 1e9;
      for (let i = 0; i <= 40; i++) {
        const t = i / 40,
          a = [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t, p1[2] + (p2[2] - p1[2]) * t];
        const d = [q2[0] - q1[0], q2[1] - q1[1], q2[2] - q1[2]],
          L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
        const s = Math.max(
          0,
          Math.min(1, ((a[0] - q1[0]) * d[0] + (a[1] - q1[1]) * d[1] + (a[2] - q1[2]) * d[2]) / L2)
        );
        m = Math.min(m, Math.hypot(a[0] - q1[0] - d[0] * s, a[1] - q1[1] - d[1] * s, a[2] - q1[2] - d[2] * s));
      }
      return m;
    };
    // the openings of the walls of both levels in the heights of the project: [{ o, w, u, z0, z1 }]
    const ops = [];
    for (const lv of L.list) {
      const arr = lvEntsOf(lv.id);
      for (const o of arr.filter(e => ['window', 'door', 'opening'].includes(e.type))) {
        const w = arr.find(x => x.id === o.host);
        if (!w) continue;
        const len = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
        const z0 = lv.z + (w.z || 0) + (o.sill || 0);
        ops.push({ o, w, u: [(w.b.x - w.a.x) / len, (w.b.y - w.a.y) / len], z0, z1: z0 + o.h });
      }
    }
    ok(ops.length > 30, 'openings of both levels: ' + ops.length);
    const inOpening = (x, y, z) =>
      ops.find(q => {
        const dx = x - q.w.a.x,
          dy = y - q.w.a.y;
        const s = dx * q.u[0] + dy * q.u[1],
          d = -dx * q.u[1] + dy * q.u[0];
        return Math.abs(s - q.o.t) < q.o.w / 2 - 30 && Math.abs(d) < q.w.th / 2 + 20 && z > q.z0 + 30 && z < q.z1 - 30;
      });
    // the doors stand where the plan has them (a position along a wall is counted from the axis the wall starts at)
    const doorAt = (lvId, x, y) =>
      ops.some(
        q =>
          q.o.type !== 'window' &&
          lvEntsOf(lvId).includes(q.o) &&
          Math.hypot(q.w.a.x + q.u[0] * q.o.t - x, q.w.a.y + q.u[1] * q.o.t - y) < 5
      );
    for (const [x, y] of [
      [6600, 7200],
      [3000, 7800],
      [3900, 8400],
      [9600, 8400],
      [10200, 7800],
      [6300, 10800]
    ])
      ok(doorAt(L.list[0].id, x, y), 'floor 1: a door or the portal at ' + x + ', ' + y);
    for (const [x, y] of [
      [4000, 5600],
      [7600, 5600],
      [2500, 5600],
      [1500, 7200],
      [3900, 7200],
      [5700, 7200],
      [8300, 7200]
    ])
      ok(doorAt(L.list[1].id, x, y), 'floor 2: a door at ' + x + ', ' + y);
    // holes of ducts, cables and pipes through bearing and outer walls, doors in the bearing wall; + the sewer of the shower tray of level 2: the floor
    // build-up of 150 mm has no height for the slope of its line and of the line it joins — the auto route lays them with the slope that is left and
    // the checks report it (before, the line of the tray hung 91 mm under its tee unreported)
    const knownWarn = /несущую|несущей стене|наружную стену|Уклон канализации Ø\d+ 0,0\d+ меньше минимального/;
    const lv1 = L.list[0],
      lv2 = L.list[1];
    let area = 0;
    for (const lv of [lv2, lv1]) {
      switchLevel(lv.id, true);
      documentState.docVer++;
      const cnt = {};
      for (const e of S.ents) cnt[e.type] = (cnt[e.type] || 0) + 1;
      for (const t of [
        'wall',
        'door',
        'window',
        'floorz',
        'ceil',
        'fix',
        'dev',
        'wire',
        'pipe',
        'duct',
        'hvu',
        'ac',
        'rad',
        'ufh',
        'casework',
        'slab'
      ])
        ok(cnt[t] > 0, lv.n + ' has ' + t);
      for (const z of S.ents.filter(e => e.type === 'floorz' && e.name !== 'Терраса'))
        area += Math.abs(polyArea(z.pts)) / 1e6;
      const iss = validate();
      const bad = iss.filter(i => i.lvl === 'bad');
      ok(!bad.length, lv.n + ': no errors: ' + bad.map(i => i.msg).join(' | '));
      const warn = iss.filter(i => i.lvl === 'warn' && !knownWarn.test(i.msg));
      ok(!warn.length, lv.n + ': no other warnings: ' + warn.map(i => i.msg).join(' | '));
      // ventilation: one network per system; floor 2 starts at the risers that come from floor 1
      for (const sys of ['П1', 'В1']) {
        const net = avNet(sys);
        ok(net.ok, lv.n + ' ' + sys + ' computed: ' + net.msg);
        ok(!net.loose, lv.n + ' ' + sys + ': loose pieces ' + net.loose);
        if (lv === lv2)
          ok(
            net.fromLink != null && /стояк с этажа/.test(net.srcName),
            sys + ' of floor 2 starts at the riser: ' + net.srcName
          );
        else
          ok(
            net.unit && net.terms.some(r => r.t.virtual && r.t.flow > 200),
            sys + ' of floor 1: the unit and floor 2 as a terminal'
          );
      }
      // every switch has its feed
      for (const d of S.ents.filter(e => e.type === 'dev' && /^sw/.test(e.kind)))
        ok(
          S.ents.some(w => w.type === 'wire' && !w.sw && (w.from === d.id || w.to === d.id)),
          lv.n + ': switch #' + d.id + ' has a feed'
        );
      ok(
        S.ents.some(e => e.type === 'dev' && e.kind === 'panel'),
        lv.n + ' has its panel'
      );
      // R14: no cable goes through another in 3D (the same measure as test 129 takes on the villa)
      changed();
      let guard = 0;
      while (!RTE.done && guard++ < 80) routeAll();
      routeAll();
      const RR = S.ents
        .filter(e => e.type === 'wire')
        .map(e => [e, RTE.m.get(e.id)])
        .filter(([, R]) => R && R.pts3 && R.pts3.length > 1);
      ok(RR.length > 40, lv.n + ': wires routed: ' + RR.length);
      const ex = [];
      for (let x = 0; x < RR.length; x++)
        for (let y = x + 1; y < RR.length; y++) {
          const [eA, A] = RR[x],
            [eB, B] = RR[y];
          if (eA.from === eB.from || eA.from === eB.to || eA.to === eB.from || eA.to === eB.to) continue;
          const r = ((A.gof || 20) + (B.gof || 20)) / 2 - 1;
          let hit = false;
          for (let i = 0; i + 1 < A.pts3.length && !hit; i++)
            for (let j = 0; j + 1 < B.pts3.length && !hit; j++)
              if (segD(A.pts3[i], A.pts3[i + 1], B.pts3[j], B.pts3[j + 1]) < r) {
                hit = true;
                ex.push([eA.id, eB.id, A.pts3[i].map(Math.round).join(','), B.pts3[j].map(Math.round).join(',')]);
              }
        }
      ok(
        !ex.length,
        lv.n + ': no cable goes through another in 3D: ' + ex.length + ' ' + JSON.stringify(ex.slice(0, 3))
      );
      // R14: no cable, pipe or line of an air conditioner goes through a window, a door or a portal — of this level or of the
      // walls of the second light that come from the level below
      const thr = [];
      const probe = (id, what, pts) => {
        for (let i = 0; i + 1 < pts.length; i++) {
          const p = pts[i],
            q = pts[i + 1];
          const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / 40));
          for (let k = 0; k <= n; k++) {
            const t = k / n;
            const h = inOpening(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, lv.z + p[2] + (q[2] - p[2]) * t);
            if (h) return void thr.push([what, id, h.o.type + ' ' + h.o.w + '×' + h.o.h]);
          }
        }
      };
      for (const [e, R] of RR) probe(e.id, 'wire', R.pts3);
      for (const e of S.ents.filter(x => x.type === 'acl' || x.type === 'pipe'))
        probe(
          e.id,
          e.type,
          e.pts.map(p => [p.x, p.y, p.z != null ? p.z : e.z || 0])
        );
      ok(!thr.length, lv.n + ': nothing goes through an opening: ' + JSON.stringify(thr.slice(0, 4)));
    }
    ok(area > 235 && area < 265, 'rooms ≈ 250 m²: ' + area.toFixed(1));
    ok(rlinkList().filter(l => l.sys === 'vent').length === 2, 'two ventilation risers linked through the slab');
    // floor 1 is the open one: the stair of 19 risers hangs on the bearing wall, the living room walls go through both floors
    const st = S.ents.find(e => e.type === 'stair');
    ok(st && st.mat === 'cant' && st.n === 19 && st.g === 270 && st.w === 1000, 'cantilever stair 19 × 270, 1000 wide');
    ok(
      !stairChecks(st).length,
      'stair checks: ' +
        stairChecks(st)
          .map(c => c[1])
          .join(' | ')
    );
    ok(
      S.ents.filter(e => e.type === 'wall' && e.h > 6000).length >= 2,
      'walls of the second light go through both floors'
    );
    ok(
      S.ents.some(e => e.type === 'window' && e.w === 2400 && e.h === 5400 && e.cfg.kind === 'alu'),
      'east glazing through both floors'
    );
    const vit = S.ents.find(e => e.type === 'window' && e.w === 4800 && e.h === 6200);
    ok(vit && vit.cfg.kind === 'alu', 'glazing of the second light 4,8 × 6,2');
    const void2 = lvEntsOf(lv2.id).find(e => e.type === 'shole' && e.name === 'Второй свет');
    ok(void2 && void2.w > 5000 && void2.h > 6500, 'the void of the second light in the slab of floor 2');
    ok(
      lvEntsOf(lv2.id).some(e => e.type === 'rail' && e.kind === 'glass'),
      'glass railing of the gallery'
    );
    ok(lvEntsOf(lv2.id).filter(e => e.type === 'roof' && e.kind === 'flat').length === 2, 'two flat roofs');
    // sheets: the plans of both floors, the section, the specification, the ventilation album
    const names = proj().sheets.map(s => s.name);
    for (const n of ['План электрики', 'Этаж 2. План электрики', 'Разрез 1–1', 'Спецификация', 'Аксонометрия'])
      ok(names.includes(n), 'sheet «' + n + '»: ' + names.join(', '));
    ok(
      proj()
        .sheets.find(s => s.name === 'Спецификация')
        .items.some(i => i.t === 'spec'),
      'the specification is on its sheet'
    );
    // the specification is assembled for both floors
    renderSpec();
    const html = $('#spec').innerHTML;
    // names of wall types by the full thickness (ws1, rule of the owner 2026-12-18)
    ok(/Наружная 400 — газобетон 300/.test(html) && /Инсталляция/.test(html), 'specification rows');
    // the villa is still built (it is the object of many regression tests)
    sample('villa');
    ok(LV().list.length === 1 && S.ents.some(e => e.type === 'roof' && e.kind === 'gable'), 'the villa is kept');
    console.log('ALL OK');
  } catch (err) {
    console.log('FAIL', err.stack);
  }
}, 0);
