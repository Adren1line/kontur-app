// TASK-pc1: каркас ГКЛ и трубы — таблица правил владельца 2026-12-23 (building/walls/frame-bodies.js, frame-acts.js, plumbing/pipe-frame.js).
// Рядовая стойка сдвигается от трубы на наименьшее расстояние, при шаге больше проектного добавляется стойка; стойка под стыком листов, крайняя, у
// проёма, примыкания — ошибка с кнопками; Ø16–20 вдоль стены — отверстия в стойках; больше и канализация — ошибка; поперёк — не ошибка; зазор 10 / 3 мм.
(async () => {
  try {
    const ok = (c, m) => {
      if (!c) throw new Error(m);
    };
    const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ': ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b));
    window.__legacySample = false;
    await new Promise(r => setTimeout(r, 300));
    const bump = () => documentState.docVer++;
    const T = (id, t) => {
      S.wtypes = S.wtypes.filter(x => x.id !== id);
      S.wtypes.push({ id, kind: 'knauf', step: 600, sa: 'ГКЛ', sb: 'ГКЛ', ins: false, auto: true, ...t });
    };
    T('t625', { sys: 'С625', prof: 75, gap: 0 }); // one board on one side: the joints at 1200, 2400… — every other stud is an ordinary one
    T('t111', { sys: 'С111', prof: 75 });
    T('t111s', { sys: 'С111', prof: 75, step: 400 });
    T('t115', { sys: 'С115', prof: 50, gap: 5 });
    T('t116', { sys: 'С116', prof: 50, gap: 150 });
    let w;
    const wall = (wt, L = 4800) => {
      S.ents.length = 0;
      bump();
      w = addEnt({ type: 'wall', a: P(0, 0), b: P(L, 0), th: 100, h: 2700, z: 0, wt, layer: 'Стены' });
      syncWalls();
      bump();
      return w;
    };
    const pipe = (sys, d, pts, o = {}) => {
      const e = addEnt({ type: 'pipe', sys, mat: sys === 'k' ? 'ПВХ' : 'PPR PN20 армированный', d, pts, z: pts[0].z ?? 300, slope: 0, layer: 'Сантехника', ...o });
      bump();
      return e;
    };
    const mid_ = () => {
      const c = gklWall(w).cav[0];
      return (c.y0 + c.y1) / 2;
    };
    const up = (sys, d, x, o) => pipe(sys, d, [{ x, y: mid_(), z: 0 }, { x, y: mid_(), z: 2700 }], o);
    const xs = () => gklWall(w).studs.map(s => s.x);
    const iss = e => {
      bump();
      return validate().filter(i => i.id === e.id && /каркас|стойк|полости|профил/.test(i.msg));
    };

    // ---------- 1. a riser on an ordinary stud: the stud moves by the least distance, a stud is added where the pitch is over 600; the data are not changed
    wall('t625');
    const base = xs();
    const json = JSON.stringify(w);
    ok(base.includes(600) && base.includes(1200), 'designed studs ' + base);
    let e = up('k', 50, 620);
    let G = gklWall(w);
    let mv = G.studs.find(s => s.mv != null);
    ok(mv && mv.mv === 600, 'the stud 600 is moved: ' + JSON.stringify(xs()));
    // the pipe takes 595…645: with 10 mm — 585…655; to the right 655, to the left 535: the right one is nearer
    eq(mv.x, 655, 'the least way, 10 mm of clearance');
    let near = xs().filter(x => x > 0 && x < 1200);
    ok(near.length === 2 && near.every((x, i) => x - (near[i - 1] || 0) <= 600) && 1200 - near[1] <= 600, 'the pitch is not over 600: ' + near);
    ok(G.studs.some(s => s.add) && G.fit.moved === 1 && G.fit.added === 1, 'one stud is added');
    for (const s of G.studs) ok(!(s.x < 645 + 9.9 && s.x + 50 * s.dir > 595 - 9.9 && s.dir > 0), 'a stud in the pipe ' + s.x);
    eq(iss(e), [], 'no remark');
    eq(JSON.stringify(w), json, 'the data of the wall are not written');
    ok(XT.wall.fields(w).some(f => f.l === 'Стойки подвинуты под трубы' && f.ro === '1, добавлено 1'), 'the row of the properties');
    // the specification counts the added stud
    const n1 = G.psPlan.pieces ? G.psPlan.pieces.length : G.studs.length;
    ok(n1 === base.length + 1, 'the added stud is in the bars: ' + n1);
    // the pipe is gone — the stud is back; undo brings it to the fitted place
    pushUndo();
    S.ents = S.ents.filter(x => x !== e);
    changed();
    w = byId(w.id);
    eq(xs(), base, 'without the pipe the studs are as designed');
    undo();
    w = byId(w.id);
    ok(xs().includes(655), 'undo: the stud is off the pipe again');

    // ---------- 2. the borders 10 / 3 mm
    const G2 = x => {
      wall('t625');
      e = up('k', 50, x);
      return gklWall(w).fit;
    };
    // the stud 600…650, the pipe r 25: at x = 685 the clearance is 10
    ok(!G2(685).moved && !iss(e).length, '10 mm: nothing moves');
    let F = G2(680); // 5 mm: it would have to move by 5 with an added stud — not done, not an error
    ok(!F.moved && !F.clash.length && !iss(e).length, '5 mm: left as it is, no error');
    F = G2(677); // 2 mm: less than 3
    ok(F.moved === 1 && !iss(e).length, '2 mm: the stud moves');
    // the same at a stud that stays (1200 under a joint)
    G2(1285);
    ok(!iss(e).length, 'joint, 10 mm: no error');
    G2(1278);
    ok(!iss(e).length, 'joint, 3 mm: no error');
    G2(1277);
    let I = iss(e);
    ok(I.length === 1 && I[0].lvl === 'bad' && /ближе 3 мм к стойке/.test(I[0].msg), 'joint, 2 mm: an error ' + JSON.stringify(I));

    // ---------- 3. a stud under a joint of the sheets: an error with the ways and the buttons; the button moves the pipe, undo brings it back
    G2(1210);
    I = iss(e);
    ok(I.length === 1 && /стойка под стыком листов/.test(I[0].msg), 'joint: ' + JSON.stringify(I));
    // the pipe 1185…1235 at the stud 1200…1250: to the left 1235 + 10 − 1200 = 45, to the right 1250 − 1185 + 10 = 75
    ok(/на 45 мм влево или на 75 мм вправо/.test(I[0].msg), 'the ways: ' + I[0].msg);
    eq(I[0].acts.map(a => a.l).filter(l => /трубу/.test(l)), ['Сдвинуть трубу на 45 мм влево', 'Сдвинуть трубу на 75 мм вправо'], 'the buttons');
    ok(Math.abs(I[0].p.x - 1210) < 1 && Math.abs(I[0].p.y - mid_()) < 1, 'the place on the plan');
    const at = validate().indexOf(I[0]);
    ok(/data-issact="\d+:0"/.test(issuesPanel(e)), 'the buttons in the properties');
    ok(issueActRun(at, 0), 'the action runs');
    e = byId(e.id);
    eq(e.pts.map(p => p.x), [1165, 1165], 'the pipe is moved');
    eq(iss(e), [], 'the remark is gone');
    undo();
    e = byId(e.id);
    w = byId(w.id);
    eq(e.pts.map(p => p.x), [1210, 1210], 'undo');
    ok(iss(e).length === 1, 'the remark is back');

    // ---------- 4. the other studs that stay: the end one, at a door, at an adjoining wall
    G2(20);
    ok(/крайняя стойка/.test(iss(e)[0].msg), 'the end stud');
    wall('t625');
    addEnt({ type: 'door', host: w.id, t: 2000, w: 900, h: 2100, kind: 'int', layer: 'Двери' });
    bump();
    const dj = gklWall(w).studs.find(s => s.kind === 'door' && s.dir < 0);
    e = up('k', 50, dj.x - 20);
    ok(/у дверного проёма/.test(iss(e)[0].msg), 'the door stud: ' + JSON.stringify(iss(e)));
    ok(!/вправо/.test(iss(e)[0].msg), 'not into the opening: ' + iss(e)[0].msg);
    wall('t111s');
    addEnt({ type: 'wall', a: P(1700, 0), b: P(1700, 2000), th: 100, h: 2700, z: 0, wt: 't111', layer: 'Стены' });
    bump();
    const js = gklWall(w).studs.find(s => s.kind === 'join');
    e = up('k', 50, js.x + 25);
    ok(/примыкания/.test(iss(e)[0].msg), 'the stud of a joint of walls');

    // ---------- 5. С111: the sheets of both sides at a pitch of 600 — every stud is under a joint; at 400 the ordinary ones move
    wall('t111');
    e = up('k', 50, 620);
    ok(/под стыком листов/.test(iss(e)[0].msg), 'С111, the joint of the side Б');
    wall('t111s');
    e = up('k', 50, 820);
    ok(gklWall(w).fit.moved === 1 && !iss(e).length, 'С111 at 400: the stud 800 moves');

    // ---------- 6. along the wall through the studs: Ø16–20 — holes, in the specification; larger and the sewer — errors
    wall('t111');
    e = pipe('hvs', 20, [P(100, 0), P(2500, 0)], { z: 500 });
    G = gklWall(w);
    eq(G.pholes.map(h => h.x), [600, 1200, 1800, 2400], 'a hole in every stud');
    ok(G.pholes.every(h => h.z === 500 && Math.abs(h.r - 17) < 0.01), 'the hole: Ø20 + the sleeve 4 + 3 mm on a side');
    eq(iss(e), [], 'no remark');
    const rows = [];
    XT.wall.spec(w, (s, k, r, f) => {
      const o = { q: 0, ids: [], ...r };
      f(o);
      if (/^Отверстие/.test(r.name)) rows.push([r.name, o.q]);
    });
    eq(rows.length && rows.every(r => r[0] === 'Отверстие Ø34 в стенке стойки под трубу Ø20' && r[1] === 1) && rows.length, 4, 'the holes in the specification');
    ok(gklFrame3D(w), 'the 3D with the holes');
    e.pts.forEach(p => (p.y = 25)); // 12.5 mm off the flange: the hole does not fit
    ok(/не умещается в стенку профиля 75 мм/.test((iss(e)[0] || {}).msg), 'the hole at the flange: ' + JSON.stringify(iss(e)));
    ok(iss(e)[0].acts.some(a => /^Сдвинуть стену на \d+ мм$/.test(a.l)), 'move the wall');
    wall('t111');
    e = pipe('hvs', 25, [P(100, 0), P(2500, 0)], { z: 500 });
    ok(/только водоснабжение и отопление Ø16–20/.test(iss(e)[0].msg), 'water Ø25');
    wall('t111');
    e = pipe('k', 32, [P(100, 0), P(2500, 0)], { z: 500 });
    ok(/канализацию сквозь стойки не ведут/.test(iss(e)[0].msg) && /С116/.test(iss(e)[0].msg) && /4 стойки/.test(iss(e)[0].msg), 'the sewer: ' + iss(e)[0].msg);

    // ---------- 7. across the boards: the sewer into the wall through a hole — not an error; on an ordinary stud the stud moves; under a joint — an error
    wall('t111');
    e = pipe('k', 50, [P(900, 0), P(900, 800)], { z: 400 });
    eq(iss(e), [], 'across between the studs');
    wall('t625');
    e = pipe('k', 50, [P(620, -10), P(620, 800)], { z: 400 });
    ok(gklWall(w).fit.moved === 1 && !iss(e).length, 'across at an ordinary stud');
    wall('t111');
    e = pipe('k', 50, [P(1220, -600), P(1220, 800)], { z: 400 });
    ok(/под стыком листов/.test(iss(e)[0].msg), 'across at a joint');

    // ---------- 8. double frames: between the frames it is free; С115 — the stud of either frame counts
    wall('t116');
    e = pipe('k', 110, [P(100, 0), P(2500, 0)], { z: 400 });
    eq(iss(e), [], 'С116: the sewer between the frames');
    wall('t115');
    e = up('k', 50, 1220);
    ok(iss(e).length === 1, 'С115: ' + JSON.stringify(iss(e)));

    // ---------- 9. thicker than the cavity / out into the boards: the profile, the wall
    wall('t111');
    e = up('k', 90, 900);
    I = iss(e);
    ok(I.length === 1 && /выходит из полости каркаса в листы на 7,5 мм/.test(I[0].msg), 'Ø90 in 75: ' + JSON.stringify(I));
    eq(I[0].acts.map(a => a.l), ['Профиль шире: ПС 100'], 'the wider profile');
    const T0 = w.th;
    I[0].acts[0].run();
    w = byId(w.id);
    e = byId(e.id);
    ok(typeOf(w).prof === 100 && w.th === T0 + 25 && !iss(e).length, 'ПС 100: solved');
    undo();
    ok(typeOf(byId(w.id)).prof === 75, 'undo of the profile');
    wall('t111');
    // a wall joined to it, a door in it: both go with the wall
    const w2 = addEnt({ type: 'wall', a: P(4800, 0), b: P(4800, 3000), th: 100, h: 2700, z: 0, wt: 't111', layer: 'Стены' });
    const dr = addEnt({ type: 'door', host: w.id, t: 3000, w: 900, h: 2100, kind: 'int', layer: 'Двери' });
    bump();
    e = pipe('k', 50, [{ x: 900, y: 20, z: 0 }, { x: 900, y: 20, z: 2700 }]);
    I = iss(e);
    ok(/выходит из полости каркаса в листы на 7,5 мм/.test(I[0].msg), 'the pipe off the axis: ' + JSON.stringify(I));
    eq(I[0].acts.map(a => a.l), ['Сдвинуть стену на 18 мм'], '20 + 25 + 10 − 37,5 = 17,5 → 18');
    I[0].acts[0].run();
    w = byId(w.id);
    ok(w.a.y === 18 && w.b.y === 18, 'the wall is moved to the pipe');
    ok(Math.abs(byId(w2.id).a.y - 18) < 0.01 && byId(w2.id).b.y === 3000, 'the joined wall follows: ' + JSON.stringify(byId(w2.id).a));
    ok(byId(dr.id).host === w.id && byId(dr.id).t === 3000, 'the door stays in the wall');
    ok(!iss(byId(e.id)).length, 'solved');
    undo();
    ok(byId(w.id).a.y === 0 && byId(w2.id).a.y === 0, 'undo of the wall');
    console.log('ALL OK');
  } catch (err) {
    console.log('ERR', err.stack);
  }
})();
